export type CarId = 'balanced' | 'speed' | 'agile';
export interface CarSpec {
  id: CarId;
  topSpeed: number; // m/s
  accel: number; // m/s²
  steer: number; // steering multiplier
  nitroCap: number;
}

export type DifficultyId = 'easy' | 'normal' | 'hard';
export interface DifficultySpec {
  id: DifficultyId;
  speedFactor: number;
  aLat: number; // m/s², cornering limit used by AI
  rubber: number; // rubber-band strength 0..1
}

export interface InputState {
  steer: number; // -1..1
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  nitro: boolean;
}

export type SpriteKind =
  | 'arch-start'
  | 'post'
  | 'chevron-left'
  | 'chevron-right'
  | 'palm'
  | 'lamp'
  | 'billboard'
  | 'tower'
  | 'pine'
  | 'ice';

export interface ScenerySprite {
  kind: SpriteKind;
  x: number; // metres from road centre
  w: number; // metres
  h: number; // metres
  solid: boolean;
}

export interface Segment {
  index: number;
  curve: number; // 1/m, positive bends right
  shift: number; // curve * SEGMENT_LENGTH²
  y1: number;
  y2: number;
  slope: number;
  sprites: ScenerySprite[];
  clip: number; // screen y written by the renderer each frame
}

export type ThemeId = 'sunset' | 'city' | 'aurora';

export interface Track {
  id: ThemeId;
  laps: number;
  segments: Segment[];
  length: number; // metres
  minimap: { x: number; z: number }[]; // normalised to 0..1
}

export interface DriftState {
  active: boolean;
  dir: -1 | 0 | 1;
  angle: number; // radians, positive = nose right
  charge: number; // seconds
  tier: 0 | 1 | 2 | 3;
  boostTime: number;
  boostTier: 0 | 1 | 2 | 3;
}

export interface NitroState {
  amount: number;
  active: boolean;
}

export interface Car {
  id: number;
  name: string;
  isPlayer: boolean;
  model: number; // index into CARS
  color: number; // paint index
  z: number; // total distance from the start line, metres, monotonic
  x: number; // metres from road centre
  speed: number; // m/s
  vx: number; // lateral speed, m/s
  steer: number; // smoothed steering -1..1
  lap: number; // laps completed; -1 while behind the start line
  lapStart: number; // race time at the last line crossing
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  drift: DriftState;
  nitro: NitroState;
  drafting: boolean;
}

export type RaceEventType =
  | 'countdown'
  | 'go'
  | 'collision-car'
  | 'collision-scenery'
  | 'lap'
  | 'best-lap'
  | 'final-lap'
  | 'nitro-start'
  | 'nitro-end'
  | 'drift-start'
  | 'drift-boost'
  | 'drift-lost'
  | 'near-miss'
  | 'finish';

export interface RaceEvent {
  type: RaceEventType;
  carId: number;
  value?: number;
}

export interface RaceOptions {
  track: Track;
  car: CarSpec;
  difficulty: DifficultySpec;
  seed: number;
  autopilot: boolean;
}

export interface RaceState {
  phase: 'countdown' | 'racing' | 'finished';
  countdown: number; // seconds left
  time: number; // race clock, starts at GO
  cars: Car[];
  standings: number[]; // car ids, best first
  events: RaceEvent[];
}
