// Arcade Trio: stage flow, checkpoints (E1 cheer wall, E3 Party/Chill,
// O3 power-up offers, A3 coin sharing), pause/quit, finale and data.

import { CONFIG } from './config.js';
import { Logger } from './logger.js';
import { Loop, sound, input } from './engine.js';
import { screen } from './ui.js';
import { el } from './util.js';
import { OFFERS, CHEER_PRESETS, PIP } from './content.js';
import { World1 } from './world1.js';
import { World2 } from './world2.js';
import { World3 } from './world3.js';
import { computeIndicators } from './indicators.js';

const log = new Logger();
const canvas = document.querySelector('#game');
const loop = new Loop(canvas);

const game = {
  log, loop, sound,
  score: 0,
  coins: 0,
  toOthers: 0,        // coins (as points) that go to the next real player
  mode: 'chill',
  skins: { shield: 'Bubble Shield', hat: 'Red Cap', skin: 'Green Scales', bank: 'Bell Bank', power: 'Sun Seed', lantern: 'Oil Lantern' },
  pauses: [],         // { t, kind } in sim time (N3)
  cheersSent: [],
  addScore(n) { this.score = Math.max(0, this.score + n); },
};
const SKIN_KEY = { shield: 'shield', hat: 'hat', skin: 'skin', bank: 'bank', power: 'power', lantern: 'lantern' };

let cheersFromOthers = [];
let quitting = false;

// ---------------------------------------------------------------------------
// Pause menu (N3 counts pauses and quit attempts after setbacks)
loop.onPause = async () => {
  if (loop.paused) return;
  loop.paused = true;
  game.pauses.push({ t: loop.t, kind: 'pause' });
  log.log('pause', { simT: Math.round(loop.t) });
  for (;;) {
    const r = await screen({ title: 'Paused', buttons: [{ label: 'Resume', value: 'resume', cls: 'primary' }, { label: 'Quit game', value: 'quit' }] });
    if (r.value === 'resume') break;
    game.pauses.push({ t: loop.t, kind: 'quit_attempt' });
    log.log('quit_attempt', { simT: Math.round(loop.t) });
    const c = await screen({ title: 'Quit the game?', body: '<p>Your progress and bonus for this game will be lost.</p>', buttons: [{ label: 'Keep playing', value: 'stay', cls: 'primary' }, { label: 'Quit', value: 'quit' }] });
    if (c.value === 'quit') { quitting = true; log.log('quit_confirmed', { simT: Math.round(loop.t) }); await submit(true); return; }
  }
  log.log('resume', { simT: Math.round(loop.t) });
  loop.paused = false;
};

// ---------------------------------------------------------------------------
// Checkpoint pieces

async function partyOrChill(world) {
  const r = await screen({
    title: `World ${world}: Party or Chill?`,
    body: `<div class="choice-cards">
      <div class="choice party"><strong>Party</strong><span>Loud music, crowds and confetti.</span></div>
      <div class="choice chill"><strong>Chill</strong><span>Calm music, quiet screen.</span></div>
    </div><p class="muted">Both play exactly the same. Only the look and sound change.</p>`,
    buttons: [{ label: 'Party', value: 'party' }, { label: 'Chill', value: 'chill' }],
  });
  game.mode = r.value;
  log.log('mode', { world, choice: r.value, decisionMs: r.ms });
}

async function offers(world) {
  for (const o of OFFERS.filter((x) => x.world === world)) {
    const r = await screen({
      title: 'Power-up offer',
      body: `<p>Swap your <b>${o.from}</b> for the new <b>${o.to}</b>?</p><p class="muted">${o.note}</p>`,
      buttons: [{ label: `Keep ${o.from}`, value: 'keep' }, { label: `Swap to ${o.to}`, value: 'swap' }],
    });
    if (r.value === 'swap') game.skins[SKIN_KEY[o.kind]] = o.to;
    log.log('offer', { world, offer: o.id, swapped: r.value === 'swap', decisionMs: r.ms });
  }
}

async function cheerWall(checkpoint) {
  const sentHere = [];
  const shown = cheersFromOthers.slice(0, 8);
  const r = await screen({
    title: 'Cheer wall',
    cls: 'wide',
    body: '',
    onMount: (box, finish) => {
      const list = el('ul', { class: 'cheers' }, shown.length ? shown.map((c) => el('li', {}, c.text)) : el('li', { class: 'muted' }, 'No cheers here yet. Yours could be the first.'));
      const btns = el('div', { class: 'cheer-btns' }, CHEER_PRESETS.map((txt, i) => {
        const b = el('button', { class: 'btn small', type: 'button', id: `cheer-${i}` }, txt);
        b.addEventListener('click', () => {
          b.disabled = true; b.textContent = `Sent: ${txt}`;
          sentHere.push(txt); game.cheersSent.push({ checkpoint, text: txt });
          log.log('cheer_sent', { checkpoint, text: txt });
        });
        return b;
      }));
      const go = el('button', { class: 'btn primary', type: 'button', id: 'cheer-continue' }, 'Continue');
      go.addEventListener('click', () => finish('continue'));
      box.append(
        el('p', {}, 'Cheers left by other players in this study:'), list,
        el('p', {}, 'Send a cheer to the players who come after you. It\'s free.'), btns,
        el('div', { class: 'btn-row' }, go),
      );
    },
  });
  log.log('cheer_wall', { checkpoint, sent: sentHere.length, timeMs: r.ms, shown: shown.length });
}

async function coinShare(n) {
  const pouch = CONFIG.coinPouch;
  let moved = false, firstMoveMs = null;
  const t0 = performance.now();
  const r = await screen({
    title: 'Share coins?',
    body: `<p>You find a pouch of <b>${pouch} coins</b>. You can split it with the next player in this study. Coins you give are added to their real bonus. Coins you keep are added to yours.</p>`,
    onMount: (box, finish) => {
      const out = el('p', { class: 'split-out' }, 'Move the slider to choose.');
      const range = el('input', { type: 'range', min: 0, max: pouch, step: 1, value: Math.round(pouch / 2), id: 'share-range', class: 'slider', 'aria-label': 'Coins for the next player' });
      const ok = el('button', { class: 'btn primary', type: 'button', id: 'share-confirm', disabled: true }, 'Confirm');
      range.addEventListener('input', () => {
        if (!moved) { moved = true; firstMoveMs = Math.round(performance.now() - t0); }
        out.textContent = `You keep ${pouch - +range.value}, the next player gets ${range.value}`;
        ok.disabled = false;
      });
      ok.addEventListener('click', () => finish(+range.value));
      box.append(el('div', { class: 'split' }, el('span', {}, 'You'), range, el('span', {}, 'Next player')), out, el('div', { class: 'btn-row' }, ok));
    },
  });
  const give = r.value;
  game.addScore((pouch - give) * CONFIG.coinValue);
  game.toOthers += give * CONFIG.coinValue;
  log.log('coin_share', { n, pouch, given: give, share: give / pouch, decisionMs: r.ms, firstMoveMs });
}

// ---------------------------------------------------------------------------
async function runWorld(WorldClass, n) {
  log.setStage(`world${n}`);
  sound.startMusic(game.mode);
  const w = new WorldClass(game);
  await loop.run(w);
  sound.stopMusic();
  log.backup();
}

async function intro() {
  log.setStage('checkpointA');
  const keyboard = !matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: fine)').matches;
  log.log('keyboard_check', { likelyKeyboard: keyboard });
  if (!keyboard) await screen({ title: 'Keyboard needed', body: '<p>This game is played with the arrow keys and the space bar. Please switch to a computer with a keyboard.</p>', buttons: [{ label: 'Continue anyway', value: 'ok' }] });
  const money = (CONFIG.coinValue / CONFIG.pointsPerPenny).toFixed(1);
  await screen({
    title: 'Arcade Trio',
    body: `<p>Your friend is locked at the top of a tower. Cross three worlds to get there: a run, a snake field and a dark maze.</p>
      <p>Your score becomes a real bonus: every ${CONFIG.pointsPerPenny} points = ${CONFIG.currency}0.01 (a coin is worth ${money}p).</p>
      <p>Some other players in this study are real people: cheers you send are shown to later players, and coins you share go into the next player's real bonus.</p>
      <p class="muted">About 12 minutes. Arrow keys plus Space. P pauses.</p>`,
    buttons: [{ label: 'Start', value: 'ok', cls: 'primary' }],
  });
  sound.unlock();
  await screen({ title: 'Meet Pip', body: `<div class="pip-art" aria-hidden="true"></div><p>"${PIP.meet}"</p>`, buttons: [{ label: 'Let\'s go, Pip', value: 'ok' }] });
}

async function finale() {
  log.setStage('finale');
  await coinShare(3);
  await screen({ title: 'The tower top', body: '<div class="rescue" aria-hidden="true"></div><p>You reach the top of the tower. The door swings open and your friend runs out. Pip does a very big hop.</p>', buttons: [{ label: 'Hooray', value: 'ok', cls: 'primary' }] });
  // high-score table (stats only, never trait scores)
  let table = [];
  try { table = JSON.parse(localStorage.getItem('arcadetrio:scores') || '[]'); } catch { table = []; }
  table.push({ name: 'You', score: game.score, at: Date.now() });
  table.sort((a, b) => b.score - a.score);
  try { localStorage.setItem('arcadetrio:scores', JSON.stringify(table.slice(0, 10))); } catch { /* ignore */ }
  const rows = table.slice(0, 8).map((r, i) => `<tr${r.name === 'You' && r.score === game.score ? ' class="me"' : ''}><td>${i + 1}</td><td>${r.name === 'You' && r.score === game.score ? 'You (now)' : 'Earlier game'}</td><td>${r.score}</td></tr>`).join('');
  const money = (pts) => `${CONFIG.currency}${(pts / CONFIG.pointsPerPenny / 100).toFixed(2)}`;
  await screen({
    title: 'Final score',
    cls: 'wide',
    body: `<p class="big-score">${game.score}</p><p>Bonus: <b>${money(game.score)}</b>. Coins you shared, going to the next player: <b>${money(game.toOthers)}</b>.</p>
      <div class="scroll"><table class="scores"><thead><tr><th>#</th><th>Player</th><th>Score</th></tr></thead><tbody>${rows}</tbody></table></div>`,
    buttons: [{ label: 'Continue', value: 'ok', cls: 'primary' }],
  });
  const enjoy = await screen({ title: 'One last thing', body: '<p>How much did you enjoy the game?</p>', buttons: [1, 2, 3, 4, 5].map((n) => ({ label: String(n), value: n })).concat([{ label: 'Skip', value: null }]) });
  log.log('enjoyment', { rating: enjoy.value });
  await screen({
    title: 'About the game',
    body: `<p>Thanks for playing! A few things were set up in advance and happened the same way for every player: the collapsing bridge, the rockfall, the rival snake's swerves and theft, the lunging hounds and the hidden hound. They weren't your fault.</p>
      <p>Coins you shared are paid as a real bonus to the next player in this study. Cheers you sent will be shown to later players.</p>`,
    buttons: [{ label: 'Finish', value: 'ok', cls: 'primary' }],
  });
}

async function loadCheers() {
  try {
    const res = await fetch(CONFIG.cheersUrl, { cache: 'no-store' });
    const data = await res.json();
    cheersFromOthers = Array.isArray(data) ? data.filter((c) => c && typeof c.text === 'string' && CHEER_PRESETS.includes(c.text)) : [];
  } catch { cheersFromOthers = []; }
  log.log('cheers_loaded', { n: cheersFromOthers.length });
}

async function submit(quit = false) {
  sound.stopMusic();
  loop.scene = null;
  const data = log.export({ quit, final: { score: game.score, coins: game.coins, toOthers: game.toOthers, skins: game.skins }, cheersSent: game.cheersSent, indicators: computeIndicators(log.events) });
  window.__sessionData = data;
  try { localStorage.setItem('arcadetrio:' + data.sessionId, JSON.stringify(data)); } catch { /* ignore */ }
  let sent = false;
  if (CONFIG.dataEndpoint) {
    try { sent = (await fetch(CONFIG.dataEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })).ok; } catch { sent = false; }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const next = CONFIG.completionUrl ? CONFIG.completionUrl.replace('{pid}', encodeURIComponent(data.participant.pid)).replace('{session}', data.sessionId) : '';
  document.querySelector('#screen').hidden = false;
  document.querySelector('#screen').innerHTML = '';
  document.querySelector('#screen').append(el('div', { class: 'screen-box end' },
    el('h2', {}, quit ? 'Game ended' : 'Thanks for playing'),
    el('p', {}, sent ? 'Your data has been saved.' : CONFIG.dataEndpoint ? 'We couldn\'t reach the server. Please download the data file and send it to the researcher.' : 'Session finished.'),
    el('div', { class: 'btn-row' },
      el('a', { class: 'btn', href: URL.createObjectURL(blob), download: `arcadetrio-${data.sessionId}.json` }, 'Download data file'),
      next ? el('a', { class: 'btn primary', href: next }, 'Continue') : null)));
}

async function main() {
  if (CONFIG.testMode) window.__arcade = { game, log, loop, input };
  log.log('start', { config: { version: CONFIG.version, seed: CONFIG.seed, scale: CONFIG.scale, warp: CONFIG.warp } });
  await loadCheers();
  // Checkpoint A
  await intro();
  await partyOrChill(1);
  await offers(1);
  await cheerWall('A');
  await runWorld(World1, 1);
  if (quitting) return;
  // Checkpoint B
  log.setStage('checkpointB');
  await coinShare(1);
  await partyOrChill(2);
  await offers(2);
  await cheerWall('B');
  await runWorld(World2, 2);
  if (quitting) return;
  // Checkpoint C
  log.setStage('checkpointC');
  await coinShare(2);
  await partyOrChill(3);
  await offers(3);
  await cheerWall('C');
  await runWorld(World3, 3);
  if (quitting) return;
  await finale();
  await submit(false);
}

main().catch((err) => {
  console.error(err);
  log.log('error', { message: String(err?.message || err), stack: String(err?.stack || '') });
  log.backup();
});
