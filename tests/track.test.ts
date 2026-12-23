import { describe, expect, it } from 'vitest';
import { ROAD_HALF_WIDTH, SEGMENT_LENGTH } from '../src/config';
import { TrackBuilder, curveAt, elevationAt, maxCurveAhead, segmentIndexAt } from '../src/core/track';

describe('TrackBuilder', () => {
  it('builds segments with eased curves and elevation', () => {
    const track = new TrackBuilder('sunset', 7).road(10, 10, 10, 0.01, 5).build();
    expect(track.segments.length).toBe(30);
    expect(track.length).toBe(30 * SEGMENT_LENGTH);
    expect(track.segments[0].curve).toBe(0);
    expect(track.segments[15].curve).toBeCloseTo(0.01, 9);
    expect(track.segments[29].curve).toBeCloseTo(0, 9);
    expect(track.segments[0].y1).toBe(0);
    expect(track.segments[29].y2).toBeCloseTo(5, 9);
    expect(track.segments[15].shift).toBeCloseTo(0.01 * SEGMENT_LENGTH * SEGMENT_LENGTH, 9);
    expect(track.segments[15].slope).toBeGreaterThan(0);
  });
  it('closes the elevation loop', () => {
    const track = new TrackBuilder('sunset', 7).hill(20, 12).close().build();
    const last = track.segments[track.segments.length - 1];
    expect(last.y2).toBeCloseTo(0, 9);
  });
  it('alternates direction in s-curves and rollers', () => {
    const s = new TrackBuilder('city', 7).sCurve(10, 0.01).build();
    expect(Math.sign(s.segments[20].curve)).toBe(-1);
    expect(Math.sign(s.segments[50].curve)).toBe(1);
    const r = new TrackBuilder('city', 7).rollers(5, 3, 2).build();
    expect(r.segments.length).toBe(60);
    expect(r.segments[r.segments.length - 1].y2).toBeCloseTo(0, 9);
  });
  it('numbers segments and decorates deterministically', () => {
    const a = new TrackBuilder('sunset', 99).straight(40).build();
    const b = new TrackBuilder('sunset', 99).straight(40).build();
    expect(a.segments.map((s) => s.index)).toEqual(a.segments.map((_, i) => i));
    expect(JSON.stringify(a.segments.map((s) => s.sprites))).toBe(JSON.stringify(b.segments.map((s) => s.sprites)));
    const all = a.segments.flatMap((s) => s.sprites);
    expect(all.some((sp) => sp.kind === 'arch-start')).toBe(true);
    expect(all.some((sp) => sp.kind === 'post')).toBe(true);
    expect(all.some((sp) => sp.kind === 'palm')).toBe(true);
    for (const sp of all) {
      if (sp.kind !== 'arch-start') expect(Math.abs(sp.x)).toBeGreaterThan(ROAD_HALF_WIDTH);
      expect(sp.w).toBeGreaterThan(0);
      expect(sp.h).toBeGreaterThan(0);
    }
  });
  it('puts chevrons on the outside of sharp curves, pointing into the bend', () => {
    const track = new TrackBuilder('sunset', 7).curve(20, 0.012).build();
    const chevrons = track.segments.flatMap((s) => s.sprites).filter((sp) => sp.kind.startsWith('chevron'));
    expect(chevrons.length).toBeGreaterThan(0);
    for (const sp of chevrons) {
      expect(sp.x).toBeLessThan(0); // outside of a right-hand bend
      expect(sp.kind).toBe('chevron-right');
    }
  });
  it('produces a normalised minimap that closes', () => {
    const track = new TrackBuilder('sunset', 7).curve(30, 0.006).curve(30, -0.006).straight(20).build();
    const pts = track.minimap;
    expect(pts.length).toBeGreaterThan(10);
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(1);
      expect(p.z).toBeGreaterThanOrEqual(0);
      expect(p.z).toBeLessThanOrEqual(1);
    }
    expect(pts[0].x).toBeCloseTo(pts[pts.length - 1].x, 1);
    expect(pts[0].z).toBeCloseTo(pts[pts.length - 1].z, 1);
  });
});

describe('track sampling', () => {
  const track = new TrackBuilder('sunset', 7).road(10, 10, 10, 0.01, 5).straight(10).build();
  it('finds the segment for a position, wrapping around', () => {
    expect(segmentIndexAt(track, 12)).toBe(2);
    expect(segmentIndexAt(track, -5)).toBe(track.segments.length - 1);
    expect(segmentIndexAt(track, track.length + 7)).toBe(1);
  });
  it('interpolates elevation inside a segment', () => {
    const seg = track.segments[5];
    expect(elevationAt(track, 5 * SEGMENT_LENGTH)).toBeCloseTo(seg.y1, 9);
    expect(elevationAt(track, 5.5 * SEGMENT_LENGTH)).toBeCloseTo((seg.y1 + seg.y2) / 2, 9);
    expect(curveAt(track, 5.9 * SEGMENT_LENGTH)).toBe(seg.curve);
  });
  it('scans the strongest curve ahead', () => {
    const z = 8 * SEGMENT_LENGTH;
    expect(maxCurveAhead(track, z, 5)).toBe(0);
    expect(maxCurveAhead(track, z, 12 * SEGMENT_LENGTH)).toBeCloseTo(0.01, 9);
    expect(maxCurveAhead(track, 18 * SEGMENT_LENGTH, 100 * SEGMENT_LENGTH)).toBeCloseTo(0.01, 9);
  });
});
