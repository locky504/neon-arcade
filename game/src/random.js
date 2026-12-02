// Seeded PRNG (mulberry32). One seed => one identical run, which is what
// makes the ?shot= screenshot scenes repeatable frame-for-frame.

export function createRandom(seed) {
  let a = (seed | 0) || 1;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(random, lo, hi) {
  return lo + random() * (hi - lo);
}

export function pickWeighted(random, entries) {
  let total = 0;
  for (const e of entries) total += e.weight;
  let roll = random() * total;
  for (const e of entries) {
    roll -= e.weight;
    if (roll <= 0) return e.kind;
  }
  return entries[entries.length - 1].kind;
}
