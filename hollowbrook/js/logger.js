// Event logger. Every scored observation and every process measure
// (timing, hesitation, selection changes) goes through here.

import { CONFIG } from './config.js';

const params = new URLSearchParams(location.search);

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export class Logger {
  constructor() {
    this.t0 = performance.now();
    this.stage = 'init';
    this.events = [];
    this.inputs = { mouse: 0, touch: 0, pen: 0, keyboard: 0 };
    this.focusLossMs = 0;
    this.session = {
      sessionId: uuid(),
      startedAt: new Date().toISOString(),
      gameVersion: CONFIG.version,
      scale: CONFIG.scale,
      // Recruitment-platform IDs (e.g. Prolific). Demographics come from the
      // platform, never from the game.
      participant: {
        pid: params.get('PROLIFIC_PID') || params.get('pid') || '',
        studyId: params.get('STUDY_ID') || '',
        platformSession: params.get('SESSION_ID') || '',
      },
      device: {
        userAgent: navigator.userAgent,
        screen: `${screen.width}x${screen.height}`,
        viewport: `${innerWidth}x${innerHeight}`,
        dpr: devicePixelRatio,
        touchPoints: navigator.maxTouchPoints || 0,
        coarsePointer: matchMedia('(pointer: coarse)').matches,
      },
    };
    addEventListener('pointerdown', (e) => { this.inputs[e.pointerType] = (this.inputs[e.pointerType] || 0) + 1; }, true);
    addEventListener('keydown', () => { this.inputs.keyboard++; }, true);
    let hiddenAt = null;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { hiddenAt = performance.now(); this.log('tab_hidden', {}); }
      else if (hiddenAt != null) { const ms = performance.now() - hiddenAt; this.focusLossMs += ms; this.log('tab_visible', { ms: Math.round(ms) }); hiddenAt = null; }
    });
  }

  now() { return Math.round(performance.now() - this.t0); }

  setStage(stage) { this.stage = stage; this.log('stage', { stage }); }

  log(type, data = {}) {
    const e = { t: this.now(), stage: this.stage, type, ...data };
    this.events.push(e);
    if (CONFIG.testMode) console.debug('[log]', JSON.stringify(e));
    return e;
  }

  export(extra = {}) {
    return {
      ...this.session,
      finishedAt: new Date().toISOString(),
      durationMs: this.now(),
      inputCounts: this.inputs,
      focusLossMs: Math.round(this.focusLossMs),
      events: this.events,
      ...extra,
    };
  }

  backup() {
    try { localStorage.setItem('hollowbrook:' + this.session.sessionId, JSON.stringify(this.export({ partial: true }))); } catch { /* storage unavailable */ }
  }
}
