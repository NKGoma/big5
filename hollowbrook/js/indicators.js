// Raw per-player indicators for the 16 measures (docs/hollowbrook-design.md).
// Computed from the event log alone, so analysis/profile.mjs can recompute
// them for older files. Players never see these.

const CATS = ['farm', 'explore', 'learn', 'decor', 'village', 'help', 'post', 'travel'];
const sum = (xs) => xs.reduce((s, x) => s + (Number.isFinite(x) ? x : 0), 0);
const mean = (xs) => { const a = xs.filter(Number.isFinite); return a.length ? sum(a) / a.length : null; };
const median = (xs) => { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const ratio = (a, b) => (b > 0 ? a / b : null);
const inDays = (e, lo, hi) => e.day >= lo && e.day <= hi;

// similarity of two task orders: longest common subsequence / longer length
function lcsSim(a, b) {
  if (!a.length || !b.length) return null;
  const d = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
  return d[a.length][b.length] / Math.max(a.length, b.length);
}

export function computeIndicators(events) {
  const of = (t) => events.filter((e) => e.type === t);
  const days = of('day_end');
  const time = Object.fromEntries(CATS.map((c) => [c, sum(days.map((d) => d.timeByCat?.[c] || 0))]));
  const timeDay = (d) => days.find((x) => x.day === d)?.timeByCat || {};
  const dayTotal = (d) => sum(Object.values(timeDay(d)));
  const shareDay = (d, c) => ratio(timeDay(d)[c] || 0, dayTotal(d));
  const shareDays = (lo, hi, c) => ratio(sum(days.filter((x) => inDays(x, lo, hi)).map((x) => x.timeByCat?.[c] || 0)), sum(days.filter((x) => inDays(x, lo, hi)).map((x) => sum(Object.values(x.timeByCat || {})))));
  const total = sum(Object.values(time));
  const trials = {};

  // ---- Openness -------------------------------------------------------------
  const ruinRooms = new Set(of('ruin_room').filter((e) => !e.again).map((e) => e.room)).size;
  const O1 = {
    explore_share: ratio(time.explore, total),
    areas_found: of('discover').length + ruinRooms,
    ruin_visits: of('arrive').filter((e) => e.place === 'ruin').length,
  };
  trials.O1 = days.map((d) => shareDay(d.day, 'explore'));
  const bookCloses = of('view_close').filter((e) => e.kind === 'book');
  const O2 = {
    books_opened: new Set(of('book_open').map((e) => e.book)).size,
    read_min: sum(bookCloses.map((e) => e.minutes)),
    recipes_tried: new Set(of('recipe').map((e) => e.recipe)).size,
  };
  trials.O2 = [1, 2, 3, 4, 5, 6, 7].map((d) => sum(bookCloses.filter((e) => e.day === d).map((e) => e.minutes)) + of('recipe').filter((e) => e.day === d).length * 30);
  const placed = of('decor_place');
  const O3 = {
    decor_min: time.decor,
    decor_items: new Set(placed.map((e) => e.item)).size,
    decor_colors: new Set(placed.map((e) => e.color)).size,
  };
  trials.O3 = days.map((d) => d.timeByCat?.decor || 0);

  // ---- Conscientiousness ------------------------------------------------------
  const seqs = [1, 2, 3, 4, 5, 6, 7].map((d) => {
    const s = []; for (const e of of('action').filter((x) => x.day === d)) if (s[s.length - 1] !== e.cat) s.push(e.cat);
    return s;
  });
  const sims = []; for (let d = 1; d < 7; d++) sims.push(lcsSim(seqs[d - 1], seqs[d]));
  const C1 = {
    water_rate: ratio(sum(days.map((d) => d.plotsWatered)), sum(days.map((d) => d.plotsGrowing))),
    routine_sim: mean(sims),
    shed_tidy_days: days.filter((d) => d.shedTidy).length,
  };
  trials.C1 = days.map((d) => ratio(d.plotsWatered, d.plotsGrowing));
  const used = days.filter((d) => d.toolsUsedToday);
  const retRate = (lo, hi) => ratio(used.filter((d) => inDays(d, lo, hi) && d.toolsReturned).length, used.filter((d) => inDays(d, lo, hi)).length);
  const early = retRate(1, 3), late = retRate(5, 7);
  const C2 = {
    tool_return_rate: ratio(used.filter((d) => d.toolsReturned).length, used.length),
    tool_dropoff: early != null && late != null ? early - late : null,
    tool_days_used: used.length,
  };
  trials.C2 = used.map((d) => (d.toolsReturned ? 1 : 0));
  const accepted = of('request_accept'), done = of('request_done');
  const orgAcc = of('organize_offer').filter((e) => e.accepted).length, orgDone = of('organize_done').length;
  const harvested = of('harvest').length, rotted = of('rot').length;
  const C3 = {
    finish_share: ratio(done.length + orgDone, accepted.length + orgAcc),
    rot_share: ratio(rotted, harvested + rotted),
  };
  trials.C3 = [...accepted.map((a) => (done.some((d) => d.id === a.id) ? 1 : 0))];

  // ---- Extraversion -----------------------------------------------------------
  const chats = of('chat');
  const E1 = {
    village_share: shareDays(1, 6, 'village'),  // day 7 is the festival (E2)
    chats: chats.filter((e) => e.day < 7).length,
  };
  trials.E1 = days.filter((d) => d.day < 7).map((d) => shareDay(d.day, 'village'));
  const fest = days.find((d) => d.day === 7);
  const E2 = {
    festival_min: fest ? fest.timeByCat?.village || 0 : null,
    festival_events: of('festival_event').length,
  };
  const offers = of('organize_offer');
  const E3 = { invites_accepted: offers.filter((e) => e.accepted).length, invites: offers.length };
  trials.E3 = offers.map((e) => (e.accepted ? 1 : 0));
  const E4 = {
    notes_sent: of('note_sent').length,
    note_read_min: sum(of('view_close').filter((e) => e.kind === 'notes').map((e) => e.minutes)),
  };
  trials.E4 = [1, 2, 3, 4, 5, 6, 7].map((d) => of('note_sent').filter((e) => e.day === d).length);

  // ---- Agreeableness ----------------------------------------------------------
  const posted = of('request_posted').filter((e) => !e.otto);
  const acc = accepted.filter((e) => !e.otto);
  const A1 = {
    accept_share: ratio(acc.length, posted.length),
    hours_given: sum(done.map((e) => e.minutes)) / 60,
    crops_given: sum(done.map((e) => e.crops)),
  };
  trials.A1 = [1, 2, 3, 4, 5, 6, 7].map((d) => ratio(acc.filter((e) => posted.find((p) => p.id === e.id)?.day === d).length, posted.filter((p) => p.day === d).length));
  const goat = of('goat_response')[0];
  const ottoAcc = accepted.filter((e) => e.otto).length;
  const A2 = {
    confronted: goat ? { confront: 1, silent: 0.5, forgive: 0 }[goat.choice] : null,
    otto_accepted: of('otto_favor').length ? ottoAcc : null,
    otto_done: done.filter((e) => e.otto).length,
  };
  trials.A2 = [goat ? (goat.choice === 'forgive' ? 1 : goat.choice === 'silent' ? 0.5 : 0) : null, ...of('otto_favor').map((e) => (e.accepted ? 1 : 0))].filter((x) => x != null);
  const gifts = of('gift_sent');
  const A3 = { gift_share_mean: mean(gifts.map((e) => e.share)), gifts: gifts.length };
  trials.A3 = gifts.map((e) => e.share);

  // ---- Neuroticism (reactions to scripted events only) ------------------------
  const storm = of('setback').find((e) => e.id === 'storm');
  const flat = storm?.plots || [];
  const replanted = new Set(of('plant').filter((e) => inDays(e, 3, 5) && flat.includes(e.plot)).map((e) => e.plot)).size;
  const lat = of('latency');
  const setbackIds = ['storm', 'crows', 'can_breaks', 'goat'];
  const neutral = median(lat.filter((e) => /^day_\d$/.test(e.after) || e.after === 'ruin_appears' || e.after === 'frost_warning').map((e) => e.ms));
  const afterSet = median(lat.filter((e) => setbackIds.includes(e.after)).map((e) => e.ms));
  const plants = of('plant');
  const hardyShare = (lo, hi) => ratio(plants.filter((e) => inDays(e, lo, hi) && e.hardy).length, plants.filter((e) => inDays(e, lo, hi)).length);
  const hb = hardyShare(1, 2), ha = hardyShare(3, 7);
  const N1 = {
    replant_share: flat.length ? replanted / flat.length : null,       // replanted by day 5; sign -: leaving the field
    setback_latency: afterSet && neutral ? Math.log(afterSet / neutral) : null,
    safe_shift: hb != null && ha != null ? ha - hb : null,
  };
  trials.N1 = lat.filter((e) => setbackIds.includes(e.after)).map((e) => (neutral ? Math.log(e.ms / neutral) : null)).filter((x) => x != null);
  const fc = of('forecast');
  const baseChecks = fc.filter((e) => e.day <= 4).length / 4;
  const covers = of('cover');
  const N2 = {
    forecast_checks: fc.filter((e) => inDays(e, 5, 7)).length - baseChecks * 3,
    protect_min_d5: covers.filter((e) => e.day === 5).length * 15,
    protect_again: covers.filter((e) => inDays(e, 6, 7)).length,
  };
  trials.N2 = [5, 6, 7].map((d) => fc.filter((e) => e.day === d).length + covers.filter((e) => e.day === d).length);
  const sqBefore = shareDays(1, 3, 'village'), sqAfter = shareDays(4, 6, 'village');
  const bram = chats.filter((e) => e.who === 'bram');
  const mends = of('mend');
  const N3 = {
    square_drop: sqBefore != null && sqAfter != null ? sqBefore - sqAfter : null,
    bram_drop: bram.filter((e) => inDays(e, 1, 3)).length - bram.filter((e) => inDays(e, 4, 6)).length,
    fence_redo: mends.filter((e) => inDays(e, 4, 5)).length - mends.filter((e) => inDays(e, 2, 3)).length,
  };
  trials.N3 = [4, 5, 6].map((d) => { const b = sqBefore; const s = shareDay(d, 'village'); return b != null && s != null ? b - s : null; }).filter((x) => x != null);

  // ---- quality / covariates ----------------------------------------------------
  const quality = {
    days_played: days.length,
    real_ms_by_day: days.map((d) => d.realMs),
    slept_early: days.filter((d) => d.reason === 'slept').length,
    pauses: of('pause').length,
    tab_hidden: of('tab_hidden').length,
    enjoyment: of('enjoyment')[0]?.rating ?? null,
    fatigue: of('fatigue')[0]?.rating ?? null,
    real_gifts_received: of('gift_received').filter((e) => e.real).length,
  };
  return { time, O1, O2, O3, C1, C2, C3, E1, E2, E3, E4, A1, A2, A3, N1, N2, N3, trials, quality };
}

export { CATS };
