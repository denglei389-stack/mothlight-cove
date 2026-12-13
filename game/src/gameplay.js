// The rules of a fishing day: casting, waiting, hooking, fighting,
// landing, selling and starting tomorrow.
//
// State machine (G.mode × G.phase):
//   title                      — the lake at dawn, waiting for a click
//   play × idle                — aim with mouse/A,D, set depth with W,S
//   play × charging            — hold Space/mouse, power meter sweeps
//   play × casting             — bobber in flight
//   play × waiting             — a shadow circles; nibbles tease
//   play × bite                — bobber plunges: press NOW to hook
//   play × fight               — hold to reel, mind the tension meter
//   catch                      — keep or release the landed fish
//   shop                       — sell, upgrade, read the journal
//   summary                    — dusk: what the day was worth
// A help overlay can sit on top of play/shop and pauses the clock.

import { Rng, clamp, lerp } from './rng.js';
import {
  SPECIES, SPECIES_BY_ID, BAITS, BAIT_BY_ID, TACKLE,
  WEATHER_BY_ID, rollFish, zoneAt,
} from './species.js';
import {
  loadSave, storeSave, newDay, recordCatch, sellCooler, buy,
  questEvent, coolerCapacity,
} from './state.js';
import { WATER_Y, rodTip } from './scene.js';
import { SoundBank } from './audio.js';

export const DAY_SECONDS = 420; // a full day in seven real minutes
export const DEPTHS = [
  { value: 0.16, label: 'Shallow' },
  { value: 0.5, label: 'Mid-water' },
  { value: 0.86, label: 'Deep' },
];

export function createGame({ seed = 'mothlight', storage = null } = {}) {
  const rng = new Rng(seed);
  const save = loadSave(storage);
  const G = {
    rng,
    storage,
    save,
    sound: new SoundBank(),
    mode: 'title',
    phase: 'idle',
    help: false,
    shopTab: 'shop',
    time: 0,
    frozen: false,
    mouse: { x: 640, y: 400 },
    buttons: [],
    day: newDay(rng, SPECIES_BY_ID, save.dayNumber),
    aimX: 760,
    depthIndex: 1,
    lureDepth: DEPTHS[1].value,
    power: 0,
    powerDir: 1,
    holding: false,
    reeling: false,
    rodBend: 0,
    castSwing: 0,
    bobber: { visible: false, x: 0, y: WATER_Y, dip: 0 },
    castFlight: null,
    shadowFish: null,
    hooked: null,
    lastCatch: null,
    lastCatchNew: false,
    wait: null,
    particles: [],
    ripples: [],
    floaters: [],
    clouds: [],
    birds: [],
    ambientFish: [],
    toast: null,
    announce: 'Mothlight Cove. Press Enter or click to begin the day.',
    birdTimer: 4,
    weatherShifted: false,
  };
  G.sound.setEnabled(save.sound !== false);
  seedScenery(G);
  return G;
}

function seedScenery(G) {
  const rng = G.rng;
  for (let i = 0; i < 7; i++) {
    const puffs = [];
    const n = rng.int(3, 5);
    for (let p = 0; p < n; p++) {
      puffs.push({ dx: (p - n / 2) * 38 + rng.range(-10, 10), dy: rng.range(-8, 6), r: rng.range(20, 36) });
    }
    G.clouds.push({ x: rng.range(0, 1280), y: rng.range(40, 168), s: rng.range(0.65, 1.25), v: rng.range(4, 11), puffs });
  }
  for (let i = 0; i < 9; i++) {
    const sp = rng.pick(SPECIES.filter((s) => s.rarity <= 2));
    G.ambientFish.push({
      speciesId: sp.id,
      x: rng.range(430, 1240),
      y: WATER_Y + rng.range(60, 300),
      dir: rng.chance(0.5) ? 1 : -1,
      speed: rng.range(14, 38),
      len: rng.range(52, 118),
      wiggle: rng.range(0, 6.28),
    });
  }
}

export function persist(G) {
  storeSave(G.storage, G.save);
}

export function toast(G, text, seconds = 3.2) {
  G.toast = { text, t: seconds };
  G.announce = text;
}

export function floater(G, text, x, y, color = '#ffd97a', size = 24) {
  G.floaters.push({ text, x, y, color, size, age: 0, life: 1.9 });
}

export function splash(G, x, big = 1) {
  const n = Math.round(16 * big);
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'drop', x: x + G.rng.range(-8, 8), y: WATER_Y,
      vx: G.rng.range(-70, 70) * big, vy: G.rng.range(-190, -60) * big,
      r: G.rng.range(1.6, 3.6), age: 0, life: G.rng.range(0.4, 0.8),
    });
  }
  G.ripples.push({ x, age: 0, life: 1.6, maxR: 74 * big });
  G.ripples.push({ x, age: -0.22, life: 1.6, maxR: 52 * big });
}

export function sparkle(G, x, y, n = 18) {
  for (let i = 0; i < n; i++) {
    const ang = G.rng.range(0, Math.PI * 2);
    const sp = G.rng.range(24, 110);
    G.particles.push({
      kind: 'spark', x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30,
      r: G.rng.range(3, 6.5), age: 0, life: G.rng.range(0.5, 1.0),
    });
  }
}

function bubbles(G, x, y, n = 6) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      kind: 'bubble', x: x + G.rng.range(-24, 24), y: y + G.rng.range(-8, 12),
      vx: G.rng.range(-6, 6), vy: G.rng.range(-46, -22),
      r: G.rng.range(2, 5), age: 0, life: G.rng.range(0.7, 1.4),
    });
  }
}

// ------------------------------------------------------------- quests

function applyQuestEvents(G, events) {
  for (const event of events) {
    for (const q of questEvent(G.day, event)) {
      G.save.money += q.reward;
      G.day.questRewards += q.reward;
      G.day.log.push(`Quest complete: ${q.label} (+${q.reward})`);
      toast(G, `Quest complete — ${q.label}  +${q.reward} coins`, 4);
      floater(G, `+${q.reward} quest`, 640, 210, '#7fd8c9', 26);
      G.sound.questDone();
      persist(G);
    }
  }
}

// ------------------------------------------------------------- actions

/** The one big button: Space / mouse press, meaning depends on phase. */
export function pressAction(G) {
  G.sound.unlock();
  G.sound.startAmbient();
  if (G.help) { G.help = false; return; }
  if (G.mode === 'title') { startDay(G); return; }
  if (G.mode !== 'play') return;
  G.holding = true;
  if (G.phase === 'idle') {
    G.phase = 'charging';
    G.power = 0;
    G.powerDir = 1;
  } else if (G.phase === 'waiting') {
    earlyHook(G);
  } else if (G.phase === 'bite') {
    hookFish(G);
  }
  // In fight, holding is read directly by the update loop.
}

export function releaseAction(G) {
  const wasHolding = G.holding;
  G.holding = false;
  if (G.mode !== 'play' || !wasHolding) return;
  if (G.phase === 'charging') castLine(G);
}

export function startDay(G) {
  G.mode = 'play';
  G.phase = 'idle';
  toast(G, `Day ${G.day.number} — ${WEATHER_BY_ID[G.day.weatherId].name}. Aim, then hold Space to cast.`, 4.5);
  G.sound.uiClick();
}

function castLine(G) {
  const landingX = 420 + (G.power / 100) * 760;
  const tip = rodTip(G);
  G.phase = 'casting';
  G.castSwing = 1;
  G.castFlight = {
    t: 0,
    dur: 0.55 + G.power / 160,
    x0: tip.x, y0: tip.y,
    x1: landingX, y1: WATER_Y,
    arc: 130 + G.power * 1.5,
  };
  G.bobber.visible = true;
  G.bobber.x = tip.x;
  G.bobber.y = tip.y;
  G.sound.castWhoosh(G.power / 100);
}

function landCast(G) {
  const x = G.castFlight.x1;
  G.castFlight = null;
  G.bobber.x = x;
  G.bobber.y = WATER_Y;
  G.bobber.dip = 4;
  splash(G, x, 0.8);
  G.sound.splash(0.8);

  const zone = zoneAt(x);
  const bait = BAIT_BY_ID[G.save.bait];
  const fish = rollFish(G.rng, {
    zoneId: zone.id,
    depth: G.lureDepth,
    baitId: bait.id,
    baitTier: bait.tier,
    dayT: G.day.t,
    weatherId: G.day.weatherId,
  });
  fish.rarity = SPECIES_BY_ID[fish.speciesId].rarity;

  const weather = WEATHER_BY_ID[G.day.weatherId];
  const biteIn = G.rng.range(2.6, 7.5) / weather.bite / (1 + bait.tier * 0.12);
  const fromLeft = G.rng.chance(0.5);
  G.shadowFish = {
    fish,
    x: clamp(x + (fromLeft ? -300 : 300), 420, 1240),
    y: WATER_Y + 30 + G.lureDepth * 215,
    flip: !fromLeft,
    wiggle: G.rng.range(0, 6),
    mouth: 0,
  };
  const nibbles = [];
  const nNib = G.rng.int(0, 3);
  for (let i = 0; i < nNib; i++) nibbles.push(biteIn * G.rng.range(0.35, 0.88));
  nibbles.sort((a, b) => a - b);
  G.wait = { t: 0, biteIn, nibbles, zoneName: zone.name };
  G.phase = 'waiting';
  G.announce = `Cast into ${zone.name}. Waiting for a bite.`;
}

function earlyHook(G) {
  // Striking at a nibble sometimes works; striking at nothing scares it.
  const nibbling = G.bobber.dip > 3;
  if (nibbling && G.rng.chance(0.35)) {
    hookFish(G, 'early');
    return;
  }
  splash(G, G.bobber.x, 0.7);
  G.sound.escape();
  toast(G, 'Too soon — the shadow bolts. Wait for the bobber to plunge.');
  endAttempt(G);
}

function hookFish(G, forcedQuality = null) {
  const fish = G.shadowFish.fish;
  const sp = SPECIES_BY_ID[fish.speciesId];
  let quality = forcedQuality || 'good';
  if (!forcedQuality && G.wait) {
    const reaction = G.wait.biteT ?? 0.4;
    quality = reaction < 0.28 ? 'perfect' : reaction < 0.62 ? 'good' : 'late';
  }
  const dist = clamp((G.bobber.x - 392) / 21, 4, 38);
  G.hooked = {
    fish,
    quality,
    dist,
    tension: 0.38,
    stamina: sp.fight.stamina * (quality === 'perfect' ? 0.78 : quality === 'late' ? 1.08 : 1),
    staminaMax: sp.fight.stamina,
    slack: 0,
    breakT: 0,
    state: 'run',
    stateT: G.rng.range(0.8, 1.6),
    x: G.shadowFish.x,
    y: G.shadowFish.y,
    angle: 0,
    flip: false,
    wiggle: G.rng.range(0, 6),
    jumpT: -1,
    wasAbove: false,
  };
  G.shadowFish = null;
  G.wait = null;
  G.phase = 'fight';
  G.bobber.visible = false;
  splash(G, G.hooked.x, 1.15);
  G.sound.hookSet(quality === 'perfect');
  if (quality === 'perfect') {
    floater(G, 'PERFECT HOOK!', G.hooked.x, WATER_Y - 54, '#ffe9a8', 30);
    sparkle(G, G.hooked.x, WATER_Y - 10, 14);
    applyQuestEvents(G, [{ type: 'perfect' }]);
  } else {
    floater(G, quality === 'late' ? 'Hooked — just!' : 'Hooked!', G.hooked.x, WATER_Y - 54, '#f4ecd8', 26);
  }
  G.announce = `Hooked a ${sp.name}. Hold to reel, ease off when tension is red.`;
}

function endAttempt(G) {
  G.phase = 'idle';
  G.shadowFish = null;
  G.hooked = null;
  G.wait = null;
  G.bobber.visible = false;
  G.holding = false;
  G.reeling = false;
}

function landFish(G) {
  const fish = G.hooked.fish;
  const sp = SPECIES_BY_ID[fish.speciesId];
  G.lastCatch = fish;
  G.lastCatchNew = recordCatch(G.save, fish);
  G.day.landed += 1;
  if (!G.day.bestCatch || fish.value > G.day.bestCatch.value) G.day.bestCatch = fish;
  G.day.log.push(`Landed ${sp.name} — ${fish.cm} cm, ${fish.kg} kg (${fish.value} coins)`);
  applyQuestEvents(G, [{ type: 'landed', fish }]);
  splash(G, 430, 1.3);
  sparkle(G, 470, WATER_Y - 90, 10 + fish.rarity * 8);
  G.sound.catchJingle(fish.rarity);
  G.mode = 'catch';
  G.phase = 'idle';
  G.hooked = null;
  G.holding = false;
  G.reeling = false;
  persist(G);
  G.announce = `Caught a ${sp.name}, ${fish.cm} centimetres, worth ${fish.value} coins.`;
}

function loseFish(G, reason) {
  const sp = SPECIES_BY_ID[G.hooked.fish.speciesId];
  G.day.escaped += 1;
  G.save.lifetime.escaped += 1;
  splash(G, G.hooked.x, 1.1);
  if (reason === 'snap') {
    G.sound.lineSnap();
    toast(G, `The line snaps! The ${sp.name} keeps your ${BAIT_BY_ID[G.save.bait].name}.`);
    floater(G, 'LINE SNAPPED', G.hooked.x, WATER_Y - 60, '#ff9a8a', 28);
  } else {
    G.sound.escape();
    toast(G, `Slack line — the ${sp.name} shakes the hook and is gone.`);
    floater(G, 'IT SLIPPED AWAY', G.hooked.x, WATER_Y - 60, '#ff9a8a', 26);
  }
  endAttempt(G);
  persist(G);
}

/** Discrete commands from keys and buttons. */
export function doAction(G, action) {
  G.sound.unlock();
  if (action === 'sound') {
    G.save.sound = !G.save.sound;
    G.sound.setEnabled(G.save.sound);
    toast(G, G.save.sound ? 'Sound on.' : 'Sound off.');
    persist(G);
    return;
  }
  if (action === 'help') { G.help = !G.help; G.sound.uiClick(); return; }
  if (action === 'closeHelp') { G.help = false; return; }
  if (G.help) return;

  if (action === 'start' && G.mode === 'title') { startDay(G); return; }

  if (G.mode === 'play') {
    if (action === 'shop' && G.phase === 'idle') {
      G.mode = 'shop'; G.shopTab = 'shop'; G.sound.uiClick(); return;
    }
    if (action === 'journal' && G.phase === 'idle') {
      G.mode = 'shop'; G.shopTab = 'journal'; G.sound.uiClick(); return;
    }
    if (action === 'recast' && (G.phase === 'waiting' || G.phase === 'bite')) {
      toast(G, 'Reeled in empty. The lake keeps its secrets.');
      endAttempt(G);
      return;
    }
    if (action === 'depthUp' || action === 'depthDown') {
      if (G.phase !== 'idle') return;
      const d = action === 'depthUp' ? -1 : 1;
      G.depthIndex = clamp(G.depthIndex + d, 0, DEPTHS.length - 1);
      G.lureDepth = DEPTHS[G.depthIndex].value;
      toast(G, `Lure depth: ${DEPTHS[G.depthIndex].label}.`, 1.6);
      G.sound.plip();
      return;
    }
    if (action === 'baitNext' || action === 'baitPrev') {
      if (G.phase !== 'idle') return;
      const owned = BAITS.filter((b) => G.save.baitOwned.includes(b.id));
      const idx = owned.findIndex((b) => b.id === G.save.bait);
      const next = owned[(idx + (action === 'baitNext' ? 1 : -1) + owned.length) % owned.length];
      G.save.bait = next.id;
      toast(G, `Bait: ${next.name}.`, 1.8);
      G.sound.plip();
      persist(G);
      return;
    }
    if (action === 'endDay' && G.phase === 'idle') { finishDay(G); return; }
  }

  if (G.mode === 'catch') {
    if (action === 'keep') {
      if (G.day.cooler.length >= coolerCapacity(G.save)) {
        G.sound.denied();
        toast(G, 'The cooler is full — release it, or sell at the shop first next time.');
        return;
      }
      G.day.cooler.push(G.lastCatch);
      G.day.kept += 1;
      floater(G, `Kept · cooler ${G.day.cooler.length}/${coolerCapacity(G.save)}`, 640, 640, '#7fd8c9', 24);
      G.sound.coin();
      G.mode = 'play';
      G.lastCatch = null;
      persist(G);
      return;
    }
    if (action === 'release') {
      const fish = G.lastCatch;
      G.day.released += 1;
      G.save.lifetime.released += 1;
      G.day.log.push(`Released ${SPECIES_BY_ID[fish.speciesId].name} (${fish.cm} cm)`);
      applyQuestEvents(G, [{ type: 'released', fish }]);
      splash(G, 452, 0.9);
      floater(G, 'Released · swim well', 640, 640, '#a8d8ff', 24);
      G.sound.splash(0.7);
      G.mode = 'play';
      G.lastCatch = null;
      persist(G);
      return;
    }
  }

  if (G.mode === 'shop') {
    if (action === 'closeShop') { G.mode = 'play'; G.sound.uiClick(); return; }
    if (action === 'tabShop') { G.shopTab = 'shop'; return; }
    if (action === 'tabJournal') { G.shopTab = 'journal'; return; }
    if (action === 'sell') {
      const { count, total } = sellCooler(G.save, G.day);
      if (count === 0) { G.sound.denied(); toast(G, 'Nothing in the cooler to sell.'); return; }
      G.day.log.push(`Sold ${count} fish for ${total} coins`);
      toast(G, `Sold ${count} fish for ${total} coins.`, 3.6);
      floater(G, `+${total} coins`, 640, 180, '#ffd97a', 30);
      G.sound.coin();
      applyQuestEvents(G, [{ type: 'earned', amount: total }]);
      persist(G);
      return;
    }
    if (action.startsWith('buy:')) {
      const [, kind, baitId] = action.split(':');
      const result = buy(G.save, kind, baitId || null);
      if (!result.ok) { G.sound.denied(); toast(G, result.reason); return; }
      if (result.equipped) toast(G, `${result.name} tied on.`);
      else {
        toast(G, `${result.name} is yours. (-${result.cost} coins)`, 3.6);
        floater(G, result.name, 640, 180, '#7fd8c9', 26);
        G.sound.buy();
      }
      persist(G);
      return;
    }
  }

  if (G.mode === 'summary') {
    if (action === 'sellAndSleep' || action === 'nextDay') {
      if (action === 'sellAndSleep') {
        const { count, total } = sellCooler(G.save, G.day);
        if (count > 0) {
          G.day.log.push(`Sold ${count} fish for ${total} coins`);
          applyQuestEvents(G, [{ type: 'earned', amount: total }]);
        }
      }
      G.save.dayNumber += 1;
      G.day = newDay(G.rng, SPECIES_BY_ID, G.save.dayNumber);
      G.weatherShifted = false;
      G.mode = 'play';
      G.phase = 'idle';
      toast(G, `Day ${G.day.number} — ${WEATHER_BY_ID[G.day.weatherId].name}. ${WEATHER_BY_ID[G.day.weatherId].note}`, 5);
      persist(G);
      return;
    }
  }
}

function finishDay(G) {
  G.mode = 'summary';
  G.phase = 'idle';
  G.announce = 'Dusk. The day is done; here is what it was worth.';
}

// ------------------------------------------------------------- update

export function update(G, dt, keys) {
  if (G.frozen) return;
  G.time += dt;

  // Ambient life always moves, even behind panels.
  for (const c of G.clouds) {
    c.x += c.v * dt * (G.day.weatherId === 'breeze' ? 2.2 : 1);
    if (c.x > 1420) { c.x = -160; c.y = G.rng.range(48, 190); }
  }
  G.birdTimer -= dt;
  if (G.birdTimer <= 0 && G.day.t < 0.92 && G.day.weatherId !== 'rain') {
    G.birdTimer = G.rng.range(6, 16);
    const dir = G.rng.chance(0.5) ? 1 : -1;
    for (let i = 0; i < G.rng.int(2, 5); i++) {
      G.birds.push({
        x: dir > 0 ? -40 - i * 34 : 1320 + i * 34,
        y: G.rng.range(70, 210) + (i % 2) * 16,
        vx: dir * G.rng.range(46, 66),
        s: G.rng.range(0.8, 1.3),
        phase: G.rng.range(0, 6),
      });
    }
    if (G.mode === 'play') G.sound.bird();
  }
  G.birds = G.birds.filter((b) => {
    b.x += b.vx * dt;
    b.y += Math.sin(G.time * 2 + b.phase) * 6 * dt;
    return b.x > -90 && b.x < 1370;
  });
  for (const f of G.ambientFish) {
    f.wiggle += dt * (4 + f.speed * 0.08);
    f.x += f.dir * f.speed * dt;
    f.y += Math.sin(G.time * 0.7 + f.wiggle * 0.3) * 4 * dt;
    if (f.x > 1270) f.dir = -1;
    if (f.x < 400) f.dir = 1;
    f.y = clamp(f.y, WATER_Y + 46, 740);
  }
  updateParticles(G, dt);
  if (G.toast) {
    G.toast.t -= dt;
    if (G.toast.t <= 0) G.toast = null;
  }
  G.castSwing = lerp(G.castSwing, 0, dt * 3.2);

  if (G.help || G.mode !== 'play') {
    G.rodBend = lerp(G.rodBend, G.hooked ? 0.4 : 0.04, dt * 4);
    return;
  }

  // The day clock.
  G.day.t += dt / DAY_SECONDS;
  if (!G.weatherShifted && G.day.t > 0.5) {
    G.weatherShifted = true;
    if (G.rng.chance(0.4)) {
      const options = ['clear', 'breeze', 'rain', 'golden'].filter((w) => w !== G.day.weatherId);
      G.day.weatherId = G.rng.pick(options);
      toast(G, `The weather turns: ${WEATHER_BY_ID[G.day.weatherId].name}. ${WEATHER_BY_ID[G.day.weatherId].note}`, 4.5);
    }
  }
  if (G.day.t >= 1 && G.phase === 'idle') {
    G.day.t = 1;
    finishDay(G);
    return;
  }
  G.day.t = Math.min(G.day.t, 1);

  // Aiming.
  if (G.phase === 'idle' || G.phase === 'charging') {
    if (keys.left) G.aimX -= 300 * dt;
    if (keys.right) G.aimX += 300 * dt;
    G.aimX = clamp(G.aimX, 440, 1180);
  }

  switch (G.phase) {
    case 'idle':
      G.rodBend = lerp(G.rodBend, 0.05 + Math.sin(G.time * 1.6) * 0.015, dt * 5);
      break;
    case 'charging': {
      G.power += G.powerDir * 88 * dt;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      G.rodBend = lerp(G.rodBend, 0.12 + (G.power / 100) * 0.3, dt * 8);
      break;
    }
    case 'casting': {
      const f = G.castFlight;
      f.t += dt / f.dur;
      const p = Math.min(1, f.t);
      G.bobber.x = lerp(f.x0, f.x1, p);
      G.bobber.y = lerp(f.y0, f.y1, p) - Math.sin(p * Math.PI) * f.arc;
      G.rodBend = lerp(G.rodBend, 0.3 * (1 - p) + 0.08, dt * 6);
      if (p >= 1) landCast(G);
      break;
    }
    case 'waiting':
    case 'bite':
      updateWaiting(G, dt);
      break;
    case 'fight':
      updateFight(G, dt);
      break;
    default:
      break;
  }
}

function updateWaiting(G, dt) {
  const wait = G.wait;
  const shadow = G.shadowFish;
  wait.t += dt;
  G.rodBend = lerp(G.rodBend, 0.1, dt * 4);
  G.bobber.dip = lerp(G.bobber.dip || 0, 0, dt * 6);

  // The shadow cruises in and circles the bait.
  const baitX = G.bobber.x + Math.sin(G.time * 1.7) * 9;
  const baitY = WATER_Y + 18 + G.lureDepth * 210;
  const approach = clamp(wait.t / Math.max(1.2, wait.biteIn * 0.75), 0, 1);
  const circle = Math.sin(G.time * 0.9) * (1 - approach) * 90;
  const targetX = baitX + circle + (shadow.flip ? 46 : -46) * (1 - approach * 0.4);
  const targetY = baitY + Math.sin(G.time * 1.3) * 12;
  shadow.x = lerp(shadow.x, targetX, dt * (0.7 + approach));
  shadow.y = lerp(shadow.y, targetY, dt * 1.4);
  shadow.flip = targetX < shadow.x - 4 ? true : targetX > shadow.x + 4 ? false : shadow.flip;
  shadow.wiggle += dt * 6;
  shadow.mouth = lerp(shadow.mouth, G.phase === 'bite' ? 1 : 0.12, dt * 8);

  if (G.phase === 'waiting') {
    while (wait.nibbles.length && wait.t >= wait.nibbles[0]) {
      wait.nibbles.shift();
      G.bobber.dip = 7;
      G.ripples.push({ x: G.bobber.x, age: 0, life: 1.1, maxR: 40 });
      G.sound.nibble();
      floater(G, '…', G.bobber.x, WATER_Y - 34, 'rgba(244,236,216,0.9)', 26);
    }
    if (wait.t >= wait.biteIn) {
      G.phase = 'bite';
      wait.biteT = 0;
      G.bobber.dip = 17;
      splash(G, G.bobber.x, 0.65);
      G.sound.bite();
      floater(G, '!', G.bobber.x, WATER_Y - 46, '#ffd97a', 40);
      G.announce = 'A bite! Press Space now to hook it.';
    }
  } else {
    wait.biteT += dt;
    G.bobber.dip = 15 + Math.sin(G.time * 16) * 3;
    if (wait.biteT > 0.95) {
      toast(G, 'It spat the bait and vanished. A heartbeat faster next time.');
      G.sound.escape();
      splash(G, G.bobber.x, 0.8);
      endAttempt(G);
    }
  }
}

function updateFight(G, dt) {
  const h = G.hooked;
  const sp = SPECIES_BY_ID[h.fish.speciesId];
  const fight = sp.fight;
  G.reeling = G.holding;
  h.wiggle += dt * (7 + h.tension * 7);

  // Behaviour states: rest, run, and (for the athletic) jump.
  h.stateT -= dt;
  if (h.stateT <= 0 && h.jumpT < 0) {
    const roll = G.rng.next();
    const tired = 1 - h.stamina / h.staminaMax;
    if (roll < fight.jump * 0.4 && h.dist < 26) {
      h.state = 'jump';
      h.jumpT = 0;
      h.stateT = 0.85;
    } else if (roll < fight.jump * 0.4 + fight.dash * (1 - tired * 0.55)) {
      h.state = 'run';
      h.stateT = G.rng.range(0.9, 2.0);
    } else {
      h.state = 'rest';
      h.stateT = G.rng.range(0.8, 1.8) + tired * 1.4;
    }
  }

  const staminaFrac = clamp(h.stamina / h.staminaMax, 0, 1);
  const pull = fight.strength * (0.35 + 0.65 * staminaFrac) *
    (h.state === 'run' ? 1.3 : h.state === 'jump' ? 1.05 : 0.5);
  const lineStrength = TACKLE.line[G.save.line].strength;

  // Tension chases a target set by the fish and your reeling hand.
  let tensionTarget = pull * 0.78 / lineStrength;
  if (G.reeling) tensionTarget += 0.34 / lineStrength;
  else tensionTarget -= 0.30;
  h.tension = clamp(lerp(h.tension, tensionTarget, dt * 2.6), 0, 1.15);

  // Distance: reeling gains line, runs take it back.
  const reelRate = 3.1 * TACKLE.rod[G.save.rod].reel * (1.25 - staminaFrac * 0.55);
  if (G.reeling) {
    h.dist -= reelRate * dt * (h.state === 'run' ? 0.32 : 1);
    G.sound.reelClick(TACKLE.rod[G.save.rod].reel);
  }
  if (h.state === 'run') h.dist += fight.strength * 4.6 * staminaFrac * dt;
  if (h.state === 'jump') h.dist -= 0.7 * dt;
  h.dist = clamp(h.dist, 0, 40);

  // Stamina drains fastest when you hold the fish in the sweet zone.
  const sweet = h.tension > 0.32 && h.tension < 0.88;
  let drain = 0.016;
  if (G.reeling && sweet) drain += 0.075;
  if (h.state === 'run') drain += 0.045;
  if (h.state === 'jump') drain += 0.06;
  h.stamina = Math.max(0, h.stamina - drain * dt * (0.7 + fight.strength * 0.5));

  // Danger checks: snapped line and slack line.
  if (h.tension >= 1) {
    h.breakT += dt;
    G.sound.creak();
    if (h.breakT > 0.42) { loseFish(G, 'snap'); return; }
  } else {
    h.breakT = Math.max(0, h.breakT - dt * 2);
  }
  if (!G.reeling && h.tension < 0.13) {
    h.slack += dt;
    if (h.slack > 2.7) { loseFish(G, 'slack'); return; }
  } else {
    h.slack = Math.max(0, h.slack - dt * 1.6);
  }

  // Screen position from distance; jumps arc out of the water.
  const baseX = 392 + h.dist * 21;
  let baseY = WATER_Y + 66 + G.lureDepth * 175 + Math.sin(G.time * 1.9) * 16;
  h.flip = h.state === 'run';
  let angle = h.state === 'run' ? 0.08 : -0.05 + Math.sin(G.time * 2.2) * 0.07;
  if (h.jumpT >= 0) {
    h.jumpT += dt / 0.85;
    const p = clamp(h.jumpT, 0, 1);
    baseY = WATER_Y + 40 - Math.sin(p * Math.PI) * 215;
    angle = lerp(-0.85, 0.95, p);
    h.flip = false;
    const above = baseY < WATER_Y - 6;
    if (above !== h.wasAbove) {
      splash(G, baseX, 1.25);
      G.sound.splash(1.1);
      h.wasAbove = above;
    }
    if (p >= 1) { h.jumpT = -1; h.state = 'rest'; h.stateT = G.rng.range(0.7, 1.3); }
  }
  h.x = lerp(h.x, baseX, dt * 5);
  h.y = lerp(h.y, baseY, dt * (h.jumpT >= 0 ? 14 : 5));
  h.angle = lerp(h.angle, angle, dt * 7);
  if (G.rng.chance(dt * 3)) bubbles(G, h.x, h.y, 3);
  if (h.y < WATER_Y + 26 && G.rng.chance(dt * 6)) {
    G.ripples.push({ x: h.x, age: 0, life: 1.2, maxR: 56 });
  }

  G.rodBend = lerp(G.rodBend, 0.18 + h.tension * 0.78, dt * 6);

  if (h.dist <= 1.35) landFish(G);
}

function updateParticles(G, dt) {
  for (const p of G.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 620 * dt;
    if (p.kind === 'spark') { p.vy += 130 * dt; p.vx *= 0.96; }
    if (p.kind === 'leaf') { p.vy = Math.min(p.vy + 40 * dt, 34); p.vx += Math.sin(G.time * 3 + p.y * 0.05) * 22 * dt; }
  }
  G.particles = G.particles.filter((p) => p.age < p.life && p.y < WATER_Y + 130);
  for (const r of G.ripples) r.age += dt;
  G.ripples = G.ripples.filter((r) => r.age < r.life);
  for (const f of G.floaters) f.age += dt;
  G.floaters = G.floaters.filter((f) => f.age < f.life);
}
