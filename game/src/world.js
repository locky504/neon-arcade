// NEON VOID simulation. Pure logic, no DOM: the browser loop, the screenshot
// staging and the node smoke test all drive this same world. Pools are
// allocated once at boot so a long run never churns the GC.

import { ENEMY, FIELD, PICKUP, PLAYER, POOL, STEP, WAVE } from './config.js';
import { createRandom, pickWeighted, range } from './random.js';

export const EV = {
  none: 0, shoot: 1, hit: 2, boom: 4, hurt: 8, pickup: 16,
  wave: 32, over: 64, dash: 128, enemyShoot: 256,
};

function makePool(size, factory) {
  const items = [];
  for (let i = 0; i < size; i += 1) items.push(factory());
  return items;
}

function firstFree(pool) {
  for (const item of pool) if (!item.active) return item;
  return null;
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    time: 0,
    score: 0,
    lives: PLAYER.startLives,
    credits: PLAYER.startCredits,
    wave: 0,
    phase: 'intermission', // intermission -> fighting -> intermission ...
    phaseTimer: 1.2,
    toSpawn: 0,
    spawnTimer: 0,
    kills: 0,
    shotsFired: 0,
    over: false,
    player: {
      x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0,
      aim: -Math.PI / 2, fireTimer: 0, invuln: 0, dashTimer: 0,
      dashCooldown: 0, rapid: 0, spread: 0, shield: 0, alive: true,
    },
    enemies: makePool(POOL.enemies, () => ({
      active: false, kind: 'dart', x: 0, y: 0, vx: 0, vy: 0,
      hp: 1, radius: 10, spin: 0, fireTimer: 0, flash: 0, seed: 0,
    })),
    bullets: makePool(POOL.bullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 })),
    enemyBullets: makePool(POOL.enemyBullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 })),
    particles: makePool(POOL.particles, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff',
    })),
    pickups: makePool(POOL.pickups, () => ({ active: false, kind: 'star', x: 0, y: 0, life: 0, pulse: 0 })),
    popups: [],
  };

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = firstFree(state.particles);
      if (!p) return;
      const a = random() * Math.PI * 2;
      const s = range(random, speed * 0.25, speed);
      p.active = true; p.x = x; p.y = y;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
      p.maxLife = range(random, 0.3, 0.85); p.life = p.maxLife;
      p.size = range(random, 1.6, 3.6); p.color = color;
    }
  }

  function popup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.1 });
    if (state.popups.length > 14) state.popups.shift();
  }

  function spawnEnemy(kind, x, y) {
    const e = firstFree(state.enemies);
    if (!e) return null;
    const spec = ENEMY[kind];
    e.active = true; e.kind = kind;
    e.x = x; e.y = y; e.vx = 0; e.vy = 0;
    e.hp = spec.hp; e.radius = spec.radius;
    e.spin = random() * Math.PI * 2;
    e.fireTimer = range(random, 1.2, 2.6);
    e.flash = 0; e.seed = random() * 1000;
    return e;
  }

  function spawnAtEdge() {
    const mix = [{ kind: 'dart', weight: 10 }];
    if (state.wave >= 2) mix.push({ kind: 'spinner', weight: 4 });
    if (state.wave >= 3) mix.push({ kind: 'splitter', weight: 3 });
    if (state.wave >= 4) mix.push({ kind: 'tank', weight: 1.4 });
    const kind = pickWeighted(random, mix);
    const side = Math.floor(random() * 4);
    const m = FIELD.wall + 30;
    let x = FIELD.width / 2; let y = FIELD.height / 2;
    if (side === 0) { x = range(random, m, FIELD.width - m); y = m; }
    if (side === 1) { x = range(random, m, FIELD.width - m); y = FIELD.height - m; }
    if (side === 2) { x = m; y = range(random, m, FIELD.height - m); }
    if (side === 3) { x = FIELD.width - m; y = range(random, m, FIELD.height - m); }
    // Never materialise on top of the player.
    const p = state.player;
    if (Math.hypot(x - p.x, y - p.y) < 180) { x = FIELD.width - x; y = FIELD.height - y; }
    spawnEnemy(kind, x, y);
  }

  function dropPickup(x, y) {
    if (random() > PICKUP.dropChance) return;
    const pk = firstFree(state.pickups);
    if (!pk) return;
    const roll = random();
    pk.kind = roll < 0.34 ? 'star' : roll < 0.55 ? 'rapid' : roll < 0.74 ? 'spread' : roll < 0.9 ? 'shield' : 'heart';
    pk.active = true; pk.x = x; pk.y = y; pk.life = PICKUP.life; pk.pulse = random() * 6;
  }

  function killEnemy(e, events) {
    const spec = ENEMY[e.kind];
    e.active = false;
    state.kills += 1;
    state.score += spec.score;
    popup(e.x, e.y - 14, `+${spec.score}`, spec.color);
    burst(e.x, e.y, spec.color, e.kind === 'tank' ? 42 : 18, 260);
    dropPickup(e.x, e.y);
    if (e.kind === 'splitter') {
      for (let i = 0; i < 3; i += 1) {
        const mini = spawnEnemy('mini', e.x, e.y);
        if (mini) {
          const a = (i / 3) * Math.PI * 2 + e.seed;
          mini.vx = Math.cos(a) * 190; mini.vy = Math.sin(a) * 190;
        }
      }
    }
    return events | EV.boom;
  }

  function hurtPlayer(events) {
    const p = state.player;
    if (p.invuln > 0 || p.dashTimer > 0 || state.over) return events;
    if (p.shield > 0) {
      p.shield = 0; p.invuln = 1.2;
      burst(p.x, p.y, '#6ee7ff', 22, 240);
      popup(p.x, p.y - 26, 'SHIELD DOWN', '#6ee7ff');
      return events | EV.hurt;
    }
    state.lives -= 1;
    burst(p.x, p.y, '#35f1ff', 34, 320);
    if (state.lives <= 0) {
      state.over = true; p.alive = false;
      return events | EV.hurt | EV.over;
    }
    p.x = FIELD.width / 2; p.y = FIELD.height / 2; p.vx = 0; p.vy = 0;
    p.invuln = PLAYER.invulnerable;
    popup(p.x, p.y - 30, 'SHIP LOST', '#ff5d8f');
    return events | EV.hurt;
  }

  function stepPlayer(dt, input, events) {
    const p = state.player;
    if (!p.alive) return events;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.rapid = Math.max(0, p.rapid - dt);
    p.spread = Math.max(0, p.spread - dt);
    p.shield = Math.max(0, p.shield - dt);
    p.fireTimer -= dt;

    let mx = input.moveX; let my = input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }

    if (input.dash && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = PLAYER.dashTime;
      p.dashCooldown = PLAYER.dashCooldown;
      events |= EV.dash;
      burst(p.x, p.y, '#35f1ff', 10, 150);
    }
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dx = len > 0.1 ? mx : Math.cos(p.aim);
      const dy = len > 0.1 ? my : Math.sin(p.aim);
      p.vx = dx * PLAYER.dashSpeed; p.vy = dy * PLAYER.dashSpeed;
    } else {
      p.vx = mx * PLAYER.speed; p.vy = my * PLAYER.speed;
    }
    p.x = clamp(p.x + p.vx * dt, FIELD.wall + PLAYER.radius, FIELD.width - FIELD.wall - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, FIELD.wall + PLAYER.radius, FIELD.height - FIELD.wall - PLAYER.radius);
    p.aim = input.aim;

    if (input.fire && p.fireTimer <= 0) {
      p.fireTimer = p.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
      const shots = p.spread > 0 ? [-0.16, 0, 0.16] : [0];
      for (const off of shots) {
        const b = firstFree(state.bullets);
        if (!b) break;
        const a = p.aim + off;
        b.active = true;
        b.x = p.x + Math.cos(a) * (PLAYER.radius + 6);
        b.y = p.y + Math.sin(a) * (PLAYER.radius + 6);
        b.vx = Math.cos(a) * PLAYER.bulletSpeed;
        b.vy = Math.sin(a) * PLAYER.bulletSpeed;
        b.life = PLAYER.bulletLife;
      }
      state.shotsFired += shots.length;
      events |= EV.shoot;
    }
    return events;
  }

  function stepEnemies(dt, events) {
    const p = state.player;
    for (const e of state.enemies) {
      if (!e.active) continue;
      const spec = ENEMY[e.kind];
      e.flash = Math.max(0, e.flash - dt * 6);
      const dx = p.x - e.x; const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist; const uy = dy / dist;
      if (e.kind === 'dart') {
        e.vx += (ux * spec.speed - e.vx) * Math.min(1, dt * 2.4);
        e.vy += (uy * spec.speed - e.vy) * Math.min(1, dt * 2.4);
        e.spin = Math.atan2(e.vy, e.vx);
      } else if (e.kind === 'spinner') {
        const orbit = dist > 230 ? 1 : dist < 170 ? -0.4 : 0.15;
        e.vx = (ux * orbit + -uy * 0.9) * spec.speed;
        e.vy = (uy * orbit + ux * 0.9) * spec.speed;
        e.spin += dt * 5;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && p.alive) {
          e.fireTimer = range(random, 1.8, 2.8);
          const b = firstFree(state.enemyBullets);
          if (b) {
            b.active = true; b.x = e.x; b.y = e.y;
            b.vx = ux * 300; b.vy = uy * 300; b.life = 2.6;
            events |= EV.enemyShoot;
          }
        }
      } else if (e.kind === 'mini') {
        e.vx += (ux * spec.speed - e.vx) * Math.min(1, dt * 1.6);
        e.vy += (uy * spec.speed - e.vy) * Math.min(1, dt * 1.6);
        e.spin += dt * 7;
      } else { // splitter + tank: slow homing, tank sprays a fan
        e.vx = ux * spec.speed; e.vy = uy * spec.speed;
        e.spin += dt * (e.kind === 'tank' ? 0.9 : 1.8);
        if (e.kind === 'tank') {
          e.fireTimer -= dt;
          if (e.fireTimer <= 0 && p.alive) {
            e.fireTimer = 2.4;
            for (const off of [-0.28, 0, 0.28]) {
              const b = firstFree(state.enemyBullets);
              if (!b) break;
              const a = Math.atan2(uy, ux) + off;
              b.active = true; b.x = e.x; b.y = e.y;
              b.vx = Math.cos(a) * 260; b.vy = Math.sin(a) * 260; b.life = 3;
            }
            events |= EV.enemyShoot;
          }
        }
      }
      e.x = clamp(e.x + e.vx * dt, FIELD.wall + e.radius, FIELD.width - FIELD.wall - e.radius);
      e.y = clamp(e.y + e.vy * dt, FIELD.wall + e.radius, FIELD.height - FIELD.wall - e.radius);
      if (p.alive && dist < e.radius + PLAYER.radius - 2) {
        e.hp = 0;
        events = killEnemy(e, events);
        events = hurtPlayer(events);
      }
    }
    return events;
  }

  function stepBullets(dt, events) {
    for (const b of state.bullets) {
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || b.x < FIELD.wall || b.x > FIELD.width - FIELD.wall || b.y < FIELD.wall || b.y > FIELD.height - FIELD.wall) {
        b.active = false; continue;
      }
      for (const e of state.enemies) {
        if (!e.active) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + 4) {
          b.active = false;
          e.hp -= 1; e.flash = 1;
          events |= EV.hit;
          if (e.hp <= 0) events = killEnemy(e, events);
          break;
        }
      }
    }
    const p = state.player;
    for (const b of state.enemyBullets) {
      if (!b.active) continue;
      b.life -= dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || b.x < FIELD.wall || b.x > FIELD.width - FIELD.wall || b.y < FIELD.wall || b.y > FIELD.height - FIELD.wall) {
        b.active = false; continue;
      }
      if (p.alive && Math.hypot(b.x - p.x, b.y - p.y) < PLAYER.radius + 3) {
        b.active = false;
        events = hurtPlayer(events);
      }
    }
    return events;
  }

  function stepPickups(dt, events) {
    const p = state.player;
    for (const pk of state.pickups) {
      if (!pk.active) continue;
      pk.life -= dt; pk.pulse += dt * 4;
      if (pk.life <= 0) { pk.active = false; continue; }
      if (p.alive && Math.hypot(pk.x - p.x, pk.y - p.y) < PICKUP.radius + PLAYER.radius + 4) {
        pk.active = false;
        events |= EV.pickup;
        if (pk.kind === 'star') {
          state.score += PICKUP.starScore; state.credits += PICKUP.starCredits;
          popup(pk.x, pk.y - 16, `+${PICKUP.starScore} · +1 CREDIT`, '#ffd94d');
        } else if (pk.kind === 'rapid') { p.rapid = PICKUP.weaponTime; popup(pk.x, pk.y - 16, 'RAPID FIRE', '#6ee7ff'); }
        else if (pk.kind === 'spread') { p.spread = PICKUP.weaponTime; popup(pk.x, pk.y - 16, 'TRIPLE SHOT', '#c792ff'); }
        else if (pk.kind === 'shield') { p.shield = PICKUP.shieldTime; popup(pk.x, pk.y - 16, 'SHIELD UP', '#6ee7ff'); }
        else if (pk.kind === 'heart') {
          state.lives = Math.min(PLAYER.maxLives, state.lives + 1);
          popup(pk.x, pk.y - 16, '+1 LIFE', '#ff5d8f');
        }
        burst(pk.x, pk.y, '#ffd94d', 12, 180);
      }
    }
    return events;
  }

  function stepFx(dt) {
    for (const p of state.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94;
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      state.popups[i].life -= dt;
      state.popups[i].y -= 34 * dt;
      if (state.popups[i].life <= 0) state.popups.splice(i, 1);
    }
  }

  function enemiesLeft() {
    let n = state.toSpawn;
    for (const e of state.enemies) if (e.active) n += 1;
    return n;
  }

  function step(dt, input) {
    let events = EV.none;
    state.time += dt;
    if (!state.over) {
      if (state.phase === 'intermission') {
        state.phaseTimer -= dt;
        if (state.phaseTimer <= 0) {
          state.wave += 1;
          state.toSpawn = WAVE.countFor(state.wave);
          state.spawnTimer = 0;
          state.phase = 'fighting';
          events |= EV.wave;
        }
      } else {
        if (state.toSpawn > 0) {
          state.spawnTimer -= dt;
          if (state.spawnTimer <= 0) {
            state.spawnTimer = WAVE.spawnGap;
            state.toSpawn -= 1;
            spawnAtEdge();
          }
        } else if (enemiesLeft() === 0) {
          state.score += 100 * state.wave;
          state.phase = 'intermission';
          state.phaseTimer = WAVE.intermission;
          popup(FIELD.width / 2, FIELD.height / 2 - 90, `WAVE BONUS +${100 * state.wave}`, '#ffd94d');
        }
      }
    }
    events = stepPlayer(dt, input, events);
    events = stepEnemies(dt, events);
    events = stepBullets(dt, events);
    events = stepPickups(dt, events);
    stepFx(dt);
    return events;
  }

  return { state, step, enemiesLeft, burst };
}

export { STEP };
