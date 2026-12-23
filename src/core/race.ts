import { CAR_LENGTH, PLAYER_X_LIMIT } from '../config';
import { AI_ROSTER, AUTOPILOT, stepAi, type AiProfile, type AiTuning } from './ai';
import { CARS } from './cars';
import { cancelDrift } from './drift';
import { clamp } from './math';
import { addNitro } from './nitro';
import { stepPlayer } from './physics';
import { segmentIndexAt } from './track';
import type { Car, InputState, RaceEvent, RaceOptions, RaceState } from './types';

const COUNTDOWN = 3;
const GRID_FIRST = 6;
const GRID_GAP = 5;
const GRID_X = 1.2;
const HIT_Z = 3.8;
const HIT_X = 1.6;
const HIT_HALF_WIDTH = 0.85; // half a car, for scenery
const HIT_COOLDOWN = 0.3;

function makeCar(id: number, name: string, isPlayer: boolean, model: number, color: number, z: number, x: number): Car {
  return {
    id,
    name,
    isPlayer,
    model,
    color,
    z,
    x,
    speed: 0,
    vx: 0,
    steer: 0,
    lap: -1,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    drift: { active: false, dir: 0, angle: 0, charge: 0, tier: 0, boostTime: 0, boostTier: 0 },
    nitro: { amount: 0, active: false },
    drafting: false,
  };
}

export class Race {
  readonly state: RaceState;
  private readonly player: Car;
  private readonly ai: { car: Car; profile: AiProfile }[] = [];
  private readonly cooldown: number[] = [];
  private prevNitro = false;
  private prevPlayerZ = 0;
  private hitCooldown = 0;

  constructor(private readonly opts: RaceOptions) {
    const model = CARS.indexOf(opts.car);
    const player = makeCar(0, 'YOU', true, model, model, -(GRID_FIRST + GRID_GAP * AI_ROSTER.length), GRID_X);
    const cars: Car[] = [player];
    AI_ROSTER.forEach((profile, i) => {
      const car = makeCar(i + 1, profile.name, false, profile.model, profile.color, -(GRID_FIRST + GRID_GAP * i), i % 2 === 0 ? -GRID_X : GRID_X);
      cars.push(car);
      this.ai.push({ car, profile });
    });
    this.player = player;
    this.prevPlayerZ = player.z;
    this.state = {
      phase: 'countdown',
      countdown: COUNTDOWN,
      time: 0,
      cars,
      standings: cars.map((c) => c.id),
      events: [{ type: 'countdown', carId: 0, value: COUNTDOWN }],
    };
    this.updateStandings();
  }

  /** True once every car has completed all laps. */
  get done(): boolean {
    return this.state.cars.every((c) => c.finished);
  }

  /** Player's place, 1-based. */
  get position(): number {
    return this.state.standings.indexOf(this.player.id) + 1;
  }

  drainEvents(): RaceEvent[] {
    return this.state.events.splice(0);
  }

  step(dt: number, input: InputState): void {
    const s = this.state;
    if (s.phase === 'countdown') {
      const before = Math.ceil(s.countdown - 1e-9);
      s.countdown -= dt;
      if (s.countdown <= 1e-9) {
        s.countdown = 0;
        s.phase = 'racing';
        s.events.push({ type: 'go', carId: 0 });
      } else {
        const after = Math.ceil(s.countdown - 1e-9);
        if (after !== before && after > 0) s.events.push({ type: 'countdown', carId: 0, value: after });
      }
      this.prevNitro = input.nitro;
      return;
    }

    s.time += dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    for (let i = 0; i < this.cooldown.length; i++) this.cooldown[i] = Math.max(0, this.cooldown[i] - dt);

    const { track, car: spec, difficulty } = this.opts;
    const player = this.player;
    this.prevPlayerZ = player.z;
    const human = s.phase === 'racing' && !this.opts.autopilot;
    if (human) {
      this.updateDrafting(dt);
      stepPlayer(player, input, track, spec, dt, s.events, input.nitro && !this.prevNitro);
    } else {
      const autopilot: AiTuning = { topSpeed: spec.topSpeed, aLat: 40, rubber: 0 };
      stepAi(player, AUTOPILOT, s.cars, track, autopilot, dt, player.id);
    }
    const tuning: AiTuning = {
      topSpeed: spec.topSpeed * difficulty.speedFactor,
      aLat: difficulty.aLat,
      rubber: difficulty.rubber,
    };
    for (const { car, profile } of this.ai) stepAi(car, profile, s.cars, track, tuning, dt, player.id);

    const bumped = this.collideCars();
    if (human) this.collideScenery();
    this.updateLaps();
    if (human && !bumped) this.updateNearMiss();
    this.updateStandings();
    this.prevNitro = input.nitro;
  }

  private updateDrafting(dt: number): void {
    const p = this.player;
    p.drafting =
      p.speed > 30 &&
      this.state.cars.some((c) => !c.isPlayer && c.z - p.z > 3 && c.z - p.z < 30 && Math.abs(c.x - p.x) < 1.2);
    if (p.drafting) addNitro(p, this.opts.car, 6 * dt);
  }

  /** Separate overlapping cars; returns true when the player was involved. */
  private collideCars(): boolean {
    const cars = this.state.cars;
    let involved = false;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dz = a.z - b.z;
        const dx = a.x - b.x;
        if (Math.abs(dz) >= HIT_Z || Math.abs(dx) >= HIT_X) continue;
        const push = (HIT_X - Math.abs(dx)) / 2 + 0.01;
        const side = dx !== 0 ? Math.sign(dx) : a.id < b.id ? -1 : 1;
        a.x += side * push;
        b.x -= side * push;
        const front = dz >= 0 ? a : b;
        const rear = dz >= 0 ? b : a;
        rear.speed = Math.max(0, Math.min(rear.speed, front.speed - 0.5));
        front.speed += 0.5;
        if (a.isPlayer || b.isPlayer) {
          involved = true;
          cancelDrift(this.player, this.state.events);
          if (this.hitCooldown <= 0) {
            this.state.events.push({ type: 'collision-car', carId: 0 });
            this.hitCooldown = HIT_COOLDOWN;
          }
        }
      }
    }
    for (const c of cars) c.x = clamp(c.x, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
    return involved;
  }

  private collideScenery(): void {
    const p = this.player;
    const segs = this.opts.track.segments;
    for (const seg of [segs[segmentIndexAt(this.opts.track, p.z)], segs[segmentIndexAt(this.opts.track, p.z + CAR_LENGTH)]]) {
      for (const sp of seg.sprites) {
        if (!sp.solid || p.speed <= 5 || Math.abs(p.x - sp.x) >= sp.w / 2 + HIT_HALF_WIDTH) continue;
        // Push back to the side the car came from; if it was dead centre, toward the road.
        const side = Math.sign(p.x - sp.x) || (sp.x > 0 ? -1 : 1);
        p.x = sp.x + side * (sp.w / 2 + HIT_HALF_WIDTH + 0.02);
        p.speed = Math.min(p.speed * 0.25, 8);
        cancelDrift(p, this.state.events);
        if (this.hitCooldown <= 0) {
          this.state.events.push({ type: 'collision-scenery', carId: 0 });
          this.hitCooldown = HIT_COOLDOWN;
        }
        return;
      }
    }
  }

  private updateLaps(): void {
    const s = this.state;
    const laps = this.opts.track.laps;
    for (const car of s.cars) {
      const lap = Math.floor(car.z / this.opts.track.length);
      if (lap <= car.lap) continue;
      car.lap = lap;
      if (lap < 1) continue; // rolling off the grid over the start line
      const lapTime = s.time - car.lapStart;
      car.lapStart = s.time;
      car.lapTimes.push(lapTime);
      if (lap >= laps && !car.finished) {
        car.finished = true;
        car.finishTime = s.time;
      }
      if (!car.isPlayer) continue;
      s.events.push({ type: 'lap', carId: 0, value: lapTime });
      if (lapTime <= Math.min(...car.lapTimes)) s.events.push({ type: 'best-lap', carId: 0, value: lapTime });
      if (laps > 1 && lap === laps - 1) s.events.push({ type: 'final-lap', carId: 0 });
      if (car.finished) {
        s.phase = 'finished';
        s.events.push({ type: 'finish', carId: 0, value: s.time });
      }
    }
  }

  private updateNearMiss(): void {
    const p = this.player;
    for (const { car } of this.ai) {
      if (this.prevPlayerZ < car.z && p.z >= car.z && Math.abs(p.x - car.x) < 2.2 && p.speed - car.speed > 3) {
        if (this.cooldown[car.id] > 0) continue;
        addNitro(p, this.opts.car, 10);
        this.cooldown[car.id] = 3;
        this.state.events.push({ type: 'near-miss', carId: car.id });
      }
    }
  }

  private updateStandings(): void {
    const cars = this.state.cars;
    this.state.standings.sort((ia, ib) => {
      const a = cars[ia];
      const b = cars[ib];
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return a.finishTime - b.finishTime;
      return b.z - a.z;
    });
  }
}
