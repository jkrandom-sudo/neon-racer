import { ROAD_HALF_WIDTH } from '../config';
import { damp } from './math';
import { addNitro } from './nitro';
import type { Car, CarSpec, InputState, RaceEvent } from './types';

export const DRIFT_TIERS = [0.8, 1.8, 3.0];
export const DRIFT_BOOST_TIME = [0, 0.5, 0.9, 1.4];
export const DRIFT_NITRO = [0, 8, 16, 26];

export function tierFor(charge: number): 0 | 1 | 2 | 3 {
  if (charge >= DRIFT_TIERS[2]) return 3;
  if (charge >= DRIFT_TIERS[1]) return 2;
  if (charge >= DRIFT_TIERS[0]) return 1;
  return 0;
}

/**
 * Run the drift state machine for one sub-step. `onRoad` is |x| <= ROAD_HALF_WIDTH.
 * Steering is read from the smoothed `car.steer`, not `input.steer`: the caller must update
 * `car.steer` before calling. Only the drift key is read from `input`.
 */
export function updateDrift(car: Car, input: InputState, spec: CarSpec, onRoad: boolean, dt: number, events: RaceEvent[]): void {
  const d = car.drift;
  if (d.boostTime > 0) d.boostTime = Math.max(0, d.boostTime - dt);
  if (!d.active) {
    d.angle = damp(d.angle, 0, 6, dt);
    if (input.drift && onRoad && car.speed > 0.45 * spec.topSpeed && Math.abs(car.steer) > 0.3) {
      d.active = true;
      d.dir = car.steer > 0 ? 1 : -1;
      d.charge = 0;
      d.tier = 0;
      events.push({ type: 'drift-start', carId: car.id });
    }
    return;
  }
  if (!input.drift || car.speed < 0.3 * spec.topSpeed) {
    endDrift(car, spec, onRoad, events);
    return;
  }
  const safe = Math.abs(car.x) <= ROAD_HALF_WIDTH + 0.5;
  d.angle = damp(d.angle, d.dir * (0.3 + 0.22 * car.steer * d.dir), 5, dt);
  d.charge = safe ? d.charge + dt * (0.5 + 0.5 * Math.abs(car.steer)) : 0;
  d.tier = tierFor(d.charge);
}

function endDrift(car: Car, spec: CarSpec, onRoad: boolean, events: RaceEvent[]): void {
  const d = car.drift;
  d.active = false;
  d.dir = 0;
  if (onRoad && d.tier > 0) {
    d.boostTime = DRIFT_BOOST_TIME[d.tier];
    d.boostTier = d.tier;
    addNitro(car, spec, DRIFT_NITRO[d.tier]);
    events.push({ type: 'drift-boost', carId: car.id, value: d.tier });
  } else {
    events.push({ type: 'drift-lost', carId: car.id });
  }
  d.charge = 0;
  d.tier = 0;
}

/** A collision wipes the drift charge and ends the drift. */
export function cancelDrift(car: Car, events: RaceEvent[]): void {
  if (!car.drift.active) return;
  car.drift.active = false;
  car.drift.dir = 0;
  car.drift.charge = 0;
  car.drift.tier = 0;
  events.push({ type: 'drift-lost', carId: car.id });
}
