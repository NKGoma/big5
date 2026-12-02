// Every tunable number for Hollowbrook. The week, its scripted events and the
// map are the same for every player.

const params = new URLSearchParams(location.search);
const SCALE = Math.max(0.01, parseFloat(params.get('scale') || '1'));

export const CONFIG = {
  version: '0.1.0-pilot',
  scale: SCALE,                        // shrinks real time per in-game minute (testing only)
  testMode: params.get('test') === '1',
  bot: params.has('bot') ? Number(params.get('bot')) || 1 : 0, // built-in autopilot (testing only)

  // --- Data ------------------------------------------------------------------
  dataEndpoint: params.get('endpoint') || '',  // POST session JSON here
  mailUrl: params.get('mail') || 'data/mail.json', // real gifts and notes from earlier players
  completionUrl: params.get('next') || '',     // e.g. the IPIP-NEO-120 survey

  // --- Time --------------------------------------------------------------------
  // A day is 10 hours (08:00-18:00) of in-game minutes. Everything, including
  // walking and reading, runs on this one clock.
  days: 7,
  dayMinutes: 600,
  msPerMinute: 300 * SCALE,            // 10 h = 180 s real at scale 1
  walkPxPerMinute: 27,                 // crossing the valley takes ~30 min

  // --- Gifts to real players (A3) --------------------------------------------
  // On days 1, 4 and 7 the post office gives a fixed gift purse. What is not
  // sent is kept. Sent coins go to a real player in the study.
  giftPurse: 20,
  giftDays: [1, 4, 7],

  // --- Action costs (in-game minutes) ------------------------------------------
  cost: {
    plant: 15, water: 10, waterByHand: 20, harvest: 10, clearDebris: 20, cover: 15,
    mendFence: 20, tidyShed: 20, tools: 2, ship: 0,
    pickUp: 10, gatherSeeds: 20, ruinRoom: 30,
    recipe: 30, buyDecor: 5, placeDecor: 5, forecast: 5,
    chat: 15, festivalEvent: 30, organize: 120,
    note: 5, fixCan: 30,
  },

  // --- Crops -----------------------------------------------------------------
  // Unwatered crops still grow, at half speed. Nothing can die from neglect;
  // only ripe crops left for 2 days spoil (C3 "crops left to rot").
  crops: {
    turnip:   { name: 'Turnip', plural: 'turnips',   seed: 'turnip_seed',   days: 2, sell: 12, hardy: true,  seedCost: 4 },
    sunberry: { name: 'Sunberry', plural: 'sunberries', seed: 'sunberry_seed', days: 3, sell: 18, hardy: false, seedCost: 6 },
    moonbean: { name: 'Moonbean', plural: 'moonbeans', seed: 'rare_seed',     days: 3, sell: 22, hardy: false, seedCost: 0 },
  },
  rotAfterDays: 2,
  plots: 6,
  fenceSegments: 8,

  // --- Payoffs, tuned so no place is the money-maker (~10 coins per hour) ------
  pay: {
    oddity: 8,             // per odd object found (sold at the shipping bin)
    chatGiftEvery: 3,      // a villager gives a thank-you gift every 3 chats
    chatGift: 10,
    helpPerHour: 9,        // villager thank-you for hour jobs
    cropJobThanks: 14,     // for crop jobs (2 crops are worth ~24-36: helping costs)
    organizeThanks: 18,    // for running a village event (2 h)
    festivalPrize: 6,      // per festival event joined
    recipeBonus: 14,       // a dish sells for its ingredients plus this
    confrontPayment: 10,   // Otto pays if confronted
  },
  startCoins: 30,

  // --- The week plan (minute 0 = 08:00) ----------------------------------------
  // Timed events pause the clock while their message is shown.
  timed: [
    { day: 2, at: 120, id: 'crows' },      // 10:00 crows eat seeds (N1)
    { day: 4, at: 240, id: 'goat' },       // 12:00 Otto's goat eats a plot (A2)
    { day: 6, at: 120, id: 'can_breaks' }, // 10:00 the watering can breaks (N1)
  ],
  organizeDays: [2, 4, 6],               // E3 invitations (day 6 = run the festival)
  ottoFavorDays: [5, 6],                 // A2
  stormNight: 2,                         // between day 2 and 3 (N1)
  frostWarningDay: 5,                    // N2; the frost never comes
  criticismDay: 4,                       // N3
  festivalDay: 7,                        // E2
};

export const minuteToClock = (m) => {
  const h = 8 + Math.floor(m / 60), mm = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
};
export const DAY_NAMES = ['', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] // day 7 = the Friday festival;
