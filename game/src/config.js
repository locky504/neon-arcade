// NEON VOID — every tuning number lives here so the sim, the renderer and the
// screenshot staging all read the same truth. The arena is a fixed 1280x720
// logical field; the canvas scales it to the window, so no rule depends on
// the display size.

export const FIELD = { width: 1280, height: 720, wall: 26 };

/** Fixed simulation step: 60 updates a second whatever the refresh rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  speed: 330,
  dashSpeed: 980,
  dashTime: 0.16,
  dashCooldown: 1.6,
  invulnerable: 2.0,
  fireInterval: 0.16,
  rapidInterval: 0.075,
  bulletSpeed: 760,
  bulletLife: 0.9,
  startLives: 3,
  maxLives: 5,
  startCredits: 1,
};

export const ENEMY = {
  dart:     { radius: 14, speed: 148, hp: 1, score: 100, color: '#ff2e88' },
  spinner:  { radius: 17, speed: 96,  hp: 3, score: 200, color: '#ffb020' },
  splitter: { radius: 21, speed: 74,  hp: 3, score: 250, color: '#37e08b' },
  mini:     { radius: 9,  speed: 205, hp: 1, score: 50,  color: '#7dffb0' },
  tank:     { radius: 30, speed: 44,  hp: 14, score: 600, color: '#ff4545' },
};

export const PICKUP = {
  radius: 12,
  life: 9,
  dropChance: 0.16,
  kinds: ['star', 'rapid', 'spread', 'shield', 'heart'],
  starScore: 250,
  starCredits: 1,
  weaponTime: 10,
  shieldTime: 8,
};

export const WAVE = {
  intermission: 2.4,
  spawnGap: 0.55,
  /** Enemies in wave n before the type mix is rolled. */
  countFor: (n) => 5 + n * 3,
};

export const POOL = { enemies: 96, bullets: 256, enemyBullets: 128, particles: 420, pickups: 24 };

export const PALETTE = {
  void: '#05070f',
  grid: 'rgba(46, 120, 255, 0.14)',
  gridHot: 'rgba(255, 46, 136, 0.10)',
  wall: '#2ee6ff',
  player: '#35f1ff',
  playerCore: '#e8fdff',
  bullet: '#9df7ff',
  enemyBullet: '#ff5d8f',
  text: '#eef6ff',
  muted: '#8fa3c8',
  gold: '#ffd94d',
  panel: 'rgba(8, 14, 32, 0.88)',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const BEST_KEY = 'neon-void.best';
