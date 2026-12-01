// Courier of the Fog Valley: stage flow and all scored elements.
// Element IDs (O1, C2, ...) refer to docs/design.md.

import { CONFIG, scaled } from './config.js';
import { Logger } from './logger.js';
import { ValleyMap, HOUSES } from './map.js';
import { modal, busy, toast, panel, hud, RunClock } from './ui.js';
import { rng, sleep, el } from './util.js';
import { MYSTERY, CAMPFIRE, TRAVELERS, POSTERS, PIP, THANK_YOU, pipLootLine, drawing } from './content.js';
import { computeIndicators } from './indicators.js';

const log = new Logger();
const map = new ValleyMap(document.querySelector('#map'));
const clock = new RunClock();
const rand = rng(CONFIG.seed);

const S = {
  points: 0,
  toOthers: 0,          // points paid to another participant (Pip, travelers, team-ups)
  deliveries: 0,
  lost: 0,
  wrong: 0,
  sketchbook: [],       // found facts, pictures and sights
  lootShare: null,
  chatted: new Set(),
  helped: {},           // run -> amount
  sealed: [],           // N2: relay crates whose result is told at the end of the run
  mysteryIdx: 0,
  enjoyment: null,
};

const addPoints = (n) => { S.points += n; hud({ points: S.points }); };

// Same crate sequence for everyone: shuffled cycles over all houses, no repeats back to back.
const crateSeq = (() => {
  const seq = [];
  let last = null;
  while (seq.length < 400) {
    const bag = HOUSES.map((h) => h.id);
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag[0] === last) bag.push(bag.shift());
    seq.push(...bag); last = bag[bag.length - 1];
  }
  let i = 0;
  return () => { const id = seq[i++]; return HOUSES.find((h) => h.id === id); };
})();

let current = null; // the delivery being chosen (exposed in test mode)

// ---------------------------------------------------------------------------
// Sketchbook (story only: no counters, no completion reward)
document.querySelector('#hud-sketch').addEventListener('click', async () => {
  log.log('sketchbook_open', { items: S.sketchbook.length });
  const body = el('div', { class: 'sketchbook' },
    S.sketchbook.length
      ? S.sketchbook.map((s) => el('div', { class: 'sketch' }, el('div', { html: drawing(s.icon) }), el('strong', {}, s.title), el('p', {}, s.text)))
      : el('p', { class: 'muted' }, 'Empty pages, for now.'));
  await modal({ title: 'Sketchbook', body, buttons: [{ label: 'Close', value: 'close' }], wide: true });
  log.log('sketchbook_close', {});
});

// ---------------------------------------------------------------------------
// O1 Mystery box (also reused, with different contents, for N2 outcome peeks)
async function mysteryBox(run, idx, context) {
  const item = MYSTERY[S.mysteryIdx % MYSTERY.length];
  S.mysteryIdx++;
  const choice = await clock.paused(() => modal({
    title: 'A box by the road',
    body: `<div class="box-art">?</div><p>A small wooden box with a question mark painted on it. Opening it takes <b>3 seconds</b>. Whatever is inside won't change your pay.</p>`,
    buttons: [{ label: 'Open it (3 s)', value: 'open' }, { label: 'Keep going', value: 'pass' }],
  }));
  const rec = { run, idx, context, contentId: item.id, opened: choice.value === 'open', decisionMs: choice.ms };
  if (rec.opened) {
    await busy('Opening the box…', scaled(CONFIG.boxOpenMs));
    const art = item.svg ? drawing(item.svg) : '';
    const read = await modal({
      title: item.title,
      body: `${art}<p class="fact">${item.text}</p>`,
      buttons: [{ label: 'Back on the road', value: 'done' }],
    });
    rec.readMs = read.ms;
    S.sketchbook.push({ title: item.title, text: item.text, icon: item.svg || 'spiral' });
  }
  log.log('box', rec);
}

// O2 sight card after scouting
async function sightCard(sight) {
  const r = await modal({
    title: sight.name,
    body: `${drawing(sight.icon)}<p>${sight.text}</p>`,
    buttons: [{ label: 'Back to work', value: 'done' }],
  });
  S.sketchbook.push({ title: sight.name, text: sight.text, icon: sight.icon });
  return r.ms;
}

// A2 traveler in trouble
async function traveler(run, context) {
  const t = TRAVELERS[run];
  const opts = CONFIG.travelerHelpOptions;
  const choice = await clock.paused(() => modal({
    title: `${t.name}, a traveler`,
    body: `<p>"${t.text}"</p><p class="muted">Anything you give is paid as a real bonus to another participant in this study. Helping also takes about 4 seconds.</p>`,
    buttons: opts.map((n) => ({ label: n === 0 ? 'Sorry, I can\'t help' : `Give ${n} points`, value: n })),
  }));
  const amount = choice.value;
  log.log('traveler', { run, context, amount, helped: amount > 0, decisionMs: choice.ms, pointsBefore: S.points });
  S.helped[run] = amount;
  if (amount > 0) {
    addPoints(-amount); S.toOthers += amount;
    await busy(`Helping ${t.name}…`, scaled(CONFIG.helpMs));
  }
}

// N1 scripted storm
async function storm(run, idx) {
  log.log('storm', { run, idx });
  map.stormLevel = 1;
  map.say(PIP.storm, 4000);
  await clock.paused(async () => {
    await sleep(scaled(1200));
    await modal({ title: 'Storm!', body: '<p>A storm sweeps over the road. The crate is torn off the cart and lost.</p>', buttons: [{ label: 'Continue', value: 'ok' }] });
  });
  map.stormLevel = 0;
}

// A3 team-up offer
async function teamUpOffer(run, idx, context) {
  const opts = CONFIG.teamUpShareOptions;
  const first = await clock.paused(() => modal({
    title: 'Pip',
    body: `<p>${PIP.teamUp}</p><p class="muted">Pip's share is paid as a real bonus to another participant.</p>`,
    buttons: [{ label: 'Team up', value: 'yes' }, { label: 'No, I\'ll go alone', value: 'no' }],
  }));
  let share = 0, shareMs = null;
  if (first.value === 'yes') {
    const r = await clock.paused(() => modal({
      title: 'Split this delivery\'s pay',
      body: `<p>If this crate arrives it pays ${CONFIG.deliveryPay} points. How many go to Pip?</p>`,
      buttons: opts.map((n) => ({ label: `${n} to Pip`, value: n })),
    }));
    share = r.value; shareMs = r.ms;
  }
  const rec = { run, idx, context, accepted: first.value === 'yes', share, decisionMs: first.ms, shareMs };
  log.log('teamup', rec);
  map.pip.visible = true;
  return rec;
}

// ---------------------------------------------------------------------------
// One delivery. Returns false if the run clock ran out while choosing.
async function delivery(run, idx, ev) {
  const target = crateSeq();
  const timed = run !== 'practice';
  let teamUp = null;
  if (ev.teamUp) teamUp = await teamUpOffer(run, idx, ev.overtime ? 'overtime' : 'run');

  const rec = { run, idx, target: target.id, overtime: !!ev.overtime, checked: false, checkBeforeSelect: null, selectChanges: 0, selections: [], scouts: 0, excludedMs: 0 };
  const t0 = performance.now();
  let excluded = 0;
  let busyNow = false;
  let firstSelectAt = null;

  const result = await new Promise((resolve) => {
    let done = false;
    const finish = (v) => { if (done) return; done = true; clearInterval(poll); map.interactive = false; map.clickHandler = null; resolve(v); };
    const poll = setInterval(() => { if (timed && clock.expired && !busyNow && !ev.overtime) finish(null); }, 100);

    const stampBtn = el('button', { class: 'btn small', id: 'stamp-btn' }, 'Check stamp (1 s)');
    const stampStatus = el('span', { class: 'stamp-status' });
    const sendRidge = el('button', { class: 'btn', id: 'send-ridge', disabled: true }, 'Send by ridge path');
    const sendShelter = el('button', { class: 'btn', id: 'send-shelter', disabled: true }, 'Send by sheltered road');
    const sel = el('div', { class: 'sel' }, 'No house selected');

    stampBtn.addEventListener('click', async () => {
      if (busyNow || rec.checked) return;
      busyNow = true;
      const s = performance.now();
      await busy('Checking the stamp…', scaled(CONFIG.stampCheckMs));
      excluded += performance.now() - s;
      rec.checked = true;
      rec.checkBeforeSelect = firstSelectAt == null;
      rec.checkAtMs = Math.round(s - t0);
      stampStatus.textContent = 'Stamp present ✓';
      stampBtn.disabled = true;
      busyNow = false;
    });

    const send = (route) => {
      if (busyNow || !map.selected) return;
      finish({ house: HOUSES.find((h) => h.id === map.selected), route });
    };
    sendRidge.addEventListener('click', () => send('ridge'));
    sendShelter.addEventListener('click', () => send('sheltered'));

    map.selected = null;
    map.interactive = true;
    map.clickHandler = async (hit) => {
      if (busyNow) return;
      if (hit.kind === 'house') {
        if (map.selected && map.selected !== hit.house.id) rec.selectChanges++;
        if (firstSelectAt == null) firstSelectAt = performance.now();
        map.selected = hit.house.id;
        rec.selections.push({ house: hit.house.id, ms: Math.round(performance.now() - t0) });
        sel.textContent = `Selected: ${hit.house.id}`;
        sendRidge.disabled = sendShelter.disabled = false;
      } else if (hit.kind === 'fog' && run !== 'practice') {
        busyNow = true;
        const s = performance.now();
        const fogBefore = map.countFog();
        const res = await map.scout(hit.tx, hit.ty, scaled(CONFIG.scoutMs));
        let viewMs = null;
        if (res.sight) viewMs = await sightCard(res.sight);
        excluded += performance.now() - s;
        rec.scouts++;
        log.log('scout', { run, idx, tx: hit.tx, ty: hit.ty, newTiles: res.newTiles, fogBefore, sight: res.sight?.id || null, viewMs });
        busyNow = false;
      }
    };

    panel(
      el('div', { class: 'crate' },
        el('div', { class: 'crate-label' }, el('span', { class: 'muted' }, 'Deliver to'), el('strong', { id: 'crate-code' }, target.id)),
        el('div', { class: 'stamp-row' }, stampBtn, stampStatus)),
      sel,
      el('div', { class: 'btn-col' }, sendRidge, sendShelter),
      el('p', { class: 'muted hint' }, run === 'practice'
        ? 'Click the house with the matching code on the map, then send.'
        : 'Click the matching house, then send. Click the fog to scout it (2 s).'),
    );
    current = { target: target.id, rec };
  });
  current = null;

  if (!result) { log.log('delivery_unfinished', { run, idx, target: target.id, ms: Math.round(performance.now() - t0) }); panel(); return false; }

  rec.chosen = result.house.id;
  rec.route = result.route;
  rec.correct = result.house.id === target.id;
  rec.decisionMs = Math.round(performance.now() - t0 - excluded);
  rec.excludedMs = Math.round(excluded);
  rec.storm = !!ev.storm;
  rec.sealed = !!ev.peek;
  rec.teamUp = teamUp ? { accepted: teamUp.accepted, share: teamUp.share } : null;
  panel(el('p', { class: 'muted' }, 'On the road…'));

  await map.travel(result.house, result.route, scaled(CONFIG.travelMs), async () => {
    if (ev.box) await mysteryBox(run, idx, ev.overtime ? 'overtime' : 'run');
    if (ev.traveler) await traveler(run, ev.overtime ? 'overtime' : 'run');
  });

  let pay = 0;
  if (ev.storm) {
    await storm(run, idx);
    S.lost++;
  } else if (ev.peek) {
    // N2: the crate goes on with a relay rider; knowing early changes nothing.
    const c = await clock.paused(() => modal({
      title: 'Relay crate',
      body: `<div class="box-art sealed">?</div><p>This crate goes on with a relay rider. You'll find out whether it arrived at the end of the run, for free.</p><p>Or pay <b>${CONFIG.peekCost} points</b> to find out now. Either way, the result is the same.</p>`,
      buttons: [{ label: `Find out now (−${CONFIG.peekCost})`, value: 'peek' }, { label: 'Find out at the end', value: 'wait' }],
    }));
    const bought = c.value === 'peek';
    log.log('peek', { run, idx, bought, decisionMs: c.ms, context: ev.overtime ? 'overtime' : 'run' });
    if (bought) {
      addPoints(-CONFIG.peekCost);
      await clock.paused(() => modal({ title: 'Relay crate', body: `<p>${rec.correct ? 'It arrived. ' + THANK_YOU : 'It went to the wrong house and came back.'}</p>`, buttons: [{ label: 'OK', value: 'ok' }] }));
    }
    S.sealed.push({ target: target.id, correct: rec.correct, peeked: bought });
    pay = rec.correct ? CONFIG.deliveryPay : 0;
  } else {
    pay = rec.correct ? CONFIG.deliveryPay : 0;
    if (rec.correct) toast(`${THANK_YOU} +${pay}`);
    else toast('Wrong house. The crate came back. No pay.');
  }

  if (teamUp && teamUp.accepted && pay > 0) {
    const toPip = Math.min(teamUp.share, pay);
    pay -= toPip; S.toOthers += toPip;
    map.say(PIP.teamUpRide);
  }
  if (rec.correct && !ev.storm) S.deliveries++;
  else if (!ev.storm) S.wrong++;
  rec.pay = pay;
  if (run !== 'practice') addPoints(pay);
  log.log('delivery', rec);
  log.backup();
  await map.returnHome(scaled(CONFIG.travelMs * 0.4));
  return true;
}

// ---------------------------------------------------------------------------
// A timed run with scripted events. Events not reached in time are played in
// short overtime deliveries so every player gets the same number of trials.
async function playRun(run, title) {
  const plan = CONFIG.events[run];
  const pending = {
    box: [...(plan.box || [])], traveler: [...(plan.traveler || [])], peek: [...(plan.peek || [])],
    storm: [...(plan.storm || [])], teamUp: [...(plan.teamUp || [])],
  };
  let theftDone = plan.theftAfter == null;
  log.setStage(`run${run}`);
  hud({ title });
  clock.start(scaled(CONFIG.runDurations[run]));
  let idx = 0;

  const take = (type, overtime) => {
    const list = pending[type];
    if (!list.length) return false;
    if (overtime || list[0] === idx) { list.shift(); return true; }
    return false;
  };

  const idleLines = [...PIP.idle];
  for (;;) {
    const overtime = clock.expired;
    const anyPending = Object.values(pending).some((l) => l.length) || !theftDone;
    if (overtime && !anyPending) break;
    if (overtime && !Object.values(pending).some((l) => l.length)) {
      // Only the theft is left: it happens on the way back to the depot.
      theftDone = true;
      await theft(run, idx);
      break;
    }
    const ev = { overtime };
    ev.box = take('box', overtime);
    ev.traveler = take('traveler', overtime);
    ev.teamUp = take('teamUp', overtime);
    ev.storm = take('storm', overtime);
    ev.peek = !ev.storm && take('peek', overtime);
    if (overtime && S._overtimeRun !== run) {
      S._overtimeRun = run;
      log.log('overtime_start', { run, idx, pending: JSON.parse(JSON.stringify(pending)) });
      await clock.paused(() => modal({ title: 'Time\'s nearly up', body: '<p>A few last crates before the run ends.</p>', buttons: [{ label: 'Continue', value: 'ok' }] }));
    }
    if (idx % 4 === 2 && !ev.storm) map.say(idleLines[(idx / 4 | 0) % idleLines.length]);
    const finished = await delivery(run, idx, ev);
    if (!finished) {
      // Clock ran out mid-choice: put the events back and continue in overtime.
      for (const k of ['box', 'traveler', 'teamUp', 'storm', 'peek']) if (ev[k]) pending[k].unshift(idx);
      continue;
    }
    if (!theftDone && (idx >= plan.theftAfter || (clock.expired && !pending.storm.length))) {
      theftDone = true;
      await theft(run, idx);
    }
    idx++;
  }
  clock.stop();
  panel();
  log.log('run_end', { run, deliveriesAttempted: idx });
}

// A3: Pip's betrayal (same for everyone, whatever they shared)
async function theft(run, idx) {
  log.log('theft', { run, idx, loss: CONFIG.theftLoss });
  addPoints(-CONFIG.theftLoss);
  map.pip.visible = false;
  await clock.paused(() => modal({ title: 'Hey!', body: `<p>${PIP.theft}</p><p>You lose ${CONFIG.theftLoss} points.</p>`, buttons: [{ label: 'Continue', value: 'ok' }] }));
}

// ---------------------------------------------------------------------------
// Stages

async function stage0() {
  log.setStage('briefing');
  hud({ title: 'Courier of the Fog Valley', points: 0 });
  const rate = (CONFIG.pointsPerCurrencyUnit / 100);
  await modal({
    title: 'Courier of the Fog Valley',
    body: `<p>You're the new courier in a foggy valley. Take crates from the depot to the right houses.</p>
      <p>Points you earn become a real bonus: <b>${rate.toFixed(0)} points = ${CONFIG.currency}0.01</b> (${CONFIG.maxBonusText}).</p>
      <p>During the game you can sometimes give points to others. Anything you give is <b>paid for real</b> to another, randomly chosen participant in this study.</p>
      <p class="muted">The game takes about 14 minutes. Please play it in one go, in this tab.</p>`,
    buttons: [{ label: 'Start', value: 'ok', cls: 'primary' }],
  });
  map.say(PIP.intro, 5000);
  await modal({ title: 'Meet Pip', body: `<p>${PIP.intro}</p><p class="muted">Pip is a game character who comes along on your deliveries.</p>`, buttons: [{ label: 'Hi, Pip', value: 'ok' }] });
  // C2 rule set
  await modal({
    title: 'The depot boss',
    body: '<p>"Rule of the house: <b>check every crate for a stamp</b> before you send it. Use the <i>Check stamp</i> button. It takes a second."</p>',
    buttons: [{ label: 'Got it', value: 'ok' }],
  });
  await modal({
    title: 'How deliveries work',
    body: `<ol><li>Read the code on the crate.</li><li>Click the house with that code on the map.</li><li>Send it by either road. Both take the same time and pay the same.</li></ol>
      <p>Each crate that reaches the right house pays <b>${CONFIG.deliveryPay} points</b>. A wrong house pays nothing. Let's practice three crates.</p>`,
    buttons: [{ label: 'Practice', value: 'ok', cls: 'primary' }],
  });
  log.setStage('practice');
  hud({ title: 'Practice' });
  for (let i = 0; i < 3; i++) await delivery('practice', i, {});
}

async function stage1() {
  await modal({
    title: 'Run 1: The Fog',
    body: `<p>You have about 3 minutes. Deliver as many crates as you like.</p>
      <p>You may pass mystery boxes on the road. Opening one takes 3 seconds and won't change your pay.</p>
      <p>You can also click the fog to scout it. Each scout takes 2 seconds. Every delivery pays the same, whatever you do.</p>`,
    buttons: [{ label: 'Go', value: 'ok', cls: 'primary' }],
  });
  await playRun(1, 'Run 1: The Fog');
}

async function stage2() {
  log.setStage('campfire');
  hud({ title: 'Campfire' });
  panel(el('p', { class: 'muted' }, 'Evening at the campfire.'));
  // A1 loot split (dictator game), three piles
  await modal({ title: 'Campfire', body: '<p>You and Pip found some loot on the road today: three piles. You decide, one pile at a time, how much Pip gets. Pip will take whatever you decide.</p><p class="muted">Pip\'s share is paid as a real bonus to another participant.</p>', buttons: [{ label: 'OK', value: 'ok' }] });
  const shares = [];
  for (let i = 0; i < CONFIG.lootPiles.length; i++) {
    const total = CONFIG.lootPiles[i];
    let moved = false, firstMoveMs = null;
    const shown = performance.now();
    const r = await modal({
      title: `Pile ${i + 1}: ${total} points of loot`,
      onMount: (box, _btns, resolveWith) => {
        const out = el('p', { class: 'split-out' }, 'Move the slider to choose.');
        const range = el('input', { type: 'range', min: 0, max: total, step: 1, value: Math.round(total / 2), class: 'slider', id: 'loot-range', 'aria-label': 'Points to Pip' });
        const confirm = el('button', { class: 'btn primary', id: 'loot-confirm', disabled: true }, 'Confirm');
        range.addEventListener('input', () => {
          if (!moved) { moved = true; firstMoveMs = Math.round(performance.now() - shown); }
          const pip = +range.value;
          out.textContent = `You keep ${total - pip}, Pip gets ${pip}`;
          confirm.disabled = false;
        });
        confirm.addEventListener('click', () => resolveWith(+range.value));
        box.append(el('div', { class: 'split' }, el('span', {}, 'You'), range, el('span', {}, 'Pip')), out, el('div', { class: 'btn-row' }, confirm));
      },
    });
    const toPip = r.value;
    shares.push(toPip / total);
    log.log('loot', { pile: i, total, toPip, share: toPip / total, decisionMs: r.ms, firstMoveMs });
    addPoints(total - toPip); S.toOthers += toPip;
    map.say('Ooh, loot.');
  }
  S.lootShare = shares.reduce((a, b) => a + b, 0) / shares.length;

  // E1 campfire chat: no reward, leave whenever
  await campfire();
}

async function campfire() {
  const start = performance.now();
  const per = Object.fromEntries(CAMPFIRE.map((c) => [c.id, { lines: 0, firstAtMs: null }]));
  log.log('campfire_start', {});
  const result = await new Promise((resolve) => {
    const cards = CAMPFIRE.map((c) => {
      const said = el('p', { class: 'said' }, `${c.name}, ${c.role}, sits by the fire.`);
      const btn = el('button', { class: 'btn small' }, 'Chat');
      btn.addEventListener('click', () => {
        const p = per[c.id];
        if (p.firstAtMs == null) p.firstAtMs = Math.round(performance.now() - start);
        if (p.lines < c.lines.length) { said.textContent = `"${c.lines[p.lines]}"`; p.lines++; S.chatted.add(c.id); log.log('chat_line', { who: c.id, line: p.lines }); }
        if (p.lines >= c.lines.length) { btn.disabled = true; btn.textContent = 'Chatted'; }
      });
      return el('div', { class: 'traveler-card', style: `border-color:${c.color}` }, el('strong', {}, c.name), said, btn);
    });
    const leave = el('button', { class: 'btn primary' }, 'Leave the fire and sleep');
    const timer = setTimeout(() => done('timeout'), scaled(CONFIG.campfireMaxMs));
    const done = (how) => { clearTimeout(timer); resolve(how); };
    leave.addEventListener('click', () => done('left'));
    panel(el('div', { class: 'campfire' }, el('p', { class: 'muted' }, 'Four travelers share the fire tonight. There\'s nothing to earn here. Stay as long as you like.'), ...cards, leave));
  });
  const rec = { endedBy: result, timeMs: Math.round(performance.now() - start), chatsStarted: Object.values(per).filter((p) => p.lines > 0).length, linesRead: Object.values(per).reduce((s, p) => s + p.lines, 0), per };
  log.log('campfire', rec);
  panel();
}

async function stage3() {
  log.setStage('bonus_board');
  hud({ title: 'Bonus Board' });
  await modal({ title: 'The Bonus Board', body: `<p>Six villagers have posted side jobs. For each, pick the easy version or the hard version.</p><p>Easy: tap ${CONFIG.easyTaps} times for ${CONFIG.easyPay} points. Hard: tap ${CONFIG.hardTaps} times for more points. Tap the big button or press the space bar.</p>`, buttons: [{ label: 'Show the board', value: 'ok' }] });
  for (let i = 0; i < CONFIG.hardPays.length; i++) {
    const poster = POSTERS[i];
    const hardPay = CONFIG.hardPays[i];
    const c = await modal({
      title: `Poster from ${poster.from}`,
      body: `<p class="poster">"${poster.story}"</p>`,
      buttons: [
        { label: `Easy: ${CONFIG.easyTaps} taps, ${CONFIG.easyPay} pts`, value: 'easy' },
        { label: `Hard: ${CONFIG.hardTaps} taps, ${hardPay} pts`, value: 'hard' },
      ],
    });
    const taps = c.value === 'hard' ? CONFIG.hardTaps : CONFIG.easyTaps;
    const tapMs = await tapTask(taps);
    const pay = c.value === 'hard' ? hardPay : CONFIG.easyPay;
    addPoints(pay);
    log.log('bonus_job', { round: i, hardPay, easyPay: CONFIG.easyPay, choice: c.value, decisionMs: c.ms, taps, tapMs });
  }
}

function tapTask(n) {
  return new Promise((resolve) => {
    let count = 0; let start = null;
    const label = el('div', { class: 'tap-count' }, `${n} to go`);
    const btn = el('button', { class: 'btn tap', id: 'tap-btn' }, 'Carry!');
    const hit = () => {
      if (start == null) start = performance.now();
      count++;
      label.textContent = count >= n ? 'Done!' : `${n - count} to go`;
      if (count >= n) { removeEventListener('keydown', key); setTimeout(() => resolve(Math.round(performance.now() - start)), 250); }
    };
    const key = (e) => { if (e.code === 'Space') { e.preventDefault(); hit(); } };
    btn.addEventListener('click', hit);
    addEventListener('keydown', key);
    panel(el('div', { class: 'tap-wrap' }, label, btn));
    btn.focus();
  });
}

async function stage4() {
  // A1 story consequence: wording only.
  await modal({
    title: 'Run 2: The Storm',
    body: `<p>Pip: "${pipLootLine(S.lootShare ?? 0)}"</p>
      <p>About 3½ minutes this time. Some crates go on with a relay rider: you'll learn at the end of the run whether they arrived, or you can pay to find out right away.</p>`,
    buttons: [{ label: 'Go', value: 'ok', cls: 'primary' }],
  });
  S.sealed = [];
  await playRun(2, 'Run 2: The Storm');
  // N2 free reveal at the end of the run
  if (S.sealed.length) {
    const items = S.sealed.map((s) => `<li>${s.target}: ${s.correct ? 'arrived' : 'wrong house'}</li>`).join('');
    await modal({ title: 'Relay report', body: `<p>The relay rider is back:</p><ul>${items}</ul>`, buttons: [{ label: 'OK', value: 'ok' }] });
  }
}

async function stage5() {
  map.pip.visible = true;
  await modal({ title: 'Run 3: Home stretch', body: `<p>${PIP.apology}</p><p>About 2½ minutes left in the season.</p>`, buttons: [{ label: 'Go', value: 'ok', cls: 'primary' }] });
  // E1 story consequence: greetings only.
  const greet = CAMPFIRE.filter((c) => S.chatted.has(c.id));
  greet.forEach((c, i) => setTimeout(() => toast(`${c.name} waves from the road: "Safe travels, courier!"`), 1500 + i * 2800));
  await playRun(3, 'Run 3: Home stretch');
}

async function stage6() {
  log.setStage('debrief');
  hud({ title: 'Debrief' });
  // C2 consequence: same neutral line for everyone, after all scored trials.
  // A2 consequence: travelers thank you, or don't.
  const thanks = [1, 2, 3].map((r) => S.helped[r] > 0 ? `<li>${TRAVELERS[r].name} came by the depot to thank you.</li>` : `<li>${TRAVELERS[r].name} walked past the depot.</li>`).join('');
  const money = (pts) => `${CONFIG.currency}${(Math.max(0, pts) / CONFIG.pointsPerCurrencyUnit).toFixed(2)}`;
  const indicators = computeIndicators(log.events);
  log.log('indicators', { indicators });
  await modal({
    title: 'End of the season',
    wide: true,
    body: `<h3>Your season</h3>
      <ul class="stats"><li>Crates delivered: <b>${S.deliveries}</b></li><li>Points: <b>${S.points}</b> (bonus ${money(S.points)})</li><li>Points that go to other participants: <b>${S.toOthers}</b> (${money(S.toOthers)})</li></ul>
      <ul>${thanks}</ul>
      <p>The depot boss: "Oh, and the stamps. Thanks for the deliveries."</p>
      <h3>About the game</h3>
      <p>The storms were scripted: the same three crates were lost for every player, whatever they did. They weren't your fault.</p>
      <p>Points you gave to Pip, to travelers and on team-ups are paid as a real bonus to another, randomly chosen participant in this study.</p>`,
    buttons: [{ label: 'Finish', value: 'ok', cls: 'primary' }],
  });
  await submit();
}

async function submit() {
  const data = log.export({ final: { points: S.points, toOthers: S.toOthers, deliveries: S.deliveries, lost: S.lost, wrong: S.wrong }, indicators: computeIndicators(log.events) });
  window.__sessionData = data;
  try { localStorage.setItem('fogvalley:' + data.sessionId, JSON.stringify(data)); } catch { /* ignore */ }
  let sent = false;
  if (CONFIG.dataEndpoint) {
    try {
      const res = await fetch(CONFIG.dataEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      sent = res.ok;
    } catch { sent = false; }
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = el('a', { class: 'btn', href: URL.createObjectURL(blob), download: `fogvalley-${data.sessionId}.json` }, 'Download data file');
  const next = CONFIG.completionUrl
    ? el('a', { class: 'btn primary', href: CONFIG.completionUrl.replace('{pid}', encodeURIComponent(data.participant.pid)).replace('{session}', data.sessionId) }, 'Continue')
    : null;
  panel(el('div', { class: 'end' },
    el('h2', {}, 'Thanks for playing'),
    el('p', {}, sent ? 'Your data has been saved.' : CONFIG.dataEndpoint ? 'We couldn\'t reach the server. Please download the data file and send it to the researcher.' : 'Session finished.'),
    a, next));
}

async function main() {
  if (CONFIG.testMode) window.__fog = { get current() { return current; }, S, log, map, clock };
  log.log('start', { config: { version: CONFIG.version, seed: CONFIG.seed, scale: CONFIG.scale } });
  log.log('map_init', { fogTiles: map.initialFogCount });
  await stage0();
  await stage1();
  await stage2();
  await stage3();
  await stage4();
  await stage5();
  await stage6();
}

main().catch((err) => {
  console.error(err);
  log.log('error', { message: String(err?.message || err), stack: String(err?.stack || '') });
  log.backup();
});
