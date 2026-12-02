// Hollowbrook game state: the clock, movement, and every action a player can
// take. The panel (panel.js) and the test autopilot (bot.js) both read
// actions() from here, so they offer exactly the same choices.

import { CONFIG } from './config.js';
import * as C from './content.js';
import { PLACES, PLOT_POS, placeAt, inWoods } from './map.js';
import { rng } from './util.js';

const VIEW_CAT = { book: 'learn', decor: 'decor', notes: 'post', write: 'post' };

export class Game {
  constructor(log) {
    this.log = log;
    this.day = 0; this.minute = 0;
    this.paused = true;          // scripted screens pause the clock
    this.dayOpen = false;
    this.coins = CONFIG.startCoins;
    this.inv = { turnip_seed: 4, sunberry_seed: 2, rare_seed: 0, turnip: 2, sunberry: 1, moonbean: 0, oddity: 0 };
    this.dishes = [];            // sell values
    // The previous owner's sunberries are in plots 1-4, so the storm always hits crops.
    this.plots = Array.from({ length: CONFIG.plots }, (_, i) => ({ crop: i < 4 ? 'sunberry' : null, growth: 0, ripeFor: 0, watered: false, covered: false, debris: false, starter: i < 4 }));
    this.fence = Array(CONFIG.fenceSegments).fill(true); this.fence[1] = false; this.fence[5] = false;
    this.shedTidy = false;
    this.tools = { can: 'shed', hoe: 'shed' };
    this.toolsOutToday = false;
    this.glades = C.GLADES.map(() => false);
    this.woodsToday = { oddities: {}, seeds: {}, taken: {}, gathered: {} };
    this.ruinRoom = 0;
    this.booksRead = {};         // id -> furthest page
    this.recipesKnown = [...C.STARTER_RECIPES];
    this.recipesTried = new Set();
    this.decorOwned = new Set(C.DECOR_ITEMS.filter((d) => d.free).map((d) => d.id));
    this.room = Array(C.ROOM_COLS * C.ROOM_ROWS).fill(null);
    this.friends = {};
    this.chatCount = {};
    this.requests = [];
    this.organize = {};          // day offered -> { accepted, runDay, done }
    this.festivalJoined = new Set();
    this.notesReceived = [];
    this.mailSent = [];          // notes and gifts for the researcher to forward
    this.toOthers = 0;           // gift coins owed to real players
    this.messages = [];
    this.player = { x: PLACES.house.x, y: PLACES.house.y + 6 };
    this.at = 'house';
    this.target = null; this.targetPlace = null;
    this.busy = null;            // { id, label, start, minutes, cat, done }
    this.view = null;            // { kind, ... } panel views that run the clock
    this.timeToday = {};
    this.awaitFirst = null;      // N1: latency to the first command after a screen
    this.nextId = 1;
    this.dirty = true;
    this.onTimed = null;         // set by main.js
    this.onDayOver = null;
  }

  say(text) { this.messages.unshift({ day: this.day, min: this.minute, text }); this.messages.length = Math.min(this.messages.length, 6); this.dirty = true; }
  ev(type, data = {}) { return this.log.log(type, { day: this.day, min: Math.round(this.minute), ...data }); }
  left() { return CONFIG.dayMinutes - this.minute; }
  villagerPresent(id) { return id === 'mara' ? this.day >= 2 : true; }

  // ---------------------------------------------------------------------------
  // Day lifecycle (called by main.js)
  beginDay(day) {
    this.day = day; this.minute = 0; this.timeToday = {}; this.dayOpen = true; this.toolsOutToday = this.toolsOut();
    this.dayStartMs = performance.now();
    this.player = { x: PLACES.house.x, y: PLACES.house.y + 6 }; this.at = 'house'; this.target = null; this.busy = null; this.view = null;
    const r = rng(day * 977 + 13);
    const ids = C.GLADES.map((_, i) => i).sort(() => r() - 0.5);
    this.woodsToday = { oddities: { [ids[0]]: C.ODDITIES[(day * 3) % 10], [ids[1]]: C.ODDITIES[(day * 3 + 1) % 10], [ids[2]]: C.ODDITIES[(day * 3 + 2) % 10] }, seeds: { [ids[3]]: true, [ids[4]]: true }, taken: {}, gathered: {} };
    this.shedTidy = false; // mice knock the shed about every night
    for (const q of C.BOARD_REQUESTS[day] || []) this.postRequest({ ...q, source: 'board' });
    this.ev('day_start', { coins: this.coins, toolsOut: this.toolsOut() });
    this.dirty = true;
  }

  endDay(reason) {
    if (!this.dayOpen) return;
    this.dayOpen = false;
    if (this.view) this.closeView();
    this.busy = null; this.target = null;
    const out = this.toolsOut();
    const watered = this.plots.filter((p) => p.crop && p.watered).length;
    const growing = this.plots.filter((p) => p.crop && p.growth < CONFIG.crops[p.crop].days).length;
    this.ev('day_end', {
      reason, timeByCat: Object.fromEntries(Object.entries(this.timeToday).map(([k, v]) => [k, Math.round(v * 10) / 10])),
      realMs: Math.round(performance.now() - this.dayStartMs),
      toolsUsedToday: this.toolsOutToday, toolsReturned: this.toolsOutToday ? !out : null, toolsOut: out,
      shedTidy: this.shedTidy, plotsGrowing: growing, plotsWatered: watered,
      fenceBroken: this.fence.filter((f) => !f).length,
    });
    // accepted jobs expire at the end of the day after they were accepted
    for (const q of this.requests) {
      if (q.status === 'posted' && q.source === 'board') { q.status = 'unanswered'; this.ev('request_unanswered', { id: q.id, viewed: !!q.viewed }); }
      if (q.status === 'accepted' && this.day >= q.deadline) { q.status = 'expired'; this.ev('request_expired', { id: q.id }); }
    }
    this.onDayOver?.(reason);
  }

  // Overnight: growth, rot and the scripted weather.
  overnight() {
    const night = this.day;
    for (const [i, p] of this.plots.entries()) {
      if (!p.crop) { p.watered = false; p.covered = false; continue; }
      const c = CONFIG.crops[p.crop];
      if (p.growth >= c.days) {
        p.ripeFor++;
        if (p.ripeFor > CONFIG.rotAfterDays) { this.ev('rot', { plot: i, crop: p.crop }); this.say(`The ${c.plural} in plot ${i + 1} spoiled.`); Object.assign(p, { crop: null, growth: 0, ripeFor: 0 }); }
      } else p.growth = Math.min(c.days, p.growth + (p.watered ? 1 : 0.5));
      p.watered = false; p.covered = false;
    }
    const breaks = { 1: [3], 3: [0, 6], 5: [2] }[night] || [];
    for (const s of breaks) this.fence[s] = false;
    if (night === CONFIG.stormNight) return this.storm();
    return null;
  }

  storm() {
    // flattens a third of the planted plots (at least one), most grown first
    const planted = this.plots.map((p, i) => ({ p, i })).filter((x) => x.p.crop);
    const n = Math.max(1, Math.round(planted.length / 3));
    const hit = planted.sort((a, b) => b.p.growth - a.p.growth || a.i - b.i).slice(0, n);
    for (const { p } of hit) Object.assign(p, { crop: null, growth: 0, ripeFor: 0, debris: true });
    this.ev('setback', { id: 'storm', plots: hit.map((h) => h.i), planted: planted.length });
    return { id: 'storm', plots: hit.map((h) => h.i + 1) };
  }

  // Scripted in-day setbacks and incidents (main.js shows the message).
  crows() {
    const seedling = this.plots.map((p, i) => ({ p, i })).filter((x) => x.p.crop && x.p.growth < 1 && !x.p.starter);
    if (seedling.length) {
      const { p, i } = seedling[seedling.length - 1];
      Object.assign(p, { crop: null, growth: 0, ripeFor: 0 });
      this.ev('setback', { id: 'crows', plot: i }); return `Crows swooped down and ate the seeds in plot ${i + 1}.`;
    }
    const lost = Math.min(2, this.inv.turnip_seed + this.inv.sunberry_seed);
    for (let k = 0; k < lost; k++) { if (this.inv.sunberry_seed > 0) this.inv.sunberry_seed--; else this.inv.turnip_seed--; }
    this.ev('setback', { id: 'crows', seedsLost: lost });
    return 'Crows got into your seed bag by the shed and ate some seeds.';
  }
  goat() {
    const planted = this.plots.map((p, i) => ({ p, i })).filter((x) => x.p.crop);
    const target = planted.length ? planted[planted.length - 1] : { p: this.plots[5], i: 5 };
    const had = target.p.crop;
    Object.assign(target.p, { crop: null, growth: 0, ripeFor: 0 });
    this.ev('setback', { id: 'goat', plot: target.i, crop: had });
    return had ? `plot ${target.i + 1}, ${CONFIG.crops[had].plural} and all` : `the young greens along plot ${target.i + 1}`;
  }
  breakCan() { this.tools.can = 'broken'; this.ev('setback', { id: 'can_breaks' }); }

  // ---------------------------------------------------------------------------
  // Clock and movement
  update(realDt) {
    if (this.paused || !this.dayOpen) return;
    let dm = realDt / CONFIG.msPerMinute;
    // scripted timed events
    for (const t of CONFIG.timed) {
      if (t.day === this.day && !t.fired && this.minute < t.at && this.minute + dm >= t.at) {
        dm = t.at - this.minute; t.fired = true; this.advance(dm); this.paused = true; this.onTimed?.(t.id); return;
      }
    }
    this.advance(dm);
  }

  category() {
    if (this.busy) return this.busy.cat;
    if (this.view) return VIEW_CAT[this.view.kind] || 'other';
    if (this.target) return 'travel';
    return this.at ? PLACES[this.at].cat : (inWoods(this.player.x, this.player.y) ? 'explore' : 'travel');
  }

  advance(dm) {
    dm = Math.min(dm, this.left());
    const cat = this.category();
    this.timeToday[cat] = (this.timeToday[cat] || 0) + dm;
    if (this.day === CONFIG.festivalDay && (cat === 'village' || this.busy?.festival)) this.festivalMin = (this.festivalMin || 0) + dm;
    this.minute += dm;
    if (this.target) this.walk(dm);
    if (this.busy && this.minute >= this.busy.start + this.busy.minutes - 1e-6) {
      const b = this.busy; this.busy = null; this.dirty = true;
      b.done(); this.ev('action_done', { id: b.id });
    }
    if (this.minute >= CONFIG.dayMinutes - 1e-6) this.endDay('tired');
  }

  walk(dm) {
    const t = this.target, p = this.player;
    const d = Math.hypot(t.x - p.x, t.y - p.y), step = dm * CONFIG.walkPxPerMinute;
    if (d <= step) {
      p.x = t.x; p.y = t.y; this.target = null;
      this.at = this.targetPlace || placeAt(p.x, p.y, this);
      this.targetPlace = null;
      if (this.at) this.ev('arrive', { place: this.at });
      this.dirty = true;
    } else { p.x += ((t.x - p.x) / d) * step; p.y += ((t.y - p.y) / d) * step; }
    // discovering glades in the woods
    for (const [i, g] of C.GLADES.entries()) {
      if (!this.glades[i] && Math.hypot(g.x - p.x, g.y - p.y) < 60) {
        this.glades[i] = true; this.ev('discover', { glade: i, name: g.name }); this.say(`You found a new spot: ${g.name}.`);
      }
    }
  }

  command(kind, id) {
    const e = { kind, id };
    if (this.awaitFirst) { this.ev('latency', { after: this.awaitFirst.id, ms: Math.round(performance.now() - this.awaitFirst.t), ...e }); this.awaitFirst = null; }
    this.ev('command', e);
  }

  walkTo(dest) {
    if (!this.dayOpen || this.paused || this.busy) return false;
    if (this.view) this.closeView();
    let x, y, place = null;
    if (typeof dest === 'string') { place = dest; ({ x, y } = PLACES[dest]); }
    else { ({ x, y } = dest); place = placeAt(x, y, this); if (place) ({ x, y } = PLACES[place]); }
    if (place && place === this.at && !this.target) return false;
    this.command('walk', place || `${Math.round(x)},${Math.round(y)}`);
    this.target = { x, y }; this.targetPlace = place; this.at = null; this.dirty = true;
    return true;
  }

  // Start a timed action. cat says where its minutes are counted.
  start(id, label, minutes, cat, done, extra = {}) {
    if (this.busy || !this.dayOpen || this.paused) return false;
    if (minutes > this.left() + 1e-6) { this.say('Not enough hours left today for that.'); return false; }
    this.command('action', id);
    this.ev('action', { id, cat, minutes, ...extra });
    if (minutes <= 0) { done(); this.dirty = true; return true; }
    this.busy = { id, label, start: this.minute, minutes, cat, done, ...extra };
    this.dirty = true;
    return true;
  }

  // ---------------------------------------------------------------------------
  // Panel views that run the clock (reading, decorating, the post office)
  openView(kind, data = {}) {
    if (this.busy || this.paused) return;
    this.command('view', kind);
    this.view = { kind, ...data, openMin: this.minute, openMs: performance.now() };
    this.ev('view_open', { kind, ...data });
    this.dirty = true;
  }
  closeView() {
    const v = this.view; if (!v) return;
    this.view = null;
    this.ev('view_close', { kind: v.kind, id: v.id, minutes: Math.round((this.minute - v.openMin) * 10) / 10, ms: Math.round(performance.now() - v.openMs), page: v.page });
    this.dirty = true;
  }

  toolsOut() { return this.tools.can === 'carried' || this.tools.hoe === 'carried'; }
  postRequest(q) {
    const r = { id: `r${this.nextId++}`, day: this.day, status: 'posted', deadline: this.day + 1, ...q };
    this.requests.push(r);
    this.ev('request_posted', { id: r.id, who: r.who, kind: r.kind, minutes: r.minutes || 0, crops: r.crops || 0, source: r.source, otto: !!r.otto, big: !!r.big });
    return r;
  }
  answerRequest(r, accept, how = 'board') {
    r.status = accept ? 'accepted' : 'declined';
    this.ev(accept ? 'request_accept' : 'request_decline', { id: r.id, who: r.who, kind: r.kind, source: r.source, otto: !!r.otto, big: !!r.big, how });
    this.dirty = true;
  }
  cropsHeld() { return this.inv.turnip + this.inv.sunberry + this.inv.moonbean; }
  takeCrops(n) {
    const given = {};
    for (let k = 0; k < n; k++) for (const c of ['turnip', 'sunberry', 'moonbean']) if (this.inv[c] > 0) { this.inv[c]--; given[c] = (given[c] || 0) + 1; break; }
    return given;
  }

  // ---------------------------------------------------------------------------
  // Everything the player can do here and now: [{ id, label, minutes, enabled, why, run }]
  actions() {
    if (!this.dayOpen) return [];
    if (this.view) return this.viewActions();
    const A = [], K = CONFIG.cost, at = this.at;
    const add = (id, label, minutes, cat, run, ok = true, why = '') => A.push({ id, label, minutes, enabled: ok && !this.busy && minutes <= this.left() + 1e-6, why, run: () => (ok ? run(id, label, minutes, cat) : false) });
    const act = (fn, extra) => (id, label, minutes, cat) => this.start(id, label, minutes, cat, fn, extra);
    if (!at) return A;

    if (at === 'house') {
      add('decorate', 'Decorate the house', 0, 'decor', () => this.openView('decor'));
      add('forecast', 'Check the barometer', K.forecast, 'farm', act(() => { this.ev('forecast', {}); this.say(`Barometer: ${C.FORECASTS[this.day]}`); }));
      add('sleep', 'Go to bed (end the day)', 0, 'farm', () => { this.command('action', 'sleep'); this.endDay('slept'); return true; });
    }
    if (at === 'shed') {
      const out = this.toolsOut(), inShed = this.tools.can === 'shed' || this.tools.hoe === 'shed';
      add('take_tools', 'Take the tools (hoe, watering can)', K.tools, 'farm', act(() => {
        for (const k of ['can', 'hoe']) if (this.tools[k] === 'shed') this.tools[k] = 'carried';
        this.toolsOutToday = true; this.ev('tools', { action: 'take' });
      }), inShed, 'Already carrying them');
      add('return_tools', 'Put the tools back in the shed', K.tools, 'farm', act(() => {
        for (const k of ['can', 'hoe']) if (this.tools[k] === 'carried') this.tools[k] = 'shed';
        this.ev('tools', { action: 'return' });
      }), out, 'Nothing to put back');
      add('tidy_shed', 'Tidy and sort the shed', K.tidyShed, 'farm', act(() => { this.shedTidy = true; this.ev('shed_tidy', {}); }), !this.shedTidy, 'Already tidy');
    }
    if (at === 'field') {
      const hoe = this.tools.hoe === 'carried', can = this.tools.can === 'carried', broken = this.tools.can === 'broken';
      this.plots.forEach((p, i) => {
        const n = i + 1;
        if (p.debris) add(`clear_${i}`, `Plot ${n}: clear storm debris`, K.clearDebris, 'farm', act(() => { p.debris = false; this.ev('clear', { plot: i }); }));
        else if (!p.crop) {
          for (const [ck, c] of Object.entries(CONFIG.crops)) {
            const have = this.inv[c.seed] > 0;
            add(`plant_${i}_${ck}`, `Plot ${n}: plant ${c.name.toLowerCase()}${c.hardy ? ' (hardy)' : ''} · ${this.inv[c.seed]} seeds`, K.plant, 'farm', act(() => {
              this.inv[c.seed]--; Object.assign(p, { crop: ck, growth: 0, ripeFor: 0, watered: false, starter: false });
              this.ev('plant', { plot: i, crop: ck, hardy: c.hardy });
            }), have && hoe, !hoe ? 'Needs the hoe from the shed' : 'No seeds');
          }
        } else {
          const c = CONFIG.crops[p.crop];
          if (p.growth >= c.days) add(`harvest_${i}`, `Plot ${n}: harvest ${c.plural}`, K.harvest, 'farm', act(() => {
            this.inv[p.crop] += 2; this.ev('harvest', { plot: i, crop: p.crop, ripeFor: p.ripeFor });
            Object.assign(p, { crop: null, growth: 0, ripeFor: 0 });
          }));
          else if (!p.watered) {
            if (broken) add(`water_${i}`, `Plot ${n}: water by hand (can is broken)`, K.waterByHand, 'farm', act(() => { p.watered = true; this.ev('water', { plot: i, byHand: true }); }));
            else add(`water_${i}`, `Plot ${n}: water the ${c.plural}`, K.water, 'farm', act(() => { p.watered = true; this.ev('water', { plot: i }); }), can, 'Needs the watering can from the shed');
          }
        }
        if (p.crop && !p.covered && this.day >= CONFIG.frostWarningDay) add(`cover_${i}`, `Plot ${n}: cover with straw against frost`, K.cover, 'farm', act(() => { p.covered = true; this.ev('cover', { plot: i }); }));
      });
      this.fence.forEach((ok, s) => { if (!ok) add(`mend_${s}`, `Mend fence section ${s + 1}`, K.mendFence, 'farm', act(() => { this.fence[s] = true; this.ev('mend', { seg: s }); })); });
    }
    if (at === 'bin') {
      const crops = this.cropsHeld(), finds = this.inv.oddity + this.dishes.length;
      add('ship_crops', `Ship your crops (${crops})`, 0, 'farm', act(() => {
        const v = this.inv.turnip * 6 + this.inv.sunberry * 9 + this.inv.moonbean * 11; // per crop (2 per harvest)
        this.coins += v; this.ev('ship', { what: 'crops', value: v, turnip: this.inv.turnip, sunberry: this.inv.sunberry, moonbean: this.inv.moonbean });
        this.inv.turnip = this.inv.sunberry = this.inv.moonbean = 0; this.say(`Shipped crops for ${v} coins.`);
      }), crops > 0, 'No crops');
      add('ship_finds', `Ship finds and dishes (${finds})`, 0, 'farm', act(() => {
        const v = this.inv.oddity * CONFIG.pay.oddity + this.dishes.reduce((s, x) => s + x, 0);
        this.coins += v; this.ev('ship', { what: 'finds', value: v }); this.inv.oddity = 0; this.dishes = []; this.say(`Shipped finds and dishes for ${v} coins.`);
      }), finds > 0, 'Nothing to ship');
    }
    if (PLACES[at].glade != null) {
      const i = PLACES[at].glade, o = this.woodsToday;
      if (o.oddities[i] && !o.taken[i]) add(`odd_${i}`, `Pick up ${o.oddities[i]}`, K.pickUp, 'explore', act(() => { o.taken[i] = true; this.inv.oddity++; this.ev('oddity', { glade: i, what: o.oddities[i] }); this.say(`You picked up ${o.oddities[i]}.`); }));
      if (o.seeds[i] && !o.gathered[i]) add(`seeds_${i}`, 'Gather rare moonbean seeds', K.gatherSeeds, 'explore', act(() => { o.gathered[i] = true; this.inv.rare_seed++; this.ev('rare_seed', { glade: i }); }));
      add(`linger_${i}`, 'Look around quietly', 15, 'explore', act(() => this.ev('linger', { glade: i })));
    }
    if (at === 'woods') add('woods_hint', 'Wander deeper into the woods', 10, 'explore', act(() => {
      const hidden = C.GLADES.map((g, i) => ({ g, i })).filter((x) => !this.glades[x.i]);
      if (hidden.length) { const { g } = hidden[0]; this.walkTo({ x: g.x, y: g.y }); } else this.say('You know every corner of these woods now.');
    }));
    if (at === 'ruin') {
      const room = this.ruinRoom;
      add('ruin_room', room < C.RUIN_ROOMS.length ? 'Explore deeper into the ruin' : 'Sit and listen in the ruin', K.ruinRoom, 'explore', act(() => {
        if (room < C.RUIN_ROOMS.length) { this.ruinRoom++; this.say(C.RUIN_ROOMS[room]); this.ev('ruin_room', { room }); }
        else { this.say('Warm wind, the smell of bread, and the brook singing far away.'); this.ev('ruin_room', { room, again: true }); }
      }));
    }
    if (at === 'library') {
      for (const b of C.BOOKS) add(`book_${b.id}`, `Read "${b.title}"${this.booksRead[b.id] >= b.pages.length - 1 ? ' (read)' : ''}`, 0, 'learn', () => { this.openView('book', { id: b.id, page: 0 }); this.ev('book_open', { book: b.id }); return true; });
    }
    if (at === 'workshop') {
      for (const id of this.recipesKnown) {
        const r = C.RECIPES[id], ok = Object.entries(r.needs).every(([k, n]) => this.inv[k] >= n);
        const needs = Object.entries(r.needs).map(([k, n]) => `${n} ${k === 'oddity' ? 'odd find' : k}`).join(' + ');
        add(`recipe_${id}`, `Try a recipe: ${r.name} (${needs})${this.recipesTried.has(id) ? ' · tried' : ''}`, K.recipe, 'learn', act(() => {
          let v = CONFIG.pay.recipeBonus;
          for (const [k, n] of Object.entries(r.needs)) { this.inv[k] -= n; v += n * (k === 'oddity' ? CONFIG.pay.oddity : k === 'turnip' ? 6 : k === 'sunberry' ? 9 : 11); }
          this.dishes.push(v); const fresh = !this.recipesTried.has(id); this.recipesTried.add(id);
          this.ev('recipe', { recipe: id, fresh }); this.say(`You made ${r.name.toLowerCase()}.`);
        }), ok, 'Missing ingredients');
      }
      for (const d of C.DECOR_ITEMS.filter((x) => !x.free)) add(`buy_${d.id}`, `Buy decoration: ${d.name} (${d.price} coins)`, K.buyDecor, 'decor', act(() => { this.coins -= d.price; this.decorOwned.add(d.id); this.ev('buy_decor', { item: d.id, price: d.price }); }), !this.decorOwned.has(d.id) && this.coins >= d.price, this.decorOwned.has(d.id) ? 'Owned' : 'Not enough coins');
      if (this.tools.can === 'broken') add('fix_can', 'Fix the watering can', K.fixCan, 'farm', act(() => { this.tools.can = 'carried'; this.toolsOutToday = true; this.ev('fix_can', {}); this.say('The watering can is fixed. You carry it with you.'); }));
      for (const s of ['turnip', 'sunberry']) {
        const c = CONFIG.crops[s];
        add(`seed_${s}`, `Buy ${c.name.toLowerCase()} seeds (${c.seedCost} coins)`, 0, 'learn', act(() => { this.coins -= c.seedCost; this.inv[c.seed]++; this.ev('buy_seed', { crop: s }); }), this.coins >= c.seedCost, 'Not enough coins');
      }
    }
    if (at === 'square') {
      for (const id of C.SQUARE_PEOPLE) {
        if (!this.villagerPresent(id)) continue;
        const v = C.VILLAGERS[id];
        add(`chat_${id}`, `Chat with ${v.name}, ${v.role}`, K.chat, 'village', act(() => {
          const n = this.chatCount[id] = (this.chatCount[id] || 0) + 1;
          this.say(`${v.name}: ${C.CHATS[id][(n - 1) % C.CHATS[id].length]}`);
          let gift = 0; if (n % CONFIG.pay.chatGiftEvery === 0) { gift = CONFIG.pay.chatGift; this.coins += gift; this.say(`${v.name} gives you a little thank-you gift (${gift} coins).`); }
          this.ev('chat', { who: id, n, gift });
        }));
      }
      for (const [d, o] of Object.entries(this.organize)) {
        if (o.accepted && !o.done && o.runDay === this.day) add(`organize_${d}`, d == 6 ? 'Open and run the festival' : `Run ${C.ORGANIZE[d].what}`, K.organize, 'village', act(() => {
          o.done = true; this.coins += CONFIG.pay.organizeThanks; this.ev('organize_done', { offerDay: Number(d) }); this.say(`Everyone had a lovely time. Wren thanks you (${CONFIG.pay.organizeThanks} coins).`);
        }, { festival: this.day === CONFIG.festivalDay }));
      }
      if (this.day === CONFIG.festivalDay) for (const f of C.FESTIVAL_EVENTS) add(`fest_${f.id}`, `${f.name}${this.festivalJoined.has(f.id) ? ' (again)' : ''}`, K.festivalEvent, 'village', act(() => {
        this.festivalJoined.add(f.id); this.coins += CONFIG.pay.festivalPrize; this.ev('festival_event', { event: f.id }); this.say(`${f.name.replace(/^\w+ /, '')}: what fun!`);
      }, { festival: true }));
    }
    if (at === 'board') {
      for (const r of this.requests.filter((q) => q.status === 'posted' && q.source === 'board' && q.day === this.day)) {
        if (!r.viewed) { r.viewed = true; this.ev('request_viewed', { id: r.id }); }
        const what = r.kind === 'hours' ? `${r.minutes} min` : `${r.crops} crop${r.crops > 1 ? 's' : ''}`;
        add(`accept_${r.id}`, `Accept: ${r.text} (${C.VILLAGERS[r.who].name}, ${what})`, 0, 'help', () => { this.command('action', `accept_${r.id}`); this.answerRequest(r, true); return true; });
        add(`pass_${r.id}`, `Pass on: ${r.text}`, 0, 'help', () => { this.command('action', `pass_${r.id}`); this.answerRequest(r, false); return true; });
      }
      for (const r of this.requests.filter((q) => q.status === 'accepted')) {
        if (r.kind === 'hours') add(`do_${r.id}`, `Do the job: ${r.text}`, r.minutes, 'help', act(() => this.finishRequest(r, { minutes: r.minutes })));
        else add(`give_${r.id}`, `Hand over ${r.crops} crop${r.crops > 1 ? 's' : ''}: ${r.text}`, 0, 'help', act(() => this.finishRequest(r, { crops: this.takeCrops(r.crops) })), this.cropsHeld() >= r.crops, 'Not enough crops');
      }
    }
    if (at === 'post') {
      add('write_note', 'Write a note to a player in another town', 0, 'post', () => this.openView('write'));
      add('read_notes', `Read notes from other towns (${this.notesReceived.length})`, 0, 'post', () => this.openView('notes'));
    }
    return A;
  }

  finishRequest(r, given) {
    r.status = 'done';
    let thanks = r.kind === 'hours' ? Math.round((r.minutes / 60) * CONFIG.pay.helpPerHour) : CONFIG.pay.cropJobThanks;
    this.coins += thanks;
    this.ev('request_done', { id: r.id, who: r.who, kind: r.kind, otto: !!r.otto, big: !!r.big, minutes: given.minutes || 0, crops: given.crops ? Object.values(given.crops).reduce((s, x) => s + x, 0) : 0, thanks });
    this.say(`${C.VILLAGERS[r.who].name} thanks you warmly (${thanks} coins).`);
  }

  viewActions() {
    const v = this.view, A = [];
    const add = (id, label, run, enabled = true) => A.push({ id, label, minutes: 0, enabled, run });
    if (v.kind === 'book') {
      const b = C.BOOKS.find((x) => x.id === v.id);
      if (v.page < b.pages.length - 1) add('next_page', 'Next page', () => {
        v.page++; this.booksRead[b.id] = Math.max(this.booksRead[b.id] ?? 0, v.page); this.ev('book_page', { book: b.id, page: v.page });
        if (v.page === b.pages.length - 1 && b.unlocks && !this.recipesKnown.includes(b.unlocks)) { this.recipesKnown.push(b.unlocks); this.say(`You learned a recipe: ${C.RECIPES[b.unlocks].name}. Try it at the workshop.`); }
        this.dirty = true;
      });
      add('close_book', 'Close the book', () => this.closeView());
    }
    if (v.kind === 'decor') {
      add('close_decor', 'Done decorating', () => this.closeView());
    }
    if (v.kind === 'write') {
      for (const [i, t] of C.NOTE_PRESETS.entries()) add(`note_${i}`, `Send: "${t}"`, () => this.start(`note_${i}`, 'Writing a note', CONFIG.cost.note, 'post', () => {
        this.mailSent.push({ kind: 'note', text: t, day: this.day }); this.ev('note_sent', { preset: i, text: t }); this.say('Your note is on its way to another town.');
      }), !this.busy && this.left() >= CONFIG.cost.note);
      add('close_write', 'Done', () => this.closeView());
    }
    if (v.kind === 'notes') add('close_notes', 'Done reading', () => this.closeView());
    return A;
  }

  // Decorating (O3): place an owned item in a room cell. Costs 5 min.
  placeDecor(cell, item, color) {
    if (!this.view || this.view.kind !== 'decor' || !this.decorOwned.has(item)) return false;
    return this.start('place_decor', 'Decorating', CONFIG.cost.placeDecor, 'decor', () => {
      const prev = this.room[cell];
      this.room[cell] = item ? { item, color } : null;
      this.ev('decor_place', { cell, item, color, replaced: prev?.item || null });
    });
  }
  clearDecor(cell) {
    if (!this.view || this.view.kind !== 'decor' || !this.room[cell]) return false;
    return this.start('remove_decor', 'Decorating', 1, 'decor', () => { this.ev('decor_remove', { cell, item: this.room[cell].item }); this.room[cell] = null; });
  }
}

export { PLOT_POS };
