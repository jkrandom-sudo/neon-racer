export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Move v toward target by at most maxDelta. */
export const approach = (v: number, target: number, maxDelta: number): number =>
  v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target);

/** Exponential approach; rate is per second, dt in seconds. */
export const damp = (v: number, target: number, rate: number, dt: number): number =>
  target + (v - target) * Math.exp(-rate * dt);

export const easeIn = (a: number, b: number, p: number): number => a + (b - a) * p * p;
export const easeOut = (a: number, b: number, p: number): number => a + (b - a) * (1 - (1 - p) * (1 - p));
export const easeInOut = (a: number, b: number, p: number): number => a + ((b - a) * (1 - Math.cos(p * Math.PI))) / 2;

/** Modulo that stays positive for negative v. */
export const wrap = (v: number, n: number): number => ((v % n) + n) % n;

/** Small seeded PRNG so track decoration and AI are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
