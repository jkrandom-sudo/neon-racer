import { mulberry32 } from '../core/math';
import type { Theme } from '../core/themes';
import type { SpriteKind } from '../core/types';
import { makeCanvas } from './canvas';
import { glowFill, glowStroke } from './glow';

export interface SpriteImage {
  canvas: HTMLCanvasElement;
  ppm: number; // pixels per metre in the canvas
  w: number; // metres
  h: number; // metres
}

const DARK = '#0a0418';

/** Draw in metres with the origin at the bottom centre of the sprite. */
function sprite(w: number, h: number, ppm: number, draw: (ctx: CanvasRenderingContext2D) => void): SpriteImage {
  const { canvas, ctx } = makeCanvas(Math.ceil(w * ppm), Math.ceil(h * ppm));
  ctx.translate(canvas.width / 2, canvas.height);
  ctx.scale(ppm, ppm);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx);
  return { canvas, ppm, w, h };
}

/** A dark limb with a thin neon line on top. */
function limb(ctx: CanvasRenderingContext2D, colour: string, width: number, path: () => void): void {
  ctx.strokeStyle = DARK;
  ctx.lineWidth = width;
  ctx.beginPath();
  path();
  ctx.stroke();
  ctx.beginPath();
  path();
  glowStroke(ctx, colour, width * 0.22);
}

function glowRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  glowFill(ctx, colour);
}

function chevron(dir: 1 | -1, edge: string): SpriteImage {
  return sprite(1.6, 1.2, 40, (ctx) => {
    ctx.fillStyle = DARK;
    ctx.fillRect(-0.8, -1.2, 1.6, 0.9);
    ctx.fillRect(-0.06, -0.3, 0.12, 0.3);
    for (const x of [-0.45, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(x - 0.2 * dir, -1.02);
      ctx.lineTo(x + 0.2 * dir, -0.75);
      ctx.lineTo(x - 0.2 * dir, -0.48);
      glowStroke(ctx, '#fde047', 0.09);
    }
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.05;
    ctx.strokeRect(-0.8, -1.2, 1.6, 0.9);
  });
}

export function buildScenery(theme: Theme): Record<SpriteKind, SpriteImage> {
  const edge = theme.edge;
  const grid = theme.grid;
  return {
    'arch-start': sprite(10.2, 5.5, 20, (ctx) => {
      ctx.fillStyle = DARK;
      ctx.fillRect(-5.1, -5.5, 0.5, 5.5);
      ctx.fillRect(4.6, -5.5, 0.5, 5.5);
      ctx.fillRect(-5.1, -5.5, 10.2, 1.3);
      ctx.beginPath();
      ctx.moveTo(-5.1, 0);
      ctx.lineTo(-5.1, -5.5);
      ctx.lineTo(5.1, -5.5);
      ctx.lineTo(5.1, 0);
      glowStroke(ctx, edge, 0.1);
      ctx.save();
      ctx.scale(1 / 20, 1 / 20); // text is drawn in pixels, not metres
      ctx.font = '700 16px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = grid;
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('START', 0, -4.85 * 20);
      ctx.restore();
    }),
    post: sprite(0.3, 0.9, 60, (ctx) => {
      ctx.fillStyle = DARK;
      ctx.fillRect(-0.05, -0.9, 0.1, 0.9);
      glowRect(ctx, -0.06, -0.9, 0.12, 0.22, edge);
    }),
    'chevron-right': chevron(1, edge),
    'chevron-left': chevron(-1, edge),
    palm: sprite(4.6, 9, 26, (ctx) => {
      const top = { x: 0.3, y: -6.6 };
      limb(ctx, grid, 0.42, () => {
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(0.7, -3.6, top.x, top.y);
      });
      const fronds = [
        [-2.0, -0.3],
        [-1.5, -1.5],
        [-0.5, -2.0],
        [0.9, -1.9],
        [1.8, -1.2],
        [2.0, -0.1],
      ];
      for (const [dx, dy] of fronds) {
        limb(ctx, grid, 0.2, () => {
          ctx.moveTo(top.x, top.y);
          ctx.quadraticCurveTo(top.x + dx * 0.55, top.y + dy - 0.8, top.x + dx, top.y + dy);
        });
      }
    }),
    lamp: sprite(2.2, 6.5, 26, (ctx) => {
      limb(ctx, edge, 0.22, () => {
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -6.3);
        ctx.quadraticCurveTo(0, -6.5, 0.5, -6.5);
        ctx.lineTo(1.2, -6.5);
      });
      glowRect(ctx, 1.0, -6.5, 0.5, 0.14, edge);
    }),
    billboard: sprite(5, 4, 20, (ctx) => {
      ctx.fillStyle = DARK;
      ctx.fillRect(-2.2, -1.4, 0.18, 1.4);
      ctx.fillRect(2.02, -1.4, 0.18, 1.4);
      ctx.fillRect(-2.5, -4, 5, 2.6);
      ctx.strokeStyle = grid;
      ctx.lineWidth = 0.08;
      ctx.strokeRect(-2.4, -3.9, 4.8, 2.4);
      glowRect(ctx, -1.9, -3.3, 0.9, 0.35, grid);
      glowRect(ctx, -0.8, -3.3, 1.6, 0.35, edge);
      glowRect(ctx, 1.0, -3.3, 0.8, 0.35, grid);
      ctx.beginPath();
      ctx.moveTo(-1.9, -2.1);
      ctx.lineTo(1.9, -2.1);
      glowStroke(ctx, edge, 0.06);
    }),
    tower: sprite(14, 40, 8, (ctx) => {
      ctx.fillStyle = DARK;
      ctx.fillRect(-7, -40, 14, 40);
      const rng = mulberry32(3);
      for (let row = 0; row < 18; row++) {
        for (let col = 0; col < 6; col++) {
          if (rng() > 0.38) continue;
          ctx.globalAlpha = 0.35 + rng() * 0.6;
          ctx.fillStyle = rng() > 0.5 ? edge : grid;
          ctx.fillRect(-6 + col * 2.1, -38 + row * 2.05, 1.2, 1.1);
        }
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(-7, -40);
      ctx.lineTo(7, -40);
      ctx.lineTo(7, 0);
      glowStroke(ctx, edge, 0.22);
    }),
    pine: sprite(4.4, 10, 22, (ctx) => {
      ctx.fillStyle = DARK;
      ctx.fillRect(-0.25, -1.6, 0.5, 1.6);
      const tiers = [
        [-1.2, 2.1],
        [-3.6, 1.6],
        [-5.8, 1.1],
      ];
      for (const [y, half] of tiers) {
        ctx.beginPath();
        ctx.moveTo(-half, y);
        ctx.lineTo(0, y - 3.9);
        ctx.lineTo(half, y);
        ctx.closePath();
        ctx.fillStyle = '#0b1b2e';
        ctx.fill();
        glowStroke(ctx, edge, 0.08);
        ctx.beginPath();
        ctx.moveTo(-half * 0.35, y - 2.6);
        ctx.lineTo(0, y - 3.9);
        ctx.lineTo(half * 0.35, y - 2.6);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 0.12;
        ctx.stroke();
      }
    }),
    ice: sprite(1.8, 4, 30, (ctx) => {
      const shards = [
        [0, 3.8, 0.7],
        [-0.5, 2.4, 0.45],
        [0.55, 2.0, 0.4],
      ];
      for (const [x, h, w] of shards) {
        ctx.beginPath();
        ctx.moveTo(x - w, 0);
        ctx.lineTo(x - w * 0.6, -h * 0.7);
        ctx.lineTo(x, -h);
        ctx.lineTo(x + w * 0.7, -h * 0.6);
        ctx.lineTo(x + w, 0);
        ctx.closePath();
        ctx.fillStyle = '#0f2740';
        ctx.fill();
        glowStroke(ctx, edge, 0.06);
      }
    }),
  };
}
