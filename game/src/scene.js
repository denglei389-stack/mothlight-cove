// The lake itself: sky, hills, water, dock, fisher, rod and line.
//
// The view is a side-on cutaway — you see the sky and hills above the
// surface and, below it, the lit upper water where fish cruise and the
// hooked fish fights. That one choice makes every phase of the game
// legible: the shadow approaching your bobber, the lure depth, the fight.
//
// Light is driven by the day clock: five keyframed palettes (dawn,
// morning, midday, golden hour, dusk) are interpolated, and weather
// greys or gilds the result. Everything is drawn fresh each frame from
// G; there are no image assets.

import { clamp, lerp } from './rng.js';
import { drawFish, fishPixels } from './fishart.js';
import { SPECIES_BY_ID, BAIT_BY_ID } from './species.js';

export const W = 1280;
export const H = 800;
export const WATER_Y = 452;
export const DOCK_Y = 548;
export const HAND = { x: 306, y: 478 };
export const ROD_LEN = 228;

// Palette keyframes across the day. Each stop: sky top/mid/horizon,
// far hill, near hill, water top, water deep, sun tint.
const PALETTES = [
  { t: 0.00, sky: [[58, 74, 120], [214, 138, 122], [252, 205, 150]], hillFar: [96, 110, 138], hillNear: [62, 88, 92], water: [64, 110, 128], deep: [22, 52, 74], sun: [255, 190, 130] },
  { t: 0.22, sky: [[86, 150, 205], [168, 205, 228], [240, 238, 205]], hillFar: [110, 150, 158], hillNear: [72, 118, 92], water: [58, 140, 158], deep: [20, 74, 96], sun: [255, 240, 200] },
  { t: 0.50, sky: [[64, 138, 214], [140, 200, 238], [226, 244, 240]], hillFar: [104, 156, 162], hillNear: [66, 124, 88], water: [44, 146, 164], deep: [16, 80, 104], sun: [255, 250, 220] },
  { t: 0.78, sky: [[84, 120, 190], [238, 172, 112], [252, 214, 150]], hillFar: [104, 116, 146], hillNear: [66, 96, 84], water: [56, 128, 146], deep: [20, 62, 88], sun: [255, 204, 130] },
  { t: 0.93, sky: [[52, 62, 118], [222, 116, 96], [250, 178, 110]], hillFar: [82, 88, 124], hillNear: [48, 74, 78], water: [48, 100, 124], deep: [16, 46, 70], sun: [255, 168, 96] },
  { t: 1.00, sky: [[30, 38, 84], [120, 84, 118], [214, 132, 104]], hillFar: [58, 66, 102], hillNear: [36, 58, 66], water: [36, 78, 104], deep: [12, 36, 58], sun: [255, 150, 90] },
];

function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function css(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
function grey(c, amount) {
  const g = (c[0] + c[1] + c[2]) / 3;
  return mix(c, [g, g, g + 6], amount);
}

/** Interpolated palette for a day fraction and weather. */
export function paletteAt(dayT, weatherId) {
  let a = PALETTES[0], b = PALETTES[PALETTES.length - 1];
  for (let i = 0; i < PALETTES.length - 1; i++) {
    if (dayT >= PALETTES[i].t && dayT <= PALETTES[i + 1].t) {
      a = PALETTES[i]; b = PALETTES[i + 1]; break;
    }
  }
  const span = Math.max(0.0001, b.t - a.t);
  const t = clamp((dayT - a.t) / span, 0, 1);
  const pal = {
    sky: [mix(a.sky[0], b.sky[0], t), mix(a.sky[1], b.sky[1], t), mix(a.sky[2], b.sky[2], t)],
    hillFar: mix(a.hillFar, b.hillFar, t),
    hillNear: mix(a.hillNear, b.hillNear, t),
    water: mix(a.water, b.water, t),
    deep: mix(a.deep, b.deep, t),
    sun: mix(a.sun, b.sun, t),
  };
  if (weatherId === 'rain') {
    pal.sky = pal.sky.map((c) => grey(c, 0.55));
    pal.water = grey(pal.water, 0.4);
    pal.hillFar = grey(pal.hillFar, 0.4);
    pal.hillNear = grey(pal.hillNear, 0.35);
  } else if (weatherId === 'mist') {
    pal.sky = pal.sky.map((c) => mix(c, [226, 232, 230], 0.45));
    pal.hillFar = mix(pal.hillFar, [214, 224, 222], 0.55);
    pal.hillNear = mix(pal.hillNear, [200, 216, 208], 0.3);
  } else if (weatherId === 'golden') {
    pal.sky[2] = mix(pal.sky[2], [255, 214, 140], 0.4);
    pal.water = mix(pal.water, [92, 150, 140], 0.25);
  }
  return pal;
}

/** Sun position: rises left, sets right, low and huge at the ends. */
export function sunPos(dayT) {
  const ang = Math.PI * (0.06 + dayT * 0.88);
  return {
    x: W * 0.5 - Math.cos(ang) * W * 0.42,
    y: WATER_Y - Math.sin(ang) * 330 - 18,
    r: 34 + (1 - Math.sin(ang)) * 20,
    low: 1 - Math.sin(ang),
  };
}

// Deterministic scenery scatter (trees, reeds, rocks, plants), seeded
// once so the shoreline never reshuffles between frames.
function scatter(seed, count, fn) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out = [];
  for (let i = 0; i < count; i++) out.push(fn(rnd, i));
  return out;
}
const FAR_TREES = scatter(12345, 90, (r) => ({ x: r() * W, s: 0.5 + r() * 0.9, lean: (r() - 0.5) * 0.08 }));
const NEAR_TREES = scatter(67890, 46, (r) => ({ x: r() * W, s: 0.8 + r() * 1.3, lean: (r() - 0.5) * 0.06 }));
const REEDS = scatter(24680, 44, (r) => ({ x: 396 + r() * 260, h: 34 + r() * 52, lean: (r() - 0.5) * 14, phase: r() * 6.28 }));
const FAR_REEDS = scatter(13579, 38, (r) => ({ x: 940 + r() * 340, h: 24 + r() * 38, lean: (r() - 0.5) * 10, phase: r() * 6.28 }));
const PLANTS = scatter(11223, 42, (r) => ({ x: 380 + r() * 880, h: 60 + r() * 150, phase: r() * 6.28, blades: 3 + (r() * 3 | 0) }));
const ROCKS = scatter(44556, 26, (r) => ({ x: 360 + r() * 900, w: 26 + r() * 70, h: 12 + r() * 30 }));
const STARS = scatter(99887, 90, (r) => ({ x: r() * W, y: r() * 300, r: 0.6 + r() * 1.5, tw: r() * 6.28 }));

function pine(ctx, x, baseY, s, color, lean) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.rotate(lean);
  ctx.fillStyle = color;
  ctx.fillRect(-1.6 * s, -10 * s, 3.2 * s, 10 * s);
  for (let i = 0; i < 3; i++) {
    const wdt = (26 - i * 6) * s;
    const y0 = -8 * s - i * 15 * s;
    ctx.beginPath();
    ctx.moveTo(-wdt / 2, y0);
    ctx.lineTo(0, y0 - 26 * s);
    ctx.lineTo(wdt / 2, y0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function hillPath(ctx, baseY, amp, seedOff) {
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 4);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY
      - Math.sin((x + seedOff) * 0.0042) * amp
      - Math.sin((x + seedOff) * 0.0113) * amp * 0.38
      - Math.sin((x + seedOff) * 0.027) * amp * 0.14;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y + 4);
  ctx.closePath();
}

/** Rod tip position given bend (0 relaxed … 1 fully loaded). */
export function rodTip(G) {
  const bend = G.rodBend ?? 0;
  const charge = G.phase === 'charging' ? G.power / 100 : 0;
  const castSwing = G.castSwing ?? 0; // -1 backswing … 1 follow-through
  const ang = -0.72 + bend * 0.62 - charge * 0.38 + castSwing * 0.85;
  const len = ROD_LEN * (1 - bend * 0.16);
  return {
    x: HAND.x + Math.cos(ang) * len,
    y: HAND.y + Math.sin(ang) * len,
    ang,
  };
}

/** Where the line currently ends: bobber, lure or hooked fish mouth. */
export function lineEnd(G) {
  if (G.hooked) {
    const h = G.hooked;
    const sp = SPECIES_BY_ID[h.fish.speciesId];
    const len = fishPixels(h.fish.cm, 0.92);
    return {
      x: h.x + Math.cos(h.angle) * len * 0.52,
      y: h.y + Math.sin(h.angle) * len * 0.52,
      sp,
    };
  }
  if (G.bobber.visible) return { x: G.bobber.x, y: G.bobber.y };
  return null;
}

/** Draw the whole lake scene for this frame. */
export function drawScene(ctx, G) {
  const pal = paletteAt(G.day.t, G.day.weatherId);
  const sun = sunPos(G.day.t);
  const t = G.time;

  // ---- sky ----
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, css(pal.sky[0]));
  sky.addColorStop(0.55, css(pal.sky[1]));
  sky.addColorStop(1, css(pal.sky[2]));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // Early stars at dawn/dusk.
  const starAlpha = clamp((Math.abs(G.day.t - 0.5) - 0.34) * 3.2, 0, 0.85);
  if (starAlpha > 0.02 && G.day.weatherId !== 'rain') {
    for (const s of STARS) {
      ctx.globalAlpha = starAlpha * (0.5 + 0.5 * Math.sin(t * 1.7 + s.tw));
      ctx.fillStyle = '#fff8e0';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- sun and its halo ----
  if (G.day.weatherId !== 'rain') {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.r * 5.2);
    halo.addColorStop(0, css(pal.sun, 0.55));
    halo.addColorStop(0.35, css(pal.sun, 0.18));
    halo.addColorStop(1, css(pal.sun, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - sun.r * 5.2, sun.y - sun.r * 5.2, sun.r * 10.4, sun.r * 10.4);
    ctx.fillStyle = css(pal.sun);
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, sun.r * 0.72, 0, Math.PI * 2); ctx.fill();
  }

  // ---- clouds ----
  for (const c of G.clouds) {
    const shade = G.day.weatherId === 'rain' ? 'rgba(90,104,118,0.8)' : 'rgba(255,252,246,0.78)';
    ctx.fillStyle = shade;
    for (const puff of c.puffs) {
      ctx.beginPath();
      ctx.ellipse(c.x + puff.dx * c.s, c.y + puff.dy * c.s, puff.r * c.s, puff.r * 0.52 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (sun.low > 0.45 && G.day.weatherId !== 'rain') {
      ctx.fillStyle = css(pal.sun, 0.20);
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 12 * c.s, 74 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- birds ----
  ctx.strokeStyle = 'rgba(30,44,58,0.75)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const b of G.birds) {
    const flap = Math.sin(t * 7 + b.phase) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 10 * b.s, b.y + flap * b.s);
    ctx.quadraticCurveTo(b.x - 3 * b.s, b.y - 3 * b.s, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3 * b.s, b.y - 3 * b.s, b.x + 10 * b.s, b.y + flap * b.s);
    ctx.stroke();
  }

  // ---- hills and forest ----
  hillPath(ctx, WATER_Y - 118, 64, 900);
  ctx.fillStyle = css(pal.hillFar, 0.85);
  ctx.fill();
  for (const tr of FAR_TREES) {
    const baseY = WATER_Y - 118
      - Math.sin((tr.x + 900) * 0.0042) * 64
      - Math.sin((tr.x + 900) * 0.0113) * 24 + 14;
    pine(ctx, tr.x, baseY, tr.s * 0.8, css(pal.hillFar), tr.lean);
  }
  hillPath(ctx, WATER_Y - 52, 44, 2600);
  ctx.fillStyle = css(pal.hillNear);
  ctx.fill();
  for (const tr of NEAR_TREES) {
    if (tr.x < 330) continue; // keep the dock clearing open
    const baseY = WATER_Y - 52
      - Math.sin((tr.x + 2600) * 0.0042) * 44
      - Math.sin((tr.x + 2600) * 0.0113) * 17 + 16;
    pine(ctx, tr.x, baseY, tr.s, css(mix(pal.hillNear, [18, 44, 40], 0.45)), tr.lean);
  }

  // A tiny cabin with a lit window on the far shore.
  drawCabin(ctx, 1086, WATER_Y - 66, G.day.t, pal);

  // ---- water body ----
  const water = ctx.createLinearGradient(0, WATER_Y, 0, H);
  water.addColorStop(0, css(pal.water, 0.94));
  water.addColorStop(0.35, css(mix(pal.water, pal.deep, 0.55), 0.97));
  water.addColorStop(1, css(pal.deep));
  ctx.fillStyle = water;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sun glitter path on the surface.
  if (G.day.weatherId !== 'rain') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 46; i++) {
      const yy = WATER_Y + 6 + i * 6.4;
      const spread = 26 + i * 3.4;
      const wob = Math.sin(t * 2.1 + i * 1.7) * spread * 0.5;
      const wdt = (14 + ((i * 37) % 40)) * (0.6 + sun.low);
      ctx.fillStyle = css(pal.sun, 0.16 * (1 - i / 52));
      ctx.beginPath();
      ctx.ellipse(sun.x + wob, yy, wdt, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Light shafts under the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x0 = 480 + i * 170 + Math.sin(t * 0.22 + i) * 22;
    const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
    grad.addColorStop(0, css(pal.sun, 0.10));
    grad.addColorStop(1, css(pal.sun, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x0, WATER_Y);
    ctx.lineTo(x0 + 54, WATER_Y);
    ctx.lineTo(x0 + 130, H);
    ctx.lineTo(x0 + 30, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // ---- underwater scenery ----
  ctx.fillStyle = css(mix(pal.deep, [10, 26, 34], 0.6));
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, H - 26 - Math.sin(x * 0.006 + 2) * 16 - Math.sin(x * 0.017) * 7);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();

  for (const rock of ROCKS) {
    ctx.fillStyle = 'rgba(24,44,54,0.85)';
    ctx.beginPath();
    ctx.ellipse(rock.x, H - 30, rock.w / 2, rock.h / 2, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,190,190,0.16)';
    ctx.beginPath();
    ctx.ellipse(rock.x - rock.w * 0.12, H - 30 - rock.h * 0.28, rock.w * 0.3, rock.h * 0.22, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying weed beds.
  for (const p of PLANTS) {
    for (let b = 0; b < p.blades; b++) {
      const bx = p.x + (b - p.blades / 2) * 7;
      const sway = Math.sin(t * 0.9 + p.phase + b) * 13;
      ctx.strokeStyle = b % 2 ? 'rgba(38,104,84,0.55)' : 'rgba(52,128,96,0.45)';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, H - 24);
      ctx.quadraticCurveTo(bx + sway * 0.4, H - 24 - p.h * 0.55, bx + sway, H - 24 - p.h);
      ctx.stroke();
    }
  }

  // Ambient cruising fish (silhouettes with a hint of colour).
  for (const f of G.ambientFish) {
    const sp = SPECIES_BY_ID[f.speciesId];
    drawFish(ctx, sp, f.x, f.y, {
      len: f.len, flip: f.dir < 0, wiggle: f.wiggle, bend: 0.55,
      silhouette: 'rgba(14,40,54,0.55)', alpha: 0.8,
    });
  }

  // The approaching shadow during the wait, and the hooked fighter.
  if (G.shadowFish) {
    const s = G.shadowFish;
    const sp = SPECIES_BY_ID[s.fish.speciesId];
    drawFish(ctx, sp, s.x, s.y, {
      len: fishPixels(s.fish.cm, 0.9), flip: s.flip, wiggle: s.wiggle,
      bend: 0.6, silhouette: 'rgba(10,34,48,0.78)', mouthOpen: s.mouth,
    });
  }
  if (G.hooked) {
    const h = G.hooked;
    const sp = SPECIES_BY_ID[h.fish.speciesId];
    // Halo so the fighter pops against the deep water.
    const halo = ctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, 150);
    halo.addColorStop(0, 'rgba(190,240,230,0.20)');
    halo.addColorStop(1, 'rgba(190,240,230,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(h.x - 150, h.y - 150, 300, 300);
    drawFish(ctx, sp, h.x, h.y, {
      len: fishPixels(h.fish.cm, 0.92), angle: h.angle, flip: h.flip,
      wiggle: h.wiggle, bend: 0.55 + h.tension * 0.45,
      mouthOpen: 0.55, glow: 0.9,
    });
  }

  // ---- surface detail ----
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const yy = WATER_Y + 8 + ((i * 53) % 120);
    const xx = ((i * 197 + t * (14 + (i % 5) * 5)) % (W + 120)) - 60;
    const len = 26 + (i % 4) * 16;
    ctx.globalAlpha = 0.10 + 0.16 * Math.abs(Math.sin(t * 0.8 + i));
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.quadraticCurveTo(xx + len / 2, yy - 2.4, xx + len, yy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Bright surface line.
  const surf = ctx.createLinearGradient(0, 0, W, 0);
  surf.addColorStop(0, 'rgba(255,255,255,0.05)');
  surf.addColorStop(0.5, css(pal.sun, 0.5));
  surf.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = surf;
  ctx.fillRect(0, WATER_Y - 1.5, W, 3);

  // Ripples.
  for (const r of G.ripples) {
    const p = r.age / r.life;
    ctx.strokeStyle = `rgba(240,252,255,${(1 - p) * 0.55})`;
    ctx.lineWidth = 2;
    const rippleR = Math.max(1, 8 + p * r.maxR);
    ctx.beginPath();
    ctx.ellipse(r.x, WATER_Y + 3, rippleR, rippleR * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Reeds at the two shallow edges.
  drawReeds(ctx, REEDS, t, pal);
  drawReeds(ctx, FAR_REEDS, t + 2, pal);

  // Aim marker while choosing a cast.
  if ((G.phase === 'idle' || G.phase === 'charging') && G.mode === 'play') {
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    ctx.strokeStyle = 'rgba(255,217,122,0.9)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.ellipse(G.aimX, WATER_Y + 4, 44 * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,217,122,0.9)';
    ctx.beginPath(); ctx.arc(G.aimX, WATER_Y + 4, 3, 0, Math.PI * 2); ctx.fill();
  }

  // Bobber and the bait hanging under it.
  if (G.bobber.visible && !G.hooked) {
    const b = G.bobber;
    const bobY = b.y + Math.sin(t * 2.6 + b.x) * 1.6 + (b.dip || 0);
    // Leader line down to the bait at lure depth.
    const baitY = WATER_Y + 14 + G.lureDepth * 210;
    ctx.strokeStyle = 'rgba(240,248,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(b.x, bobY + 6);
    ctx.quadraticCurveTo(b.x + Math.sin(t * 1.3) * 6, (bobY + baitY) / 2, b.x + Math.sin(t * 1.7) * 9, baitY);
    ctx.stroke();
    const bait = BAIT_BY_ID[G.save.bait];
    ctx.fillStyle = bait.color;
    ctx.beginPath();
    ctx.ellipse(b.x + Math.sin(t * 1.7) * 9, baitY + 4, 5, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    // Bobber: red top, white belly, tiny stem.
    ctx.save();
    ctx.translate(b.x, bobY);
    ctx.rotate(Math.sin(t * 2.2) * 0.14 + (b.dip || 0) * 0.02);
    ctx.fillStyle = '#f6f1e2';
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e85454';
    ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.4, -17, 2.8, 9);
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath(); ctx.arc(0, -18, 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ---- dock, fisher, rod, line ----
  drawDock(ctx, G, pal);
  drawFisher(ctx, G, pal);
  drawRodAndLine(ctx, G);

  // ---- particles ----
  for (const p of G.particles) {
    const lifeP = 1 - p.age / p.life;
    if (p.kind === 'drop') {
      ctx.fillStyle = `rgba(225,246,255,${lifeP * 0.9})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,227,150,${lifeP})`;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 6);
      ctx.fillRect(-p.r, -1, p.r * 2, 2);
      ctx.fillRect(-1, -p.r, 2, p.r * 2);
      ctx.restore();
    } else if (p.kind === 'bubble') {
      ctx.strokeStyle = `rgba(210,242,248,${lifeP * 0.7})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = `rgba(214,164,90,${lifeP * 0.9})`;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.age * 3 + p.x);
      ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // Floating score text.
  for (const f of G.floaters) {
    const p = f.age / f.life;
    ctx.save();
    ctx.globalAlpha = 1 - p * p;
    ctx.font = `700 ${f.size || 22}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = f.color || '#ffd97a';
    ctx.fillText(f.text, f.x, f.y - p * 56);
    ctx.restore();
  }

  // ---- weather overlays ----
  if (G.day.weatherId === 'rain') {
    ctx.strokeStyle = 'rgba(200,226,244,0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 110; i++) {
      const x = ((i * 137 + t * 260) % (W + 80)) - 40;
      const y = ((i * 89 + t * 620) % (H + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
  }
  if (G.day.weatherId === 'mist') {
    for (let i = 0; i < 4; i++) {
      const yy = WATER_Y - 26 - i * 34;
      const xx = Math.sin(t * 0.11 + i * 1.8) * 90;
      const grad = ctx.createLinearGradient(0, yy - 22, 0, yy + 22);
      grad.addColorStop(0, 'rgba(238,244,242,0)');
      grad.addColorStop(0.5, 'rgba(238,244,242,0.30)');
      grad.addColorStop(1, 'rgba(238,244,242,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(xx - 120, yy - 22, W + 240, 44);
    }
  }

  // Vignette to seat the scene.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(6,14,22,0)');
  vig.addColorStop(1, 'rgba(6,14,22,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

function drawCabin(ctx, x, y, dayT, pal) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(52,40,34,0.95)';
  ctx.fillRect(-26, -26, 52, 30);
  ctx.fillStyle = 'rgba(38,30,28,0.98)';
  ctx.beginPath();
  ctx.moveTo(-32, -26); ctx.lineTo(0, -48); ctx.lineTo(32, -26); ctx.closePath();
  ctx.fill();
  const lit = dayT < 0.14 || dayT > 0.8;
  ctx.fillStyle = lit ? '#ffd97a' : css(pal.sky[1]);
  ctx.fillRect(-14, -18, 11, 12);
  ctx.fillRect(6, -18, 11, 12);
  if (lit) {
    const glow = ctx.createRadialGradient(0, -12, 2, 0, -12, 46);
    glow.addColorStop(0, 'rgba(255,217,122,0.4)');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-46, -58, 92, 92);
  }
  // Chimney smoke curls.
  ctx.fillStyle = 'rgba(240,240,238,0.35)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(16 + i * 5, -52 - i * 11, 4 + i * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawReeds(ctx, reeds, t, pal) {
  for (const r of reeds) {
    const sway = Math.sin(t * 1.1 + r.phase) * 5;
    ctx.strokeStyle = 'rgba(58,110,78,0.9)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r.x, WATER_Y + 16);
    ctx.quadraticCurveTo(r.x + r.lean * 0.4, WATER_Y - r.h * 0.55, r.x + r.lean + sway, WATER_Y - r.h);
    ctx.stroke();
    // Cattail head on some.
    if ((r.x | 0) % 3 === 0) {
      ctx.fillStyle = '#6e4a2e';
      ctx.beginPath();
      ctx.ellipse(r.x + r.lean + sway, WATER_Y - r.h + 8, 3.2, 10, (r.lean + sway) * 0.01, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void pal;
}

function drawDock(ctx, G, pal) {
  const t = G.time;
  // Posts going into the water.
  ctx.fillStyle = '#4c3a2a';
  for (const px of [36, 150, 262, 356]) {
    ctx.fillRect(px, DOCK_Y, 15, 190);
    ctx.fillStyle = 'rgba(30,22,16,0.55)';
    ctx.fillRect(px + 9, DOCK_Y, 6, 190);
    ctx.fillStyle = '#4c3a2a';
  }
  // Cross braces.
  ctx.strokeStyle = 'rgba(66,50,36,0.9)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(44, DOCK_Y + 150); ctx.lineTo(268, DOCK_Y + 24);
  ctx.moveTo(158, DOCK_Y + 168); ctx.lineTo(362, DOCK_Y + 40);
  ctx.stroke();
  // Deck planks.
  for (let i = 0; i < 9; i++) {
    const x = -8 + i * 46;
    ctx.fillStyle = i % 2 ? '#7a5c3e' : '#86684a';
    ctx.fillRect(x, DOCK_Y - 13, 43, 15);
    ctx.fillStyle = 'rgba(255,230,190,0.14)';
    ctx.fillRect(x, DOCK_Y - 13, 43, 3);
  }
  ctx.fillStyle = '#5d4630';
  ctx.fillRect(-8, DOCK_Y + 2, 412, 9);
  // A lantern on a post at the dock end, lit at dawn and dusk.
  const lx = 384, ly = DOCK_Y - 96;
  ctx.fillStyle = '#4c3a2a';
  ctx.fillRect(lx - 4, ly, 8, 96);
  const lit = G.day.t < 0.16 || G.day.t > 0.76 || G.day.weatherId === 'mist';
  if (lit) {
    const flicker = 0.85 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.05;
    const glow = ctx.createRadialGradient(lx, ly - 12, 2, lx, ly - 12, 92 * flicker);
    glow.addColorStop(0, 'rgba(255,214,130,0.55)');
    glow.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 96, ly - 108, 192, 192);
    // Moths around the lantern — the cove's namesake.
    for (let i = 0; i < 5; i++) {
      const ang = t * (1.6 + i * 0.37) + i * 1.9;
      const rad = 20 + Math.sin(t * 2.3 + i * 2.1) * 9;
      const mx = lx + Math.cos(ang) * rad;
      const my = ly - 12 + Math.sin(ang * 1.4) * rad * 0.55;
      ctx.fillStyle = 'rgba(255,246,220,0.95)';
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.sin(t * 18 + i) * 0.7);
      ctx.beginPath(); ctx.ellipse(-3, 0, 4.4, 2, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(3, 0, 4.4, 2, 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  ctx.fillStyle = '#2e2620';
  ctx.fillRect(lx - 9, ly - 26, 18, 24);
  ctx.fillStyle = lit ? '#ffd97a' : '#9db3ba';
  ctx.fillRect(lx - 6, ly - 23, 12, 18);
  ctx.beginPath();
  ctx.moveTo(lx - 12, ly - 26); ctx.lineTo(lx, ly - 38); ctx.lineTo(lx + 12, ly - 26);
  ctx.closePath();
  ctx.fillStyle = '#2e2620';
  ctx.fill();
  // Cooler box and a bucket on the deck, filling as you keep fish.
  const kept = G.day.cooler.length;
  ctx.fillStyle = '#3f7d8c';
  ctx.fillRect(66, DOCK_Y - 45, 62, 33);
  ctx.fillStyle = '#e8f0ee';
  ctx.fillRect(62, DOCK_Y - 52, 70, 10);
  ctx.strokeStyle = 'rgba(20,40,48,0.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(66, DOCK_Y - 45, 62, 33);
  if (kept > 0) {
    ctx.fillStyle = '#ffd97a';
    ctx.font = '700 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(kept), 97, DOCK_Y - 24);
  }
  // Tackle crate.
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(150, DOCK_Y - 38, 48, 26);
  ctx.strokeStyle = 'rgba(52,38,24,0.8)';
  ctx.strokeRect(150, DOCK_Y - 38, 48, 26);
  ctx.beginPath();
  ctx.moveTo(150, DOCK_Y - 25); ctx.lineTo(198, DOCK_Y - 25);
  ctx.stroke();
  void pal;
}

function drawFisher(ctx, G, pal) {
  const t = G.time;
  const lean = (G.rodBend ?? 0) * 10 - (G.phase === 'charging' ? G.power * 0.05 : 0);
  const breathe = Math.sin(t * 1.6) * 1.4;
  const fx = 268 + lean;
  const feetY = DOCK_Y - 13;
  const hipY = feetY - 52 + breathe * 0.4;
  const shoulderY = hipY - 46 + breathe;
  const headY = shoulderY - 24;

  ctx.save();
  ctx.lineCap = 'round';
  // Legs in waders and boots.
  ctx.strokeStyle = '#3d4a42';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(fx - 4, hipY); ctx.lineTo(fx - 14, feetY - 4);
  ctx.moveTo(fx + 8, hipY); ctx.lineTo(fx + 18, feetY - 4);
  ctx.stroke();
  ctx.fillStyle = '#2c2620';
  ctx.fillRect(fx - 24, feetY - 7, 22, 8);
  ctx.fillRect(fx + 8, feetY - 7, 24, 8);
  // Coat: a warm rust parka with a cream scarf.
  const coat = ctx.createLinearGradient(fx - 22, shoulderY, fx + 24, hipY + 16);
  coat.addColorStop(0, '#c96f4a');
  coat.addColorStop(1, '#a85434');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(fx - 20, hipY + 14);
  ctx.quadraticCurveTo(fx - 26, shoulderY + 8, fx - 13, shoulderY - 6);
  ctx.quadraticCurveTo(fx + 6, shoulderY - 13, fx + 17, shoulderY - 4);
  ctx.quadraticCurveTo(fx + 24, shoulderY + 22, fx + 19, hipY + 14);
  ctx.quadraticCurveTo(fx, hipY + 22, fx - 20, hipY + 14);
  ctx.closePath();
  ctx.fill();
  // Pocket and buttons.
  ctx.fillStyle = 'rgba(90,44,26,0.65)';
  ctx.fillRect(fx - 15, hipY - 8, 15, 13);
  ctx.fillStyle = '#f4ecd8';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(fx + 11, shoulderY + 10 + i * 15, 2.1, 0, Math.PI * 2); ctx.fill();
  }
  // Scarf tails fluttering.
  ctx.strokeStyle = '#e8d9a8';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(fx + 4, shoulderY - 8);
  ctx.quadraticCurveTo(
    fx - 16 - Math.sin(t * 2.4) * 5, shoulderY + 8,
    fx - 24 - Math.sin(t * 2.4 + 1) * 7, shoulderY + 26 + Math.cos(t * 3) * 3);
  ctx.stroke();
  // Head, hair, wide-brim hat.
  ctx.fillStyle = '#eebd96';
  ctx.beginPath(); ctx.arc(fx + 5, headY, 15, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a4030';
  ctx.beginPath(); ctx.arc(fx - 3, headY + 5, 11, Math.PI * 0.55, Math.PI * 1.5); ctx.fill();
  // Eye looking toward the water; blinks occasionally.
  const blink = (t % 3.7) < 0.11;
  ctx.strokeStyle = '#33261e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (blink) {
    ctx.moveTo(fx + 12, headY - 1); ctx.lineTo(fx + 17, headY - 1);
  } else {
    ctx.fillStyle = '#33261e';
    ctx.beginPath(); ctx.arc(fx + 14.5, headY - 1.5, 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.stroke();
  // Smile grows while a fish is on.
  ctx.beginPath();
  ctx.arc(fx + 11, headY + 5, 5, 0.15 * Math.PI, (G.hooked ? 0.75 : 0.55) * Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#e8d9a8';
  ctx.beginPath(); ctx.ellipse(fx + 4, headY - 11, 27, 6.5, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9c48c';
  ctx.beginPath();
  ctx.moveTo(fx - 13, headY - 11);
  ctx.quadraticCurveTo(fx + 3, headY - 32, fx + 20, headY - 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a85434';
  ctx.fillRect(fx - 13, headY - 15, 33, 5);
  // Arms reaching to the rod grip.
  ctx.strokeStyle = '#b85f3c';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(fx + 13, shoulderY + 4);
  ctx.quadraticCurveTo(fx + 30, shoulderY + 26, HAND.x + lean * 0.4, HAND.y);
  ctx.stroke();
  ctx.strokeStyle = '#a85434';
  ctx.beginPath();
  ctx.moveTo(fx + 8, shoulderY + 10);
  ctx.quadraticCurveTo(fx + 24, shoulderY + 38, HAND.x - 16 + lean * 0.4, HAND.y + 13);
  ctx.stroke();
  ctx.fillStyle = '#eebd96';
  ctx.beginPath(); ctx.arc(HAND.x + lean * 0.4, HAND.y, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  void pal;
}

function drawRodAndLine(ctx, G) {
  const tip = rodTip(G);
  const bend = G.rodBend ?? 0;
  // Rod blank as a quadratic curve; more bend = deeper curve.
  const midX = HAND.x + Math.cos(tip.ang - 0.22 + bend * 0.3) * ROD_LEN * 0.55;
  const midY = HAND.y + Math.sin(tip.ang - 0.22 + bend * 0.3) * ROD_LEN * 0.55;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6e4a2e';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(HAND.x - 26, HAND.y + 20);
  ctx.lineTo(HAND.x + 6, HAND.y - 4);
  ctx.stroke();
  // Reel.
  ctx.fillStyle = '#37424c';
  ctx.beginPath(); ctx.arc(HAND.x + 2, HAND.y + 14, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9d4da';
  ctx.beginPath(); ctx.arc(HAND.x + 2, HAND.y + 14, 6, 0, Math.PI * 2); ctx.fill();
  if (G.reeling) {
    const a = G.time * 22;
    ctx.strokeStyle = '#37424c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(HAND.x + 2, HAND.y + 14);
    ctx.lineTo(HAND.x + 2 + Math.cos(a) * 16, HAND.y + 14 + Math.sin(a) * 16);
    ctx.stroke();
    ctx.fillStyle = '#e85454';
    ctx.beginPath();
    ctx.arc(HAND.x + 2 + Math.cos(a) * 17, HAND.y + 14 + Math.sin(a) * 17, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const blank = ctx.createLinearGradient(HAND.x, HAND.y, tip.x, tip.y);
  blank.addColorStop(0, '#8a5a34');
  blank.addColorStop(1, '#d9b47c');
  ctx.strokeStyle = blank;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(HAND.x, HAND.y);
  ctx.quadraticCurveTo(midX, midY, tip.x, tip.y);
  ctx.stroke();
  // Line guides.
  ctx.strokeStyle = 'rgba(220,232,238,0.85)';
  ctx.lineWidth = 1.6;
  for (const s of [0.35, 0.58, 0.8, 1]) {
    const px = (1 - s) * (1 - s) * HAND.x + 2 * (1 - s) * s * midX + s * s * tip.x;
    const py = (1 - s) * (1 - s) * HAND.y + 2 * (1 - s) * s * midY + s * s * tip.y;
    ctx.beginPath(); ctx.arc(px, py + 4, 3.4 - s * 1.2, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // The line itself: a catenary-ish curve whose sag shrinks with tension.
  const end = lineEnd(G);
  if (end && G.phase !== 'idle' && G.phase !== 'charging') {
    const tension = G.hooked ? G.hooked.tension : 0.25;
    const sag = (1 - tension) * 46 + 4;
    const ctrlX = (tip.x + end.x) / 2;
    const ctrlY = Math.max(tip.y, end.y) + sag;
    ctx.save();
    ctx.strokeStyle = tension > 0.82 ? 'rgba(255,150,130,0.95)' : 'rgba(244,250,252,0.88)';
    ctx.lineWidth = tension > 0.82 ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, end.x, end.y);
    ctx.stroke();
    ctx.restore();
  } else if (G.phase === 'idle' || G.phase === 'charging') {
    // Lure dangling from the tip while you aim.
    const sway = Math.sin(G.time * 1.8) * 7;
    const lx = tip.x + sway;
    const ly = tip.y + 44 + Math.cos(G.time * 1.8) * 4;
    ctx.strokeStyle = 'rgba(244,250,252,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(tip.x + sway * 0.4, tip.y + 24, lx, ly);
    ctx.stroke();
    ctx.fillStyle = '#e85454';
    ctx.beginPath(); ctx.arc(lx, ly + 5, 6, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6f1e2';
    ctx.beginPath(); ctx.arc(lx, ly + 5, 6, 0, Math.PI); ctx.fill();
  }
}
