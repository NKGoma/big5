// World 1: Run to the Tower (side-scrolling platformer).
// Measures: O1 secret rooms, C1 coins vs time, C2 sheep gates, E2 town vs
// forest, A1 stuck Pip, N1/N3 collapsing bridge.

import { CONFIG } from './config.js';
import { input, sound, text, wrap, Confetti, W, H } from './engine.js';
import { Series, SetbackTracker, keyRate } from './track.js';
import { ROOMS, PIP } from './content.js';
import { rng } from './util.js';

const GROUND = 450;
const SEC_LEN = 3200;
const C = CONFIG.w1;

function buildLevel() {
  const L = { solids: [], coins: [], enemies: [], doors: [], gates: [], forks: [], pipSpots: [], shields: [], sections: [], checkpoints: [], themes: [], bridge: null };
  const ground = (x0, x1) => L.solids.push({ x: x0, y: GROUND, w: x1 - x0, h: 120 });
  const plat = (x0, x1, y) => L.solids.push({ x: x0, y, w: x1 - x0, h: 16, plat: true });
  const coin = (x, y, sec, kind) => L.coins.push({ x, y, sec, kind, taken: false });
  let roomIdx = 0;
  ground(-400, 300);
  for (let s = 0; s < 3; s++) {
    const x0 = 300 + s * SEC_LEN;
    const x1 = x0 + SEC_LEN;
    L.sections.push({ idx: s, x0, x1, t0: null, t1: null });
    L.checkpoints.push(x0 + 100, x0 + 2010);
    // ground with one pit (and the bridge pit in section 3)
    ground(x0, x0 + 1200);
    ground(x0 + 1290, s === 1 ? x0 + 2500 : x1);
    if (s === 1) {
      // the collapsing bridge sits mid-world so the 10 s after it are normal play
      ground(x0 + 2800, x1);
      L.bridge = { x0: x0 + 2500, x1: x0 + 2800, triggered: false, falling: [] };
      for (let x = x0 + 2500; x < x0 + 2800; x += 30) L.solids.push({ x, y: GROUND, w: 30, h: 14, bridge: true });
    }
    // path coins (on the way) and detour coins (cost extra jumps and time)
    for (const dx of [300, 380, 460, 2150, 2230, 2310]) coin(x0 + dx, GROUND - 24, s, 'path');
    plat(x0 + 1350, x0 + 1500, 350);
    plat(x0 + 1560, x0 + 1700, 265);
    for (const dx of [1380, 1425, 1470]) coin(x0 + dx, 325, s, 'detour');
    for (const dx of [1590, 1630, 1670]) coin(x0 + dx, 240, s, 'detour');
    // enemies
    L.enemies.push({ x: x0 + 950, y: GROUND - 22, min: x0 + 900, max: x0 + 1150, dir: 1, alive: true });
    L.enemies.push({ x: x0 + 2800, y: GROUND - 22, min: x0 + 2750, max: x0 + 2950, dir: -1, alive: true });
    if (s === 1) L.enemies[L.enemies.length - 1] = { x: x0 + 2950, y: GROUND - 22, min: x0 + 2880, max: x0 + 3100, dir: -1, alive: true };
    // O1 secret rooms: 2 in section 1, 1 each in sections 2 and 3
    if (s <= 1) L.doors.push({ x: x0 + 800, y: GROUND, room: ROOMS[roomIdx++] });
    if (s === 0 || s === 2) { plat(x0 + 2600, x0 + 2720, 330); L.doors.push({ x: x0 + 2640, y: 330, room: ROOMS[roomIdx++] }); }
    // C2 sheep gates: 2, 1, 2 (no gate on the bridge)
    const gateAt = s === 1 ? [600] : [600, 2500];
    for (const dx of gateAt) L.gates.push({ idx: L.gates.length, x: x0 + dx, sw: { x: x0 + dx + 40, y: GROUND - 132, w: 40, h: 20 }, closed: false, passedT: null, closedT: null });
    // E2 fork: town door or forest door, then a wall (identical stretch after)
    const fx = x0 + 1800;
    L.forks.push({ idx: s, x: fx, town: fx + 20, forest: fx + 100, exit: fx + 230, choice: null, arrivedT: null });
    L.solids.push({ x: fx + 170, y: 0, w: 30, h: GROUND, wall: true });
    L.themes.push({ x0: fx + 200, x1: fx + 900, fork: s });
    // A1 Pip gets stuck once per section
    L.pipSpots.push({ idx: s, x: x0 + 2060 });
    L.shields.push({ x: x0 + 2400, y: GROUND - 26, taken: false });
  }
  L.end = 300 + 3 * SEC_LEN;
  ground(L.end, L.end + 800);
  return L;
}

function buildWarmup() {
  const L = { solids: [], coins: [] };
  const g = (a, b) => L.solids.push({ x: a, y: GROUND, w: b - a, h: 120 });
  g(-400, 700); g(790, 1500); g(1580, 2400); g(2480, 4200);
  L.solids.push({ x: 1000, y: 350, w: 140, h: 16, plat: true });
  L.solids.push({ x: 2700, y: 350, w: 140, h: 16, plat: true });
  for (const x of [300, 380, 460, 1200, 1280, 1900, 1980, 3100, 3180]) L.coins.push({ x, y: GROUND - 24, taken: false, kind: 'path' });
  for (const x of [1030, 1070, 1110, 2730, 2770, 2810]) L.coins.push({ x, y: 325, taken: false, kind: 'detour' });
  L.enemies = [{ x: 2200, y: GROUND - 22, min: 2100, max: 2350, dir: 1, alive: true }];
  return L;
}

const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class World1 {
  constructor(game) {
    this.g = game;
    this.log = game.log;
    this.L = buildLevel();
    this.WU = buildWarmup();
    this.p = { x: 0, y: GROUND - 30, w: 22, h: 30, vx: 0, vy: 0, onGround: false, face: 1, inv: 0 };
    this.pip = { x: -40, y: GROUND - 40, state: 'follow', spot: null, progress: 0 };
    this.lives = C.lives;
    this.shield = false;
    this.phase = 'intro';
    this.speed = new Series(100);
    this.lastX = 0;
    this.confetti = new Confetti();
    this.bot = CONFIG.bot ? { r: rng(CONFIG.bot * 7919), plan: {} } : null;
    this.room = null;
    this.banner = null;
    this.tracker = new SetbackTracker({ log: this.log, world: 1, series: this.speed, pauses: game.pauses, baselineKeys: null });
  }

  start(t) { this.t0 = t; this.phase = 'intro'; this.introAt = t; }

  get level() { return this.phase === 'warmup' ? this.WU : this.L; }

  // ------------------------------------------------------------------ update
  update(dt, t) {
    if (this.bot) this.botDrive(t);
    if (this.phase === 'intro') {
      if (input.took('button') || (this.bot && t - this.introAt > 600)) { this.phase = 'warmup'; this.warmStart = t; this.warm = { coins: 0, passed: 0, falls: 0, hits: 0 }; this.p.x = 0; this.p.y = GROUND - 30; }
      return;
    }
    if (this.phase === 'farmer') {
      if (input.took('button') || (this.bot && t - this.farmerAt > 600)) { this.phase = 'main'; this.mainStart = t; this.p.x = 120; this.p.y = GROUND - 30; this.p.vx = 0; this.respawnX = 120; this.pip.x = 80; }
      return;
    }
    if (this.phase === 'gameover') {
      if (input.took('button') || (this.bot && t - this.gameoverAt > 500)) { this.phase = 'main'; this.lives = 3; this.g.addScore(-200); this.log.log('continue', { world: 1, simT: Math.round(t) }); }
      return;
    }
    if (this.phase === 'room') {
      if (input.took('down') || (this.bot && t - this.room.t > this.room.botStay)) {
        const ms = Math.round(t - this.room.t);
        this.log.log('secret_room', { world: 1, room: this.room.door.room.id, readMs: ms, simT: Math.round(this.room.t) });
        this.room = null; this.phase = 'main';
      }
      return;
    }
    if (this.phase === 'done') return;

    if (this.g.mode === 'party') this.confetti.update(dt);
    this.physics(dt, t);
    this.speed.sample(t, Math.min(C.runSpeed, Math.abs(this.p.x - this.lastX) / 0.1));
    if (this.speed.pts.length && this.speed.pts[this.speed.pts.length - 1][0] >= t - 1) this.lastX = this.p.x;

    if (this.phase === 'warmup') {
      if (this.p.x > 3900) { this.p.x = 0; this.WU.coins.forEach((c) => (c.taken = false)); }
      if (t - this.warmStart >= CONFIG.warmupMs * CONFIG.scale) this.endWarmup(t);
      return;
    }
    this.mainUpdate(dt, t);
  }

  endWarmup(t) {
    const dur = t - this.warmStart;
    const base = {
      world: 1,
      speed: this.speed.mean(this.warmStart, t),
      coinsTaken: this.warm.coins,
      coinsPassed: this.warm.passed,
      coinShare: this.warm.passed ? this.warm.coins / this.warm.passed : null,
      falls: this.warm.falls, hits: this.warm.hits,
      keysPer10s: keyRate(this.warmStart, t),
      ms: Math.round(dur),
    };
    this.tracker.baselineKeys = base.keysPer10s;
    this.log.log('warmup', base);
    this.phase = 'farmer'; this.farmerAt = t;
    this.lives = C.lives;
  }

  physics(dt, t) {
    const p = this.p;
    const L = this.level;
    const left = input.isDown('left'), right = input.isDown('right');
    p.vx = (right ? 1 : 0) - (left ? 1 : 0);
    if (p.vx) p.face = p.vx;
    p.vx *= C.runSpeed;
    if (p.onGround && input.took('button') && !(this.noJumpUntil > t)) { p.vy = -C.jumpVel; p.onGround = false; sound.sfx('jump'); }
    p.vy = Math.min(900, p.vy + C.gravity * dt);
    // horizontal
    p.x += p.vx * dt;
    for (const s of L.solids) if (hit(p, s)) { if (p.vx > 0) p.x = s.x - p.w; else if (p.vx < 0) p.x = s.x + s.w; }
    // vertical
    p.y += p.vy * dt;
    p.onGround = false;
    for (const s of L.solids) if (hit(p, s)) {
      if (p.vy > 0) { p.y = s.y - p.h; p.vy = 0; p.onGround = true; }
      else if (p.vy < 0) { p.y = s.y + s.h; p.vy = 0; }
    }
    if (p.inv > 0) p.inv -= dt;
    // coins
    for (const c of L.coins) {
      if (c.taken) continue;
      if (Math.abs(c.x - (p.x + p.w / 2)) < 18 && Math.abs(c.y - (p.y + p.h / 2)) < 24) {
        c.taken = true; sound.sfx('coin');
        if (this.phase === 'warmup') this.warm.coins++;
        else { this.g.coins++; this.g.addScore(C.coinPoints); }
      }
      if (this.phase === 'warmup' && !c.passedMark && c.x < p.x - 30) { c.passedMark = true; this.warm.passed++; }
    }
    if (this.phase === 'warmup' && p.x < 50) this.WU.coins.forEach((c) => (c.passedMark = false));
    // enemies
    for (const e of L.enemies || []) {
      if (!e.alive) continue;
      e.x += e.dir * 60 * dt;
      if (e.x < e.min || e.x > e.max) e.dir *= -1;
      const box = { x: e.x, y: e.y, w: 26, h: 22 };
      if (hit(p, box)) {
        if (p.vy > 0 && p.y + p.h - box.y < 14) { e.alive = false; p.vy = -380; sound.sfx('hop'); this.g.addScore(this.phase === 'warmup' ? 0 : 50); }
        else this.hurt(t, 'enemy');
      }
    }
    if (p.y > H + 60 && this.setbackCause !== 'bridge') this.hurt(t, 'pit');
  }

  hurt(t, cause) {
    const p = this.p;
    if (cause !== 'pit' && cause !== 'bridge' && p.inv > 0) return;
    if (this.phase === 'warmup') {
      if (cause === 'pit') this.warm.falls++; else this.warm.hits++;
      p.inv = 1;
      if (cause === 'pit') { p.x = Math.max(0, p.x - 260); p.y = GROUND - 120; p.vy = 0; }
      return;
    }
    if (cause === 'enemy' && this.shield) { this.shield = false; p.inv = 1.2; sound.sfx('clank'); this.log.log('shield_used', { world: 1, simT: Math.round(t) }); return; }
    sound.sfx('hurt');
    this.lives--;
    this.log.log('life_lost', { world: 1, cause, simT: Math.round(t), x: Math.round(p.x) });
    this.respawn(t, cause);
    if (this.lives <= 0) { this.phase = 'gameover'; this.gameoverAt = t; }
  }

  respawn(t, cause) {
    const p = this.p;
    let rx = this.respawnX;
    if (cause === 'bridge') rx = this.L.bridge.x0 - 80;
    p.x = rx; p.y = GROUND - 30; p.vx = 0; p.vy = 0; p.inv = 1.5;
    if (cause === 'bridge') {
      // a sturdy new bridge appears (the setback happens only once)
      for (let x = this.L.bridge.x0; x < this.L.bridge.x1; x += 30) this.L.solids.push({ x, y: GROUND, w: 30, h: 14, bridge: true, safe: true });
      this.tracker.respawned(t);
    }
  }

  mainUpdate(dt, t) {
    const p = this.p, L = this.L;
    const cx = p.x + p.w / 2;
    for (const cp of L.checkpoints) if (cx > cp && cp > (this.respawnX ?? 0)) this.respawnX = cp;
    // sections (C1)
    for (const s of L.sections) {
      if (s.t0 == null && cx >= s.x0) { s.t0 = t; this.banner = { text: `Section ${s.idx + 1}`, until: t + 1500 }; }
      if (s.t0 != null && s.t1 == null && cx >= s.x1) this.endSection(s, t);
    }
    // gates (C2)
    for (const gt of L.gates) {
      if (gt.passedT == null && cx > gt.x + 10) gt.passedT = t;
      if (!gt.closed && p.vy < 0 && hit(p, gt.sw)) {
        gt.closed = true; gt.closedT = t; p.vy = 120; sound.sfx('clank');
        this.log.log('gate', { world: 1, gate: gt.idx, closed: true, simT: Math.round(t), sincePassMs: gt.passedT ? Math.round(t - gt.passedT) : null });
      }
    }
    // doors (O1) and forks (E2) use the up arrow
    const up = input.took('up') || this.botUp;
    this.botUp = false;
    if (up) {
      for (const d of L.doors) {
        if (Math.abs(cx - (d.x + 15)) < 22 && Math.abs(p.y + p.h - d.y) < 6) {
          this.room = { door: d, t, botStay: this.bot ? 400 + this.bot.r() * 3000 : 0 };
          d.visited = true; this.phase = 'room';
          this.log.log('secret_room_enter', { world: 1, room: d.room.id, simT: Math.round(t), visit: (d.visits = (d.visits || 0) + 1) });
          return;
        }
      }
      for (const f of L.forks) {
        if (f.choice) continue;
        const which = Math.abs(cx - (f.town + 25)) < 28 ? 'town' : Math.abs(cx - (f.forest + 25)) < 28 ? 'forest' : null;
        if (which) {
          f.choice = which; f.arrivedT ??= t;
          this.log.log('fork', { world: 1, fork: f.idx, choice: which, decisionMs: Math.round(t - f.arrivedT), simT: Math.round(t) });
          L.themes[f.idx].kind = which;
          p.x = f.exit; this.pip.x = f.exit - 40;
          if (which === 'town') sound.sfx('cheer');
        }
      }
    }
    for (const f of L.forks) if (f.arrivedT == null && cx > f.x) f.arrivedT = t;
    // shields
    for (const s of L.shields) if (!s.taken && Math.abs(s.x - cx) < 18 && Math.abs(s.y - (p.y + 15)) < 26) { s.taken = true; this.shield = true; sound.sfx('bank'); }
    // bridge (N1/N3 setback)
    const b = L.bridge;
    if (!b.triggered && p.onGround && cx > b.x0 + 120 && cx < b.x1) {
      b.triggered = true;
      L.solids = L.solids.filter((s) => { if (s.bridge && !s.safe) { b.falling.push({ ...s, vy: 0 }); return false; } return true; });
      sound.sfx('crash');
      // scripted and unavoidable: the planks drop out from under the player
      p.onGround = false; p.vy = 120; this.noJumpUntil = t + 1200;
      this.tracker.trigger(t, { kind: 'bridge' });
      this.setbackCause = 'bridge';
    }
    for (const f of b.falling) { f.vy += 900 * dt; f.y += f.vy * dt; }
    if (this.setbackCause === 'bridge' && p.y > H + 40) { this.setbackCause = null; this.lives--; this.log.log('life_lost', { world: 1, cause: 'bridge', simT: Math.round(t) }); sound.sfx('hurt'); this.respawn(t, 'bridge'); if (this.lives <= 0) { this.phase = 'gameover'; this.gameoverAt = t; } }
    this.tracker.update(t);
    // Pip (A1)
    this.updatePip(dt, t);
    // end
    if (cx >= L.end + 60) return this.finish(t, false);
    if (t - this.mainStart > C.capMs * CONFIG.scale) {
      this.log.log('world_cap', { world: 1, simT: Math.round(t), x: Math.round(p.x) });
      return this.finish(t, true);
    }
  }

  updatePip(dt, t) {
    const pip = this.pip, p = this.p;
    const cx = p.x + p.w / 2;
    if (pip.state === 'follow' || pip.state === 'away') {
      const tx = cx - 40 * p.face;
      pip.x += Math.max(-420 * dt, Math.min(420 * dt, tx - pip.x));
      pip.y = p.y - 6 + Math.sin(t / 180) * 4;
      if (pip.state === 'away' && Math.abs(pip.x - tx) < 5) pip.state = 'follow';
      for (const s of this.L.pipSpots) {
        if (!s.done && cx > s.x + 40 && Math.abs(pip.x - s.x) < 60) {
          s.done = true; pip.state = 'stuck'; pip.spot = s; pip.x = s.x; pip.y = GROUND - 16; pip.progress = 0;
          s.stuckT = t; s.turnedBack = false; s.maxAhead = 0;
          this.log.log('pip_stuck', { world: 1, spot: s.idx, simT: Math.round(t) });
        }
      }
    } else if (pip.state === 'stuck') {
      const s = pip.spot;
      const d = cx - s.x;
      s.maxAhead = Math.max(s.maxAhead, d);
      if (d < s.maxAhead - 40) s.turnedBack = true;
      if (Math.abs(d) < 55 && input.isDown('down') && p.onGround) {
        s.freeStartT ??= t;
        pip.progress += dt * 1000;
        if (pip.progress >= C.pipFreeMs) {
          pip.state = 'follow'; sound.sfx('hop'); this.pipHop = t;
          this.log.log('pip', { world: 1, spot: s.idx, freed: true, decisionMs: Math.round(s.freeStartT - s.stuckT), totalMs: Math.round(t - s.stuckT), turnedBack: s.turnedBack });
        }
      } else if (pip.progress > 0 && pip.progress < C.pipFreeMs && !input.isDown('down')) {
        pip.progress = Math.max(0, pip.progress - dt * 500);
      }
      if (d > 700) {
        // left behind: Pip quietly catches up later. Nothing else changes.
        this.log.log('pip', { world: 1, spot: s.idx, freed: false, decisionMs: null, totalMs: Math.round(t - s.stuckT), turnedBack: s.turnedBack, startedFreeing: s.freeStartT != null });
        pip.state = 'away'; pip.x = cx - 500;
      }
    }
  }

  endSection(s, t) {
    s.t1 = t;
    const coins = this.L.coins.filter((c) => c.sec === s.idx);
    const taken = coins.filter((c) => c.taken);
    const secs = (t - s.t0) / 1000;
    const timeBonus = Math.max(0, Math.round((C.parSeconds[s.idx] - secs) * C.timeBonusPerSec));
    this.g.addScore(timeBonus);
    this.log.log('section', {
      world: 1, section: s.idx, ms: Math.round(t - s.t0), coins: coins.length, coinsTaken: taken.length,
      pathTaken: taken.filter((c) => c.kind === 'path').length, detourTaken: taken.filter((c) => c.kind === 'detour').length,
      coinBonus: taken.length * C.coinPoints, timeBonus,
    });
    this.banner = { text: `Coin bonus ${taken.length * C.coinPoints} · Time bonus ${timeBonus}`, until: t + 2500 };
  }

  finish(t, capped) {
    this.tracker.finish(t);
    for (const s of this.L.sections) if (s.t1 == null && s.t0 != null) this.endSection(s, t);
    for (const gt of this.L.gates) if (!gt.closed) this.log.log('gate', { world: 1, gate: gt.idx, closed: false, passed: gt.passedT != null });
    for (const f of this.L.forks) if (!f.choice) this.log.log('fork', { world: 1, fork: f.idx, choice: null });
    for (const s of this.L.pipSpots) if (!s.done) this.log.log('pip', { world: 1, spot: s.idx, freed: null, reached: false });
    if (this.pip.state === 'stuck') { const s = this.pip.spot; this.log.log('pip', { world: 1, spot: s.idx, freed: false, totalMs: Math.round(t - s.stuckT), turnedBack: s.turnedBack, startedFreeing: s.freeStartT != null }); }
    this.log.log('world_end', { world: 1, simT: Math.round(t), ms: Math.round(t - this.mainStart), capped, lives: this.lives });
    this.phase = 'done';
    this.done({ capped });
  }

  // ------------------------------------------------------------------ bot (testing only)
  botDrive(t) {
    const b = this.bot, p = this.p, L = this.level;
    const cx = p.x + p.w / 2;
    const set = (k, v) => input.setVirtual(k, v);
    if (this.phase !== 'warmup' && this.phase !== 'main') { set('right', false); set('left', false); set('down', false); return; }
    // Pip: decide once per spot whether to go back and free it
    const pip = this.pip;
    if (pip.state === 'stuck') {
      const s = pip.spot;
      s.botHelp ??= b.r() < 0.6;
      if (s.botHelp) {
        const d = cx - s.x;
        set('right', d < -30); set('left', d > 30);
        set('down', Math.abs(d) <= 30);
        return;
      }
    }
    set('down', false);
    set('left', false);
    set('right', true);
    // jump over pits, enemies and walls
    const ahead = { x: p.x + p.w + 4, y: p.y, w: 40, h: p.h };
    const groundAhead = L.solids.some((s) => s.x < p.x + 70 && s.x + s.w > p.x + 50 && s.y >= p.y + p.h - 2 && s.y < p.y + p.h + 200);
    const wallAhead = L.solids.some((s) => hit(ahead, s) && !s.wall);
    const enemyAhead = (L.enemies || []).some((e) => e.alive && e.x - p.x > 0 && e.x - p.x < 110);
    if (p.onGround && (!groundAhead || wallAhead || enemyAhead)) input.tap('button');
    if (this.phase !== 'main') return;
    // gates: sometimes jump under the switch
    for (const gt of L.gates) { gt.botClose ??= b.r() < 0.5; if (gt.botClose && !gt.closed && Math.abs(cx - (gt.sw.x - 12)) < 8 && p.onGround) input.tap('button'); }
    // doors: sometimes go in
    for (const d of L.doors) { d.botGo ??= b.r() < 0.5; if (d.botGo && !d.visited && Math.abs(cx - (d.x + 15)) < 14 && Math.abs(p.y + p.h - d.y) < 6) this.botUp = true; }
    // forks: must choose
    for (const f of L.forks) {
      if (f.choice) continue;
      f.botPick ??= b.r() < 0.5 ? 'town' : 'forest';
      const dx = (f.botPick === 'town' ? f.town : f.forest) + 25;
      if (cx > f.x - 50) {
        set('right', cx < dx - 6); set('left', cx > dx + 6);
        if (Math.abs(cx - dx) <= 8) this.botUp = true;
      }
    }
  }

  // ------------------------------------------------------------------ draw
  draw(ctx, t) {
    const party = this.g.mode === 'party';
    const p = this.p;
    const L = this.level;
    const endX = this.phase === 'warmup' ? 4200 : L.end + 800;
    const cam = Math.max(-100, Math.min(endX - W, p.x - 320));
    this.cam = cam;
    const theme = this.phase === 'main' ? this.L.themes.find((th) => p.x + 300 > th.x0 && p.x - 300 < th.x1 && th.kind) : null;
    // sky
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (party) { g.addColorStop(0, '#ff7eb6'); g.addColorStop(1, '#ffd36e'); }
    else { g.addColorStop(0, '#7ec8f0'); g.addColorStop(1, '#d9f1ff'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // clouds (parallax)
    ctx.fillStyle = party ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 310 - cam * 0.15) % 2170 + 2170) % 2170 - 200, cy = 90 + (i * 53) % 160;
      ctx.beginPath(); ctx.ellipse(cx, cy, 60, 22, 0, 0, Math.PI * 2); ctx.ellipse(cx + 40, cy - 12, 40, 20, 0, 0, Math.PI * 2); ctx.ellipse(cx - 40, cy - 6, 34, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
    // hills (parallax)
    ctx.fillStyle = party ? '#ffb36b' : '#9fd39a';
    for (let i = -1; i < 6; i++) { const hx = i * 260 - (cam * 0.3) % 260; ctx.beginPath(); ctx.ellipse(hx, 470, 190, 120, 0, Math.PI, 0); ctx.fill(); }
    // theme decoration (E2): town or forest
    for (const th of this.phase === 'main' ? this.L.themes : []) {
      if (!th.kind) continue;
      for (let x = th.x0; x < th.x1; x += 90) {
        const sx = x - cam;
        if (sx < -100 || sx > W + 100) continue;
        if (th.kind === 'town') {
          ctx.fillStyle = ['#e8b07a', '#d98c6b', '#f0d29a'][(x / 90) % 3 | 0];
          ctx.fillRect(sx, GROUND - 150, 70, 150);
          ctx.fillStyle = '#7a3b2e'; ctx.beginPath(); ctx.moveTo(sx - 6, GROUND - 150); ctx.lineTo(sx + 35, GROUND - 190); ctx.lineTo(sx + 76, GROUND - 150); ctx.fill();
          ctx.fillStyle = '#fff6d0'; ctx.fillRect(sx + 12, GROUND - 120, 16, 18); ctx.fillRect(sx + 42, GROUND - 120, 16, 18);
          // crowd
          for (let k = 0; k < 3; k++) {
            const bob = Math.abs(Math.sin(t / 160 + k + x)) * 8;
            ctx.fillStyle = ['#3b6fd6', '#d64545', '#2e9e5b'][k];
            ctx.beginPath(); ctx.arc(sx + 15 + k * 22, GROUND - 14 - bob, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillRect(sx + 9 + k * 22, GROUND - 8 - bob, 12, 8);
          }
        } else {
          ctx.fillStyle = '#4f7f3a'; ctx.beginPath(); ctx.moveTo(sx + 35, GROUND - 200); ctx.lineTo(sx, GROUND - 40); ctx.lineTo(sx + 70, GROUND - 40); ctx.fill();
          ctx.fillStyle = '#6a4a2c'; ctx.fillRect(sx + 30, GROUND - 40, 10, 40);
        }
      }
    }
    // tower at the end
    if (this.phase === 'main') {
      const tx = L.end + 80 - cam;
      ctx.fillStyle = '#8c8a9e'; ctx.fillRect(tx, GROUND - 330, 120, 330);
      ctx.fillStyle = '#5b5970'; for (let i = 0; i < 6; i++) ctx.fillRect(tx - 6 + i * 24, GROUND - 350, 14, 22);
      ctx.fillStyle = '#3a2a1c'; ctx.beginPath(); ctx.arc(tx + 60, GROUND - 40, 30, Math.PI, 0); ctx.fillRect(tx + 30, GROUND - 40, 60, 40); ctx.fill();
      ctx.fillStyle = '#ffe17a'; ctx.fillRect(tx + 50, GROUND - 260, 20, 26);
    }
    // solids
    for (const s of L.solids) {
      const sx = s.x - cam;
      if (sx > W || sx + s.w < 0) continue;
      if (s.wall) { ctx.fillStyle = '#6d6a7c'; ctx.fillRect(sx, s.y, s.w, s.h); continue; }
      if (s.bridge) { ctx.fillStyle = s.safe ? '#9c6b3c' : '#b07d48'; ctx.fillRect(sx + 1, s.y, s.w - 2, s.h); continue; }
      ctx.fillStyle = party ? '#b85fd1' : '#7b5634'; ctx.fillRect(sx, s.y, s.w, s.h);
      ctx.fillStyle = party ? '#ffe45c' : '#58b24a'; ctx.fillRect(sx, s.y, s.w, s.plat ? 5 : 10);
    }
    if (this.phase === 'main') for (const f of L.bridge.falling) { ctx.fillStyle = '#b07d48'; ctx.fillRect(f.x - cam, f.y, f.w - 2, f.h); }
    if (this.phase === 'main') {
      // doors (subtle cracked stone with a faint mark)
      for (const d of L.doors) {
        const sx = d.x - cam;
        ctx.fillStyle = '#5d5a66'; ctx.fillRect(sx, d.y - 46, 30, 46);
        ctx.strokeStyle = '#3c3a44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx + 6, d.y - 40); ctx.lineTo(sx + 14, d.y - 26); ctx.lineTo(sx + 9, d.y - 12); ctx.stroke();
        text(ctx, '?', sx + 21, d.y - 30, { size: 13, color: 'rgba(255,255,255,0.45)' });
      }
      // forks
      for (const f of L.forks) {
        for (const [kind, x] of [['town', f.town], ['forest', f.forest]]) {
          const sx = x - cam;
          ctx.fillStyle = kind === 'town' ? '#c8553d' : '#3f7d3a'; ctx.fillRect(sx, GROUND - 60, 50, 60);
          ctx.fillStyle = '#2a1d12'; ctx.fillRect(sx + 14, GROUND - 40, 22, 40);
          ctx.fillStyle = '#fff8e6'; ctx.fillRect(sx - 4, GROUND - 86, 58, 20);
          text(ctx, kind === 'town' ? 'Town' : 'Forest', sx + 25, GROUND - 76, { size: 13, color: '#222', align: 'center' });
        }
        if (!f.choice && Math.abs(p.x - f.x) < 400) text(ctx, '↑ to go in', f.x + 75 - cam, GROUND - 110, { size: 14, color: '#222', align: 'center' });
      }
      // gates and sheep
      for (const gt of L.gates) {
        const sx = gt.x - cam;
        ctx.fillStyle = '#7a5230'; ctx.fillRect(sx - 4, GROUND - 50, 8, 50); ctx.fillRect(sx + 34, GROUND - 50, 8, 50);
        if (gt.closed) { ctx.fillStyle = '#a3713f'; for (let k = 0; k < 3; k++) ctx.fillRect(sx, GROUND - 44 + k * 14, 38, 6); }
        ctx.fillStyle = gt.closed ? '#7a8a96' : '#e0a030'; ctx.fillRect(gt.sw.x - cam, gt.sw.y, gt.sw.w, gt.sw.h);
        ctx.fillStyle = '#fff'; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.ellipse(sx - 50 - k * 34, GROUND - 14, 14, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#333'; ctx.fillRect(sx - 64 - k * 34, GROUND - 18, 6, 6); ctx.fillStyle = '#fff'; }
      }
      for (const s of L.shields) if (!s.taken) this.drawShield(ctx, s.x - cam, s.y, t);
    }
    // coins
    for (const c of L.coins) {
      if (c.taken) continue;
      const sx = c.x - cam; if (sx < -20 || sx > W + 20) continue;
      const w = Math.abs(Math.sin(t / 200 + c.x)) * 7 + 2;
      ctx.fillStyle = '#ffcf33'; ctx.beginPath(); ctx.ellipse(sx, c.y, w, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; ctx.stroke();
    }
    // enemies
    for (const e of L.enemies || []) {
      if (!e.alive) continue;
      const sx = e.x - cam;
      ctx.fillStyle = '#6b3fa0'; ctx.beginPath(); ctx.ellipse(sx + 13, e.y + 14, 14, 11 + Math.sin(t / 120) * 2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(sx + 6, e.y + 8, 5, 5); ctx.fillRect(sx + 16, e.y + 8, 5, 5);
    }
    // Pip
    const pip = this.pip;
    if (this.phase !== 'intro') {
      const hop = this.pipHop && t - this.pipHop < 400 ? -Math.sin((t - this.pipHop) / 400 * Math.PI) * 22 : 0;
      const px = pip.x - cam, py = pip.y + hop;
      ctx.fillStyle = '#f0913a'; ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#222'; ctx.fillRect(px + 2, py - 4, 3, 3);
      if (pip.state === 'stuck') {
        ctx.strokeStyle = '#3d6b2a'; ctx.lineWidth = 3;
        for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(px - 12 + k * 8, py + 8, 10, Math.PI, 0); ctx.stroke(); }
        this.bubble(ctx, px, py - 26, PIP.stuck);
        if (Math.abs(p.x - pip.x) < 80) text(ctx, 'Hold ↓ to pull Pip free', px, py - 56, { size: 13, color: '#222', align: 'center' });
        if (pip.progress > 0) { ctx.fillStyle = '#fff'; ctx.fillRect(px - 20, py + 18, 40, 5); ctx.fillStyle = '#2e9e5b'; ctx.fillRect(px - 20, py + 18, 40 * Math.min(1, pip.progress / C.pipFreeMs), 5); }
      }
      if (this.pipHop && t - this.pipHop < 1200) this.bubble(ctx, px, py - 26, PIP.freed);
    }
    // player
    if (!(p.inv > 0 && Math.floor(t / 80) % 2)) {
      const sx = p.x - cam;
      ctx.fillStyle = '#2f5fd0'; ctx.fillRect(sx, p.y + 8, p.w, p.h - 8);
      ctx.fillStyle = '#ffd9b0'; ctx.fillRect(sx + 3, p.y, p.w - 6, 12);
      const hat = this.g.skins.hat;
      ctx.fillStyle = hat === 'Star Hat' ? '#ffcf33' : '#d63a3a';
      ctx.fillRect(sx + (p.face > 0 ? 2 : -2), p.y - 4, p.w, 6);
      if (this.shield) { ctx.strokeStyle = this.g.skins.shield === 'Leaf Shield' ? '#3fae4a' : '#7fd4ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx + p.w / 2, p.y + p.h / 2, 24, 0, Math.PI * 2); ctx.stroke(); }
    }
    if (party) this.confetti.draw(ctx);
    this.hud(ctx, t);
    // overlays
    if (this.phase === 'intro') this.card(ctx, 'World 1: Run to the Tower', ['Warm-up: 20 seconds to get used to the controls.', '← → run   Space jump   ↑ go through doors   ↓ help', 'Press Space to start']);
    if (this.phase === 'farmer') this.card(ctx, 'Warm-up done!', [PIP.farmer, 'Each section pays a coin bonus and a time bonus.', 'Press Space to set off']);
    if (this.phase === 'gameover') this.card(ctx, 'Out of lives', ['Press Space to continue (−200 points).']);
    if (this.phase === 'room') this.drawRoom(ctx, t);
  }

  drawShield(ctx, x, y, t) {
    const leaf = this.g.skins.shield === 'Leaf Shield';
    ctx.fillStyle = leaf ? '#3fae4a' : '#7fd4ff';
    ctx.beginPath(); ctx.arc(x, y + Math.sin(t / 250) * 3, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }

  bubble(ctx, x, y, str) {
    ctx.font = '600 13px system-ui'; const w = ctx.measureText(str).width + 14;
    ctx.fillStyle = '#fff'; ctx.fillRect(x - w / 2, y - 11, w, 22); ctx.strokeStyle = '#f0913a'; ctx.strokeRect(x - w / 2, y - 11, w, 22);
    text(ctx, str, x, y, { size: 13, color: '#222', align: 'center' });
  }

  hud(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, 34);
    text(ctx, `Score ${this.g.score}`, 14, 17, { size: 16 });
    text(ctx, `Coins ${this.g.coins}`, 170, 17, { size: 16, color: '#ffd84a' });
    text(ctx, `Lives ${'♥'.repeat(Math.max(0, this.lives))}`, 300, 17, { size: 16, color: '#ff8a8a' });
    const sec = this.L.sections.find((s) => s.t0 != null && s.t1 == null);
    if (sec && this.phase === 'main') text(ctx, `Section ${sec.idx + 1} · ${((this.g.loop.t - sec.t0) / 1000).toFixed(0)} s (par ${C.parSeconds[sec.idx]})`, W - 14, 17, { size: 16, align: 'right' });
    if (this.phase === 'warmup') text(ctx, `Warm-up ${Math.max(0, Math.ceil((CONFIG.warmupMs * CONFIG.scale - (this.g.loop.t - this.warmStart)) / 1000))} s`, W - 14, 17, { size: 16, align: 'right' });
    if (this.banner && this.g.loop.t < this.banner.until) text(ctx, this.banner.text, W / 2, 70, { size: 22, align: 'center', stroke: '#222' });
  }

  card(ctx, title, lines) {
    ctx.fillStyle = 'rgba(20,18,30,0.82)'; ctx.fillRect(120, 110, W - 240, 300);
    text(ctx, title, W / 2, 150, { size: 28, align: 'center' });
    let y = 205;
    for (const l of lines) { wrap(ctx, l, W / 2, y, W - 320, 24, { size: 17, align: 'center', color: '#f2efe6' }); y += l.length > 70 ? 74 : 44; }
  }

  drawRoom(ctx, t) {
    const r = this.room.door.room;
    ctx.fillStyle = '#1d1a2b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#2c2740'; for (let i = 0; i < 12; i++) ctx.fillRect(i * 80 + ((i % 2) * 20), 0, 4, H);
    const cx = W / 2, cy = 200;
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = '#f2c14e'; ctx.fillStyle = '#f2c14e'; ctx.lineWidth = 4;
    switch (r.sight) {
      case 'clock': ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.stroke(); ctx.save(); ctx.rotate(-t / 400); ctx.fillRect(-2, -60, 4, 60); ctx.restore(); break;
      case 'jelly': for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-40 + k * 20, 0); ctx.quadraticCurveTo(-40 + k * 20 + Math.sin(t / 300 + k) * 12, 50, -40 + k * 20, 90); ctx.stroke(); } ctx.beginPath(); ctx.arc(0, 0, 50, Math.PI, 0); ctx.fill(); break;
      case 'cube': for (let k = 0; k < 4; k++) { ctx.save(); ctx.rotate(t / 1500 + k * 0.4); ctx.strokeRect(-25 - k * 12, -25 - k * 12, 50 + k * 24, 50 + k * 24); ctx.restore(); } break;
      case 'eye': ctx.beginPath(); ctx.ellipse(0, 0, 90, 45, 0, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(Math.sin(t / 700) * 30, 0, 22, 0, Math.PI * 2); ctx.fill(); break;
      default: break;
    }
    ctx.restore();
    text(ctx, r.title, W / 2, 320, { size: 26, align: 'center', color: '#f2efe6' });
    wrap(ctx, r.fact, W / 2, 370, 640, 26, { size: 19, align: 'center', color: '#d8d2c2' });
    text(ctx, 'Press ↓ to leave', W / 2, 480, { size: 15, align: 'center', color: '#a49d8a' });
  }
}
