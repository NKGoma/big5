// Shared measurement helpers: sampled series, warm-up skill baseline and the
// N1/N3 setback tracker used by all three worlds.

import { CONFIG } from './config.js';
import { input } from './engine.js';

export class Series {
  constructor(everyMs = 100) { this.every = everyMs; this.pts = []; this.next = 0; }
  sample(t, v) { if (t >= this.next && Number.isFinite(v)) { this.pts.push([t, v]); this.next = t + this.every; } }
  mean(t0, t1) {
    const a = this.pts.filter(([t]) => t >= t0 && t < t1).map(([, v]) => v);
    return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  }
}

// Key-press rate during the warm-up, per N3 window (baseline for mashing).
export function keyRate(t0, t1) {
  const n = input.countSince(t0, t1);
  const ms = Math.max(1, t1 - t0);
  return (n / ms) * CONFIG.afterSetbackWindowMs;
}

// Tracks one scripted setback: restart delay (N1), safer play afterward (N1)
// and outbursts in the window after (N3).
export class SetbackTracker {
  constructor({ log, world, series, pauses, baselineKeys }) {
    Object.assign(this, { log, world, series, pauses, baselineKeys });
    this.active = null;
  }
  trigger(t, info = {}) { this.active = { t, info, respawnT: null }; }
  respawned(t) { if (this.active && this.active.respawnT == null) this.active.respawnT = t; }
  update(t) {
    const a = this.active;
    const win = CONFIG.afterSetbackWindowMs;
    if (!a || a.respawnT == null || t < a.respawnT + win) return;
    this.finish(t);
  }
  // Called at world end too, so a setback near the end still gets logged.
  finish(t) {
    const a = this.active;
    if (!a) return;
    this.active = null;
    const win = CONFIG.afterSetbackWindowMs;
    const r = a.respawnT ?? t;
    const first = input.presses.find((p) => p.t >= r && p.k !== 'pause');
    const end = Math.min(t, r + win);
    this.log.log('setback', {
      world: this.world,
      ...a.info,
      simT: Math.round(a.t),
      restartDelayMs: first ? Math.round(first.t - r) : null,
      keysAfter: input.countSince(r, r + win, ['left', 'right', 'up', 'down', 'button']),
      windowMs: Math.round(end - r),
      baselineKeys: this.baselineKeys,
      pausesAfter: this.pauses.filter((p) => p.t >= a.t && p.t < r + win && p.kind === 'pause').length,
      quitAttemptsAfter: this.pauses.filter((p) => p.t >= a.t && p.t < r + win && p.kind === 'quit_attempt').length,
      safetyBefore: this.series ? this.series.mean(a.t - 20000, a.t) : null,
      safetyAfter: this.series ? this.series.mean(r, r + win) : null,
    });
  }
}
