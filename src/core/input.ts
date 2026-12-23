import { approach } from './math';

/** Keys are digital, so ramp toward the target and recentre a little faster. */
export function smoothSteer(current: number, target: number, dt: number): number {
  return approach(current, target, (target === 0 ? 8 : 6) * dt);
}
