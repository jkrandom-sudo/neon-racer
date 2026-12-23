import type { CarSpec } from './types';

export const CARS: CarSpec[] = [
  { id: 'balanced', topSpeed: 285 / 3.6, accel: 13, steer: 1.0, nitroCap: 100 },
  { id: 'speed', topSpeed: 310 / 3.6, accel: 10.5, steer: 0.85, nitroCap: 85 },
  { id: 'agile', topSpeed: 262 / 3.6, accel: 16, steer: 1.15, nitroCap: 115 },
];
