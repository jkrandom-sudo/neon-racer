import { ROAD_HALF_WIDTH, SEGMENT_LENGTH } from '../config';
import { clamp, easeIn, easeInOut, easeOut, mulberry32, wrap } from './math';
import type { ScenerySprite, Segment, ThemeId, SpriteKind, Track } from './types';

export type TrackDef = { id: ThemeId; laps: number; build: (b: TrackBuilder) => void };

const K = (radius: number): number => 1 / radius;

export class TrackBuilder {
  private readonly segments: Segment[] = [];
  private elevation = 0;

  constructor(
    private readonly theme: ThemeId,
    private readonly seed = 1,
  ) {}

  /** enter/hold/leave are segment counts; curve in 1/m; hill is the elevation change in metres. */
  road(enter: number, hold: number, leave: number, curve: number, hill: number): this {
    const total = enter + hold + leave;
    const startY = this.elevation;
    const endY = startY + hill;
    const yAt = (i: number): number => easeInOut(startY, endY, i / total);
    for (let i = 0; i < enter; i++) this.addSegment(easeIn(0, curve, i / enter), yAt(i), yAt(i + 1));
    for (let i = 0; i < hold; i++) this.addSegment(curve, yAt(enter + i), yAt(enter + i + 1));
    // The leave ramp runs to (i + 1) / leave, so the last leave segment is exactly straight and
    // the leave ramp mirrors the enter ramp; the brief's i / leave stops one step short and leaves
    // a residue of curve / leave² on the final segment.
    for (let i = 0; i < leave; i++) this.addSegment(easeOut(curve, 0, (i + 1) / leave), yAt(enter + hold + i), yAt(enter + hold + i + 1));
    this.elevation = endY;
    return this;
  }

  straight(n: number): this {
    return this.road(n, n, n, 0, 0);
  }

  curve(n: number, k: number): this {
    return this.road(n, n, n, k, 0);
  }

  hill(n: number, h: number): this {
    return this.road(n, n, n, 0, h);
  }

  sCurve(n: number, k: number): this {
    return this.road(n, n, n, -k, 0).road(n, n, n, k, 0);
  }

  hairpin(sign = 1): this {
    return this.road(10, 25, 10, sign * K(36), 0);
  }

  rollers(n: number, h: number, count: number): this {
    for (let i = 0; i < count; i++) this.road(n, n, n, 0, h).road(n, n, n, 0, -h);
    return this;
  }

  /** Append a straight that brings the elevation back to zero so the lap closes. */
  close(n = 20): this {
    return this.road(n, n, n, 0, -this.elevation);
  }

  build(laps = 3): Track {
    this.segments.forEach((seg, i) => (seg.index = i));
    this.decorate();
    const track: Track = {
      id: this.theme,
      laps,
      segments: this.segments,
      length: this.segments.length * SEGMENT_LENGTH,
      minimap: [],
    };
    track.minimap = buildMinimap(this.segments);
    return track;
  }

  private addSegment(curve: number, y1: number, y2: number): void {
    this.segments.push({
      index: this.segments.length,
      curve,
      shift: curve * SEGMENT_LENGTH * SEGMENT_LENGTH,
      y1,
      y2,
      slope: (y2 - y1) / SEGMENT_LENGTH,
      sprites: [],
      clip: 0,
    });
  }

  private add(kind: SpriteKind, seg: number, x: number, w: number, h: number, solid: boolean): void {
    this.segments[seg].sprites.push({ kind, x, w, h, solid });
  }

  /** Scatter roadside scenery. Rules are per theme and use the seeded RNG, so a track is reproducible. */
  private decorate(): void {
    const rng = mulberry32(this.seed);
    const n = this.segments.length;
    this.add('arch-start', 0, 0, ROAD_HALF_WIDTH * 2 + 3, 5.5, false);
    for (let i = 1; i < n; i++) {
      const seg = this.segments[i];
      if (i % 3 === 0) {
        this.add('post', i, -(ROAD_HALF_WIDTH + 0.7), 0.25, 0.9, false);
        this.add('post', i, ROAD_HALF_WIDTH + 0.7, 0.25, 0.9, false);
      }
      if (Math.abs(seg.curve) >= 0.008 && i % 4 === 0) {
        const right = seg.curve > 0;
        this.add(right ? 'chevron-right' : 'chevron-left', i, (right ? -1 : 1) * (ROAD_HALF_WIDTH + 2.2), 1.6, 1.2, true);
      }
      const side = rng() < 0.5 ? -1 : 1;
      const r1 = rng();
      const r2 = rng();
      if (this.theme === 'sunset') {
        if (r1 < 0.22) {
          const x = side * (6 + r2 * 14);
          this.add('palm', i, x, 3.2 + r2 * 1.3, 6 + r2 * 3, Math.abs(x) < 9);
        }
      } else if (this.theme === 'city') {
        if (i % 6 === 0) this.add('lamp', i, (i % 12 === 0 ? -1 : 1) * 5.4, 0.5, 6.5, true);
        if (r1 < 0.04) this.add('billboard', i, side * (8 + r2 * 4), 5, 4, true);
        if (r1 > 0.88) this.add('tower', i, side * (14 + r2 * 26), 8 + r2 * 6, 16 + r2 * 24, false);
      } else {
        if (r1 < 0.3) {
          const x = side * (6 + r2 * 16);
          this.add('pine', i, x, 3 + r2 * 1.5, 7 + r2 * 4, Math.abs(x) < 9);
        }
        if (r1 > 0.95) this.add('ice', i, side * (5.5 + r2 * 3), 1.6, 2.6 + r2 * 1.4, true);
      }
    }
  }
}

function buildMinimap(segments: Segment[]): { x: number; z: number }[] {
  const n = segments.length;
  const xs: number[] = [0];
  const zs: number[] = [0];
  let heading = 0;
  let x = 0;
  let z = 0;
  for (const seg of segments) {
    heading += seg.curve * SEGMENT_LENGTH;
    x += Math.sin(heading) * SEGMENT_LENGTH;
    z += Math.cos(heading) * SEGMENT_LENGTH;
    xs.push(x);
    zs.push(z);
  }
  // The 1D track does not close on its own; spread the gap evenly so the outline forms a loop.
  const ex = xs[n];
  const ez = zs[n];
  for (let i = 0; i <= n; i++) {
    xs[i] -= (ex * i) / n;
    zs[i] -= (ez * i) / n;
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const span = Math.max(maxX - minX, maxZ - minZ, 1);
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i <= n; i += 4) pts.push({ x: (xs[i] - minX) / span, z: (zs[i] - minZ) / span });
  if (n % 4 !== 0) pts.push({ x: (xs[n] - minX) / span, z: (zs[n] - minZ) / span }); // the end point, which closes on the start
  return pts;
}

export function segmentIndexAt(track: Track, z: number): number {
  return wrap(Math.floor(z / SEGMENT_LENGTH), track.segments.length);
}

export function elevationAt(track: Track, z: number): number {
  const seg = track.segments[segmentIndexAt(track, z)];
  const t = z / SEGMENT_LENGTH - Math.floor(z / SEGMENT_LENGTH);
  return seg.y1 + (seg.y2 - seg.y1) * t;
}

export function curveAt(track: Track, z: number): number {
  return track.segments[segmentIndexAt(track, z)].curve;
}

/**
 * Largest absolute curvature between z and z + distance.
 * Only the segments that begin inside the window count: the segment the caller is in is not ahead
 * of z, and a segment that starts past the far edge of the window is out of range.
 */
export function maxCurveAhead(track: Track, z: number, distance: number): number {
  const n = track.segments.length;
  const first = Math.floor(z / SEGMENT_LENGTH) + 1; // first segment that starts after z
  const last = Math.ceil((z + distance) / SEGMENT_LENGTH) - 1; // last segment that starts before z + distance
  let max = 0;
  for (let j = first; j <= last; j++) {
    const c = Math.abs(track.segments[wrap(j, n)].curve);
    if (c > max) max = c;
  }
  return max;
}
