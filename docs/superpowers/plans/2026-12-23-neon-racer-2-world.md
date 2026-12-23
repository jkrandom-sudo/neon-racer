# NEON RACER 计划 2：世界渲染与比赛场景

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把核心模拟画出来：能看、能开的追尾视角赛道，带 HUD 和暂停。

**Architecture:** `src/render/` 用 Canvas 2D 把一帧画进一张画布，不依赖 Phaser。`RaceScene` 用 Phaser 的 `CanvasTexture` 持有这张画布并每帧刷新；键盘输入喂给 `Race`；HUD 是 Phaser 对象，用独立相机渲染。

**Tech Stack:** Phaser 3.90.0（`CanvasTexture`、`Image`、`Text`、`Graphics`、键盘输入、多相机）、Canvas 2D、Playwright（本机 Chrome）截图。

## Global Constraints

- 依赖计划 1 的 `src/core/` 和 `src/config.ts`，不改它们的接口。
- `src/render/` 不得 import `phaser`。
- 逻辑分辨率 1280×720；所有贴图用代码生成，不引入图片文件。
- 霓虹风格：深色底加发光线条。发光用 `glowStroke`（叠加混合的三层描边），不依赖 WebGL 后处理。
- 调试入口：URL 带 `track=N` 时直接进比赛（见 Task 17）。本计划各任务都用 `npm run dev` 加调试参数验证。
- 截图脚本：`node scripts/shot.mjs <url> <out.png> [waitMs] [key:ms,...]`，截图存到 `/tmp/neon-shots/`，不要提交进仓库。
- 每个任务结束时提交。提交信息用英文，结尾加 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。只提交，不推送。

---

### Task 13: 渲染基础：发光、背景、景物贴图

**Files:**
- Create: `src/render/canvas.ts`、`src/render/glow.ts`、`src/render/backdrop.ts`、`src/render/scenery.ts`、`src/game/PreviewScene.ts`
- Create: `scripts/shot.mjs`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/themes.ts`（`Theme`）、`core/types.ts`（`SpriteKind`）、`core/math.ts`
- Produces:
  - `makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }`
  - `glowStroke(ctx, colour: string, width: number, strength?: number, cap?: CanvasLineCap): void`（描当前路径）
  - `glowFill(ctx, colour: string, strength?: number): void`（填当前路径）
  - `interface Backdrop { sky: HTMLCanvasElement; far: HTMLCanvasElement; near: HTMLCanvasElement }`；`BACKDROP_W = 2560`；`buildBackdrop(theme: Theme): Backdrop`；`drawBackdrop(ctx, backdrop: Backdrop, offset: number): void`
  - `interface SpriteImage { canvas: HTMLCanvasElement; ppm: number; w: number; h: number }`；`buildScenery(theme: Theme): Record<SpriteKind, SpriteImage>`
  - `PreviewScene`：`?preview=1&track=N` 时显示该主题的背景和一行景物贴图

- [ ] **Step 1: 写截图脚本**

`scripts/shot.mjs`：

```js
// Usage: node scripts/shot.mjs <url> <out.png> [waitMs] [key:ms,...]
// Opens the page in headless Chrome, optionally holds keys, saves a screenshot and prints console errors.
import { chromium } from '@playwright/test';

const [url, out, waitMs = '3000', keys = ''] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node scripts/shot.mjs <url> <out.png> [waitMs] [key:ms,...]');
  process.exit(1);
}
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() !== 'error') return;
  // The browser's automatic /favicon.ico request 404s; it is not an app error.
  if ((m.location()?.url ?? '').endsWith('/favicon.ico')) return;
  errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForTimeout(Number(waitMs));
for (const step of keys.split(',').filter(Boolean)) {
  const [key, ms] = step.split(':');
  await page.keyboard.down(key);
  await page.waitForTimeout(Number(ms));
  await page.keyboard.up(key);
}
await page.screenshot({ path: out });
console.log(JSON.stringify({ out, errors }));
await browser.close();
```

- [ ] **Step 2: 写画布与发光工具**

`src/render/canvas.ts`：

```ts
export function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  return { canvas, ctx };
}
```

`src/render/glow.ts`：

```ts
/** Stroke the current path as a neon line: two soft additive passes under a bright core. */
export function glowStroke(
  ctx: CanvasRenderingContext2D,
  colour: string,
  width: number,
  strength = 1,
  cap: CanvasLineCap = 'round',
): void {
  ctx.save();
  ctx.lineCap = cap;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colour;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.1 * strength;
  ctx.lineWidth = width * 5;
  ctx.stroke();
  ctx.globalAlpha = 0.26 * strength;
  ctx.lineWidth = width * 2.4;
  ctx.stroke();
  ctx.globalAlpha = strength;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}

/** Fill the current path with a soft additive halo. */
export function glowFill(ctx: CanvasRenderingContext2D, colour: string, strength = 1): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.3 * strength;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 16;
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
}
```

- [ ] **Step 3: 写背景**

`src/render/backdrop.ts`：

```ts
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
```

- [ ] **Step 4: 写景物贴图**

`src/render/scenery.ts`：

```ts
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
```

- [ ] **Step 5: 写预览场景并接入入口**

`src/game/PreviewScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { THEMES } from '../core/themes';
import { TRACKS } from '../core/tracks';
import type { SpriteKind } from '../core/types';
import { buildBackdrop, drawBackdrop, type Backdrop } from '../render/backdrop';
import { CAR_MODELS, CAR_SPRITE_H, CAR_SPRITE_W, PAINTS, getCarFrames } from '../render/carSprites';
import { buildScenery, type SpriteImage } from '../render/scenery';

/** Draws a row of scenery sprites, all resting on the same ground line. */
function drawSceneryRow(ctx: CanvasRenderingContext2D, scenery: Record<SpriteKind, SpriteImage>): void {
  const kinds = Object.keys(scenery) as SpriteKind[];
  let x = 60;
  for (const kind of kinds) {
    const img = scenery[kind];
    const h = Math.min(img.h * 14, 250);
    const w = (img.canvas.width / img.canvas.height) * h;
    ctx.drawImage(img.canvas, x, VIEW_H - h - 20, w, h);
    x += w + 24;
    if (x > VIEW_W - 60) break;
  }
}

/** Every paint at yaw 0, then one car across all nine yaw frames, at half size. */
function drawCarRows(ctx: CanvasRenderingContext2D): void {
  const w = 140;
  const h = (w * CAR_SPRITE_H) / CAR_SPRITE_W;
  PAINTS.forEach((_paint, i) => ctx.drawImage(getCarFrames(i % CAR_MODELS.length, i)[4], 10 + i * 158, 250, w, h));
  for (let i = 0; i < 9; i++) ctx.drawImage(getCarFrames(0, 0)[i], 10 + i * 140, 400, w, h);
}

/** Dev-only: shows one theme's backdrop and scenery sprites. Open with ?preview=1&track=N. */
export class PreviewScene extends Phaser.Scene {
  private offset = 0;
  private texture: Phaser.Textures.CanvasTexture | null = null;
  private backdrop: Backdrop | null = null;
  private scenery: Record<SpriteKind, SpriteImage> | null = null;

  create(): void {
    const params = new URLSearchParams(location.search);
    const raw = Number(params.get('track') ?? 0);
    const index = Number.isFinite(raw) ? Math.abs(Math.trunc(raw)) % TRACKS.length : 0;
    const theme = THEMES[TRACKS[index].id];
    this.backdrop = buildBackdrop(theme);
    this.scenery = buildScenery(theme);
    if (this.textures.exists('preview')) this.textures.remove('preview');
    const texture = this.textures.createCanvas('preview', VIEW_W, VIEW_H);
    if (!texture) throw new Error('cannot create canvas texture');
    this.texture = texture;
    this.add.image(0, 0, 'preview').setOrigin(0, 0);
    this.render();
    this.events.on('update', (_time: number, delta: number) => {
      this.offset += delta * 0.12;
      this.render();
    });
  }

  /** The backdrop is opaque, so everything on top of it has to be repainted every frame. */
  private render(): void {
    const texture = this.texture;
    const backdrop = this.backdrop;
    if (!texture || !backdrop) return;
    drawBackdrop(texture.context, backdrop, this.offset);
    if (this.scenery) drawSceneryRow(texture.context, this.scenery);
    drawCarRows(texture.context);
    texture.refresh();
  }
}
```

`src/main.ts` 改成：

```ts
import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';
import { PreviewScene } from './game/PreviewScene';

const params = new URLSearchParams(location.search);

async function start(): Promise<void> {
  try {
    await document.fonts.load('700 16px Orbitron');
  } catch {
    // Font failed to load; text falls back to the system sans-serif.
  }
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: '#05010f',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: params.has('preview') ? [PreviewScene] : [],
  });
}

void start();
```

- [ ] **Step 6: 截图检查三套主题**

Run（开发服务器在另一个终端运行：`npm run dev`）：

```bash
mkdir -p /tmp/neon-shots
for i in 0 1 2; do node scripts/shot.mjs "http://localhost:5173/?preview=1&track=$i" /tmp/neon-shots/preview-$i.png 1500; done
```

Expected: 每行输出的 `errors` 是空数组。用 Read 工具查看三张图，确认：
- 落日海岸：条纹落日、山脉剪影带青色描边、棕榈树和其他景物可见。
- 霓虹都市：品红月亮、两层天际线带亮窗、路灯和广告牌可见。
- 极光雪原：绿色极光带、雪山带白色雪顶、松树和冰柱可见。
- 三张图的景物都落在地面线上，没有悬空或被裁掉一半。

- [ ] **Step 7: 提交**

```bash
git add scripts/shot.mjs src/render/canvas.ts src/render/glow.ts src/render/backdrop.ts src/render/scenery.ts src/game/PreviewScene.ts src/main.ts
git commit -m "feat(render): add neon glow helpers, themed backdrops and scenery sprites"
```

---

### Task 14: 赛车贴图

**Files:**
- Create: `src/render/carSprites.ts`
- Modify: `src/game/PreviewScene.ts`

**Interfaces:**
- Consumes: `config.ts`（`CAM_BACK`、`CAM_HEIGHT`、`FOV_BASE`）、`core/projection.ts`（`focalPx`）、`render/canvas.ts`、`render/glow.ts`
- Produces:
  - `CAR_SPRITE_W = 320`、`CAR_SPRITE_H = 180`、`CAR_ANCHOR_X = 160`、`CAR_ANCHOR_Y = 104`（贴图里车辆地面中心的位置，绘制时以它为锚点）
  - `CAR_NATIVE_SCALE`：贴图自身投影下玩家车位置的「像素/米」
  - `YAW_FRAMES = 9`、`YAW_MAX`（28°）、`yawIndex(yaw: number): number`（0 到 8）
  - `PAINTS: { fill: string; neon: string }[]`（8 种配色，0 到 2 是三辆玩家车的招牌色，3 到 7 是 AI 的）
  - `CAR_MODELS`（3 种车型）、`getCarFrames(model: number, paint: number): HTMLCanvasElement[]`（9 帧，带缓存）

- [ ] **Step 1: 写实现**

`src/render/carSprites.ts`：

```ts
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

function renderFrame(faces: Face[], paint: Paint, yaw: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(CAR_SPRITE_W, CAR_SPRITE_H);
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
  projected.sort((a, b) => b.depth - a.depth);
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

export function yawIndex(yaw: number): number {
  const half = (YAW_FRAMES - 1) / 2;
  return Math.round(clamp(yaw / YAW_MAX, -1, 1) * half) + half;
}
```

- [ ] **Step 2: 在预览场景里加一行赛车**

`src/game/PreviewScene.ts` 顶部加 `import { CAR_MODELS, PAINTS, getCarFrames } from '../render/carSprites';`，在画完景物之后加：

```ts
    // every paint at yaw 0, then one car across all nine yaw frames, at half size
    PAINTS.forEach((_paint, i) => texture.context.drawImage(getCarFrames(i % CAR_MODELS.length, i)[4], 10 + i * 158, 250, 140, 90));
    for (let i = 0; i < 9; i++) texture.context.drawImage(getCarFrames(0, 0)[i], 10 + i * 140, 400, 140, 90);
```

- [ ] **Step 3: 截图检查**

Run: `node scripts/shot.mjs "http://localhost:5173/?preview=1&track=0" /tmp/neon-shots/cars.png 1500`
Expected: `errors` 是空数组。用 Read 工具看图，确认：8 种配色各有一辆后视图赛车，能看出车轮、尾灯、座舱和车窗；第二排 9 帧从左到右车头逐渐偏向右侧；没有任何一帧被画布边缘裁掉。

- [ ] **Step 4: 提交**

```bash
git add src/render/carSprites.ts src/game/PreviewScene.ts
git commit -m "feat(render): render low-poly car models into yaw sprite frames"
```

---

### Task 15: 世界渲染器与可玩的比赛场景

**Files:**
- Create: `src/render/worldRenderer.ts`、`src/render/assets.ts`、`src/game/debugParams.ts`、`src/game/keyboard.ts`、`src/game/RaceScene.ts`
- Modify: `src/main.ts`、`scripts/shot.mjs`

**Interfaces:**
- Consumes: 计划 1 的全部 `core/`；`render/backdrop.ts`、`render/scenery.ts`、`render/carSprites.ts`、`render/glow.ts`
- Produces:
  - `interface CarView { id: number; z: number; x: number; model: number; color: number; yaw: number }`
  - `interface WorldView { track: Track; theme: Theme; backdrop: Backdrop; camera: Camera; focal: number; skyOffset: number; cars: CarView[]; playerId: number }`
  - `class WorldRenderer { constructor(ctx: CanvasRenderingContext2D, assets: WorldAssets); render(view: WorldView): void }`
  - `interface WorldAssets { backdrop: Backdrop; scenery: Record<SpriteKind, SpriteImage>; carFrames(model: number, color: number, yawIndex: number): HTMLCanvasElement }`；`getWorldAssets(id: ThemeId): WorldAssets`（带缓存）
  - `readDebugParams(): DebugParams`；`bindKeys(scene): KeyMap`；`readKeys(keys: KeyMap, out: InputState): void`
  - `class RaceScene extends Phaser.Scene`

- [ ] **Step 1: 写世界渲染器**

`src/render/worldRenderer.ts`：

```ts
import { ROAD_HALF_WIDTH, SEGMENT_LENGTH, VIEW_H, VIEW_W } from '../config';
import { wrap } from '../core/math';
import { projectOnRoad, projectSegments, type Camera, type ProjectedSegment } from '../core/projection';
import type { Theme } from '../core/themes';
import type { ScenerySprite, Track } from '../core/types';
import { drawBackdrop, type Backdrop } from './backdrop';
import { CAR_ANCHOR_X, CAR_ANCHOR_Y, CAR_NATIVE_SCALE, CAR_SPRITE_H, CAR_SPRITE_W, yawIndex } from './carSprites';
import { glowStroke } from './glow';
import type { SpriteImage } from './scenery';
import type { WorldAssets } from './assets';

export interface CarView {
  id: number;
  z: number;
  x: number;
  model: number;
  color: number;
  yaw: number; // radians, positive = nose right
}

export interface WorldView {
  track: Track;
  theme: Theme;
  backdrop: Backdrop;
  camera: Camera;
  focal: number;
  skyOffset: number;
  cars: CarView[];
  playerId: number;
}

const LANES = [-ROAD_HALF_WIDTH / 3, ROAD_HALF_WIDTH / 3];
const RAILS = [7.2, 10.8, 14.4, 18].flatMap((x) => [-x, x]);

export class WorldRenderer {
  private readonly segs: ProjectedSegment[] = [];

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly assets: WorldAssets,
  ) {}

  render(view: WorldView): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawBackdrop(ctx, view.backdrop, view.skyOffset);
    const segs = projectSegments(view.track, view.camera, view.focal, this.segs);
    this.drawRoad(view, segs);
    this.drawSprites(view, segs);
  }

  /** Ground and road, far to near. Hidden parts behind a crest are clipped away. */
  private drawRoad(view: WorldView, segs: ProjectedSegment[]): void {
    const ctx = this.ctx;
    const theme = view.theme;
    for (let i = segs.length - 1; i >= 0; i--) {
      const p = segs[i];
      if (p.y2 >= p.y1) continue;
      const band = p.index % 2;
      const clipped = p.y1 > p.clip;
      if (clipped) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, VIEW_W, p.clip);
        ctx.clip();
      }
      ctx.fillStyle = theme.ground[band];
      ctx.fillRect(0, p.y2, VIEW_W, p.y1 - p.y2 + 1);
      ctx.fillStyle = theme.road[band];
      ctx.beginPath();
      ctx.moveTo(p.x1 - p.w1, p.y1);
      ctx.lineTo(p.x1 + p.w1, p.y1);
      ctx.lineTo(p.x2 + p.w2, p.y2);
      ctx.lineTo(p.x2 - p.w2, p.y2);
      ctx.closePath();
      ctx.fill();

      const k1 = p.w1 / ROAD_HALF_WIDTH;
      const k2 = p.w2 / ROAD_HALF_WIDTH;
      ctx.strokeStyle = theme.grid;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const x of RAILS) {
        ctx.moveTo(p.x1 + x * k1, p.y1);
        ctx.lineTo(p.x2 + x * k2, p.y2);
      }
      if (band === 0) {
        ctx.moveTo(0, p.y2);
        ctx.lineTo(VIEW_W, p.y2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      if (Math.floor(p.index / 2) % 2 === 0) {
        ctx.strokeStyle = theme.lane;
        ctx.lineWidth = Math.max(1, p.w2 * 0.035);
        ctx.beginPath();
        for (const x of LANES) {
          ctx.moveTo(p.x1 + x * k1, p.y1);
          ctx.lineTo(p.x2 + x * k2, p.y2);
        }
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(p.x1 - p.w1, p.y1);
      ctx.lineTo(p.x2 - p.w2, p.y2);
      ctx.moveTo(p.x1 + p.w1, p.y1);
      ctx.lineTo(p.x2 + p.w2, p.y2);
      glowStroke(ctx, theme.edge, Math.max(1, p.w2 * 0.05), 1, 'butt');
      if (clipped) ctx.restore();
    }
  }

  /** Scenery and cars, far to near, each clipped at the crest line of its segment. */
  private drawSprites(view: WorldView, segs: ProjectedSegment[]): void {
    const n = view.track.segments.length;
    const playerZ = view.cars.find((c) => c.id === view.playerId)?.z ?? -Infinity;
    const bySeg = new Map<number, CarView[]>();
    for (const car of view.cars) {
      if (car.z < playerZ - 0.5) continue; // cars behind the player are not drawn
      const idx = wrap(Math.floor(car.z / SEGMENT_LENGTH), n);
      const list = bySeg.get(idx);
      if (list) list.push(car);
      else bySeg.set(idx, [car]);
    }
    for (let i = segs.length - 1; i >= 0; i--) {
      const p = segs[i];
      for (const sp of view.track.segments[p.index].sprites) this.drawScenery(p, sp);
      const list = bySeg.get(p.index);
      if (list) for (const car of list.sort((a, b) => b.z - a.z)) this.drawCar(view, car);
    }
  }

  private drawScenery(p: ProjectedSegment, sp: ScenerySprite): void {
    const img: SpriteImage = this.assets.scenery[sp.kind];
    const k = p.w2 / ROAD_HALF_WIDTH;
    const w = (img.canvas.width / img.ppm) * k;
    const h = (img.canvas.height / img.ppm) * k;
    const x = p.x2 + sp.x * k - w / 2;
    const y = p.y2 - h;
    if (y >= p.clip || x > VIEW_W || x + w < 0) return;
    const visible = Math.min(h, p.clip - y);
    this.ctx.drawImage(img.canvas, 0, 0, img.canvas.width, (visible / h) * img.canvas.height, x, y, w, visible);
  }

  private drawCar(view: WorldView, car: CarView): void {
    const pt = projectOnRoad(view.track, view.camera, view.focal, this.segs, car.z, car.x);
    if (!pt || !pt.visible) return;
    const k = pt.scale / CAR_NATIVE_SCALE;
    const w = CAR_SPRITE_W * k;
    const h = CAR_SPRITE_H * k;
    const x = pt.x - CAR_ANCHOR_X * k;
    const y = pt.y - CAR_ANCHOR_Y * k;
    const visible = Math.min(h, pt.clip - y);
    if (visible <= 0) return;
    const img = this.assets.carFrames(car.model, car.color, yawIndex(car.yaw));
    this.ctx.drawImage(img, 0, 0, CAR_SPRITE_W, (visible / h) * CAR_SPRITE_H, x, y, w, visible);
  }
}

```

- [ ] **Step 2: 写贴图缓存、调试参数、键盘**

`src/render/assets.ts`：

```ts
import { THEMES } from '../core/themes';
import type { SpriteKind, ThemeId } from '../core/types';
import { buildBackdrop, type Backdrop } from './backdrop';
import { getCarFrames } from './carSprites';
import { buildScenery, type SpriteImage } from './scenery';

export interface WorldAssets {
  backdrop: Backdrop;
  scenery: Record<SpriteKind, SpriteImage>;
  carFrames(model: number, color: number, yawIndex: number): HTMLCanvasElement;
}

const cache = new Map<ThemeId, WorldAssets>();

export function getWorldAssets(id: ThemeId): WorldAssets {
  let assets = cache.get(id);
  if (!assets) {
    const theme = THEMES[id];
    assets = {
      backdrop: buildBackdrop(theme),
      scenery: buildScenery(theme),
      carFrames: (model, color, yaw) => getCarFrames(model, color)[yaw],
    };
    cache.set(id, assets);
  }
  return assets;
}
```

`src/game/debugParams.ts`：

```ts
export interface DebugParams {
  track: number | null; // set it to skip the menus and jump straight into a race
  car: number;
  difficulty: number;
  laps: number | null;
  autopilot: boolean;
  timescale: number;
  lang: 'zh' | 'en' | null;
  mute: boolean;
  preview: boolean;
}

export function readDebugParams(): DebugParams {
  const q = new URLSearchParams(location.search);
  const int = (key: string): number | null => {
    const raw = q.get(key);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  };
  const lang = q.get('lang');
  return {
    track: int('track'),
    car: int('car') ?? 0,
    difficulty: int('difficulty') ?? 1,
    laps: int('laps'),
    autopilot: q.get('autopilot') === '1',
    timescale: Math.max(1, int('timescale') ?? 1),
    lang: lang === 'zh' || lang === 'en' ? lang : null,
    mute: q.get('mute') === '1',
    preview: q.has('preview'),
  };
}
```

`src/game/keyboard.ts`：

```ts
import Phaser from 'phaser';
import type { InputState } from '../core/types';

export interface KeyMap {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  a: Phaser.Input.Keyboard.Key;
  d: Phaser.Input.Keyboard.Key;
  w: Phaser.Input.Keyboard.Key;
  s: Phaser.Input.Keyboard.Key;
  space: Phaser.Input.Keyboard.Key;
  shift: Phaser.Input.Keyboard.Key;
  n: Phaser.Input.Keyboard.Key;
  p: Phaser.Input.Keyboard.Key;
  esc: Phaser.Input.Keyboard.Key;
}

export function bindKeys(scene: Phaser.Scene): KeyMap {
  const kb = scene.input.keyboard;
  if (!kb) throw new Error('keyboard input is not available');
  const c = Phaser.Input.Keyboard.KeyCodes;
  return kb.addKeys({
    left: c.LEFT,
    right: c.RIGHT,
    up: c.UP,
    down: c.DOWN,
    a: c.A,
    d: c.D,
    w: c.W,
    s: c.S,
    space: c.SPACE,
    shift: c.SHIFT,
    n: c.N,
    p: c.P,
    esc: c.ESC,
  }) as KeyMap;
}

export function readKeys(keys: KeyMap, out: InputState): void {
  out.steer = (keys.right.isDown || keys.d.isDown ? 1 : 0) - (keys.left.isDown || keys.a.isDown ? 1 : 0);
  out.throttle = keys.up.isDown || keys.w.isDown;
  out.brake = keys.down.isDown || keys.s.isDown;
  out.drift = keys.space.isDown;
  out.nitro = keys.shift.isDown || keys.n.isDown;
}
```

- [ ] **Step 3: 写比赛场景**

`src/game/RaceScene.ts`：

```ts
import Phaser from 'phaser';
import { CAM_BACK, CAM_HEIGHT, FOV_BASE, FOV_NITRO, MAX_FRAME_DT, MAX_SUBSTEP, VIEW_H, VIEW_W } from '../config';
import { CARS } from '../core/cars';
import { DIFFICULTIES } from '../core/difficulty';
import { clamp, damp } from '../core/math';
import { focalPx, type Camera } from '../core/projection';
import { Race } from '../core/race';
import { THEMES } from '../core/themes';
import { elevationAt, segmentIndexAt } from '../core/track';
import { TRACKS, buildTrack } from '../core/tracks';
import type { Car, InputState, Track } from '../core/types';
import { getWorldAssets } from '../render/assets';
import { WorldRenderer, type CarView } from '../render/worldRenderer';
import { readDebugParams } from './debugParams';
import { bindKeys, readKeys, type KeyMap } from './keyboard';

export class RaceScene extends Phaser.Scene {
  private race!: Race;
  private track!: Track;
  private worldRenderer!: WorldRenderer;
  private texture!: Phaser.Textures.CanvasTexture;
  private keys!: KeyMap;
  private readonly cam: Camera = { x: 0, y: 0, z: 0, depth: 1 };
  private readonly controls: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };
  private fov = FOV_BASE;
  private skyOffset = 0;
  private timescale = 1;

  create(): void {
    const params = readDebugParams();
    const def = TRACKS[clamp(params.track ?? 0, 0, TRACKS.length - 1)];
    this.track = buildTrack(def);
    if (params.laps !== null) this.track.laps = clamp(params.laps, 1, 9);
    this.race = new Race({
      track: this.track,
      car: CARS[clamp(params.car, 0, CARS.length - 1)],
      difficulty: DIFFICULTIES[clamp(params.difficulty, 0, DIFFICULTIES.length - 1)],
      seed: 1,
      autopilot: params.autopilot,
    });
    this.elapsedscale = params.timescale;
    const texture = this.textures.createCanvas('world', VIEW_W, VIEW_H);
    if (!texture) throw new Error('cannot create canvas texture');
    this.texture = texture;
    this.worldRenderer = new WorldRenderer(texture.getContext(), getWorldAssets(this.track.id));
    this.add.image(0, 0, 'world').setOrigin(0, 0);
    this.keys = bindKeys(this);
    this.snapCamera();
    if (import.meta.env.DEV) (window as unknown as { __neon?: unknown }).__neon = { scene: this, race: this.race };
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME_DT) * this.elapsedscale;
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    readKeys(this.keys, this.controls);
    for (let i = 0; i < steps; i++) this.race.step(dt / steps, this.controls);
    for (const e of this.race.drainEvents()) {
      if (e.type === 'collision-car' || e.type === 'collision-scenery') this.cams.main.shake(180, 0.012);
    }
    this.updateCamera(dt);
    this.draw();
  }

  private get player(): Car {
    return this.race.state.cars[0];
  }

  private snapCamera(): void {
    const p = this.player;
    this.cam.z = p.z - CAM_BACK;
    this.cam.x = p.x * 0.9;
    this.cam.y = elevationAt(this.track, this.cam.z) + CAM_HEIGHT;
    this.fov = FOV_BASE;
    this.cam.depth = 1 / Math.tan((this.fov * Math.PI) / 360);
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    this.fov = damp(this.fov, p.nitro.active ? FOV_NITRO : FOV_BASE, 4, dt);
    this.cam.depth = 1 / Math.tan((this.fov * Math.PI) / 360);
    this.cam.z = p.z - CAM_BACK;
    this.cam.x = damp(this.cam.x, p.x * 0.9, 8, dt);
    this.cam.y = damp(this.cam.y, elevationAt(this.track, this.cam.z) + CAM_HEIGHT, 6, dt);
    // The horizon slides against the bend, faster at speed.
    const curve = this.track.segments[segmentIndexAt(this.track, p.z)].curve;
    this.skyOffset += curve * p.speed * dt * 14;
  }

  private draw(): void {
    const cars: CarView[] = this.race.state.cars.map((c) => ({
      id: c.id,
      z: c.z,
      x: c.x,
      model: c.model,
      color: c.color,
      yaw: c.drift.angle + clamp(Math.atan2(c.vx, Math.max(c.speed, 10)) * 1.2, -0.2, 0.2),
    }));
    this.worldRenderer.render({
      track: this.track,
      theme: THEMES[this.track.id],
      backdrop: getWorldAssets(this.track.id).backdrop,
      camera: this.cam,
      focal: focalPx(this.cam.depth),
      skyOffset: this.skyOffset,
      cars,
      playerId: 0,
    });
    this.texture.refresh();
  }
}
```

- [ ] **Step 4: 入口按参数选场景，截图脚本加帧率**

`src/main.ts` 的 `scene:` 一行改成：

```ts
    scene: params.preview ? [PreviewScene] : params.get('track') !== null ? [RaceScene] : [],
```

并在顶部加 `import { RaceScene } from './game/RaceScene';`。没有 `track` 参数时先不加载场景，计划 3 会补上菜单。

`scripts/shot.mjs` 在截图前加一行并改输出：

```js
const fps = await page.evaluate(() => window.__neon?.scene?.game?.loop?.actualFps ?? null);
console.log(JSON.stringify({ out, fps, errors }));
```

- [ ] **Step 5: 验证能跑、能看**

Run:

```bash
for i in 0 1 2; do node scripts/shot.mjs "http://localhost:5173/?track=$i&autopilot=1&mute=1" /tmp/neon-shots/world-$i.png 6000; done
node scripts/shot.mjs "http://localhost:5173/?track=1&mute=1" /tmp/neon-shots/drive.png 4500 ArrowUp:2500
```

Expected: 每次 `errors` 是空数组，`fps` 不低于 50。用 Read 工具看图，确认：
- 三条赛道都能看到：深色地面带网格、路面、发光路边线、车道虚线、远景和天体。
- 玩家车在画面下方居中，前方能看到 AI 车，路边有景物，近大远小。
- 第二张图（手动按住加速 2.5 秒后）：镜头已经推进，玩家车没有飞出画面。

- [ ] **Step 6: 提交**

```bash
git add src/render/worldRenderer.ts src/render/assets.ts src/game/debugParams.ts src/game/keyboard.ts src/game/RaceScene.ts src/main.ts scripts/shot.mjs
git commit -m "feat(render): draw the pseudo-3D world and add a playable race scene"
```

---

### Task 16: 特效：火花、尾焰、速度线、暗角

**Files:**
- Create: `src/render/effects.ts`
- Modify: `src/render/worldRenderer.ts`、`src/game/RaceScene.ts`、`src/game/debugParams.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/math.ts`、`core/projection.ts`、`render/carSprites.ts`（`CAR_NATIVE_SCALE`）
- Produces:
  - `interface EffectsState { speed: number; nitro: boolean; drifting: boolean; driftTier: 0 | 1 | 2 | 3; driftDir: -1 | 0 | 1; flash: number }`
  - `class Effects { constructor(ctx); draw(fx: EffectsState, px: number, py: number, k: number, dt: number, time: number): void }`
  - `WorldRenderer.render(view, fx, dt, time)`（多了三个参数）
  - 调试参数 `nitro=1`：氮气槽保持满

- [ ] **Step 1: 写特效**

`src/render/effects.ts`：

```ts
import { HORIZON_Y, VIEW_H, VIEW_W } from '../config';
import { mulberry32 } from '../core/math';

export interface EffectsState {
  speed: number; // player speed over top speed, about 0..1.2
  nitro: boolean;
  drifting: boolean;
  driftTier: 0 | 1 | 2 | 3;
  driftDir: -1 | 0 | 1;
  flash: number; // 0..1, white flash after a collision
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  colour: string;
}

const TIER_COLOURS = ['#e2e8f0', '#38bdf8', '#fb923c', '#c084fc'];
const WHEEL_PX = 59; // rear wheel offset from the car's centre, in sprite pixels
const EXHAUST_PX = 31;
const MAX_SPARKS = 300;

export class Effects {
  private readonly sparks: Spark[] = [];
  private readonly rng = mulberry32(99);

  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  /** Draw over the world. (px, py) is the player's ground centre on screen, k its sprite scale. */
  draw(fx: EffectsState, px: number, py: number, k: number, dt: number, time: number): void {
    this.updateSparks(fx, px, py, k, dt);
    if (fx.nitro) this.drawFlames(px, py, k, time);
    this.drawSpeedLines(fx, time);
    this.drawVignette(fx);
  }

  private updateSparks(fx: EffectsState, px: number, py: number, k: number, dt: number): void {
    const ctx = this.ctx;
    if (fx.drifting) {
      const colour = TIER_COLOURS[fx.driftTier];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 2 + fx.driftTier * 2; i++) {
          const life = 0.25 + this.rng() * 0.3;
          this.sparks.push({
            x: px + side * WHEEL_PX * k,
            y: py - 3 * k,
            vx: -fx.driftDir * (60 + this.rng() * 200),
            vy: -(40 + this.rng() * 140),
            life,
            max: life,
            colour,
          });
        }
      }
      if (this.sparks.length > MAX_SPARKS) this.sparks.splice(0, this.sparks.length - MAX_SPARKS);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.2;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += 320 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.globalAlpha = s.life / s.max;
      ctx.strokeStyle = s.colour;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFlames(px: number, py: number, k: number, time: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const x = px + side * EXHAUST_PX * k;
      const y = py - 14 * k;
      const len = (38 + 14 * Math.sin(time * 47 + side)) * k;
      const g = ctx.createLinearGradient(x, y, x, y + len);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#22d3ee');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 7 * k, y);
      ctx.lineTo(x + 7 * k, y);
      ctx.lineTo(x, y + len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSpeedLines(fx: EffectsState, time: number): void {
    const intensity = fx.nitro ? 1 : Math.min(0.6, Math.max(0, (fx.speed - 0.8) / 0.3) * 0.6);
    if (intensity <= 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.2;
      const r0 = 230 + ((time * 900 + i * 97) % 520);
      const r1 = r0 + 90 + 220 * intensity;
      ctx.globalAlpha = (0.08 + (0.22 * ((i * 7) % 5)) / 5) * intensity;
      ctx.strokeStyle = i % 3 === 0 ? '#22d3ee' : '#ffffff';
      ctx.lineWidth = i % 4 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(VIEW_W / 2 + Math.cos(a) * r0, HORIZON_Y + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(VIEW_W / 2 + Math.cos(a) * r1, HORIZON_Y + Math.sin(a) * r1 * 0.62);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawVignette(fx: EffectsState): void {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62);
    g.addColorStop(0, 'transparent');
    g.addColorStop(1, fx.nitro ? 'rgba(34, 211, 238, 0.28)' : 'rgba(0, 0, 0, 0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (fx.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.4 * fx.flash})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
}
```

- [ ] **Step 2: 接进世界渲染器**

`src/render/worldRenderer.ts`：

1. 顶部加 `import { Effects, type EffectsState } from './effects';`
2. 类里加字段 `private readonly effects: Effects;`，构造函数改成：

```ts
  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly assets: WorldAssets,
  ) {
    this.effects = new Effects(ctx);
  }
```

3. `render` 改成：

```ts
  render(view: WorldView, fx: EffectsState, dt: number, time: number): void {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawBackdrop(ctx, view.backdrop, view.skyOffset);
    const segs = projectSegments(view.track, view.camera, view.focal, this.segs);
    this.drawRoad(view, segs);
    this.drawSprites(view, segs);
    const player = view.cars.find((c) => c.id === view.playerId);
    const pt = player ? projectOnRoad(view.track, view.camera, view.focal, this.segs, player.z, player.x) : null;
    if (player && pt) this.effects.draw(fx, pt.x, pt.y, pt.scale / CAR_NATIVE_SCALE, dt, time);
  }
```

- [ ] **Step 3: 接进比赛场景**

`src/game/debugParams.ts`：`DebugParams` 加 `nitro: boolean;`，返回值加 `nitro: q.get('nitro') === '1',`。

`src/game/RaceScene.ts`：

1. 顶部加 `import type { EffectsState } from '../render/effects';`
2. 类里加字段：

```ts
  private readonly fx: EffectsState = { speed: 0, nitro: false, drifting: false, driftTier: 0, driftDir: 0, flash: 0 };
  private elapsed = 0;
  private nitroDebug = false;
```

3. `create()` 里 `this.elapsedscale = params.timescale;` 后面加 `this.nitroDebug = params.nitro;`
4. 类里加字段 `private spec!: CarSpec;`（`CarSpec` 从 `../core/types` 导入）。`create()` 里在 `new Race({...})` 之前加 `this.spec = CARS[clamp(params.car, 0, CARS.length - 1)];`，并把 `car: CARS[clamp(params.car, 0, CARS.length - 1)]` 改成 `car: this.spec`。
5. `update()` 的子步循环改成：

```ts
    for (let i = 0; i < steps; i++) {
      if (this.nitroDebug) this.player.nitro.amount = this.spec.nitroCap;
      this.race.step(dt / steps, this.controls);
    }
```

6. 事件循环里，碰撞时加 `this.fx.flash = 1;`。
7. `updateCamera(dt)` 之后加：

```ts
    const p = this.player;
    this.elapsed += dt;
    this.fx.speed = p.speed / this.spec.topSpeed;
    this.fx.nitro = p.nitro.active;
    this.fx.drifting = p.drift.active;
    this.fx.driftTier = p.drift.tier;
    this.fx.driftDir = p.drift.dir;
    this.fx.flash = Math.max(0, this.fx.flash - dt * 4);
```

8. 加字段 `private lastDt = 0;`，在 `update()` 开头（`const dt = ...` 之后）加 `this.lastDt = dt;`。`draw()` 里 `this.worldRenderer.render({...})` 改成 `this.worldRenderer.render({...}, this.fx, this.lastDt, this.elapsed)`。

- [ ] **Step 4: 截图检查三种特效**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1&nitro=1" /tmp/neon-shots/fx-nitro.png 3500 ArrowUp:3000,Shift:1200
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1" /tmp/neon-shots/fx-drift.png 3500 ArrowUp:3000,ArrowRight:900,Space:1400
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1" /tmp/neon-shots/fx-speed.png 9000 ArrowUp:8000
```

Expected: `errors` 都是空数组。用 Read 工具看图：
- 氮气图：玩家车尾有两道青白色尾焰，画面四周有放射状速度线和青色暗角。
- 漂移图：玩家车偏向一侧，后轮处有火花。
- 高速图：画面四周有淡的速度线，没有尾焰。

- [ ] **Step 5: 提交**

```bash
git add src/render/effects.ts src/render/worldRenderer.ts src/game/RaceScene.ts src/game/debugParams.ts
git commit -m "feat(render): add drift sparks, nitro flames, speed lines and vignette"
```

---

### Task 17: HUD

**Files:**
- Create: `src/game/format.ts`、`src/game/i18n.ts`、`src/game/Hud.ts`
- Modify: `src/game/RaceScene.ts`

**Interfaces:**
- Consumes: `core/race.ts`、`core/types.ts`、`config.ts`
- Produces:
  - `formatTime(seconds: number): string`（`83.456` → `1:23.45`）
  - `type Lang = 'zh' | 'en'`；`setLang(lang)`、`getLang()`、`t(key: StringKey): string`
  - `class Hud`：`constructor(scene: Phaser.Scene, track: Track)`；`readonly objects: Phaser.GameObjects.GameObject[]`；`update(race: Race, spec: CarSpec, dt: number): void`；`flash(text: string, colour?: string): void`；`destroy(): void`
  - `gearFor(ratio: number): number`（1 到 5）

- [ ] **Step 1: 写格式化与文案**

`src/game/format.ts`：

```ts
/** 83.456 -> "1:23.45" */
export function formatTime(seconds: number): string {
  const cs = Math.floor(seconds * 100);
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

/** Which of five gears the speed ratio is in. */
export function gearFor(ratio: number): number {
  return Math.min(5, Math.max(1, Math.floor(ratio * 5) + 1));
}
```

`src/game/i18n.ts`（计划 3 会在这里补菜单和设置的文案）：

```ts
export type Lang = 'zh' | 'en';

const STRINGS = {
  zh: {
    'hud.lap': '圈',
    'hud.time': '总时间',
    'hud.lapTime': '本圈',
    'hud.best': '最快圈',
    'hud.last': '上一圈',
    'hud.kmh': 'km/h',
    'hud.nitro': '氮气',
    'msg.go': 'GO!',
    'msg.finalLap': '最后一圈',
    'msg.bestLap': '最快圈!',
    'msg.finish': '完赛',
    'msg.driftBoost': '漂移加速',
    'msg.nearMiss': '擦身超车',
    'pause.title': '暂停',
    'pause.resume': '继续',
    'pause.restart': '重新开始',
    'pause.quit': '退出',
  },
  en: {
    'hud.lap': 'LAP',
    'hud.time': 'TIME',
    'hud.lapTime': 'LAP',
    'hud.best': 'BEST',
    'hud.last': 'LAST',
    'hud.kmh': 'km/h',
    'hud.nitro': 'NITRO',
    'msg.go': 'GO!',
    'msg.finalLap': 'FINAL LAP',
    'msg.bestLap': 'BEST LAP!',
    'msg.finish': 'FINISH',
    'msg.driftBoost': 'DRIFT BOOST',
    'msg.nearMiss': 'NEAR MISS',
    'pause.title': 'PAUSED',
    'pause.resume': 'Resume',
    'pause.restart': 'Restart',
    'pause.quit': 'Quit',
  },
} as const;

export type StringKey = keyof typeof STRINGS.zh;

let lang: Lang = typeof navigator !== 'undefined' && navigator.language.startsWith('zh') ? 'zh' : 'en';

export function setLang(next: Lang): void {
  lang = next;
}

export function getLang(): Lang {
  return lang;
}

export function t(key: StringKey): string {
  return STRINGS[lang][key];
}
```

- [ ] **Step 2: 写 HUD**

`src/game/Hud.ts`：

```ts
import Phaser from 'phaser';
import { SEGMENT_LENGTH, VIEW_H, VIEW_W } from '../config';
import { clamp, lerp, wrap } from '../core/math';
import type { Race } from '../core/race';
import type { Car, CarSpec, Track } from '../core/types';
import { formatTime, gearFor } from './format';
import { t } from './i18n';

const NUM = 'Orbitron, "PingFang SC", "Microsoft YaHei", sans-serif';
const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const CYAN = '#22d3ee';
const PINK = '#ff2a85';
const TIER_COLOURS = ['#e2e8f0', '#38bdf8', '#fb923c', '#c084fc'];

export class Hud {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private readonly pos: Phaser.GameObjects.Text;
  private readonly lap: Phaser.GameObjects.Text;
  private readonly rows: Phaser.GameObjects.Text[] = [];
  private readonly times: Phaser.GameObjects.Text[] = [];
  private readonly speed: Phaser.GameObjects.Text;
  private readonly gear: Phaser.GameObjects.Text;
  private readonly gauge: Phaser.GameObjects.Graphics;
  private readonly nitro: Phaser.GameObjects.Graphics;
  private readonly dots: Phaser.GameObjects.Graphics;
  private readonly banner: Phaser.GameObjects.Text;
  private readonly mapX = 36;
  private readonly mapY = VIEW_H - 216;
  private readonly mapSize = 180;
  private clock = 0;
  private bannerTween?: Phaser.Tweens.Tween;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly track: Track,
  ) {
    this.pos = this.text(36, 24, '6/6', { fontFamily: NUM, fontSize: '54px', color: CYAN, fontStyle: 'bold' });
    this.lap = this.text(38, 88, '', { fontFamily: NUM, fontSize: '24px', color: '#ffffff' });
    for (let i = 0; i < 6; i++) {
      this.rows.push(this.text(38, 150 + i * 28, '', { fontFamily: NUM, fontSize: '18px', color: '#cbd5e1' }));
    }
    [t('hud.time'), t('hud.lapTime'), t('hud.best'), t('hud.last')].forEach((label, i) => {
      this.text(VIEW_W - 250, 28 + i * 30, label, { fontFamily: CJK, fontSize: '18px', color: '#94a3b8' }).setOrigin(1, 0);
      this.elapseds.push(this.text(VIEW_W - 36, 26 + i * 30, '-:--.--', { fontFamily: NUM, fontSize: '22px', color: '#ffffff' }).setOrigin(1, 0));
    });
    this.gauge = this.graphics();
    this.nitro = this.graphics();
    this.speed = this.text(VIEW_W - 150, VIEW_H - 148, '0', { fontFamily: NUM, fontSize: '56px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5, 0.5);
    this.text(VIEW_W - 150, VIEW_H - 104, t('hud.kmh'), { fontFamily: NUM, fontSize: '16px', color: '#94a3b8' }).setOrigin(0.5, 0.5);
    this.gear = this.text(VIEW_W - 150, VIEW_H - 74, '1', { fontFamily: NUM, fontSize: '22px', color: PINK, fontStyle: 'bold' }).setOrigin(0.5, 0.5);
    this.text(VIEW_W - 36, VIEW_H - 34, t('hud.nitro'), { fontFamily: CJK, fontSize: '14px', color: '#94a3b8' }).setOrigin(1, 0.5);

    const map = this.graphics();
    map.lineStyle(2, 0x22d3ee, 0.7);
    map.beginPath();
    track.minimap.forEach((p, i) => {
      const x = this.mapX + p.x * this.mapSize;
      const y = this.mapY + (1 - p.z) * this.mapSize;
      if (i === 0) map.moveTo(x, y);
      else map.lineTo(x, y);
    });
    map.closePath();
    map.strokePath();
    this.dots = this.graphics();

    this.banner = this.text(VIEW_W / 2, VIEW_H * 0.3, '', {
      fontFamily: NUM,
      fontSize: '72px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: PINK,
      strokeThickness: 4,
    })
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
  }

  update(race: Race, spec: CarSpec, dt: number): void {
    const s = race.state;
    const p = s.cars[0];
    this.pos.setText(`${race.position}/${s.cars.length}`);
    this.lap.setText(`${t('hud.lap')} ${clamp(p.lap + 1, 1, this.track.laps)}/${this.track.laps}`);
    this.speed.setText(String(Math.round(p.speed * 3.6)));
    this.gear.setText(String(gearFor(p.speed / spec.topSpeed)));
    this.drawGauge(p.speed / spec.topSpeed, p.nitro.active);
    this.drawNitro(p.nitro.amount / spec.nitroCap, p.nitro.active);
    this.drawDots(s.cars);
    this.clock += dt;
    if (this.clock >= 0.1) {
      this.clock = 0;
      this.updateTimes(s.time, p);
      s.standings.forEach((id, i) => {
        const car = s.cars[id];
        this.rows[i].setText(`${i + 1}  ${car.name}`);
        this.rows[i].setColor(car.isPlayer ? CYAN : '#cbd5e1');
      });
    }
  }

  /** Show a big message in the middle of the screen for about a second. */
  flash(text: string, colour = '#ffffff'): void {
    this.bannerTween?.stop();
    this.banner.setText(text).setColor(colour).setAlpha(1).setScale(1.4);
    this.bannerTween = this.scene.tweens.add({
      targets: this.banner,
      alpha: 0,
      scale: 1,
      duration: 1100,
      delay: 350,
      ease: 'Cubic.easeOut',
    });
  }

  destroy(): void {
    for (const o of this.objects) o.destroy();
    this.objects.length = 0;
  }

  private text(x: number, y: number, value: string, style: Phaser.Types.GameObjects.Text.TextStyle): Phaser.GameObjects.Text {
    const o = this.scene.add.text(x, y, value, style);
    this.objects.push(o);
    return o;
  }

  private graphics(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    this.objects.push(g);
    return g;
  }

  private updateTimes(raceTime: number, p: Car): void {
    const best = p.lapTimes.length > 0 ? Math.min(...p.lapTimes) : null;
    const last = p.lapTimes.length > 0 ? p.lapTimes[p.lapTimes.length - 1] : null;
    this.elapseds[0].setText(formatTime(raceTime));
    this.elapseds[1].setText(formatTime(raceTime - p.lapStart));
    this.elapseds[2].setText(best === null ? '-:--.--' : formatTime(best));
    this.elapseds[3].setText(last === null ? '-:--.--' : formatTime(last));
  }

  private drawGauge(ratio: number, boosting: boolean): void {
    const g = this.gauge;
    const cx = VIEW_W - 150;
    const cy = VIEW_H - 130;
    const r = 96;
    const a0 = Math.PI * 0.75;
    const a1 = Math.PI * 2.25;
    const end = a0 + ((a1 - a0) * clamp(ratio, 0, 1.1)) / 1.1;
    g.clear();
    g.lineStyle(10, 0x1e293b, 0.9);
    g.beginPath();
    g.arc(cx, cy, r, a0, a1, false);
    g.strokePath();
    g.lineStyle(10, boosting ? 0xff2a85 : 0x22d3ee, 1);
    g.beginPath();
    g.arc(cx, cy, r, a0, end, false);
    g.strokePath();
  }

  private drawNitro(ratio: number, boosting: boolean): void {
    const g = this.nitro;
    const w = 200;
    const h = 12;
    const x = VIEW_W - 36 - w - 70;
    const y = VIEW_H - 40;
    g.clear();
    g.fillStyle(0x1e293b, 0.9);
    g.fillRect(x, y, w, h);
    g.fillStyle(boosting ? 0xff2a85 : 0x22d3ee, 1);
    g.fillRect(x, y, w * clamp(ratio, 0, 1), h);
  }

  private drawDots(cars: Car[]): void {
    const g = this.dots;
    const pts = this.track.minimap;
    const n = pts.length;
    g.clear();
    for (const car of cars) {
      const pos = (wrap(car.z, this.track.length) / SEGMENT_LENGTH / 4) % n;
      const i = Math.floor(pos);
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const x = this.mapX + lerp(a.x, b.x, pos - i) * this.mapSize;
      const y = this.mapY + (1 - lerp(a.z, b.z, pos - i)) * this.mapSize;
      g.fillStyle(car.isPlayer ? 0x22d3ee : 0xff2a85, 1);
      g.fillCircle(x, y, car.isPlayer ? 5 : 3);
    }
  }
}

export { TIER_COLOURS };
```

（末尾的 `export { TIER_COLOURS }` 是为了让 `TIER_COLOURS` 有用；比赛场景会用它给漂移加速提示上色。）

- [ ] **Step 3: 接进比赛场景**

`src/game/RaceScene.ts`：

1. 顶部加 `import { Hud } from './Hud';`、`import { t } from './i18n';`、`import { TIER_COLOURS } from './Hud';`
2. 类里加字段：

```ts
  private hud!: Hud;
  private hudCam!: Phaser.Cameras.Scene2D.Camera;
  private worldImage!: Phaser.GameObjects.Image;
```

3. `create()` 里把 `this.add.image(0, 0, 'world').setOrigin(0, 0);` 换成：

```ts
    this.worldImage = this.add.image(0, 0, 'world').setOrigin(0, 0);
    this.hud = new Hud(this, this.track);
    this.hudCam = this.cams.add(0, 0, VIEW_W, VIEW_H);
    this.hudCam.ignore(this.worldImage);
    this.cams.main.ignore(this.hud.objects);
```

4. `update()` 的事件循环改成：

```ts
    for (const e of this.race.drainEvents()) {
      switch (e.type) {
        case 'countdown':
          this.hud.flash(String(e.value), '#fde047');
          break;
        case 'go':
          this.hud.flash(t('msg.go'), '#4ade80');
          break;
        case 'collision-car':
        case 'collision-scenery':
          this.cams.main.shake(180, 0.012);
          this.fx.flash = 1;
          break;
        case 'best-lap':
          this.hud.flash(t('msg.bestLap'), '#22d3ee');
          break;
        case 'final-lap':
          this.hud.flash(t('msg.finalLap'), '#ff2a85');
          break;
        case 'drift-boost':
          this.hud.flash(`${t('msg.driftBoost')} ×${e.value}`, TIER_COLOURS[e.value ?? 0]);
          break;
        case 'near-miss':
          this.hud.flash(t('msg.nearMiss'), '#fde047');
          break;
        case 'finish':
          this.hud.flash(t('msg.finish'), '#ffffff');
          break;
        default:
          break;
      }
    }
```

5. `updateCamera(dt)` 之后加 `this.hud.update(this.race, this.spec, dt);`。

- [ ] **Step 4: 截图检查**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1" /tmp/neon-shots/hud-count.png 1200
node scripts/shot.mjs "http://localhost:5173/?track=2&autopilot=1&mute=1" /tmp/neon-shots/hud-race.png 9000
```

Expected: `errors` 都是空数组。用 Read 工具看图，确认：
- 第一张：画面中央有大号倒计时数字。
- 第二张：左上有名次和圈数，左侧有 6 行排名（玩家行是青色），右上有四项时间，右下有速度弧形表、数字、档位和氮气槽，左下有小地图和车点；文字清晰，没有被画面边缘裁掉。

- [ ] **Step 5: 提交**

```bash
git add src/game/format.ts src/game/i18n.ts src/game/Hud.ts src/game/RaceScene.ts
git commit -m "feat(game): add HUD with position, lap, times, standings, gauge, nitro and minimap"
```

---

### Task 18: 暂停与失焦

**Files:**
- Create: `src/game/PauseMenu.ts`
- Modify: `src/game/keyboard.ts`、`src/game/RaceScene.ts`

**Interfaces:**
- Consumes: `game/keyboard.ts`（`KeyMap`）、`game/i18n.ts`（`t`）
- Produces:
  - `class PauseMenu`：`constructor(scene, labels: { title: string; items: string[] }, onPick: (index: number) => void)`；`readonly objects`；`isOpen`；`show()`；`hide()`；`handle(keys: KeyMap): boolean`
  - `KeyMap` 增加 `enter`

- [ ] **Step 1: 键盘加回车键**

`src/game/keyboard.ts`：`KeyMap` 加 `enter: Phaser.Input.Keyboard.Key;`，`addKeys` 里加 `enter: c.ENTER,`。

- [ ] **Step 2: 写暂停菜单**

`src/game/PauseMenu.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import type { KeyMap } from './keyboard';

const FONT = 'Orbitron, "PingFang SC", "Microsoft YaHei", sans-serif';

export class PauseMenu {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private open = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly labels: { title: string; items: string[] },
    private readonly onPick: (index: number) => void,
  ) {}

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.index = 0;
    const dim = this.scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x05010f, 0.72);
    const title = this.scene.add
      .text(VIEW_W / 2, VIEW_H * 0.3, this.labels.title, { fontFamily: FONT, fontSize: '64px', color: '#22d3ee', fontStyle: 'bold' })
      .setOrigin(0.5, 0.5);
    this.objects.push(dim, title);
    this.labels.items.forEach((label, i) => {
      const item = this.scene.add
        .text(VIEW_W / 2, VIEW_H * 0.46 + i * 56, label, { fontFamily: FONT, fontSize: '30px', color: '#ffffff' })
        .setOrigin(0.5, 0.5);
      item.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.onPick(i));
      this.objects.push(item);
    });
    this.refresh();
  }

  hide(): void {
    this.open = false;
    for (const o of this.objects) o.destroy();
    this.objects.length = 0;
  }

  /** Feed the keyboard while open. Returns true when the menu is open. */
  handle(keys: KeyMap): boolean {
    if (!this.open) return false;
    const n = this.labels.items.length;
    const just = Phaser.Input.Keyboard.JustDown;
    if (just(keys.up) || just(keys.w)) this.index = (this.index + n - 1) % n;
    if (just(keys.down) || just(keys.s)) this.index = (this.index + 1) % n;
    this.refresh();
    if (just(keys.space) || just(keys.enter)) this.onPick(this.index);
    return true;
  }

  private refresh(): void {
    for (let i = 2; i < this.objects.length; i++) {
      const item = this.objects[i] as Phaser.GameObjects.Text;
      const selected = i - 2 === this.index;
      item.setColor(selected ? '#22d3ee' : '#ffffff');
      item.setScale(selected ? 1.15 : 1);
    }
  }
}
```

- [ ] **Step 3: 接进比赛场景**

`src/game/RaceScene.ts`：

1. 顶部加 `import { PauseMenu } from './PauseMenu';`
2. 类里加字段 `private pauseMenu!: PauseMenu;`、`private paused = false;`
3. `create()` 里，创建画布纹理那段改成可重复进入（重开时纹理已存在）：

```ts
    const texture = this.textures.exists('world')
      ? (this.textures.get('world') as Phaser.Textures.CanvasTexture)
      : this.textures.createCanvas('world', VIEW_W, VIEW_H);
    if (!texture) throw new Error('cannot create canvas texture');
```

4. `create()` 末尾（`snapCamera()` 之后）加：

```ts
    this.pauseMenu = new PauseMenu(
      this,
      { title: t('pause.title'), items: [t('pause.resume'), t('pause.restart'), t('pause.quit')] },
      (i) => this.pick(i),
    );
    const onBlur = (): void => {
      if (this.race.state.phase === 'racing' && !this.paused) this.pauseGame();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));
```

5. `update()` 开头（`readKeys` 之后、子步循环之前）加：

```ts
    const just = Phaser.Input.Keyboard.JustDown;
    if (just(this.keys.p) || just(this.keys.esc)) {
      if (this.paused) this.resume();
      else this.pauseGame();
    }
    if (this.pauseMenu.handle(this.keys) || this.paused) return;
```

6. 类里加方法：

```ts
  private pauseGame(): void {
    this.paused = true;
    this.pauseMenu.show();
    this.cams.main.ignore(this.pauseMenu.objects);
  }

  private resume(): void {
    this.paused = false;
    this.pauseMenu.hide();
  }

  private pick(index: number): void {
    if (index === 0) this.resume();
    else if (index === 1 || !this.scene.get('MenuScene')) this.scene.restart();
    else this.scene.start('MenuScene');
  }
```

- [ ] **Step 4: 验证暂停、重开、失焦**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1" /tmp/neon-shots/pause.png 4500 ArrowUp:1500,p:100
node scripts/shot.mjs "http://localhost:5173/?track=0&mute=1" /tmp/neon-shots/restart.png 4500 ArrowUp:1500,p:100,ArrowDown:100,Enter:100
node -e "
import('@playwright/test').then(async ({ chromium }) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('http://localhost:5173/?track=0&mute=1');
  await p.waitForTimeout(4500);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.waitForTimeout(300);
  console.log(JSON.stringify({ pausedAfterBlur: await p.evaluate(() => window.__neon.scene.paused), errors }));
  await b.close();
});
"
```

Expected:
- 第一张：半透明遮罩上显示「暂停」和三项菜单，第一项高亮。
- 第二张：比赛重新开始，回到倒计时。
- 第三条命令输出 `pausedAfterBlur: true`，`errors` 是空数组。

- [ ] **Step 5: 全量验证并提交**

Run: `npm run typecheck && npm test && npm run build`
Expected: 三条命令退出码都是 0。

```bash
git add src/game/PauseMenu.ts src/game/keyboard.ts src/game/RaceScene.ts
git commit -m "feat(game): add pause menu with restart, quit and auto-pause on blur"
```

---

计划 2 到此完成：用 `npm run dev` 打开 `http://localhost:5173/?track=0` 就能玩一场完整比赛（带 HUD、暂停、漂移、氮气）。计划 3 在它上面加菜单流程、设置、纪录和音频。