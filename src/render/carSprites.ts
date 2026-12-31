import { CAM_BACK, CAM_HEIGHT, FOV_BASE } from '../config';
import { clamp } from '../core/math';
import { focalPx } from '../core/projection';
import { makeCanvas } from './canvas';
import { glowFill } from './glow';

export const CAR_SPRITE_W = 320;
export const CAR_SPRITE_H = 180;
export const CAR_ANCHOR_X = CAR_SPRITE_W / 2;
export const CAR_ANCHOR_Y = 104;
export const YAW_FRAMES = 9;
export const YAW_MAX = (28 * Math.PI) / 180;

const F = focalPx(1 / Math.tan((FOV_BASE * Math.PI) / 360));
/** Pixels per metre at the player's car in the sprite's own projection. */
export const CAR_NATIVE_SCALE = F / CAM_BACK;

export interface Paint {
  fill: string;
  neon: string;
}

export const PAINTS: Paint[] = [
  { fill: '#22d3ee', neon: '#a5f3fc' }, // 0 balanced
  { fill: '#ff2a85', neon: '#fbcfe8' }, // 1 speed
  { fill: '#fde047', neon: '#fef9c3' }, // 2 agile
  { fill: '#a855f7', neon: '#e9d5ff' }, // 3 NOVA
  { fill: '#fb923c', neon: '#fed7aa' }, // 4 BLAZE
  { fill: '#4ade80', neon: '#bbf7d0' }, // 5 ECHO
  { fill: '#f43f5e', neon: '#fecdd3' }, // 6 RIFT
  { fill: '#cbd5e1', neon: '#f8fafc' }, // 7 ONYX
];

interface Vec {
  x: number;
  y: number;
  z: number;
}
type Material = 'body' | 'glass' | 'dark' | 'light' | 'glow';
interface Face {
  pts: Vec[];
  mat: Material;
}

export interface CarModel {
  w: number;
  len: number;
  y0: number; // lower body, bottom
  y1: number; // lower body, top
  cabin: { y0: number; y1: number; z0: number; z1: number; inset: number };
  wing: boolean;
}

/** x right, y up, z toward the front of the car. The camera looks from behind (negative z). */
export const CAR_MODELS: CarModel[] = [
  { w: 1.7, len: 4.2, y0: 0.22, y1: 0.64, cabin: { y0: 0.64, y1: 1.12, z0: -1.25, z1: 0.85, inset: 0.2 }, wing: false },
  { w: 1.78, len: 4.4, y0: 0.18, y1: 0.54, cabin: { y0: 0.54, y1: 0.98, z0: -1.0, z1: 0.7, inset: 0.26 }, wing: true },
  { w: 1.6, len: 3.8, y0: 0.24, y1: 0.7, cabin: { y0: 0.7, y1: 1.22, z0: -1.6, z1: 0.6, inset: 0.14 }, wing: false },
];

const v = (x: number, y: number, z: number): Vec => ({ x, y, z });

function boxFaces(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Material): Face[] {
  return [
    { pts: [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)], mat }, // top
    { pts: [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0)], mat }, // rear
    { pts: [v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)], mat }, // front
    { pts: [v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0)], mat }, // left
    { pts: [v(x1, y0, z0), v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0)], mat }, // right
  ];
}

function buildFaces(m: CarModel): Face[] {
  const hw = m.w / 2;
  const hl = m.len / 2;
  const f: Face[] = boxFaces(-hw, hw, m.y0, m.y1, -hl, hl, 'body');
  const c = m.cabin;
  const cw = hw - 0.06;
  const rw = hw - c.inset;
  const b = [v(-cw, c.y0, c.z0), v(cw, c.y0, c.z0), v(cw, c.y0, c.z1), v(-cw, c.y0, c.z1)];
  const t = [v(-rw, c.y1, c.z0 + 0.35), v(rw, c.y1, c.z0 + 0.35), v(rw, c.y1, c.z1 - 0.45), v(-rw, c.y1, c.z1 - 0.45)];
  f.push({ pts: [b[0], b[1], t[1], t[0]], mat: 'glass' });
  f.push({ pts: [b[1], b[2], t[2], t[1]], mat: 'glass' });
  f.push({ pts: [b[3], b[0], t[0], t[3]], mat: 'glass' });
  f.push({ pts: [b[2], b[3], t[3], t[2]], mat: 'glass' });
  f.push({ pts: t, mat: 'body' });
  for (const zc of [-(hl - 0.75), hl - 0.75]) {
    f.push(...boxFaces(-hw - 0.02, -hw + 0.22, 0, 0.52, zc - 0.34, zc + 0.34, 'dark'));
    f.push(...boxFaces(hw - 0.22, hw + 0.02, 0, 0.52, zc - 0.34, zc + 0.34, 'dark'));
  }
  const lz = -hl - 0.01;
  const ly0 = m.y0 + (m.y1 - m.y0) * 0.55;
  const ly1 = m.y0 + (m.y1 - m.y0) * 0.9;
  for (const sx of [-1, 1]) {
    f.push({ pts: [v(sx * hw * 0.42, ly0, lz), v(sx * hw * 0.92, ly0, lz), v(sx * hw * 0.92, ly1, lz), v(sx * hw * 0.42, ly1, lz)], mat: 'light' });
  }
  f.push({ pts: [v(-hw * 0.8, 0.03, lz), v(hw * 0.8, 0.03, lz), v(hw * 0.8, 0.09, lz), v(-hw * 0.8, 0.09, lz)], mat: 'glow' });
  if (m.wing) {
    f.push(...boxFaces(-hw + 0.02, hw - 0.02, c.y1 - 0.02, c.y1 + 0.05, -hl + 0.1, -hl + 0.55, 'body'));
    for (const sx of [-1, 1]) f.push(...boxFaces(sx * hw * 0.55 - 0.04, sx * hw * 0.55 + 0.04, m.y1, c.y1 - 0.02, -hl + 0.25, -hl + 0.4, 'dark'));
  }
  return f;
}

function mix(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number): number => Math.round(((n >> shift) & 255) * amount);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

const LIGHT = (() => {
  const l = [0.25, 0.8, -0.55];
  const len = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / len, l[1] / len, l[2] / len];
})();

interface SpriteCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

function renderFrame(faces: Face[], paint: Paint, yaw: number, target?: SpriteCanvas): HTMLCanvasElement {
  const { canvas, ctx } = target ?? makeCanvas(CAR_SPRITE_W, CAR_SPRITE_H);
  // Dynamic frames reuse one canvas. Reset every piece of state that can affect
  // the next frame instead of relying on the previous glow pass to restore it.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, CAR_SPRITE_W, CAR_SPRITE_H);
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const horizon = CAR_ANCHOR_Y - (CAM_HEIGHT * F) / CAM_BACK;
  const projected = faces.map((face) => {
    const pts = face.pts.map((p) => {
      const x = p.x * cos + p.z * sin; // positive yaw swings the nose (positive z) to the right
      const z = -p.x * sin + p.z * cos;
      const k = F / (z + CAM_BACK);
      return { x, y: p.y, z, sx: CAR_ANCHOR_X + k * x, sy: horizon + (CAM_HEIGHT - p.y) * k };
    });
    return { face, pts, depth: pts.reduce((sum, p) => sum + p.z, 0) / pts.length };
  });
  projected.sort((a, b) => {
    // Rear decals must stay on top of the rear panel at every yaw. Their
    // off-centre average depth otherwise sorts one light behind that panel.
    const aDecal = a.face.mat === 'light' || a.face.mat === 'glow';
    const bDecal = b.face.mat === 'light' || b.face.mat === 'glow';
    return aDecal === bDecal ? b.depth - a.depth : aDecal ? 1 : -1;
  });
  for (const { face, pts } of projected) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    if (face.mat === 'light') {
      // Solid core first: the additive fill alone washes the red out to the body's colour.
      ctx.fillStyle = '#ff3b6b';
      ctx.fill();
      glowFill(ctx, '#ff3b6b', 1.2);
      continue;
    }
    if (face.mat === 'glow') {
      ctx.fillStyle = paint.neon;
      ctx.fill();
      glowFill(ctx, paint.neon, 0.9);
      continue;
    }
    // Flat shading: light comes from above and behind the camera.
    const [a, b, c] = pts;
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const cx = (a.x + b.x + c.x) / 3;
    const cy = (a.y + b.y + c.y) / 3;
    const cz = (a.z + b.z + c.z) / 3;
    if (nx * -cx + ny * (CAM_HEIGHT - cy) + nz * (-CAM_BACK - cz) < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const bright = clamp(0.45 + 0.55 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), 0.25, 1);
    ctx.fillStyle = face.mat === 'body' ? mix(paint.fill, bright) : face.mat === 'glass' ? mix('#1e293b', bright + 0.1) : mix('#111827', bright);
    ctx.fill();
    if (face.mat !== 'dark') {
      ctx.strokeStyle = paint.neon;
      ctx.globalAlpha = face.mat === 'body' ? 0.55 : 0.35;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  return canvas;
}

const cache = new Map<string, HTMLCanvasElement[]>();

/** Nine rear-view frames from -YAW_MAX to +YAW_MAX, nearest first. */
export function getCarFrames(model: number, paint: number): HTMLCanvasElement[] {
  const key = `${model}:${paint}`;
  let frames = cache.get(key);
  if (!frames) {
    const faces = buildFaces(CAR_MODELS[model]);
    frames = [];
    for (let i = 0; i < YAW_FRAMES; i++) {
      frames.push(renderFrame(faces, PAINTS[paint], ((i / (YAW_FRAMES - 1)) * 2 - 1) * YAW_MAX));
    }
    cache.set(key, frames);
  }
  return frames;
}

interface DynamicFrame extends SpriteCanvas {
  faces: Face[];
  yaw: number;
}

const dynamicCache = new Map<string, DynamicFrame>();

/**
 * Render the exact yaw instead of swapping between nine visibly different poses.
 * One scratch canvas per model/paint keeps the cache bounded; drawImage consumes
 * it synchronously before another car can render into it. Exact cached poses
 * still use the immutable static frames.
 */
export function getCarFrame(model: number, paint: number, yaw: number): HTMLCanvasElement {
  const clamped = clamp(yaw, -YAW_MAX, YAW_MAX);
  const framePosition = ((clamped / YAW_MAX + 1) * (YAW_FRAMES - 1)) / 2;
  const nearest = Math.round(framePosition);
  if (Math.abs(framePosition - nearest) < 1e-9) return getCarFrames(model, paint)[nearest];

  const key = `${model}:${paint}`;
  let frame = dynamicCache.get(key);
  if (!frame) {
    frame = { ...makeCanvas(CAR_SPRITE_W, CAR_SPRITE_H), faces: buildFaces(CAR_MODELS[model]), yaw: NaN };
    dynamicCache.set(key, frame);
  }
  if (frame.yaw !== clamped) {
    renderFrame(frame.faces, PAINTS[paint], clamped, frame);
    frame.yaw = clamped;
  }
  return frame.canvas;
}

export function yawIndex(yaw: number): number {
  const half = (YAW_FRAMES - 1) / 2;
  return Math.round(clamp(yaw / YAW_MAX, -1, 1) * half) + half;
}
