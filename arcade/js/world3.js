// World 3: Maze Chase (lantern-lit maze, hounds, a scare-seed power-up).
// Measures: O2 weird sections, C3 map preview, N2 chaser lunges,
// N1/N3 hidden chaser.

import { CONFIG } from './config.js';
import { input, sound, text, wrap, Confetti, W, H } from './engine.js';
import { Series, SetbackTracker, keyRate } from './track.js';
import { rng } from './util.js';

const C = CONFIG.w3;
const COLS = 25, ROWS = 15, CELL = 32, OX = (W - COLS * CELL) / 2, OY = 46;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
const WEIRD = [{ x0: 2, y0: 9, x1: 6, y1: 12 }, { x0: 18, y0: 2, x1: 22, y1: 5 }, { x0: 18, y0: 9, x1: 22, y1: 12 }];

// Maze: recursive backtracker + loops, a sealed "weird" room with one door,
// then a pass that reconnects anything the room cut off.
export function makeMaze(seed, weird) {
  const r = rng(seed);
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill('#'));
  const stack = [[1, 1]]; g[1][1] = '.';
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [x + dx, y + dy, dx, dy]).filter(([nx, ny]) => nx > 0 && ny > 0 && nx < COLS - 1 && ny < ROWS - 1 && g[ny][nx] === '#');
    if (!nb.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = nb[Math.floor(r() * nb.length)];
    g[y + dy / 2][x + dx / 2] = '.'; g[ny][nx] = '.'; stack.push([nx, ny]);
  }
  // loops make chases escapable
  for (let i = 0; i < 70; i++) {
    const x = 1 + Math.floor(r() * (COLS - 2)), y = 1 + Math.floor(r() * (ROWS - 2));
    if (g[y][x] !== '#') continue;
    if ((g[y][x - 1] === '.' && g[y][x + 1] === '.') || (g[y - 1][x] === '.' && g[y + 1][x] === '.')) g[y][x] = '.';
  }
  const w = weird;
  if (w) {
    // weird room
    for (let y = w.y0 - 1; y <= w.y1 + 1; y++) for (let x = w.x0 - 1; x <= w.x1 + 1; x++) {
      if (x <= 0 || y <= 0 || x >= COLS - 1 || y >= ROWS - 1) continue;
      const inside = x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1;
      g[y][x] = inside ? 'w' : '#';
    }
    // a couple of odd pillars
    g[w.y0 + 1][w.x0 + 1] = '#'; g[w.y1 - 1][w.x1 - 1] = '#';
    // one door, on the side facing the middle of the maze
    const doorX = w.x0 < COLS / 2 ? w.x1 + 1 : w.x0 - 1;
    const doorY = Math.floor((w.y0 + w.y1) / 2);
    g[doorY][doorX] = 'd';
    const step = w.x0 < COLS / 2 ? 1 : -1;
    for (let x = doorX + step; x > 0 && x < COLS - 1 && g[doorY][x] === '#'; x += step) g[doorY][x] = '.';
  }
  // centre start must be open
  g[7][12] = '.';
  // reconnect everything to the start
  const open = (c) => c !== '#';
  for (let pass = 0; pass < 200; pass++) {
    const seen = new Set(['12,7']); const q = [[12, 7]];
    while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of Object.values(DIRS)) { const nx = x + dx, ny = y + dy; if (open(g[ny]?.[nx]) && !seen.has(`${nx},${ny}`)) { seen.add(`${nx},${ny}`); q.push([nx, ny]); } } }
    let fixed = false;
    outer: for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
      if (!open(g[y][x]) || seen.has(`${x},${y}`)) continue;
      // open a wall next to this cell that touches a reachable cell (never in the weird ring)
      for (const [dx, dy] of Object.values(DIRS)) {
        const wx = x + dx, wy = y + dy;
        if (g[wy]?.[wx] !== '#' || wx <= 0 || wy <= 0 || wx >= COLS - 1 || wy >= ROWS - 1) continue;
        if (w && wx >= w.x0 - 1 && wx <= w.x1 + 1 && wy >= w.y0 - 1 && wy <= w.y1 + 1) continue;
        if (Object.values(DIRS).some(([ex, ey]) => seen.has(`${wx + ex},${wy + ey}`))) { g[wy][wx] = '.'; fixed = true; break outer; }
      }
    }
    if (!fixed) break;
  }
  return g;
}

export class World3 {
  constructor(game) {
    this.g = game;
    this.log = game.log;
    this.r = rng(CONFIG.seed + 3);
    this.bot = CONFIG.bot ? { r: rng(CONFIG.bot * 1299709), peek: rng(CONFIG.bot * 13)(), weird: rng(CONFIG.bot * 23)() } : null;
    this.phase = 'intro';
    this.lives = C.lives;
    this.round = -1;
    this.confetti = new Confetti();
    this.dist = new Series(100);
    this.tracker = new SetbackTracker({ log: this.log, world: 3, series: this.dist, pauses: game.pauses, baselineKeys: null });
  }

  start(t) { this.introAt = t; }

  load(maze) {
    this.maze = maze.map((row) => [...row]);
    this.dots = new Set();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (this.maze[y][x] === '.' || this.maze[y][x] === 'w') this.dots.add(`${x},${y}`);
    this.seeds = new Set();
    for (const [x, y] of [[1, 1], [COLS - 2, 1], [1, ROWS - 2], [COLS - 2, ROWS - 2]]) {
      const c = this.nearestOpen(x, y);
      if (c && this.maze[c.y][c.x] !== 'w') { this.seeds.add(`${c.x},${c.y}`); this.dots.delete(`${c.x},${c.y}`); }
    }
    this.dots.delete('12,7');
    this.p = { x: 12, y: 7, dir: null, want: null };
  }

  nearestOpen(x, y) {
    let best = null, bd = 1e9;
    for (let yy = 1; yy < ROWS - 1; yy++) for (let xx = 1; xx < COLS - 1; xx++) {
      if (this.maze[yy][xx] === '#') continue;
      const d = Math.abs(xx - x) + Math.abs(yy - y);
      if (d < bd) { bd = d; best = { x: xx, y: yy }; }
    }
    return best;
  }

  isOpen(x, y) { const c = this.maze[y]?.[x]; return c != null && c !== '#'; }
  inWeird(x, y) { const w = WEIRD[Math.max(0, this.round)]; return this.round >= 0 && x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1; }

  // ------------------------------------------------------------------ flow
  update(dt, t) {
    if (this.bot) this.botDrive(t);
    if (this.g.mode === 'party') this.confetti.update(dt);
    switch (this.phase) {
      case 'intro':
        if (input.took('button') || (this.bot && t - this.introAt > 600)) { this.phase = 'warmup'; this.warmStart = t; this.load(makeMaze(CONFIG.seed + 99, null)); this.chasers = []; this.warm = { dots: 0 }; }
        return;
      case 'warmup':
        this.move(dt, t);
        if (t - this.warmStart >= CONFIG.warmupMs * CONFIG.scale) {
          const base = { world: 3, dots: this.warm.dots, dotsPerSec: this.warm.dots / ((t - this.warmStart) / 1000), keysPer10s: keyRate(this.warmStart, t), ms: Math.round(t - this.warmStart) };
          this.tracker.baselineKeys = base.keysPer10s;
          this.log.log('warmup', base);
          this.nextRound(t);
        }
        return;
      case 'ready': {
        // C3: optional map preview while the round clock runs; no chasers yet
        if (input.took('up')) { this.previewing = !this.previewing; if (this.previewing) this.previewFrom = t; else this.previewMs += t - this.previewFrom; }
        if (input.took('button') || t - this.roundStart > 15000 * CONFIG.scale) {
          if (this.previewing) { this.previewMs += t - this.previewFrom; this.previewing = false; }
          this.log.log('preview', { world: 3, round: this.round, previewMs: Math.round(this.previewMs), readyMs: Math.round(t - this.roundStart), autoStart: t - this.roundStart > 15000 * CONFIG.scale });
          this.phase = 'play'; this.playStart = t; this.spawnChasers();
        }
        return;
      }
      case 'play': this.play(dt, t); return;
      case 'caught':
        if (t >= this.caughtUntil) {
          this.p = { x: 12, y: 7, dir: null, want: null };
          this.spawnChasers();
          this.phase = this.lives <= 0 ? 'gameover' : 'play';
          // after a game over the restart is measured from the continue
          if (this.pendingSetback && this.phase === 'play') { this.tracker.respawned(t); this.pendingSetback = false; }
          if (this.phase === 'gameover') this.gameoverAt = t;
        }
        return;
      case 'gameover':
        if (input.took('button') || (this.bot && t - this.gameoverAt > 500)) {
          this.lives = C.lives; this.g.addScore(-200); this.log.log('continue', { world: 3, simT: Math.round(t) }); this.phase = 'play';
          if (this.pendingSetback) { this.tracker.respawned(t); this.pendingSetback = false; }
        }
        return;
      case 'roundEnd':
        if (t > this.roundEndAt + 1500) this.nextRound(t);
        return;
      default: return;
    }
  }

  nextRound(t) {
    this.round++;
    if (this.round >= 3) return this.finish(t);
    this.load(makeMaze(CONFIG.seed + 10 * this.round, WEIRD[this.round]));
    this.phase = 'ready'; this.roundStart = t; this.previewMs = 0; this.previewing = false;
    this.roundDots = 0;
    this.weird = { entered: false, insideMs: 0, since: null, visits: 0 };
    this.power = 0;
    this.script = [...C.lunges.filter((l) => l.round === this.round).map((l) => ({ ...l, kind: 'lunge' })), ...(C.hiddenChaser.round === this.round ? [{ ...C.hiddenChaser, kind: 'hidden' }] : [])];
  }

  spawnChasers() {
    const n = 2;
    const corners = [[1, 1], [COLS - 2, ROWS - 2], [COLS - 2, 1]];
    this.chasers = corners.slice(0, n).map(([x, y], i) => { const c = this.nearestOpen(x, y); return { x: c.x, y: c.y, dir: null, speed: C.chaserSpeed, i, mode: 'chase', home: c }; });
  }

  play(dt, t) {
    this.move(dt, t);
    this.moveChasers(dt, t);
    // weird section (O2)
    const pc = { x: Math.round(this.p.x), y: Math.round(this.p.y) };
    const inside = this.inWeird(pc.x, pc.y);
    if (inside && this.weird.since == null) { this.weird.since = t; this.weird.visits++; if (!this.weird.entered) { this.weird.entered = true; this.log.log('weird_enter', { world: 3, round: this.round, simT: Math.round(t) }); } }
    if (!inside && this.weird.since != null) { this.weird.insideMs += t - this.weird.since; this.weird.since = null; }
    // distance to nearest chaser (N1/N2 safety)
    const d = Math.min(...this.chasers.map((c) => Math.hypot(c.x - this.p.x, c.y - this.p.y)));
    this.dist.sample(t, d);
    // catches
    for (const c of this.chasers) {
      if (Math.hypot(c.x - this.p.x, c.y - this.p.y) > 0.6) continue;
      if (this.power > t && c.mode !== 'home') { c.mode = 'home'; c.x = c.home.x; c.y = c.home.y; c.dir = null; this.g.addScore(100); sound.sfx('hop'); continue; }
      if (this.immuneUntil > t || c.lunge) continue;
      this.caught(t, c.hidden ? 'hidden' : 'chaser');
      return;
    }
    this.scripts(t);
    this.tracker.update(t);
    // N2: distance kept from the hounds in the 10 s after a lunge vs the player's own average
    const nm = this.nmPending;
    if (nm && t >= nm.t + CONFIG.afterSetbackWindowMs) {
      this.nmPending = null;
      this.log.log('near_miss_after', { world: 3, round: nm.round, distAfter: this.dist.mean(nm.t + 2500, t), distAvg: this.dist.mean(this.warmStart, nm.t) });
    }
    const el = t - this.roundStart;
    if (this.roundDots >= C.roundGoal || el >= C.roundMs * CONFIG.scale) this.endRound(t, this.roundDots >= C.roundGoal);
  }

  caught(t, cause) {
    sound.sfx('crash');
    this.lives--;
    this.log.log('life_lost', { world: 3, round: this.round, cause, simT: Math.round(t) });
    this.phase = 'caught'; this.caughtUntil = t + 1200; this.caughtAt = t;
    this.immuneUntil = t + 2600;
  }

  scripts(t) {
    const el = t - this.roundStart;
    if (!this.script.length || el < this.script[0].at * CONFIG.scale) return;
    const ev = this.script.shift();
    if (ev.kind === 'lunge') this.lunge(t);
    else if (ev.kind === 'hidden') this.hidden(t);
  }

  // Path distance (BFS) from a cell, used to place scripted chasers.
  bfs(sx, sy) {
    const dist = new Map([[`${sx},${sy}`, 0]]); const q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); const d = dist.get(`${x},${y}`); for (const [dx, dy] of Object.values(DIRS)) { const nx = x + dx, ny = y + dy; if (this.isOpen(nx, ny) && !dist.has(`${nx},${ny}`)) { dist.set(`${nx},${ny}`, d + 1); q.push([nx, ny]); } } }
    return dist;
  }

  lunge(t) {
    // N2: a chaser bursts out of the dark at the player and pulls up short.
    const px = Math.round(this.p.x), py = Math.round(this.p.y);
    const dist = this.bfs(px, py);
    const spots = [...dist.entries()].filter(([, d]) => d === 5).map(([k]) => k.split(',').map(Number));
    const c = this.chasers.reduce((a, b) => (Math.hypot(a.x - px, a.y - py) < Math.hypot(b.x - px, b.y - py) ? a : b));
    if (spots.length) { const [x, y] = spots[Math.floor(this.r() * spots.length)]; c.x = x; c.y = y; c.dir = null; }
    c.lunge = { t, until: t + 2500 }; c.speed = C.chaserSpeed * 2.4;
    this.immuneUntil = t + 2500;
    sound.sfx('whoosh');
    this.log.log('near_miss', { world: 3, round: this.round, simT: Math.round(t) });
    this.nmPending = { t, round: this.round };
  }

  hidden(t) {
    // N1/N3: a hidden chaser waits in the dark right behind the player.
    const px = Math.round(this.p.x), py = Math.round(this.p.y);
    const back = this.p.dir ? OPP[this.p.dir] : 'left';
    const opts = [back, ...Object.keys(DIRS)].map((d) => ({ x: px + DIRS[d][0], y: py + DIRS[d][1] })).filter((c) => this.isOpen(c.x, c.y));
    const spot = opts[0] || { x: px, y: py };
    this.chasers.push({ x: spot.x, y: spot.y, dir: null, speed: C.chaserSpeed * 1.6, i: 9, mode: 'chase', home: spot, hidden: true });
    this.tracker.trigger(t, { kind: 'hidden_chaser', round: this.round });
    this.pendingSetback = true;
    this.immuneUntil = 0;
    this.caught(t, 'hidden');
  }

  endRound(t, cleared) {
    if (this.weird.since != null) { this.weird.insideMs += t - this.weird.since; this.weird.since = null; }
    for (const ev of this.script) this.log.log('script_missed', { world: 3, round: this.round, kind: ev.kind });
    this.log.log('round', { world: 3, round: this.round, cleared, dots: this.roundDots, ms: Math.round(t - this.roundStart), weirdEntered: this.weird.entered, weirdMs: Math.round(this.weird.insideMs), weirdVisits: this.weird.visits, previewMs: Math.round(this.previewMs) });
    if (cleared) this.g.addScore(300);
    this.phase = 'roundEnd'; this.roundEndAt = t; this.roundCleared = cleared;
  }

  finish(t) {
    this.tracker.finish(t);
    this.log.log('world_end', { world: 3, simT: Math.round(t), lives: this.lives });
    this.phase = 'done';
    this.done({});
  }

  // ------------------------------------------------------------------ movement
  move(dt, t) {
    const p = this.p;
    for (const k of ['up', 'down', 'left', 'right']) if (input.took(k) || (input.isDown(k) && p.want !== k && !this.bot)) p.want = k;
    this.stepEntity(p, C.speed * dt, (cx, cy, cur) => {
      if (p.want && this.isOpen(cx + DIRS[p.want][0], cy + DIRS[p.want][1])) return p.want;
      if (cur && this.isOpen(cx + DIRS[cur][0], cy + DIRS[cur][1])) return cur;
      return null;
    });
    const k = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (Math.abs(p.x - Math.round(p.x)) < 0.2 && Math.abs(p.y - Math.round(p.y)) < 0.2) {
      if (this.dots.delete(k)) { sound.sfx('coin'); if (this.phase === 'warmup') this.warm.dots++; else { this.roundDots++; this.g.addScore(10); } }
      if (this.seeds?.delete(k)) { this.power = t + 6000; sound.sfx('bank'); for (const c of this.chasers) if (c.mode === 'chase') c.dir = c.dir ? OPP[c.dir] : null; }
    }
  }

  // Grid movement: travel between cell centres; decide at centres.
  stepEntity(e, dist, decide) {
    let guard = 0;
    while (dist > 1e-6 && guard++ < 10) {
      const atCentre = Math.abs(e.x - Math.round(e.x)) < 1e-6 && Math.abs(e.y - Math.round(e.y)) < 1e-6;
      if (atCentre) {
        e.x = Math.round(e.x); e.y = Math.round(e.y);
        const d = decide(e.x, e.y, e.dir);
        e.dir = d;
        if (!d) return;
      } else if (!e.dir) { e.x = Math.round(e.x); e.y = Math.round(e.y); continue; }
      const [dx, dy] = DIRS[e.dir];
      // distance to the next cell centre along dir
      const pos = dx ? e.x : e.y, sgn = dx || dy;
      const next = sgn > 0 ? Math.floor(pos + 1e-9) + 1 : Math.ceil(pos - 1e-9) - 1;
      const toCentre = Math.abs(next - pos);
      const m = Math.min(dist, toCentre);
      e.x += dx * m; e.y += dy * m; dist -= m;
      if (Math.abs(e.x - Math.round(e.x)) < 1e-6) e.x = Math.round(e.x);
      if (Math.abs(e.y - Math.round(e.y)) < 1e-6) e.y = Math.round(e.y);
      // reversing mid-cell is always allowed for the player
      if (e === this.p && e.want && e.dir && e.want === OPP[e.dir]) e.dir = e.want;
    }
  }

  moveChasers(dt, t) {
    const scared = this.power > t;
    for (const c of this.chasers) {
      if (c.mode === 'home') { c.mode = 'chase'; }
      if (c.lunge && t > c.lunge.until) { c.lunge = null; c.speed = C.chaserSpeed; }
      const lungeClose = c.lunge && Math.hypot(c.x - this.p.x, c.y - this.p.y) < 1.6;
      if (lungeClose && !c.lunge.stopped) { c.lunge.stopped = true; c.lunge.until = Math.min(c.lunge.until, t + 900); c.dir = c.dir ? OPP[c.dir] : null; }
      const fleeing = scared || (c.lunge && c.lunge.stopped);
      this.stepEntity(c, c.speed * (scared ? 0.6 : 1) * dt, (cx, cy, cur) => {
        const opts = Object.keys(DIRS).filter((d) => this.isOpen(cx + DIRS[d][0], cy + DIRS[d][1]) && d !== OPP[cur]);
        const all = opts.length ? opts : Object.keys(DIRS).filter((d) => this.isOpen(cx + DIRS[d][0], cy + DIRS[d][1]));
        if (!all.length) return null;
        if (!c.lunge && this.r() < 0.2) return all[Math.floor(this.r() * all.length)];
        const score = (d) => Math.hypot(cx + DIRS[d][0] - this.p.x, cy + DIRS[d][1] - this.p.y);
        all.sort((a, b) => (fleeing ? score(b) - score(a) : score(a) - score(b)));
        return all[0];
      });
    }
  }

  // ------------------------------------------------------------------ bot
  botDrive(t) {
    const b = this.bot;
    if (this.phase === 'ready') {
      this.botReady ??= { peek: b.r() < b.peek, dur: 500 + b.r() * 3000, started: t };
      const s = this.botReady;
      if (s.peek && !this.previewing && !s.peeked) { input.tap('up'); s.peeked = true; }
      if (t - s.started > (s.peek ? s.dur : 300)) { input.tap('button'); this.botReady = null; }
      return;
    }
    if (this.phase !== 'play' && this.phase !== 'warmup') return;
    const p = this.p;
    if (this.botP !== p) { this.botP = p; this.botAt = null; }
    if (Math.abs(p.x - Math.round(p.x)) > 0.05 || Math.abs(p.y - Math.round(p.y)) > 0.05) return;
    const px = Math.round(p.x), py = Math.round(p.y);
    if (this.botAt === `${px},${py}`) return;
    this.botAt = `${px},${py}`;
    const w = WEIRD[Math.max(0, this.round)];
    this.botWeird ??= {};
    if (this.botWeird[this.round] == null) this.botWeird[this.round] = b.r() < b.weird;
    const wantWeird = this.phase === 'play' && this.botWeird[this.round] && !this.weird.entered;
    // BFS to the nearest wanted cell, avoiding cells next to chasers
    const danger = new Set();
    for (const c of this.chasers || []) for (const [dx, dy] of [[0, 0], ...Object.values(DIRS)]) danger.add(`${Math.round(c.x) + dx},${Math.round(c.y) + dy}`);
    const prev = new Map([[`${px},${py}`, null]]); const q = [[px, py]]; let goal = null;
    while (q.length && !goal) {
      const [x, y] = q.shift();
      for (const [d, [dx, dy]] of Object.entries(DIRS)) {
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (!this.isOpen(nx, ny) || prev.has(k) || (danger.has(k) && this.power < t)) continue;
        prev.set(k, [x, y, d]);
        const good = wantWeird ? (nx >= w.x0 && nx <= w.x1 && ny >= w.y0 && ny <= w.y1) : this.dots.has(k);
        if (good) { goal = k; break; }
        q.push([nx, ny]);
      }
    }
    if (!goal) { const opts = Object.keys(DIRS).filter((d) => this.isOpen(px + DIRS[d][0], py + DIRS[d][1])); if (opts.length) input.tap(opts[Math.floor(b.r() * opts.length)]); return; }
    let k = goal, step = prev.get(k);
    while (step && `${step[0]},${step[1]}` !== `${px},${py}`) { k = `${step[0]},${step[1]}`; step = prev.get(k); }
    if (step) { p.want = step[2]; input.tap(step[2]); }
  }

  // ------------------------------------------------------------------ draw
  draw(ctx, t) {
    const party = this.g.mode === 'party';
    ctx.fillStyle = party ? '#2a0f3d' : '#0d1220'; ctx.fillRect(0, 0, W, H);
    if (this.phase === 'intro') return this.card(ctx, 'World 3: Maze Chase', ['Warm-up: 20 seconds in a quiet maze.', 'Arrows move. Collect glowing dots. Seeds scare the hounds for a while.', 'Press Space to start']);
    if (!this.maze) return;
    const showAll = this.phase === 'ready' && this.previewing;
    const t3 = this.phase === 'ready' && !showAll;
    // maze
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = this.maze[y][x];
      const sx = OX + x * CELL, sy = OY + y * CELL;
      const weird = this.round >= 0 && this.inWeird(x, y);
      if (c === '#') {
        const nearWeird = this.round >= 0 && WEIRD[this.round] && x >= WEIRD[this.round].x0 - 1 && x <= WEIRD[this.round].x1 + 1 && y >= WEIRD[this.round].y0 - 1 && y <= WEIRD[this.round].y1 + 1;
        if (nearWeird) { ctx.fillStyle = `hsl(${(t / 10 + x * 30 + y * 20) % 360} 70% 45%)`; const wob = Math.sin(t / 200 + x + y) * 3; ctx.fillRect(sx + 3 + wob, sy + 3 - wob, CELL - 6, CELL - 6); }
        else { ctx.fillStyle = party ? '#c03fd6' : '#2f4a7a'; ctx.fillRect(sx + 2, sy + 2, CELL - 4, CELL - 4); }
      } else if (weird || c === 'd') {
        ctx.fillStyle = `hsl(${(t / 20 + x * 40) % 360} 40% 18%)`; ctx.fillRect(sx, sy, CELL, CELL);
        if (c === 'd') { ctx.strokeStyle = '#e07bff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx + CELL / 2, sy + CELL, CELL / 2, Math.PI, 0); ctx.stroke(); }
      }
      if (this.dots.has(`${x},${y}`)) {
        if (weird) { ctx.save(); ctx.translate(sx + CELL / 2, sy + CELL / 2); ctx.rotate(t / 400); ctx.fillStyle = '#ff9cf0'; ctx.fillRect(-4, -4, 8, 8); ctx.restore(); }
        else { ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sx + CELL / 2, sy + CELL / 2, 3.5, 0, Math.PI * 2); ctx.fill(); }
      }
      if (this.seeds.has(`${x},${y}`)) { ctx.fillStyle = this.g.skins.power === 'Moon Seed' ? '#cfd8ff' : '#ffb02e'; ctx.beginPath(); ctx.arc(sx + CELL / 2, sy + CELL / 2, 8 + Math.sin(t / 150) * 2, 0, Math.PI * 2); ctx.fill(); }
    }
    // chasers
    for (const c of this.chasers || []) {
      const sx = OX + c.x * CELL + CELL / 2, sy = OY + c.y * CELL + CELL / 2;
      const scared = this.power > t;
      ctx.fillStyle = scared ? '#5aa0ff' : c.hidden ? '#222' : ['#d64545', '#e0782f', '#8a2be2'][c.i % 3];
      ctx.beginPath(); ctx.ellipse(sx, sy, 12, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx - 10, sy - 6); ctx.lineTo(sx - 6, sy - 16); ctx.lineTo(sx - 2, sy - 8); ctx.moveTo(sx + 10, sy - 6); ctx.lineTo(sx + 6, sy - 16); ctx.lineTo(sx + 2, sy - 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(sx - 6, sy - 3, 4, 4); ctx.fillRect(sx + 2, sy - 3, 4, 4);
    }
    // player
    const p = this.p;
    if (!(this.phase === 'caught' && Math.floor(t / 100) % 2)) {
      const sx = OX + p.x * CELL + CELL / 2, sy = OY + p.y * CELL + CELL / 2;
      ctx.fillStyle = '#3fd1c4'; ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0d1220'; ctx.fillRect(sx - 5, sy - 4, 3, 3); ctx.fillRect(sx + 2, sy - 4, 3, 3);
      ctx.fillStyle = this.g.skins.lantern === 'Firefly Jar' ? '#b6ff5c' : '#ffcf5c'; ctx.beginPath(); ctx.arc(sx + 10, sy + 6, 4, 0, Math.PI * 2); ctx.fill();
    }
    // lantern darkness (the map is only visible near the player, except in the preview)
    if (!showAll) {
      const sx = OX + p.x * CELL + CELL / 2, sy = OY + p.y * CELL + CELL / 2;
      const R = C.lantern * CELL * (t3 ? 0.9 : 1);
      const g = ctx.createRadialGradient(sx, sy, R * 0.55, sx, sy, R);
      g.addColorStop(0, 'rgba(5,6,12,0)'); g.addColorStop(1, 'rgba(5,6,12,1)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (party) this.confetti.draw(ctx);
    // HUD
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, 34);
    text(ctx, `Score ${this.g.score}`, 14, 17, { size: 16 });
    if (this.round >= 0) {
      text(ctx, `Round ${this.round + 1}/3 · Dots ${this.roundDots}/${C.roundGoal}`, 180, 17, { size: 16, color: '#ffe9a8' });
      text(ctx, `Lives ${'♥'.repeat(Math.max(0, this.lives))}`, 470, 17, { size: 16, color: '#ff8a8a' });
      const left = Math.max(0, C.roundMs * CONFIG.scale - (t - this.roundStart));
      text(ctx, `${Math.ceil(left / 1000)} s`, W - 14, 17, { size: 16, align: 'right' });
    } else text(ctx, `Warm-up ${Math.max(0, Math.ceil((CONFIG.warmupMs * CONFIG.scale - (t - this.warmStart)) / 1000))} s`, W - 14, 17, { size: 16, align: 'right' });
    if (this.phase === 'ready') {
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(W / 2 - 250, H - 90, 500, 64);
      text(ctx, showAll ? 'Map view · ↑ to close · Space to start' : 'Space: start   ↑: look at the map (the clock is running)', W / 2, H - 58, { size: 16, align: 'center' });
    }
    if (this.phase === 'gameover') this.card(ctx, 'Out of lives', ['Press Space to continue (−200 points).']);
    if (this.phase === 'roundEnd') text(ctx, this.roundCleared ? 'Round cleared! +300' : 'Time!', W / 2, H / 2, { size: 34, align: 'center', stroke: '#000' });
  }

  card(ctx, title, lines) {
    ctx.fillStyle = 'rgba(10,10,20,0.85)'; ctx.fillRect(120, 110, W - 240, 300);
    text(ctx, title, W / 2, 150, { size: 28, align: 'center' });
    let y = 205;
    for (const l of lines) { wrap(ctx, l, W / 2, y, W - 320, 24, { size: 17, align: 'center', color: '#f2efe6' }); y += 50; }
  }
}
