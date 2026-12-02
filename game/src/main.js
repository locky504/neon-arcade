// NEON VOID boot + main loop. Fixed-step simulation with an accumulator,
// letterboxed canvas scaling, screen state (title / play / game over),
// best-score persistence, and the ?shot= staging hook used to capture the
// entry screenshots from the game's own renderer.

import { createAudio } from './audio.js';
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createInput } from './input.js';
import { draw, drawPaused, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, EV } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam !== 0 ? seedParam : 20261201;

function loadBest() {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try { localStorage.setItem(BEST_KEY, String(value)); } catch { /* private mode: best just won't persist */ }
}

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  return dpr;
}

function beginFrame(dpr) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#02030a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  return scale / dpr;
}

// ---- Screenshot mode: stage one scene, draw it once, flag readiness. ----
if (shotName) {
  const world = createWorld(seed);
  const staged = stageShot(shotName, world);
  // Fixed 1280x720 frame so captures are full-bleed whatever the viewport.
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  canvas.style.width = `${FIELD.width}px`;
  canvas.style.height = `${FIELD.height}px`;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  draw(ctx, world.state, staged.screen, staged.best, world.enemiesLeft(), 0);
  window.__neonVoid = { ready: true, shot: shotName, state: world.state };
  document.title = `NEON VOID — ${shotName}`;
} else {
  // ---- Interactive mode. ----
  const audio = createAudio();
  const controls = createInput(canvas);
  let world = createWorld(seed);
  let screen = SCREEN_TITLE;
  let paused = false;
  let best = loadBest();
  let shake = 0;
  let lastWave = 0;
  let accumulator = 0;
  let lastTime = performance.now();
  let dpr = fitCanvas();
  window.addEventListener('resize', () => { dpr = fitCanvas(); });

  function startRun() {
    world = createWorld((Date.now() % 2147483647) | 0);
    screen = SCREEN_PLAY;
    paused = false;
    lastWave = 0;
    audio.unlock();
    audio.wave();
    status.textContent = 'Run started. Wave 1 inbound.';
  }

  function onEvents(events) {
    if (events & EV.shoot) audio.shoot();
    if (events & EV.hit) audio.hit();
    if (events & EV.boom) { audio.boom(); shake = Math.min(9, shake + 2.2); }
    if (events & EV.hurt) { audio.hurt(); shake = 13; }
    if (events & EV.pickup) audio.pickup();
    if (events & EV.dash) audio.dash();
    if (events & EV.wave) {
      audio.wave();
      status.textContent = `Wave ${world.state.wave}. ${world.enemiesLeft()} hostiles inbound.`;
    }
    if (events & EV.over) {
      audio.over();
      screen = SCREEN_OVER;
      if (world.state.score > best) { best = world.state.score; saveBest(best); }
      status.textContent = `Game over. Final score ${world.state.score}, wave ${world.state.wave}.`;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (dt > 0.25) dt = 0.25;

    if (controls.takePress('m')) {
      const muted = audio.toggleMute();
      status.textContent = muted ? 'Sound muted.' : 'Sound on.';
    }

    if (screen === SCREEN_TITLE) {
      // Idle ambience behind the title: step the world with no input.
      accumulator += dt;
      while (accumulator >= STEP) {
        world.step(STEP, { moveX: 0, moveY: 0, aim: -Math.PI / 2, fire: false, dash: false });
        accumulator -= STEP;
      }
      if (controls.input.clicked || controls.takePress('enter', ' ')) startRun();
    } else if (screen === SCREEN_PLAY) {
      if (controls.takePress('p')) {
        paused = !paused;
        status.textContent = paused ? 'Paused.' : 'Resumed.';
      }
      if (!paused) {
        const input = controls.poll(world.state.player);
        accumulator += dt;
        let guard = 0;
        while (accumulator >= STEP && guard < 8) {
          onEvents(world.step(STEP, input));
          accumulator -= STEP;
          guard += 1;
          if (screen !== SCREEN_PLAY) break;
        }
        if (guard >= 8) accumulator = 0;
        if (world.state.wave !== lastWave) lastWave = world.state.wave;
      }
    } else if (screen === SCREEN_OVER) {
      // Let particles settle behind the panel.
      accumulator += dt;
      while (accumulator >= STEP) {
        world.step(STEP, { moveX: 0, moveY: 0, aim: -Math.PI / 2, fire: false, dash: false });
        accumulator -= STEP;
      }
      if (controls.input.clicked || controls.takePress('r', 'enter', ' ')) startRun();
    }

    shake = Math.max(0, shake - dt * 26);
    beginFrame(dpr);
    draw(ctx, world.state, screen, best, world.enemiesLeft(), shake);
    if (paused && screen === SCREEN_PLAY) drawPaused(ctx);
    controls.endFrame();
  }

  status.textContent = 'NEON VOID. Click or press Enter to insert a coin.';
  requestAnimationFrame(frame);
}
