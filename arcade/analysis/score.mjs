// Sample-level scoring for Arcade Trio (docs/arcade-design.md, "Scoring").
//
//   node arcade/analysis/score.mjs <folder-of-session-json> [out.csv]
//
// 1. Raw indicators per player (arcade/js/indicators.js, recomputed from the
//    event log so older files get the current scoring).
// 2. Skill correction: components that skill could affect are replaced by
//    their residual after regressing on that world's warm-up baseline.
// 3. z-score each component across the sample, flip signs as preregistered,
//    average into a measure score, re-standardize.
// 4. Trait = mean of its measures' z-scores (equal weights, fixed in advance).
// 5. Split-half (odd/even observations, Spearman-Brown) per measure.
//
// Trait scores are for research use only. Players never see them.

import { readFileSync, readdirSync, writeFileSync, statSync } from 'fs';
import path from 'path';
import { computeIndicators } from '../js/indicators.js';

// Preregistered measure definitions. parts: [indicator path, sign].
// skill: warm-up covariates the components are residualized on.
export const MEASURES = {
  O1: { trait: 'O', facet: 'Intellect', parts: [['O1.room_share', 1], ['O1.log_read_ms', 1]] },
  O2: { trait: 'O', facet: 'Adventurousness', parts: [['O2.weird_share', 1], ['O2.log_weird_ms', 1]], skill: ['skill.w3_dots_per_sec'] },
  O3: { trait: 'O', facet: 'Adventurousness', parts: [['O3.swap_rate', 1]] },
  C1: { trait: 'C', facet: 'Achievement Striving, Orderliness', parts: [['C1.coin_share', 1]], skill: ['skill.w1_speed', 'skill.w1_coin_share'] },
  C2: { trait: 'C', facet: 'Dutifulness', parts: [['C2.gate_rate', 1], ['C2.gate_dropoff', -1]], skill: ['skill.w1_falls'] },
  C3: { trait: 'C', facet: 'Cautiousness', parts: [['C3.log_preview_ms', 1]], skill: ['skill.w3_dots_per_sec'] },
  E1: { trait: 'E', facet: 'Friendliness', parts: [['E1.cheers_sent', 1], ['E1.log_wall_ms', 1]] },
  E2: { trait: 'E', facet: 'Gregariousness', parts: [['E2.town_share', 1]] },
  E3: { trait: 'E', facet: 'Excitement Seeking', parts: [['E3.party_share', 1]] },
  // Declared cross-loadings for E4 (preregister; model with ESEM): O+, N-, A-, C-.
  E4: { trait: 'E', facet: 'Excitement Seeking', parts: [['E4.bank_length_mean', 1]], skill: ['skill.w2_efficiency', 'skill.w2_ms_per_food'], crossLoadings: { O: '+', N: '-', A: '-', C: '-' } },
  A1: { trait: 'A', facet: 'Altruism, Sympathy', parts: [['A1.pip_rate', 1]] },
  A2: { trait: 'A', facet: 'Cooperation', parts: [['A2.yield_share', 1], ['A2.yield_after_theft', 1]] },
  A3: { trait: 'A', facet: 'Altruism', parts: [['A3.share_mean', 1]] },
  // Neuroticism = change after bad events, not overall caution.
  N1: { trait: 'N', facet: 'Vulnerability', parts: [['N1.restart_mean', 1], ['N1.safer_w1', 1], ['N1.safer_w2', 1], ['N1.safer_w3', 1]], skill: ['skill.w1_speed', 'skill.w3_dots_per_sec'] },
  N2: { trait: 'N', facet: 'Anxiety', parts: [['N2.caution_snake', 1], ['N2.caution_maze', 1]] },
  N3: { trait: 'N', facet: 'Anger', parts: [['N3.mash_ratio', 1], ['N3.pauses_after', 1], ['N3.quit_attempts_after', 1]] },
};
const TRAITS = ['O', 'C', 'E', 'A', 'N'];

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const mean = (xs) => { const a = xs.filter(finite); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

function zscore(v) {
  const a = v.filter(finite); const m = mean(a);
  const sd = a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : 0;
  return v.map((x) => (finite(x) ? (sd > 0 ? (x - m) / sd : 0) : null));
}

// OLS residuals of y on covariates X (with intercept), complete cases only.
function residualize(y, X) {
  const rows = y.map((v, i) => [v, ...X.map((c) => c[i])]);
  const ok = rows.map((r) => r.every(finite));
  const data = rows.filter((_, i) => ok[i]);
  const k = X.length + 1;
  if (data.length < k + 3) return y; // too few players to correct; leave raw
  // normal equations (small k)
  const A = Array.from({ length: k }, () => Array(k).fill(0)); const b = Array(k).fill(0);
  for (const [yy, ...xs] of data) { const r = [1, ...xs]; for (let i = 0; i < k; i++) { b[i] += r[i] * yy; for (let j = 0; j < k; j++) A[i][j] += r[i] * r[j]; } }
  // Gaussian elimination with a small ridge for stability
  for (let i = 0; i < k; i++) A[i][i] += 1e-9;
  for (let i = 0; i < k; i++) {
    let p = i; for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    if (Math.abs(A[i][i]) < 1e-12) return y;
    for (let r = i + 1; r < k; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < k; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const beta = Array(k).fill(0);
  for (let i = k - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < k; c++) s -= A[i][c] * beta[c]; beta[i] = s / A[i][i]; }
  return rows.map((r, i) => (ok[i] ? r[0] - (beta[0] + r.slice(1).reduce((s, x, j) => s + x * beta[j + 1], 0)) : null));
}

function pearson(x, y) {
  const pr = x.map((v, i) => [v, y[i]]).filter(([a, b]) => finite(a) && finite(b));
  if (pr.length < 3) return null;
  const mx = mean(pr.map((p) => p[0])), my = mean(pr.map((p) => p[1]));
  let sxy = 0, sxx = 0, syy = 0;
  for (const [a, b] of pr) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export function scoreSample(sessions) {
  const ind = sessions.map((s) => computeIndicators(s.events));
  const n = ind.length;
  const measureScores = {};
  for (const [id, m] of Object.entries(MEASURES)) {
    const covs = (m.skill || []).map((p) => ind.map((i) => get(i, p)));
    const comps = m.parts.map(([p, sign]) => {
      let v = ind.map((i) => get(i, p));
      if (covs.length) v = residualize(v, covs);
      return zscore(v).map((z) => (z == null ? null : z * sign));
    });
    measureScores[id] = zscore(Array.from({ length: n }, (_, k) => mean(comps.map((c) => c[k]))));
  }
  const traitScores = {};
  for (const t of TRAITS) {
    const ids = Object.keys(MEASURES).filter((id) => MEASURES[id].trait === t);
    traitScores[t] = Array.from({ length: n }, (_, k) => mean(ids.map((id) => measureScores[id][k])));
  }
  const reliability = {};
  for (const key of Object.keys(ind[0]?.trials || {})) {
    const odd = ind.map((i) => mean(i.trials[key].filter((_, j) => j % 2 === 0)));
    const even = ind.map((i) => mean(i.trials[key].filter((_, j) => j % 2 === 1)));
    const r = pearson(odd, even);
    reliability[key] = { r_half: r, spearman_brown: finite(r) && r > 0 ? (2 * r) / (1 + r) : null, obs: mean(ind.map((i) => i.trials[key].length)) };
  }
  return { ind, measureScores, traitScores, reliability };
}

function loadSessions(dir) {
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f)).filter((f) => statSync(f).isFile())
    .map((f) => ({ file: path.basename(f), ...JSON.parse(readFileSync(f, 'utf8')) }))
    .filter((s) => Array.isArray(s.events) && !s.partial && !s.quit);
}

const cell = (v) => (v == null ? '' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4)) : `"${String(v).replace(/"/g, '""')}"`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node arcade/analysis/score.mjs <folder> [out.csv]'); process.exit(1); }
  const sessions = loadSessions(dir);
  if (sessions.length < 2) console.warn(`Only ${sessions.length} complete session(s): z-scores need a sample.`);
  const { ind, measureScores, traitScores, reliability } = scoreSample(sessions);
  const skillCols = ['skill.w1_speed', 'skill.w1_coin_share', 'skill.w1_falls', 'skill.w2_efficiency', 'skill.w2_ms_per_food', 'skill.w3_dots_per_sec'];
  const rawCols = [...new Set(Object.values(MEASURES).flatMap((m) => m.parts.map(([p]) => p)))];
  const ids = Object.keys(MEASURES);
  const header = ['file', 'sessionId', 'pid', 'enjoyment', ...skillCols, ...rawCols, ...ids.map((m) => `z_${m}`), ...TRAITS.map((t) => `trait_${t}`), 'pauses', 'continues', 'w1_capped'];
  const rows = sessions.map((s, k) => [
    s.file, s.sessionId, s.participant?.pid, ind[k].quality.enjoyment,
    ...skillCols.map((p) => get(ind[k], p)), ...rawCols.map((p) => get(ind[k], p)),
    ...ids.map((m) => measureScores[m][k]), ...TRAITS.map((t) => traitScores[t][k]),
    ind[k].quality.pauses, ind[k].quality.continues, ind[k].quality.w1_capped ? 1 : 0,
  ]);
  const out = process.argv[3] || 'arcade-scores.csv';
  writeFileSync(out, [header.join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n') + '\n');
  console.log(`Scored ${sessions.length} sessions -> ${out}\n`);
  console.log('Split-half reliability (odd/even observations):');
  for (const [k, v] of Object.entries(reliability)) console.log(`  ${k}  obs≈${(v.obs ?? 0).toFixed(1).padStart(4)}  r_half=${finite(v.r_half) ? v.r_half.toFixed(2) : 'n/a'}  r_sb=${finite(v.spearman_brown) ? v.spearman_brown.toFixed(2) : 'n/a'}`);
  console.log('\nDeclared cross-loadings (preregister, model with ESEM):');
  for (const [id, m] of Object.entries(MEASURES)) if (m.crossLoadings) console.log(`  ${id} (${m.trait}) also: ${Object.entries(m.crossLoadings).map(([t, s]) => t + s).join(' ')}`);
}
