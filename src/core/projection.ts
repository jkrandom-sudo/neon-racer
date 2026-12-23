import { DRAW_SEGMENTS, HORIZON_Y, NEAR, ROAD_HALF_WIDTH, SEGMENT_LENGTH, VIEW_H, VIEW_W } from '../config';
import { lerp, wrap } from './math';
import type { Track } from './types';

export interface Camera {
  x: number;
  y: number;
  z: number;
  depth: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  scale: number; // pixels per metre at this distance
}

export interface ProjectedSegment {
  index: number;
  curve: number;
  x1: number; // near edge, screen px
  y1: number;
  w1: number; // half road width, px
  x2: number; // far edge, screen px
  y2: number;
  w2: number;
  o1: number; // road centre offset from the camera's sight line, metres
  o2: number;
  clip: number; // screen y below which this segment is hidden by a crest
  visible: boolean;
}

export const focalPx = (depth: number): number => (depth * VIEW_H) / 2;

export function projectPoint(wx: number, wy: number, wz: number, cam: Camera, f: number): ScreenPoint | null {
  const dz = wz - cam.z;
  if (dz <= 0.01) return null;
  const scale = f / dz;
  return { x: VIEW_W / 2 + scale * (wx - cam.x), y: HORIZON_Y - scale * (wy - cam.y), scale };
}

export interface RoadPoint {
  x: number;
  y: number;
  scale: number;
  clip: number;
  visible: boolean;
}

/** Screen position of something standing on the road at (z, x); null behind the camera or beyond the drawn segments. */
export function projectOnRoad(
  track: Track,
  cam: Camera,
  f: number,
  segs: ProjectedSegment[],
  z: number,
  x: number,
): RoadPoint | null {
  const dz = z - cam.z;
  if (dz <= NEAR || segs.length === 0 || dz > segs.length * SEGMENT_LENGTH) return null;
  const n = track.segments.length;
  const pos = z / SEGMENT_LENGTH;
  const idx = wrap(Math.floor(pos), n);
  // segs[0].index is the track index of the nearest segment, which is also its array position.
  const i = wrap(idx - segs[0].index, n);
  if (i >= segs.length) return null;
  const p = segs[i];
  const seg = track.segments[idx];
  const t = pos - Math.floor(pos);
  const scale = f / dz;
  const y = HORIZON_Y - scale * (lerp(seg.y1, seg.y2, t) - cam.y);
  // An object exactly on the clip line stands on the crest itself, so it counts as visible.
  return { x: VIEW_W / 2 + scale * (lerp(p.o1, p.o2, t) + x), y, scale, clip: p.clip, visible: y <= p.clip };
}

/**
 * Project the segments ahead of the camera, nearest first.
 * The road centre is integrated as a circular arc: each segment advances the
 * lateral slope by its shift, so the offset at distance s is about curve*s²/2.
 */
export function projectSegments(track: Track, cam: Camera, f: number, out: ProjectedSegment[]): ProjectedSegment[] {
  const segs = track.segments;
  const n = segs.length;
  const basePos = cam.z / SEGMENT_LENGTH;
  const baseFloor = Math.floor(basePos);
  const percent = basePos - baseFloor;
  const base = wrap(baseFloor, n);
  const count = Math.min(DRAW_SEGMENTS, n);
  let maxy = VIEW_H;
  let slope = 0;
  let off = 0;
  for (let i = 0; i < count; i++) {
    const seg = segs[wrap(base + i, n)];
    const dz1 = (baseFloor + i) * SEGMENT_LENGTH - cam.z;
    const dz2 = dz1 + SEGMENT_LENGTH;
    let o1: number;
    let o2: number;
    if (i === 0) {
      // Camera sits inside this segment; only the part ahead of it counts.
      const rest = 1 - percent;
      o1 = 0;
      o2 = (seg.shift * rest * rest) / 2;
      slope = seg.shift * rest;
    } else {
      o1 = off;
      o2 = off + slope + seg.shift / 2;
      slope += seg.shift;
    }
    off = o2;
    const z1 = Math.max(dz1, NEAR);
    const t = (z1 - dz1) / SEGMENT_LENGTH;
    const s1 = f / z1;
    const s2 = f / dz2;
    const p: ProjectedSegment = {
      index: seg.index,
      curve: seg.curve,
      x1: VIEW_W / 2 + s1 * lerp(o1, o2, t),
      y1: HORIZON_Y - s1 * (lerp(seg.y1, seg.y2, t) - cam.y),
      w1: s1 * ROAD_HALF_WIDTH,
      x2: VIEW_W / 2 + s2 * o2,
      y2: HORIZON_Y - s2 * (seg.y2 - cam.y),
      w2: s2 * ROAD_HALF_WIDTH,
      o1,
      o2,
      clip: maxy,
      visible: false,
    };
    // The nearest segment has nothing in front of it, so no crest can hide it.
    p.visible = p.y2 < p.y1 && (i === 0 || p.y2 < maxy);
    // The crest line is the highest road point drawn so far: the far edge of a visible segment.
    if (p.visible) maxy = p.y2;
    out[i] = p;
  }
  out.length = count;
  return out;
}
