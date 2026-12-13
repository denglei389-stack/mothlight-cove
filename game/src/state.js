// Persistent progress, the day ledger, quests and the shop economy.
//
// Two kinds of state live here:
//   save — survives between visits (localStorage): money, tackle, bait,
//          the journal of every species ever landed, lifetime totals.
//   day  — one fishing day: the clock, weather, cooler contents, quests
//          and the running account of what the day was worth.
// gameplay.js mutates both through the helpers below so the rules for
// selling, buying and quest rewards exist in exactly one place.

import { BAITS, SPECIES, TACKLE, WEATHERS } from './species.js';

const SAVE_KEY = 'mothlight-cove-save-v1';

export function defaultSave() {
  return {
    money: 40,
    dayNumber: 1,
    rod: 0,
    line: 0,
    cooler: 0,
    baitOwned: ['crumb'],
    bait: 'crumb',
    journal: {}, // speciesId -> { count, bestCm, bestKg }
    lifetime: { caught: 0, released: 0, escaped: 0, earned: 0, bestValue: 0 },
    sound: true,
  };
}

/** Load the save, tolerating anything a previous version left behind. */
export function loadSave(storage) {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const save = { ...defaultSave(), ...parsed };
    save.journal = parsed.journal && typeof parsed.journal === 'object' ? parsed.journal : {};
    save.lifetime = { ...defaultSave().lifetime, ...(parsed.lifetime || {}) };
    if (!Array.isArray(save.baitOwned) || !save.baitOwned.includes('crumb')) {
      save.baitOwned = ['crumb'];
    }
    if (!save.baitOwned.includes(save.bait)) save.bait = 'crumb';
    save.rod = clampIndex(save.rod, TACKLE.rod);
    save.line = clampIndex(save.line, TACKLE.line);
    save.cooler = clampIndex(save.cooler, TACKLE.cooler);
    return save;
  } catch {
    return defaultSave();
  }
}

function clampIndex(i, ladder) {
  const n = Number.isInteger(i) ? i : 0;
  return Math.max(0, Math.min(ladder.length - 1, n));
}

export function storeSave(storage, save) {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private-mode storage can refuse; the day still plays fine.
  }
}

export function coolerCapacity(save) {
  return TACKLE.cooler[save.cooler].capacity;
}

// ---------------------------------------------------------------- quests

const QUEST_TEMPLATES = [
  {
    kind: 'catchAny', make: (rng) => ({ target: rng.int(3, 6) }),
    label: (q) => `Land ${q.target} fish`,
    reward: (q) => 25 + q.target * 8,
  },
  {
    kind: 'earn', make: (rng) => ({ target: rng.pick([120, 180, 260, 380]) }),
    label: (q) => `Earn ${q.target} coins today`,
    reward: (q) => Math.round(q.target * 0.35),
  },
  {
    kind: 'rarity', make: (rng) => ({ target: 1, rarity: rng.pick([1, 2, 2, 3]) }),
    label: (q) => `Land a ${['', 'Uncommon', 'Rare', 'Epic'][q.rarity]} fish`,
    reward: (q) => [0, 60, 140, 320][q.rarity],
  },
  {
    kind: 'species',
    make: (rng) => ({ target: rng.int(1, 2), speciesId: rng.pick(SPECIES.filter((s) => s.rarity <= 2)).id }),
    label: (q, byId) => `Land ${q.target} × ${byId[q.speciesId].name}`,
    reward: (q) => 50 + q.target * 35,
  },
  {
    kind: 'release', make: (rng) => ({ target: rng.int(2, 4) }),
    label: (q) => `Release ${q.target} fish unharmed`,
    reward: (q) => 20 + q.target * 12,
  },
  {
    kind: 'perfect', make: (rng) => ({ target: rng.int(1, 3) }),
    label: (q) => `Hook ${q.target} fish${q.target > 1 ? 'es' : ''} perfectly`,
    reward: (q) => 30 + q.target * 25,
  },
  {
    kind: 'weight', make: (rng) => ({ target: rng.pick([2, 3.5, 5]) }),
    label: (q) => `Land a fish over ${q.target} kg`,
    reward: (q) => Math.round(40 + q.target * 30),
  },
];

/** Three fresh quests for the notice board, kinds never repeated. */
export function rollQuests(rng, speciesById) {
  const templates = rng.shuffled(QUEST_TEMPLATES).slice(0, 3);
  return templates.map((tpl, i) => {
    const q = { id: `q${i}`, kind: tpl.kind, progress: 0, done: false, ...tpl.make(rng) };
    q.label = tpl.label(q, speciesById);
    q.reward = tpl.reward(q);
    return q;
  });
}

/**
 * Feed one event into the quest board. Returns the quests completed by
 * this event (usually empty) so the caller can celebrate and pay out.
 * Events: {type:'landed', fish} {type:'released', fish}
 *         {type:'perfect'} {type:'earned', amount}
 */
export function questEvent(day, event) {
  const completed = [];
  for (const q of day.quests) {
    if (q.done) continue;
    let advanced = false;
    if (q.kind === 'catchAny' && event.type === 'landed') { q.progress += 1; advanced = true; }
    if (q.kind === 'earn' && event.type === 'earned') { q.progress += event.amount; advanced = true; }
    if (q.kind === 'rarity' && event.type === 'landed' && event.fish.rarity >= q.rarity) {
      q.progress += 1; advanced = true;
    }
    if (q.kind === 'species' && event.type === 'landed' && event.fish.speciesId === q.speciesId) {
      q.progress += 1; advanced = true;
    }
    if (q.kind === 'release' && event.type === 'released') { q.progress += 1; advanced = true; }
    if (q.kind === 'perfect' && event.type === 'perfect') { q.progress += 1; advanced = true; }
    if (q.kind === 'weight' && event.type === 'landed' && event.fish.kg >= q.target) {
      q.progress = q.target; advanced = true;
    }
    if (advanced && q.progress >= q.target) {
      q.done = true;
      q.progress = q.target;
      completed.push(q);
    }
  }
  return completed;
}

// ------------------------------------------------------------------- day

/** A fresh day: dawn clock, rolled weather, empty cooler, new quests. */
export function newDay(rng, speciesById, dayNumber) {
  const weather = rng.weighted(WEATHERS, (w) =>
    ({ clear: 34, breeze: 24, mist: 16, rain: 16, golden: 10 })[w.id]);
  return {
    number: dayNumber,
    t: 0.02, // day fraction: 0 = 06:00 dawn, 1 = 20:00 dusk
    weatherId: weather.id,
    cooler: [], // kept fish: {speciesId, cm, kg, value, trophy, rarity}
    quests: rollQuests(rng, speciesById),
    landed: 0,
    kept: 0,
    released: 0,
    escaped: 0,
    soldValue: 0,
    questRewards: 0,
    bestCatch: null,
    log: [], // human-readable lines for the day ledger
  };
}

/** What the cooler would fetch if sold right now. */
export function coolerValue(day) {
  return day.cooler.reduce((sum, f) => sum + f.value, 0);
}

/** The day's worth so far: sold + quest rewards + cooler still unsold. */
export function dayWorth(day) {
  return {
    sold: day.soldValue,
    quests: day.questRewards,
    cooler: coolerValue(day),
    total: day.soldValue + day.questRewards + coolerValue(day),
  };
}

/**
 * Record a landed fish in the journal and lifetime totals.
 * Returns true when it is a species never landed before.
 */
export function recordCatch(save, fish) {
  const entry = save.journal[fish.speciesId];
  const isNew = !entry;
  if (isNew) {
    save.journal[fish.speciesId] = { count: 1, bestCm: fish.cm, bestKg: fish.kg };
  } else {
    entry.count += 1;
    entry.bestCm = Math.max(entry.bestCm, fish.cm);
    entry.bestKg = Math.max(entry.bestKg, fish.kg);
  }
  save.lifetime.caught += 1;
  save.lifetime.bestValue = Math.max(save.lifetime.bestValue, fish.value);
  return isNew;
}

/**
 * Sell every fish in the cooler. Returns {count, total} and credits the
 * purse; the caller handles quest events and fanfare.
 */
export function sellCooler(save, day) {
  const total = coolerValue(day);
  const count = day.cooler.length;
  if (count === 0) return { count: 0, total: 0 };
  day.cooler = [];
  day.soldValue += total;
  save.money += total;
  save.lifetime.earned += total;
  return { count, total };
}

/**
 * Try to buy the next rung of a tackle ladder ('rod' | 'line' | 'cooler')
 * or a bait by id. Returns {ok, reason?, name?, cost?}.
 */
export function buy(save, kind, baitId = null) {
  if (kind === 'bait') {
    const bait = BAITS.find((b) => b.id === baitId);
    if (!bait) return { ok: false, reason: 'No such bait.' };
    if (save.baitOwned.includes(baitId)) {
      save.bait = baitId;
      return { ok: true, equipped: true, name: bait.name, cost: 0 };
    }
    if (save.money < bait.cost) return { ok: false, reason: `Needs ${bait.cost} coins.` };
    save.money -= bait.cost;
    save.baitOwned.push(baitId);
    save.bait = baitId;
    return { ok: true, name: bait.name, cost: bait.cost };
  }
  const ladder = TACKLE[kind];
  const next = ladder[save[kind] + 1];
  if (!next) return { ok: false, reason: 'Already the finest there is.' };
  if (save.money < next.cost) return { ok: false, reason: `Needs ${next.cost} coins.` };
  save.money -= next.cost;
  save[kind] += 1;
  return { ok: true, name: next.name, cost: next.cost };
}

/** Clock label for a day fraction: 0 -> "06:00", 1 -> "20:00". */
export function clockLabel(t) {
  const minutes = Math.round(360 + t * 840);
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** A name for the light: Dawn, Morning, Midday, Afternoon, Golden hour, Dusk. */
export function lightName(t) {
  if (t < 0.1) return 'Dawn';
  if (t < 0.35) return 'Morning';
  if (t < 0.55) return 'Midday';
  if (t < 0.78) return 'Afternoon';
  if (t < 0.93) return 'Golden hour';
  return 'Dusk';
}
