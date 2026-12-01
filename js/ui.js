// DOM helpers: modal prompts, the side panel, the HUD, the run clock.

import { el, sleep } from './util.js';

const $ = (s) => document.querySelector(s);

// Show a modal and resolve with the value of the button pressed.
// buttons: [{ label, value, cls, disabled }]. Returns { value, ms }.
export function modal({ title, body, buttons, wide = false, onMount }) {
  return new Promise((resolve) => {
    const root = $('#modal');
    const shown = performance.now();
    const box = el('div', { class: 'modal-box' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' });
    if (title) box.append(el('h2', {}, title));
    if (body) box.append(typeof body === 'string' ? el('div', { class: 'modal-body', html: body }) : body);
    const row = el('div', { class: 'btn-row' });
    const btns = (buttons || []).map((b) => {
      const btn = el('button', { class: 'btn ' + (b.cls || ''), 'data-value': String(b.value) }, b.label);
      if (b.disabled) btn.disabled = true;
      btn.addEventListener('click', () => {
        root.hidden = true; root.innerHTML = '';
        resolve({ value: b.value, ms: Math.round(performance.now() - shown) });
      });
      row.append(btn);
      return btn;
    });
    if (btns.length) box.append(row);
    root.innerHTML = ''; root.append(box); root.hidden = false;
    if (onMount) onMount(box, btns, (value) => { root.hidden = true; root.innerHTML = ''; resolve({ value, ms: Math.round(performance.now() - shown) }); });
    (btns.find((b) => !b.disabled) || box).focus?.();
  });
}

// A short progress overlay for actions that cost time (stamp check, box opening).
export async function busy(label, ms) {
  const root = $('#busy');
  root.innerHTML = '';
  const bar = el('div', { class: 'busy-bar' });
  root.append(el('div', { class: 'busy-label' }, label), el('div', { class: 'busy-track' }, bar));
  root.hidden = false;
  bar.style.transition = 'none'; bar.style.width = '0%';
  bar.getBoundingClientRect();
  bar.style.transition = `width ${ms}ms linear`; bar.style.width = '100%';
  await sleep(ms);
  root.hidden = true;
}

export function toast(text, ms = 2600) {
  const t = el('div', { class: 'toast' }, text);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ms);
}

export function panel(...children) {
  const p = $('#panel');
  p.innerHTML = '';
  p.append(...children);
  return p;
}

export function hud({ title, points }) {
  if (title != null) $('#hud-title').textContent = title;
  if (points != null) $('#hud-points').textContent = `${points} pts`;
}

// Run clock that can be paused for scripted, non-chosen interruptions.
export class RunClock {
  constructor() { this.running = false; this.duration = 0; this.used = 0; this.since = 0; this.listeners = []; this.timer = null; }
  start(ms) {
    this.duration = ms; this.used = 0; this.running = true; this.since = performance.now(); this.expiredFired = false;
    $('#hud-clock').hidden = false;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 100);
  }
  elapsed() { return this.used + (this.running ? performance.now() - this.since : 0); }
  remaining() { return Math.max(0, this.duration - this.elapsed()); }
  get expired() { return this.duration > 0 && this.remaining() <= 0; }
  pause() { if (this.running) { this.used += performance.now() - this.since; this.running = false; } }
  resume() { if (!this.running && this.duration) { this.since = performance.now(); this.running = true; } }
  stop() { this.pause(); clearInterval(this.timer); this.duration = 0; $('#hud-clock').hidden = true; }
  onExpire(fn) { this.listeners.push(fn); }
  tick() {
    const frac = this.duration ? this.remaining() / this.duration : 0;
    $('#hud-clock-fill').style.width = `${(frac * 100).toFixed(1)}%`;
    if (this.expired && !this.expiredFired) { this.expiredFired = true; this.listeners.splice(0).forEach((f) => f()); }
  }
  // Run a scripted interruption with the clock paused.
  async paused(fn) { const was = this.running; this.pause(); try { return await fn(); } finally { if (was) this.resume(); } }
}
