import type { DifficultySpec } from './types';

export const DIFFICULTIES: DifficultySpec[] = [
  { id: 'easy', speedFactor: 0.9, aLat: 24, rubber: 1.0 },
  { id: 'normal', speedFactor: 0.95, aLat: 30, rubber: 0.6 },
  { id: 'hard', speedFactor: 1.0, aLat: 36, rubber: 0.3 },
];
