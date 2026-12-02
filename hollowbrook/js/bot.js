// Test autopilot (?bot=N). Each bot gets its own random taste for places and
// habits, so a batch of bot sessions varies like a (fake) sample. It uses the
// same game.actions() list as the panel. Scripted screens are answered by the
// test script, not here.

import { CONFIG } from './config.js';
import { rng } from './util.js';
import { PLACES } from './map.js';

const CAT_PLACES = {
  farm: ['field', 'field', 'shed', 'bin', 'house'], explore: ['woods', 'ruin', '*woods'], learn: ['library', 'workshop'],
  decor: ['house'], village: ['square'], help: ['board'], post: ['post'],
};

export class Bot {
  constructor(game, seed) {
    this.g = game; this.r = rng(seed * 7919 + 17);
    for (let k = 0; k < 5; k++) this.r();
    const r = this.r;
    this.w = Object.fromEntries(Object.keys(CAT_PLACES).map((c) => [c, 0.2 + r() * (c === 'farm' ? 2 : 1.2)]));
    this.dutiful = r(); this.helpful = r(); this.restless = r();
    this.wait = 0; this.stay = 0; this.decorLeft = 0;
  }
  pick(list) { return list[Math.floor(this.r() * list.length)]; }
  weighted(obj) {
    const tot = Object.values(obj).reduce((s, x) => s + x, 0); let u = this.r() * tot;
    for (const [k, v] of Object.entries(obj)) { u -= v; if (u <= 0) return k; }
    return Object.keys(obj)[0];
  }

  update(dt) {
    const g = this.g;
    if (g.paused || !g.dayOpen || g.busy || g.target) return;
    if (this.wait > 0) { this.wait -= dt / CONFIG.msPerMinute; return; }
    this.wait = this.r() * 8 * (0.5 + this.restless);
    const acts = g.actions().filter((a) => a.enabled);
    const run = (id) => acts.find((a) => a.id === id)?.run();

    if (g.view) {
      const v = g.view;
      if (v.kind === 'book') return run(this.r() < 0.7 && acts.some((a) => a.id === 'next_page') ? 'next_page' : 'close_book');
      if (v.kind === 'decor') {
        if (this.decorLeft-- > 0) {
          const items = [...g.decorOwned];
          return g.placeDecor(Math.floor(this.r() * g.room.length), this.pick(items), this.pick(['red', 'gold', 'green', 'blue', 'purple', 'cream']));
        }
        return run('close_decor');
      }
      if (v.kind === 'write') return run(this.r() < 0.4 ? `note_${Math.floor(this.r() * 6)}` : 'close_write');
      return run('close_notes');
    }
    // end of the day: decide once whether to put the tools back (C2)
    if (this.decidedDay !== g.day && g.left() < 50) { this.decidedDay = g.day; this.returning = g.toolsOut() && this.r() < this.dutiful; }
    if (this.returning && g.toolsOut()) return g.at === 'shed' ? run('return_tools') : g.walkTo('shed');

    // do something here, or go somewhere else
    if (g.at && acts.length && this.stay > 0) {
      this.stay--;
      let options = acts.filter((a) => a.id !== 'sleep' || this.r() < 0.01);
      if (g.at === 'board') options = options.filter((a) => !a.id.startsWith(this.r() < this.helpful ? 'pass_' : 'accept_'));
      if (g.at === 'house' && options.some((a) => a.id === 'decorate') && this.r() < this.w.decor / 2) { this.decorLeft = 1 + Math.floor(this.r() * 4); return run('decorate'); }
      if (g.at === 'field' && !g.toolsOut() && this.r() < 0.6) { this.next = 'field'; return g.walkTo('shed'); }
      if (g.at === 'shed' && acts.some((a) => a.id === 'take_tools') && this.r() < 0.8) { this.next = 'field'; this.stay = 0; return run('take_tools'); }
      if (g.at === 'field') { // farming bots work the plots before mending
        const farm = options.filter((a) => /^(plant|water|harvest|clear|cover)_/.test(a.id));
        if (farm.length && this.r() < 0.8) return this.pick(farm).run();
      }
      if (options.length) return this.pick(options).run();
    }
    if (this.next) { const n = this.next; this.next = null; this.stay = 2 + Math.floor(this.r() * 5); if (n !== g.at) return g.walkTo(n); }
    const cat = this.weighted(this.w);
    const dest = this.pick(CAT_PLACES[cat]);
    this.stay = 1 + Math.floor(this.r() * 4);
    if (dest === '*woods') return g.walkTo({ x: 20 + this.r() * 350, y: 20 + this.r() * 240 });
    if (PLACES[dest].fromDay && g.day < PLACES[dest].fromDay) return g.walkTo('woods');
    if (dest === g.at) { this.stay++; return; }
    return g.walkTo(dest);
  }
}
