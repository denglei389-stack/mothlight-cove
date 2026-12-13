// Mothlight Cove — entry point.
//
// Owns the canvas, the letterboxed 1280×800 stage, keyboard/mouse/touch
// input and the frame loop. All rules live in gameplay.js, all drawing in
// scene.js and ui.js; this file only translates between the browser and
// the game. URL parameters: ?seed=<text> replays a deterministic lake,
// ?shot=cover|fight|catch|shop|journal|title freezes a showcase scene.

import { createGame, update, pressAction, releaseAction, doAction } from './gameplay.js';
import { drawScene, W, H } from './scene.js';
import { drawUI } from './ui.js';
import { setupShot } from './shots.js';
import { clamp } from './rng.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'mothlight';
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

// Screenshot scenes must not read or write the player's save.
const storage = shot ? null : window.localStorage;
const G = createGame({ seed, storage });
if (shot) setupShot(G, shot);
window.__mothlight = G; // handy for debugging and automated checks

// ------------------------------------------------------------ stage fit

let scale = 1;
let offsetX = 0;
let offsetY = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  scale = Math.min(canvas.width / W, canvas.height / H);
  offsetX = (canvas.width - W * scale) / 2;
  offsetY = (canvas.height - H * scale) / 2;
}
window.addEventListener('resize', resize);
resize();

function toGame(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = (clientX - rect.left) * (canvas.width / rect.width);
  const py = (clientY - rect.top) * (canvas.height / rect.height);
  return {
    x: clamp((px - offsetX) / scale, 0, W),
    y: clamp((py - offsetY) / scale, 0, H),
  };
}

// ---------------------------------------------------------------- input

const keys = { left: false, right: false };
let downOnButton = false;

function buttonAt(x, y) {
  // Topmost button wins: later registrations draw on top.
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

canvas.addEventListener('mousemove', (event) => {
  const pos = toGame(event.clientX, event.clientY);
  G.mouse = pos;
  if (G.mode === 'play' && (G.phase === 'idle' || G.phase === 'charging')) {
    if (pos.x > 400 && pos.y > 240) G.aimX = clamp(pos.x, 440, 1180);
  }
  canvas.style.cursor = buttonAt(pos.x, pos.y) ? 'pointer' : 'crosshair';
});

canvas.addEventListener('mousedown', (event) => {
  const pos = toGame(event.clientX, event.clientY);
  G.mouse = pos;
  const button = buttonAt(pos.x, pos.y);
  downOnButton = Boolean(button);
  if (button) {
    doAction(G, button.action);
  } else {
    pressAction(G);
  }
});

window.addEventListener('mouseup', () => {
  if (!downOnButton) releaseAction(G);
  downOnButton = false;
});

// Touch mirrors the mouse: tap to press, hold to charge/reel, lift to cast.
canvas.addEventListener('touchstart', (event) => {
  event.preventDefault();
  const touch = event.changedTouches[0];
  const pos = toGame(touch.clientX, touch.clientY);
  G.mouse = pos;
  if (G.mode === 'play' && G.phase === 'idle' && pos.x > 400) {
    G.aimX = clamp(pos.x, 440, 1180);
  }
  const button = buttonAt(pos.x, pos.y);
  downOnButton = Boolean(button);
  if (button) doAction(G, button.action);
  else pressAction(G);
}, { passive: false });

canvas.addEventListener('touchend', (event) => {
  event.preventDefault();
  if (!downOnButton) releaseAction(G);
  downOnButton = false;
}, { passive: false });

const KEY_ACTIONS = {
  KeyB: 'shop',
  KeyJ: 'journal',
  KeyH: 'help',
  KeyM: 'sound',
  KeyR: 'recast',
  KeyN: 'endDay',
  KeyK: 'keep',
  KeyL: 'release',
  KeyQ: 'baitPrev',
  KeyE: 'baitNext',
  KeyW: 'depthUp',
  ArrowUp: 'depthUp',
  KeyS: 'depthDown',
  ArrowDown: 'depthDown',
};

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    if (event.code === 'Space') event.preventDefault();
    return;
  }
  if (event.code === 'KeyA' || event.code === 'ArrowLeft') keys.left = true;
  if (event.code === 'KeyD' || event.code === 'ArrowRight') keys.right = true;

  if (event.code === 'Space') {
    event.preventDefault();
    pressAction(G);
    return;
  }
  if (event.code === 'Enter') {
    if (G.mode === 'title') doAction(G, 'start');
    else if (G.mode === 'catch') doAction(G, 'keep');
    else if (G.mode === 'summary') doAction(G, 'sellAndSleep');
    return;
  }
  if (event.code === 'Escape') {
    if (G.help) doAction(G, 'closeHelp');
    else if (G.mode === 'shop') doAction(G, 'closeShop');
    return;
  }
  const action = KEY_ACTIONS[event.code];
  if (action) {
    // A/D double as aim keys, so depth/bait letters only fire once here.
    doAction(G, action);
  }
});

window.addEventListener('keyup', (event) => {
  if (event.code === 'KeyA' || event.code === 'ArrowLeft') keys.left = false;
  if (event.code === 'KeyD' || event.code === 'ArrowRight') keys.right = false;
  if (event.code === 'Space') releaseAction(G);
});

// ----------------------------------------------------------------- loop

let last = performance.now();
let announced = '';

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(G, dt, keys);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1622';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  drawScene(ctx, G);
  drawUI(ctx, G);

  if (G.announce !== announced) {
    announced = G.announce;
    status.textContent = announced;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
