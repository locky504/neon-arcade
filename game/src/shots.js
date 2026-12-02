// Screenshot staging behind ?shot=title|play|wave|over. Each scene plays
// the real rules forward from a fresh seeded world, steered by an autopilot
// (aim at the nearest hostile, keep its distance, grab pickups when safe),
// so every screenshot is a frame a short real game produces — the same seed
// always yields the same frame.

import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EV } from './world.js';

function nearestEnemy(state) {
  const p = state.player;
  let best = null; let bestD = Infinity;
  for (const e of state.enemies) {
    if (!e.active) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestD) { bestD = d; best = e; }
  }
  return { enemy: best, dist: bestD };
}

function nearestPickup(state) {
  const p = state.player;
  let best = null; let bestD = Infinity;
  for (const pk of state.pickups) {
    if (!pk.active) continue;
    const d = Math.hypot(pk.x - p.x, pk.y - p.y);
    if (d < bestD) { bestD = d; best = pk; }
  }
  return best;
}

/** Skilled pilot: kites at mid-range, strafes, dashes out of trouble. */
function pilotInput(state, tick) {
  const p = state.player;
  const { enemy, dist } = nearestEnemy(state);
  let mx = 0; let my = 0;
  // Repulsion from every nearby hostile + incoming fire.
  for (const e of state.enemies) {
    if (!e.active) continue;
    const dx = p.x - e.x; const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 240) { const w = (240 - d) / 240; mx += (dx / d) * w * 1.6; my += (dy / d) * w * 1.6; }
  }
  for (const b of state.enemyBullets) {
    if (!b.active) continue;
    const dx = p.x - b.x; const dy = p.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 110) { mx += (-b.vy / 300) * 0.8; my += (b.vx / 300) * 0.8; }
  }
  // Drift toward pickups when nothing is close.
  const pk = nearestPickup(state);
  if (pk && dist > 200) { mx += (pk.x - p.x) / 400; my += (pk.y - p.y) / 400; }
  // Gentle orbit so the frame looks alive.
  mx += Math.cos(tick * 0.021) * 0.35;
  my += Math.sin(tick * 0.017) * 0.35;
  // Stay off the walls.
  if (p.x < 180) mx += 0.7; if (p.x > 1100) mx -= 0.7;
  if (p.y < 160) my += 0.7; if (p.y > 560) my -= 0.7;
  const aim = enemy ? Math.atan2(enemy.y - p.y, enemy.x - p.x) : -Math.PI / 2;
  return {
    moveX: mx, moveY: my, aim,
    fire: Boolean(enemy), dash: dist < 105,
  };
}

/** Reckless pilot for the game-over scene: charges the swarm head-on. */
function recklessInput(state) {
  const p = state.player;
  const { enemy } = nearestEnemy(state);
  if (!enemy) return { moveX: 0, moveY: 0, aim: -Math.PI / 2, fire: false, dash: false };
  const dx = enemy.x - p.x; const dy = enemy.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  return { moveX: dx / d, moveY: dy / d, aim: Math.atan2(dy, dx), fire: true, dash: false };
}

function run(world, seconds, inputFn, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, inputFn(world.state, i));
    if (events & EV.over) break;
    if (stopWhen && stopWhen(world.state, i)) break;
  }
}

/**
 * Stage `name` on a fresh world; returns the screen to draw and the best
 * score to show. Unknown names stage the title.
 */
function activeEnemies(state) {
  let n = 0;
  for (const e of state.enemies) if (e.active) n += 1;
  return n;
}

export function stageShot(name, world) {
  if (name === 'play') {
    run(world, 30, pilotInput, (s) => s.wave >= 2 && s.kills >= 6 && activeEnemies(s) >= 4);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave') {
    run(world, 120, pilotInput, (s) => s.wave >= 3 && s.phase === 'fighting' && s.kills >= 14 && activeEnemies(s) >= 5);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'over') {
    run(world, 20, pilotInput);
    run(world, 240, recklessInput);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // title: park the ship low-left, then let a few hostiles drift in behind
  // the title art so the cover frame reads as a live arena.
  run(world, 1.1, () => ({ moveX: -0.85, moveY: 0.55, aim: -2.2, fire: false, dash: false }));
  run(world, 1.8, () => ({ moveX: 0, moveY: 0, aim: -2.2, fire: false, dash: false }));
  return { screen: SCREEN_TITLE, best: 0 };
}
