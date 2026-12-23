import type { ThemeId } from './types';

export interface Theme {
  id: ThemeId;
  sky: [string, string, string]; // top, middle, horizon
  starDensity: number; // 0..1
  body: { kind: 'sun' | 'moon' | 'aurora'; top: string; bottom: string; glow: string };
  far: { kind: 'mountains' | 'skyline' | 'peaks'; fill: string; edge: string };
  near: { kind: 'mountains' | 'skyline' | 'peaks'; fill: string; edge: string };
  ground: [string, string]; // alternating bands
  grid: string;
  road: [string, string]; // alternating bands
  edge: string; // neon road edge
  lane: string;
  fog: string; // haze colour at the horizon
}

export const THEMES: Record<ThemeId, Theme> = {
  sunset: {
    id: 'sunset',
    sky: ['#1a0b3d', '#7a1f6e', '#ff6a3d'],
    starDensity: 0.6,
    body: { kind: 'sun', top: '#fde047', bottom: '#f43f5e', glow: '#ff2a85' },
    far: { kind: 'mountains', fill: '#120428', edge: '#22d3ee' },
    near: { kind: 'mountains', fill: '#1b0a3a', edge: '#ff2a85' },
    ground: ['#0d0221', '#160633'],
    grid: '#ff2a85',
    road: ['#1b1035', '#21143f'],
    edge: '#22d3ee',
    lane: '#f8fafc',
    fog: '#7a1f6e',
  },
  city: {
    id: 'city',
    sky: ['#05010f', '#1a0b3d', '#b3127a'],
    starDensity: 0.35,
    body: { kind: 'moon', top: '#ff8ad4', bottom: '#c026d3', glow: '#ff2a85' },
    far: { kind: 'skyline', fill: '#0a0420', edge: '#a855f7' },
    near: { kind: 'skyline', fill: '#120428', edge: '#22d3ee' },
    ground: ['#070214', '#0c0420'],
    grid: '#22d3ee',
    road: ['#141033', '#19153d'],
    edge: '#ff2a85',
    lane: '#22d3ee',
    fog: '#1a0b3d',
  },
  aurora: {
    id: 'aurora',
    sky: ['#020617', '#06283d', '#0f766e'],
    starDensity: 0.9,
    body: { kind: 'aurora', top: '#5eead4', bottom: '#34d399', glow: '#2dd4bf' },
    far: { kind: 'peaks', fill: '#0b1b2e', edge: '#e2e8f0' },
    near: { kind: 'peaks', fill: '#0f2740', edge: '#5eead4' },
    ground: ['#0b1f33', '#102a42'],
    grid: '#2dd4bf',
    road: ['#16263d', '#1b2e48'],
    edge: '#5eead4',
    lane: '#e2e8f0',
    fog: '#06283d',
  },
};
