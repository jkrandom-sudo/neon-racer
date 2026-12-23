import { describe, expect, it } from 'vitest';
import { OFFROAD_LIMIT, ROAD_HALF_WIDTH, SEGMENT_LENGTH } from '../src/config';
import { steeringAuthority, stepPlayer } from '../src/core/physics';
import { TrackBuilder } from '../src/core/track';
import type { Car, InputState, RaceEvent, Track } from '../src/core/types';
import { DT, flatTrack, idle, makeCar, spec } from './helpers';

const go = { ...idle, throttle: true };
const HOLD = 150 * SEGMENT_LENGTH; // inside the constant-curvature part of a curve(100, k) road

/** Step the player for a number of seconds. `each` runs after every step, e.g. to pin the car in place. */
function runPlayer(
  car: Car,
  input: InputState,
  track: Track,
  seconds: number,
  events: RaceEvent[] = [],
  each?: () => void,
): RaceEvent[] {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepPlayer(car, input, track, spec, DT, events, false);
    each?.();
  }
  return events;
}

describe('player physics', () => {
  it('accelerates to 95% of top speed on the flat', () => {
    const car = makeCar();
    runPlayer(car, go, flatTrack, 15);
    expect(car.speed).toBeGreaterThan(0.95 * spec.topSpeed);
    expect(car.speed).toBeLessThanOrEqual(spec.topSpeed);
  });
  it('coasts down and brakes to a stop', () => {
    const coasting = makeCar({ speed: 60 });
    runPlayer(coasting, idle, flatTrack, 3);
    expect(coasting.speed).toBeLessThan(59.4);
    expect(coasting.speed).toBeGreaterThan(50);
    const braking = makeCar({ speed: 60 });
    runPlayer(braking, { ...idle, brake: true }, flatTrack, 2);
    expect(braking.speed).toBe(0);
  });
  it('slows to the off-road limit', () => {
    const car = makeCar({ speed: 70, x: ROAD_HALF_WIDTH + 1 });
    runPlayer(car, go, flatTrack, 5);
    expect(car.speed).toBeLessThan(OFFROAD_LIMIT + 0.5);
    expect(car.speed).toBeGreaterThan(OFFROAD_LIMIT - 1);
  });
  it('is pushed outward by a curve when not steering', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.01).build();
    const a = makeCar({ speed: 60, z: HOLD });
    runPlayer(a, go, right, 1);
    expect(a.x).toBeLessThan(-0.5);
    const left = new TrackBuilder('sunset', 1).curve(100, -0.01).build();
    const b = makeCar({ speed: 60, z: HOLD });
    runPlayer(b, go, left, 1);
    expect(b.x).toBeGreaterThan(0.5);
  });
  it('can hold the gentlest track-1 curve at top speed by steering into it', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.008).build();
    const car = makeCar({ speed: spec.topSpeed, steer: 1, z: HOLD });
    runPlayer(car, { ...go, steer: 1 }, right, 4);
    expect(car.x).toBeGreaterThan(0);
    expect(car.x).toBeLessThan(ROAD_HALF_WIDTH);
  });
  it('runs faster downhill than uphill', () => {
    const up = new TrackBuilder('sunset', 1).road(20, 60, 20, 0, 12).build();
    const down = new TrackBuilder('sunset', 1).road(20, 60, 20, 0, -12).build();
    const a = makeCar({ speed: 50 });
    const b = makeCar({ speed: 50 });
    runPlayer(a, idle, up, 6); // coasting, so the slope is not masked by the taper near top speed
    runPlayer(b, idle, down, 6);
    expect(b.speed).toBeGreaterThan(a.speed + 1.5);
  });
  it('ramps steering and keeps the car inside the world', () => {
    const car = makeCar({ speed: 40 });
    stepPlayer(car, { ...go, steer: 1 }, flatTrack, spec, DT, [], false);
    expect(car.steer).toBeGreaterThan(0);
    expect(car.steer).toBeLessThan(0.1);
    car.x = 8.99;
    car.steer = 1;
    runPlayer(car, { ...go, steer: 1 }, flatTrack, 2);
    expect(car.x).toBe(9);
  });
  it('has less steering authority at top speed than at mid speed', () => {
    expect(steeringAuthority(spec.topSpeed, spec)).toBeLessThan(steeringAuthority(spec.topSpeed / 2, spec));
    expect(steeringAuthority(0, spec)).toBe(0);
  });
  it('gains a little speed in a slipstream', () => {
    const solo = makeCar({ speed: spec.topSpeed * 0.98 });
    const drafting = makeCar({ speed: spec.topSpeed * 0.98, drafting: true });
    runPlayer(solo, go, flatTrack, 10);
    runPlayer(drafting, go, flatTrack, 10);
    expect(drafting.speed).toBeGreaterThan(solo.speed + 1);
    expect(drafting.speed).toBeLessThan(spec.topSpeed * 1.1);
  });
  it('pushes the car past its normal top speed on nitro', () => {
    const car = makeCar({ speed: spec.topSpeed, nitro: { amount: spec.nitroCap, active: false } });
    stepPlayer(car, { ...go, nitro: true }, flatTrack, spec, DT, [], true);
    expect(car.nitro.active).toBe(true);
    for (let i = 0; i < 5 / DT; i++) {
      car.nitro.amount = spec.nitroCap;
      stepPlayer(car, go, flatTrack, spec, DT, [], false);
    }
    expect(car.speed).toBeGreaterThan(spec.topSpeed * 1.15);
    expect(car.speed).toBeLessThan(spec.topSpeed * 1.23);
  });
  it('builds lateral speed with inertia while drifting, then beats grip', () => {
    const car = makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
    const pin = (): void => {
      car.x = 0;
    };
    stepPlayer(car, { ...go, drift: true, steer: 1 }, flatTrack, spec, DT, [], false);
    expect(car.drift.active).toBe(true);
    expect(Math.abs(car.vx)).toBeLessThan(0.5);
    runPlayer(car, { ...go, drift: true, steer: 1 }, flatTrack, 1.5, [], pin);
    expect(car.vx).toBeGreaterThan(1.5 * steeringAuthority(car.speed, spec));
    car.steer = -1;
    runPlayer(car, { ...go, drift: true, steer: -1 }, flatTrack, 1.5, [], pin);
    expect(car.drift.active).toBe(true);
    expect(car.vx).toBeLessThan(0);
  });
});
