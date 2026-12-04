import { CONFIG } from './config.js';
import { createGameState } from './engine/state.js';
import { tick } from './engine/update.js';
import { createAI } from './ai/opponent.js';
import { createRenderer } from './render/canvas.js';
import { createInput } from './ui/input.js';
import { createHud } from './ui/hud.js';

const STEP = 1 / CONFIG.tickRate;

const canvas = document.getElementById('arena');
canvas.width = CONFIG.width;
canvas.height = CONFIG.height;
const ctx = canvas.getContext('2d');

const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const startButton = document.getElementById('start-button');

let state = null;
let ai = null;
let running = false;
let paused = false;
let last = 0;
let acc = 0;

const input = createInput(canvas, () => (running ? state : null));
const hud = createHud(input);
const renderer = createRenderer(ctx);

function newGame() {
  state = createGameState();
  ai = createAI(1);
  input.reset();
  renderer.reset();
  overlay.hidden = true;
  running = true;
  paused = false;
  acc = 0;
  canvas.focus();
}

function showEnd() {
  running = false;
  const title = state.winner === 0 ? 'Victory! 🔥' : state.winner === 1 ? 'Defeat 💀' : 'Draw';
  overlayTitle.textContent = title;
  overlayText.textContent = `The duel lasted ${Math.round(state.time)} seconds.`;
  startButton.textContent = 'Play again';
  overlay.hidden = false;
  startButton.focus();
}

function frame(ts) {
  const dt = Math.min(0.25, (ts - last) / 1000 || 0);
  last = ts;
  if (state) {
    if (running && !paused) {
      acc += dt;
      while (acc >= STEP) {
        input.apply(state);
        ai.update(state, STEP);
        tick(state, STEP);
        acc -= STEP;
      }
      if (state.over) showEnd();
    }
    renderer.draw(state, input.ui, paused ? 0 : dt);
    hud.update(state);
    if (paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 32px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused (P)', CONFIG.width / 2, CONFIG.height / 2);
    }
  }
  requestAnimationFrame(frame);
}

startButton.addEventListener('click', newGame);
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && running) paused = !paused;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running) paused = true;
});

requestAnimationFrame(frame);
