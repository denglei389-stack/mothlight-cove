// Deterministic showcase scenes for screenshots (?shot=cover etc.).
//
// Each scene freezes a rich, honest moment of the real game — same
// renderer, same HUD, same panels — with the state arranged so the four
// screenshots together tell the story: a legendary fish leaping on the
// line at golden hour, the tension fight underwater, a counted catch on
// its card, and the shop ledger showing what the day was worth.
// Gameplay is frozen (G.frozen) so the frame never drifts.

import { SPECIES_BY_ID, fishValue } from './species.js';
import { WATER_Y } from './scene.js';
import { splash, sparkle } from './gameplay.js';

/** A plausible landed fish of a species at a chosen length. */
function specimen(speciesId, cm, trophy = false) {
  const sp = SPECIES_BY_ID[speciesId];
  const kg = Math.round(Math.max(0.03, sp.bulk * Math.pow(cm / 50, 3)) * 100) / 100;
  const value = fishValue(sp, kg, trophy);
  return { speciesId, cm, kg, value, trophy, rarity: sp.rarity };
}

/** A mid-game save: decent tackle, a journal with history, money to spend. */
function seasonedSave(G) {
  G.save.money = 1240;
  G.save.dayNumber = 6;
  G.save.rod = 2;
  G.save.line = 2;
  G.save.cooler = 2;
  G.save.baitOwned = ['crumb', 'worm', 'lure', 'glowgrub', 'moth'];
  G.save.bait = 'moth';
  G.save.journal = {
    pebblefin: { count: 14, bestCm: 17, bestKg: 0.04 },
    sedge: { count: 9, bestCm: 25, bestKg: 0.28 },
    mudbutton: { count: 7, bestCm: 34, bestKg: 0.86 },
    silverling: { count: 11, bestCm: 28, bestKg: 0.3 },
    copper: { count: 5, bestCm: 52, bestKg: 2.4 },
    willow: { count: 4, bestCm: 66, bestKg: 1.9 },
    dusk: { count: 6, bestCm: 47, bestKg: 1.4 },
    lantern: { count: 3, bestCm: 36, bestKg: 0.7 },
    bramble: { count: 3, bestCm: 58, bestKg: 2.6 },
    moonmoth: { count: 2, bestCm: 60, bestKg: 3.1 },
    glass: { count: 2, bestCm: 74, bestKg: 1.5 },
    ember: { count: 1, bestCm: 88, bestKg: 6.2 },
  };
  G.save.lifetime = { caught: 67, released: 18, escaped: 9, earned: 3910, bestValue: 412 };
}

/** A day already well spent: fish in the cooler, quests under way. */
function busyDay(G, t, weatherId) {
  G.day.number = 6;
  G.day.t = t;
  G.day.weatherId = weatherId;
  G.day.cooler = [
    specimen('dusk', 44),
    specimen('copper', 49),
    specimen('silverling', 27),
    specimen('lantern', 35),
    specimen('willow', 61),
    specimen('sedge', 24),
  ];
  G.day.landed = 8;
  G.day.kept = 6;
  G.day.released = 2;
  G.day.escaped = 1;
  G.day.soldValue = 486;
  G.day.questRewards = 120;
  G.day.bestCatch = specimen('willow', 61);
  G.day.log = [
    'Landed Willow Pike — 61 cm, 1.45 kg (99 coins)',
    'Sold 4 fish for 486 coins',
    'Quest complete: Land 6 fish (+73)',
    'Released Sedge Perchlet (21 cm)',
  ];
  G.day.quests = [
    { id: 'q0', kind: 'catchAny', label: 'Land 8 fish', target: 8, progress: 8, reward: 89, done: true },
    { id: 'q1', kind: 'rarity', label: 'Land a Rare fish', target: 1, rarity: 2, progress: 0, reward: 140, done: false },
    { id: 'q2', kind: 'earn', label: 'Earn 700 coins today', target: 700, progress: 606, reward: 245, done: false },
  ];
}

function freeze(G, time) {
  G.frozen = true;
  G.time = time;
  G.toast = null;
  // A few birds frozen mid-crossing for the sky.
  G.birds = [
    { x: 742, y: 118, vx: 0, s: 1.15, phase: 1.2 },
    { x: 792, y: 142, vx: 0, s: 0.95, phase: 2.6 },
    { x: 700, y: 152, vx: 0, s: 0.85, phase: 4.1 },
  ];
}

/** Arrange G into one of the four showcase scenes. Returns false if unknown. */
export function setupShot(G, name) {
  seasonedSave(G);
  if (name === 'cover') {
    // Golden hour, the Mothlight King itself leaping on the line.
    busyDay(G, 0.9, 'golden');
    G.mode = 'play';
    G.phase = 'fight';
    G.lureDepth = 0.5;
    G.depthIndex = 1;
    const fish = specimen('mothking', 138, true);
    G.hooked = {
      fish, quality: 'perfect', dist: 22.4, tension: 0.74,
      stamina: 0.85, staminaMax: 1.9, slack: 0, breakT: 0,
      state: 'jump', stateT: 0.4, x: 892, y: WATER_Y - 138,
      angle: -2.55, flip: true, wiggle: 2.2, jumpT: 0.45, wasAbove: true,
    };
    G.rodBend = 0.86;
    G.reeling = true;
    splash(G, 892, 1.5);
    splash(G, 830, 0.9);
    // Pre-age the droplets so the frozen frame catches them mid-flight.
    for (const p of G.particles) {
      if (p.kind !== 'drop') continue;
      const age = G.rng.range(0.12, 0.42);
      p.age = age;
      p.x += p.vx * age;
      p.y += p.vy * age + 310 * age * age;
    }
    sparkle(G, 892, WATER_Y - 150, 22);
    G.floaters.push({
      text: 'THE MOTHLIGHT KING!', x: 892, y: WATER_Y - 268,
      color: '#ffe9a8', size: 34, age: 0.25, life: 1.9,
    });
    freeze(G, 14.6);
    return true;
  }
  if (name === 'fight') {
    // Midday, a Bramble Bass running deep, tension in the red.
    busyDay(G, 0.4, 'breeze');
    G.mode = 'play';
    G.phase = 'fight';
    G.lureDepth = 0.5;
    G.depthIndex = 1;
    const fish = specimen('bramble', 59);
    G.hooked = {
      fish, quality: 'good', dist: 20.8, tension: 0.9,
      stamina: 0.34, staminaMax: 0.9, slack: 0, breakT: 0.1,
      state: 'run', stateT: 0.8, x: 884, y: WATER_Y + 104,
      angle: 0.1, flip: true, wiggle: 4.4, jumpT: -1, wasAbove: false,
    };
    G.rodBend = 0.92;
    G.reeling = true;
    G.ripples.push({ x: 884, age: 0.3, life: 1.6, maxR: 80 });
    G.ripples.push({ x: 790, age: 0.7, life: 1.6, maxR: 56 });
    for (let i = 0; i < 9; i++) {
      G.particles.push({
        kind: 'bubble', x: 856 + G.rng.range(-46, 46), y: WATER_Y + 92 + G.rng.range(-24, 30),
        vx: 0, vy: -30, r: G.rng.range(2, 5), age: 0.2, life: 1.4,
      });
    }
    freeze(G, 9.3);
    return true;
  }
  if (name === 'catch') {
    // Dusk, a trophy Moonmoth Koi on its card, cooler counted below.
    busyDay(G, 0.84, 'clear');
    G.mode = 'catch';
    G.phase = 'idle';
    G.lastCatch = specimen('moonmoth', 63, true);
    G.lastCatchNew = true;
    G.day.landed = 9;
    G.rodBend = 0.12;
    freeze(G, 21.7);
    return true;
  }
  if (name === 'shop') {
    // The tackle shed: cooler to sell, upgrades, bait, and the ledger.
    busyDay(G, 0.62, 'clear');
    G.day.cooler = G.day.cooler.slice(0, 5);
    G.mode = 'shop';
    G.shopTab = 'shop';
    G.phase = 'idle';
    G.rodBend = 0.05;
    freeze(G, 7.9);
    return true;
  }
  if (name === 'journal') {
    busyDay(G, 0.62, 'clear');
    G.mode = 'shop';
    G.shopTab = 'journal';
    G.phase = 'idle';
    freeze(G, 7.9);
    return true;
  }
  if (name === 'title') {
    busyDay(G, 0.06, 'mist');
    G.mode = 'title';
    freeze(G, 3.4);
    return true;
  }
  return false;
}
