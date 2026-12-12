// seeded-random.js — deterministic pseudo-random numbers for Prism Cartographer.
// Every labyrinth is generated from a fixed seed, so a level always has the
// same layout for every player (and for the screenshot states), while the
// five levels still feel completely different from one another.

// Turn any string/number seed into a 32-bit integer (FNV-1a hash).
export function hashSeed(seed) {
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32: a tiny, fast, well-distributed 32-bit generator.
// Returns a function that yields floats in [0, 1).
export function makeRng(seed) {
  let a = hashSeed(seed) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [0, n).
export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

// Pick one element of an array using the seeded rng.
export function pick(rng, arr) {
  return arr[randInt(rng, arr.length)];
}

// In-place Fisher–Yates shuffle driven by the seeded rng; returns the array.
export function shuffle(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
