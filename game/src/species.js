// The fish, bait, tackle and weather of Mothlight Cove.
//
// Every species here is invented for this game: its name, colours, pattern,
// temperament and the little journal note that greets you when you land one.
// A species is pure data. fishart.js turns the shape/colour fields into a
// drawing, gameplay.js turns the fight fields into behaviour, and state.js
// turns valuePerKg into the price the shop pays.
//
// Field guide:
//   rarity    0 common … 4 legendary (see RARITIES)
//   zone      where it likes to feed: 'reeds' | 'open' | 'deep' | 'any'
//   depth     preferred lure depth band, 0 surface … 1 lake bed
//   cm        [smallest, largest] length in centimetres
//   bulk      body mass factor: weight kg ≈ bulk * (cm/50)^3
//   value     coins per kilogram at the shop counter
//   fight     strength (tension it adds), stamina (how long it lasts),
//             dash (how often it runs), jump (how often it leaps)
//   shape     bodyH (height/length), tail (tail size), snout (0 blunt, 1 pointy)
//   colors    body, belly, fin, mark (pattern colour)
//   pattern   stripes | spots | bands | chevrons | scales | glow | plain
//   baits     bait ids this fish cannot resist (double odds)
//   hours     [from, to] day fraction when it feeds hardest

export const RARITIES = [
  { name: 'Common', color: '#b8c4c9', stars: 1 },
  { name: 'Uncommon', color: '#7fd08a', stars: 2 },
  { name: 'Rare', color: '#5fb6e8', stars: 3 },
  { name: 'Epic', color: '#c792ea', stars: 4 },
  { name: 'Legendary', color: '#ffc857', stars: 5 },
];

export const ZONES = [
  { id: 'reeds', name: 'Reed Beds', x0: 430, x1: 640, note: 'Shallow, weedy, full of small fry.' },
  { id: 'open', name: 'Open Water', x0: 640, x1: 920, note: 'Sunlit middle water. Anything passes here.' },
  { id: 'deep', name: 'The Deep Shelf', x0: 920, x1: 1190, note: 'Cold and dark. Big shapes move slowly.' },
];

export function zoneAt(x) {
  for (const z of ZONES) if (x >= z.x0 && x < z.x1) return z;
  return x < ZONES[0].x0 ? ZONES[0] : ZONES[ZONES.length - 1];
}

export const SPECIES = [
  {
    id: 'pebblefin', name: 'Pebblefin Minnow', rarity: 0, zone: 'reeds',
    depth: [0.05, 0.45], cm: [9, 18], bulk: 0.5, value: 60,
    fight: { strength: 0.10, stamina: 0.25, dash: 0.15, jump: 0.05 },
    shape: { bodyH: 0.30, tail: 0.8, snout: 0.3 },
    colors: { body: '#9db3a8', belly: '#e8efe4', fin: '#7d968a', mark: '#5d7a6c' },
    pattern: 'spots', baits: ['crumb'], hours: [0.05, 0.95],
    note: 'Holds station over warm stones, flickering like a dropped coin.',
  },
  {
    id: 'sedge', name: 'Sedge Perchlet', rarity: 0, zone: 'reeds',
    depth: [0.15, 0.6], cm: [14, 27], bulk: 1.2, value: 55,
    fight: { strength: 0.16, stamina: 0.35, dash: 0.3, jump: 0.1 },
    shape: { bodyH: 0.42, tail: 0.9, snout: 0.2 },
    colors: { body: '#a8b86a', belly: '#f0eec8', fin: '#d98e4a', mark: '#5c7038' },
    pattern: 'bands', baits: ['crumb', 'worm'], hours: [0.0, 0.8],
    note: 'Striped like light through reeds. Brave far beyond its size.',
  },
  {
    id: 'mudbutton', name: 'Mudbutton Bream', rarity: 0, zone: 'any',
    depth: [0.55, 1.0], cm: [20, 38], bulk: 1.8, value: 40,
    fight: { strength: 0.22, stamina: 0.55, dash: 0.12, jump: 0.0 },
    shape: { bodyH: 0.55, tail: 0.85, snout: 0.1 },
    colors: { body: '#8a7a5c', belly: '#d8c9a3', fin: '#6e5f45', mark: '#57492f' },
    pattern: 'scales', baits: ['worm'], hours: [0.1, 1.0],
    note: 'Grazes the lake bed and tastes, faintly, of the lake bed.',
  },
  {
    id: 'silverling', name: 'Silverling Darter', rarity: 0, zone: 'open',
    depth: [0.05, 0.4], cm: [16, 30], bulk: 0.9, value: 70,
    fight: { strength: 0.2, stamina: 0.4, dash: 0.55, jump: 0.35 },
    shape: { bodyH: 0.26, tail: 1.15, snout: 0.7 },
    colors: { body: '#c3d5dd', belly: '#f4f9fa', fin: '#8fb4c4', mark: '#5f8a9e' },
    pattern: 'stripes', baits: ['crumb', 'lure'], hours: [0.0, 0.7],
    note: 'All reflex. It is gone before the ripple agrees it was there.',
  },
  {
    id: 'copper', name: 'Copper Kettle Carp', rarity: 1, zone: 'reeds',
    depth: [0.4, 0.9], cm: [30, 58], bulk: 2.0, value: 38,
    fight: { strength: 0.34, stamina: 0.85, dash: 0.25, jump: 0.05 },
    shape: { bodyH: 0.46, tail: 1.0, snout: 0.15 },
    colors: { body: '#b87333', belly: '#eec39a', fin: '#8a4f22', mark: '#7a421c' },
    pattern: 'scales', baits: ['worm', 'crumb'], hours: [0.15, 0.9],
    note: 'Old, round and unbothered. Fights like a door closing slowly.',
  },
  {
    id: 'willow', name: 'Willow Pike', rarity: 1, zone: 'reeds',
    depth: [0.2, 0.65], cm: [38, 72], bulk: 1.4, value: 45,
    fight: { strength: 0.42, stamina: 0.6, dash: 0.6, jump: 0.3 },
    shape: { bodyH: 0.24, tail: 1.05, snout: 0.95 },
    colors: { body: '#5f7d4f', belly: '#dfe6c8', fin: '#47603a', mark: '#e4e8b0' },
    pattern: 'spots', baits: ['lure'], hours: [0.0, 0.45],
    note: 'A green argument with teeth, waiting in the shade of roots.',
  },
  {
    id: 'dusk', name: 'Dusk Trout', rarity: 1, zone: 'open',
    depth: [0.15, 0.55], cm: [28, 52], bulk: 1.3, value: 55,
    fight: { strength: 0.4, stamina: 0.7, dash: 0.5, jump: 0.55 },
    shape: { bodyH: 0.32, tail: 1.1, snout: 0.55 },
    colors: { body: '#7a6a9e', belly: '#e8d9e8', fin: '#5a4a80', mark: '#ffb3c8' },
    pattern: 'spots', baits: ['moth', 'lure'], hours: [0.55, 1.0],
    note: 'Rises at last light to sip moths off the surface film.',
  },
  {
    id: 'lantern', name: 'Lantern Loach', rarity: 1, zone: 'deep',
    depth: [0.7, 1.0], cm: [22, 40], bulk: 0.8, value: 80,
    fight: { strength: 0.3, stamina: 0.65, dash: 0.35, jump: 0.0 },
    shape: { bodyH: 0.22, tail: 0.9, snout: 0.4 },
    colors: { body: '#3e5a6e', belly: '#9fc4c9', fin: '#2e4454', mark: '#ffd97a' },
    pattern: 'glow', baits: ['glowgrub'], hours: [0.35, 1.0],
    note: 'Carries a row of small lit windows along its flank.',
  },
  {
    id: 'bramble', name: 'Bramble Bass', rarity: 2, zone: 'open',
    depth: [0.3, 0.75], cm: [34, 64], bulk: 1.9, value: 65,
    fight: { strength: 0.52, stamina: 0.9, dash: 0.55, jump: 0.45 },
    shape: { bodyH: 0.4, tail: 1.1, snout: 0.35 },
    colors: { body: '#4f6e5a', belly: '#d9e2c4', fin: '#38503f', mark: '#22382a' },
    pattern: 'chevrons', baits: ['lure', 'worm'], hours: [0.05, 0.75],
    note: 'Hits like a dropped toolbox, then heads for the nearest snag.',
  },
  {
    id: 'moonmoth', name: 'Moonmoth Koi', rarity: 2, zone: 'open',
    depth: [0.1, 0.5], cm: [36, 66], bulk: 2.2, value: 80,
    fight: { strength: 0.45, stamina: 1.0, dash: 0.3, jump: 0.25 },
    shape: { bodyH: 0.44, tail: 1.3, snout: 0.2 },
    colors: { body: '#f2ead8', belly: '#fffaf0', fin: '#e8b4b8', mark: '#d96a6a' },
    pattern: 'bands', baits: ['moth', 'crumb'], hours: [0.6, 1.0],
    note: 'Pale as a moth wing. The village swears it grants calm weather.',
  },
  {
    id: 'glass', name: 'Glass Eel', rarity: 2, zone: 'deep',
    depth: [0.6, 1.0], cm: [45, 85], bulk: 0.9, value: 90,
    fight: { strength: 0.48, stamina: 0.95, dash: 0.65, jump: 0.1 },
    shape: { bodyH: 0.16, tail: 0.7, snout: 0.6 },
    colors: { body: '#a8d8d0', belly: '#eafaf6', fin: '#7ab8ae', mark: '#4a8a80' },
    pattern: 'stripes', baits: ['glowgrub', 'worm'], hours: [0.3, 1.0],
    note: 'Nearly transparent; you land it mostly by faith and tension.',
  },
  {
    id: 'ember', name: 'Ember Sturgeon', rarity: 2, zone: 'deep',
    depth: [0.65, 1.0], cm: [55, 105], bulk: 1.8, value: 55,
    fight: { strength: 0.62, stamina: 1.25, dash: 0.3, jump: 0.15 },
    shape: { bodyH: 0.3, tail: 1.2, snout: 0.85 },
    colors: { body: '#6e4a3a', belly: '#c9a58a', fin: '#523528', mark: '#ff9a4a' },
    pattern: 'chevrons', baits: ['worm', 'glowgrub'], hours: [0.2, 0.95],
    note: 'Armoured in ember-red plates. Older than the dock, probably.',
  },
  {
    id: 'storm', name: 'Storm Herald', rarity: 3, zone: 'open',
    depth: [0.2, 0.7], cm: [50, 92], bulk: 2.0, value: 85,
    fight: { strength: 0.72, stamina: 1.15, dash: 0.75, jump: 0.7 },
    shape: { bodyH: 0.34, tail: 1.25, snout: 0.65 },
    colors: { body: '#3a5a8a', belly: '#c4d8ee', fin: '#2a4266', mark: '#bfe3ff' },
    pattern: 'chevrons', baits: ['lure'], hours: [0.1, 0.9],
    note: 'Only feeds when the air smells of rain. Leaps at thunder.',
  },
  {
    id: 'velvet', name: 'Velvet Catfish', rarity: 3, zone: 'deep',
    depth: [0.75, 1.0], cm: [60, 118], bulk: 2.2, value: 45,
    fight: { strength: 0.78, stamina: 1.5, dash: 0.25, jump: 0.05 },
    shape: { bodyH: 0.36, tail: 1.0, snout: 0.1 },
    colors: { body: '#4a3a5e', belly: '#9a86b8', fin: '#362a47', mark: '#c9a8e8' },
    pattern: 'spots', baits: ['glowgrub', 'worm'], hours: [0.45, 1.0],
    note: 'Whiskers like harp strings. Pulls with the patience of geology.',
  },
  {
    id: 'gilded', name: 'Gilded Sunperch', rarity: 3, zone: 'reeds',
    depth: [0.15, 0.55], cm: [32, 58], bulk: 1.7, value: 110,
    fight: { strength: 0.58, stamina: 0.95, dash: 0.6, jump: 0.6 },
    shape: { bodyH: 0.52, tail: 1.05, snout: 0.25 },
    colors: { body: '#e8a83a', belly: '#ffe9b0', fin: '#c47a1e', mark: '#fff3c9' },
    pattern: 'bands', baits: ['moth', 'lure'], hours: [0.0, 0.35],
    note: 'Catches the first sun and keeps it. Dawn only, if you are lucky.',
  },
  {
    id: 'mothking', name: 'The Mothlight King', rarity: 4, zone: 'deep',
    depth: [0.35, 0.85], cm: [95, 160], bulk: 1.2, value: 80,
    fight: { strength: 0.95, stamina: 1.9, dash: 0.65, jump: 0.8 },
    shape: { bodyH: 0.38, tail: 1.45, snout: 0.5 },
    colors: { body: '#2e4a5e', belly: '#bfe8d8', fin: '#ffd97a', mark: '#ffe9a8' },
    pattern: 'glow', baits: ['moth', 'glowgrub'], hours: [0.7, 1.0],
    note: 'A lantern the size of a rowboat. Seen once a season, landed rarer.',
  },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

/** Base encounter weight by rarity: legendaries are ~1 in 400 casts. */
const RARITY_WEIGHT = [100, 42, 15, 5, 1.1];

/**
 * Odds weight for one species given where and how you are fishing.
 * Zone, lure depth, bait, time of day and weather all bend the table;
 * nothing is ever quite impossible, just unlikely.
 */
export function encounterWeight(sp, ctx) {
  let w = RARITY_WEIGHT[sp.rarity];
  if (sp.zone === ctx.zoneId) w *= 3.2;
  else if (sp.zone === 'any') w *= 1.1;
  else w *= 0.22;

  const [d0, d1] = sp.depth;
  if (ctx.depth >= d0 && ctx.depth <= d1) w *= 2.4;
  else {
    const off = ctx.depth < d0 ? d0 - ctx.depth : ctx.depth - d1;
    w *= Math.max(0.08, 1 - off * 2.2);
  }

  if (sp.baits.includes(ctx.baitId)) w *= 2.6;
  const [h0, h1] = sp.hours;
  if (ctx.dayT >= h0 && ctx.dayT <= h1) w *= 1.7;
  else w *= 0.35;

  // Weather moods: rain wakes the predators, mist favours the pale ones.
  if (ctx.weatherId === 'rain' && (sp.id === 'storm' || sp.fight.dash > 0.5)) w *= 2.2;
  if (ctx.weatherId === 'mist' && sp.rarity >= 2) w *= 1.6;
  if (ctx.weatherId === 'breeze' && sp.zone === 'open') w *= 1.4;
  if (ctx.weatherId === 'golden' && sp.rarity >= 3) w *= 1.8;

  // Better lures (bait tier) tilt the table toward rarer fish.
  w *= 1 + ctx.baitTier * 0.22 * sp.rarity;
  return w;
}

/** Shop price: a base fee by rarity plus a per-kilogram rate. */
export function fishValue(sp, kg, trophy = false) {
  const base = [6, 14, 35, 90, 250][sp.rarity];
  return Math.max(3, Math.round((base + kg * sp.value) * (trophy ? 1.6 : 1)));
}

/** Roll one fish for a cast: species, length, weight and shop value. */
export function rollFish(rng, ctx) {
  const sp = rng.weighted(SPECIES, (s) => encounterWeight(s, ctx)) || SPECIES[0];
  const t = rng.bell();
  const cm = sp.cm[0] + (sp.cm[1] - sp.cm[0]) * t;
  const kg = Math.max(0.03, sp.bulk * Math.pow(cm / 50, 3) * rng.range(0.9, 1.12));
  const trophy = t > 0.93;
  const value = fishValue(sp, kg, trophy);
  return { speciesId: sp.id, cm: Math.round(cm), kg: Math.round(kg * 100) / 100, value, trophy };
}

export const BAITS = [
  { id: 'crumb', name: 'Bread Crumb', cost: 0, tier: 0, color: '#e8d9a8',
    desc: 'Free forever. Small fish approve.' },
  { id: 'worm', name: 'Garden Worm', cost: 60, tier: 1, color: '#c97a6a',
    desc: 'Bottom feeders and carp cannot say no.' },
  { id: 'lure', name: 'Silver Spoon Lure', cost: 180, tier: 2, color: '#cfe3ee',
    desc: 'Flash and wobble for hunters: pike, bass, storm fish.' },
  { id: 'glowgrub', name: 'Glowgrub', cost: 340, tier: 3, color: '#a8ffb0',
    desc: 'A softly lit grub for the deep shelf and its lanterns.' },
  { id: 'moth', name: 'Dusk Moth Fly', cost: 560, tier: 4, color: '#e8d9ff',
    desc: 'Hand-tied. Trout, koi and older things rise to it.' },
];

export const BAIT_BY_ID = Object.fromEntries(BAITS.map((b) => [b.id, b]));

/** Tackle ladders. Index 0 is what you start the game holding. */
export const TACKLE = {
  rod: [
    { name: 'Hazel Stick', cost: 0, reel: 1.0, desc: 'A bent branch and optimism.' },
    { name: 'Cork & Cane Rod', cost: 140, reel: 1.3, desc: 'Reels 30% faster, bends without complaining.' },
    { name: 'Carbon Heron Rod', cost: 420, reel: 1.65, desc: 'Light, stiff, honest. Reels 65% faster.' },
    { name: 'Mothlight Master Rod', cost: 1100, reel: 2.1, desc: 'Built for the King. Reels twice as fast.' },
  ],
  line: [
    { name: 'Twine', cost: 0, strength: 1.0, desc: 'Snaps if you look at it firmly.' },
    { name: 'Braided Line', cost: 120, strength: 1.35, desc: 'Forgives 35% more tension.' },
    { name: 'Silksteel Line', cost: 380, strength: 1.75, desc: 'Forgives 75% more tension.' },
    { name: 'Moonthread Line', cost: 980, strength: 2.3, desc: 'Nearly unbreakable. Nearly.' },
  ],
  cooler: [
    { name: 'Wicker Basket', cost: 0, capacity: 5, desc: 'Holds 5 fish. Smells of reeds.' },
    { name: 'Tin Cooler', cost: 160, capacity: 9, desc: 'Holds 9 fish on lake ice.' },
    { name: 'Oak Cold Chest', cost: 450, capacity: 15, desc: 'Holds 15 fish, beautifully.' },
    { name: 'The Deep Larder', cost: 1050, capacity: 24, desc: 'Holds 24 fish. A small cold room.' },
  ],
};

export const WEATHERS = [
  { id: 'clear', name: 'Clear', bite: 1.0, icon: 'sun',
    note: 'A plain bright day. Fish behave themselves.' },
  { id: 'breeze', name: 'Lake Breeze', bite: 1.25, icon: 'wind',
    note: 'Rippled surface, hungry open-water fish.' },
  { id: 'mist', name: 'Morning Mist', bite: 1.15, icon: 'mist',
    note: 'Pale shapes drift close. Rare fish feel brave.' },
  { id: 'rain', name: 'Soft Rain', bite: 1.45, icon: 'rain',
    note: 'Rain rings the surface; predators hunt under it.' },
  { id: 'golden', name: 'Golden Calm', bite: 0.9, icon: 'sun',
    note: 'Slow bites, but the old ones stir.' },
];

export const WEATHER_BY_ID = Object.fromEntries(WEATHERS.map((w) => [w.id, w]));

/** Format a weight the way the journal writes it. */
export function formatKg(kg) {
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${kg.toFixed(2)} kg`;
}
