// NEON VOID renderer: draws the whole 1280x720 field on one canvas with a
// neon-glow vector look. HUD contract (also what the screenshots prove):
// score centred at the top, lives + credits in the top-left corner, the
// wave number in the top-right corner, and a game-over panel that shows
// the final score.

import { ENEMY, FIELD, FONT, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

function glow(ctx, color, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function noGlow(ctx) {
  ctx.shadowBlur = 0;
}

function poly(ctx, x, y, radius, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const a = rot + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBackdrop(ctx, state, t) {
  ctx.fillStyle = PALETTE.void;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Drifting starfield (deterministic from index, no stored state).
  ctx.fillStyle = 'rgba(180, 220, 255, 0.5)';
  for (let i = 0; i < 90; i += 1) {
    const sx = ((i * 173.3 + t * (4 + (i % 5))) % FIELD.width + FIELD.width) % FIELD.width;
    const sy = (i * 97.7) % FIELD.height;
    ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.3, i % 7 === 0 ? 2.4 : 1.3);
  }
  // Neon grid.
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = FIELD.wall; x <= FIELD.width - FIELD.wall; x += 64) {
    ctx.moveTo(x, FIELD.wall); ctx.lineTo(x, FIELD.height - FIELD.wall);
  }
  for (let y = FIELD.wall; y <= FIELD.height - FIELD.wall; y += 64) {
    ctx.moveTo(FIELD.wall, y); ctx.lineTo(FIELD.width - FIELD.wall, y);
  }
  ctx.stroke();
  // Decorative arena rings at the centre.
  ctx.strokeStyle = 'rgba(46, 230, 255, 0.10)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(FIELD.width / 2, FIELD.height / 2, 120, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 46, 136, 0.08)';
  ctx.beginPath(); ctx.arc(FIELD.width / 2, FIELD.height / 2, 190, 0, Math.PI * 2); ctx.stroke();
  // Arena walls.
  glow(ctx, PALETTE.wall, 16);
  ctx.strokeStyle = PALETTE.wall;
  ctx.lineWidth = 3;
  ctx.strokeRect(FIELD.wall, FIELD.wall, FIELD.width - FIELD.wall * 2, FIELD.height - FIELD.wall * 2);
  noGlow(ctx);
}

function drawPlayer(ctx, state) {
  const p = state.player;
  if (!p.alive) return;
  if (p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0 && p.dashTimer <= 0) {
    ctx.globalAlpha = 0.35;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.aim);
  glow(ctx, PALETTE.player, 18);
  ctx.strokeStyle = PALETTE.player;
  ctx.fillStyle = 'rgba(53, 241, 255, 0.16)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(PLAYER.radius + 7, 0);
  ctx.lineTo(-PLAYER.radius, PLAYER.radius * 0.82);
  ctx.lineTo(-PLAYER.radius * 0.45, 0);
  ctx.lineTo(-PLAYER.radius, -PLAYER.radius * 0.82);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(2, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
  // Engine flame.
  const flick = 8 + Math.sin(state.time * 34) * 3.5;
  ctx.strokeStyle = '#ffb020';
  ctx.beginPath();
  ctx.moveTo(-PLAYER.radius * 0.45, 0);
  ctx.lineTo(-PLAYER.radius - flick, 0);
  ctx.stroke();
  ctx.restore();
  noGlow(ctx);
  ctx.globalAlpha = 1;
  if (p.shield > 0) {
    glow(ctx, '#6ee7ff', 14);
    ctx.strokeStyle = 'rgba(110, 231, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 11 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
    ctx.stroke();
    noGlow(ctx);
  }
}

function drawEnemy(ctx, e) {
  const spec = ENEMY[e.kind];
  const color = e.flash > 0.4 ? '#ffffff' : spec.color;
  glow(ctx, spec.color, 15);
  ctx.strokeStyle = color;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2.6;
  if (e.kind === 'dart') {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.spin);
    ctx.beginPath();
    ctx.moveTo(e.radius + 4, 0); ctx.lineTo(-e.radius, e.radius * 0.8); ctx.lineTo(-e.radius * 0.4, 0); ctx.lineTo(-e.radius, -e.radius * 0.8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (e.kind === 'spinner') {
    poly(ctx, e.x, e.y, e.radius, 4, e.spin); ctx.fill(); ctx.stroke();
    poly(ctx, e.x, e.y, e.radius * 0.45, 4, -e.spin); ctx.stroke();
  } else if (e.kind === 'splitter') {
    poly(ctx, e.x, e.y, e.radius, 6, e.spin); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(e.x, e.y, 4.5, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  } else if (e.kind === 'mini') {
    poly(ctx, e.x, e.y, e.radius, 3, e.spin); ctx.fill(); ctx.stroke();
  } else { // tank
    poly(ctx, e.x, e.y, e.radius, 5, e.spin); ctx.fill(); ctx.stroke();
    poly(ctx, e.x, e.y, e.radius * 0.6, 5, -e.spin * 1.4); ctx.stroke();
    // HP arc.
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius + 7, -Math.PI / 2, -Math.PI / 2 + (e.hp / spec.hp) * Math.PI * 2);
    ctx.stroke();
  }
  noGlow(ctx);
}

const PICKUP_STYLE = {
  star: { color: '#ffd94d', glyph: '★' },
  rapid: { color: '#6ee7ff', glyph: 'R' },
  spread: { color: '#c792ff', glyph: '3' },
  shield: { color: '#6ee7ff', glyph: 'S' },
  heart: { color: '#ff5d8f', glyph: '♥' },
};

function drawPickup(ctx, pk) {
  const style = PICKUP_STYLE[pk.kind];
  const bob = Math.sin(pk.pulse) * 3;
  glow(ctx, style.color, 14);
  ctx.strokeStyle = style.color;
  ctx.fillStyle = 'rgba(5, 8, 18, 0.85)';
  ctx.lineWidth = 2.2;
  poly(ctx, pk.x, pk.y + bob, 13, 4, Math.PI / 4);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = style.color;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(style.glyph, pk.x, pk.y + bob + 1);
  noGlow(ctx);
}

function heart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 1);
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.bezierCurveTo(-9, -3, -5, -10, 0, -5);
  ctx.bezierCurveTo(5, -10, 9, -3, 0, 5);
  if (filled) {
    glow(ctx, '#ff5d8f', 8);
    ctx.fillStyle = '#ff5d8f'; ctx.fill();
    noGlow(ctx);
  } else {
    ctx.strokeStyle = 'rgba(255, 93, 143, 0.4)'; ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, state, enemiesLeft) {
  ctx.textBaseline = 'alphabetic';
  // SCORE — centred at the top.
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('S C O R E', FIELD.width / 2, 50);
  glow(ctx, '#ffffff', 12);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 88);
  noGlow(ctx);

  // LIVES + CREDITS — top-left corner.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('LIVES', 44, 50);
  for (let i = 0; i < PLAYER.maxLives; i += 1) {
    heart(ctx, 56 + i * 24, 72, i < state.lives);
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText(`CREDITS ${state.credits}`, 44, 104);

  // WAVE — top-right corner.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('W A V E', FIELD.width - 44, 50);
  glow(ctx, '#ff2e88', 12);
  ctx.fillStyle = '#ff2e88';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(String(Math.max(1, state.wave)).padStart(2, '0'), FIELD.width - 44, 88);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(`HOSTILES ${enemiesLeft}`, FIELD.width - 44, 110);

  // Bottom status: dash meter + active power-ups.
  const p = state.player;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('DASH [SHIFT]', 44, FIELD.height - 48);
  ctx.strokeStyle = 'rgba(53, 241, 255, 0.5)';
  ctx.strokeRect(44, FIELD.height - 42, 130, 8);
  const dashFrac = p.dashCooldown <= 0 ? 1 : 1 - p.dashCooldown / PLAYER.dashCooldown;
  ctx.fillStyle = PALETTE.player;
  ctx.fillRect(45, FIELD.height - 41, 128 * dashFrac, 6);

  const tags = [];
  if (p.rapid > 0) tags.push(`RAPID ${p.rapid.toFixed(0)}s`);
  if (p.spread > 0) tags.push(`TRIPLE ${p.spread.toFixed(0)}s`);
  if (p.shield > 0) tags.push(`SHIELD ${p.shield.toFixed(0)}s`);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(tags.join('   '), FIELD.width - 44, FIELD.height - 36);

  // Wave banner during intermission.
  if (state.phase === 'intermission' && !state.over) {
    ctx.textAlign = 'center';
    glow(ctx, '#ff2e88', 22);
    ctx.fillStyle = '#ff2e88';
    ctx.font = `900 54px ${FONT}`;
    ctx.fillText(`WAVE ${state.wave + 1}`, FIELD.width / 2, FIELD.height / 2 - 40);
    noGlow(ctx);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('HOSTILES INBOUND', FIELD.width / 2, FIELD.height / 2 - 8);
  }
}

function panel(ctx, w, h) {
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  glow(ctx, PALETTE.wall, 20);
  ctx.strokeStyle = PALETTE.wall;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill(); ctx.stroke();
  noGlow(ctx);
  return { x, y };
}

function drawTitle(ctx, state, best, blink) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.66)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  glow(ctx, '#35f1ff', 30);
  ctx.fillStyle = '#35f1ff';
  ctx.font = `900 96px ${FONT}`;
  ctx.fillText('NEON VOID', FIELD.width / 2, 250);
  noGlow(ctx);
  glow(ctx, '#ff2e88', 16);
  ctx.fillStyle = '#ff2e88';
  ctx.font = `900 24px ${FONT}`;
  ctx.fillText('A R E N A   S U R V I V A L', FIELD.width / 2, 292);
  noGlow(ctx);

  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('Blast the swarm. Chain the waves. Beat your best.', FIELD.width / 2, 348);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText('WASD / Arrows — move        Mouse — aim        Click / Space — fire', FIELD.width / 2, 392);
  ctx.fillText('Shift — dash (briefly invulnerable)        P — pause        M — mute', FIELD.width / 2, 420);
  ctx.fillText('Grab ★ stars for score + credits · R / 3 / S / ♥ power-ups drop from wrecks', FIELD.width / 2, 448);

  if (blink) {
    glow(ctx, PALETTE.gold, 14);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `900 26px ${FONT}`;
    ctx.fillText('▶  CLICK OR PRESS ENTER — INSERT COIN', FIELD.width / 2, 516);
    noGlow(ctx);
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`CREDITS ${state.credits}      BEST ${String(best).padStart(6, '0')}`, FIELD.width / 2, 560);
}

function drawGameOver(ctx, state, best) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const { y } = panel(ctx, 560, 380);
  ctx.textAlign = 'center';
  glow(ctx, '#ff4545', 24);
  ctx.fillStyle = '#ff4545';
  ctx.font = `900 58px ${FONT}`;
  ctx.fillText('GAME OVER', FIELD.width / 2, y + 84);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText('F I N A L   S C O R E', FIELD.width / 2, y + 128);
  glow(ctx, '#ffffff', 14);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, y + 186);
  noGlow(ctx);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText(`WAVE REACHED ${state.wave}      KILLS ${state.kills}`, FIELD.width / 2, y + 232);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillText(state.score >= best && state.score > 0 ? '★ NEW BEST! ★' : `BEST ${String(best).padStart(6, '0')}`, FIELD.width / 2, y + 268);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText('Press R or click to fly again', FIELD.width / 2, y + 316);
}

export function draw(ctx, state, screen, best, enemiesLeft, shake) {
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  drawBackdrop(ctx, state, state.time);
  for (const pk of state.pickups) if (pk.active) drawPickup(ctx, pk);
  for (const e of state.enemies) if (e.active) drawEnemy(ctx, e);
  // Bullets.
  glow(ctx, PALETTE.bullet, 10);
  ctx.fillStyle = PALETTE.bullet;
  for (const b of state.bullets) {
    if (!b.active) continue;
    ctx.beginPath(); ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = PALETTE.enemyBullet;
  glow(ctx, PALETTE.enemyBullet, 10);
  for (const b of state.enemyBullets) {
    if (!b.active) continue;
    ctx.beginPath(); ctx.arc(b.x, b.y, 4.4, 0, Math.PI * 2); ctx.fill();
  }
  noGlow(ctx);
  drawPlayer(ctx, state);
  // Particles.
  for (const p of state.particles) {
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  // Score popups.
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${FONT}`;
  for (const pop of state.popups) {
    ctx.globalAlpha = Math.min(1, pop.life);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  drawHud(ctx, state, enemiesLeft);
  if (screen === SCREEN_TITLE) drawTitle(ctx, state, best, Math.floor(state.time * 1.6) % 2 === 0 || state.time < 1);
  if (screen === SCREEN_OVER) drawGameOver(ctx, state, best);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 5, 12, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 16px ${FONT}`;
  ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 36);
}
