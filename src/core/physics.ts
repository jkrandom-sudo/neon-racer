import { BRAKE, CENTRIFUGAL, OFFROAD_LIMIT, PLAYER_X_LIMIT, ROAD_HALF_WIDTH, STEER_RATE } from '../config';
import { updateDrift } from './drift';
import { smoothSteer } from './input';
import { clamp, damp } from './math';
import { updateNitro } from './nitro';
import { segmentIndexAt } from './track';
import type { Car, CarSpec, InputState, RaceEvent, Track } from './types';

/** Lateral speed available to the driver in m/s: zero when stopped, weaker near top speed. */
export function steeringAuthority(speed: number, spec: CarSpec): number {
  return STEER_RATE * ROAD_HALF_WIDTH * spec.steer * Math.min(1, speed / 15) * (1 - (0.45 * speed) / spec.topSpeed);
}

/** Advance the player's car by one sub-step. `nitroPressed` is true only on the step the key went down. */
export function stepPlayer(
  car: Car,
  input: InputState,
  track: Track,
  spec: CarSpec,
  dt: number,
  events: RaceEvent[],
  nitroPressed: boolean,
): void {
  car.steer = smoothSteer(car.steer, input.steer, dt);
  const onRoad = Math.abs(car.x) <= ROAD_HALF_WIDTH;
  const seg = track.segments[segmentIndexAt(track, car.z)];

  updateNitro(car, nitroPressed, dt, events);
  updateDrift(car, input, spec, onRoad, dt, events);

  const boosting = car.nitro.active;
  const driftBoost = car.drift.boostTime > 0;
  let topEff = spec.topSpeed * (boosting ? 1.22 : 1) * (driftBoost ? 1.08 : 1);
  if (!onRoad) topEff = OFFROAD_LIMIT; // off the road there is no grip to go faster
  const accel = spec.accel * (boosting ? 2.2 : 1) * (driftBoost ? 1.6 : 1);

  let dv = -6 * seg.slope;
  if (input.brake) dv -= BRAKE;
  if (input.throttle) dv += Math.max(-10, accel * (1 - Math.pow(car.speed / topEff, 3)));
  // Slipstream: less drag, added outside the top-speed taper, so the car is pulled about 7% past its top speed.
  if (car.drafting && input.throttle) dv += 3;
  else dv -= 0.2 + 0.012 * car.speed;
  if (car.drift.active) dv -= 3;
  car.speed = Math.max(0, car.speed + dv * dt);
  if (!onRoad && car.speed > OFFROAD_LIMIT) car.speed = damp(car.speed, OFFROAD_LIMIT, 3, dt);

  const auth = steeringAuthority(car.speed, spec) * (onRoad ? 1 : 0.6);
  if (car.drift.active) {
    const target = car.drift.dir * 0.35 * auth + car.steer * 1.35 * auth;
    car.vx = damp(car.vx, target, 2.5, dt);
  } else {
    car.vx = car.steer * auth;
  }
  car.x += car.vx * dt;
  car.x -= seg.curve * car.speed * car.speed * CENTRIFUGAL * dt;
  car.x = clamp(car.x, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
  car.z += car.speed * dt;
}
