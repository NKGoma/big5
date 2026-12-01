// DOM screens for checkpoints, menus and the debrief.

import { el } from './util.js';

const root = () => document.querySelector('#screen');

// Show a screen; resolves with { value, ms } when a button is pressed.
// onMount(box, resolveWith) can add custom controls.
export function screen({ title, body, buttons = [], onMount, cls = '' }) {
  return new Promise((resolve) => {
    const r = root();
    const shown = performance.now();
    const box = el('div', { class: 'screen-box ' + cls, role: 'dialog', 'aria-modal': 'true' });
    if (title) box.append(el('h2', {}, title));
    if (body) box.append(typeof body === 'string' ? el('div', { class: 'screen-body', html: body }) : body);
    const finish = (value) => { r.hidden = true; r.innerHTML = ''; resolve({ value, ms: Math.round(performance.now() - shown) }); };
    if (buttons.length) {
      const row = el('div', { class: 'btn-row' });
      for (const b of buttons) {
        const btn = el('button', { class: 'btn ' + (b.cls || ''), 'data-value': String(b.value), type: 'button' }, b.label);
        btn.addEventListener('click', () => finish(b.value));
        row.append(btn);
      }
      box.append(row);
    }
    r.innerHTML = ''; r.append(box); r.hidden = false;
    onMount?.(box, finish);
    box.querySelector('button')?.focus();
  });
}

export function hideScreen() { const r = root(); r.hidden = true; r.innerHTML = ''; }
