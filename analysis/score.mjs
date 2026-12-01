// Sample-level scoring for Courier of the Fog Valley (docs/design.md, "Scoring").
//
//   node analysis/score.mjs <folder-of-session-json> [out.csv]
//
// 1. Per trial / per element: raw indicators come from js/indicators.js
//    (recomputed here from the event log, so old files get current scoring).
// 2. Standardize each component across the sample (z), flip signs where the
//    preregistered direction says so, average components into an element score.
// 3. Re-standardize element scores, average them into trait scores (equal
//    weights, fixed before data collection).
// 4. Split-half reliability (odd/even trials, Spearman-Brown) per element.
//
// Output: one CSV row per player with element and trait scores, plus a
// reliability table on stdout. Trait scores are for research use only.

import { readFileSync, readdirSync, writeFileSync, statSync } from 'fs';
import path from 'path';
import { computeIndicators } from '../js/indicators.js';

// Preregistered element definitions: [component path, sign].
export const ELEMENTS = {
  O1: { trait: 'O', parts: [['O1.box_open_rate', +1], ['O1.log_read_ms', +1]] },
  O2: { trait: 'O', parts: [['O2.fog_scouted_share', +1], ['O2.log_sight_view_ms', +1]] },
  C1: { trait: 'C', parts: [['C1.log_latency_ratio', +1], ['C1.error_diff', -1], ['C1.selfcorrect_rate', +1]] },
  C2: { trait: 'C', parts: [['C2.check_rate', +1], ['C2.check_decay', -1]] },
  E1: { trait: 'E', parts: [['E1.chats_started', +1], ['E1.log_campfire_ms', +1]] },
  E2: { trait: 'E', parts: [['E2.hard_share', +1], ['E2.hard_pay_slope', +1]] },
  A1: { trait: 'A', parts: [['A1.loot_share', +1]] },
  A2: { trait: 'A', parts: [['A2.traveler_help_count', +1], ['A2.traveler_amount_mean', +1]] },
  A3: { trait: 'A', parts: [['A3.teamup_accept_count', +1], ['A3.teamup_share_mean', +1]] },
  // Faster recovery after the storm = lower Neuroticism.
  N1: { trait: 'N', parts: [['N1.slowdown', +1], ['N1.sheltered_shift', +1], ['N1.switch_shift', +1]] },
  N2: { trait: 'N', parts: [['N2.peek_rate', +1]] },
};
const TRAITS = ['O', 'C', 'E', 'A', 'N'];

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const get = (obj, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const mean = (xs) => { const a = xs.filter(finite); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };

function zscore(values) {
  const a = values.filter(finite);
  const m = mean(a);
  const sd = a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : 0;
  return values.map((v) => (finite(v) && sd > 0 ? (v - m) / sd : finite(v) ? 0 : null));
}

function pearson(x, y) {
  const pairs = x.map((v, i) => [v, y[i]]).filter(([a, b]) => finite(a) && finite(b));
  if (pairs.length < 3) return null;
  const mx = mean(pairs.map((p) => p[0])), my = mean(pairs.map((p) => p[1]));
  let sxy = 0, sxx = 0, syy = 0;
  for (const [a, b] of pairs) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

export function scoreSample(sessions) {
  const ind = sessions.map((s) => computeIndicators(s.events));
  const n = sessions.length;
  const elementScores = {};
  for (const [id, def] of Object.entries(ELEMENTS)) {
    const comps = def.parts.map(([p, sign]) => zscore(ind.map((i) => get(i, p))).map((z) => (z == null ? null : z * sign)));
    elementScores[id] = zscore(Array.from({ length: n }, (_, k) => mean(comps.map((c) => c[k]))));
  }
  const traitScores = {};
  for (const t of TRAITS) {
    const ids = Object.keys(ELEMENTS).filter((id) => ELEMENTS[id].trait === t);
    traitScores[t] = Array.from({ length: n }, (_, k) => mean(ids.map((id) => elementScores[id][k])));
  }
  // Split-half reliability (odd vs even trials), Spearman-Brown corrected.
  const reliability = {};
  const trialKeys = Object.keys(ind[0]?.trials || {});
  for (const key of trialKeys) {
    const odd = ind.map((i) => mean(i.trials[key].filter((_, j) => j % 2 === 0)));
    const even = ind.map((i) => mean(i.trials[key].filter((_, j) => j % 2 === 1)));
    const r = pearson(odd, even);
    reliability[key] = { r_half: r, spearman_brown: finite(r) && r > 0 ? (2 * r) / (1 + r) : null, trials: mean(ind.map((i) => i.trials[key].length)) };
  }
  return { ind, elementScores, traitScores, reliability };
}

function loadSessions(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.join(dir, f))
    .filter((f) => statSync(f).isFile())
    .map((f) => ({ file: path.basename(f), ...JSON.parse(readFileSync(f, 'utf8')) }))
    .filter((s) => Array.isArray(s.events) && !s.partial);
}

const csvCell = (v) => (v == null ? '' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4)) : `"${String(v).replace(/"/g, '""')}"`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node analysis/score.mjs <folder> [out.csv]'); process.exit(1); }
  const sessions = loadSessions(dir);
  if (sessions.length < 2) console.warn(`Only ${sessions.length} complete session(s): z-scores need a sample.`);
  const { ind, elementScores, traitScores, reliability } = scoreSample(sessions);

  const rawCols = Object.values(ELEMENTS).flatMap((d) => d.parts.map(([p]) => p));
  const header = ['file', 'sessionId', 'pid', 'device_coarse', 'base_latency_ms', 'tap_ms_per_tap', ...rawCols, ...Object.keys(ELEMENTS).map((e) => `z_${e}`), ...TRAITS.map((t) => `trait_${t}`), 'tab_hidden', 'overtime_runs'];
  const rows = sessions.map((s, k) => [
    s.file, s.sessionId, s.participant?.pid, s.device?.coarsePointer ? 1 : 0,
    ind[k].C1.base_latency_ms, ind[k].E2.tap_ms_per_tap,
    ...rawCols.map((p) => get(ind[k], p)),
    ...Object.keys(ELEMENTS).map((e) => elementScores[e][k]),
    ...TRAITS.map((t) => traitScores[t][k]),
    ind[k].quality.tab_hidden_count, ind[k].quality.overtime_runs.join('|'),
  ]);
  const csv = [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n';
  const out = process.argv[3] || 'scores.csv';
  writeFileSync(out, csv);
  console.log(`Scored ${sessions.length} sessions -> ${out}\n`);
  console.log('Split-half reliability (odd/even trials, Spearman-Brown):');
  for (const [k, v] of Object.entries(reliability)) console.log(`  ${k.padEnd(3)} trials≈${(v.trials ?? 0).toFixed(1).padStart(5)}  r_half=${finite(v.r_half) ? v.r_half.toFixed(2) : 'n/a'}  r_sb=${finite(v.spearman_brown) ? v.spearman_brown.toFixed(2) : 'n/a'}`);
}
