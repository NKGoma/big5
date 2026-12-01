// The valley map: terrain, fog (O2), houses, courier and Pip, storms (N1).

import { rng, sleep } from './util.js';
import { SIGHTS } from './content.js';

export const COLS = 20, ROWS = 12, TILE = 40;
const W = COLS * TILE, H = ROWS * TILE;

export const DEPOT = { x: 2, y: 6 };

// Codes are built in look-alike families so careless matching causes errors (C1).
export const HOUSES = [
  { id: 'KR4', x: 6, y: 2 }, { id: 'KR7', x: 9, y: 9 }, { id: 'KB4', x: 12, y: 3 }, { id: 'HR4', x: 15, y: 7 },
  { id: 'MS2', x: 6, y: 9 }, { id: 'MS5', x: 17, y: 3 }, { id: 'NS2', x: 11, y: 6 }, { id: 'MZ2', x: 14, y: 10 },
  { id: 'TA8', x: 18, y: 9 }, { id: 'TA3', x: 5, y: 5 }, { id: 'TB8', x: 9, y: 4 },
];

const SIGHT_TILES = [[1, 1], [10, 0], [19, 0], [1, 11], [19, 11], [15, 0], [11, 11], [19, 5]];

export class ValleyMap {
  constructor(canvas) {
    this.canvas = canvas;
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d');
    this.fog = Array.from({ length: ROWS }, () => Array(COLS).fill(true));
    this.routeRevealed = new Set(); // tiles cleared by deliveries (not by choice)
    this.scouted = new Set();       // tiles cleared by the player's own scouting
    this.sights = SIGHTS.map((s, i) => ({ ...s, x: SIGHT_TILES[i][0], y: SIGHT_TILES[i][1], found: false }));
    this.selected = null;
    this.courier = { ...this.px(DEPOT) };
    this.pip = { ...this.px(DEPOT), visible: true };
    this.stormLevel = 0;
    this.bubble = null;
    this.clickHandler = null;
    this.interactive = false;
    this.fogEnabled = true;
    this.terrain = this.buildTerrain();
    this.reveal(DEPOT.x, DEPOT.y, 2, this.routeRevealed);
    for (const h of HOUSES) this.reveal(h.x, h.y, 0, this.routeRevealed);
    this.initialFogCount = this.countFog();
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e));
    canvas.addEventListener('pointermove', (e) => this.onHover(e));
    const loop = (t) => { this.draw(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  px(p) { return { x: (p.x + 0.5) * TILE, y: (p.y + 0.5) * TILE }; }

  countFog() { let n = 0; for (const row of this.fog) for (const f of row) if (f) n++; return n; }

  reveal(cx, cy, r, bucket) {
    const newly = [];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      if (this.fog[y][x]) { this.fog[y][x] = false; newly.push([x, y]); bucket?.add(`${x},${y}`); }
    }
    return newly;
  }

  buildTerrain() {
    const off = document.createElement('canvas');
    off.width = W; off.height = H;
    const c = off.getContext('2d');
    const r = rng(7);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const v = r();
      c.fillStyle = v < 0.15 ? '#8fae6b' : v < 0.7 ? '#9dbb74' : '#a9c47f';
      c.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
    // river
    c.strokeStyle = '#7fb2d6'; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath(); c.moveTo(W * 0.62, 0);
    c.bezierCurveTo(W * 0.5, H * 0.35, W * 0.75, H * 0.6, W * 0.58, H);
    c.stroke();
    // trees
    for (let i = 0; i < 90; i++) {
      const x = r() * W, y = r() * H;
      c.fillStyle = r() < 0.5 ? '#5f8a4a' : '#6e9a55';
      c.beginPath(); c.arc(x, y, 5 + r() * 5, 0, Math.PI * 2); c.fill();
    }
    // faint tracks from the depot
    c.strokeStyle = 'rgba(140,110,70,0.35)'; c.lineWidth = 3;
    const d = this.px(DEPOT);
    for (const h of HOUSES) { const p = this.px(h); c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(p.x, p.y); c.stroke(); }
    return off;
  }

  eventToTile(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    return { x, y, tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) };
  }

  hit(e) {
    const p = this.eventToTile(e);
    for (const h of HOUSES) {
      const c = this.px(h);
      if (Math.hypot(c.x - p.x, c.y - p.y) < TILE * 0.62) return { kind: 'house', house: h };
    }
    if (p.tx >= 0 && p.ty >= 0 && p.tx < COLS && p.ty < ROWS && this.fog[p.ty][p.tx] && this.fogEnabled) return { kind: 'fog', tx: p.tx, ty: p.ty };
    return { kind: 'none' };
  }

  onPointer(e) {
    if (!this.interactive || !this.clickHandler) return;
    this.clickHandler(this.hit(e));
  }

  onHover(e) {
    if (!this.interactive) { this.canvas.style.cursor = 'default'; return; }
    const h = this.hit(e);
    this.canvas.style.cursor = h.kind === 'house' ? 'pointer' : h.kind === 'fog' ? 'zoom-in' : 'default';
  }

  curve(from, to, route) {
    const a = this.px(from), b = this.px(to);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    let nx = -(b.y - a.y), ny = b.x - a.x;
    const len = Math.hypot(nx, ny) || 1; nx /= len; ny /= len;
    if (ny > 0) { nx = -nx; ny = -ny; } // (nx,ny) now points "up" (ridge side)
    const off = route === 'ridge' ? 55 : -55;
    return { a, b, c: { x: mx + nx * off, y: my + ny * off } };
  }

  at(q, t) {
    const u = 1 - t;
    return { x: u * u * q.a.x + 2 * u * t * q.c.x + t * t * q.b.x, y: u * u * q.a.y + 2 * u * t * q.c.y + t * t * q.b.y };
  }

  async animate(q, t0, t1, ms, revealRoute) {
    const start = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        const k = Math.min(1, (performance.now() - start) / Math.max(1, ms));
        const p = this.at(q, t0 + (t1 - t0) * k);
        this.courier.x = p.x; this.courier.y = p.y;
        if (revealRoute) this.reveal(Math.floor(p.x / TILE), Math.floor(p.y / TILE), 1, this.routeRevealed);
        if (k < 1) requestAnimationFrame(step); else resolve();
      };
      step();
    });
  }

  // Courier travels to a house. onHalf is awaited mid-route (boxes, travelers).
  async travel(house, route, ms, onHalf) {
    const q = this.curve(DEPOT, house, route);
    this.route = { q, route };
    await this.animate(q, 0, 0.5, ms / 2, true);
    if (onHalf) await onHalf();
    await this.animate(q, 0.5, 1, ms / 2, true);
  }

  async returnHome(ms) {
    if (!this.route) return;
    await this.animate(this.route.q, 1, 0, ms, false);
    this.route = null;
    this.courier = { ...this.px(DEPOT) };
  }

  // O2: scouting clears a 3x3 patch. Returns new tiles and any sight found.
  async scout(tx, ty, ms) {
    const home = this.px(DEPOT), dest = this.px({ x: tx, y: ty });
    const q = { a: home, b: dest, c: { x: (home.x + dest.x) / 2, y: (home.y + dest.y) / 2 } };
    await this.animate(q, 0, 1, ms / 2, false);
    const newly = this.reveal(tx, ty, 1, this.scouted);
    await this.animate(q, 1, 0, ms / 2, false);
    let sight = null;
    for (const s of this.sights) {
      if (!s.found && newly.some(([x, y]) => x === s.x && y === s.y)) { s.found = true; sight = s; }
    }
    return { newTiles: newly.length, sight };
  }

  say(text, ms = 3500) {
    this.bubble = { text, until: performance.now() + ms };
  }

  draw(t) {
    const c = this.ctx;
    c.drawImage(this.terrain, 0, 0);
    // route
    if (this.route) {
      const { q } = this.route;
      c.strokeStyle = 'rgba(110,80,40,0.8)'; c.setLineDash([8, 6]); c.lineWidth = 3;
      c.beginPath(); c.moveTo(q.a.x, q.a.y); c.quadraticCurveTo(q.c.x, q.c.y, q.b.x, q.b.y); c.stroke();
      c.setLineDash([]);
    }
    // sights (drawn only once uncovered)
    for (const s of this.sights) {
      if (this.fog[s.y][s.x]) continue;
      const p = this.px(s);
      c.fillStyle = '#4b3b2a'; c.beginPath(); c.arc(p.x, p.y, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f2c14e'; c.beginPath(); c.arc(p.x, p.y, 3, 0, Math.PI * 2); c.fill();
    }
    // fog
    if (this.fogEnabled) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (!this.fog[y][x]) continue;
        const wob = Math.sin(t / 1400 + x * 0.7 + y * 1.3) * 0.04;
        c.fillStyle = `rgba(206,214,222,${0.93 + wob})`;
        c.fillRect(x * TILE - 1, y * TILE - 1, TILE + 2, TILE + 2);
      }
    }
    // depot
    const d = this.px(DEPOT);
    c.fillStyle = '#7a4e2d'; c.fillRect(d.x - 18, d.y - 14, 36, 26);
    c.fillStyle = '#a8432f'; c.beginPath(); c.moveTo(d.x - 22, d.y - 12); c.lineTo(d.x, d.y - 28); c.lineTo(d.x + 22, d.y - 12); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 10px system-ui'; c.textAlign = 'center'; c.fillText('DEPOT', d.x, d.y + 4);
    // houses (always visible through fog so deliveries never depend on exploring)
    for (const h of HOUSES) {
      const p = this.px(h);
      c.fillStyle = '#e9dcc0'; c.fillRect(p.x - 11, p.y - 6, 22, 16);
      c.fillStyle = '#8c3b2b'; c.beginPath(); c.moveTo(p.x - 14, p.y - 5); c.lineTo(p.x, p.y - 17); c.lineTo(p.x + 14, p.y - 5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.95)'; c.fillRect(p.x - 18, p.y + 11, 36, 15);
      c.strokeStyle = '#333'; c.lineWidth = 1; c.strokeRect(p.x - 18, p.y + 11, 36, 15);
      c.fillStyle = '#222'; c.font = 'bold 12px ui-monospace, monospace'; c.fillText(h.id, p.x, p.y + 23);
      if (this.selected === h.id) {
        c.strokeStyle = '#1f5fbf'; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y + 2, 26, 0, Math.PI * 2); c.stroke();
      }
    }
    // Pip and courier
    const cx = this.courier.x, cy = this.courier.y;
    if (this.pip.visible) {
      this.pip.x += (cx - 14 - this.pip.x) * 0.15; this.pip.y += (cy + 10 - this.pip.y) * 0.15;
      c.fillStyle = '#e0913a'; c.beginPath(); c.arc(this.pip.x, this.pip.y, 7, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.arc(this.pip.x + 2, this.pip.y - 2, 1.5, 0, Math.PI * 2); c.fill();
    }
    c.fillStyle = '#2b4c7e'; c.beginPath(); c.arc(cx, cy, 10, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c99a5b'; c.fillRect(cx - 6, cy - 4, 12, 9);
    // storm
    if (this.stormLevel > 0) {
      c.fillStyle = `rgba(30,35,50,${0.45 * this.stormLevel})`; c.fillRect(0, 0, W, H);
      c.strokeStyle = `rgba(200,210,230,${0.6 * this.stormLevel})`; c.lineWidth = 1.5;
      for (let i = 0; i < 120; i++) {
        const x = (i * 97 + t * 0.6) % W, y = (i * 53 + t * 1.1) % H;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x - 6, y + 16); c.stroke();
      }
    }
    // Pip's speech bubble
    if (this.bubble && performance.now() < this.bubble.until && this.pip.visible) {
      c.font = '13px system-ui';
      const tw = Math.min(300, c.measureText(this.bubble.text).width + 16);
      const bx = Math.min(W - tw - 6, Math.max(6, this.pip.x - tw / 2)), by = Math.max(6, this.pip.y - 44);
      c.fillStyle = 'rgba(255,255,255,0.96)'; c.fillRect(bx, by, tw, 24);
      c.strokeStyle = '#e0913a'; c.strokeRect(bx, by, tw, 24);
      c.fillStyle = '#222'; c.textAlign = 'left'; c.fillText(this.bubble.text, bx + 8, by + 16, tw - 16);
      c.textAlign = 'center';
    }
  }
}
