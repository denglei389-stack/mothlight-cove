// Interface: HUD, title, catch card, shop, journal, help and summary.
//
// Everything is drawn on the same canvas as the lake, in a warm
// parchment-and-gilt style that sits over the scene without hiding it:
// slim HUD bars at the edges during play, generous panels only when you
// have deliberately opened the shop or landed a fish.

import {
  FONT, INK, INK_DIM, GOLD, TEAL, panel, txt, wrapText, meter, chip,
  button, coinIcon, stars, divider, rr,
} from './draw.js';
import { drawFish, fishPixels } from './fishart.js';
import {
  SPECIES, SPECIES_BY_ID, RARITIES, BAITS, BAIT_BY_ID, TACKLE,
  WEATHER_BY_ID, zoneAt, formatKg,
} from './species.js';
import { clockLabel, lightName, coolerCapacity, coolerValue, dayWorth } from './state.js';
import { DEPTHS } from './gameplay.js';
import { W, H, WATER_Y } from './scene.js';
import { clamp } from './rng.js';

/** Draw whichever interface layer the current mode calls for. */
export function drawUI(ctx, G) {
  G.buttons = [];
  if (G.mode === 'title') {
    drawTitle(ctx, G);
  } else {
    drawHUD(ctx, G);
    if (G.mode === 'play') drawPlayPrompts(ctx, G);
    if (G.mode === 'catch') drawCatchCard(ctx, G);
    if (G.mode === 'shop') drawShop(ctx, G);
    if (G.mode === 'summary') drawSummary(ctx, G);
  }
  if (G.toast && G.mode !== 'title') drawToast(ctx, G);
  if (G.help) drawHelp(ctx, G);
}

// ------------------------------------------------------------------ HUD

function weatherIcon(ctx, id, x, y) {
  ctx.save();
  ctx.translate(x, y);
  if (id === 'clear' || id === 'golden') {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
      ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
      ctx.stroke();
    }
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
  } else if (id === 'rain') {
    ctx.fillStyle = '#c9d8e2';
    ctx.beginPath(); ctx.ellipse(0, -3, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8fc4e8';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath(); ctx.moveTo(dx, 5); ctx.lineTo(dx - 2.5, 12); ctx.stroke();
    }
  } else if (id === 'mist') {
    ctx.strokeStyle = 'rgba(230,240,240,0.9)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-12 + (i % 2) * 5, -6 + i * 7);
      ctx.lineTo(12 - (i % 2) * 4, -6 + i * 7);
      ctx.stroke();
    }
  } else { // breeze
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-13, -7 + i * 7);
      ctx.quadraticCurveTo(2, -11 + i * 7, 11, -7 + i * 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHUD(ctx, G) {
  const day = G.day;
  const weather = WEATHER_BY_ID[day.weatherId];
  // Left cluster: purse, cooler, day clock.
  panel(ctx, 16, 14, 548, 58, 14);
  coinIcon(ctx, 44, 43, 11);
  txt(ctx, String(G.save.money), 62, 50, { font: FONT.hud, color: GOLD });
  txt(ctx, 'coins', 62 + ctx.measureText(String(G.save.money)).width + 22, 50,
    { font: FONT.small, color: INK_DIM });
  // Cooler pips.
  const cap = coolerCapacity(G.save);
  txt(ctx, `Cooler ${day.cooler.length}/${cap}`, 176, 38, { font: FONT.small, color: INK_DIM });
  for (let i = 0; i < Math.min(cap, 12); i++) {
    const px = 176 + i * 13;
    ctx.fillStyle = i < day.cooler.length ? TEAL : 'rgba(244,236,216,0.22)';
    ctx.beginPath();
    ctx.ellipse(px + 4, 56, 5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px + 8, 56); ctx.lineTo(px + 12, 52.6); ctx.lineTo(px + 12, 59.4);
    ctx.closePath(); ctx.fill();
  }
  if (cap > 12) txt(ctx, `+${cap - 12}`, 176 + 12 * 13 + 4, 60, { font: FONT.tiny, color: INK_DIM });
  // Clock with a little sun arc.
  txt(ctx, `Day ${day.number} · ${clockLabel(day.t)}`, 452, 38,
    { font: FONT.hud, align: 'right' });
  txt(ctx, lightName(day.t), 452, 60, { font: FONT.small, color: INK_DIM, align: 'right' });
  ctx.strokeStyle = 'rgba(255,217,122,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(482, 52, 15, Math.PI, Math.PI * 2); ctx.stroke();
  const sunAng = Math.PI + day.t * Math.PI;
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(482 + Math.cos(sunAng) * 15, 52 + Math.sin(sunAng) * 15, 4.2, 0, Math.PI * 2);
  ctx.fill();
  weatherIcon(ctx, day.weatherId, 522, 34);
  txt(ctx, weather.name, 522, 64, { font: FONT.tiny, color: INK_DIM, align: 'center' });

  // Quest card under the HUD (only while fishing).
  if (G.mode === 'play') {
    const qw = 356;
    const qh = 34 + day.quests.length * 27;
    panel(ctx, 16, 82, qw, qh, 14);
    txt(ctx, 'Today’s quests', 34, 108, { font: FONT.h3, color: GOLD });
    day.quests.forEach((q, i) => {
      const y = 134 + i * 27;
      // Checkbox.
      rr(ctx, 34, y - 13, 16, 16, 4);
      ctx.strokeStyle = q.done ? TEAL : 'rgba(244,236,216,0.5)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (q.done) {
        ctx.strokeStyle = TEAL;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(37, y - 5); ctx.lineTo(41, y - 1); ctx.lineTo(48, y - 11);
        ctx.stroke();
      }
      const label = q.label.length > 34 ? `${q.label.slice(0, 33)}…` : q.label;
      txt(ctx, label, 58, y, {
        font: FONT.small, color: q.done ? INK_DIM : INK,
      });
      const prog = q.kind === 'weight'
        ? (q.done ? 'done' : `${q.target} kg`)
        : `${Math.min(q.progress, q.target)}/${q.target}`;
      txt(ctx, prog, 34 + qw - 78, y, { font: FONT.small, color: TEAL, align: 'right' });
      coinIcon(ctx, 34 + qw - 64, y - 5, 7);
      txt(ctx, String(q.reward), 34 + qw - 52, y, { font: FONT.small, color: GOLD });
    });
  }

  // Right buttons.
  const canOpen = G.mode === 'play' && G.phase === 'idle';
  button(G, ctx, W - 356, 14, 104, 44, 'Shop  [B]', 'shop', { disabled: !canOpen });
  button(G, ctx, W - 242, 14, 104, 44, 'Journal  [J]', 'journal', { disabled: !canOpen });
  button(G, ctx, W - 128, 14, 52, 44, '?', 'help', { font: FONT.h2 });
  button(G, ctx, W - 66, 14, 52, 44, G.save.sound ? '♪' : '∅', 'sound', { font: FONT.h2 });

  // Bottom-left: bait and depth selectors.
  if (G.mode === 'play') {
    const bait = BAIT_BY_ID[G.save.bait];
    panel(ctx, 16, H - 70, 372, 56, 13);
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.ellipse(40, H - 42, 6, 9, 0.5, 0, Math.PI * 2); ctx.fill();
    txt(ctx, bait.name, 56, H - 42, { font: FONT.h3 });
    txt(ctx, 'Q / E to change bait', 56, H - 23, { font: FONT.tiny, color: INK_DIM });
    txt(ctx, `Depth: ${DEPTHS[G.depthIndex].label}`, 372, H - 42,
      { font: FONT.h3, align: 'right', color: TEAL });
    txt(ctx, 'W / S', 372, H - 23, { font: FONT.tiny, color: INK_DIM, align: 'right' });
  }
}

function drawToast(ctx, G) {
  const text = G.toast.text;
  ctx.save();
  ctx.font = FONT.body;
  const w = Math.min(880, ctx.measureText(text).width + 48);
  const alpha = clamp(G.toast.t / 0.5, 0, 1);
  ctx.globalAlpha = alpha;
  panel(ctx, (W - w) / 2, 82, w, 44, 22);
  txt(ctx, text, W / 2, 110, { font: FONT.body, align: 'center' });
  ctx.restore();
}

// -------------------------------------------------------- play prompts

function promptPill(ctx, text, y = H - 64) {
  ctx.save();
  ctx.font = '700 19px Georgia, serif';
  const w = ctx.measureText(text).width + 52;
  panel(ctx, (W - w) / 2 + 60, y, w, 50, 25);
  txt(ctx, text, (W) / 2 + 60, y + 32, {
    font: '700 19px Georgia, serif', align: 'center',
  });
  ctx.restore();
}

function drawPlayPrompts(ctx, G) {
  const zone = zoneAt(G.aimX);
  if (G.phase === 'idle') {
    promptPill(ctx, `Aim: ${zone.name} — hold SPACE or mouse to cast`);
  } else if (G.phase === 'charging') {
    // Power meter with a tick where the aim marker sits.
    const x = W / 2 - 190, y = H - 118, w = 500;
    panel(ctx, x - 22, y - 40, w + 44, 104, 16);
    txt(ctx, 'CAST POWER', x, y - 14, { font: FONT.h3, color: GOLD });
    const need = ((G.aimX - 420) / 760) * 100;
    txt(ctx, `to reach ${zone.name}: ${Math.round(need)}%`, x + w, y - 14,
      { font: FONT.small, color: INK_DIM, align: 'right' });
    meter(ctx, x, y, w, 24, G.power / 100, {
      stops: [[0, '#7fd8c9'], [0.55, '#ffd97a'], [0.85, '#ff9a5c'], [1, '#e85454']],
      ticks: 10,
    });
    const tickX = x + (need / 100) * w;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(tickX, y - 6); ctx.lineTo(tickX - 6, y - 15); ctx.lineTo(tickX + 6, y - 15);
    ctx.closePath(); ctx.fill();
    txt(ctx, 'Release to cast!', x + w / 2, y + 52,
      { font: '700 18px Georgia, serif', align: 'center' });
  } else if (G.phase === 'casting') {
    promptPill(ctx, 'Away it goes…');
  } else if (G.phase === 'waiting') {
    promptPill(ctx, 'Wait for the bobber to plunge…  (R to reel in)');
  } else if (G.phase === 'bite') {
    const pulse = 1 + Math.sin(G.time * 18) * 0.04;
    ctx.save();
    ctx.translate(W / 2 + 60, H - 92);
    ctx.scale(pulse, pulse);
    panel(ctx, -190, -34, 380, 68, 34);
    txt(ctx, 'BITE!  PRESS SPACE!', 0, 9, {
      font: '700 30px Georgia, serif', align: 'center', color: GOLD,
    });
    ctx.restore();
  } else if (G.phase === 'fight') {
    drawFightMeters(ctx, G);
  }
}

function drawFightMeters(ctx, G) {
  const h = G.hooked;
  const sp = SPECIES_BY_ID[h.fish.speciesId];
  const x = W / 2 - 170, y = H - 142, w = 560;
  panel(ctx, x - 24, y - 44, w + 48, 128, 16);
  txt(ctx, `${sp.name} on the line!`, x, y - 16, { font: FONT.h3, color: GOLD });
  txt(ctx, `${h.dist.toFixed(1)} m out`, x + w, y - 16,
    { font: FONT.h3, color: TEAL, align: 'right' });

  txt(ctx, 'Tension', x, y + 14, { font: FONT.small, color: INK_DIM });
  meter(ctx, x + 86, y, w - 86, 20, clamp(h.tension, 0, 1), {
    stops: [[0, '#5fb6e8'], [0.45, '#7fd8c9'], [0.72, '#ffd97a'], [0.9, '#ff9a5c'], [1, '#e85454']],
    dangerFrom: 0.86,
  });
  if (h.tension >= 0.86) {
    txt(ctx, 'EASE OFF!', x + w - 4, y + 15, {
      font: '700 15px Georgia, serif', color: '#ffb0a0', align: 'right',
    });
  }
  txt(ctx, 'Stamina', x, y + 46, { font: FONT.small, color: INK_DIM });
  meter(ctx, x + 86, y + 32, w - 86, 16, clamp(h.stamina / h.staminaMax, 0, 1), {
    stops: [[0, '#e85454'], [0.5, '#ffb35c'], [1, '#7fd08a']],
  });
  const hint = h.slack > 0.4
    ? 'Slack line — reel, or it shakes free!'
    : h.state === 'run'
      ? 'It runs! Let it take line, then reel as it tires.'
      : h.state === 'jump'
        ? 'It leaps! Keep the line tight!'
        : 'Hold SPACE / mouse to reel. Release in the red.';
  txt(ctx, hint, x + w / 2, y + 72, {
    font: 'italic 16px Georgia, serif', align: 'center',
    color: h.slack > 0.4 ? '#ffb0a0' : INK_DIM,
  });
  // Slack warning bar.
  if (h.slack > 0.05) {
    meter(ctx, x + 86, y + 54, w - 86, 7, clamp(h.slack / 2.7, 0, 1), {
      stops: [[0, '#ffd97a'], [1, '#e85454']],
    });
  }
}

// ---------------------------------------------------------------- title

function drawTitle(ctx, G) {
  // Soft darkening at the top so the title sits on the dawn sky.
  const grad = ctx.createLinearGradient(0, 0, 0, 430);
  grad.addColorStop(0, 'rgba(10,22,36,0.55)');
  grad.addColorStop(1, 'rgba(10,22,36,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 430);

  txt(ctx, 'MOTHLIGHT COVE', W / 2, 128, {
    font: '700 76px Georgia, "Times New Roman", serif',
    align: 'center', color: '#fff3d0', shadowBlur: 14,
  });
  txt(ctx, 'a quiet fishing day, from first light to last', W / 2, 168, {
    font: 'italic 24px Georgia, serif', align: 'center', color: GOLD,
  });
  divider(ctx, W / 2 - 230, 196, 460);

  const weather = WEATHER_BY_ID[G.day.weatherId];
  panel(ctx, W / 2 - 330, 222, 660, 150, 18);
  txt(ctx, `Day ${G.day.number} · ${weather.name}`, W / 2, 258, {
    font: FONT.h2, align: 'center', color: TEAL,
  });
  wrapText(ctx,
    `${weather.note} Sixteen species haunt the cove, from pebblefins in the reeds ` +
    'to the Mothlight King in the deep. Land them, sell them, mend your tackle, ' +
    'and see what the day was worth by dusk.',
    W / 2 - 292, 288, 584, 24, { font: FONT.body, align: 'left', color: INK });
  // wrapText left-aligns; recentre by drawing within the panel is fine.

  button(G, ctx, W / 2 - 150, 398, 300, 62, 'Begin the day  ⏎', 'start',
    { primary: true, font: '700 23px Georgia, serif' });

  panel(ctx, W / 2 - 430, H - 118, 860, 92, 16);
  const lines = [
    ['Aim', 'Mouse or A / D', 118], ['Cast', 'Hold + release', 132],
    ['Hook', 'SPACE on the plunge', 172], ['Reel', 'Hold, mind tension', 162],
    ['Shop', 'B', 72], ['Journal', 'J', 92], ['Help', 'H', 52],
  ];
  let lx = W / 2 - 400;
  for (const [k, v, wdt] of lines) {
    txt(ctx, k, lx, H - 82, { font: FONT.h3, color: GOLD });
    txt(ctx, v, lx, H - 56, { font: FONT.small, color: INK_DIM });
    lx += wdt;
  }
  if (G.save.lifetime.caught > 0) {
    txt(ctx,
      `Lifetime: ${G.save.lifetime.caught} fish landed · ` +
      `${Object.keys(G.save.journal).length}/${SPECIES.length} species in the journal · ` +
      `${G.save.money} coins in the purse`,
      W / 2, H - 140, { font: FONT.small, align: 'center', color: INK_DIM });
  }
}

// ------------------------------------------------------------- catch card

function drawCatchCard(ctx, G) {
  const fish = G.lastCatch;
  if (!fish) return;
  const sp = SPECIES_BY_ID[fish.speciesId];
  const rarity = RARITIES[fish.rarity];
  ctx.fillStyle = 'rgba(8,18,28,0.42)';
  ctx.fillRect(0, 0, W, H);

  const x = W / 2 - 340, y = 108, w = 680, h = 560;
  panel(ctx, x, y, w, h, 22);
  // Rarity ribbon.
  ctx.save();
  rr(ctx, x, y, w, 64, 22);
  ctx.clip();
  const ribbon = ctx.createLinearGradient(x, 0, x + w, 0);
  ribbon.addColorStop(0, 'rgba(16,32,44,0)');
  ribbon.addColorStop(0.5, rarity.color + '55');
  ribbon.addColorStop(1, 'rgba(16,32,44,0)');
  ctx.fillStyle = ribbon;
  ctx.fillRect(x, y, w, 64);
  ctx.restore();

  txt(ctx, fish.trophy ? 'A TROPHY CATCH!' : 'CAUGHT!', W / 2, y + 44, {
    font: '700 30px Georgia, serif', align: 'center', color: GOLD,
  });
  if (G.lastCatchNew) {
    chip(ctx, '★ NEW SPECIES FOR THE JOURNAL', W / 2 - 132, y + 76, GOLD);
  }

  // The fish, large, over a painted pool.
  const poolY = y + 252;
  const pool = ctx.createRadialGradient(W / 2, poolY, 30, W / 2, poolY, 300);
  pool.addColorStop(0, 'rgba(95,182,232,0.35)');
  pool.addColorStop(1, 'rgba(95,182,232,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.ellipse(W / 2, poolY, 300, 108, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(180,230,240,0.35)';
  ctx.lineWidth = 2;
  for (const r of [120, 190, 258]) {
    ctx.beginPath(); ctx.ellipse(W / 2, poolY + 26, r, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
  }
  drawFish(ctx, sp, W / 2, poolY - 8, {
    len: fishPixels(fish.cm, 1.55), wiggle: G.time * 5, bend: 0.7,
    mouthOpen: 0.25, glow: 1,
  });

  txt(ctx, sp.name, W / 2, y + 392, { font: FONT.h1, align: 'center' });
  const chipW = chip(ctx, rarity.name.toUpperCase(), W / 2 - 168, y + 408, rarity.color);
  stars(ctx, W / 2 - 168 + chipW + 22, y + 420, rarity.stars, rarity.color, 10);
  txt(ctx, `${fish.cm} cm · ${formatKg(fish.kg)}`, W / 2 + 168, y + 426, {
    font: FONT.h3, align: 'right', color: TEAL,
  });
  wrapText(ctx, `“${sp.note}”`, x + 70, y + 456, w - 140, 22, {
    font: 'italic 16px Georgia, serif', color: INK_DIM,
  });

  // Value + cooler state: the catch, counted.
  const cap = coolerCapacity(G.save);
  coinIcon(ctx, x + 92, y + 471, 12);
  txt(ctx, `Worth ${fish.value} coins`, x + 112, y + 478, { font: FONT.h3, color: GOLD });
  txt(ctx, `Cooler ${G.day.cooler.length}/${cap} · landed today: ${G.day.landed}`,
    x + w - 70, y + 478, { font: FONT.body, align: 'right', color: INK_DIM });

  const full = G.day.cooler.length >= cap;
  button(G, ctx, x + 70, y + h - 72, 250, 52,
    full ? 'Cooler full!' : 'Keep it  [K]', 'keep',
    { primary: !full, disabled: full, font: '700 19px Georgia, serif' });
  button(G, ctx, x + w - 320, y + h - 72, 250, 52,
    'Release  [L]', 'release', { font: '700 19px Georgia, serif' });
}

// ------------------------------------------------------------------ shop

function drawShop(ctx, G) {
  ctx.fillStyle = 'rgba(8,18,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  const x = 56, y = 52, w = W - 112, h = H - 104;
  panel(ctx, x, y, w, h, 20);
  txt(ctx, G.shopTab === 'shop' ? 'The Tackle Shed' : 'The Angler’s Journal',
    x + 36, y + 52, { font: FONT.h1, color: GOLD });
  coinIcon(ctx, x + w - 250, y + 42, 12);
  txt(ctx, `${G.save.money} coins`, x + w - 230, y + 50, { font: FONT.h2, color: GOLD });
  button(G, ctx, x + 36, y + 70, 170, 42, 'Shop', 'tabShop',
    { primary: G.shopTab === 'shop' });
  button(G, ctx, x + 218, y + 70, 170, 42, 'Journal & Ledger', 'tabJournal',
    { primary: G.shopTab === 'journal' });
  button(G, ctx, x + w - 176, y + 70, 140, 42, 'Back  [Esc]', 'closeShop');

  if (G.shopTab === 'shop') drawShopTab(ctx, G, x, y, w, h);
  else drawJournalTab(ctx, G, x, y, w, h);
}

function drawShopTab(ctx, G, x, y, w, h) {
  const colY = y + 138;
  // --- left: sell the cooler + what the day is worth ---
  const lx = x + 36, lw = 330;
  txt(ctx, 'Sell your catch', lx, colY, { font: FONT.h2, color: TEAL });
  const cap = coolerCapacity(G.save);
  txt(ctx, `Cooler ${G.day.cooler.length}/${cap} fish`, lx, colY + 30,
    { font: FONT.body, color: INK_DIM });
  let ly = colY + 58;
  if (G.day.cooler.length === 0) {
    txt(ctx, 'Empty. The lake is waiting.', lx, ly + 16,
      { font: 'italic 15px Georgia, serif', color: INK_DIM });
    ly += 44;
  } else {
    const shown = G.day.cooler.slice(0, 7);
    for (const f of shown) {
      const sp = SPECIES_BY_ID[f.speciesId];
      drawFish(ctx, sp, lx + 34, ly + 12, { len: 58, wiggle: 1.2, bend: 0.3, glow: 0.7 });
      txt(ctx, sp.name, lx + 76, ly + 10, { font: FONT.small });
      txt(ctx, `${f.cm} cm · ${formatKg(f.kg)}`, lx + 76, ly + 28,
        { font: FONT.tiny, color: INK_DIM });
      txt(ctx, `${f.value}`, lx + lw - 8, ly + 18, {
        font: FONT.h3, color: GOLD, align: 'right',
      });
      ly += 42;
    }
    if (G.day.cooler.length > 7) {
      txt(ctx, `…and ${G.day.cooler.length - 7} more`, lx + 76, ly + 8,
        { font: FONT.small, color: INK_DIM });
      ly += 30;
    }
  }
  button(G, ctx, lx, ly + 8, lw, 50,
    `Sell all for ${coolerValue(G.day)} coins`, 'sell',
    { primary: G.day.cooler.length > 0, disabled: G.day.cooler.length === 0,
      font: '700 18px Georgia, serif' });
  drawLedger(ctx, G, lx, ly + 84, lw);

  // --- middle: tackle upgrades ---
  const mx = x + 404, mw = 360;
  txt(ctx, 'Tackle', mx, colY, { font: FONT.h2, color: TEAL });
  let my = colY + 24;
  for (const kind of ['rod', 'line', 'cooler']) {
    const ladder = TACKLE[kind];
    const current = ladder[G.save[kind]];
    const next = ladder[G.save[kind] + 1];
    panel(ctx, mx, my, mw, 118, 14);
    txt(ctx, kind.toUpperCase(), mx + 20, my + 30, { font: FONT.tiny, color: INK_DIM });
    txt(ctx, current.name, mx + 20, my + 56, { font: FONT.h3 });
    // Ladder pips.
    ladder.forEach((_, i) => {
      ctx.fillStyle = i <= G.save[kind] ? GOLD : 'rgba(244,236,216,0.25)';
      ctx.beginPath(); ctx.arc(mx + mw - 96 + i * 22, my + 26, 6, 0, Math.PI * 2); ctx.fill();
    });
    if (next) {
      wrapText(ctx, `Next: ${next.name} — ${next.desc}`, mx + 20, my + 80, mw - 150, 19,
        { font: FONT.small, color: INK_DIM });
      button(G, ctx, mx + mw - 128, my + 62, 108, 42, `${next.cost} ⛁`,
        `buy:${kind}`, { disabled: G.save.money < next.cost, primary: G.save.money >= next.cost });
    } else {
      txt(ctx, 'The finest there is.', mx + 20, my + 84,
        { font: 'italic 15px Georgia, serif', color: GOLD });
    }
    my += 132;
  }

  // --- right: bait ---
  const rx = x + 802, rw = w - 802 - 36;
  txt(ctx, 'Bait & lures', rx, colY, { font: FONT.h2, color: TEAL });
  let ry = colY + 24;
  for (const bait of BAITS) {
    const owned = G.save.baitOwned.includes(bait.id);
    const equipped = G.save.bait === bait.id;
    panel(ctx, rx, ry, rw, 76, 14);
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.ellipse(rx + 30, ry + 38, 8, 13, 0.5, 0, Math.PI * 2); ctx.fill();
    txt(ctx, bait.name, rx + 52, ry + 30, { font: FONT.h3 });
    wrapText(ctx, bait.desc, rx + 52, ry + 52, rw - 170, 18,
      { font: FONT.tiny, color: INK_DIM });
    if (equipped) {
      chip(ctx, 'TIED ON', rx + rw - 108, ry + 26, TEAL);
    } else if (owned) {
      button(G, ctx, rx + rw - 112, ry + 18, 92, 40, 'Tie on', `buy:bait:${bait.id}`);
    } else {
      button(G, ctx, rx + rw - 112, ry + 18, 92, 40, `${bait.cost} ⛁`,
        `buy:bait:${bait.id}`,
        { disabled: G.save.money < bait.cost, primary: G.save.money >= bait.cost });
    }
    ry += 88;
  }
  void h;
}

/** The day ledger: sold, quests, cooler — what the day was worth. */
function drawLedger(ctx, G, x, y, w) {
  const worth = dayWorth(G.day);
  panel(ctx, x, y, w, 168, 14);
  txt(ctx, `Day ${G.day.number} ledger`, x + 20, y + 32, { font: FONT.h3, color: GOLD });
  const rows = [
    ['Fish sold', worth.sold],
    ['Quest rewards', worth.quests],
    ['Still in cooler', worth.cooler],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 62 + i * 28;
    txt(ctx, label, x + 20, ry, { font: FONT.body, color: INK_DIM });
    txt(ctx, `${value}`, x + w - 20, ry, { font: FONT.body, align: 'right' });
  });
  divider(ctx, x + 20, y + 140, w - 40);
  txt(ctx, 'Day’s worth', x + 20, y + 162 - 4, { font: FONT.h3 });
  coinIcon(ctx, x + w - 92, y + 152, 9);
  txt(ctx, `${worth.total}`, x + w - 20, y + 158, {
    font: FONT.h2, color: GOLD, align: 'right',
  });
}

function drawJournalTab(ctx, G, x, y, w, h) {
  const gx = x + 36, gy = y + 138;
  const cellW = 196, cellH = 100, gap = 9;
  const discovered = Object.keys(G.save.journal).length;
  txt(ctx, `Species discovered: ${discovered} / ${SPECIES.length}`,
    gx, gy - 6, { font: FONT.h3, color: TEAL });
  SPECIES.forEach((sp, i) => {
    const cx = gx + (i % 4) * (cellW + gap);
    const cy = gy + 14 + Math.floor(i / 4) * (cellH + gap);
    const entry = G.save.journal[sp.id];
    panel(ctx, cx, cy, cellW, cellH, 12);
    if (entry) {
      drawFish(ctx, sp, cx + cellW / 2, cy + 36, {
        len: 108, wiggle: 1.4, bend: 0.35, glow: 0.8,
      });
      txt(ctx, sp.name, cx + cellW / 2, cy + 76, {
        font: '700 14px Georgia, serif', align: 'center',
        color: RARITIES[sp.rarity].color,
      });
      txt(ctx, `×${entry.count} · best ${entry.bestCm} cm`, cx + cellW / 2, cy + 93, {
        font: FONT.tiny, align: 'center', color: INK_DIM,
      });
    } else {
      drawFish(ctx, sp, cx + cellW / 2, cy + 36, {
        len: 108, wiggle: 1.4, bend: 0.35, silhouette: 'rgba(120,150,165,0.4)',
      });
      txt(ctx, '???', cx + cellW / 2, cy + 76, {
        font: '700 15px Georgia, serif', align: 'center', color: INK_DIM,
      });
      txt(ctx, `${RARITIES[sp.rarity].name} · ${sp.zone === 'any' ? 'anywhere' : sp.zone}`,
        cx + cellW / 2, cy + 93, { font: FONT.tiny, align: 'center', color: INK_DIM });
    }
  });

  // Right rail: ledger, quests, lifetime.
  const rx = gx + 4 * (cellW + gap) + 16;
  const rw = x + w - rx - 36;
  drawLedger(ctx, G, rx, gy + 8, rw);
  let ry = gy + 8 + 192;
  txt(ctx, 'Today’s quests', rx, ry, { font: FONT.h3, color: GOLD });
  ry += 12;
  for (const q of G.day.quests) {
    ry += 26;
    txt(ctx, `${q.done ? '✓' : '·'} ${q.label}`, rx, ry, {
      font: FONT.small, color: q.done ? TEAL : INK,
    });
    txt(ctx, `${Math.min(q.progress, q.target)}/${q.target} · ${q.reward}c`,
      rx + rw, ry, { font: FONT.tiny, color: INK_DIM, align: 'right' });
  }
  ry += 44;
  txt(ctx, 'Lifetime', rx, ry, { font: FONT.h3, color: GOLD });
  const life = G.save.lifetime;
  const lines = [
    `${life.caught} landed · ${life.released} released`,
    `${life.escaped} escaped · best fish ${life.bestValue} coins`,
    `${life.earned} coins earned all told`,
  ];
  lines.forEach((line, i) => {
    txt(ctx, line, rx, ry + 28 + i * 24, { font: FONT.small, color: INK_DIM });
  });
  // Recent log lines.
  const logY = y + h - 88;
  txt(ctx, 'Recent entries', gx, logY, { font: FONT.h3, color: GOLD });
  const recent = G.day.log.slice(-2);
  if (recent.length === 0) {
    txt(ctx, 'Nothing yet today. Cast a line.', gx, logY + 28,
      { font: 'italic 15px Georgia, serif', color: INK_DIM });
  }
  recent.forEach((line, i) => {
    txt(ctx, `· ${line}`, gx, logY + 28 + i * 24, { font: FONT.small, color: INK_DIM });
  });
}

// --------------------------------------------------------------- summary

function drawSummary(ctx, G) {
  ctx.fillStyle = 'rgba(8,14,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 380, y = 92, w = 760, h = 600;
  panel(ctx, x, y, w, h, 22);
  txt(ctx, `Dusk on Day ${G.day.number}`, W / 2, y + 58, {
    font: FONT.h1, align: 'center', color: GOLD,
  });
  txt(ctx, 'The moths come out. Here is what the day was worth.',
    W / 2, y + 90, { font: 'italic 17px Georgia, serif', align: 'center', color: INK_DIM });
  divider(ctx, x + 90, y + 112, w - 180);

  const worth = dayWorth(G.day);
  const rows = [
    [`Fish landed`, `${G.day.landed}  (${G.day.kept} kept, ${G.day.released} released, ${G.day.escaped} escaped)`],
    ['Sold at the shed', `${worth.sold} coins`],
    ['Quest rewards', `${worth.quests} coins`],
    [`Still in the cooler (${G.day.cooler.length} fish)`, `${worth.cooler} coins`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 152 + i * 40;
    txt(ctx, label, x + 80, ry, { font: FONT.body, color: INK_DIM });
    txt(ctx, value, x + w - 80, ry, { font: FONT.h3, align: 'right' });
  });
  divider(ctx, x + 90, y + 318, w - 180);
  txt(ctx, 'The day was worth', x + 80, y + 362, { font: FONT.h2 });
  coinIcon(ctx, x + w - 196, y + 352, 13);
  txt(ctx, `${worth.total} coins`, x + w - 80, y + 364, {
    font: '700 32px Georgia, serif', color: GOLD, align: 'right',
  });

  if (G.day.bestCatch) {
    const sp = SPECIES_BY_ID[G.day.bestCatch.speciesId];
    txt(ctx, 'Best catch of the day', x + 80, y + 416, { font: FONT.h3, color: TEAL });
    drawFish(ctx, sp, x + 190, y + 472, {
      len: fishPixels(G.day.bestCatch.cm, 1.05), wiggle: G.time * 4, bend: 0.6, glow: 0.9,
    });
    txt(ctx, `${sp.name} — ${G.day.bestCatch.cm} cm, ${formatKg(G.day.bestCatch.kg)}, ` +
      `${G.day.bestCatch.value} coins`,
      x + 330, y + 462, { font: FONT.body });
    txt(ctx, `Quests completed: ${G.day.quests.filter((q) => q.done).length} of ${G.day.quests.length}`,
      x + 330, y + 490, { font: FONT.body, color: INK_DIM });
  } else {
    txt(ctx, 'No fish today — but the lake was beautiful, and tomorrow is unwritten.',
      W / 2, y + 440, { font: 'italic 17px Georgia, serif', align: 'center', color: INK_DIM });
  }

  button(G, ctx, x + 80, y + h - 84, 290, 56,
    G.day.cooler.length ? 'Sell all & sleep' : 'Sleep', 'sellAndSleep',
    { primary: true, font: '700 19px Georgia, serif' });
  button(G, ctx, x + w - 370, y + h - 84, 290, 56,
    'Sleep, keep the cooler', 'nextDay', { font: '700 18px Georgia, serif' });
}

// ------------------------------------------------------------------ help

function drawHelp(ctx, G) {
  ctx.fillStyle = 'rgba(8,14,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  const x = W / 2 - 400, y = 84, w = 800, h = 620;
  panel(ctx, x, y, w, h, 22);
  txt(ctx, 'How to fish Mothlight Cove', W / 2, y + 56, {
    font: FONT.h1, align: 'center', color: GOLD,
  });
  const controls = [
    ['Aim', 'Mouse, or A / D — the gold ring marks the spot'],
    ['Cast', 'Hold SPACE (or mouse) to charge, release to throw'],
    ['Lure depth', 'W / S — shallow, mid-water, deep'],
    ['Bait', 'Q / E cycles the bait you own'],
    ['Hook', 'Press SPACE the instant the bobber plunges'],
    ['Reel', 'Hold SPACE to reel; release when tension is red'],
    ['Keep / release', 'K / L on the catch card'],
    ['Shop · Journal', 'B · J (from the dock, line out of water)'],
    ['End the day', 'N, or fish until dusk at 20:00'],
    ['Sound · Help', 'M · H'],
  ];
  controls.forEach(([k, v], i) => {
    const ry = y + 100 + i * 32;
    txt(ctx, k, x + 70, ry, { font: FONT.h3, color: TEAL });
    txt(ctx, v, x + 280, ry, { font: FONT.body });
  });
  divider(ctx, x + 90, y + 424, w - 180);
  wrapText(ctx,
    'Where you cast matters: reed beds hide small fry and the Gilded Sunperch at dawn; ' +
    'open water belongs to hunters; the deep shelf is cold, dark and rich. Match lure depth ' +
    'and bait to the fish you want, watch the weather, and never hold a running fish — ' +
    'a snapped line or a slack one both end the story. Sell at the shed, finish the day’s ' +
    'quests, and upgrade rod, line and cooler until the Mothlight King itself is landable.',
    x + 70, y + 452, w - 140, 23, { font: FONT.body, color: INK_DIM });
  button(G, ctx, W / 2 - 110, y + h - 60, 220, 48, 'Back to the lake', 'closeHelp',
    { primary: true, font: '700 18px Georgia, serif' });
}
