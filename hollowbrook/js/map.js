// The valley map: place positions, regions and drawing (Canvas 2D, 800x600).

import { CONFIG } from './config.js';
import { GLADES, VILLAGERS, SQUARE_PEOPLE } from './content.js';

export const W = 800, H = 600;

// cat = where time spent standing here is counted (see indicators.js).
export const PLACES = {
  house:    { x: 92,  y: 352, label: 'Farmhouse',     cat: 'farm' },
  shed:     { x: 300, y: 345, label: 'Tool shed',     cat: 'farm' },
  field:    { x: 190, y: 452, label: 'Field',         cat: 'farm' },
  bin:      { x: 350, y: 530, label: 'Shipping bin',  cat: 'farm' },
  woods:    { x: 205, y: 290, label: 'Woods path',    cat: 'explore' },
  ruin:     { x: 425, y: 165, label: 'Strange ruin',  cat: 'explore', fromDay: 2 },
  library:  { x: 560, y: 128, label: 'Library',       cat: 'learn' },
  workshop: { x: 712, y: 128, label: 'Workshop',      cat: 'learn' },
  square:   { x: 615, y: 375, label: 'Village square',cat: 'village' },
  board:    { x: 482, y: 322, label: 'Request board', cat: 'help' },
  post:     { x: 722, y: 528, label: 'Post office',   cat: 'post' },
};
GLADES.forEach((g, i) => { PLACES['glade' + i] = { x: g.x, y: g.y, label: g.name, cat: 'explore', glade: i }; });

export const PLOT_POS = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 110 + (i % 3) * 80, y: 425 + Math.floor(i / 3) * 70, w: 62, h: 50 }));
// 8 fence segments around the field
export const FENCE_POS = [
  [90, 410, 175, 410], [175, 410, 290, 410], [290, 410, 290, 470], [290, 470, 290, 545],
  [290, 545, 175, 545], [175, 545, 90, 545], [90, 545, 90, 470], [90, 470, 90, 410],
];
const SQUARE_SPOTS = [[560, 330], [670, 330], [690, 405], [610, 430], [540, 410], [585, 300]];
export function villagerPos(id) {
  const i = SQUARE_PEOPLE.indexOf(id);
  return i < 0 ? null : { x: SQUARE_SPOTS[i][0], y: SQUARE_SPOTS[i][1] };
}

export function inWoods(x, y) { return x < 385 && y < 275; }

// Which place a point is at (within r px), considering what is visible.
export function placeAt(x, y, game, r = 34) {
  let best = null, bd = r;
  for (const [id, p] of Object.entries(PLACES)) {
    if (p.fromDay && game.day < p.fromDay) continue;
    if (p.glade != null && !game.glades[p.glade]) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

// ---------------------------------------------------------------------------
function rect(ctx, x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
function circle(ctx, x, y, r, fill) { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function label(ctx, text, x, y, color = '#2b2418') {
  ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,250,235,.85)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function building(ctx, x, y, w, h, wall, roof) {
  rect(ctx, x - w / 2, y - h, w, h, wall);
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(x - w / 2 - 8, y - h); ctx.lineTo(x, y - h - 26); ctx.lineTo(x + w / 2 + 8, y - h); ctx.fill();
  rect(ctx, x - 7, y - 20, 14, 20, '#5a3b22');
}
// fixed tree positions (deterministic)
const TREES = [];
{ let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 120; k++) { const x = r() * 380, y = r() * 270; if (!GLADES.some((g) => Math.hypot(g.x - x, g.y - y) < 34)) TREES.push([x, y, 11 + r() * 9]); } }

export function drawMap(ctx, g, time) {
  const night = Math.max(0, (g.minute - 480) / 120); // dusk over the last 2 hours
  // ground
  rect(ctx, 0, 0, W, H, g.day === CONFIG.stormNight + 1 && g.minute < 200 ? '#7fa36a' : '#9cc47e');
  // brook
  ctx.strokeStyle = '#6fb0d6'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(400, 0); ctx.bezierCurveTo(440, 200, 380, 300, 455, 600); ctx.stroke();
  // paths
  ctx.strokeStyle = '#d9c79a'; ctx.lineWidth = 16; ctx.lineCap = 'round';
  const path = (pts) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke(); };
  path([[92, 360], [300, 360], [482, 330], [615, 375], [722, 535]]);
  path([[205, 300], [300, 360]]); path([[482, 330], [560, 140], [712, 140]]); path([[300, 360], [350, 530]]);
  if (g.day >= 2) path([[440, 175], [482, 330]]);
  // woods
  rect(ctx, 0, 0, 385, 275, '#5f8f4f');
  for (const [i, gl] of GLADES.entries()) circle(ctx, gl.x, gl.y, 30, g.glades[i] ? '#8dbb6c' : '#5f8f4f');
  for (const [x, y, r] of TREES) { circle(ctx, x, y + 3, r, 'rgba(0,0,0,.15)'); circle(ctx, x, y, r, '#3f6e3a'); circle(ctx, x - r / 3, y - r / 3, r / 2.2, '#4f8247'); }
  for (const [i, gl] of GLADES.entries()) {
    if (!g.glades[i]) continue;
    label(ctx, gl.name, gl.x, gl.y + 44);
    const o = g.woodsToday;
    if (o.oddities[i] && !o.taken[i]) { circle(ctx, gl.x - 8, gl.y + 4, 6, '#f3e27a'); circle(ctx, gl.x - 8, gl.y + 4, 3, '#fff'); }
    if (o.seeds[i] && !o.gathered[i]) for (let k = 0; k < 3; k++) circle(ctx, gl.x + 8 + k * 5, gl.y - 6 + (k % 2) * 6, 3, '#b06ad0');
  }
  ctx.fillStyle = 'rgba(40,60,30,.7)'; ctx.fillRect(296, 279, 84, 18); ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#f4f1e0'; ctx.fillText('Wild woods', 338, 292);
  // ruin (appears on day 2)
  if (g.day >= 2) {
    const R = PLACES.ruin;
    rect(ctx, R.x - 30, R.y - 26, 60, 36, '#9b968a'); rect(ctx, R.x - 30, R.y - 40, 12, 14, '#9b968a'); rect(ctx, R.x + 14, R.y - 46, 16, 20, '#9b968a');
    ctx.strokeStyle = '#6d685e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R.x, R.y - 8, 9, 0, Math.PI * 1.6); ctx.stroke();
    label(ctx, 'Strange ruin', R.x, R.y + 26);
  }
  // farm
  rect(ctx, 20, 300, 365, 280, '#a9cc85');
  building(ctx, PLACES.house.x, PLACES.house.y, 90, 54, '#e8d3a8', '#b5523b');
  label(ctx, 'Farmhouse', PLACES.house.x, PLACES.house.y + 16);
  building(ctx, PLACES.shed.x, PLACES.shed.y, 50, 34, '#b38a5a', '#7b5a3a');
  label(ctx, g.shedTidy ? 'Tool shed' : 'Tool shed (messy)', PLACES.shed.x, PLACES.shed.y + 16);
  // plots
  PLOT_POS.forEach((p, i) => {
    const pl = g.plots[i];
    rect(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, pl.watered ? '#6a4a2e' : '#8a6440');
    if (pl.debris) { ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 3; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(p.x - 24 + k * 14, p.y - 14); ctx.lineTo(p.x - 14 + k * 14, p.y + 14); ctx.stroke(); } }
    if (pl.crop) {
      const c = CONFIG.crops[pl.crop], ripe = pl.growth >= c.days;
      const col = pl.crop === 'turnip' ? '#f1ecdf' : pl.crop === 'sunberry' ? '#f0a020' : '#9a7ae0';
      for (let k = 0; k < 4; k++) {
        const x = p.x - 18 + (k % 2) * 36, y = p.y - 10 + Math.floor(k / 2) * 20, s = 3 + Math.min(1, pl.growth / c.days) * 5;
        circle(ctx, x, y, s, '#4c8a3c'); if (ripe) circle(ctx, x, y + 2, 4, col);
      }
    }
    if (pl.covered) { ctx.fillStyle = 'rgba(232,206,120,.75)'; ctx.fillRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h); }
    ctx.fillStyle = '#2b2418'; ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.fillText(String(i + 1), p.x - p.w / 2 + 3, p.y - p.h / 2 + 11);
  });
  FENCE_POS.forEach(([x1, y1, x2, y2], i) => {
    ctx.strokeStyle = g.fence[i] ? '#7a5532' : '#c0392b'; ctx.lineWidth = g.fence[i] ? 4 : 2;
    ctx.setLineDash(g.fence[i] ? [] : [6, 8]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
  });
  label(ctx, 'Field', PLACES.field.x, 400);
  rect(ctx, PLACES.bin.x - 16, PLACES.bin.y - 12, 32, 22, '#8a5a2b'); label(ctx, 'Shipping bin', PLACES.bin.x, PLACES.bin.y + 26);
  // library + workshop
  building(ctx, PLACES.library.x, PLACES.library.y, 96, 60, '#d8c7e8', '#5d4c8a'); label(ctx, 'Library', PLACES.library.x, PLACES.library.y + 18);
  building(ctx, PLACES.workshop.x, PLACES.workshop.y, 84, 52, '#e3c7a0', '#8a5a2b'); label(ctx, 'Workshop', PLACES.workshop.x, PLACES.workshop.y + 18);
  // square
  circle(ctx, PLACES.square.x, PLACES.square.y, 112, '#e2d6b4');
  circle(ctx, PLACES.square.x, PLACES.square.y, 26, '#bfb5a0'); circle(ctx, PLACES.square.x, PLACES.square.y, 19, '#7fc0e4');
  if (g.day === CONFIG.festivalDay) {
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; circle(ctx, PLACES.square.x + Math.cos(a) * 100, PLACES.square.y + Math.sin(a) * 100, 5, ['#e0679a', '#f0c040', '#5fa8d3'][k % 3]); }
    label(ctx, 'Festival!', PLACES.square.x, PLACES.square.y - 34, '#b5523b');
  } else label(ctx, 'Village square', PLACES.square.x, PLACES.square.y - 96);
  for (const id of SQUARE_PEOPLE) {
    if (!g.villagerPresent(id)) continue;
    const p = villagerPos(id);
    circle(ctx, p.x, p.y + 10, 9, 'rgba(0,0,0,.15)'); circle(ctx, p.x, p.y, 10, VILLAGERS[id].color); circle(ctx, p.x, p.y - 12, 7, '#f1d3b0');
    label(ctx, VILLAGERS[id].name, p.x, p.y + 26);
  }
  if (g.day >= 1) { // Clover the goat, by Otto
    const o = villagerPos('otto'); circle(ctx, o.x + 20, o.y + 6, 7, '#f4f1ea'); circle(ctx, o.x + 26, o.y + 2, 4, '#f4f1ea');
  }
  // board + post
  rect(ctx, PLACES.board.x - 20, PLACES.board.y - 30, 40, 26, '#8a5a2b'); rect(ctx, PLACES.board.x - 16, PLACES.board.y - 27, 32, 20, '#f2e6c4');
  const posted = g.requests.filter((r) => r.source === 'board' && r.day === g.day && r.status === 'posted').length;
  for (let k = 0; k < posted; k++) rect(ctx, PLACES.board.x - 12 + k * 13, PLACES.board.y - 24, 9, 12, '#fff');
  label(ctx, 'Request board', PLACES.board.x, PLACES.board.y + 14);
  building(ctx, PLACES.post.x, PLACES.post.y, 70, 44, '#f0d9d0', '#b5523b'); label(ctx, 'Post office', PLACES.post.x, PLACES.post.y + 18);
  // player
  const pl = g.player;
  circle(ctx, pl.x, pl.y + 10, 9, 'rgba(0,0,0,.2)'); circle(ctx, pl.x, pl.y, 10, '#2f6fbf'); circle(ctx, pl.x, pl.y - 12, 7, '#f1d3b0');
  rect(ctx, pl.x - 10, pl.y - 21, 20, 4, '#c8a040'); rect(ctx, pl.x - 6, pl.y - 26, 12, 6, '#c8a040');
  if (g.target) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.target.x, g.target.y, 8 + Math.sin(time / 150) * 2, 0, Math.PI * 2); ctx.stroke(); }
  if (g.busy) {
    const f = Math.min(1, (g.minute - g.busy.start) / g.busy.minutes);
    rect(ctx, pl.x - 22, pl.y - 40, 44, 7, 'rgba(0,0,0,.5)'); rect(ctx, pl.x - 21, pl.y - 39, 42 * f, 5, '#ffd34d');
  }
  // light: dusk, storm morning, frost warning
  if (night > 0) { ctx.fillStyle = `rgba(30,25,70,${night * 0.35})`; ctx.fillRect(0, 0, W, H); }
  if (g.day === CONFIG.frostWarningDay) { ctx.fillStyle = 'rgba(200,225,255,.12)'; ctx.fillRect(0, 0, W, H); }
}
