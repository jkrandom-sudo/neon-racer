import { describe, expect, it } from 'vitest';
import { CAM_HEIGHT, DRAW_SEGMENTS, HORIZON_Y, ROAD_HALF_WIDTH, SEGMENT_LENGTH, VIEW_H, VIEW_W } from '../src/config';
import { focalPx, projectOnRoad, projectPoint, projectSegments } from '../src/core/projection';
import type { Camera, ProjectedSegment } from '../src/core/projection';
import type { Segment, Track } from '../src/core/types';

function flatTrack(count: number, curve = 0): Track {
  const segments: Segment[] = [];
  for (let i = 0; i < count; i++) {
    segments.push({ index: i, curve, shift: curve * SEGMENT_LENGTH * SEGMENT_LENGTH, y1: 0, y2: 0, slope: 0, sprites: [], clip: 0 });
  }
  return { id: 'sunset', laps: 3, segments, length: count * SEGMENT_LENGTH, minimap: [] };
}

const cam: Camera = { x: 0, y: CAM_HEIGHT, z: 100, depth: 1.732 };

describe('projection', () => {
  it('focal length follows the vertical field of view', () => {
    expect(focalPx(1)).toBe(VIEW_H / 2);
    expect(focalPx(1.732)).toBeCloseTo(623.5, 1);
  });
  it('projects a point ahead of the camera', () => {
    const f = focalPx(cam.depth);
    const p = projectPoint(2, 0, 110, cam, f)!;
    expect(p.scale).toBeCloseTo(f / 10, 6);
    expect(p.x).toBeCloseTo(VIEW_W / 2 + (f / 10) * 2, 6);
    expect(p.y).toBeCloseTo(HORIZON_Y + (f / 10) * CAM_HEIGHT, 6);
  });
  it('returns null for points behind the camera', () => {
    expect(projectPoint(0, 0, 99, cam, focalPx(cam.depth))).toBeNull();
  });
  it('shrinks and rises with distance on a flat straight road', () => {
    const out: ProjectedSegment[] = [];
    const f = focalPx(cam.depth);
    const segs = projectSegments(flatTrack(200), cam, f, out);
    expect(segs.length).toBe(DRAW_SEGMENTS);
    for (let i = 1; i < segs.length; i++) {
      expect(segs[i].w2).toBeLessThan(segs[i - 1].w2);
      expect(segs[i].y2).toBeLessThan(segs[i - 1].y2);
    }
    expect(segs[0].visible).toBe(true);
    expect(segs[0].w1).toBeCloseTo((f / 0.5) * ROAD_HALF_WIDTH, 3); // first edge clipped at NEAR
    expect(segs[0].x1).toBeCloseTo(VIEW_W / 2, 6);
  });
  it('projects something standing on the road', () => {
    const track = flatTrack(200);
    const f = focalPx(cam.depth);
    const segs = projectSegments(track, cam, f, []);
    const p = projectOnRoad(track, cam, f, segs, 110, 1)!;
    expect(p.x).toBeCloseTo(VIEW_W / 2 + (f / 10) * 1, 6);
    expect(p.y).toBeCloseTo(HORIZON_Y + (f / 10) * CAM_HEIGHT, 6);
    expect(p.scale).toBeCloseTo(f / 10, 6);
    expect(p.visible).toBe(true);
    expect(projectOnRoad(track, cam, f, segs, 99, 0)).toBeNull();
    expect(projectOnRoad(track, cam, f, segs, 100 + 60 * SEGMENT_LENGTH + 2, 0)).toBeNull();
  });
  it('shifts the far road right for a right-hand curve', () => {
    const f = focalPx(cam.depth);
    const segs = projectSegments(flatTrack(200, 0.01), cam, f, []);
    expect(segs[0].o1).toBe(0);
    for (let i = 1; i < segs.length; i++) {
      expect(segs[i].o2).toBeGreaterThan(segs[i - 1].o2);
      expect(segs[i].x2).toBeGreaterThan(VIEW_W / 2);
    }
  });
  it('wraps around the end of the track', () => {
    const f = focalPx(cam.depth);
    const track = flatTrack(100);
    const nearEnd: Camera = { ...cam, z: 95 * SEGMENT_LENGTH };
    const segs = projectSegments(track, nearEnd, f, []);
    expect(segs[0].index).toBe(95);
    expect(segs[4].index).toBe(99);
    expect(segs[5].index).toBe(0);
  });
  it('handles a camera behind the start line', () => {
    const f = focalPx(cam.depth);
    const segs = projectSegments(flatTrack(100), { ...cam, z: -20 }, f, []);
    expect(segs[0].index).toBe(96);
    expect(segs[4].index).toBe(0);
    expect(segs.every((s) => Number.isFinite(s.y2) && Number.isFinite(s.x2))).toBe(true);
  });
});
