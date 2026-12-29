/**
 * A seeded random generator for tests (mulberry32), in [0, 1), so a failure reproduces.
 * Use this one: the classic `seed * 1103515245 + 12345` overflows a double's 53 bits, loses
 * its low digits and falls into a loop of ~10k numbers, so "random" boards soon repeat.
 */
export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
