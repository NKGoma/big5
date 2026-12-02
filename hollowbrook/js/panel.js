// The side panel: clock, hours left, inventory, what you can do here, jobs,
// and the reading / decorating / post views. Buttons call game.actions().

import { CONFIG, minuteToClock, DAY_NAMES } from './config.js';
import * as C from './content.js';
import { PLACES } from './map.js';
import { el } from './util.js';

export class Panel {
  constructor(root, game) {
    this.root = root; this.g = game; this.sig = '';
    this.sel = { item: 'rug', color: 'red', erase: false };
    root.innerHTML = '';
    this.hud = el('div', { class: 'hud' });
    this.body = el('div', { class: 'pbody' });
    root.append(this.hud, this.body);
    root.addEventListener('click', (e) => this.click(e));
  }

  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const g = this.g;
    if (b.dataset.act) { const a = g.actions().find((x) => x.id === b.dataset.act); if (a?.enabled) a.run(); }
    else if (b.dataset.go) g.walkTo(b.dataset.go);
    else if (b.dataset.item) { this.sel.item = b.dataset.item; this.sel.erase = false; this.sig = ''; }
    else if (b.dataset.color) { this.sel.color = b.dataset.color; this.sel.erase = false; this.sig = ''; }
    else if (b.dataset.erase) { this.sel.erase = true; this.sig = ''; }
    else if (b.dataset.cell) {
      const cell = Number(b.dataset.cell);
      if (this.sel.erase) g.clearDecor(cell); else g.placeDecor(cell, this.sel.item, this.sel.color);
    } else if (b.dataset.pause) g.onPauseRequest?.();
    g.dirty = true;
    this.render(true);
  }

  // HUD every frame; the body only when something changed.
  render(force = false) {
    const g = this.g;
    const left = Math.max(0, g.left());
    this.hud.innerHTML = `
      <div class="hud-top"><strong>Day ${g.day} · ${DAY_NAMES[g.day] || ''}</strong><span class="clock">${minuteToClock(g.minute)}</span>
      <button class="btn tiny" data-pause="1" type="button" aria-label="Pause">Pause</button></div>
      <div class="hours" role="meter" aria-label="Hours left today" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${(left / 60).toFixed(1)}"><span style="width:${(left / CONFIG.dayMinutes) * 100}%"></span></div>
      <div class="muted">${(left / 60).toFixed(1)} hours left today · ${g.coins} coins</div>`;
    const acts = g.actions();
    const sig = [g.day, g.paused, g.dayOpen, g.at, g.busy?.id, g.view?.kind, g.view?.page, g.target ? 1 : 0, g.messages.length && g.messages[0].text, g.dirty ? Math.random() : '', acts.map((a) => a.id + (a.enabled ? 1 : 0) + a.label).join('|'), JSON.stringify(g.room)].join('#');
    if (!force && sig === this.sig) return;
    this.sig = sig; g.dirty = false;
    this.body.replaceChildren(...this.sections(acts));
  }

  sections(acts) {
    const g = this.g, out = [];
    const inv = g.inv;
    out.push(el('div', { class: 'inv' },
      `Seeds: ${inv.turnip_seed} turnip, ${inv.sunberry_seed} sunberry${inv.rare_seed ? `, ${inv.rare_seed} moonbean` : ''}. `,
      `Crops: ${inv.turnip} turnip, ${inv.sunberry} sunberry${inv.moonbean ? `, ${inv.moonbean} moonbean` : ''}. `,
      inv.oddity ? `Odd finds: ${inv.oddity}. ` : '', g.dishes.length ? `Dishes: ${g.dishes.length}. ` : '',
      el('br'), `Tools: ${g.tools.hoe === 'carried' ? 'carrying the hoe' : 'hoe in shed'}, ${g.tools.can === 'carried' ? 'carrying the watering can' : g.tools.can === 'broken' ? 'watering can broken' : 'can in shed'}.`));

    // where you are and what you can do
    const box = el('section', { class: 'here' });
    if (g.busy) box.append(el('h3', {}, g.busy.label || 'Busy…'), el('p', { class: 'muted' }, 'Working… the clock is running.'));
    else if (g.view) box.append(...this.viewSection(acts));
    else if (g.target) box.append(el('h3', {}, 'Walking…'));
    else if (g.at) {
      box.append(el('h3', {}, PLACES[g.at].label));
      if (!acts.length) box.append(el('p', { class: 'muted' }, 'Nothing to do here right now.'));
      box.append(...acts.map((a) => this.btn(a)));
    } else box.append(el('h3', {}, 'Out and about'), el('p', { class: 'muted' }, 'Click a place on the map, or pick one below.'));
    out.push(box);

    const jobs = g.requests.filter((r) => r.status === 'accepted');
    const org = Object.entries(g.organize).filter(([, o]) => o.accepted && !o.done && o.runDay >= g.day);
    if (jobs.length || org.length) out.push(el('section', { class: 'jobs' }, el('h4', {}, 'Your jobs'),
      el('ul', {}, ...jobs.map((r) => el('li', {}, `${r.text} (${C.VILLAGERS[r.who].name}) · by end of day ${r.deadline} · at the request board`)),
        ...org.map(([d, o]) => el('li', {}, `${d == 6 ? 'Run the festival' : 'Run ' + C.ORGANIZE[d].what} · day ${o.runDay} · in the village square`)))));

    if (!g.view && !g.busy) {
      const places = Object.entries(PLACES).filter(([id, p]) => !(p.fromDay && g.day < p.fromDay) && !(p.glade != null && !g.glades[p.glade]));
      out.push(el('section', { class: 'goto' }, el('h4', {}, 'Go to'),
        el('div', { class: 'go-btns' }, ...places.map(([id, p]) => el('button', { class: 'btn small' + (g.at === id ? ' here-btn' : ''), type: 'button', 'data-go': id, disabled: g.at === id || !g.dayOpen || g.paused }, p.label)))));
    }
    if (g.messages.length) out.push(el('section', { class: 'msgs', 'aria-live': 'polite' }, ...g.messages.slice(0, 4).map((m, i) => el('p', { class: i ? 'muted' : '' }, m.text))));
    return out;
  }

  btn(a) {
    const time = a.minutes ? ` · ${a.minutes >= 60 ? a.minutes / 60 + ' h' : a.minutes + ' min'}` : '';
    return el('button', { class: 'btn act', type: 'button', 'data-act': a.id, disabled: !a.enabled, title: a.enabled ? '' : a.why }, a.label + time, !a.enabled && a.why ? el('span', { class: 'why' }, a.why) : null);
  }

  viewSection(acts) {
    const g = this.g, v = g.view;
    if (v.kind === 'book') {
      const b = C.BOOKS.find((x) => x.id === v.id);
      return [el('h3', {}, b.title), el('p', { class: 'page' }, b.pages[v.page]), el('p', { class: 'muted' }, `Page ${v.page + 1} of ${b.pages.length} · the clock keeps running while you read`), ...acts.map((a) => this.btn(a))];
    }
    if (v.kind === 'notes') {
      const notes = g.notesReceived;
      return [el('h3', {}, 'Notes from other towns'),
        notes.length ? el('ul', { class: 'notes' }, ...notes.map((n) => el('li', {}, `"${n.text}"`))) : el('p', { class: 'muted' }, 'No notes have arrived yet. Notes come from real players in other towns.'),
        ...acts.map((a) => this.btn(a))];
    }
    if (v.kind === 'write') return [el('h3', {}, 'Write a note'), el('p', { class: 'muted' }, 'Notes are free and go to a real player in another town. Pick one to send (5 min each).'), ...acts.map((a) => this.btn(a))];
    if (v.kind === 'decor') {
      const s = this.sel;
      const owned = C.DECOR_ITEMS.filter((d) => g.decorOwned.has(d.id));
      const grid = el('div', { class: 'room', style: `grid-template-columns:repeat(${C.ROOM_COLS},1fr)` },
        ...g.room.map((c, i) => el('button', { type: 'button', class: 'cell', 'data-cell': i, 'aria-label': c ? `${c.color} ${c.item}` : `Empty spot ${i + 1}`, style: c ? `--c:${C.DECOR_COLORS.find((k) => k.id === c.color).hex}` : null }, c ? C.DECOR_ITEMS.find((d) => d.id === c.item).name : '')));
      return [el('h3', {}, 'Decorating'), el('p', { class: 'muted' }, 'Pick an item and a color, then click a spot in the room (5 min each). More items at the workshop.'),
        el('div', { class: 'palette' }, ...owned.map((d) => el('button', { type: 'button', class: 'btn tiny' + (!s.erase && s.item === d.id ? ' on' : ''), 'data-item': d.id }, d.name)),
          el('button', { type: 'button', class: 'btn tiny' + (s.erase ? ' on' : ''), 'data-erase': '1' }, 'Remove')),
        el('div', { class: 'palette' }, ...C.DECOR_COLORS.map((k) => el('button', { type: 'button', class: 'swatch' + (!s.erase && s.color === k.id ? ' on' : ''), 'data-color': k.id, style: `--c:${k.hex}`, 'aria-label': k.id }))),
        grid, ...acts.map((a) => this.btn(a))];
    }
    return [];
  }
}
