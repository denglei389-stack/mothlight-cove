// Small canvas drawing helpers shared by the scene and the interface:
// rounded panels, labelled bars, chips and clickable buttons.
//
// Buttons are immediate-mode: every frame the UI redraws them and pushes
// {x, y, w, h, action} into G.buttons; main.js hit-tests clicks against
// the most recent frame's list. No DOM, no retained widget tree.

export const FONT = {
  title: '700 64px Georgia, "Times New Roman", serif',
  h1: '700 34px Georgia, "Times New Roman", serif',
  h2: '700 24px Georgia, "Times New Roman", serif',
  h3: '700 18px Georgia, "Times New Roman", serif',
  body: '16px Georgia, "Times New Roman", serif',
  small: '14px Georgia, "Times New Roman", serif',
  tiny: '12px Georgia, "Times New Roman", serif',
  hud: '700 17px Georgia, "Times New Roman", serif',
};

export const INK = '#f4ecd8';
export const INK_DIM = 'rgba(244,236,216,0.72)';
export const PANEL = 'rgba(16,32,44,0.88)';
export const PANEL_EDGE = 'rgba(255,217,122,0.55)';
export const GOLD = '#ffd97a';
export const TEAL = '#7fd8c9';

/** Rounded-rectangle path (does not fill or stroke). */
export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** A translucent dark panel with a gilt edge and a soft shadow. */
export function panel(ctx, x, y, w, h, r = 16) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, r);
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Inner hairline, like a gilt frame.
  rr(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(4, r - 5));
  ctx.strokeStyle = 'rgba(255,217,122,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Text with an optional soft shadow; returns the measured width. */
export function txt(ctx, text, x, y, opts = {}) {
  ctx.save();
  ctx.font = opts.font || FONT.body;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'alphabetic';
  if (opts.shadow !== false) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = opts.shadowBlur ?? 4;
    ctx.shadowOffsetY = 1;
  }
  ctx.fillStyle = opts.color || INK;
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  ctx.fillText(text, x, y);
  const w = ctx.measureText(text).width;
  ctx.restore();
  return w;
}

/** Word-wrap `text` to `maxWidth`; returns the y after the last line. */
export function wrapText(ctx, text, x, y, maxWidth, lineHeight, opts = {}) {
  const words = String(text).split(/\s+/);
  let line = '';
  let cy = y;
  ctx.save();
  ctx.font = opts.font || FONT.body;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      txt(ctx, line, x, cy, opts);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) txt(ctx, line, x, cy, opts);
  ctx.restore();
  return cy + lineHeight;
}

/**
 * A labelled meter: track, gradient fill, optional danger zone at the
 * right end and tick marks. `value` is 0..1.
 */
export function meter(ctx, x, y, w, h, value, opts = {}) {
  const v = Math.max(0, Math.min(1, value));
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(8,18,26,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,236,216,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.dangerFrom !== undefined) {
    const dx = x + w * opts.dangerFrom;
    ctx.save();
    rr(ctx, x, y, w, h, h / 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(232,84,84,0.30)';
    ctx.fillRect(dx, y, x + w - dx, h);
    ctx.restore();
  }
  if (v > 0.005) {
    ctx.save();
    rr(ctx, x, y, w, h, h / 2);
    ctx.clip();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    const stops = opts.stops || [[0, '#7fd8c9'], [1, '#ffd97a']];
    for (const [at, color] of stops) grad.addColorStop(at, color);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w * v, h);
    // Gloss line.
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(x, y + 1.5, w * v, Math.max(2, h * 0.32));
    ctx.restore();
  }
  if (opts.ticks) {
    ctx.strokeStyle = 'rgba(244,236,216,0.4)';
    ctx.lineWidth = 1;
    for (let i = 1; i < opts.ticks; i++) {
      const tx = x + (w / opts.ticks) * i;
      ctx.beginPath();
      ctx.moveTo(tx, y + 2);
      ctx.lineTo(tx, y + h - 2);
      ctx.stroke();
    }
  }
}

/** A small pill label, e.g. a rarity tag. Returns its width. */
export function chip(ctx, text, x, y, color, opts = {}) {
  ctx.save();
  ctx.font = opts.font || '700 13px Georgia, serif';
  const w = ctx.measureText(text).width + 20;
  const h = 24;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(10,22,32,0.72)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  txt(ctx, text, x + w / 2, y + h / 2 + 1, {
    font: ctx.font, color, align: 'center', baseline: 'middle', shadow: false,
  });
  ctx.restore();
  return w;
}

/**
 * A clickable button. Registers itself in G.buttons for this frame and
 * highlights on hover (G.mouse). `action` is a string main.js dispatches.
 */
export function button(G, ctx, x, y, w, h, label, action, opts = {}) {
  const hover = !opts.disabled &&
    G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  if (!opts.disabled) G.buttons.push({ x, y, w, h, action });
  ctx.save();
  rr(ctx, x, y, w, h, 10);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  if (opts.disabled) {
    grad.addColorStop(0, 'rgba(70,84,94,0.85)');
    grad.addColorStop(1, 'rgba(48,60,70,0.85)');
  } else if (opts.primary) {
    grad.addColorStop(0, hover ? '#ffe3a0' : '#ffd97a');
    grad.addColorStop(1, hover ? '#f2b84e' : '#e0a63e');
  } else {
    grad.addColorStop(0, hover ? 'rgba(64,104,124,0.95)' : 'rgba(38,66,84,0.92)');
    grad.addColorStop(1, hover ? 'rgba(44,80,100,0.95)' : 'rgba(26,48,64,0.92)');
  }
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = opts.primary ? 'rgba(122,84,20,0.8)' : 'rgba(255,217,122,0.5)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  txt(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: opts.font || '700 16px Georgia, serif',
    color: opts.disabled ? 'rgba(244,236,216,0.45)' : opts.primary ? '#4a3410' : INK,
    align: 'center', baseline: 'middle', shadow: !opts.primary,
  });
  ctx.restore();
  return hover;
}

/** A little gold coin with a moth-wing stamp. */
export function coinIcon(ctx, x, y, r = 9) {
  ctx.save();
  const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  grad.addColorStop(0, '#ffeeb8');
  grad.addColorStop(0.7, '#f2c14e');
  grad.addColorStop(1, '#c98f24');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(122,84,20,0.75)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

/** Rarity stars, filled up to `n` of 5. */
export function stars(ctx, x, y, n, color, size = 9) {
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const cx = x + i * (size * 2 + 4);
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const ang = -Math.PI / 2 + (p * Math.PI) / 5;
      const rad = p % 2 === 0 ? size : size * 0.45;
      const px = cx + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (i < n) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(244,236,216,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A horizontal divider with a small diamond at its centre. */
export function divider(ctx, x, y, w) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,122,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w / 2 - 12, y);
  ctx.moveTo(x + w / 2 + 12, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.save();
  ctx.translate(x + w / 2, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-3.5, -3.5, 7, 7);
  ctx.restore();
  ctx.restore();
}
