import { describe, expect, it } from 'vitest';
import { approach, clamp, damp, easeInOut, mulberry32, wrap } from '../src/core/math';

describe('math', () => {
  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
  it('approaches without overshooting', () => {
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(9, 10, 3)).toBe(10);
    expect(approach(10, 0, 3)).toBe(7);
  });
  it('damps toward a target', () => {
    expect(damp(0, 10, 5, 1)).toBeCloseTo(10 - 10 * Math.exp(-5), 6);
    expect(damp(0, 10, 5, 0)).toBe(0);
  });
  it('eases in and out symmetrically', () => {
    expect(easeInOut(0, 10, 0)).toBe(0);
    expect(easeInOut(0, 10, 1)).toBe(10);
    expect(easeInOut(0, 10, 0.5)).toBeCloseTo(5, 6);
  });
  it('wraps negative values', () => {
    expect(wrap(-1, 10)).toBe(9);
    expect(wrap(11, 10)).toBe(1);
    expect(wrap(10, 10)).toBe(0);
  });
  it('produces reproducible random numbers in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
