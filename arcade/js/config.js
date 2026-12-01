// Every tunable number for Arcade Trio. Fixed for every player: same order,
// same levels, same scripted events.

const params = new URLSearchParams(location.search);
const SCALE = Math.max(0.05, parseFloat(params.get('scale') || '1'));

export const CONFIG = {
  version: '0.1.0-pilot',
  scale: SCALE,                       // shrinks durations (testing only)
  testMode: params.get('test') === '1',
  warp: Math.max(1, parseFloat(params.get('warp') || '1')), // speeds up simulation (testing only)
  bot: params.has('bot') ? Number(params.get('bot')) || 1 : 0, // built-in autopilot (testing only)

  // --- Money and real recipients ------------------------------------------
  currency: '£',
  pointsPerPenny: 20,                 // 2000 points = £1.00
  coinPouch: 20,                      // A3: coins to split at each sharing point
  coinValue: 10,                      // points per coin (also for shared coins)

  // --- Data ----------------------------------------------------------------
  dataEndpoint: params.get('endpoint') || '',   // POST session JSON here
  cheersUrl: params.get('cheers') || 'data/cheers.json', // real cheers from earlier players
  completionUrl: params.get('next') || '',      // e.g. the IPIP-NEO-120 survey

  // --- Shared timing -------------------------------------------------------
  warmupMs: 20000,
  afterSetbackWindowMs: 10000,        // N3 outburst window

  // --- World 1: platformer -------------------------------------------------
  w1: {
    lives: 5,
    runSpeed: 230, jumpVel: 560, gravity: 1500,
    // C1: coin bonus vs time bonus per section. Tuned so collecting every
    // coin (~+12 s per section in playtests) and sprinting score about the same.
    coinPoints: 25,
    timeBonusPerSec: 25,
    parSeconds: [38, 38, 40],
    pipFreeMs: 3000,                  // A1 cost
    capMs: 300000,                    // hard cap; Pip shows a shortcut after this
  },

  // --- World 2: snake ------------------------------------------------------
  w2: {
    durationMs: 160000,               // after the warm-up
    tickMs: 120,
    cols: 30, rows: 16,
    targetScore: 60,
    pointsPerBankedCell: 1,
    // scripted events (ms after the warm-up)
    contested: [12000, 30000, 70000, 95000, 120000], // 5 contested foods
    theftAt: 50000,                   // after contested #2
    nearMiss: [40000, 108000],
    rockfallAt: 82000,
  },

  // --- World 3: maze -------------------------------------------------------
  w3: {
    roundMs: 50000,
    roundGoal: 36,                    // dots needed to clear a round
    lives: 3,
    speed: 5.2,                       // cells per second
    chaserSpeed: 4.1,
    lantern: 3.6,                     // visible radius in cells
    lunges: [{ round: 0, at: 18000 }, { round: 1, at: 22000 }],
    hiddenChaser: { round: 2, at: 20000 },
  },

  seed: 20261201,
};

export const scaled = (ms) => Math.round(ms * CONFIG.scale);
