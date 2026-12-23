import { describe, expect, it } from 'vitest';
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { THEMES } from '../src/core/themes';
import { TRACKS, buildTrack } from '../src/core/tracks';

describe('track data', () => {
  it('has three tracks within the documented limits', () => {
    expect(TRACKS.map((t) => t.id)).toEqual(['sunset', 'city', 'aurora']);
    const limits = { sunset: 0.008, city: 0.016, aurora: 0.028 };
    const lengths = { sunset: 3600, city: 4000, aurora: 4400 };
    for (const def of TRACKS) {
      const track = buildTrack(def);
      const maxCurve = Math.max(...track.segments.map((s) => Math.abs(s.curve)));
      const maxY = Math.max(...track.segments.map((s) => Math.max(Math.abs(s.y1), Math.abs(s.y2))));
      expect(maxCurve).toBeLessThanOrEqual(limits[def.id] + 1e-9);
      expect(track.length).toBeGreaterThanOrEqual(lengths[def.id] - 150);
      expect(track.length).toBeLessThanOrEqual(lengths[def.id] + 150);
      expect(track.laps).toBe(3);
      expect(track.segments.every((s) => Number.isFinite(s.y1) && Number.isFinite(s.curve))).toBe(true);
      expect(track.segments[track.segments.length - 1].y2).toBeCloseTo(0, 6);
      expect(track.id).toBe(def.id);
      expect(maxY).toBeLessThanOrEqual(def.id === 'sunset' ? 8 : def.id === 'city' ? 15 : 30);
    }
  });
  it('builds the same track every time', () => {
    expect(JSON.stringify(buildTrack(TRACKS[1]))).toBe(JSON.stringify(buildTrack(TRACKS[1])));
  });
});

describe('themes', () => {
  it('has a palette for every track', () => {
    for (const def of TRACKS) {
      const theme = THEMES[def.id];
      expect(theme.id).toBe(def.id);
      expect(theme.sky).toHaveLength(3);
      expect(theme.ground).toHaveLength(2);
      expect(theme.road).toHaveLength(2);
      for (const colour of [...theme.sky, ...theme.ground, ...theme.road, theme.grid, theme.edge, theme.lane, theme.fog]) {
        expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});

describe('cars and difficulties', () => {
  it('offers three cars with distinct trade-offs', () => {
    expect(CARS.map((c) => c.id)).toEqual(['balanced', 'speed', 'agile']);
    expect(CARS[1].topSpeed).toBeGreaterThan(CARS[0].topSpeed);
    expect(CARS[2].topSpeed).toBeLessThan(CARS[0].topSpeed);
    expect(CARS[2].accel).toBeGreaterThan(CARS[0].accel);
    expect(CARS[1].accel).toBeLessThan(CARS[0].accel);
    expect(CARS[2].steer).toBeGreaterThan(CARS[1].steer);
    expect(CARS[0].topSpeed).toBeCloseTo(285 / 3.6, 9);
  });
  it('offers three difficulties in rising order', () => {
    expect(DIFFICULTIES.map((d) => d.id)).toEqual(['easy', 'normal', 'hard']);
    expect(DIFFICULTIES[0].speedFactor).toBeLessThan(DIFFICULTIES[1].speedFactor);
    expect(DIFFICULTIES[1].speedFactor).toBeLessThan(DIFFICULTIES[2].speedFactor);
    expect(DIFFICULTIES[0].aLat).toBeLessThan(DIFFICULTIES[2].aLat);
    expect(DIFFICULTIES[0].rubber).toBeGreaterThan(DIFFICULTIES[2].rubber);
  });
});
