// Per-player raw indicators, computed from the event log.
// Pure module (no DOM): used by the game at the end of a session and by
// analysis/score.mjs across a sample. Players never see these.
//
// Sample-level steps (z-scores, sign flips, trait means) live in
// analysis/score.mjs, because a z-score needs the whole sample.

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const mean = (xs) => { const a = xs.filter(finite); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const median = (xs) => {
  const a = xs.filter(finite).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const log1p = (x) => (finite(x) ? Math.log1p(Math.max(0, x)) : null);
const ln = (x) => (finite(x) && x > 0 ? Math.log(x) : null);

function slope(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  return sxx ? sxy / sxx : null;
}

export function computeIndicators(events) {
  const of = (type) => events.filter((e) => e.type === type);
  const dels = of('delivery');
  const practice = dels.filter((d) => d.run === 'practice');
  const scored = dels.filter((d) => d.run !== 'practice');
  const byRun = (r) => scored.filter((d) => d.run === r);
  const fogTiles = of('map_init')[0]?.fogTiles ?? null;

  // --- C1 Fast vs careful (relative to the practice baseline) -------------
  const baseLatency = median(practice.map((d) => d.decisionMs));
  const baseError = practice.length ? 1 - mean(practice.map((d) => (d.correct ? 1 : 0))) : null;
  const runLatency = median(scored.map((d) => d.decisionMs));
  const errorRate = scored.length ? 1 - mean(scored.map((d) => (d.correct ? 1 : 0))) : null;
  const C1 = {
    base_latency_ms: baseLatency,
    run_latency_ms: runLatency,
    log_latency_ratio: baseLatency && runLatency ? Math.log(runLatency / baseLatency) : null,
    base_error_rate: baseError,
    error_rate: errorRate,
    error_diff: finite(errorRate) && finite(baseError) ? errorRate - baseError : null,
    selfcorrect_rate: scored.length ? mean(scored.map((d) => (d.selectChanges > 0 ? 1 : 0))) : null,
    n: scored.length,
  };

  // --- C2 Stamp rule -------------------------------------------------------
  const rate = (ds) => (ds.length ? mean(ds.map((d) => (d.checked ? 1 : 0))) : null);
  const C2 = {
    practice_check_rate: rate(practice),
    check_rate_r1: rate(byRun(1)),
    check_rate_r2: rate(byRun(2)),
    check_rate_r3: rate(byRun(3)),
    check_rate: rate(scored),
    n: scored.length,
  };
  C2.check_decay = finite(C2.check_rate_r1) && finite(C2.check_rate_r3) ? C2.check_rate_r1 - C2.check_rate_r3 : null;
  // within-session slope of checking over delivery order
  C2.check_slope = slope(scored.map((_, i) => i), scored.map((d) => (d.checked ? 1 : 0)));

  // --- O1 Mystery boxes ----------------------------------------------------
  const boxes = of('box');
  const opened = boxes.filter((b) => b.opened);
  const O1 = {
    box_open_rate: boxes.length ? opened.length / boxes.length : null,
    read_ms_mean: mean(opened.map((b) => b.readMs)),
    log_read_ms: opened.length ? mean(opened.map((b) => log1p(b.readMs))) : 0,
    n: boxes.length,
  };

  // --- O2 Fog map ----------------------------------------------------------
  const scouts = of('scout');
  const scoutedTiles = scouts.reduce((s, e) => s + (e.newTiles || 0), 0);
  const sightMs = scouts.reduce((s, e) => s + (e.viewMs || 0), 0);
  const O2 = {
    scouts: scouts.length,
    scouted_tiles: scoutedTiles,
    fog_scouted_share: fogTiles ? scoutedTiles / fogTiles : null,
    sights_found: scouts.filter((e) => e.sight).length,
    sight_view_ms: sightMs,
    log_sight_view_ms: log1p(sightMs),
    // per-run scouting, for split-half reliability
    scouts_r1: scouts.filter((e) => e.run === 1).length,
    scouts_r2: scouts.filter((e) => e.run === 2).length,
    scouts_r3: scouts.filter((e) => e.run === 3).length,
  };

  // --- E1 Campfire ---------------------------------------------------------
  const fire = of('campfire')[0] || {};
  const E1 = {
    chats_started: fire.chatsStarted ?? null,
    lines_read: fire.linesRead ?? null,
    campfire_ms: fire.timeMs ?? null,
    log_campfire_ms: log1p(fire.timeMs),
    ended_by: fire.endedBy ?? null,
  };

  // --- E2 Bonus board ------------------------------------------------------
  const jobs = of('bonus_job');
  const E2 = {
    hard_share: jobs.length ? mean(jobs.map((j) => (j.choice === 'hard' ? 1 : 0))) : null,
    hard_pay_slope: slope(jobs.map((j) => j.hardPay), jobs.map((j) => (j.choice === 'hard' ? 1 : 0))),
    tap_ms_per_tap: mean(jobs.map((j) => j.tapMs / j.taps)), // motor control covariate
    n: jobs.length,
  };

  // --- A1 Loot split -------------------------------------------------------
  const loot = of('loot');
  const A1 = { loot_share: loot.length ? mean(loot.map((l) => l.share)) : null, n: loot.length };

  // --- A2 Travelers --------------------------------------------------------
  const trav = of('traveler');
  const A2 = {
    traveler_help_count: trav.filter((t) => t.amount > 0).length,
    traveler_amount_mean: trav.length ? mean(trav.map((t) => t.amount)) : null,
    n: trav.length,
  };

  // --- A3 Pip's betrayal and three team-up offers --------------------------
  const tu = of('teamup');
  const maxShare = 10;
  const A3 = {
    teamup_accept_count: tu.filter((t) => t.accepted).length,
    teamup_share_mean: tu.length ? mean(tu.map((t) => (t.accepted ? t.share / maxShare : 0))) : null,
    teamup_decision_ms: median(tu.map((t) => t.decisionMs)),
    log_teamup_decision_ms: ln(median(tu.map((t) => t.decisionMs))),
    n: tu.length,
  };

  // --- N1 Storm recovery ---------------------------------------------------
  // For each scripted storm compare the 2 deliveries before with the 3 after
  // (same run, excluding storm crates): slowing down, retreating to the
  // "sheltered" road, and switching route more often.
  const storms = of('storm');
  const perStorm = storms.map((s) => {
    const runDels = scored.filter((d) => d.run === s.run && !d.storm);
    const pre = runDels.filter((d) => d.idx < s.idx && d.idx >= s.idx - 2);
    const post = runDels.filter((d) => d.idx > s.idx).slice(0, 3);
    const routeSwitch = (ds) => {
      if (!ds.length) return null;
      return mean(ds.map((d) => {
        const prev = scored.filter((x) => x.run === d.run && x.idx < d.idx).pop();
        return prev ? (prev.route !== d.route ? 1 : 0) : null;
      }));
    };
    const shelter = (ds) => (ds.length ? mean(ds.map((d) => (d.route === 'sheltered' ? 1 : 0))) : null);
    const lat = (ds) => mean(ds.map((d) => d.decisionMs));
    const chk = (ds) => (ds.length ? mean(ds.map((d) => (d.checked ? 1 : 0))) : null);
    const diff = (a, b) => (finite(a) && finite(b) ? a - b : null);
    const lp = lat(post), lpr = lat(pre);
    return {
      run: s.run, idx: s.idx,
      slowdown: lp && lpr ? Math.log(lp / lpr) : null,
      sheltered_shift: diff(shelter(post), shelter(pre)),
      switch_shift: diff(routeSwitch(post), routeSwitch(pre)),
      check_shift: diff(chk(post), chk(pre)),
    };
  });
  const N1 = {
    storms: storms.length,
    slowdown: mean(perStorm.map((p) => p.slowdown)),
    sheltered_shift: mean(perStorm.map((p) => p.sheltered_shift)),
    switch_shift: mean(perStorm.map((p) => p.switch_shift)),
    check_shift: mean(perStorm.map((p) => p.check_shift)),
    per_storm: perStorm,
  };

  // --- N2 Outcome peek -----------------------------------------------------
  const peeks = of('peek');
  const N2 = { peek_rate: peeks.length ? mean(peeks.map((p) => (p.bought ? 1 : 0))) : null, n: peeks.length };

  // Trial-level series for split-half reliability (one value per trial).
  const trials = {
    O1: boxes.map((b) => (b.opened ? 1 : 0)),
    C1: baseLatency ? scored.map((d) => Math.log(d.decisionMs / baseLatency)) : [],
    C2: scored.map((d) => (d.checked ? 1 : 0)),
    E2: jobs.map((j) => (j.choice === 'hard' ? 1 : 0)),
    A1: loot.map((l) => l.share),
    A2: trav.map((t) => t.amount),
    A3: tu.map((t) => (t.accepted ? t.share / maxShare : 0)),
    N1: perStorm.map((p) => p.slowdown),
    N2: peeks.map((p) => (p.bought ? 1 : 0)),
  };

  // Quality flags for the analyst.
  const quality = {
    tab_hidden_count: of('tab_hidden').length,
    overtime_runs: of('overtime_start').map((e) => e.run),
    unfinished_deliveries: of('delivery_unfinished').length,
    sketchbook_opens: of('sketchbook_open').length,
    errors: of('error').length,
  };

  return { O1, O2, C1, C2, E1, E2, A1, A2, A3, N1, N2, trials, quality };
}
