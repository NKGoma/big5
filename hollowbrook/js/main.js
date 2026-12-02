// Hollowbrook: arrival scene, the 7-day week with its scripted events,
// the farm summary, debrief and data.

import { CONFIG, DAY_NAMES } from './config.js';
import { Logger } from './logger.js';
import { screen } from './ui.js';
import { el } from './util.js';
import * as C from './content.js';
import { Game } from './game.js';
import { Panel } from './panel.js';
import { drawMap, W, H } from './map.js';
import { Bot } from './bot.js';
import { computeIndicators } from './indicators.js';

const log = new Logger();
const game = new Game(log);
const canvas = document.querySelector('#map');
const ctx = canvas.getContext('2d');
const panel = new Panel(document.querySelector('#panel'), game);
const bot = CONFIG.bot ? new Bot(game, CONFIG.bot) : null;
let mail = { gifts: [], notes: [] };

// ---------------------------------------------------------------------------
// Render loop and input
let last = performance.now();
function frame(now) {
  const dt = Math.min(250, now - last); last = now;
  game.update(dt);
  bot?.update(dt);
  drawMap(ctx, game, now);
  panel.render();
  requestAnimationFrame(frame);
}

canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  game.walkTo({ x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H });
});

// Pause (button or P / Esc). Logged; the clock stops.
let pausing = false;
game.onPauseRequest = async () => {
  if (pausing || game.paused || !game.dayOpen) return;
  pausing = true; game.paused = true;
  game.ev('pause', {});
  await screen({ title: 'Paused', body: '<p>The clock is stopped.</p>', buttons: [{ label: 'Resume', value: 'resume', cls: 'primary' }] });
  game.ev('resume', {});
  game.paused = false; pausing = false;
};
addEventListener('keydown', (e) => { if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') game.onPauseRequest(); });

// A scripted screen: the clock is paused while it shows. Afterwards we time
// how long the player takes to act again (N1 latency).
async function scripted(id, opts) {
  game.paused = true;
  const r = await screen(opts);
  game.ev('screen', { id, choice: r.value ?? null, ms: r.ms });
  return r;
}
function resume(afterId) { game.paused = false; game.awaitFirst = { id: afterId, t: performance.now() }; }

// ---------------------------------------------------------------------------
// Gifts with real players (A3)
async function giftScreen(day, kind) {
  const purse = CONFIG.giftPurse;
  let received = null;
  if (kind === 'reply') {
    received = mail.gifts.length ? mail.gifts[(day === 1 ? 0 : 1) % mail.gifts.length] : null;
    if (received) {
      game.coins += received.coins || 0;
      if (received.note) game.notesReceived.push({ text: received.note, day });
    }
    game.ev('gift_received', { real: !!received, coins: received?.coins || 0 });
  }
  const intro = kind === 'goodbye'
    ? '<p>The week is over. Before you go, you can send a goodbye gift to a real player in another town.</p>'
    : received
      ? `<p>The postman brings a parcel from a real player in another town: <b>${received.coins || 0} coins</b>${received.note ? ` and a note: <i>"${received.note}"</i>` : ''}.</p><p>Would you like to send something back?</p>`
      : '<p>The post office explains that players in other towns can send each other gifts this week. The first parcels are still on their way.</p><p>You can send one now.</p>';
  const r = await scripted(`gift_${day}`, {
    title: kind === 'goodbye' ? 'A goodbye gift' : 'A parcel at the door',
    body: `${intro}<p>The post office gives you a gift purse of <b>${purse} coins</b>. Choose how many to send. Whatever you don't send is yours to keep.</p><p class="muted">Gifts really do go to another participant in this study.</p>`,
    onMount: (box, finish) => {
      const out = el('div', { class: 'split-out' }, `Send 0 · keep ${purse}`);
      const range = el('input', { type: 'range', min: 0, max: purse, step: 1, value: 0, class: 'slider', id: 'share-range', 'aria-label': 'Coins to send' });
      range.addEventListener('input', () => { out.textContent = `Send ${range.value} · keep ${purse - range.value}`; });
      const go = el('button', { class: 'btn primary', type: 'button', id: 'share-confirm' }, 'Confirm');
      go.addEventListener('click', () => finish(Number(range.value)));
      box.append(el('div', { class: 'split' }, el('span', {}, 'Keep'), range, el('span', {}, 'Send')), out, el('div', { class: 'btn-row' }, go));
    },
  });
  const sent = r.value;
  game.coins += purse - sent; game.toOthers += sent;
  if (sent > 0) game.mailSent.push({ kind: 'gift', coins: sent, day });
  game.ev('gift_sent', { kind, sent, purse, share: sent / purse, real: !!received, ms: r.ms });
}

// ---------------------------------------------------------------------------
// Mornings: the day card and the scripted events of the week plan
async function morning(day, overnightNote) {
  const lines = [];
  if (overnightNote) lines.push(overnightNote);
  const board = (C.BOARD_REQUESTS[day] || []).length;
  lines.push(`<p class="muted">New requests on the board today: ${board}.</p>`);
  let lastId = `day_${day}`;
  await scripted(lastId, { title: `Day ${day} · ${DAY_NAMES[day]}`, body: lines.join(''), buttons: [{ label: 'Start the day', value: 'ok', cls: 'primary' }] });

  if (day === 1) {
    await scripted('mara_tour', {
      title: 'Mara, your neighbor',
      body: `<p>"Welcome to Hollowbrook! I'm Mara, from the farm next door. Your field is just there, the woods are up north, and the village is east, past the brook."</p>
        <p>"I've lent you my old hoe and watering can. They're in your tool shed. <b>Please put them back in the shed at the end of each day</b>, the damp gets into them otherwise."</p>
        <p>"There's no rush with anything. Do whatever you like with your days."</p>`,
      buttons: [{ label: 'Thanks, Mara', value: 'ok', cls: 'primary' }],
    });
    game.ev('tool_rule', {});
    await giftScreen(1, 'reply');
  }
  if (day === 2) {
    const r = await scripted('fence_request', {
      title: 'A big request',
      body: `<p>Hal the carpenter knocks on your door. "The meadow fence came down in the wind. Could you help me rebuild it? It's a big job, about <b>3 hours</b>. Today or tomorrow, whenever suits."</p>`,
      buttons: [{ label: 'Yes, I\'ll help', value: 'yes' }, { label: 'Sorry, not this time', value: 'no' }],
    });
    const q = game.postRequest({ ...C.FENCE_REQUEST, source: 'door' });
    game.answerRequest(q, r.value === 'yes', 'door');
    await scripted('ruin_appears', { title: 'Something new', body: '<p>Pia runs past, breathless. "There\'s a ruin at the edge of the woods! It wasn\'t there yesterday. I\'m sure it wasn\'t!"</p>', buttons: [{ label: 'Continue', value: 'ok', cls: 'primary' }] });
    lastId = 'ruin_appears';
  }
  if (day === 3) lastId = 'storm';
  if (day === 4) {
    await scripted('criticism', {
      title: 'Bram stops by',
      body: `<p>Bram walks past your farm with Wren and Hal. He stops and points.</p><p>"Look at that fence. Half of it's on the ground. And those rows! My grandmother planted straighter rows with her eyes shut." Hal laughs awkwardly. Wren looks away.</p>`,
      buttons: [{ label: 'Continue', value: 'ok' }],
    });
    game.ev('criticism', {});
    await giftScreen(4, 'reply');
    lastId = 'criticism';
  }
  if (day === CONFIG.frostWarningDay) {
    await scripted('frost_warning', { title: 'Frost warning', body: '<p>A notice from the village board: <b>possible frost tonight</b>. Frost can damage delicate crops. Plots can be covered with straw at the field (15 min each). The barometer in your farmhouse has the forecast.</p>', buttons: [{ label: 'Continue', value: 'ok' }] });
    game.ev('frost_warning', {});
    lastId = 'frost_warning';
  }
  if (C.OTTO_FAVORS[day]) {
    const f = C.OTTO_FAVORS[day];
    const r = await scripted(`otto_${day}`, {
      title: 'Otto asks a favor',
      body: `<p>Otto, whose goat ate your garden, is at your door, hat in hand. "${day === 5 ? 'Could you help me mend Clover\'s pen? About an hour. Then she can\'t get out again.' : 'Could you spare 2 crops for Clover\'s feed? I\'m running short.'}"</p>`,
      buttons: [{ label: 'Sure, I\'ll help', value: 'yes' }, { label: 'Not today', value: 'no' }],
    });
    const q = game.postRequest({ ...f, source: 'door' });
    game.answerRequest(q, r.value === 'yes', 'door');
    game.ev('otto_favor', { accepted: r.value === 'yes' });
  }
  if (C.ORGANIZE[day]) {
    const o = C.ORGANIZE[day];
    const r = await scripted(`organize_${day}`, {
      title: day === 6 ? 'The mayor needs a volunteer' : 'Mayor Wren has an idea',
      body: day === 6
        ? '<p>"Tomorrow is the festival, and I need someone to run it: open it, lead the dance, keep things moving. It takes about <b>2 hours</b> of your day tomorrow. Would you?"</p>'
        : `<p>"Would you organize ${o.what} ${o.when}? You'd gather everyone in the square and run it. It takes about <b>2 hours</b>, whenever you like today."</p>`,
      buttons: [{ label: 'I\'ll do it', value: 'yes' }, { label: 'Someone else, please', value: 'no' }],
    });
    game.organize[day] = { accepted: r.value === 'yes', runDay: day === 6 ? 7 : day, done: false };
    game.ev('organize_offer', { offerDay: day, accepted: r.value === 'yes', ms: r.ms });
  }
  if (day === CONFIG.festivalDay) {
    await scripted('festival', { title: 'Festival day!', body: '<p>Bunting over the square, music from the fountain, pies cooling on every windowsill. The Friday festival runs all day: dancing, a pie contest, a sack race and lanterns.</p>', buttons: [{ label: 'Continue', value: 'ok' }] });
  }
  return lastId;
}

game.onTimed = async (id) => {
  if (id === 'crows') {
    const msg = game.crows();
    await scripted('crows', { title: 'Crows!', body: `<p>${msg}</p>`, buttons: [{ label: 'Continue', value: 'ok' }] });
  }
  if (id === 'goat') {
    const what = game.goat();
    const r = await scripted('goat', {
      title: 'Clover the goat',
      body: `<p>Otto's goat Clover squeezed under your gate and ate ${what}. Otto comes running, red in the face.</p><p>"I'm so sorry! She's never done that before. Well. She has. But not to you."</p>`,
      buttons: [{ label: '"Accidents happen. Don\'t worry."', value: 'forgive' }, { label: '"Say nothing"', value: 'silent' }, { label: '"You owe me for that. Keep your goat fenced!"', value: 'confront' }],
    });
    if (r.value === 'confront') { game.coins += CONFIG.pay.confrontPayment; game.say(`Otto pays you ${CONFIG.pay.confrontPayment} coins, looking at his boots.`); }
    game.ev('goat_response', { choice: r.value, ms: r.ms });
  }
  if (id === 'can_breaks') {
    game.breakCan();
    await scripted('can_breaks', { title: 'Snap!', body: '<p>The handle of the watering can snaps clean off. You can water by hand (slower), or fix the can at the workshop (30 min).</p>', buttons: [{ label: 'Continue', value: 'ok' }] });
  }
  resume(id);
};

function dayOver() { return new Promise((res) => { game.onDayOver = res; }); }

// ---------------------------------------------------------------------------
async function intro() {
  log.setStage('arrival');
  await screen({
    title: 'Hollowbrook',
    body: `<div class="art-farm" aria-hidden="true"></div><p>You've inherited a small farm on the edge of Hollowbrook village. You'll spend a week here: seven days of about 3 minutes each.</p>
      <p>There's no score, and nothing to win or lose. Do whatever you like with your days.</p>`,
    buttons: [{ label: 'Arrive', value: 'ok', cls: 'primary' }],
  });
  await screen({
    title: 'How it works',
    body: `<ul class="tight"><li><b>Time is your only currency.</b> Each day has 10 hours. The clock runs while you walk, work, read or chat. The day ends when the hours run out (or when you go to bed).</li>
      <li><b>Move</b> by clicking the map, or with the <i>Go to</i> buttons. What you can do in each place appears in the panel.</li>
      <li>Farm, explore the woods, read at the library, cook, decorate, chat in the village, help with requests, or write to players in other towns. Every activity pays about the same.</li>
      <li>Nothing goes wrong if you ignore something. Unwatered crops just grow slower.</li>
      <li>Press <b>Pause</b> (or P) any time.</li></ul>`,
    buttons: [{ label: 'Start day 1', value: 'ok', cls: 'primary' }],
  });
}

async function finale() {
  log.setStage('finale');
  const ev = log.events;
  const n = (t) => ev.filter((e) => e.type === t).length;
  const decorated = game.room.filter(Boolean).length;
  await screen({
    title: 'Your week in Hollowbrook',
    cls: 'wide',
    body: `<div class="art-farm" aria-hidden="true"></div><ul class="summary">
      <li>🌱 Crops harvested: <b>${n('harvest') * 2}</b></li>
      <li>🧭 Spots found in the woods: <b>${game.glades.filter(Boolean).length} of ${C.GLADES.length}</b>${game.ruinRoom ? `, ruin rooms explored: <b>${game.ruinRoom}</b>` : ''}</li>
      <li>📚 Pages read: <b>${n('book_page') + n('book_open')}</b> · Recipes tried: <b>${game.recipesTried.size}</b></li>
      <li>🛋️ Things placed in your house: <b>${decorated}</b></li>
      <li>💬 Chats in the village: <b>${n('chat')}</b> · Festival events: <b>${game.festivalJoined.size}</b></li>
      <li>🤝 Jobs done for neighbors: <b>${n('request_done')}</b></li>
      <li>✉️ Notes sent to other towns: <b>${n('note_sent')}</b> · Coins gifted: <b>${game.toOthers}</b></li>
      <li>🪙 Coins at the end: <b>${game.coins}</b></li></ul>
      <p class="muted">Every way of spending a week here is a good one.</p>`,
    buttons: [{ label: 'Continue', value: 'ok', cls: 'primary' }],
  });
  const enjoy = await screen({ title: 'One last thing', body: '<p>How much did you enjoy the game?</p>', buttons: [1, 2, 3, 4, 5].map((k) => ({ label: String(k), value: k })).concat([{ label: 'Skip', value: null }]) });
  log.log('enjoyment', { rating: enjoy.value });
  const fatigue = await screen({ title: 'And one more', body: '<p>Did the last days feel long or tiring?</p>', buttons: [{ label: 'Not at all', value: 0 }, { label: 'A bit', value: 1 }, { label: 'Yes', value: 2 }, { label: 'Skip', value: null }] });
  log.log('fatigue', { rating: fatigue.value });
  await screen({
    title: 'About the game',
    body: `<p>Thanks for playing! Some things were planned in advance and happened the same way for every player: the storm, the crows, Bram's remarks, Clover and the garden, the frost warning (there was never going to be frost), and the broken watering can. None of it was your fault, and Bram doesn't mean it.</p>
      <p>Gift coins you sent are paid to another real participant in this study. Notes you sent will be shown to later players.</p>`,
    buttons: [{ label: 'Finish', value: 'ok', cls: 'primary' }],
  });
}

async function loadMail() {
  try {
    const res = await fetch(CONFIG.mailUrl, { cache: 'no-store' });
    const d = await res.json();
    const okNote = (t) => typeof t === 'string' && C.NOTE_PRESETS.includes(t);
    mail.gifts = (Array.isArray(d.gifts) ? d.gifts : []).filter((g) => g && Number.isFinite(g.coins) && g.coins >= 0 && g.coins <= CONFIG.giftPurse && (g.note == null || okNote(g.note)));
    mail.notes = (Array.isArray(d.notes) ? d.notes : []).filter((n) => n && okNote(n.text));
  } catch { mail = { gifts: [], notes: [] }; }
  game.ev('mail_loaded', { gifts: mail.gifts.length, notes: mail.notes.length });
}

async function submit() {
  game.paused = true;
  const data = log.export({ final: { coins: game.coins, toOthers: game.toOthers, room: game.room }, mailSent: game.mailSent, indicators: computeIndicators(log.events) });
  window.__sessionData = data;
  try { localStorage.setItem('hollowbrook:' + data.sessionId, JSON.stringify(data)); } catch { /* ignore */ }
  let sent = false;
  if (CONFIG.dataEndpoint) {
    try { sent = (await fetch(CONFIG.dataEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })).ok; } catch { sent = false; }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const next = CONFIG.completionUrl ? CONFIG.completionUrl.replace('{pid}', encodeURIComponent(data.participant.pid)).replace('{session}', data.sessionId) : '';
  const scr = document.querySelector('#screen');
  scr.hidden = false; scr.innerHTML = '';
  scr.append(el('div', { class: 'screen-box end' },
    el('h2', {}, 'Thanks for playing'),
    el('p', {}, sent ? 'Your data has been saved.' : CONFIG.dataEndpoint ? 'We couldn\'t reach the server. Please download the data file and send it to the researcher.' : 'Session finished.'),
    el('div', { class: 'btn-row' },
      el('a', { class: 'btn', href: URL.createObjectURL(blob), download: `hollowbrook-${data.sessionId}.json` }, 'Download data file'),
      next ? el('a', { class: 'btn primary', href: next }, 'Continue') : null)));
}

async function main() {
  if (CONFIG.testMode) window.__hb = { game, log, bot };
  log.log('start', { config: { version: CONFIG.version, scale: CONFIG.scale } });
  requestAnimationFrame(frame);
  await loadMail();
  game.notesReceived = mail.notes.map((n) => ({ text: n.text, day: 0 }));
  await intro();
  let overnightNote = '';
  for (let day = 1; day <= CONFIG.days; day++) {
    log.setStage('day' + day);
    game.beginDay(day);
    game.paused = true;
    const lastId = await morning(day, overnightNote);
    const over = dayOver();
    resume(lastId);
    const reason = await over;
    game.paused = true;
    // timed events the player slept through still happen, the same for everyone
    for (const t of CONFIG.timed) if (t.day === day && !t.fired) { t.fired = true; await game.onTimed(t.id); game.paused = true; game.awaitFirst = null; }
    await scripted(`night_${day}`, { title: reason === 'slept' ? 'Goodnight' : 'You\'re tired', body: `<p>${reason === 'slept' ? 'You turn in early.' : 'The sun sets over Hollowbrook. Time for bed.'}</p>`, buttons: [{ label: day < CONFIG.days ? 'Sleep' : 'Continue', value: 'ok', cls: 'primary' }] });
    if (day === CONFIG.days) break;
    const storm = game.overnight();
    overnightNote = '';
    if (storm) overnightNote = `<p class="alert">A storm blew through overnight and flattened your crops in plot${storm.plots.length > 1 ? 's' : ''} ${storm.plots.join(' and ')}. The field is full of debris.</p>`;
    if (day === CONFIG.frostWarningDay) { overnightNote = '<p>The night was cold, but <b>the frost never came</b>. Your crops are fine.</p>'; game.ev('no_frost', {}); }
    if (day + 1 === 2) overnightNote = '<p>Something is different at the edge of the woods today.</p>';
  }
  log.setStage('goodbye');
  await giftScreen(7, 'goodbye');
  await finale();
  await submit();
}

main().catch((err) => {
  console.error(err);
  log.log('error', { message: String(err?.message || err), stack: String(err?.stack || '') });
  log.backup();
});
