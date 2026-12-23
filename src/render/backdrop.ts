import { HORIZON_Y, VIEW_H, VIEW_W } from '../config';
import { clamp, mulberry32 } from '../core/math';
import type { Theme } from '../core/themes';
import { makeCanvas } from './canvas';
import { glowStroke } from './glow';

export const BACKDROP_W = 2560;
const FAR_H = 200;
const NEAR_H = 120;

export interface Backdrop {
  sky: HTMLCanvasElement;
  far: HTMLCanvasElement;
  near: HTMLCanvasElement;
}

/** A horizontally tiling silhouette strip: mountains, city blocks or snowy peaks. */
function ridge(kind: Theme['far']['kind'], fill: string, edge: string, height: number, seed: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(BACKDROP_W, height);
  const rng = mulberry32(seed);
  const step = 20;
  const n = BACKDROP_W / step;
  const p1 = rng() * 6.28;
  const p2 = rng() * 6.28;
  const p3 = rng() * 6.28;
  const heights: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; // whole cycles across the width, so the strip tiles
    let h = 0.5 + 0.28 * Math.sin(3 * a + p1) + 0.16 * Math.sin(7 * a + p2) + 0.1 * Math.sin(13 * a + p3);
    if (kind === 'skyline') h = Math.round(h * 6) / 6;
    heights.push(clamp(h, 0.08, 1) * height * 0.9);
  }
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.5;
  if (kind === 'skyline') {
    for (let i = 0; i < n; i++) {
      const top = height - heights[i];
      ctx.fillStyle = fill;
      ctx.fillRect(i * step, top, step, heights[i]);
      ctx.fillStyle = edge; // lit windows, otherwise they vanish into the silhouette
      for (let row = 0; row < Math.floor(heights[i] / 14); row++) {
        for (let col = 0; col < 3; col++) {
          if (rng() > 0.3) continue;
          ctx.globalAlpha = 0.3 + rng() * 0.6;
          ctx.fillRect(i * step + 3 + col * 6, top + 5 + row * 14, 3, 6);
        }
      }
      ctx.globalAlpha = 1;
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i <= n; i++) ctx.lineTo(i * step, height - heights[i % n]);
    ctx.lineTo(BACKDROP_W, height);
    ctx.closePath();
    ctx.fill();
    if (kind === 'peaks') {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        const h = heights[i];
        if (h > heights[(i + n - 1) % n] && h >= heights[(i + 1) % n] && h > height * 0.45) {
          ctx.beginPath();
          ctx.moveTo(i * step - 9, height - h + 14);
          ctx.lineTo(i * step, height - h + 2);
          ctx.lineTo(i * step + 9, height - h + 14);
          ctx.stroke();
        }
      }
    }
  }
  ctx.beginPath();
  if (kind === 'skyline') {
    for (let i = 0; i < n; i++) {
      const top = height - heights[i];
      ctx.moveTo(i * step, top);
      ctx.lineTo((i + 1) * step, top);
      if (heights[(i + 1) % n] > heights[i]) ctx.lineTo((i + 1) * step, height - heights[(i + 1) % n]);
    }
  } else {
    for (let i = 0; i <= n; i++) {
      const x = i * step;
      const y = height - heights[i % n];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  glowStroke(ctx, edge, 1.5, 0.8, 'butt');
  return canvas;
}

function drawBody(ctx: CanvasRenderingContext2D, theme: Theme): void {
  const b = theme.body;
  if (b.kind === 'aurora') {
    const rng = mulberry32(5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const y0 = 50 + rng() * 150;
      const amp = 20 + rng() * 30;
      const phase = rng() * 6.28;
      const g = ctx.createLinearGradient(0, y0 - 90, 0, y0 + 20);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.6, b.top);
      g.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.16 + rng() * 0.12;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= VIEW_W; x += 40) ctx.lineTo(x, y0 + Math.sin(x / 170 + phase) * amp);
      for (let x = VIEW_W; x >= 0; x -= 40) ctx.lineTo(x, y0 - 90 + Math.sin(x / 130 + phase * 2) * amp * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  const sun = b.kind === 'sun';
  const cx = sun ? VIEW_W / 2 : VIEW_W * 0.74;
  const cy = sun ? HORIZON_Y - 60 : HORIZON_Y - 170;
  const r = sun ? 130 : 64;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 2.2);
  halo.addColorStop(0, `${b.glow}88`);
  halo.addColorStop(1, `${b.glow}00`);
  ctx.fillStyle = halo;
  ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, b.top);
  g.addColorStop(1, b.bottom);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (sun) {
    // Horizontal cuts through the lower half, thicker toward the horizon.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = theme.sky[1];
    for (let i = 0; i < 6; i++) ctx.fillRect(cx - r, cy + r * (0.05 + i * 0.15), r * 2, 3 + i * 2.2);
    ctx.restore();
  }
}

export function buildBackdrop(theme: Theme): Backdrop {
  const { canvas: sky, ctx } = makeCanvas(VIEW_W, VIEW_H);
  ctx.fillStyle = theme.ground[0];
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  g.addColorStop(0, theme.sky[0]);
  g.addColorStop(0.6, theme.sky[1]);
  g.addColorStop(1, theme.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y);
  const rng = mulberry32(7);
  ctx.fillStyle = '#ffffff';
  const stars = Math.round(260 * theme.starDensity);
  for (let i = 0; i < stars; i++) {
    const y = rng() * HORIZON_Y * 0.8;
    ctx.globalAlpha = 0.25 + rng() * 0.75 * (1 - y / HORIZON_Y);
    const s = 0.6 + rng() * 1.2;
    ctx.fillRect(rng() * VIEW_W, y, s, s);
  }
  ctx.globalAlpha = 1;
  drawBody(ctx, theme);
  return {
    sky,
    far: ridge(theme.far.kind, theme.far.fill, theme.far.edge, FAR_H, 11),
    near: ridge(theme.near.kind, theme.near.fill, theme.near.edge, NEAR_H, 23),
  };
}

function tile(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, y: number, x: number): void {
  const start = -(((x % BACKDROP_W) + BACKDROP_W) % BACKDROP_W);
  for (let dx = start; dx < VIEW_W; dx += BACKDROP_W) ctx.drawImage(img, dx, y);
}

/** `offset` is the accumulated sideways scroll in pixels; far layers move less than near ones. */
export function drawBackdrop(ctx: CanvasRenderingContext2D, backdrop: Backdrop, offset: number): void {
  ctx.drawImage(backdrop.sky, 0, 0);
  tile(ctx, backdrop.far, HORIZON_Y - FAR_H, offset * 0.2);
  tile(ctx, backdrop.near, HORIZON_Y - NEAR_H, offset * 0.45);
}
