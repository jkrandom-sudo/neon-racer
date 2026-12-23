import { CARS } from '../src/core/cars';
import { TrackBuilder } from '../src/core/track';
import type { Car, CarSpec, InputState, Track } from '../src/core/types';

export const spec: CarSpec = CARS[0];
export const idle: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };
export const flatTrack: Track = new TrackBuilder('sunset', 1).straight(400).build();
export const DT = 1 / 120;

/** In-memory stand-in for localStorage. */
export class MemoryStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

export function makeCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 0,
    name: 'YOU',
    isPlayer: true,
    model: 0,
    color: 0,
    z: 100,
    x: 0,
    speed: 0,
    vx: 0,
    steer: 0,
    lap: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    drift: { active: false, dir: 0, angle: 0, charge: 0, tier: 0, boostTime: 0, boostTier: 0 },
    nitro: { amount: 50, active: false },
    drafting: false,
    ...overrides,
  };
}
