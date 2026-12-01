// All tunable parameters in one place. Everything here is fixed for every
// player (same order, same content, same scripted events) so that score
// differences reflect the person, not the build.

const params = new URLSearchParams(location.search);

// ?scale=0.1 shrinks every duration (runs, costs, animations). Testing only.
const SCALE = Math.max(0.01, parseFloat(params.get('scale') || '1'));

export const CONFIG = {
  version: '0.1.0-pilot',
  scale: SCALE,
  testMode: params.get('test') === '1',

  // --- Money ---------------------------------------------------------------
  // Points convert to a real bonus. Pip's share and help given to travelers
  // are paid to another randomly chosen participant. The researcher must
  // actually pay these transfers; the in-game text says so truthfully.
  currency: '£',
  pointsPerCurrencyUnit: 200, // 200 points = £1.00
  maxBonusText: 'up to about £1.50',

  // --- Data ----------------------------------------------------------------
  // If set, the session JSON is POSTed here at the end of the game.
  dataEndpoint: params.get('endpoint') || '',
  // Where to send the player after the debrief (e.g. a Prolific completion
  // URL or the pilot's BFI-2 survey). {pid} and {session} are substituted.
  completionUrl: params.get('next') || '',

  // --- Timing (ms, before scaling) ------------------------------------------
  runDurations: { 1: 180000, 2: 210000, 3: 150000 },
  campfireMaxMs: 120000,
  travelMs: 2000,
  stampCheckMs: 1000, // C2 cost
  boxOpenMs: 3000,    // O1 cost
  scoutMs: 2000,      // O2 cost per scouted patch
  helpMs: 4000,       // A2 time cost when helping

  // --- Points --------------------------------------------------------------
  deliveryPay: 10,
  peekCost: 3,                 // N2
  travelerHelpOptions: [0, 3, 6, 10], // A2 points given (0 = don't help)
  lootPiles: [12, 20, 16],     // A1, points per pile
  theftLoss: 10,               // A3 betrayal
  teamUpShareOptions: [0, 2, 4, 6, 8, 10], // A3 points of the delivery pay to Pip

  // --- Bonus board (E2) ----------------------------------------------------
  easyPay: 3,
  easyTaps: 8,
  hardTaps: 30,
  hardPays: [6, 12, 4, 14, 8, 10], // fixed order for everyone

  // --- Scripted events, by delivery index within each run (0-based) --------
  // If a player is too slow to reach an index, the remaining scored events
  // are offered after the run ends, so everyone gets the same count.
  events: {
    1: { box: [1, 3, 5, 7], traveler: [4] },
    2: { box: [0, 5, 8], peek: [1, 3, 7, 9], storm: [2, 6], traveler: [4], theftAfter: 7 },
    3: { traveler: [1], teamUp: [2, 5, 8], storm: [4] },
  },

  // Fixed seed so every player gets the same crate sequence.
  seed: 20261201,
};

export const scaled = (ms) => Math.round(ms * CONFIG.scale);
