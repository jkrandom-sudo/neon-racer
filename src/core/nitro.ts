import { clamp } from './math';
import type { Car, CarSpec, RaceEvent } from './types';

export const NITRO_DRAIN = 28; // per second
export const NITRO_MIN_START = 10;

export function addNitro(car: Car, spec: CarSpec, amount: number): void {
  car.nitro.amount = clamp(car.nitro.amount + amount, 0, spec.nitroCap);
}

/** `pressed` is true only on the step the key went down: it toggles the boost. */
export function updateNitro(car: Car, pressed: boolean, dt: number, events: RaceEvent[]): void {
  const n = car.nitro;
  if (pressed) {
    if (n.active) {
      n.active = false;
      events.push({ type: 'nitro-end', carId: car.id });
    } else if (n.amount >= NITRO_MIN_START) {
      n.active = true;
      events.push({ type: 'nitro-start', carId: car.id });
    }
  }
  if (n.active) {
    n.amount -= NITRO_DRAIN * dt;
    if (n.amount <= 0) {
      n.amount = 0;
      n.active = false;
      events.push({ type: 'nitro-end', carId: car.id });
    }
  }
}
