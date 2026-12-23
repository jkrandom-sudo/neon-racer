import { describe, expect, it } from 'vitest';
import { AI_ROSTER, AUTOPILOT, stepAi, type AiTuning } from '../src/core/ai';
import { AI_X_LIMIT } from '../src/config';
import { TrackBuilder } from '../src/core/track';
import type { Track } from '../src/core/types';
import { DT, makeCar, spec } from './helpers';

const tuning: AiTuning = { topSpeed: spec.topSpeed, aLat: 30, rubber: 0 };
const neutral = AI_ROSTER[2]; // lane 0
const straight = new TrackBuilder('sunset', 1).straight(400).build();

function run(car: ReturnType<typeof makeCar>, cars: ReturnType<typeof makeCar>[], track: Track, seconds: number, t: AiTuning = tuning): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) stepAi(car, neutral, cars, track, t, DT, 0);
}

describe('AI driver', () => {
  it('accelerates to its personal top speed on a straight', () => {
    const car = makeCar({ id: 1, isPlayer: false });
    run(car, [car], straight, 12);
    expect(car.speed).toBeCloseTo(spec.topSpeed * neutral.speedVar, 0);
  });
  it('slows to the cornering speed for a tight bend', () => {
    const track = new TrackBuilder('sunset', 1).straight(60).curve(60, 0.02).straight(60).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: spec.topSpeed, z: 180 * 5 });
    run(car, [car], track, 6);
    expect(car.speed).toBeCloseTo(Math.sqrt(30 / 0.02), 0);
  });
  it('stays on the road through a long hairpin', () => {
    const track = new TrackBuilder('sunset', 1).curve(100, 0.028).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: 40 });
    run(car, [car], track, 20);
    expect(Math.abs(car.x)).toBeLessThanOrEqual(AI_X_LIMIT);
  });
  it('moves to the inside of a bend', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.015).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: 40, z: 150 * 5 });
    run(car, [car], right, 3);
    expect(car.x).toBeGreaterThan(1.5);
  });
  it('pulls out to pass a slower car ahead', () => {
    const player = makeCar({ id: 0, z: -500 });
    const slow = makeCar({ id: 2, isPlayer: false, z: 150, x: 0, speed: 30 });
    const car = makeCar({ id: 1, isPlayer: false, z: 100, x: 0, speed: 60 });
    run(car, [player, car, slow], straight, 0.7);
    expect(Math.abs(car.x)).toBeGreaterThan(1.5);
    expect(Math.abs(car.x)).toBeLessThanOrEqual(AI_X_LIMIT);
  });
  it('holds its line when the road ahead is clear', () => {
    const player = makeCar({ id: 0, z: -500 });
    const car = makeCar({ id: 1, isPlayer: false, speed: 50 });
    run(car, [player, car], straight, 3);
    expect(car.x).toBeCloseTo(0, 5);
  });
  it('eases off when far ahead of the player and pushes when far behind', () => {
    const rb: AiTuning = { topSpeed: 60, aLat: 30, rubber: 1 };
    const player = makeCar({ id: 0, z: 0 });
    const ahead = makeCar({ id: 1, isPlayer: false, z: 300, speed: 60 });
    const behind = makeCar({ id: 2, isPlayer: false, z: -300, speed: 60 });
    run(ahead, [player, ahead, behind], straight, 1, rb);
    run(behind, [player, ahead, behind], straight, 1, rb);
    expect(ahead.speed).toBeCloseTo(60 * neutral.speedVar * 0.92, 1);
    expect(behind.speed).toBeCloseTo(60 * neutral.speedVar * 1.08, 1);
    const close = makeCar({ id: 3, isPlayer: false, z: 20, speed: 60 * neutral.speedVar });
    stepAi(close, neutral, [player, close], straight, rb, DT, 0);
    expect(close.speed).toBeCloseTo(60 * neutral.speedVar, 6);
  });
  it('has five distinct opponents and a neutral autopilot', () => {
    expect(AI_ROSTER).toHaveLength(5);
    expect(new Set(AI_ROSTER.map((p) => p.color)).size).toBe(5);
    expect(new Set(AI_ROSTER.map((p) => p.name)).size).toBe(5);
    expect(AUTOPILOT.speedVar).toBe(1);
  });
});
