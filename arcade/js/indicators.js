// Per-player raw indicators for Arcade Trio, computed from the event log.
// Pure module (no DOM). Used by the game at the end and by
// arcade/analysis/score.mjs. Players never see these.
//
// Skill correction and z-scores need the whole sample, so they live in
// score.mjs. The warm-up baselines are exported here for that step.

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const mean = (xs) => { const a = xs.filter(finite); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const lg = (x) => (finite(x) && x >= 0 ? Math.log1p(x) : null);
const b01 = (x) => (x ? 1 : 0);

export function computeIndicators(events) {
  const of = (type, world) => events.filter((e) => e.type === type && (world == null || e.world === world));
  const warm = (w) => of('warmup', w)[0] || {};

  // ---- skill baselines from the three warm-ups ----
  const skill = {
    w1_speed: warm(1).speed ?? null,
    w1_coin_share: warm(1).coinShare ?? null,
    w1_falls: finite(warm(1).falls) ? warm(1).falls + (warm(1).hits || 0) : null,
    w2_efficiency: warm(2).efficiency ?? null,
    w2_ms_per_food: warm(2).msPerFood ?? null,
    w3_dots_per_sec: warm(3).dotsPerSec ?? null,
  };

  // ---- O1 secret rooms (4) ----
  const roomVisits = of('secret_room', 1);
  const roomsSeen = new Set(roomVisits.map((r) => r.room));
  const roomIds = ['r1', 'r2', 'r3', 'r4'];
  const O1 = {
    rooms_entered: roomsSeen.size,
    room_share: roomsSeen.size / 4,
    read_ms_mean: mean(roomVisits.map((r) => r.readMs)),
    log_read_ms: roomVisits.length ? mean(roomVisits.map((r) => lg(r.readMs))) : 0,
  };

  // ---- O2 weird maze sections (3 rounds) ----
  const rounds = of('round', 3);
  const O2 = {
    weird_share: rounds.length ? mean(rounds.map((r) => b01(r.weirdEntered))) : null,
    weird_ms_mean: mean(rounds.map((r) => r.weirdMs)),
    log_weird_ms: rounds.length ? mean(rounds.map((r) => lg(r.weirdMs))) : null,
    n: rounds.length,
  };

  // ---- O3 power-up offers (6) ----
  const offers = of('offer');
  const O3 = { swap_rate: offers.length ? mean(offers.map((o) => b01(o.swapped))) : null, n: offers.length };

  // ---- C1 coins vs time (3 sections) ----
  const secs = of('section', 1);
  const coinsAll = secs.reduce((s, x) => s + x.coins, 0);
  const takenAll = secs.reduce((s, x) => s + x.coinsTaken, 0);
  const C1 = {
    coin_share: coinsAll ? takenAll / coinsAll : null,
    detour_share: secs.length ? mean(secs.map((s) => s.detourTaken / 6)) : null,
    coin_share_vs_warmup: coinsAll && finite(skill.w1_coin_share) ? takenAll / coinsAll - skill.w1_coin_share : null,
    section_ms_mean: mean(secs.map((s) => s.ms)),
    n: secs.length,
  };

  // ---- C2 sheep gates (5) ----
  const gates = of('gate', 1).filter((g) => g.closed || g.passed !== false);
  const byGate = [0, 1, 2, 3, 4].map((i) => { const g = gates.filter((x) => x.gate === i); return g.length ? b01(g.some((x) => x.closed)) : null; });
  const firstTwo = mean(byGate.slice(0, 2)), lastTwo = mean(byGate.slice(3, 5));
  const C2 = {
    gates_closed: byGate.filter((x) => x === 1).length,
    gate_rate: mean(byGate),
    gate_dropoff: finite(firstTwo) && finite(lastTwo) ? firstTwo - lastTwo : null,
  };

  // ---- C3 map preview (3 rounds) ----
  const prev = of('preview', 3);
  const C3 = {
    preview_ms_mean: mean(prev.map((p) => p.previewMs)),
    log_preview_ms: prev.length ? mean(prev.map((p) => lg(p.previewMs))) : null,
    preview_rate: prev.length ? mean(prev.map((p) => b01(p.previewMs > 0))) : null,
    n: prev.length,
  };

  // ---- E1 cheer wall (3) ----
  const walls = of('cheer_wall');
  const E1 = {
    cheers_sent: walls.reduce((s, w) => s + w.sent, 0),
    wall_ms_mean: mean(walls.map((w) => w.timeMs)),
    log_wall_ms: walls.length ? mean(walls.map((w) => lg(w.timeMs))) : null,
    n: walls.length,
  };

  // ---- E2 town vs forest (3 forks) ----
  const forks = of('fork', 1).filter((f) => f.choice);
  const E2 = { town_share: forks.length ? mean(forks.map((f) => b01(f.choice === 'town'))) : null, n: forks.length };

  // ---- E3 Party vs Chill (3) ----
  const modes = of('mode');
  const E3 = { party_share: modes.length ? mean(modes.map((m) => b01(m.choice === 'party'))) : null, n: modes.length };

  // ---- E4 banking length (declared cross-loadings: O+, N−, A−, C−) ----
  const banks = of('bank', 2);
  const E4 = { bank_length_mean: mean(banks.map((b) => b.length)), n: banks.length };

  // ---- A1 stuck Pip (3) ----
  const pip = of('pip', 1).filter((p) => p.freed != null);
  const A1 = {
    pip_freed: pip.filter((p) => p.freed).length,
    pip_rate: pip.length ? mean(pip.map((p) => b01(p.freed))) : null,
    pip_decision_ms: mean(pip.filter((p) => p.freed).map((p) => p.decisionMs)),
    n: pip.length,
  };

  // ---- A2 rival snake (5 contested foods; 3 after the theft) ----
  const cont = of('contested', 2).filter((c) => c.outcome !== 'expired');
  const yieldShare = (xs) => (xs.length ? mean(xs.map((c) => b01(c.outcome === 'rival'))) : null);
  const after = cont.filter((c) => c.afterTheft);
  const A2 = {
    yield_share: yieldShare(cont),
    yield_after_theft: yieldShare(after),
    cutoffs_after_theft: after.filter((c) => c.outcome === 'player').length + after.reduce((s, c) => s + (c.blocks ? 1 : 0), 0),
    n: cont.length, n_after: after.length,
  };

  // ---- A3 coin sharing (3) ----
  const shares = of('coin_share');
  const A3 = { share_mean: shares.length ? mean(shares.map((s) => s.share)) : null, n: shares.length };

  // ---- N1 / N3 setbacks (bridge, rockfall, hidden chaser) ----
  const sb = of('setback');
  const sbw = (w) => sb.find((s) => s.world === w) || null;
  const s1 = sbw(1), s2 = sbw(2), s3 = sbw(3);
  // W2 "safer play": banking earlier after the rockfall than the player's average
  const rock = of('crash', 2).find((c) => c.cause === 'rockfall');
  const banksAfter = rock ? banks.filter((b) => b.simT > rock.simT).slice(0, 3) : [];
  const banksBefore = rock ? banks.filter((b) => b.simT < rock.simT) : [];
  const N1 = {
    restart_w1: lg(s1?.restartDelayMs), restart_w2: lg(s2?.restartDelayMs), restart_w3: lg(s3?.restartDelayMs),
    // slower after the bridge = safer (positive)
    safer_w1: s1 && s1.safetyBefore > 0 && s1.safetyAfter > 0 ? -Math.log(s1.safetyAfter / s1.safetyBefore) : null,
    // shorter banks after the rockfall = safer (positive)
    safer_w2: banksAfter.length && banksBefore.length ? mean(banksBefore.map((b) => b.length)) - mean(banksAfter.map((b) => b.length)) : null,
    // more distance from hounds after the hidden chaser = safer (positive)
    safer_w3: s3 && finite(s3.safetyAfter) && finite(s3.safetyBefore) ? s3.safetyAfter - s3.safetyBefore : null,
    n: sb.length,
  };
  N1.restart_mean = mean([N1.restart_w1, N1.restart_w2, N1.restart_w3]);

  const N3 = {
    mash_ratio: mean(sb.map((s) => (s.baselineKeys > 0 && s.windowMs > 0 ? Math.log((s.keysAfter + 1) / (s.baselineKeys * (s.windowMs / 10000) + 1)) : null))),
    pauses_after: sb.reduce((s, x) => s + (x.pausesAfter || 0), 0),
    quit_attempts_after: sb.reduce((s, x) => s + (x.quitAttemptsAfter || 0), 0),
    n: sb.length,
  };

  // ---- N2 near misses (2 snake, 2 maze): change in caution afterward ----
  const avgBank = E4.bank_length_mean;
  const nmSnake = of('near_miss', 2).map((nm) => {
    const next = banks.filter((b) => b.simT > nm.simT).slice(0, 2);
    return next.length && finite(avgBank) ? avgBank - mean(next.map((b) => b.length)) : null; // + = banked earlier
  });
  const nmMaze = of('near_miss_after', 3).map((x) => (finite(x.distAfter) && finite(x.distAvg) ? x.distAfter - x.distAvg : null)); // + = kept away
  const N2 = { caution_snake: mean(nmSnake), caution_maze: mean(nmMaze), n: nmSnake.length + nmMaze.length };

  // ---- trial-level series for split-half reliability ----
  const trials = {
    O1: roomIds.map((id) => b01(roomsSeen.has(id))),
    O2: rounds.map((r) => b01(r.weirdEntered)),
    O3: offers.map((o) => b01(o.swapped)),
    C1: secs.map((s) => (s.coins ? s.coinsTaken / s.coins : null)),
    C2: byGate.filter((x) => x != null),
    C3: prev.map((p) => lg(p.previewMs)),
    E1: walls.map((w) => w.sent),
    E2: forks.map((f) => b01(f.choice === 'town')),
    E3: modes.map((m) => b01(m.choice === 'party')),
    E4: banks.map((b) => b.length),
    A1: pip.map((p) => b01(p.freed)),
    A2: cont.map((c) => b01(c.outcome === 'rival')),
    A3: shares.map((s) => s.share),
    N1: [N1.restart_w1, N1.restart_w2, N1.restart_w3].filter(finite),
    N2: [...nmSnake, ...nmMaze].filter(finite),
    N3: sb.map((s) => (s.baselineKeys > 0 ? Math.log((s.keysAfter + 1) / (s.baselineKeys * (s.windowMs / 10000) + 1)) : null)).filter(finite),
  };

  const quality = {
    tab_hidden_count: of('tab_hidden').length,
    pauses: of('pause').length,
    quit: of('quit_confirmed').length > 0,
    w1_capped: of('world_cap').length > 0,
    continues: of('continue').length,
    script_missed: of('script_missed').map((e) => `${e.world}:${e.kind}`),
    errors: of('error').length,
    enjoyment: of('enjoyment')[0]?.rating ?? null,
  };

  return { skill, O1, O2, O3, C1, C2, C3, E1, E2, E3, E4, A1, A2, A3, N1, N2, N3, trials, quality };
}
