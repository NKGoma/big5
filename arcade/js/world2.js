// World 2: Hungry Snake.
// Measures: E4 banking length, A2 rival snake (contested foods, theft, then
// chances to cut it off or let it eat), N1/N3 rockfall crash, N2 near misses.

import { CONFIG } from './config.js';
import { input, sound, text, wrap, Confetti, W, H } from './engine.js';
import { SetbackTracker, keyRate } from './track.js';
import { rng } from './util.js';

const C = CONFIG.w2;
const CELL = 30, OX = (W - C.cols * CELL) / 2, OY = 50;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const key = (c) => `${c.x},${c.y}`;
const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export class World2 {
  constructor(game) {
    this.g = game;
    this.log = game.log;
    this.r = rng(CONFIG.seed + 2);
    this.bot = CONFIG.bot ? { r: rng(CONFIG.bot * 104729), bankAt: 4 + Math.floor(rng(CONFIG.bot * 17)() * 7), greed: rng(CONFIG.bot * 31)() } : null;
    this.phase = 'intro';
    this.banked = 0;
    this.confetti = new Confetti();
    this.events = [];
    this.tracker = new SetbackTracker({ log: this.log, world: 2, series: null, pauses: game.pauses, baselineKeys: null });
  }

  start(t) { this.introAt = t; }

  resetSnake(waiting = true) {
    const cx = Math.floor(C.cols / 2), cy = Math.floor(C.rows / 2);
    this.snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
    this.dir = 'right'; this.queue = [];
    this.waiting = waiting;
  }

  resetRival() {
    this.rival = { body: [{ x: 3, y: 2 }, { x: 2, y: 2 }, { x: 1, y: 2 }, { x: 0, y: 2 }], dir: 'right', forced: 0, dash: false };
  }

  occupied(includeRival = true) {
    const s = new Set(this.snake.map(key));
    if (includeRival && this.rival) this.rival.body.forEach((c) => s.add(key(c)));
    return s;
  }

  freeCell(avoid = []) {
    const occ = this.occupied();
    for (const f of this.foods) occ.add(key(f));
    for (let i = 0; i < 400; i++) {
      const c = { x: Math.floor(this.r() * C.cols), y: Math.floor(this.r() * C.rows) };
      if (!occ.has(key(c)) && !avoid.some((a) => manhattan(a, c) < 3)) return c;
    }
    return { x: 0, y: 0 };
  }

  update(dt, t) {
    if (this.bot) this.botDrive(t);
    if (this.phase === 'intro') {
      if (input.took('button') || (this.bot && t - this.introAt > 600)) this.beginWarmup(t);
      return;
    }
    if (this.phase === 'between') {
      if (input.took('button') || (this.bot && t - this.betweenAt > 600)) this.beginMain(t);
      return;
    }
    if (this.phase === 'done') return;
    if (this.g.mode === 'party') this.confetti.update(dt);
    for (const k of ['up', 'down', 'left', 'right']) if (input.took(k)) this.turn(k, t);
    if (input.took('button')) this.bank(t);
    if (this.crashUntil && t < this.crashUntil) return;
    if (this.crashUntil) { this.crashUntil = 0; this.resetSnake(true); this.respawnT = t; this.nextTick = t; if (this.pendingSetback) { this.tracker.respawned(t); this.pendingSetback = false; } }
    if (!this.nextTick) this.nextTick = t;
    while (t >= this.nextTick) { this.tick(this.nextTick); this.nextTick += C.tickMs; if (this.phase !== 'main' && this.phase !== 'warmup') break; }
    // rival dashes during the theft (moves twice per tick)
    if (this.phase === 'main') this.scripts(t);
    this.tracker.update(t);
    if (this.phase === 'warmup' && t - this.warmStart >= CONFIG.warmupMs * CONFIG.scale) this.endWarmup(t);
    if (this.phase === 'main' && t - this.mainStart >= C.durationMs * CONFIG.scale) this.finish(t);
  }

  turn(k, t) {
    if (this.waiting) { this.waiting = false; if (k === 'left') k = 'right'; }
    const last = this.queue.length ? this.queue[this.queue.length - 1] : this.dir;
    const [dx, dy] = DIRS[k], [lx, ly] = DIRS[last];
    if (dx === -lx && dy === -ly) return;
    if (k !== last && this.queue.length < 2) this.queue.push(k);
  }

  beginWarmup(t) {
    this.phase = 'warmup'; this.warmStart = t; this.nextTick = t;
    this.rival = null; this.foods = [];
    this.resetSnake(false);
    this.warm = { foods: 0, crashes: 0, moves: 0, optimal: 0, foodMs: [] };
    this.spawnFood(t);
  }

  endWarmup(t) {
    const w = this.warm;
    const base = { world: 2, foods: w.foods, crashes: w.crashes, efficiency: w.moves ? w.optimal / w.moves : null, msPerFood: w.foodMs.length ? w.foodMs.reduce((a, b) => a + b, 0) / w.foodMs.length : null, keysPer10s: keyRate(this.warmStart, t), ms: Math.round(t - this.warmStart) };
    this.tracker.baselineKeys = base.keysPer10s;
    this.log.log('warmup', base);
    this.phase = 'between'; this.betweenAt = t;
  }

  beginMain(t) {
    this.phase = 'main'; this.mainStart = t; this.nextTick = t;
    this.resetSnake(false); this.resetRival();
    this.foods = []; this.spawnFood(t); this.spawnRivalFood();
    const s = CONFIG.scale;
    this.script = [
      ...C.contested.map((at, i) => ({ at: at * s, kind: 'contested', i })),
      { at: C.theftAt * s, kind: 'theft' },
      ...C.nearMiss.map((at, i) => ({ at: at * s, kind: 'nearMiss', i })),
      { at: C.rockfallAt * s, kind: 'rockfall' },
    ].sort((a, b) => a.at - b.at);
    this.contestN = 0;
  }

  spawnFood(t) {
    const c = this.freeCell([this.snake[0]]);
    this.foods = this.foods.filter((f) => f.kind !== 'mine');
    this.foods.push({ ...c, kind: 'mine', t, dist: manhattan(c, this.snake[0]) });
  }

  spawnRivalFood() {
    this.foods = this.foods.filter((f) => f.kind !== 'rival');
    this.foods.push({ ...this.freeCell([this.snake[0]]), kind: 'rival' });
  }

  // ------------------------------------------------------------------ scripted events
  scripts(t) {
    const el = t - this.mainStart;
    while (this.script.length && el >= this.script[0].at) {
      const ev = this.script[0];
      if (this.waiting || this.crashUntil || this.rival.forced || this.foods.some((f) => f.kind === 'contested')) {
        // wait for a clean moment; contested foods run one at a time
        if (el - ev.at < 8000 * CONFIG.scale) break;
      }
      this.script.shift();
      if (ev.kind === 'contested') this.spawnContested(t);
      else if (ev.kind === 'theft') this.startTheft(t);
      else if (ev.kind === 'nearMiss') this.nearMiss(t, ev.i);
      else if (ev.kind === 'rockfall') this.rockfall(t);
    }
    // contested food timeout
    for (const f of this.foods) if (f.kind === 'contested' && t - f.t > 10000) this.resolveContested(f, 'expired', t);
  }

  spawnContested(t) {
    const h = this.snake[0], r = this.rival.body[0];
    const occ = this.occupied();
    const cands = [];
    for (let x = 0; x < C.cols; x++) for (let y = 0; y < C.rows; y++) {
      const c = { x, y };
      const dp = manhattan(c, h), dr = manhattan(c, r);
      if (!occ.has(key(c)) && Math.abs(dp - dr) <= 1 && dp >= 5 && dp <= 12) cands.push(c);
    }
    const c = cands.length ? cands[Math.floor(this.r() * cands.length)] : this.freeCell();
    const idx = this.contestN++;
    const afterTheft = !!this.theftDone;
    const f = { ...c, kind: 'contested', t, idx, afterTheft, distPlayer: manhattan(c, h), distRival: manhattan(c, r), minPlayerDist: manhattan(c, h) };
    this.foods.push(f);
    this.log.log('contested_spawn', { world: 2, idx, afterTheft, simT: Math.round(t), distPlayer: f.distPlayer, distRival: f.distRival });
  }

  resolveContested(f, who, t) {
    this.foods = this.foods.filter((x) => x !== f);
    // "cut off": after the theft, the player blocked the rival's way or took the food first
    this.log.log('contested', { world: 2, idx: f.idx, afterTheft: f.afterTheft, outcome: who, ms: Math.round(t - f.t), approached: f.minPlayerDist < f.distPlayer - 2, blocks: f.blocks || 0 });
  }

  startTheft(t) {
    const mine = this.foods.find((f) => f.kind === 'mine');
    this.rival.theft = { food: mine, t };
    this.rival.dash = true;
    this.log.log('theft_start', { world: 2, simT: Math.round(t) });
  }

  nearMiss(t, i) {
    // The rival zips across just in front of the player's head.
    const h = this.snake[0];
    const [dx, dy] = DIRS[this.dir];
    const cross = { x: h.x + dx * 2, y: h.y + dy * 2 };
    const perp = dx !== 0 ? ['down', 'up'] : ['right', 'left'];
    let dir = perp[0];
    const [px, py] = DIRS[dir];
    let start = { x: cross.x - px * 3, y: cross.y - py * 3 };
    if (start.x < 0 || start.y < 0 || start.x >= C.cols || start.y >= C.rows) { dir = perp[1]; const [qx, qy] = DIRS[dir]; start = { x: cross.x - qx * 3, y: cross.y - qy * 3 }; }
    const [mx, my] = DIRS[dir];
    const clamp = (c) => ({ x: Math.max(0, Math.min(C.cols - 1, c.x)), y: Math.max(0, Math.min(C.rows - 1, c.y)) });
    this.rival.body = [0, 1, 2, 3].map((k) => clamp({ x: start.x - mx * k, y: start.y - my * k }));
    this.rival.dir = dir; this.rival.forced = 8;
    this.immuneUntil = t + 1500;
    this.flash = t;
    sound.sfx('whoosh');
    this.log.log('near_miss', { world: 2, idx: i, simT: Math.round(t), length: this.snake.length });
  }

  rockfall(t) {
    const h = this.snake[0];
    const [dx, dy] = DIRS[this.dir];
    this.rocks = { cells: [{ x: h.x + dx, y: h.y + dy }, { x: h.x + dx * 2, y: h.y + dy * 2 }], t };
    this.tracker.trigger(t, { kind: 'rockfall', lengthLost: this.snake.length - 3 });
    this.pendingSetback = true;
    this.crash(t, 'rockfall');
  }

  // ------------------------------------------------------------------ tick
  tick(t) {
    if (this.waiting) return;
    if (this.queue.length) this.dir = this.queue.shift();
    const h = this.snake[0];
    const [dx, dy] = DIRS[this.dir];
    const n = { x: h.x + dx, y: h.y + dy };
    const out = n.x < 0 || n.y < 0 || n.x >= C.cols || n.y >= C.rows;
    const self = this.snake.slice(0, -1).some((c) => c.x === n.x && c.y === n.y);
    const rivalHit = this.rival && !(this.immuneUntil > t) && this.rival.body.some((c) => c.x === n.x && c.y === n.y);
    if (out || self || rivalHit) return this.crash(t, out ? 'wall' : self ? 'self' : 'rival');
    this.snake.unshift(n);
    if (this.phase === 'warmup') this.warm.moves++;
    let ate = false;
    for (const f of [...this.foods]) {
      if (f.x !== n.x || f.y !== n.y) continue;
      if (f.kind === 'mine') {
        ate = true; sound.sfx('coin');
        if (this.phase === 'warmup') { this.warm.foods++; this.warm.optimal += f.dist; this.warm.foodMs.push(t - f.t); }
        this.foods = this.foods.filter((x) => x !== f);
        this.spawnFood(t);
      } else if (f.kind === 'contested') {
        ate = true; sound.sfx('coin');
        this.resolveContested(f, 'player', t);
      }
    }
    if (!ate) this.snake.pop();
    // contested: track approach and blocking
    for (const f of this.foods) if (f.kind === 'contested') f.minPlayerDist = Math.min(f.minPlayerDist, manhattan(n, f));
    if (this.rival) this.rivalTick(t);
  }

  rivalTick(t) {
    const R = this.rival;
    const steps = R.dash ? 2 : 1;
    for (let s = 0; s < steps; s++) {
      const h = R.body[0];
      let dir = R.dir;
      if (R.forced > 0) { R.forced--; }
      else {
        let target = this.foods.find((f) => f.kind === 'contested') || this.foods.find((f) => f.kind === 'rival');
        if (R.theft) {
          // the theft always happens: if the player eats the food first, the rival goes for the next one
          if (!this.foods.includes(R.theft.food)) R.theft.food = this.foods.find((f) => f.kind === 'mine');
          if (t - R.theft.t > 6000 && !R.theft.jumped) {
            R.theft.jumped = true;
            const fd = R.theft.food;
            const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: fd.x + dx, y: fd.y + dy })).find((c) => c.x >= 0 && c.y >= 0 && c.x < C.cols && c.y < C.rows && !this.snake.some((q) => q.x === c.x && q.y === c.y));
            if (spot) R.body = [spot, ...R.body.slice(0, -1)];
          }
          target = R.theft.food;
        }
        dir = this.chooseDir(h, R.dir, target, R.body, true);
      }
      if (!dir) return;
      const [dx, dy] = DIRS[dir];
      const n = { x: h.x + dx, y: h.y + dy };
      if (n.x < 0 || n.y < 0 || n.x >= C.cols || n.y >= C.rows) { R.forced = 0; return; }
      if (this.snake.some((c) => c.x === n.x && c.y === n.y)) {
        // the player's body is in the way: count blocks on contested food
        for (const f of this.foods) if (f.kind === 'contested' && f.afterTheft) f.blocks = (f.blocks || 0) + 1;
        R.forced = 0;
        return;
      }
      R.dir = dir;
      R.body.unshift(n);
      let ate = false;
      for (const f of [...this.foods]) {
        if (f.x !== n.x || f.y !== n.y) continue;
        if (f.kind === 'rival') { ate = true; this.spawnRivalFood(); }
        else if (f.kind === 'contested') { ate = true; this.resolveContested(f, 'rival', t); }
        else if (f.kind === 'mine' && R.theft && R.theft.food === f) {
          ate = true; this.foods = this.foods.filter((x) => x !== f); this.spawnFood(t);
          this.log.log('theft', { world: 2, simT: Math.round(t), ms: Math.round(t - R.theft.t) });
          R.theft = null; R.dash = false; this.theftDone = true; this.stolenFlash = t;
        }
      }
      if (!ate || R.body.length > 9) R.body.pop();
    }
  }

  // Greedy step toward a target, avoiding walls, bodies and reversing.
  chooseDir(h, cur, target, body, avoidPlayer) {
    const blocked = new Set(body.slice(0, -1).map(key));
    if (avoidPlayer) this.snake.forEach((c) => blocked.add(key(c)));
    else if (this.rival) this.rival.body.forEach((c) => blocked.add(key(c)));
    const [cx, cy] = DIRS[cur];
    const opts = Object.keys(DIRS).filter((d) => {
      const [dx, dy] = DIRS[d];
      if (dx === -cx && dy === -cy) return false;
      const n = { x: h.x + dx, y: h.y + dy };
      return n.x >= 0 && n.y >= 0 && n.x < C.cols && n.y < C.rows && !blocked.has(key(n));
    });
    if (!opts.length) return null;
    if (!target) return opts.includes(cur) ? cur : opts[0];
    opts.sort((a, b) => manhattan({ x: h.x + DIRS[a][0], y: h.y + DIRS[a][1] }, target) - manhattan({ x: h.x + DIRS[b][0], y: h.y + DIRS[b][1] }, target));
    return opts[0];
  }

  crash(t, cause) {
    sound.sfx('crash');
    const lost = this.snake.length - 3;
    if (this.phase === 'warmup') { this.warm.crashes++; this.resetSnake(true); return; }
    this.log.log('crash', { world: 2, cause, lost, simT: Math.round(t) });
    this.crashUntil = t + 1200;
    this.crashAt = t;
  }

  bank(t) {
    if (this.waiting || this.crashUntil) return;
    const len = this.snake.length;
    if (len <= 3) return;
    const pts = (len - 3) * C.pointsPerBankedCell;
    if (this.phase === 'main') {
      this.banked += pts; this.g.addScore(pts * 10);
      this.log.log('bank', { world: 2, length: len, simT: Math.round(t), sinceStartMs: Math.round(t - this.mainStart) });
    } else this.log.log('bank_warmup', { world: 2, length: len });
    this.snake = this.snake.slice(0, 3);
    if (this.g.skins.bank === 'Gong Bank') { sound.tone(120, 0.5, 'sine', 0.1); } else sound.sfx('bank');
    this.bankFlash = t;
  }

  finish(t) {
    this.tracker.finish(t);
    for (const f of this.foods) if (f.kind === 'contested') this.resolveContested(f, 'expired', t);
    for (const ev of this.script) this.log.log('script_missed', { world: 2, kind: ev.kind });
    this.log.log('world_end', { world: 2, simT: Math.round(t), banked: this.banked, unbanked: this.snake.length - 3, target: C.targetScore, reached: this.banked >= C.targetScore });
    this.phase = 'done';
    this.done({});
  }

  // ------------------------------------------------------------------ bot
  botDrive(t) {
    if (this.phase !== 'main' && this.phase !== 'warmup') return;
    if (this.waiting) { input.tap('right'); return; }
    if (this.crashUntil) return;
    if (this.botNext && t < this.botNext) return;
    this.botNext = t + C.tickMs * 0.9;
    const b = this.bot;
    const contested = this.foods.find((f) => f.kind === 'contested');
    let target = this.foods.find((f) => f.kind === 'mine');
    if (contested) { contested.botGo ??= b.r() < b.greed; if (contested.botGo) target = contested; }
    const d = this.chooseDir(this.snake[0], this.queue[this.queue.length - 1] || this.dir, target, this.snake, false);
    if (d && d !== this.dir) input.tap(d);
    if (this.snake.length >= b.bankAt + (b.r() < 0.3 ? 4 : 0)) input.tap('button');
  }

  // ------------------------------------------------------------------ draw
  draw(ctx, t) {
    const party = this.g.mode === 'party';
    ctx.fillStyle = party ? `hsl(${(t / 30) % 360} 60% 22%)` : '#1f3b2c';
    ctx.fillRect(0, 0, W, H);
    for (let x = 0; x < C.cols; x++) for (let y = 0; y < C.rows; y++) {
      ctx.fillStyle = (x + y) % 2 ? (party ? 'rgba(255,255,255,0.06)' : '#244634') : (party ? 'rgba(255,255,255,0.02)' : '#21402f');
      ctx.fillRect(OX + x * CELL, OY + y * CELL, CELL, CELL);
    }
    if (party) {
      // crowd along the bottom edge
      for (let i = 0; i < 32; i++) {
        const bob = Math.abs(Math.sin(t / 150 + i)) * 6;
        ctx.fillStyle = `hsl(${i * 37} 70% 60%)`;
        ctx.beginPath(); ctx.arc(15 + i * 30, H - 10 - bob, 8, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (this.phase === 'intro') return this.card(ctx, 'World 2: Hungry Snake', ['Warm-up: 20 seconds on your own.', 'Arrows steer. Space banks your length as points. A crash loses any length you haven\'t banked.', 'Press Space to start']);
    if (this.phase === 'between') return this.card(ctx, 'Warm-up done!', [`Bank ${C.targetScore} points to reach the target.`, 'A rival snake shares the field. Golden food can be eaten by either of you.', 'Press Space to start']);
    // foods
    for (const f of this.foods) {
      const x = OX + f.x * CELL + CELL / 2, y = OY + f.y * CELL + CELL / 2;
      if (f.kind === 'mine') { ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#3c9a3c'; ctx.fillRect(x - 1, y - 14, 3, 6); }
      else if (f.kind === 'rival') { ctx.fillStyle = '#8f7bd6'; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); }
      else { const p = 10 + Math.sin(t / 120) * 2; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(x, y, p, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    // rival
    if (this.rival) this.rival.body.forEach((c, i) => {
      ctx.fillStyle = i === 0 ? '#6a54c4' : '#8f7bd6';
      ctx.fillRect(OX + c.x * CELL + 2, OY + c.y * CELL + 2, CELL - 4, CELL - 4);
      if (i === 0) { ctx.fillStyle = '#fff'; ctx.fillRect(OX + c.x * CELL + 8, OY + c.y * CELL + 8, 5, 5); ctx.fillRect(OX + c.x * CELL + 17, OY + c.y * CELL + 8, 5, 5); }
    });
    // player
    const ember = this.g.skins.skin === 'Ember Scales';
    if (!this.crashUntil) this.snake.forEach((c, i) => {
      ctx.fillStyle = i === 0 ? (ember ? '#ff7a2f' : '#3fd16a') : (ember ? (i % 2 ? '#e0581c' : '#c9461a') : (i % 2 ? '#2fae55' : '#28994a'));
      ctx.fillRect(OX + c.x * CELL + 1, OY + c.y * CELL + 1, CELL - 2, CELL - 2);
      if (i === 0) { ctx.fillStyle = '#111'; ctx.fillRect(OX + c.x * CELL + 8, OY + c.y * CELL + 8, 5, 5); ctx.fillRect(OX + c.x * CELL + 17, OY + c.y * CELL + 8, 5, 5); }
    });
    // rocks
    if (this.rocks && t - this.rocks.t < 1200) for (const c of this.rocks.cells) {
      const k = Math.min(1, (t - this.rocks.t) / 250);
      ctx.fillStyle = '#8a8178'; ctx.beginPath(); ctx.arc(OX + c.x * CELL + CELL / 2, OY + c.y * CELL + CELL / 2 - (1 - k) * 80, 13, 0, Math.PI * 2); ctx.fill();
    }
    if (this.crashUntil) text(ctx, 'Crash!', W / 2, H / 2, { size: 40, align: 'center', stroke: '#000' });
    if (this.flash && t - this.flash < 300) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 0, W, H); }
    if (this.stolenFlash && t - this.stolenFlash < 1500) text(ctx, 'The rival snatched your food!', W / 2, OY + 30, { size: 22, align: 'center', stroke: '#000' });
    if (this.waiting) text(ctx, 'Press an arrow to go', W / 2, H / 2 + 50, { size: 20, align: 'center', stroke: '#000' });
    if (party) this.confetti.draw(ctx);
    // HUD
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, 34);
    text(ctx, `Score ${this.g.score}`, 14, 17, { size: 16 });
    if (this.phase === 'main') {
      text(ctx, `Banked ${this.banked} / ${C.targetScore}`, 180, 17, { size: 16, color: '#ffd84a' });
      text(ctx, `Length ${this.snake.length}`, 380, 17, { size: 16, color: '#9ff0b4' });
      const left = Math.max(0, C.durationMs * CONFIG.scale - (t - this.mainStart));
      text(ctx, `${Math.ceil(left / 1000)} s`, W - 14, 17, { size: 16, align: 'right' });
    } else text(ctx, `Warm-up ${Math.max(0, Math.ceil((CONFIG.warmupMs * CONFIG.scale - (t - this.warmStart)) / 1000))} s`, W - 14, 17, { size: 16, align: 'right' });
    if (this.bankFlash && t - this.bankFlash < 600) text(ctx, 'Banked!', W / 2, H - 20, { size: 20, align: 'center', color: '#ffd84a', stroke: '#000' });
  }

  card(ctx, title, lines) {
    ctx.fillStyle = 'rgba(10,10,20,0.85)'; ctx.fillRect(120, 110, W - 240, 300);
    text(ctx, title, W / 2, 150, { size: 28, align: 'center' });
    let y = 205;
    for (const l of lines) { wrap(ctx, l, W / 2, y, W - 320, 24, { size: 17, align: 'center', color: '#f2efe6' }); y += l.length > 60 ? 70 : 44; }
  }
}
