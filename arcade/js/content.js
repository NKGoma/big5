// Story and flavour content. None of it changes scores.

// O1 secret rooms: a strange sight and an odd fact each. No coins.
export const ROOMS = [
  { id: 'r1', sight: 'clock', title: 'The backwards clock room', fact: 'Some early clocks had only an hour hand. Minute hands only became common in the late 1600s.' },
  { id: 'r2', sight: 'jelly', title: 'The jellyfish jar', fact: 'One kind of jellyfish can turn itself back into its young form when it is hurt or starving.' },
  { id: 'r3', sight: 'cube', title: 'The room of cubes', fact: 'Wombats leave cube-shaped droppings. Their intestines shape them that way.' },
  { id: 'r4', sight: 'eye', title: 'The painted eye', fact: 'An octopus has three hearts and blue blood.' },
];

// O3 power-up offers: equal strength, only look and feel differ.
// world: the world the power-up is used in. from/to are skins.
export const OFFERS = [
  { id: 'o1', world: 1, kind: 'shield', from: 'Bubble Shield', to: 'Leaf Shield', note: 'Blocks one hit, same as now.' },
  { id: 'o2', world: 1, kind: 'hat', from: 'Red Cap', to: 'Star Hat', note: 'Just a new look.' },
  { id: 'o3', world: 2, kind: 'skin', from: 'Green Scales', to: 'Ember Scales', note: 'Just a new look.' },
  { id: 'o4', world: 2, kind: 'bank', from: 'Bell Bank', to: 'Gong Bank', note: 'Banks the same, sounds different.' },
  { id: 'o5', world: 3, kind: 'power', from: 'Sun Seed', to: 'Moon Seed', note: 'Scares chasers for the same time.' },
  { id: 'o6', world: 3, kind: 'lantern', from: 'Oil Lantern', to: 'Firefly Jar', note: 'Same light, new glow.' },
];

// E1 cheer wall: preset cheers only (no free text).
export const CHEER_PRESETS = [
  'Good luck in the tower!',
  'You can do it!',
  'Watch out for the hounds!',
  'Bank early, bank often!',
  'Say hi to Pip for me!',
  'Have fun out there!',
];

export const PIP = {
  meet: 'Hi! I\'m Pip. I\'ll tag along to the tower. Your friend is waiting at the top!',
  stuck: 'Help! I\'m stuck!',
  freed: 'Thanks!',
  farmer: 'Farmer Joss: "My sheep wander off. Please close the gates behind you. Just bump the switch above each gate."',
};
