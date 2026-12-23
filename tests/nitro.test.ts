import { describe, expect, it } from 'vitest';
import { NITRO_DRAIN, NITRO_MIN_START, addNitro, updateNitro } from '../src/core/nitro';
import type { RaceEvent } from '../src/core/types';
import { DT, makeCar, spec } from './helpers';

describe('nitro', () => {
  it('starts on a press when there is enough in the tank', () => {
    const car = makeCar();
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(true);
    expect(events).toEqual([{ type: 'nitro-start', carId: 0 }]);
  });
  it('ignores a press below the minimum', () => {
    const car = makeCar({ nitro: { amount: NITRO_MIN_START - 1, active: false } });
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(false);
    expect(events).toEqual([]);
  });
  it('drains at the documented rate and stops when empty', () => {
    const car = makeCar({ nitro: { amount: 30, active: false } });
    updateNitro(car, true, DT, []);
    for (let i = 1; i < 1 / DT; i++) updateNitro(car, false, DT, []);
    expect(car.nitro.amount).toBeCloseTo(30 - NITRO_DRAIN, 1);
    const events: RaceEvent[] = [];
    for (let i = 0; i < (30 / NITRO_DRAIN + 0.1) / DT; i++) updateNitro(car, false, DT, events);
    expect(car.nitro.amount).toBe(0);
    expect(car.nitro.active).toBe(false);
    expect(events.map((e) => e.type)).toEqual(['nitro-end']);
  });
  it('stops on a second press', () => {
    const car = makeCar();
    updateNitro(car, true, DT, []);
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(false);
    expect(events.map((e) => e.type)).toEqual(['nitro-end']);
  });
  it('does nothing without a press', () => {
    const car = makeCar({ nitro: { amount: 40, active: false } });
    updateNitro(car, false, DT, []);
    expect(car.nitro).toEqual({ amount: 40, active: false });
  });
  it('clamps the tank', () => {
    const car = makeCar({ nitro: { amount: spec.nitroCap - 5, active: false } });
    addNitro(car, spec, 50);
    expect(car.nitro.amount).toBe(spec.nitroCap);
    addNitro(car, spec, -500);
    expect(car.nitro.amount).toBe(0);
  });
});
