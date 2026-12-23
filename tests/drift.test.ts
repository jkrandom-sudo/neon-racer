import { describe, expect, it } from 'vitest';
import { ROAD_HALF_WIDTH } from '../src/config';
import { DRIFT_BOOST_TIME, DRIFT_NITRO, DRIFT_TIERS, cancelDrift, tierFor, updateDrift } from '../src/core/drift';
import type { Car, InputState, RaceEvent } from '../src/core/types';
import { DT, idle, makeCar, spec } from './helpers';

const fast = (): Car => makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
const hold = { ...idle, drift: true, steer: 1 };

function run(car: Car, input: InputState, seconds: number, events: RaceEvent[] = []): RaceEvent[] {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) updateDrift(car, input, spec, Math.abs(car.x) <= ROAD_HALF_WIDTH, DT, events);
  return events;
}

describe('drift', () => {
  it('maps charge to tiers', () => {
    expect(tierFor(0)).toBe(0);
    expect(tierFor(DRIFT_TIERS[0] - 0.01)).toBe(0);
    expect(tierFor(DRIFT_TIERS[0])).toBe(1);
    expect(tierFor(DRIFT_TIERS[1])).toBe(2);
    expect(tierFor(DRIFT_TIERS[2])).toBe(3);
  });
  it('starts when the key is held with steering at speed on the road', () => {
    const car = fast();
    const events = run(car, hold, DT);
    expect(car.drift.active).toBe(true);
    expect(car.drift.dir).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['drift-start']);
  });
  it('does not start when too slow, straight or off the road', () => {
    expect(run(makeCar({ speed: spec.topSpeed * 0.3, steer: 1 }), hold, DT)).toEqual([]);
    const straight = makeCar({ speed: spec.topSpeed * 0.8, steer: 0 });
    run(straight, { ...hold, steer: 0 }, DT);
    expect(straight.drift.active).toBe(false);
    const off = makeCar({ speed: spec.topSpeed * 0.8, steer: 1, x: ROAD_HALF_WIDTH + 1 });
    run(off, hold, DT);
    expect(off.drift.active).toBe(false);
  });
  it('reads the smoothed steering, not the raw input', () => {
    const rawOnly = makeCar({ speed: spec.topSpeed * 0.8, steer: 0 });
    expect(run(rawOnly, hold, DT)).toEqual([]); // input.steer is 1, car.steer is 0
    const smoothed = makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
    const events = run(smoothed, { ...idle, drift: true }, DT); // input.steer is 0, car.steer is 1
    expect(smoothed.drift.active).toBe(true);
    expect(events.map((e) => e.type)).toEqual(['drift-start']);
  });
  it('pays its tier when the car stalls mid-drift', () => {
    const car = fast();
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(1);
    car.speed = spec.topSpeed * 0.2;
    const events = run(car, hold, DT);
    expect(events).toEqual([{ type: 'drift-boost', carId: 0, value: 1 }]);
    expect(car.drift.active).toBe(false);
  });
  it('charges through three tiers while held on the road', () => {
    const car = fast();
    run(car, hold, 0.7);
    expect(car.drift.tier).toBe(0);
    run(car, hold, 0.3);
    expect(car.drift.tier).toBe(1);
    run(car, hold, 1.0);
    expect(car.drift.tier).toBe(2);
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(3);
    expect(car.drift.active).toBe(true);
  });
  it('loses its charge off the road but keeps drifting', () => {
    const car = fast();
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(1);
    car.x = ROAD_HALF_WIDTH + 1;
    run(car, hold, 0.5);
    expect(car.drift.active).toBe(true);
    expect(car.drift.charge).toBe(0);
    expect(car.drift.tier).toBe(0);
  });
  it('turns the nose into the drift and back out with counter-steer', () => {
    const car = fast();
    run(car, hold, 2 * DT);
    expect(car.drift.angle).toBeGreaterThan(0);
    expect(car.drift.angle).toBeLessThan(0.05);
    run(car, hold, 1.5);
    expect(car.drift.angle).toBeGreaterThan(0.45);
    expect(car.drift.angle).toBeLessThanOrEqual(0.52);
    car.steer = -1;
    run(car, { ...hold, steer: -1 }, 1.5);
    expect(car.drift.active).toBe(true);
    expect(car.drift.angle).toBeLessThan(0.2);
  });
  it('rewards a released drift with a boost and nitro', () => {
    const car = fast();
    run(car, hold, 2);
    expect(car.drift.tier).toBe(2);
    const before = car.nitro.amount;
    const events = run(car, idle, DT);
    expect(car.drift.active).toBe(false);
    expect(car.drift.boostTime).toBeCloseTo(DRIFT_BOOST_TIME[2], 1);
    expect(car.drift.boostTier).toBe(2);
    expect(car.nitro.amount).toBeCloseTo(before + DRIFT_NITRO[2], 0);
    expect(events).toEqual([{ type: 'drift-boost', carId: 0, value: 2 }]);
  });
  it('gives nothing when released before the first tier', () => {
    const car = fast();
    run(car, hold, 0.3);
    const events = run(car, idle, DT);
    expect(car.drift.active).toBe(false);
    expect(car.drift.boostTime).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['drift-lost']);
  });
  it('ends when the car gets too slow, and the angle settles back', () => {
    const car = fast();
    run(car, hold, 1);
    car.speed = spec.topSpeed * 0.2;
    run(car, hold, DT);
    expect(car.drift.active).toBe(false);
    run(car, idle, 1.5);
    expect(car.drift.angle).toBeLessThan(0.01);
    expect(car.drift.dir).toBe(0);
  });
  it('cancelDrift wipes an active drift', () => {
    const car = fast();
    run(car, hold, 1.2);
    const events: RaceEvent[] = [];
    cancelDrift(car, events);
    expect(car.drift.active).toBe(false);
    expect(car.drift.charge).toBe(0);
    expect(car.drift.tier).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['drift-lost']);
  });
});
