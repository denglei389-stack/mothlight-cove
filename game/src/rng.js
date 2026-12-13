// Deterministic random numbers for Mothlight Cove.
//
// The whole game draws from one seeded generator, so a day can be replayed
// exactly with ?seed=<number> and the screenshot scenes in shots.js render
// the same frame every time. The generator is mulberry32: tiny, fast, and
// more than random enough for fish.

/** Hash a string or number seed into a 32-bit integer. */
export function hashSeed(seed) {
  const text = String(seed ?? 'mothlight');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // One avalanche round so nearby seeds (1, 2, 3) diverge immediately.
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h >>> 0;
}

export class Rng {
  constructor(seed) {
    this.state = hashSeed(seed) || 1;
    this.seedLabel = String(seed ?? 'mothlight');
  }

  /** Next float in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** Integer in [min, max], both ends included. */
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** True with probability p. */
  chance(p) {
    return this.next() < p;
  }

  /** A random element of a non-empty array. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  /**
   * Pick an element by weight. `weightOf(item)` returns a non-negative
   * number; items with weight 0 are never chosen. Returns null when every
   * weight is 0, so callers decide on a fallback instead of crashing.
   */
  weighted(list, weightOf) {
    let total = 0;
    const weights = list.map((item) => {
      const w = Math.max(0, weightOf(item) || 0);
      total += w;
      return w;
    });
    if (total <= 0) return null;
    let roll = this.next() * total;
    for (let i = 0; i < list.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  /** A shuffled copy; the input array is left alone. */
  shuffled(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /**
   * A bell-ish value in [0, 1]: the mean of three rolls. Used for fish
   * sizes so most catches are ordinary and giants stay rare.
   */
  bell() {
    return (this.next() + this.next() + this.next()) / 3;
  }
}

/** Clamp v into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Linear interpolation between a and b by t (t is not clamped). */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Smoothstep easing on [0, 1], clamped outside. */
export function smooth(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Distance between two points. */
export function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
