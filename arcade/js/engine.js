// Shared engine: keyboard input (arrows + one button), game loop with a
// simulated clock, pause/quit menu, and a tiny WebAudio sound kit.

import { CONFIG } from './config.js';

export const W = 960, H = 540;

// ---------------------------------------------------------------------------
// Input. Arrow keys + Space ("the button"). P / Escape pause.
const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'button', KeyP: 'pause', Escape: 'pause' };

export class Input {
  constructor() {
    this.down = {};
    this.virtual = {};
    this.edges = [];          // pressed this frame
    this.presses = [];        // sim-time stamps of every keydown (N3 mashing)
    this.enabled = true;
    this.clock = () => 0;
    addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      if (!k) return;
      if (e.target instanceof HTMLElement && /^(INPUT|BUTTON|TEXTAREA)$/.test(e.target.tagName) && k !== 'pause') return;
      e.preventDefault();
      if (!e.repeat) this.press(k);
      this.down[k] = true;
    });
    addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) this.down[k] = false; });
    addEventListener('blur', () => { this.down = {}; });
  }
  press(k) { this.edges.push(k); this.presses.push({ k, t: this.clock() }); }
  isDown(k) { return !!(this.down[k] || this.virtual[k]); }
  took(k) { const i = this.edges.indexOf(k); if (i >= 0) { this.edges.splice(i, 1); return true; } return false; }
  clearEdges() { this.edges.length = 0; }
  // Bot control (testing only)
  setVirtual(k, on) { if (on && !this.virtual[k]) this.press(k); this.virtual[k] = on; }
  tap(k) { this.press(k); }
  countSince(t0, t1, kinds) { return this.presses.filter((p) => p.t >= t0 && p.t < t1 && (!kinds || kinds.includes(p.k))).length; }
}

export const input = new Input();

// ---------------------------------------------------------------------------
// Loop with a simulated clock (ms). Pausing freezes the clock.
export class Loop {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.t = 0;               // sim time in ms
    this.paused = false;
    this.scene = null;
    this.last = null;
    this.onPause = null;
    input.clock = () => this.t;
    const frame = (now) => {
      requestAnimationFrame(frame);
      if (this.last == null) this.last = now;
      let dt = Math.min(50, now - this.last) * CONFIG.warp;
      this.last = now;
      if (input.took('pause') && this.scene && !this.paused && this.onPause) { this.onPause(); }
      if (!this.scene || this.paused) { input.clearEdges(); return; }
      // fixed substeps keep physics stable when warped
      while (dt > 0) {
        const step = Math.min(dt, 1000 / 120);
        this.t += step;
        this.scene.update(step / 1000, this.t);
        dt -= step;
        if (!this.scene) break;
      }
      input.clearEdges();
      if (this.scene) this.scene.draw(this.ctx, this.t);
    };
    requestAnimationFrame(frame);
  }
  // Run a scene until it calls done(result).
  run(scene) {
    return new Promise((resolve) => {
      scene.done = (result) => { this.scene = null; resolve(result); };
      this.scene = scene;
      scene.start?.(this.t);
    });
  }
}

// ---------------------------------------------------------------------------
// Sound. Party = beat + crowd; Chill = soft pad. Same cues either way.
export class Sound {
  constructor() { this.ctx = null; this.mode = 'chill'; this.music = null; this.muted = CONFIG.bot > 0; }
  unlock() {
    if (this.ctx || this.muted) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; }
  }
  tone(freq, dur = 0.12, type = 'square', vol = 0.06, when = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur = 0.3, vol = 0.05) {
    if (!this.ctx) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    g.gain.value = vol; s.buffer = buf; s.connect(g).connect(this.ctx.destination); s.start();
  }
  sfx(name) {
    const party = this.mode === 'party';
    switch (name) {
      case 'coin': this.tone(880, 0.08, 'square', 0.05); this.tone(1320, 0.1, 'square', 0.04, 0.06); break;
      case 'jump': this.tone(420, 0.1, 'triangle', 0.05); break;
      case 'hurt': this.tone(160, 0.3, 'sawtooth', 0.07); break;
      case 'bank': this.tone(660, 0.1, 'triangle', 0.06); this.tone(990, 0.15, 'triangle', 0.05, 0.08); break;
      case 'crash': this.noise(0.5, 0.12); this.tone(90, 0.4, 'sawtooth', 0.07); break;
      case 'clank': this.tone(220, 0.06, 'square', 0.06); this.tone(180, 0.08, 'square', 0.05, 0.05); break;
      case 'whoosh': this.noise(0.25, 0.08); break;
      case 'hop': this.tone(700, 0.07, 'sine', 0.06); this.tone(1050, 0.09, 'sine', 0.05, 0.07); break;
      case 'cheer': if (party) this.noise(0.6, 0.06); break;
      default: break;
    }
  }
  startMusic(mode) {
    this.stopMusic();
    this.mode = mode;
    if (!this.ctx) return;
    let beat = 0;
    const party = mode === 'party';
    const notes = party ? [196, 196, 262, 196, 233, 196, 294, 262] : [262, 330, 392, 330];
    this.music = setInterval(() => {
      if (party) { this.tone(70, 0.12, 'sine', 0.12); if (beat % 2) this.noise(0.05, 0.03); this.tone(notes[beat % notes.length], 0.12, 'square', 0.025); }
      else if (beat % 2 === 0) this.tone(notes[(beat / 2) % notes.length], 0.9, 'sine', 0.02);
      beat++;
    }, party ? 230 : 600);
  }
  stopMusic() { clearInterval(this.music); this.music = null; }
}

export const sound = new Sound();

// ---------------------------------------------------------------------------
// Drawing helpers
export function text(ctx, str, x, y, { size = 18, color = '#fff', align = 'left', weight = 600, font = 'system-ui, sans-serif', stroke = null } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineWidth = 4; ctx.strokeStyle = stroke; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function wrap(ctx, str, x, y, maxW, lineH, opts = {}) {
  ctx.font = `${opts.weight || 500} ${opts.size || 18}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { text(ctx, line, x, yy, opts); line = w; yy += lineH; }
    else line = test;
  }
  if (line) text(ctx, line, x, yy, opts);
}

// Confetti for Party mode (visual only).
export class Confetti {
  constructor(n = 70) { this.p = Array.from({ length: n }, () => this.spawn(true)); }
  spawn(any) { return { x: Math.random() * W, y: any ? Math.random() * H : -10, vy: 40 + Math.random() * 60, vx: -20 + Math.random() * 40, c: `hsl(${Math.random() * 360} 90% 60%)`, r: Math.random() * 6 }; }
  update(dt) { for (const q of this.p) { q.y += q.vy * dt; q.x += q.vx * dt; q.r += dt * 4; if (q.y > H) Object.assign(q, this.spawn(false)); } }
  draw(ctx) { for (const q of this.p) { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r); ctx.fillStyle = q.c; ctx.fillRect(-3, -2, 6, 4); ctx.restore(); } }
}
