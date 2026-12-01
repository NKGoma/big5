// Story content. None of it changes scores or what happens next.

// O1 mystery boxes: odd facts and strange pictures. Never useful for play.
export const MYSTERY = [
  { id: 'm1', kind: 'fact', title: 'An odd fact', text: 'Octopuses have three hearts. Two pump blood to the gills, one to the rest of the body.' },
  { id: 'm2', kind: 'picture', title: 'A strange picture', text: 'A sketch of a fish carrying its own lantern through the deep.', svg: 'anglerfish' },
  { id: 'm3', kind: 'fact', title: 'An odd fact', text: 'Wombats leave cube-shaped droppings, and nobody fully agreed on why until 2018.' },
  { id: 'm4', kind: 'fact', title: 'An odd fact', text: 'A group of flamingos is called a flamboyance.' },
  { id: 'm5', kind: 'picture', title: 'A strange picture', text: 'A spiral staircase that seems to climb back into itself.', svg: 'spiral' },
  { id: 'm6', kind: 'fact', title: 'An odd fact', text: 'Bananas count as berries to a botanist. Strawberries do not.' },
  { id: 'm7', kind: 'fact', title: 'An odd fact', text: 'One kind of jellyfish can turn itself back into its young form when it is hurt or starving.' },
];

// O2 fog sights.
export const SIGHTS = [
  { id: 's1', name: 'The broken watchtower', text: 'Half a tower leans over the gorge. Swallows nest in the arrow slits.', icon: 'tower' },
  { id: 's2', name: 'A ring of standing stones', text: 'Nine grey stones, each with a different animal scratched into it.', icon: 'stones' },
  { id: 's3', name: 'Glass-winged moths', text: 'A cloud of moths with see-through wings, catching the light like rain.', icon: 'moth' },
  { id: 's4', name: 'The hidden waterfall', text: 'A thin waterfall drops into a pool so clear you can count the pebbles.', icon: 'falls' },
  { id: 's5', name: 'The lantern tree', text: 'Someone has hung a hundred paper lanterns in an old oak. Nobody knows who.', icon: 'tree' },
  { id: 's6', name: 'A sleeping stone giant', text: 'A hill shaped like a giant asleep on its side, moss for a beard.', icon: 'giant' },
  { id: 's7', name: 'The old observatory', text: 'A copper dome, green with age, its telescope still pointing at one star.', icon: 'dome' },
  { id: 's8', name: 'Heron marsh', text: 'Forty herons stand perfectly still in the reeds, all facing the same way.', icon: 'heron' },
];

// E1 campfire travelers. Lines are pure conversation: no hints, no rewards.
export const CAMPFIRE = [
  { id: 'mara', name: 'Mara', role: 'a mapmaker', color: '#c9844a', lines: [
    'Evening! I\'m Mara. I draw maps of places that keep changing.',
    'This valley moves its rivers every spring, I swear it.',
    'My favourite map is one of my grandmother\'s kitchen. Very detailed.',
    'Anyway. It\'s nice to talk to someone who isn\'t a mule.',
  ] },
  { id: 'tobin', name: 'Old Tobin', role: 'a retired ferryman', color: '#7a8fa8', lines: [
    'Sit, sit. Tobin\'s the name. Forty years on the river.',
    'Saw a fish once as long as my boat. Or my boat was short.',
    'People talk more on a ferry than anywhere. Nowhere to go, you see.',
    'You\'ve got a good face for listening. Rare, that.',
  ] },
  { id: 'ilse', name: 'Ilse', role: 'a beekeeper', color: '#d4b13f', lines: [
    'Hello! Ilse. Mind the jar, it\'s my best honey.',
    'Bees dance to tell each other where the flowers are. Little show-offs.',
    'I sing to my hives. They don\'t seem to mind.',
    'Come by the hill farm someday. I\'ll show you the queen.',
  ] },
  { id: 'fen', name: 'Fen', role: 'a travelling juggler', color: '#9b6bb3', lines: [
    'Ho! Fen, juggler of the roads. Three balls, sometimes four.',
    'The trick is to stop looking at your hands.',
    'I once juggled for a duke. He fell asleep. Best review I ever got.',
    'Here, catch! ...Never mind, I\'ll keep that one.',
  ] },
];

// A2 travelers in trouble (one per run).
export const TRAVELERS = {
  1: { name: 'Wenna', text: 'Bandits took my purse and my mule. I\'ve nothing left to get home with. Could you spare anything?' },
  2: { name: 'Hob', text: 'They jumped me on the ridge and took the lot. I\'ve two kids waiting at home. Anything helps.' },
  3: { name: 'Sefa', text: 'Robbed, right by the bridge. They even took my boots. Can you help at all?' },
};

// E2 bonus board posters.
export const POSTERS = [
  { from: 'Miller Agna', story: 'The mill wheel jammed again. Flour sacks everywhere.' },
  { from: 'Brother Cael', story: 'The chapel bell needs carrying back up the tower.' },
  { from: 'Widow Ross', story: 'Firewood for the winter, before the frost comes.' },
  { from: 'Smith Doran', story: 'Iron bars for the new bridge. Heavy, but it pays.' },
  { from: 'Teacher Lune', story: 'Slates and benches for the new schoolroom.' },
  { from: 'Innkeeper Bree', story: 'Barrels to the cellar before the fair.' },
];

// Pip's lines. A1 consequence: wording depends on loot split, nothing else.
export function pipLootLine(shareGiven) {
  if (shareGiven < 0.15) return 'Last time you kept the lot. Bit cold out here, isn\'t it?';
  if (shareGiven < 0.4) return 'You gave me a bit of the loot last time. I\'ve still got it somewhere.';
  return 'You shared fair and square last time. I\'ve been telling everyone.';
}

export const PIP = {
  intro: 'Hi! I\'m Pip. I ride along, carry the map, and talk too much.',
  storm: 'Wild weather today.', // N1: same line for everyone, no reassurance
  theft: 'Pip snatches a crate off the cart and bolts into the fog.',
  apology: 'Pip is back, looking at the ground. "I\'m sorry about the crate. I did a stupid thing. Can we work together again?"',
  teamUp: 'Pip: "Team up on this one? I\'ll help carry, and you decide how much of the pay I get."',
  teamUpRide: 'Pip hums along the road.',
  idle: ['Fog\'s thick today.', 'I can smell rain. Or cheese.', 'Left at the big rock. Or right. One of those.', 'Nice day for a delivery.'],
};

export const THANK_YOU = 'A note on the door: "Thank you, courier!"'; // C1: same for all

// Small inline SVG drawings for the sketchbook and cards.
export function drawing(name) {
  const s = (inner) => `<svg viewBox="0 0 120 80" class="drawing" aria-hidden="true">${inner}</svg>`;
  switch (name) {
    case 'anglerfish': return s('<ellipse cx="60" cy="48" rx="30" ry="18" fill="none" stroke="currentColor" stroke-width="2"/><path d="M45 38 Q50 10 80 14" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="82" cy="15" r="5" fill="#f2c14e"/><circle cx="72" cy="44" r="3" fill="currentColor"/><path d="M30 48 L14 36 L14 60 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M78 54 L88 52 L80 58 L90 58" fill="none" stroke="currentColor" stroke-width="1.5"/>');
    case 'spiral': return s('<path d="M60 40 m0 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0 a20 20 0 1 1 40 0 a24 24 0 1 1 -48 0" fill="none" stroke="currentColor" stroke-width="2"/>');
    case 'tower': return s('<path d="M48 75 L50 20 L60 12 L64 22 L70 18 L72 75 Z" fill="none" stroke="currentColor" stroke-width="2"/><rect x="56" y="34" width="6" height="10" fill="currentColor"/>');
    case 'stones': return s([20, 36, 52, 68, 84, 100].map((x, i) => `<rect x="${x - 4}" y="${40 + (i % 2) * 6}" width="9" height="${26 - (i % 3) * 4}" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>`).join(''));
    case 'moth': return s('<ellipse cx="60" cy="42" rx="3" ry="14" fill="currentColor"/><path d="M60 36 Q30 10 26 40 Q34 54 60 44" fill="none" stroke="currentColor" stroke-width="2"/><path d="M60 36 Q90 10 94 40 Q86 54 60 44" fill="none" stroke="currentColor" stroke-width="2"/>');
    case 'falls': return s('<path d="M30 10 L50 10 L50 50 M70 10 L90 10 M70 10 L70 50" fill="none" stroke="currentColor" stroke-width="2"/><path d="M54 10 L54 60 M60 10 L60 62 M66 10 L66 60" stroke="#6fa8dc" stroke-width="2"/><ellipse cx="60" cy="66" rx="30" ry="7" fill="none" stroke="#6fa8dc" stroke-width="2"/>');
    case 'tree': return s('<path d="M60 76 L60 40" stroke="currentColor" stroke-width="3"/><circle cx="60" cy="32" r="24" fill="none" stroke="currentColor" stroke-width="2"/>' + [[48, 26], [66, 22], [56, 40], [74, 36], [44, 38]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#f2c14e"/>`).join(''));
    case 'giant': return s('<path d="M10 70 Q30 30 60 36 Q90 40 110 70 Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="40" cy="46" r="2" fill="currentColor"/><path d="M30 56 Q40 66 50 56" fill="none" stroke="#6aa84f" stroke-width="3"/>');
    case 'dome': return s('<path d="M30 66 L30 46 A30 30 0 0 1 90 46 L90 66 Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M60 30 L84 12" stroke="currentColor" stroke-width="3"/><circle cx="100" cy="8" r="2" fill="#f2c14e"/>');
    case 'heron': return s('<path d="M60 70 L60 50 M56 70 L60 50 Q40 46 58 30 Q62 24 58 18 L72 20" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 72 Q60 66 100 72" stroke="#6aa84f" stroke-width="2" fill="none"/>');
    default: return s('');
  }
}
