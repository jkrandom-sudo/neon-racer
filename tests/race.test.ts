import { describe, expect, it } from 'vitest';
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TrackBuilder } from '../src/core/track';
import type { InputState, RaceOptions, Track } from '../src/core/types';
import { DT, idle } from './helpers';

const short: Track = new TrackBuilder('sunset', 1).straight(20).build(2); // 300 m, two laps
const opts = (over: Partial<RaceOptions> = {}): RaceOptions => ({
  track: short,
  car: CARS[0],
  difficulty: DIFFICULTIES[1],
  seed: 1,
  autopilot: false,
  ...over,
});

function started(over: Partial<RaceOptions> = {}): Race {
  const race = new Race(opts(over));
  for (let i = 0; i < Math.ceil(3 / DT) + 1; i++) race.step(DT, idle);
  race.drainEvents();
  return race;
}

describe('Race', () => {
  it('starts on a six-car grid with the player last', () => {
    const race = new Race(opts());
    expect(race.state.cars).toHaveLength(6);
    expect(race.state.cars[0].isPlayer).toBe(true);
    expect(race.state.cars.map((c) => c.id)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(race.state.cars.map((c) => c.z)).toEqual([-31, -6, -11, -16, -21, -26]);
    expect(race.state.standings).toEqual([1, 2, 3, 4, 5, 0]);
    expect(race.position).toBe(6);
    expect(race.state.cars.every((c) => c.lap === -1)).toBe(true);
  });
  it('counts down without moving, then goes', () => {
    const race = new Race(opts());
    const z0 = race.state.cars.map((c) => c.z);
    const events = [];
    for (let i = 0; i < 3 / DT + 2; i++) {
      race.step(DT, { ...idle, throttle: true } satisfies InputState);
      events.push(...race.drainEvents());
    }
    expect(race.state.phase).toBe('racing');
    expect(race.state.time).toBeLessThan(3 * DT);
    race.state.cars.forEach((c, i) => expect(Math.abs(c.z - z0[i])).toBeLessThan(0.01)); // at most two racing steps have run
    expect(events.map((e) => e.type)).toEqual(['countdown', 'countdown', 'countdown', 'go']);
    expect(events.slice(0, 3).map((e) => e.value)).toEqual([3, 2, 1]);
  });
  it('lets an autopilot player drive and ranks cars by distance', () => {
    const race = started({ autopilot: true });
    for (let i = 0; i < 3 / DT; i++) race.step(DT, idle);
    const zs = race.state.standings.map((id) => race.state.cars[id].z);
    expect(zs).toEqual([...zs].sort((a, b) => b - a));
    expect(race.state.cars[0].z).toBeGreaterThan(20);
    expect(race.state.cars.slice(1).every((c) => c.z > -31)).toBe(true);
  });
  it('counts laps, finishes, and keeps simulating the others', () => {
    const race = started({ autopilot: true });
    const types: string[] = [];
    let guard = 0;
    while (!race.done && guard++ < 60 / DT) {
      race.step(DT, idle);
      types.push(...race.drainEvents().map((e) => e.type));
    }
    expect(race.done).toBe(true);
    expect(race.state.phase).toBe('finished');
    for (const car of race.state.cars) {
      expect(car.finished).toBe(true);
      expect(car.lapTimes).toHaveLength(2);
      expect(car.lapTimes.every((t) => t > 0)).toBe(true);
    }
    const times = race.state.standings.map((id) => race.state.cars[id].finishTime);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(types.filter((t) => t === 'finish')).toHaveLength(1);
    expect(types).toContain('lap');
    expect(types).toContain('final-lap');
  });
  it('bumps a car it drives into', () => {
    const race = started();
    const [player, rival] = race.state.cars;
    rival.z = player.z + 2;
    rival.x = player.x + 0.4;
    rival.speed = 30;
    player.speed = 50;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'collision-car')).toBe(true);
    expect(rival.x - player.x).toBeGreaterThanOrEqual(1.6);
    expect(player.speed).toBeLessThanOrEqual(rival.speed);
  });
  it('stops at a solid roadside object', () => {
    const track = new TrackBuilder('sunset', 1).straight(20).build(2);
    track.segments[10].sprites.push({ kind: 'pine', x: 5, w: 2, h: 6, solid: true });
    const race = started({ track });
    const player = race.state.cars[0];
    player.z = 50;
    player.x = 5;
    player.speed = 20;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'collision-scenery')).toBe(true);
    expect(player.speed).toBeLessThanOrEqual(8);
    expect(player.x).toBeLessThan(5 - 1.85);
  });
  it('rewards a close pass and fills nitro in a slipstream', () => {
    const race = started();
    const [player, rival] = race.state.cars;
    rival.z = player.z + 0.1;
    rival.x = player.x + 2;
    rival.speed = 40;
    player.speed = 50;
    player.z = rival.z - 0.05;
    const before = player.nitro.amount;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'near-miss')).toBe(true);
    expect(player.nitro.amount).toBeGreaterThanOrEqual(before + 10);

    const race2 = started();
    const p2 = race2.state.cars[0];
    const r2 = race2.state.cars[3]; // ECHO, who keeps to the centre lane
    for (const c of race2.state.cars) if (c !== p2 && c !== r2) c.z = -500; // clear the road
    p2.x = 0;
    r2.x = 0;
    r2.z = p2.z + 12;
    r2.speed = 75;
    p2.speed = 60;
    const n0 = p2.nitro.amount;
    for (let i = 0; i < 1 / DT; i++) race2.step(DT, { ...idle, throttle: true });
    expect(p2.drafting).toBe(true);
    expect(p2.nitro.amount).toBeGreaterThan(n0 + 5);
  });
  it('fires nitro once per key press', () => {
    const race = started();
    const player = race.state.cars[0];
    player.nitro.amount = 50;
    for (let i = 0; i < 60; i++) race.step(DT, { ...idle, throttle: true, nitro: true });
    expect(race.drainEvents().filter((e) => e.type === 'nitro-start')).toHaveLength(1);
    expect(player.nitro.active).toBe(true);
  });
});
