// Text and fixed content: villagers, books, recipes, requests, the woods.
// The same for every player.

export const VILLAGERS = {
  mara:   { name: 'Mara',   role: 'your neighbor',        color: '#d9774b' },
  bram:   { name: 'Bram',   role: 'a farmer with opinions', color: '#7a5c3a' },
  otto:   { name: 'Otto',   role: 'the goat keeper',      color: '#6b8f4e' },
  juniper:{ name: 'Juniper',role: 'the librarian',        color: '#7b6fc4' },
  wren:   { name: 'Wren',   role: 'the mayor',            color: '#c4a03a' },
  pia:    { name: 'Pia',    role: 'a kid with a kite',    color: '#e0679a' },
  hal:    { name: 'Hal',    role: 'the carpenter',        color: '#4f7fa8' },
};
// Who stands in the square (Mara joins after day 1).
export const SQUARE_PEOPLE = ['bram', 'otto', 'wren', 'pia', 'hal', 'mara'];

// Chat lines cycle per villager. Talking pays only a small thank-you gift now
// and then, about as much per hour as any other activity.
export const CHATS = {
  mara: ['"The soil here likes patience. So do I."', '"My grandmother farmed your plot. She talked to her turnips."', '"If you need anything, I\'m usually by the fountain after lunch."', '"Have you been up to the woods yet? Odd things turn up there."'],
  bram: ['"Hmph. Weather\'s turning."', '"I\'ve farmed here forty years. Nobody asks me how."', '"The festival\'s too loud, if you ask me. Which nobody does."', '"Your rows are... fine. I suppose."'],
  otto: ['"Clover is the best goat in the valley. Don\'t tell the other goats."', '"Goats eat anything. Anything at all."', '"I make cheese. Mostly I make goats happy."', '"Have you tried scratching a goat behind the ears? Life-changing."'],
  juniper: ['"The library has a book about the ruin. Nobody reads it."', '"Every recipe in Hollowbrook started as an accident."', '"I\'m cataloguing moss. It takes longer than you\'d think."', '"Some say the woods move at night. I say they\'re just trees."'],
  wren: ['"Hollowbrook runs on volunteers and pie."', '"The Friday festival is the best day of the year!"', '"A village is just a lot of neighbors agreeing to be neighbors."', '"Let me know if you ever want to run something. We\'re always short of hands."'],
  pia: ['"Do you want to see my kite? It only crashed twice today."', '"I found a frog that looks like a potato."', '"Are you the new farmer? Do you have a dog? You should get a dog."', '"I\'m going to win the sack race this year."'],
  hal: ['"Measure twice, cut once, apologize three times."', '"Good fence makes good neighbors. Bad fence makes goats."', '"I built the fountain. It leaks, but artistically."', '"Wood\'s like people. Sand it gently."'],
};

// Lore books (O2). Reading pays nothing directly; each book also unlocks a recipe.
export const BOOKS = [
  { id: 'founding', title: 'The Founding of Hollowbrook', unlocks: 'turnip_stew', pages: [
    'Hollowbrook was founded by three families who got lost on the way to somewhere else and liked the view.',
    'They named the brook "Hollow" because it sang when the wind blew across it. It still does, on quiet evenings.',
    'The first harvest was turnips. The second was also turnips. The third year, someone brought sunberry seeds, and there was a festival.'] },
  { id: 'ruin', title: 'The Ruin at the Wood\'s Edge', unlocks: 'moon_pie', pages: [
    'No one remembers who built the ruin. Its stones are carved with spirals that match no local language.',
    'Some say it appears only when the valley needs a newcomer. Juniper says that is nonsense, and also that she wrote this book.',
    'Travelers who explored its rooms reported a warm wind, the smell of bread, and a door that was never there twice.'] },
  { id: 'moss', title: 'A Field Guide to Valley Moss', unlocks: 'forest_salad', pages: [
    'There are fourteen kinds of moss in the valley. Eleven are green. Two are greener. One hums.',
    'The humming moss grows only near the old oak glade. It is harmless, though it does not like being sat on.',
    'Moss can tell you which way is north, which way water runs, and, if you listen closely, very little else.'] },
  { id: 'weather', title: 'Reading the Sky', unlocks: 'sunberry_jam', pages: [
    'A ring around the moon means rain. A ring around the sun means a ring around the sun.',
    'Frost in the valley comes rarely, and the barometer at every farmhouse gives a fair warning.',
    'Storms roll in from the western ridge. Hardy crops like turnips shrug them off; delicate ones do not.'] },
  { id: 'songs', title: 'Songs of the Harvest', unlocks: 'harvest_bread', pages: [
    'Oh the turnip is round and the turnip is white, and the turnip will keep you through winter\'s long night.',
    'The festival dance has seven steps. The eighth step is falling over, and it is traditional.',
    'Lanterns are released at the festival\'s end, one for each friend made that year.'] },
  { id: 'goats', title: 'On the Keeping of Goats', unlocks: null, pages: [
    'A goat will eat your garden, your hat and your patience, in that order.',
    'Goats are escape artists. No gate has yet been built that a determined goat cannot squeeze under.',
    'Despite this, the people of Hollowbrook love their goats, and the goats tolerate them.'] },
];

// Recipes (O2). Trying one costs 30 min and ingredients; the dish sells for
// the ingredients' value plus a small bonus.
export const RECIPES = {
  turnip_stew:   { name: 'Turnip stew',    needs: { turnip: 2 } },
  sunberry_jam:  { name: 'Sunberry jam',   needs: { sunberry: 2 } },
  forest_salad:  { name: 'Forest salad',   needs: { turnip: 1, oddity: 1 } },
  moon_pie:      { name: 'Moon pie',       needs: { moonbean: 1, sunberry: 1 } },
  harvest_bread: { name: 'Harvest bread',  needs: { turnip: 1, sunberry: 1 } },
};
export const STARTER_RECIPES = ['turnip_stew', 'harvest_bread'];

// The woods (O1). Glades are hidden until you walk near them.
export const GLADES = [
  { x: 60,  y: 60,  name: 'Mossy hollow' },
  { x: 175, y: 38,  name: 'Old oak glade' },
  { x: 300, y: 70,  name: 'Fern dell' },
  { x: 55,  y: 175, name: 'Mushroom ring' },
  { x: 185, y: 150, name: 'Fallen log' },
  { x: 315, y: 185, name: 'Stream bend' },
  { x: 120, y: 235, name: 'Bramble patch' },
  { x: 250, y: 245, name: 'Sunny clearing' },
];
export const ODDITIES = ['a humming stone', 'a feather that is warm', 'a key with no lock', 'a blue acorn', 'a tiny brass bell', 'a shell far from any sea', 'a pinecone that smells of mint', 'a pebble shaped like a heart', 'a spiral-carved shard', 'a glass marble with a cloud inside'];
export const RUIN_ROOMS = [
  'The first room is round. Spirals cover every wall. The floor is warm, as if the sun had been sitting on it.',
  'A narrow hall. Somewhere ahead you hear the brook, though the brook is far away.',
  'A room full of empty shelves, except one, which holds a single dried sunberry.',
  'Stairs going down into soft light. At the bottom: a garden, growing without any sun.',
  'A door that was not there a moment ago. Behind it, the smell of fresh bread.',
  'The last room is open to the sky. You can see the whole valley, and your farm, very small.',
];

// Daily small requests on the board (A1). One costs hours, one costs crops.
export const BOARD_REQUESTS = {
  1: [{ who: 'mara', text: 'Carry hay to the stable', kind: 'hours', minutes: 60 }, { who: 'juniper', text: 'Bring 1 turnip for the library cat\'s birthday', kind: 'crops', crops: 1 }],
  2: [{ who: 'pia', text: 'Fix Pia\'s kite', kind: 'hours', minutes: 30 }, { who: 'wren', text: 'Bring 2 crops for the town hall soup', kind: 'crops', crops: 2 }],
  3: [{ who: 'hal', text: 'Sort Hal\'s nails and screws', kind: 'hours', minutes: 45 }, { who: 'mara', text: 'Bring 1 crop to share at lunch', kind: 'crops', crops: 1 }],
  4: [{ who: 'juniper', text: 'Reshelve library books', kind: 'hours', minutes: 60 }, { who: 'pia', text: 'Bring 2 crops for the school kitchen', kind: 'crops', crops: 2 }],
  5: [{ who: 'wren', text: 'Deliver festival posters', kind: 'hours', minutes: 45 }, { who: 'bram', text: 'Bring Bram 1 crop for his sick cow', kind: 'crops', crops: 1 }],
  6: [{ who: 'hal', text: 'Help Hal paint festival stalls', kind: 'hours', minutes: 60 }, { who: 'juniper', text: 'Bring 2 crops for the festival table', kind: 'crops', crops: 2 }],
  7: [{ who: 'wren', text: 'Hand out lanterns', kind: 'hours', minutes: 30 }, { who: 'mara', text: 'Bring 1 crop for the pie contest', kind: 'crops', crops: 1 }],
};
// Scripted asks that come to the farmhouse door (so every player sees them).
export const FENCE_REQUEST = { who: 'hal', text: 'Rebuild the meadow fence with Hal', kind: 'hours', minutes: 180, big: true };
export const OTTO_FAVORS = {
  5: { who: 'otto', text: 'Help Otto mend the goat pen', kind: 'hours', minutes: 60, otto: true },
  6: { who: 'otto', text: 'Bring Otto 2 crops for Clover\'s feed', kind: 'crops', crops: 2, otto: true },
};
export const ORGANIZE = {
  2: { what: 'the village picnic', when: 'today' },
  4: { what: 'quiz night', when: 'today' },
  6: { what: 'tomorrow\'s festival', when: 'tomorrow' },
};

export const FESTIVAL_EVENTS = [
  { id: 'dance', name: 'Join the harvest dance' },
  { id: 'pie', name: 'Enter the pie contest' },
  { id: 'sack', name: 'Run the sack race' },
  { id: 'lanterns', name: 'Release a lantern' },
];

// Preset notes to real players (E4). Free, no personal data, no moderation.
export const NOTE_PRESETS = [
  'Hello from Hollowbrook!',
  'Hope your crops grow tall.',
  'The festival here is on Friday. Wish you could come!',
  'I found something strange in the woods today.',
  'Have a lovely week.',
  'Say hi to your neighbors for me.',
];

// Decorations (O3). A free starter set; more can be bought at the workshop.
export const DECOR_ITEMS = [
  { id: 'rug', name: 'Rug', free: true }, { id: 'plant', name: 'Plant', free: true },
  { id: 'lamp', name: 'Lamp', free: true }, { id: 'chair', name: 'Chair', free: true },
  { id: 'painting', name: 'Painting', price: 15 }, { id: 'quilt', name: 'Quilt', price: 15 },
  { id: 'shelf', name: 'Shelf', price: 20 }, { id: 'vase', name: 'Flower vase', price: 10 },
];
export const DECOR_COLORS = [
  { id: 'red', hex: '#c8553d' }, { id: 'gold', hex: '#e0b040' }, { id: 'green', hex: '#5b9a5b' },
  { id: 'blue', hex: '#4a78b8' }, { id: 'purple', hex: '#8a5bb0' }, { id: 'cream', hex: '#eadfc8' },
];
export const ROOM_COLS = 6, ROOM_ROWS = 4;

// The barometer at the farmhouse (N2). Checking is free to do any day.
export const FORECASTS = {
  1: 'Fair and mild.', 2: 'Clouds over the western ridge. Windy tonight.', 3: 'Clearing after the storm.',
  4: 'Fair and mild.', 5: 'Cold air coming. Frost possible tonight.', 6: 'Clear. A small chance of frost.', 7: 'Sunny. Perfect festival weather.',
};
