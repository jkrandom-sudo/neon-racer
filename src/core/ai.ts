import { AI_X_LIMIT, CAR_LENGTH } from '../config';
import { clamp } from './math';
import { maxCurveAhead, segmentIndexAt } from './track';
import type { Car, Track } from './types';

export interface AiProfile {
  name: string;
  model: number; // index into CARS
  color: number; // paint index
  speedVar: number; // personal top-speed multiplier
  lane: number; // preferred lane centre, metres
  laneSpeed: number; // lateral speed, m/s
}

export interface AiTuning {
  topSpeed: number; // m/s, before the personal multiplier
  aLat: number; // cornering limit, m/s²
  rubber: number; // 0 disables rubber-banding
}

export const AI_ROSTER: AiProfile[] = [
  { name: 'NOVA', model: 1, color: 3, speedVar: 1.01, lane: -2.4, laneSpeed: 5.5 },
  { name: 'BLAZE', model: 2, color: 4, speedVar: 1.0, lane: 2.4, laneSpeed: 5.0 },
  { name: 'ECHO', model: 0, color: 5, speedVar: 0.99, lane: 0, laneSpeed: 4.5 },
  { name: 'RIFT', model: 1, color: 6, speedVar: 0.985, lane: -1.2, laneSpeed: 4.0 },
  { name: 'ONYX', model: 2, color: 7, speedVar: 0.98, lane: 1.2, laneSpeed: 4.0 },
];

export const AUTOPILOT: AiProfile = { name: 'YOU', model: 0, color: 0, speedVar: 1.0, lane: 0, laneSpeed: 6 };

/** Drive one car for one sub-step: brake for bends, hold a line, pull out to pass slower cars. */
export function stepAi(
  car: Car,
  profile: AiProfile,
  cars: Car[],
  track: Track,
  tuning: AiTuning,
  dt: number,
  playerId: number,
): void {
  const ahead = 20 + 0.9 * car.speed;
  const k = maxCurveAhead(track, car.z, ahead);
  const vCorner = k > 1e-6 ? Math.sqrt(tuning.aLat / k) : Infinity;

  let factor = profile.speedVar;
  if (tuning.rubber > 0 && car.id !== playerId) {
    const gap = car.z - cars[playerId].z;
    const pull = tuning.rubber * 0.08 * clamp((Math.abs(gap) - 40) / 150, 0, 1);
    factor *= 1 - Math.sign(gap) * pull;
  }
  const curve = track.segments[segmentIndexAt(track, car.z + ahead * 0.5)].curve;
  let targetX = profile.lane + Math.sign(curve) * 1.8 * Math.min(1, Math.abs(curve) / 0.015);

  const look = 12 + 0.5 * car.speed;
  let blocker: Car | null = null;
  for (const other of cars) {
    if (other === car) continue;
    const dz = other.z - car.z;
    if (dz > 0 && dz < look && other.speed < car.speed && Math.abs(other.x - car.x) < 2) {
      if (!blocker || dz < blocker.z - car.z) blocker = other;
    }
  }
  let vLimit = Infinity;
  if (blocker) {
    // A slot is free when no car ahead within the look distance and no car alongside is near it.
    const clear = (x: number): boolean =>
      Math.abs(x) <= AI_X_LIMIT &&
      cars.every(
        (c) => c === car || c === blocker || c.z - car.z > look || c.z - car.z < -CAR_LENGTH || Math.abs(c.x - x) > 1.7,
      );
    const options = [blocker.x - 2.4, blocker.x + 2.4].filter(clear);
    if (options.length > 0) {
      targetX = options.sort((x, y) => Math.abs(x - car.x) - Math.abs(y - car.x))[0];
    } else if (blocker.z - car.z < 6 + 0.25 * car.speed) {
      vLimit = blocker.speed + 1; // boxed in: follow until a slot opens
    }
  }
  const vTarget = Math.min(tuning.topSpeed * factor, vCorner, vLimit);
  car.speed = car.speed < vTarget ? Math.min(vTarget, car.speed + 12 * dt) : Math.max(vTarget, car.speed - 30 * dt);

  // Hold the line while alongside another car: never steer back into it mid-pass.
  for (const other of cars) {
    if (other === car || Math.abs(other.z - car.z) >= CAR_LENGTH + 2 || Math.abs(other.x - car.x) >= 2.2) continue;
    targetX = other.x >= car.x ? Math.min(targetX, car.x) : Math.max(targetX, car.x);
  }
  targetX = clamp(targetX, -AI_X_LIMIT, AI_X_LIMIT);
  const move = clamp(targetX - car.x, -profile.laneSpeed * dt, profile.laneSpeed * dt);
  car.vx = move / dt;
  car.x += move;
  car.z += car.speed * dt;
}
