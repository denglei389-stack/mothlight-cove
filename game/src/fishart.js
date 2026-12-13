// Procedural fish portraits for Mothlight Cove.
//
// No sprites: every fish is drawn from its species data (shape ratios,
// colours, pattern kind) with canvas paths, so the same code paints the
// shadow under the bobber, the fighter on the line, the catch card and the
// journal. A per-fish "wiggle" phase bends the spine, so swimming and
// struggling read as motion rather than a sliding sticker.

import { clamp } from './rng.js';

/**
 * Draw one fish centred on (x, y), head pointing +x before rotation.
 *
 * opts:
 *   len        nose-to-tail-base length in px
 *   angle      rotation in radians
 *   flip       mirror vertically (fish facing left)
 *   wiggle     spine bend phase; advance it over time to swim
 *   bend       how hard the spine bends, 0..1 (struggling fish bend more)
 *   silhouette draw as a flat shadow in `silhouette` colour
 *   alpha      overall opacity
 *   mouthOpen  0..1, for the moment of the bite
 *   glow       draw the lantern dots lit (deep species at dusk)
 */
export function drawFish(ctx, sp, x, y, opts = {}) {
  const len = opts.len ?? 120;
  const h = len * sp.shape.bodyH;
  const wiggle = opts.wiggle ?? 0;
  const bend = opts.bend ?? 0.5;
  const sil = opts.silhouette || null;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(opts.angle ?? 0);
  if (opts.flip) ctx.scale(1, -1);
  ctx.globalAlpha *= opts.alpha ?? 1;

  const body = sil || sp.colors.body;
  const belly = sil || sp.colors.belly;
  const fin = sil || sp.colors.fin;
  const mark = sil || sp.colors.mark;

  // Spine offsets: the tail lags the head, like a real swimming stroke.
  const sway = (t) => Math.sin(wiggle - t * 2.4) * bend * len * 0.06 * t * t;

  const noseX = len * 0.5;
  const tailX = -len * 0.5;
  const snout = sp.shape.snout;

  // --- tail fin (behind the body) ---
  const tailLen = len * 0.24 * sp.shape.tail;
  const tailH = Math.min(h * 1.28, h * 0.95 * sp.shape.tail);
  const tx = tailX + sway(1) * 0.4;
  const ty = sway(1);
  ctx.fillStyle = fin;
  ctx.globalAlpha *= sil ? 1 : 0.92;
  ctx.beginPath();
  ctx.moveTo(tx + len * 0.04, ty);
  ctx.quadraticCurveTo(tx - tailLen * 0.55, ty - tailH * 0.62, tx - tailLen, ty - tailH * 0.55);
  ctx.quadraticCurveTo(tx - tailLen * 0.62, ty, tx - tailLen, ty + tailH * 0.55);
  ctx.quadraticCurveTo(tx - tailLen * 0.55, ty + tailH * 0.62, tx + len * 0.04, ty);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha /= sil ? 1 : 0.92;

  // --- body outline, sampled along the spine so it can bend ---
  const top = [];
  const bottom = [];
  const STEPS = 18;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS; // 0 at nose, 1 at tail base
    const px = noseX - t * len;
    // Body depth profile: full at the shoulder, tapering both ways.
    const profile = Math.sin(Math.PI * Math.pow(1 - t, 0.72)) ** 0.85;
    const headTaper = 1 - (1 - t) * 0; // kept simple; profile does the work
    const half = (h / 2) * Math.max(0.06, profile) * headTaper;
    const cy = sway(t);
    top.push([px, cy - half]);
    bottom.push([px, cy + half * 0.92]);
  }
  // Pointier snouts pull the nose forward and narrow the head.
  top[0][0] += snout * len * 0.10;
  bottom[0][0] += snout * len * 0.10;

  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) ctx.lineTo(top[i][0], top[i][1]);
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1]);
    ctx.closePath();
  };

  // Belly first, then the back colour over the top two thirds.
  bodyPath();
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, body);
  grad.addColorStop(0.55, body);
  grad.addColorStop(0.78, belly);
  grad.addColorStop(1, belly);
  ctx.fillStyle = grad;
  ctx.fill();

  // --- pattern, clipped to the body ---
  if (!sil && sp.pattern !== 'plain') {
    ctx.save();
    bodyPath();
    ctx.clip();
    ctx.fillStyle = mark;
    ctx.strokeStyle = mark;
    drawPattern(ctx, sp, len, h, sway);
    ctx.restore();
  }

  // A soft sheen along the flank sells the wet look.
  if (!sil) {
    ctx.save();
    bodyPath();
    ctx.clip();
    const sheen = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.25);
    sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-len * 0.6, -h * 0.55, len * 1.2, h * 0.85);
    ctx.restore();
  }

  // --- dorsal fin ---
  ctx.fillStyle = fin;
  ctx.globalAlpha *= sil ? 1 : 0.95;
  ctx.beginPath();
  const d0x = len * 0.16, d1x = -len * 0.30;
  ctx.moveTo(d0x, sway(0.34) - h * 0.40);
  ctx.quadraticCurveTo(len * -0.02, sway(0.5) - h * (0.66 + sp.shape.tail * 0.08), d1x, sway(0.8) - h * 0.26);
  ctx.quadraticCurveTo(-len * 0.05, sway(0.55) - h * 0.34, d0x, sway(0.34) - h * 0.40);
  ctx.closePath();
  ctx.fill();

  // --- pectoral fin, rowing with the wiggle ---
  const flap = Math.sin(wiggle * 1.7) * 0.35;
  ctx.save();
  ctx.translate(len * 0.20, sway(0.3) + h * 0.16);
  ctx.rotate(0.7 + flap);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-len * 0.16, h * 0.10, -len * 0.20, h * 0.34);
  ctx.quadraticCurveTo(-len * 0.05, h * 0.30, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha /= sil ? 1 : 0.95;

  // --- gill curve ---
  if (!sil) {
    ctx.strokeStyle = 'rgba(20,30,35,0.35)';
    ctx.lineWidth = Math.max(1, len * 0.012);
    ctx.beginPath();
    ctx.arc(len * 0.30, sway(0.2), h * 0.34, -1.1, 1.1);
    ctx.stroke();
  }

  // --- eye ---
  const eyeX = len * (0.32 + snout * 0.05);
  const eyeY = sway(0.14) - h * 0.13;
  const eyeR = Math.max(1.6, len * 0.022);
  if (sil) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(eyeX, eyeY, eyeR * 0.8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#f7f3e2';
    ctx.beginPath(); ctx.arc(eyeX, eyeY, eyeR * 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#18222a';
    ctx.beginPath(); ctx.arc(eyeX + eyeR * 0.25, eyeY, eyeR * 0.78, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(eyeX + eyeR * 0.5, eyeY - eyeR * 0.35, eyeR * 0.28, 0, Math.PI * 2); ctx.fill();
  }

  // --- mouth (opens for the bite) ---
  const open = clamp(opts.mouthOpen ?? 0, 0, 1);
  if (!sil) {
    ctx.strokeStyle = 'rgba(20,30,35,0.55)';
    ctx.lineWidth = Math.max(1, len * 0.014);
    ctx.beginPath();
    const mx = noseX + snout * len * 0.08;
    ctx.moveTo(mx, sway(0) - open * h * 0.10);
    ctx.quadraticCurveTo(mx - len * 0.05, sway(0) + h * 0.02, mx - len * 0.09, sway(0.05) + h * 0.05 + open * h * 0.08);
    ctx.stroke();
    if (open > 0.15) {
      ctx.fillStyle = 'rgba(90,30,40,0.75)';
      ctx.beginPath();
      ctx.ellipse(mx - len * 0.03, sway(0), len * 0.035, h * 0.11 * open, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- lantern glow dots ---
  if (sp.pattern === 'glow' && !sil) {
    const lit = opts.glow ?? 0.7;
    for (let i = 0; i < 7; i++) {
      const t = 0.18 + i * 0.11;
      const px = noseX - t * len;
      const py = sway(t) + h * 0.16;
      const r = len * 0.022;
      const halo = ctx.createRadialGradient(px, py, 0, px, py, r * 4.5);
      halo.addColorStop(0, `rgba(255,233,168,${0.85 * lit})`);
      halo.addColorStop(1, 'rgba(255,233,168,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(px, py, r * 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3c9';
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  ctx.restore();
}

/** Pattern painters; called with the body already clipped. */
function drawPattern(ctx, sp, len, h, sway) {
  const kind = sp.pattern;
  if (kind === 'bands') {
    ctx.globalAlpha *= 0.38;
    for (let i = 0; i < 5; i++) {
      const t = 0.16 + i * 0.17;
      const px = len * 0.5 - t * len;
      ctx.beginPath();
      ctx.ellipse(px, sway(t), len * 0.045, h * 0.55, 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha /= 0.38;
  } else if (kind === 'stripes') {
    ctx.globalAlpha *= 0.6;
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * h * 0.20;
      ctx.beginPath();
      ctx.moveTo(len * 0.46, sway(0.04) + off);
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        ctx.lineTo(len * 0.46 - t * len * 0.92, sway(t) + off * (1 - t * 0.5));
      }
      ctx.lineWidth = h * 0.09;
      ctx.stroke();
    }
    ctx.globalAlpha /= 0.6;
  } else if (kind === 'spots') {
    ctx.globalAlpha *= 0.65;
    // Deterministic pseudo-random spots from the species id, so a species
    // always wears the same coat in every portrait.
    let seed = 0;
    for (const ch of sp.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 26; i++) {
      const t = 0.08 + rnd() * 0.84;
      const px = len * 0.5 - t * len;
      const py = sway(t) + (rnd() - 0.62) * h * 0.72;
      const r = len * (0.012 + rnd() * 0.022);
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha /= 0.65;
  } else if (kind === 'chevrons') {
    ctx.globalAlpha *= 0.5;
    ctx.lineWidth = len * 0.028;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const t = 0.2 + i * 0.16;
      const px = len * 0.5 - t * len;
      ctx.beginPath();
      ctx.moveTo(px + len * 0.05, sway(t) - h * 0.34);
      ctx.lineTo(px - len * 0.03, sway(t));
      ctx.lineTo(px + len * 0.05, sway(t) + h * 0.34);
      ctx.stroke();
    }
    ctx.globalAlpha /= 0.5;
  } else if (kind === 'scales') {
    ctx.globalAlpha *= 0.35;
    ctx.lineWidth = Math.max(1, len * 0.01);
    const rows = 5, cols = 9;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = 0.12 + (c / cols) * 0.8;
        const px = len * 0.5 - t * len + (r % 2) * len * 0.03;
        const py = sway(t) - h * 0.34 + (r / (rows - 1)) * h * 0.62;
        ctx.beginPath();
        ctx.arc(px, py, len * 0.045, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.globalAlpha /= 0.35;
  }
  // 'glow' is painted after the body so its halos can spill outside.
}

/** Pixel length for a fish of `cm` at the given display scale. */
export function fishPixels(cm, scale = 1) {
  return clamp(34 + cm * 1.55, 46, 300) * scale;
}
