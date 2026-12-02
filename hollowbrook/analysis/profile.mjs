// Sample-level scoring and the tendency profile for Hollowbrook
// (docs/hollowbrook-design.md, "Tendency profile").
//
//   node hollowbrook/analysis/profile.mjs <folder-of-session-json> [out-prefix]
//        [--covariates cov.csv]   pid + numeric columns (age, gender, gaming
//                                 experience...) every component is residualized on
//        [--ipip ipip.csv]        pid,O,C,E,A,N questionnaire scores: validation
//        [--norms norms.json]     score against saved pilot norms instead of this sample
//
// Steps
// 1. Raw indicators per player (hollowbrook/js/indicators.js, recomputed from
//    the event log). Time shares are a fixed whole (10 h a day), so they enter
//    as centered log-ratios (clr), never as raw shares.
// 2. Optional covariate correction (OLS residuals).
// 3. z-score each component, flip signs as preregistered, average into a
//    measure score, re-standardize. Trait = mean of its measures (equal weights).
// 4. Lean = sample third of the trait score (or the saved pilot cut points).
//    Confidence = do the trait's measures agree? Unclear traits are reported
//    as unclear, not forced into a band.
// 5. Seeks / avoids lines from measures at least 0.5 SD from the mean.
// 6. Reliability: days 1-3 vs days 5-7 (Spearman-Brown).
// Outputs <prefix>-scores.csv, <prefix>-profiles.md, <prefix>-norms.json.
// Researchers only: players never see trait results.

import { readFileSync, readdirSync, writeFileSync, statSync } from 'fs';
import path from 'path';
import { computeIndicators, CATS } from '../js/indicators.js';

const log1p = (x) => (Number.isFinite(x) ? Math.log1p(Math.max(0, x)) : x);
// Preregistered measures. parts: [indicator path, sign, transform?]
export const MEASURES = {
  O1: { trait: 'O', facet: 'Adventurousness', parts: [['clr.explore', 1], ['O1.areas_found', 1], ['O1.ruin_visits', 1, log1p]],
    hi: { seeks: 'New places, the strange ruin' }, lo: { avoids: 'Wandering off into the unknown', seeks: 'Familiar places' } },
  O2: { trait: 'O', facet: 'Intellect', parts: [['O2.books_opened', 1], ['O2.read_min', 1, log1p], ['O2.recipes_tried', 1]],
    hi: { seeks: 'Lore books, new recipes' }, lo: { avoids: 'Reading and experimenting' } },
  O3: { trait: 'O', facet: 'Artistic Interests', parts: [['clr.decor', 1], ['O3.decor_items', 1], ['O3.decor_colors', 1]],
    hi: { seeks: 'Making the house look nice' }, lo: { avoids: 'Decorating' } },
  C1: { trait: 'C', facet: 'Orderliness, Self-Discipline', parts: [['C1.water_rate', 1], ['C1.routine_sim', 1], ['C1.shed_tidy_days', 1]],
    hi: { seeks: 'A steady daily routine' }, lo: { avoids: 'Daily chores' } },
  C2: { trait: 'C', facet: 'Dutifulness', parts: [['C2.tool_return_rate', 1], ['C2.tool_dropoff', -1]],
    hi: { seeks: 'Keeping promises nobody checks' }, lo: { avoids: 'Small rules, like putting tools back' } },
  C3: { trait: 'C', facet: 'Achievement Striving', parts: [['C3.finish_share', 1], ['C3.rot_share', -1]],
    hi: { seeks: 'Finishing jobs' }, lo: { avoids: 'Following through on what they took on' } },
  E1: { trait: 'E', facet: 'Gregariousness', parts: [['clr.village', 1], ['E1.chats', 1, log1p]],
    hi: { seeks: 'Company in the village square' }, lo: { seeks: 'Quiet farm time', avoids: 'The busy square' } },
  E2: { trait: 'E', facet: 'Excitement Seeking', parts: [['E2.festival_min', 1, log1p], ['E2.festival_events', 1]],
    hi: { seeks: 'Festival fun' }, lo: { avoids: 'Lively crowds' } },
  E3: { trait: 'E', facet: 'Assertiveness', parts: [['E3.invites_accepted', 1]],
    hi: { seeks: 'Taking the lead' }, lo: { avoids: 'Leading events' } },
  E4: { trait: 'E', facet: 'Friendliness', parts: [['E4.notes_sent', 1, log1p], ['E4.note_read_min', 1, log1p]],
    hi: { seeks: 'Notes with strangers' }, lo: { avoids: 'Writing to strangers' } },
  A1: { trait: 'A', facet: 'Altruism', parts: [['A1.accept_share', 1], ['A1.hours_given', 1, log1p], ['A1.crops_given', 1, log1p]],
    hi: { seeks: 'Helping neighbors' }, lo: { avoids: 'Taking on requests' } },
  A2: { trait: 'A', facet: 'Cooperation', parts: [['A2.confronted', -1], ['A2.otto_accepted', 1]],
    hi: { seeks: 'Smoothing things over', avoids: 'Confronting the goat\'s owner' }, lo: { seeks: 'Standing their ground', avoids: 'Favors for someone who wronged them' } },
  A3: { trait: 'A', facet: 'Altruism', parts: [['A3.gift_share_mean', 1]],
    hi: { seeks: 'Giving gifts' }, lo: { avoids: 'Giving away coins' } },
  // Neuroticism comes only from reactions to the scripted events.
  N1: { trait: 'N', facet: 'Vulnerability', parts: [['N1.replant_share', -1], ['N1.setback_latency', 1], ['N1.safe_shift', 1]],
    hi: { seeks: 'Playing it safe after setbacks' }, lo: { seeks: 'Bouncing back after setbacks' } },
  N2: { trait: 'N', facet: 'Anxiety', parts: [['N2.forecast_checks', 1], ['N2.protect_min_d5', 1, log1p], ['N2.protect_again', 1, log1p]],
    hi: { seeks: 'Crop protection, checking the forecast' }, lo: { avoids: 'Worrying about the frost' } },
  N3: { trait: 'N', facet: 'Self-Consciousness', parts: [['N3.square_drop', 1], ['N3.bram_drop', 1], ['N3.fence_redo', 1]],
    hi: { avoids: 'The square and Bram after his remarks' }, lo: { seeks: 'Carrying on as usual after criticism' } },
};
export const TRAITS = { O: 'Openness', C: 'Conscientiousness', E: 'Extraversion', A: 'Agreeableness', N: 'Neuroticism' };
// Preregistered profile rules
export const RULES = { agreeShare: 2 / 3, middleBand: 1.0, lineZ: 0.5, minMeasures: 2 };
// Per-day trials used for the days 1-3 vs 5-7 reliability
const DAILY = ['O1', 'O2', 'O3', 'C1', 'E1', 'E4', 'A1'];

const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const mean = (xs) => { const a = xs.filter(finite); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const sdOf = (xs) => { const a = xs.filter(finite), m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : 0; };
const zWith = (v, m, sd) => v.map((x) => (finite(x) ? (sd > 0 ? (x - m) / sd : 0) : null));
const quantile = (xs, q) => { const a = xs.filter(finite).sort((p, r) => p - r); if (!a.length) return null; const i = (a.length - 1) * q, lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };

// centered log-ratio of the time budget, zeros replaced by half a minute
export function clr(time) {
  const xs = CATS.map((c) => Math.max(0.5, time[c] || 0)), logs = xs.map(Math.log), m = mean(logs);
  return Object.fromEntries(CATS.map((c, i) => [c, logs[i] - m]));
}

function residualize(y, X) {
  const rows = y.map((v, i) => [v, ...X.map((c) => c[i])]);
  const ok = rows.map((r) => r.every(finite));
  const data = rows.filter((_, i) => ok[i]);
  const k = X.length + 1;
  if (data.length < k + 3) return y;
  const A = Array.from({ length: k }, () => Array(k).fill(0)); const b = Array(k).fill(0);
  for (const [yy, ...xs] of data) { const r = [1, ...xs]; for (let i = 0; i < k; i++) { b[i] += r[i] * yy; for (let j = 0; j < k; j++) A[i][j] += r[i] * r[j]; } }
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

export function pearson(x, y) {
  const pr = x.map((v, i) => [v, y[i]]).filter(([a, b]) => finite(a) && finite(b));
  if (pr.length < 3) return null;
  const mx = mean(pr.map((p) => p[0])), my = mean(pr.map((p) => p[1]));
  let sxy = 0, sxx = 0, syy = 0;
  for (const [a, b] of pr) { sxy += (a - mx) * (b - my); sxx += (a - mx) ** 2; syy += (b - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

// Lean and confidence for one trait, from its trait score's band and its measures' z-scores.
export function leanOf(band, mz) {
  const zs = mz.filter(finite);
  if (band == null || zs.length < RULES.minMeasures) return { lean: 'unclear', confidence: 'unclear', agree: null };
  const agree = band === 'high' ? zs.filter((z) => z > 0).length / zs.length
    : band === 'low' ? zs.filter((z) => z < 0).length / zs.length
      : zs.filter((z) => Math.abs(z) < RULES.middleBand).length / zs.length;
  const clear = agree >= RULES.agreeShare - 1e-9;
  return { lean: clear ? { high: 'leans high', low: 'leans low', middle: 'middle' }[band] : 'unclear', confidence: clear ? 'clear' : 'unclear', band, agree };
}

export function scoreSample(sessions, { covariates = null, norms = null } = {}) {
  const ind = sessions.map((s) => { const i = computeIndicators(s.events); i.clr = clr(i.time); return i; });
  const n = ind.length;
  const covCols = covariates ? Object.keys(covariates.columns) : [];
  const covs = covCols.map((c) => sessions.map((s) => covariates.columns[c][s.participant?.pid] ?? null));
  const saved = { components: {}, measures: {}, traits: {} };
  const comp = {}, measureScores = {};
  for (const [id, m] of Object.entries(MEASURES)) {
    const zs = m.parts.map(([p, sign, tf]) => {
      let v = ind.map((i) => { const x = get(i, p); return tf ? tf(x) : x; });
      if (covs.length && !norms) v = residualize(v, covs);
      const st = norms?.components[p] || { mean: mean(v), sd: sdOf(v) };
      saved.components[p] = st;
      const z = zWith(v, st.mean, st.sd).map((x) => (x == null ? null : x * sign));
      comp[p] = z;
      return z;
    });
    const raw = Array.from({ length: n }, (_, k) => mean(zs.map((c) => c[k])));
    const st = norms?.measures[id] || { mean: mean(raw), sd: sdOf(raw) };
    saved.measures[id] = st;
    measureScores[id] = zWith(raw, st.mean, st.sd);
  }
  const traitScores = {}, profiles = Array.from({ length: n }, () => ({}));
  for (const t of Object.keys(TRAITS)) {
    const ids = Object.keys(MEASURES).filter((id) => MEASURES[id].trait === t);
    traitScores[t] = Array.from({ length: n }, (_, k) => mean(ids.map((id) => measureScores[id][k])));
    const cut = norms?.traits[t] || { low: quantile(traitScores[t], 1 / 3), high: quantile(traitScores[t], 2 / 3) };
    saved.traits[t] = cut;
    for (let k = 0; k < n; k++) {
      const s = traitScores[t][k];
      const band = !finite(s) ? null : s < cut.low ? 'low' : s > cut.high ? 'high' : 'middle';
      const mz = ids.map((id) => measureScores[id][k]);
      const seeks = [], avoids = [];
      ids.forEach((id, j) => {
        const z = mz[j]; if (!finite(z) || Math.abs(z) < RULES.lineZ) return;
        const lines = z > 0 ? MEASURES[id].hi : MEASURES[id].lo;
        if (lines.seeks) seeks.push(lines.seeks); if (lines.avoids) avoids.push(lines.avoids);
      });
      profiles[k][t] = { score: s, ...leanOf(band, mz), seeks: seeks.length ? seeks : ['Nothing notable'], avoids: avoids.length ? avoids : ['Nothing notable'] };
    }
  }
  // reliability: days 1-3 vs days 5-7
  const reliability = {};
  for (const id of DAILY) {
    const tr = ind.map((i) => i.trials[id] || []);
    const late = id === 'E1' ? [3, 6] : [4, 7];
    const r = pearson(tr.map((t) => mean(t.slice(0, 3))), tr.map((t) => mean(t.slice(...late))));
    reliability[id] = { r_halves: r, spearman_brown: finite(r) && r > 0 ? (2 * r) / (1 + r) : null };
  }
  return { ind, comp, measureScores, traitScores, profiles, reliability, norms: saved };
}

// Validation against the questionnaire (pilot only).
export function validate(sessions, res, ipip) {
  const out = { n: 0, direction: {}, mtmm: {}, measures: {} };
  const q = (t) => sessions.map((s) => ipip[s.participant?.pid]?.[t] ?? null);
  for (const t of Object.keys(TRAITS)) {
    const qs = q(t); const lo = quantile(qs, 1 / 3), hi = quantile(qs, 2 / 3);
    const qBand = qs.map((x) => (!finite(x) ? null : x < lo ? 'low' : x > hi ? 'high' : 'middle'));
    let hit = 0, judged = 0, opp = 0, extreme = 0;
    res.profiles.forEach((p, k) => {
      const g = p[t]; if (!qBand[k] || g.confidence !== 'clear') return;
      judged++; if (g.band === qBand[k]) hit++;
      if (g.band !== 'middle') { extreme++; if ((g.band === 'high' && qBand[k] === 'low') || (g.band === 'low' && qBand[k] === 'high')) opp++; }
    });
    out.direction[t] = { clearProfiles: judged, hitRate: judged ? hit / judged : null, chance: 1 / 3, oppositeLeanRate: extreme ? opp / extreme : null };
    out.mtmm[t] = Object.fromEntries(Object.keys(TRAITS).map((u) => [u, pearson(res.traitScores[t], q(u))]));
  }
  for (const id of Object.keys(MEASURES)) out.measures[id] = Object.fromEntries(Object.keys(TRAITS).map((u) => [u, pearson(res.measureScores[id], q(u))]));
  out.n = sessions.filter((s) => ipip[s.participant?.pid]).length;
  return out;
}

// ---------------------------------------------------------------------------
function readCsv(file) {
  const [head, ...lines] = readFileSync(file, 'utf8').trim().split(/\r?\n/).map((l) => l.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
  const pi = head.findIndex((h) => /^(pid|participant|PROLIFIC_PID)$/i.test(h));
  if (pi < 0) throw new Error(`${file}: needs a pid column`);
  const rows = {}; for (const l of lines) rows[l[pi]] = Object.fromEntries(head.map((h, i) => [h, i === pi ? l[i] : l[i] === '' ? null : Number(l[i])]));
  return { head: head.filter((_, i) => i !== pi), rows };
}
function loadSessions(dir) {
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.join(dir, f)).filter((f) => statSync(f).isFile())
    .map((f) => { try { return { file: path.basename(f), ...JSON.parse(readFileSync(f, 'utf8')) }; } catch { return null; } })
    .filter((s) => s && Array.isArray(s.events) && !s.partial && s.indicators);
}
const cell = (v) => (v == null ? '' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4)) : `"${String(v).replace(/"/g, '""')}"`);
const f2 = (x) => (finite(x) ? x.toFixed(2) : 'n/a');

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
  const covFile = opt('--covariates'), ipipFile = opt('--ipip'), normsFile = opt('--norms');
  const [dir, prefix = 'hollowbrook'] = args;
  if (!dir) { console.error('usage: node hollowbrook/analysis/profile.mjs <folder> [out-prefix] [--covariates cov.csv] [--ipip ipip.csv] [--norms norms.json]'); process.exit(1); }
  const sessions = loadSessions(dir);
  if (sessions.length < 3 && !normsFile) console.warn(`Only ${sessions.length} complete session(s): sample thirds need a sample (or pass --norms).`);
  let covariates = null;
  if (covFile) { const c = readCsv(covFile); covariates = { columns: Object.fromEntries(c.head.map((h) => [h, Object.fromEntries(Object.entries(c.rows).map(([pid, r]) => [pid, r[h]]))])) }; }
  const norms = normsFile ? JSON.parse(readFileSync(normsFile, 'utf8')) : null;
  const res = scoreSample(sessions, { covariates, norms });
  const ids = Object.keys(MEASURES), T = Object.keys(TRAITS);
  const rawCols = [...new Set(ids.flatMap((id) => MEASURES[id].parts.map(([p]) => p)))];
  const header = ['file', 'sessionId', 'pid', 'enjoyment', 'fatigue', ...CATS.map((c) => `min_${c}`), ...rawCols, ...ids.map((m) => `z_${m}`), ...T.flatMap((t) => [`trait_${t}`, `lean_${t}`, `conf_${t}`])];
  const rows = sessions.map((s, k) => [s.file, s.sessionId, s.participant?.pid, res.ind[k].quality.enjoyment, res.ind[k].quality.fatigue,
    ...CATS.map((c) => res.ind[k].time[c]), ...rawCols.map((p) => get(res.ind[k], p)), ...ids.map((m) => res.measureScores[m][k]),
    ...T.flatMap((t) => [res.traitScores[t][k], res.profiles[k][t].lean, res.profiles[k][t].confidence])]);
  writeFileSync(`${prefix}-scores.csv`, [header.join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n') + '\n');
  const md = ['# Hollowbrook tendency profiles', '', 'Research use only. Lean = third of the pilot sample; unclear = the trait\'s measures disagree.', ''];
  sessions.forEach((s, k) => {
    md.push(`## ${s.participant?.pid || s.sessionId}`, '', '| Trait | Lean | Confidence | Seeks | Avoids |', '|---|---|---|---|---|');
    for (const t of T) { const p = res.profiles[k][t]; md.push(`| ${TRAITS[t]} | ${p.lean} | ${p.confidence} | ${p.seeks.join(', ')} | ${p.avoids.join(', ')} |`); }
    md.push('');
  });
  writeFileSync(`${prefix}-profiles.md`, md.join('\n'));
  if (!normsFile) writeFileSync(`${prefix}-norms.json`, JSON.stringify({ version: 1, n: sessions.length, rules: RULES, ...res.norms }, null, 1));
  console.log(`Scored ${sessions.length} sessions -> ${prefix}-scores.csv, ${prefix}-profiles.md${normsFile ? '' : `, ${prefix}-norms.json`}\n`);
  console.log('Reliability, days 1-3 vs days 5-7:');
  for (const [k, v] of Object.entries(res.reliability)) console.log(`  ${k}  r=${f2(v.r_halves)}  Spearman-Brown=${f2(v.spearman_brown)}`);
  console.log('\nClear profiles per trait:');
  for (const t of T) console.log(`  ${t}  ${res.profiles.filter((p) => p[t].confidence === 'clear').length}/${sessions.length}`);
  if (ipipFile) {
    const ipip = readCsv(ipipFile).rows;
    const v = validate(sessions, res, ipip);
    console.log(`\nValidation against the questionnaire (n = ${v.n}):`);
    for (const t of T) { const d = v.direction[t]; console.log(`  ${t}  clear=${d.clearProfiles}  hit rate=${f2(d.hitRate)} (chance .33)  opposite-lean=${f2(d.oppositeLeanRate)}`); }
    console.log('\nMultitrait-multimethod (rows: game traits, cols: questionnaire):');
    console.log('       ' + T.map((t) => t.padStart(6)).join(''));
    for (const t of T) console.log(`  ${t}    ` + T.map((u) => (t === u ? `[${f2(v.mtmm[t][u])}]` : ` ${f2(v.mtmm[t][u])} `).padStart(6)).join(''));
    console.log('\nMeasures vs questionnaire domains:');
    for (const id of ids) console.log(`  ${id} (${MEASURES[id].trait})  ` + T.map((u) => `${u}=${f2(v.measures[id][u])}`).join('  '));
    writeFileSync(`${prefix}-validation.json`, JSON.stringify(v, null, 1));
  }
}
