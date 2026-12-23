# NEON RACER 计划 1：工程骨架与核心模拟

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建成工程骨架和不依赖 Phaser 的比赛模拟核心，用单元测试和无头整场模拟验证。

**Architecture:** `src/core/` 是纯 TypeScript，不引用 Phaser 和 DOM。`Race` 类按固定子步推进玩家车和 5 辆 AI 车，产出只读状态和事件队列。后面的计划 2、3 只读取这里的状态。

**Tech Stack:** Vite 8.4.5、TypeScript 7.1.2、Vitest 5.1.2、tsx 4.23.16、Phaser 3.90.0（计划 1 只安装，不使用）。

## Global Constraints

- 设计文档：`docs/superpowers/specs/2026-12-23-neon-racer-design.md`，数值以它为准。
- 依赖版本（已在临时目录验证可配合）：phaser 3.90.0、@fontsource/orbitron 5.3.1、vite 8.4.5、typescript 7.1.2、vitest 5.1.2、@playwright/test 1.66.1、tsx 4.23.16。
- `package.json` 必须有 `"type": "module"`，否则 Vitest 会警告配置文件按 CommonJS 加载。
- `src/core/` 不得 import `phaser`，不得使用 `window`、`document`、`localStorage`。
- 单位是米和秒；`x` 向右为正；曲率正值向右弯。
- 相对导入不写扩展名（`from './math'`）。
- 提交信息用英文，结尾加 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。只提交，不推送。

---

### Task 1: 工程骨架

**Files:**
- Create: `package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`、`src/main.ts`、`tests/smoke.test.ts`
- Create: `.gitignore`（已存在，勿改）

**Interfaces:**
- Consumes: 无
- Produces: npm 脚本 `dev`、`build`、`preview`、`typecheck`、`test`、`test:e2e`、`sim`

- [ ] **Step 1: 写 `package.json`**

```json
{
  "name": "neon-racer",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "sim": "tsx scripts/sim.ts"
  },
  "dependencies": {
    "@fontsource/orbitron": "5.3.1",
    "phaser": "3.90.0"
  },
  "devDependencies": {
    "@playwright/test": "1.66.1",
    "tsx": "4.23.16",
    "typescript": "7.1.2",
    "vite": "8.4.5",
    "vitest": "5.1.2"
  }
}
```

- [ ] **Step 2: 安装依赖**

Run: `npm install`
Expected: 退出码 0，`node_modules/phaser/package.json` 的 version 是 `3.90.0`。

- [ ] **Step 3: 写配置文件**

`tsconfig.json`：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "types": ["vite/client"]
  },
  "include": ["src", "tests", "e2e", "scripts", "vite.config.ts", "playwright.config.ts"]
}
```

`vite.config.ts`：

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
```

`index.html`：

```html
<!doctype html>
<html lang="zh">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>NEON RACER</title>
    <style>
      html, body { margin: 0; height: 100%; background: #05010f; overflow: hidden; }
      #game { width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="game"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`src/main.ts`（计划 2 会替换）：

```ts
import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';

class PlaceholderScene extends Phaser.Scene {
  create(): void {
    this.add.text(40, 40, 'NEON RACER', { fontFamily: 'Orbitron, sans-serif', fontSize: '48px', color: '#22d3ee' });
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#05010f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [PlaceholderScene],
});
```

- [ ] **Step 4: 写冒烟测试并验证工具链**

`tests/smoke.test.ts`：

```ts
import { describe, expect, it } from 'vitest';

describe('toolchain', () => {
  it('runs tests', () => {
    expect(1 + 1).toBe(2);
  });
});
```

Run: `npm run typecheck && npm test && npm run build`
Expected: 三条命令退出码都是 0；`dist/index.html` 存在；测试输出 `1 passed`。

- [ ] **Step 5: 提交**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/main.ts tests/smoke.test.ts
git commit -m "chore: scaffold Vite + TypeScript + Phaser project"
```

---

### Task 2: 常量、类型与数学工具

**Files:**
- Create: `src/config.ts`、`src/core/types.ts`、`src/core/math.ts`
- Test: `tests/math.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `config.ts` 导出 `VIEW_W=1280`、`VIEW_H=720`、`HORIZON_Y=324`、`SEGMENT_LENGTH=5`、`ROAD_HALF_WIDTH=3.6`、`DRAW_SEGMENTS=60`、`NEAR=0.5`、`CAR_WIDTH=1.7`、`CAR_LENGTH=4.2`、`PLAYER_X_LIMIT=9`、`AI_X_LIMIT=2.6`、`MAX_SUBSTEP=1/120`、`MAX_FRAME_DT=1/20`、`FOV_BASE=60`、`FOV_NITRO=72`、`CAM_HEIGHT=3.2`、`CAM_BACK=9.0`、`OFFROAD_LIMIT=30`、`BRAKE=40`、`CENTRIFUGAL=0.085`、`STEER_RATE=2.2`
  - `types.ts` 导出 `CarSpec`、`DifficultySpec`、`InputState`、`SpriteKind`、`ScenerySprite`、`Segment`、`ThemeId`、`Track`、`DriftState`、`NitroState`、`Car`、`RaceEventType`、`RaceEvent`、`RaceOptions`、`RaceState`（定义见下）
  - `math.ts` 导出 `clamp`、`lerp`、`approach`、`damp`、`easeIn`、`easeOut`、`easeInOut`、`wrap`、`mulberry32`

- [ ] **Step 1: 写失败的测试**

`tests/math.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { approach, clamp, damp, easeInOut, mulberry32, wrap } from '../src/core/math';

describe('math', () => {
  it('clamps', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
  it('approaches without overshooting', () => {
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(9, 10, 3)).toBe(10);
    expect(approach(10, 0, 3)).toBe(7);
  });
  it('damps toward a target', () => {
    expect(damp(0, 10, 5, 1)).toBeCloseTo(10 - 10 * Math.exp(-5), 6);
    expect(damp(0, 10, 5, 0)).toBe(0);
  });
  it('eases in and out symmetrically', () => {
    expect(easeInOut(0, 10, 0)).toBe(0);
    expect(easeInOut(0, 10, 1)).toBe(10);
    expect(easeInOut(0, 10, 0.5)).toBeCloseTo(5, 6);
  });
  it('wraps negative values', () => {
    expect(wrap(-1, 10)).toBe(9);
    expect(wrap(11, 10)).toBe(1);
    expect(wrap(10, 10)).toBe(0);
  });
  it('produces reproducible random numbers in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/math.test.ts`
Expected: FAIL，提示找不到模块 `../src/core/math`。

- [ ] **Step 3: 写实现**

`src/config.ts`：

```ts
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HORIZON_Y = Math.round(VIEW_H * 0.45);

export const SEGMENT_LENGTH = 5;
export const ROAD_HALF_WIDTH = 3.6;
export const DRAW_SEGMENTS = 60;
/** Near clipping distance in metres; keeps the first segment drawable. */
export const NEAR = 0.5;

export const CAR_WIDTH = 1.7;
export const CAR_LENGTH = 4.2;
export const PLAYER_X_LIMIT = 9;
export const AI_X_LIMIT = 2.6;

export const MAX_SUBSTEP = 1 / 120;
export const MAX_FRAME_DT = 1 / 20;

export const FOV_BASE = 60;
export const FOV_NITRO = 72;
export const CAM_HEIGHT = 3.2;
export const CAM_BACK = 9.0;

export const OFFROAD_LIMIT = 30;
export const BRAKE = 40;
export const CENTRIFUGAL = 0.085;
export const STEER_RATE = 2.2;
```

`src/core/types.ts`：

```ts
export type CarId = 'balanced' | 'speed' | 'agile';
export interface CarSpec {
  id: CarId;
  topSpeed: number; // m/s
  accel: number; // m/s²
  steer: number; // steering multiplier
  nitroCap: number;
}

export type DifficultyId = 'easy' | 'normal' | 'hard';
export interface DifficultySpec {
  id: DifficultyId;
  speedFactor: number;
  aLat: number; // m/s², cornering limit used by AI
  rubber: number; // rubber-band strength 0..1
}

export interface InputState {
  steer: number; // -1..1
  throttle: boolean;
  brake: boolean;
  drift: boolean;
  nitro: boolean;
}

export type SpriteKind =
  | 'arch-start'
  | 'post'
  | 'chevron-left'
  | 'chevron-right'
  | 'palm'
  | 'lamp'
  | 'billboard'
  | 'tower'
  | 'pine'
  | 'ice';

export interface ScenerySprite {
  kind: SpriteKind;
  x: number; // metres from road centre
  w: number; // metres
  h: number; // metres
  solid: boolean;
}

export interface Segment {
  index: number;
  curve: number; // 1/m, positive bends right
  shift: number; // curve * SEGMENT_LENGTH²
  y1: number;
  y2: number;
  slope: number;
  sprites: ScenerySprite[];
  clip: number; // screen y written by the renderer each frame
}

export type ThemeId = 'sunset' | 'city' | 'aurora';

export interface Track {
  id: ThemeId;
  laps: number;
  segments: Segment[];
  length: number; // metres
  minimap: { x: number; z: number }[]; // normalised to 0..1
}

export interface DriftState {
  active: boolean;
  dir: -1 | 0 | 1;
  angle: number; // radians, positive = nose right
  charge: number; // seconds
  tier: 0 | 1 | 2 | 3;
  boostTime: number;
  boostTier: 0 | 1 | 2 | 3;
}

export interface NitroState {
  amount: number;
  active: boolean;
}

export interface Car {
  id: number;
  name: string;
  isPlayer: boolean;
  model: number; // index into CARS
  color: number; // paint index
  z: number; // total distance from the start line, metres, monotonic
  x: number; // metres from road centre
  speed: number; // m/s
  vx: number; // lateral speed, m/s
  steer: number; // smoothed steering -1..1
  lap: number; // laps completed; -1 while behind the start line
  lapStart: number; // race time at the last line crossing
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  drift: DriftState;
  nitro: NitroState;
  drafting: boolean;
}

export type RaceEventType =
  | 'countdown'
  | 'go'
  | 'collision-car'
  | 'collision-scenery'
  | 'lap'
  | 'best-lap'
  | 'final-lap'
  | 'nitro-start'
  | 'nitro-end'
  | 'drift-start'
  | 'drift-boost'
  | 'drift-lost'
  | 'near-miss'
  | 'finish';

export interface RaceEvent {
  type: RaceEventType;
  carId: number;
  value?: number;
}

export interface RaceOptions {
  track: Track;
  car: CarSpec;
  difficulty: DifficultySpec;
  seed: number;
  autopilot: boolean;
}

export interface RaceState {
  phase: 'countdown' | 'racing' | 'finished';
  countdown: number; // seconds left
  time: number; // race clock, starts at GO
  cars: Car[];
  standings: number[]; // car ids, best first
  events: RaceEvent[];
}
```

`src/core/math.ts`：

```ts
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Move v toward target by at most maxDelta. */
export const approach = (v: number, target: number, maxDelta: number): number =>
  v < target ? Math.min(v + maxDelta, target) : Math.max(v - maxDelta, target);

/** Exponential approach; rate is per second, dt in seconds. */
export const damp = (v: number, target: number, rate: number, dt: number): number =>
  target + (v - target) * Math.exp(-rate * dt);

export const easeIn = (a: number, b: number, p: number): number => a + (b - a) * p * p;
export const easeOut = (a: number, b: number, p: number): number => a + (b - a) * (1 - (1 - p) * (1 - p));
export const easeInOut = (a: number, b: number, p: number): number => a + ((b - a) * (1 - Math.cos(p * Math.PI))) / 2;

/** Modulo that stays positive for negative v. */
export const wrap = (v: number, n: number): number => ((v % n) + n) % n;

/** Small seeded PRNG so track decoration and AI are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，7 个测试通过。

- [ ] **Step 5: 提交**

```bash
git rm -q tests/smoke.test.ts
git add src/config.ts src/core/types.ts src/core/math.ts tests/math.test.ts
git commit -m "feat(core): add constants, shared types and math helpers"
```

---

### Task 3: 投影

**Files:**
- Create: `src/core/projection.ts`
- Test: `tests/projection.test.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/types.ts`、`core/math.ts`
- Produces:
  - `interface Camera { x: number; y: number; z: number; depth: number }`
  - `interface ProjectedSegment { index: number; curve: number; x1: number; y1: number; w1: number; x2: number; y2: number; w2: number; o1: number; o2: number; clip: number; visible: boolean }`（`x*`、`w*` 是屏幕像素，`o*` 是路中心相对相机视线的横向偏移，单位米）
  - `focalPx(depth: number): number`
  - `projectSegments(track: Track, cam: Camera, f: number, out: ProjectedSegment[]): ProjectedSegment[]`（由近到远填入 `out` 并返回，长度是 `min(DRAW_SEGMENTS, 段数)`）
  - `projectPoint(wx: number, wy: number, wz: number, cam: Camera, f: number): { x: number; y: number; scale: number } | null`
  - `interface RoadPoint { x: number; y: number; scale: number; clip: number; visible: boolean }`
  - `projectOnRoad(track: Track, cam: Camera, f: number, segs: ProjectedSegment[], z: number, x: number): RoadPoint | null`（站在路面 z、横向 x 处的物体的屏幕位置；在相机后面或超出绘制距离时返回 null）
  - 裁剪规则：每段记 `clip = maxy`；可见的段把 `maxy` 压到该段远端的屏幕高度（目前画出的路面最高点）

- [ ] **Step 1: 写失败的测试**

`tests/projection.test.ts`：

```ts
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

/** Flat, up a 20% ramp to a crest at z = 100 m, down a 20% ramp, flat again. */
function hillTrack(): Track {
  const height = (z: number): number => (z <= 50 ? 0 : z <= 100 ? (z - 50) * 0.2 : z <= 150 ? (150 - z) * 0.2 : 0);
  const segments: Segment[] = [];
  for (let i = 0; i < 80; i++) {
    const y1 = height(i * SEGMENT_LENGTH);
    const y2 = height((i + 1) * SEGMENT_LENGTH);
    segments.push({ index: i, curve: 0, shift: 0, y1, y2, slope: (y2 - y1) / SEGMENT_LENGTH, sprites: [], clip: 0 });
  }
  return { id: 'sunset', laps: 3, segments, length: 80 * SEGMENT_LENGTH, minimap: [] };
}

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
  it('hides the road behind a crest and never clips below the crest line', () => {
    const track = hillTrack();
    const f = focalPx(cam.depth);
    const nearCrest: Camera = { ...cam, z: 90, y: 11.2 }; // on the ramp, 10 m before the crest
    const segs = projectSegments(track, nearCrest, f, []);
    const crest = segs.find((s) => s.index === 19)!; // its far edge is the top of the hill
    expect(crest.visible).toBe(true);
    expect(crest.y2).toBeCloseTo(HORIZON_Y + ((11.2 - 10) * f) / 10, 6);
    const beyond = segs.filter((s) => s.index > 19);
    expect(beyond.some((s) => !s.visible)).toBe(true); // the downslope is hidden
    expect(beyond.some((s) => s.visible)).toBe(true); // the far plain shows above the crest
    for (const s of beyond) {
      expect(s.clip).toBeLessThanOrEqual(crest.y2 + 1e-6);
      expect(s.visible).toBe(s.y2 < s.y1 && s.y2 < s.clip);
    }
    expect(projectOnRoad(track, nearCrest, f, segs, 160, 0)!.visible).toBe(false);
  });
  it('returns null beyond the drawn distance, even on a track shorter than the draw distance', () => {
    const track = flatTrack(40);
    const f = focalPx(cam.depth);
    const segs = projectSegments(track, cam, f, []);
    expect(segs.length).toBe(40);
    expect(projectOnRoad(track, cam, f, segs, 100 + 39 * SEGMENT_LENGTH, 0)).not.toBeNull();
    expect(projectOnRoad(track, cam, f, segs, 100 + 41 * SEGMENT_LENGTH, 0)).toBeNull();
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/projection.test.ts`
Expected: FAIL，找不到模块 `../src/core/projection`。

- [ ] **Step 3: 写实现**

`src/core/projection.ts`：

```ts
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
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/projection.ts tests/projection.test.ts
git commit -m "feat(core): add road projection with arc integration and crest clipping"
```

---

### Task 4: 赛道模型与构建器

**Files:**
- Create: `src/core/track.ts`
- Test: `tests/track.test.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/types.ts`、`core/math.ts`
- Produces:
  - `type TrackDef = { id: ThemeId; laps: number; build: (b: TrackBuilder) => void }`
  - `class TrackBuilder`：`constructor(theme: ThemeId, seed?: number)`；方法 `road(enter, hold, leave, curve, hill)`、`straight(n)`、`curve(n, k)`、`hill(n, h)`、`sCurve(n, k)`、`hairpin(sign?)`、`rollers(n, h, count)`、`close(n?)`、`build(laps?: number): Track`（除 `build` 外都返回 `this`）
  - `segmentIndexAt(track, z): number`、`elevationAt(track, z): number`、`curveAt(track, z): number`、`maxCurveAhead(track, z, distance): number`

- [ ] **Step 1: 写失败的测试**

`tests/track.test.ts`：

```ts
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/track.test.ts`
Expected: FAIL，找不到模块 `../src/core/track`。

- [ ] **Step 3: 写实现**

`src/core/track.ts`：

```ts
import { ROAD_HALF_WIDTH, SEGMENT_LENGTH } from '../config';
import { easeIn, easeInOut, easeOut, mulberry32, wrap } from './math';
import type { Segment, ThemeId, SpriteKind, Track } from './types';

export type TrackDef = { id: ThemeId; laps: number; build: (b: TrackBuilder) => void };

const K = (radius: number): number => 1 / radius;

export class TrackBuilder {
  private readonly segments: Segment[] = [];
  private elevation = 0;
  private decorated = false;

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
    // The leave ramp runs to (i + 1) / leave, so the last leave segment is exactly straight and the ramp mirrors the enter ramp.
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
    if (!this.decorated) {
      this.decorate();
      this.decorated = true;
    }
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
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/track.ts tests/track.test.ts
git commit -m "feat(core): add track segments, builder, scenery and minimap"
```

---

### Task 5: 数据：赛道、主题、赛车、难度

**Files:**
- Create: `src/core/tracks.ts`、`src/core/themes.ts`、`src/core/cars.ts`、`src/core/difficulty.ts`
- Test: `tests/data.test.ts`

**Interfaces:**
- Consumes: `core/track.ts`（`TrackBuilder`、`TrackDef`）、`core/types.ts`
- Produces:
  - `TRACKS: TrackDef[]`（顺序：sunset、city、aurora）、`buildTrack(def: TrackDef): Track`
  - `interface Theme`（字段见实现）、`THEMES: Record<ThemeId, Theme>`
  - `CARS: CarSpec[]`（顺序：balanced、speed、agile）
  - `DIFFICULTIES: DifficultySpec[]`（顺序：easy、normal、hard）

- [ ] **Step 1: 写失败的测试**

`tests/data.test.ts`：

```ts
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
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/data.test.ts`
Expected: FAIL，找不到模块 `../src/core/tracks`。

- [ ] **Step 3: 写实现**

`src/core/tracks.ts`：

```ts
import { TrackBuilder, type TrackDef } from './track';
import type { Track } from './types';

const K = (radius: number): number => 1 / radius;

export const TRACKS: TrackDef[] = [
  {
    id: 'sunset',
    laps: 3,
    build: (b) => {
      b.straight(40)
        .curve(30, K(160))
        .hill(30, 6)
        .curve(40, -K(140))
        .sCurve(25, K(130))
        .hill(30, -6)
        .close();
    },
  },
  {
    id: 'city',
    laps: 3,
    build: (b) => {
      b.straight(25)
        .curve(25, K(70))
        .sCurve(20, K(64))
        .hill(25, 12)
        .curve(30, -K(64))
        .rollers(8, 3, 2) // 3 m on top of the 12 m hill: peak 15 m, the city's documented relief
        .curve(18, K(64)) // the tightest bend the city allows (radius 64 m)
        .sCurve(18, -K(64))
        .hill(25, -12)
        .close();
    },
  },
  {
    id: 'aurora',
    laps: 3,
    build: (b) => {
      b.straight(20)
        .hill(25, 18)
        .hairpin(1)
        .hill(20, -10)
        .sCurve(16, K(40))
        .curve(30, -K(45))
        .rollers(10, 6, 2) // on the lower shelf, so the rollers stay under the 30 m summit
        .hill(25, 22)
        .hairpin(-1)
        .curve(25, K(50))
        .hill(25, -30)
        .close();
    },
  },
];

export function buildTrack(def: TrackDef): Track {
  const builder = new TrackBuilder(def.id, 1000 + TRACKS.indexOf(def));
  def.build(builder);
  return builder.build(def.laps);
}
```

`src/core/themes.ts`：

```ts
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
```

`src/core/cars.ts`：

```ts
import type { CarSpec } from './types';

export const CARS: CarSpec[] = [
  { id: 'balanced', topSpeed: 285 / 3.6, accel: 13, steer: 1.0, nitroCap: 100 },
  { id: 'speed', topSpeed: 310 / 3.6, accel: 10.5, steer: 0.85, nitroCap: 85 },
  { id: 'agile', topSpeed: 262 / 3.6, accel: 16, steer: 1.15, nitroCap: 115 },
];
```

`src/core/difficulty.ts`：

```ts
import type { DifficultySpec } from './types';

export const DIFFICULTIES: DifficultySpec[] = [
  { id: 'easy', speedFactor: 0.9, aLat: 24, rubber: 1.0 },
  { id: 'normal', speedFactor: 0.95, aLat: 30, rubber: 0.6 },
  { id: 'hard', speedFactor: 1.0, aLat: 36, rubber: 0.3 },
];
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/tracks.ts src/core/themes.ts src/core/cars.ts src/core/difficulty.ts tests/data.test.ts
git commit -m "feat(core): add track, theme, car and difficulty data"
```

---

### Task 6: 氮气

**Files:**
- Create: `src/core/nitro.ts`、`tests/helpers.ts`
- Test: `tests/nitro.test.ts`

**Interfaces:**
- Consumes: `core/math.ts`（`clamp`）、`core/types.ts`
- Produces:
  - `NITRO_DRAIN = 28`、`NITRO_MIN_START = 10`
  - `addNitro(car: Car, spec: CarSpec, amount: number): void`
  - `updateNitro(car: Car, pressed: boolean, dt: number, events: RaceEvent[]): void`
  - `tests/helpers.ts`：`spec`、`idle`、`flatTrack`、`DT`、`makeCar(overrides?)`、`MemoryStorage`（内存版的 localStorage）

- [ ] **Step 1: 写测试辅助和失败的测试**

`tests/helpers.ts`：

```ts
import { CARS } from '../src/core/cars';
import { TrackBuilder } from '../src/core/track';
import type { Car, CarSpec, InputState, Track } from '../src/core/types';

export const spec: CarSpec = CARS[0];
export const idle: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };
export const flatTrack: Track = new TrackBuilder('sunset', 1).straight(400).build();
export const DT = 1 / 120;

/** In-memory stand-in for localStorage. */
export class MemoryStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

export function makeCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 0,
    name: 'YOU',
    isPlayer: true,
    model: 0,
    color: 0,
    z: 100,
    x: 0,
    speed: 0,
    vx: 0,
    steer: 0,
    lap: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    drift: { active: false, dir: 0, angle: 0, charge: 0, tier: 0, boostTime: 0, boostTier: 0 },
    nitro: { amount: 50, active: false },
    drafting: false,
    ...overrides,
  };
}
```

`tests/nitro.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { NITRO_DRAIN, NITRO_MIN_START, addNitro, updateNitro } from '../src/core/nitro';
import type { RaceEvent } from '../src/core/types';
import { DT, makeCar, spec } from './helpers';

describe('nitro', () => {
  it('starts on a press when there is enough in the tank', () => {
    const car = makeCar();
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(true);
    expect(events).toEqual([{ type: 'nitro-start', carId: 0 }]);
  });
  it('ignores a press below the minimum', () => {
    const car = makeCar({ nitro: { amount: NITRO_MIN_START - 1, active: false } });
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(false);
    expect(events).toEqual([]);
  });
  it('drains at the documented rate and stops when empty', () => {
    const car = makeCar({ nitro: { amount: 30, active: false } });
    updateNitro(car, true, DT, []);
    for (let i = 1; i < 1 / DT; i++) updateNitro(car, false, DT, []);
    expect(car.nitro.amount).toBeCloseTo(30 - NITRO_DRAIN, 1);
    const events: RaceEvent[] = [];
    for (let i = 0; i < (30 / NITRO_DRAIN + 0.1) / DT; i++) updateNitro(car, false, DT, events);
    expect(car.nitro.amount).toBe(0);
    expect(car.nitro.active).toBe(false);
    expect(events.map((e) => e.type)).toEqual(['nitro-end']);
  });
  it('stops on a second press', () => {
    const car = makeCar();
    updateNitro(car, true, DT, []);
    const events: RaceEvent[] = [];
    updateNitro(car, true, DT, events);
    expect(car.nitro.active).toBe(false);
    expect(events.map((e) => e.type)).toEqual(['nitro-end']);
  });
  it('does nothing without a press', () => {
    const car = makeCar({ nitro: { amount: 40, active: false } });
    updateNitro(car, false, DT, []);
    expect(car.nitro).toEqual({ amount: 40, active: false });
  });
  it('clamps the tank', () => {
    const car = makeCar({ nitro: { amount: spec.nitroCap - 5, active: false } });
    addNitro(car, spec, 50);
    expect(car.nitro.amount).toBe(spec.nitroCap);
    addNitro(car, spec, -500);
    expect(car.nitro.amount).toBe(0);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/nitro.test.ts`
Expected: FAIL，找不到模块 `../src/core/nitro`。

- [ ] **Step 3: 写实现**

`src/core/nitro.ts`：

```ts
import { clamp } from './math';
import type { Car, CarSpec, RaceEvent } from './types';

export const NITRO_DRAIN = 28; // per second
export const NITRO_MIN_START = 10;

export function addNitro(car: Car, spec: CarSpec, amount: number): void {
  car.nitro.amount = clamp(car.nitro.amount + amount, 0, spec.nitroCap);
}

/** `pressed` is true only on the step the key went down: it toggles the boost. */
export function updateNitro(car: Car, pressed: boolean, dt: number, events: RaceEvent[]): void {
  const n = car.nitro;
  if (pressed) {
    if (n.active) {
      n.active = false;
      events.push({ type: 'nitro-end', carId: car.id });
    } else if (n.amount >= NITRO_MIN_START) {
      n.active = true;
      events.push({ type: 'nitro-start', carId: car.id });
    }
  }
  if (n.active) {
    n.amount -= NITRO_DRAIN * dt;
    if (n.amount <= 0) {
      n.amount = 0;
      n.active = false;
      events.push({ type: 'nitro-end', carId: car.id });
    }
  }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/nitro.ts tests/helpers.ts tests/nitro.test.ts
git commit -m "feat(core): add nitro tank with toggle, drain and clamping"
```

---

### Task 7: 漂移

**Files:**
- Create: `src/core/drift.ts`
- Test: `tests/drift.test.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/math.ts`（`damp`）、`core/nitro.ts`（`addNitro`）、`core/types.ts`
- Produces:
  - `DRIFT_TIERS = [0.8, 1.8, 3.0]`、`DRIFT_BOOST_TIME = [0, 0.5, 0.9, 1.4]`、`DRIFT_NITRO = [0, 8, 16, 26]`
  - `tierFor(charge: number): 0 | 1 | 2 | 3`
  - `updateDrift(car: Car, input: InputState, spec: CarSpec, onRoad: boolean, dt: number, events: RaceEvent[]): void`
  - `cancelDrift(car: Car, events: RaceEvent[]): void`（碰撞时调用）

- [ ] **Step 1: 写失败的测试**

`tests/drift.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { ROAD_HALF_WIDTH } from '../src/config';
import { DRIFT_BOOST_TIME, DRIFT_NITRO, DRIFT_TIERS, cancelDrift, tierFor, updateDrift } from '../src/core/drift';
import type { Car, InputState, RaceEvent } from '../src/core/types';
import { DT, idle, makeCar, spec } from './helpers';

const fast = (): Car => makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
const hold = { ...idle, drift: true, steer: 1 };

function run(car: Car, input: InputState, seconds: number, events: RaceEvent[] = []): RaceEvent[] {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) updateDrift(car, input, spec, Math.abs(car.x) <= ROAD_HALF_WIDTH, DT, events);
  return events;
}

describe('drift', () => {
  it('maps charge to tiers', () => {
    expect(tierFor(0)).toBe(0);
    expect(tierFor(DRIFT_TIERS[0] - 0.01)).toBe(0);
    expect(tierFor(DRIFT_TIERS[0])).toBe(1);
    expect(tierFor(DRIFT_TIERS[1])).toBe(2);
    expect(tierFor(DRIFT_TIERS[2])).toBe(3);
  });
  it('starts when the key is held with steering at speed on the road', () => {
    const car = fast();
    const events = run(car, hold, DT);
    expect(car.drift.active).toBe(true);
    expect(car.drift.dir).toBe(1);
    expect(events.map((e) => e.type)).toEqual(['drift-start']);
  });
  it('does not start when too slow, straight or off the road', () => {
    expect(run(makeCar({ speed: spec.topSpeed * 0.3, steer: 1 }), hold, DT)).toEqual([]);
    const straight = makeCar({ speed: spec.topSpeed * 0.8, steer: 0 });
    run(straight, { ...hold, steer: 0 }, DT);
    expect(straight.drift.active).toBe(false);
    const off = makeCar({ speed: spec.topSpeed * 0.8, steer: 1, x: ROAD_HALF_WIDTH + 1 });
    run(off, hold, DT);
    expect(off.drift.active).toBe(false);
  });
  it('reads the smoothed steering, not the raw input', () => {
    const rawOnly = makeCar({ speed: spec.topSpeed * 0.8, steer: 0 });
    expect(run(rawOnly, hold, DT)).toEqual([]); // input.steer is 1, car.steer is 0
    const smoothed = makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
    const events = run(smoothed, { ...idle, drift: true }, DT); // input.steer is 0, car.steer is 1
    expect(smoothed.drift.active).toBe(true);
    expect(events.map((e) => e.type)).toEqual(['drift-start']);
  });
  it('pays its tier when the car stalls mid-drift', () => {
    const car = fast();
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(1);
    car.speed = spec.topSpeed * 0.2;
    const events = run(car, hold, DT);
    expect(events).toEqual([{ type: 'drift-boost', carId: 0, value: 1 }]);
    expect(car.drift.active).toBe(false);
  });
  it('charges through three tiers while held on the road', () => {
    const car = fast();
    run(car, hold, 0.7);
    expect(car.drift.tier).toBe(0);
    run(car, hold, 0.3);
    expect(car.drift.tier).toBe(1);
    run(car, hold, 1.0);
    expect(car.drift.tier).toBe(2);
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(3);
    expect(car.drift.active).toBe(true);
  });
  it('loses its charge off the road but keeps drifting', () => {
    const car = fast();
    run(car, hold, 1.2);
    expect(car.drift.tier).toBe(1);
    car.x = ROAD_HALF_WIDTH + 1;
    run(car, hold, 0.5);
    expect(car.drift.active).toBe(true);
    expect(car.drift.charge).toBe(0);
    expect(car.drift.tier).toBe(0);
  });
  it('turns the nose into the drift and back out with counter-steer', () => {
    const car = fast();
    run(car, hold, 2 * DT);
    expect(car.drift.angle).toBeGreaterThan(0);
    expect(car.drift.angle).toBeLessThan(0.05);
    run(car, hold, 1.5);
    expect(car.drift.angle).toBeGreaterThan(0.45);
    expect(car.drift.angle).toBeLessThanOrEqual(0.52);
    car.steer = -1;
    run(car, { ...hold, steer: -1 }, 1.5);
    expect(car.drift.active).toBe(true);
    expect(car.drift.angle).toBeLessThan(0.2);
  });
  it('rewards a released drift with a boost and nitro', () => {
    const car = fast();
    run(car, hold, 2);
    expect(car.drift.tier).toBe(2);
    const before = car.nitro.amount;
    const events = run(car, idle, DT);
    expect(car.drift.active).toBe(false);
    expect(car.drift.boostTime).toBeCloseTo(DRIFT_BOOST_TIME[2], 1);
    expect(car.drift.boostTier).toBe(2);
    expect(car.nitro.amount).toBeCloseTo(before + DRIFT_NITRO[2], 0);
    expect(events).toEqual([{ type: 'drift-boost', carId: 0, value: 2 }]);
  });
  it('gives nothing when released before the first tier', () => {
    const car = fast();
    run(car, hold, 0.3);
    const events = run(car, idle, DT);
    expect(car.drift.active).toBe(false);
    expect(car.drift.boostTime).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['drift-lost']);
  });
  it('ends when the car gets too slow, and the angle settles back', () => {
    const car = fast();
    run(car, hold, 1);
    car.speed = spec.topSpeed * 0.2;
    run(car, hold, DT);
    expect(car.drift.active).toBe(false);
    run(car, idle, 1.5);
    expect(car.drift.angle).toBeLessThan(0.01);
    expect(car.drift.dir).toBe(0);
  });
  it('cancelDrift wipes an active drift', () => {
    const car = fast();
    run(car, hold, 1.2);
    const events: RaceEvent[] = [];
    cancelDrift(car, events);
    expect(car.drift.active).toBe(false);
    expect(car.drift.charge).toBe(0);
    expect(car.drift.tier).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['drift-lost']);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/drift.test.ts`
Expected: FAIL，找不到模块 `../src/core/drift`。

- [ ] **Step 3: 写实现**

`src/core/drift.ts`：

```ts
import { ROAD_HALF_WIDTH } from '../config';
import { damp } from './math';
import { addNitro } from './nitro';
import type { Car, CarSpec, InputState, RaceEvent } from './types';

export const DRIFT_TIERS = [0.8, 1.8, 3.0];
export const DRIFT_BOOST_TIME = [0, 0.5, 0.9, 1.4];
export const DRIFT_NITRO = [0, 8, 16, 26];

export function tierFor(charge: number): 0 | 1 | 2 | 3 {
  if (charge >= DRIFT_TIERS[2]) return 3;
  if (charge >= DRIFT_TIERS[1]) return 2;
  if (charge >= DRIFT_TIERS[0]) return 1;
  return 0;
}

/**
 * Run the drift state machine for one sub-step. `onRoad` is |x| <= ROAD_HALF_WIDTH.
 * Steering is read from the smoothed `car.steer`, not `input.steer`: the caller must update
 * `car.steer` before calling. Only the drift key is read from `input`.
 */
export function updateDrift(car: Car, input: InputState, spec: CarSpec, onRoad: boolean, dt: number, events: RaceEvent[]): void {
  const d = car.drift;
  if (d.boostTime > 0) d.boostTime = Math.max(0, d.boostTime - dt);
  if (!d.active) {
    d.angle = damp(d.angle, 0, 6, dt);
    if (input.drift && onRoad && car.speed > 0.45 * spec.topSpeed && Math.abs(car.steer) > 0.3) {
      d.active = true;
      d.dir = car.steer > 0 ? 1 : -1;
      d.charge = 0;
      d.tier = 0;
      events.push({ type: 'drift-start', carId: car.id });
    }
    return;
  }
  if (!input.drift || car.speed < 0.3 * spec.topSpeed) {
    endDrift(car, spec, onRoad, events);
    return;
  }
  const safe = Math.abs(car.x) <= ROAD_HALF_WIDTH + 0.5;
  d.angle = damp(d.angle, d.dir * (0.3 + 0.22 * car.steer * d.dir), 5, dt);
  d.charge = safe ? d.charge + dt * (0.5 + 0.5 * Math.abs(car.steer)) : 0;
  d.tier = tierFor(d.charge);
}

function endDrift(car: Car, spec: CarSpec, onRoad: boolean, events: RaceEvent[]): void {
  const d = car.drift;
  d.active = false;
  d.dir = 0;
  if (onRoad && d.tier > 0) {
    d.boostTime = DRIFT_BOOST_TIME[d.tier];
    d.boostTier = d.tier;
    addNitro(car, spec, DRIFT_NITRO[d.tier]);
    events.push({ type: 'drift-boost', carId: car.id, value: d.tier });
  } else {
    events.push({ type: 'drift-lost', carId: car.id });
  }
  d.charge = 0;
  d.tier = 0;
}

/** A collision wipes the drift charge and ends the drift. */
export function cancelDrift(car: Car, events: RaceEvent[]): void {
  if (!car.drift.active) return;
  car.drift.active = false;
  car.drift.dir = 0;
  car.drift.charge = 0;
  car.drift.tier = 0;
  events.push({ type: 'drift-lost', carId: car.id });
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/drift.ts tests/drift.test.ts
git commit -m "feat(core): add drift state machine with charge tiers and exit boost"
```

---

### Task 8: 输入平滑与玩家物理

**Files:**
- Create: `src/core/input.ts`、`src/core/physics.ts`
- Test: `tests/physics.test.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/math.ts`、`core/track.ts`（`segmentIndexAt`）、`core/drift.ts`（`updateDrift`）、`core/nitro.ts`（`updateNitro`）
- Produces:
  - `smoothSteer(current: number, target: number, dt: number): number`
  - `steeringAuthority(speed: number, spec: CarSpec): number`
  - `stepPlayer(car: Car, input: InputState, track: Track, spec: CarSpec, dt: number, events: RaceEvent[], nitroPressed: boolean): void`

- [ ] **Step 1: 写失败的测试**

`tests/physics.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { OFFROAD_LIMIT, ROAD_HALF_WIDTH, SEGMENT_LENGTH } from '../src/config';
import { steeringAuthority, stepPlayer } from '../src/core/physics';
import { TrackBuilder } from '../src/core/track';
import type { Car, InputState, RaceEvent, Track } from '../src/core/types';
import { DT, flatTrack, idle, makeCar, spec } from './helpers';

const go = { ...idle, throttle: true };
const HOLD = 150 * SEGMENT_LENGTH; // inside the constant-curvature part of a curve(100, k) road

/** Step the player for a number of seconds. `each` runs after every step, e.g. to pin the car in place. */
function runPlayer(
  car: Car,
  input: InputState,
  track: Track,
  seconds: number,
  events: RaceEvent[] = [],
  each?: () => void,
): RaceEvent[] {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    stepPlayer(car, input, track, spec, DT, events, false);
    each?.();
  }
  return events;
}

describe('player physics', () => {
  it('accelerates to 95% of top speed on the flat', () => {
    const car = makeCar();
    runPlayer(car, go, flatTrack, 15);
    expect(car.speed).toBeGreaterThan(0.95 * spec.topSpeed);
    expect(car.speed).toBeLessThanOrEqual(spec.topSpeed);
  });
  it('coasts down and brakes to a stop', () => {
    const coasting = makeCar({ speed: 60 });
    runPlayer(coasting, idle, flatTrack, 3);
    expect(coasting.speed).toBeLessThan(59.4);
    expect(coasting.speed).toBeGreaterThan(50);
    const braking = makeCar({ speed: 60 });
    runPlayer(braking, { ...idle, brake: true }, flatTrack, 2);
    expect(braking.speed).toBe(0);
  });
  it('slows to the off-road limit', () => {
    const car = makeCar({ speed: 70, x: ROAD_HALF_WIDTH + 1 });
    runPlayer(car, go, flatTrack, 5);
    expect(car.speed).toBeLessThan(OFFROAD_LIMIT + 0.5);
    expect(car.speed).toBeGreaterThan(OFFROAD_LIMIT - 1);
  });
  it('is pushed outward by a curve when not steering', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.01).build();
    const a = makeCar({ speed: 60, z: HOLD });
    runPlayer(a, go, right, 1);
    expect(a.x).toBeLessThan(-0.5);
    const left = new TrackBuilder('sunset', 1).curve(100, -0.01).build();
    const b = makeCar({ speed: 60, z: HOLD });
    runPlayer(b, go, left, 1);
    expect(b.x).toBeGreaterThan(0.5);
  });
  it('can hold the gentlest track-1 curve at top speed by steering into it', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.008).build();
    const car = makeCar({ speed: spec.topSpeed, steer: 1, z: HOLD });
    runPlayer(car, { ...go, steer: 1 }, right, 4);
    expect(car.x).toBeGreaterThan(0);
    expect(car.x).toBeLessThan(ROAD_HALF_WIDTH);
  });
  it('runs faster downhill than uphill', () => {
    const up = new TrackBuilder('sunset', 1).road(20, 60, 20, 0, 12).build();
    const down = new TrackBuilder('sunset', 1).road(20, 60, 20, 0, -12).build();
    const a = makeCar({ speed: 50 });
    const b = makeCar({ speed: 50 });
    runPlayer(a, idle, up, 6); // coasting, so the slope is not masked by the taper near top speed
    runPlayer(b, idle, down, 6);
    expect(b.speed).toBeGreaterThan(a.speed + 1.5);
  });
  it('ramps steering and keeps the car inside the world', () => {
    const car = makeCar({ speed: 40 });
    stepPlayer(car, { ...go, steer: 1 }, flatTrack, spec, DT, [], false);
    expect(car.steer).toBeGreaterThan(0);
    expect(car.steer).toBeLessThan(0.1);
    car.x = 8.99;
    car.steer = 1;
    runPlayer(car, { ...go, steer: 1 }, flatTrack, 2);
    expect(car.x).toBe(9);
  });
  it('has less steering authority at top speed than at mid speed', () => {
    expect(steeringAuthority(spec.topSpeed, spec)).toBeLessThan(steeringAuthority(spec.topSpeed / 2, spec));
    expect(steeringAuthority(0, spec)).toBe(0);
  });
  it('gains a little speed in a slipstream', () => {
    const solo = makeCar({ speed: spec.topSpeed * 0.98 });
    const drafting = makeCar({ speed: spec.topSpeed * 0.98, drafting: true });
    runPlayer(solo, go, flatTrack, 10);
    runPlayer(drafting, go, flatTrack, 10);
    expect(drafting.speed).toBeGreaterThan(solo.speed + 1);
    expect(drafting.speed).toBeLessThan(spec.topSpeed * 1.1);
  });
  it('pushes the car past its normal top speed on nitro', () => {
    const car = makeCar({ speed: spec.topSpeed, nitro: { amount: spec.nitroCap, active: false } });
    stepPlayer(car, { ...go, nitro: true }, flatTrack, spec, DT, [], true);
    expect(car.nitro.active).toBe(true);
    for (let i = 0; i < 5 / DT; i++) {
      car.nitro.amount = spec.nitroCap;
      stepPlayer(car, go, flatTrack, spec, DT, [], false);
    }
    expect(car.speed).toBeGreaterThan(spec.topSpeed * 1.15);
    expect(car.speed).toBeLessThan(spec.topSpeed * 1.23);
  });
  it('builds lateral speed with inertia while drifting, then beats grip', () => {
    const car = makeCar({ speed: spec.topSpeed * 0.8, steer: 1 });
    const pin = (): void => {
      car.x = 0;
    };
    stepPlayer(car, { ...go, drift: true, steer: 1 }, flatTrack, spec, DT, [], false);
    expect(car.drift.active).toBe(true);
    expect(Math.abs(car.vx)).toBeLessThan(0.5);
    runPlayer(car, { ...go, drift: true, steer: 1 }, flatTrack, 1.5, [], pin);
    expect(car.vx).toBeGreaterThan(1.5 * steeringAuthority(car.speed, spec));
    car.steer = -1;
    runPlayer(car, { ...go, drift: true, steer: -1 }, flatTrack, 1.5, [], pin);
    expect(car.drift.active).toBe(true);
    expect(car.vx).toBeLessThan(0);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/physics.test.ts`
Expected: FAIL，找不到模块 `../src/core/physics`。

- [ ] **Step 3: 写实现**

`src/core/input.ts`：

```ts
import { approach } from './math';

/** Keys are digital, so ramp toward the target and recentre a little faster. */
export function smoothSteer(current: number, target: number, dt: number): number {
  return approach(current, target, (target === 0 ? 8 : 6) * dt);
}
```

`src/core/physics.ts`：

```ts
import { BRAKE, CENTRIFUGAL, OFFROAD_LIMIT, PLAYER_X_LIMIT, ROAD_HALF_WIDTH, STEER_RATE } from '../config';
import { updateDrift } from './drift';
import { smoothSteer } from './input';
import { clamp, damp } from './math';
import { updateNitro } from './nitro';
import { segmentIndexAt } from './track';
import type { Car, CarSpec, InputState, RaceEvent, Track } from './types';

/** Lateral speed available to the driver in m/s: zero when stopped, weaker near top speed. */
export function steeringAuthority(speed: number, spec: CarSpec): number {
  return STEER_RATE * ROAD_HALF_WIDTH * spec.steer * Math.min(1, speed / 15) * (1 - (0.45 * speed) / spec.topSpeed);
}

/** Advance the player's car by one sub-step. `nitroPressed` is true only on the step the key went down. */
export function stepPlayer(
  car: Car,
  input: InputState,
  track: Track,
  spec: CarSpec,
  dt: number,
  events: RaceEvent[],
  nitroPressed: boolean,
): void {
  car.steer = smoothSteer(car.steer, input.steer, dt);
  const onRoad = Math.abs(car.x) <= ROAD_HALF_WIDTH;
  const seg = track.segments[segmentIndexAt(track, car.z)];

  updateNitro(car, nitroPressed, dt, events);
  updateDrift(car, input, spec, onRoad, dt, events);

  const boosting = car.nitro.active;
  const driftBoost = car.drift.boostTime > 0;
  let topEff = spec.topSpeed * (boosting ? 1.22 : 1) * (driftBoost ? 1.08 : 1);
  if (!onRoad) topEff = OFFROAD_LIMIT; // off the road there is no grip to go faster
  const accel = spec.accel * (boosting ? 2.2 : 1) * (driftBoost ? 1.6 : 1);

  let dv = -6 * seg.slope;
  if (input.brake) dv -= BRAKE;
  if (input.throttle) dv += Math.max(-10, accel * (1 - Math.pow(car.speed / topEff, 3)));
  // Slipstream: less drag, added outside the top-speed taper, so the car is pulled about 7% past its top speed.
  if (car.drafting && input.throttle) dv += 3;
  else dv -= 0.2 + 0.012 * car.speed;
  if (car.drift.active) dv -= 3;
  car.speed = Math.max(0, car.speed + dv * dt);
  if (!onRoad && car.speed > OFFROAD_LIMIT) car.speed = damp(car.speed, OFFROAD_LIMIT, 3, dt);

  const auth = steeringAuthority(car.speed, spec) * (onRoad ? 1 : 0.6);
  if (car.drift.active) {
    const target = car.drift.dir * 0.35 * auth + car.steer * 1.35 * auth;
    car.vx = damp(car.vx, target, 2.5, dt);
  } else {
    car.vx = car.steer * auth;
  }
  car.x += car.vx * dt;
  car.x -= seg.curve * car.speed * car.speed * CENTRIFUGAL * dt;
  car.x = clamp(car.x, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
  car.z += car.speed * dt;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/input.ts src/core/physics.ts tests/physics.test.ts
git commit -m "feat(core): add player physics with steering, drag, slopes and off-road"
```

---

### Task 9: AI 车手

**Files:**
- Create: `src/core/ai.ts`
- Test: `tests/ai.test.ts`

**Interfaces:**
- Consumes: `config.ts`（`AI_X_LIMIT`）、`core/math.ts`、`core/track.ts`（`maxCurveAhead`、`segmentIndexAt`）、`core/types.ts`
- Produces:
  - `interface AiProfile { name: string; model: number; color: number; speedVar: number; lane: number; laneSpeed: number }`
  - `interface AiTuning { topSpeed: number; aLat: number; rubber: number }`
  - `AI_ROSTER: AiProfile[]`（5 辆）、`AUTOPILOT: AiProfile`
  - `stepAi(car: Car, profile: AiProfile, cars: Car[], track: Track, tuning: AiTuning, dt: number, playerId: number): void`（`cars[playerId]` 必须是玩家车）

- [ ] **Step 1: 写失败的测试**

`tests/ai.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { AI_ROSTER, AUTOPILOT, stepAi, type AiTuning } from '../src/core/ai';
import { AI_X_LIMIT } from '../src/config';
import { TrackBuilder } from '../src/core/track';
import type { Track } from '../src/core/types';
import { DT, makeCar, spec } from './helpers';

const tuning: AiTuning = { topSpeed: spec.topSpeed, aLat: 30, rubber: 0 };
const neutral = AI_ROSTER[2]; // lane 0
const straight = new TrackBuilder('sunset', 1).straight(400).build();

function run(car: ReturnType<typeof makeCar>, cars: ReturnType<typeof makeCar>[], track: Track, seconds: number, t: AiTuning = tuning): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) stepAi(car, neutral, cars, track, t, DT, 0);
}

describe('AI driver', () => {
  it('accelerates to its personal top speed on a straight', () => {
    const car = makeCar({ id: 1, isPlayer: false });
    run(car, [car], straight, 12);
    expect(car.speed).toBeCloseTo(spec.topSpeed * neutral.speedVar, 0);
  });
  it('slows to the cornering speed for a tight bend', () => {
    const track = new TrackBuilder('sunset', 1).straight(60).curve(60, 0.02).straight(60).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: spec.topSpeed, z: 180 * 5 });
    run(car, [car], track, 6);
    expect(car.speed).toBeCloseTo(Math.sqrt(30 / 0.02), 0);
  });
  it('stays on the road through a long hairpin', () => {
    const track = new TrackBuilder('sunset', 1).curve(100, 0.028).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: 40 });
    run(car, [car], track, 20);
    expect(Math.abs(car.x)).toBeLessThanOrEqual(AI_X_LIMIT);
  });
  it('moves to the inside of a bend', () => {
    const right = new TrackBuilder('sunset', 1).curve(100, 0.015).build();
    const car = makeCar({ id: 1, isPlayer: false, speed: 40, z: 150 * 5 });
    run(car, [car], right, 3);
    expect(car.x).toBeGreaterThan(1.5);
  });
  it('pulls out to pass a slower car ahead', () => {
    const player = makeCar({ id: 0, z: -500 });
    const slow = makeCar({ id: 2, isPlayer: false, z: 150, x: 0, speed: 30 });
    const car = makeCar({ id: 1, isPlayer: false, z: 100, x: 0, speed: 60 });
    run(car, [player, car, slow], straight, 0.7);
    expect(Math.abs(car.x)).toBeGreaterThan(1.5);
    expect(Math.abs(car.x)).toBeLessThanOrEqual(AI_X_LIMIT);
  });
  it('holds its line when the road ahead is clear', () => {
    const player = makeCar({ id: 0, z: -500 });
    const car = makeCar({ id: 1, isPlayer: false, speed: 50 });
    run(car, [player, car], straight, 3);
    expect(car.x).toBeCloseTo(0, 5);
  });
  it('eases off when far ahead of the player and pushes when far behind', () => {
    const rb: AiTuning = { topSpeed: 60, aLat: 30, rubber: 1 };
    const player = makeCar({ id: 0, z: 0 });
    const ahead = makeCar({ id: 1, isPlayer: false, z: 300, speed: 60 });
    const behind = makeCar({ id: 2, isPlayer: false, z: -300, speed: 60 });
    run(ahead, [player, ahead, behind], straight, 1, rb);
    run(behind, [player, ahead, behind], straight, 1, rb);
    expect(ahead.speed).toBeCloseTo(60 * neutral.speedVar * 0.92, 1);
    expect(behind.speed).toBeCloseTo(60 * neutral.speedVar * 1.08, 1);
    const close = makeCar({ id: 3, isPlayer: false, z: 20, speed: 60 * neutral.speedVar });
    stepAi(close, neutral, [player, close], straight, rb, DT, 0);
    expect(close.speed).toBeCloseTo(60 * neutral.speedVar, 6);
  });
  it('has five distinct opponents and a neutral autopilot', () => {
    expect(AI_ROSTER).toHaveLength(5);
    expect(new Set(AI_ROSTER.map((p) => p.color)).size).toBe(5);
    expect(new Set(AI_ROSTER.map((p) => p.name)).size).toBe(5);
    expect(AUTOPILOT.speedVar).toBe(1);
  });
});
```


- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/ai.test.ts`
Expected: FAIL，找不到模块 `../src/core/ai`。

- [ ] **Step 3: 写实现**

`src/core/ai.ts`：

```ts
import { AI_X_LIMIT, CAR_LENGTH } from '../config';
import { clamp } from './math';
import { maxCurveAhead, segmentIndexAt } from './track';
import type { Car, Track } from './types';

export interface AiProfile {
  name: string;
  model: number; // index into CARS
  color: number; // paint index
  speedVar: number; // personal top-speed multiplier
  lane: number; // preferred lane centre, metres
  laneSpeed: number; // lateral speed, m/s
}

export interface AiTuning {
  topSpeed: number; // m/s, before the personal multiplier
  aLat: number; // cornering limit, m/s²
  rubber: number; // 0 disables rubber-banding
}

export const AI_ROSTER: AiProfile[] = [
  { name: 'NOVA', model: 1, color: 3, speedVar: 1.01, lane: -2.4, laneSpeed: 5.5 },
  { name: 'BLAZE', model: 2, color: 4, speedVar: 1.0, lane: 2.4, laneSpeed: 5.0 },
  { name: 'ECHO', model: 0, color: 5, speedVar: 0.99, lane: 0, laneSpeed: 4.5 },
  { name: 'RIFT', model: 1, color: 6, speedVar: 0.985, lane: -1.2, laneSpeed: 4.0 },
  { name: 'ONYX', model: 2, color: 7, speedVar: 0.98, lane: 1.2, laneSpeed: 4.0 },
];

export const AUTOPILOT: AiProfile = { name: 'YOU', model: 0, color: 0, speedVar: 1.0, lane: 0, laneSpeed: 6 };

/** Drive one car for one sub-step: brake for bends, hold a line, pull out to pass slower cars. */
export function stepAi(
  car: Car,
  profile: AiProfile,
  cars: Car[],
  track: Track,
  tuning: AiTuning,
  dt: number,
  playerId: number,
): void {
  const ahead = 20 + 0.9 * car.speed;
  const k = maxCurveAhead(track, car.z, ahead);
  const vCorner = k > 1e-6 ? Math.sqrt(tuning.aLat / k) : Infinity;

  let factor = profile.speedVar;
  if (tuning.rubber > 0 && car.id !== playerId) {
    const gap = car.z - cars[playerId].z;
    const pull = tuning.rubber * 0.08 * clamp((Math.abs(gap) - 40) / 150, 0, 1);
    factor *= 1 - Math.sign(gap) * pull;
  }
  const curve = track.segments[segmentIndexAt(track, car.z + ahead * 0.5)].curve;
  let targetX = profile.lane + Math.sign(curve) * 1.8 * Math.min(1, Math.abs(curve) / 0.015);

  const look = 12 + 0.5 * car.speed;
  let blocker: Car | null = null;
  for (const other of cars) {
    if (other === car) continue;
    const dz = other.z - car.z;
    if (dz > 0 && dz < look && other.speed < car.speed && Math.abs(other.x - car.x) < 2) {
      if (!blocker || dz < blocker.z - car.z) blocker = other;
    }
  }
  let vLimit = Infinity;
  if (blocker) {
    // A slot is free when no car ahead within the look distance and no car alongside is near it.
    const clear = (x: number): boolean =>
      Math.abs(x) <= AI_X_LIMIT &&
      cars.every(
        (c) => c === car || c === blocker || c.z - car.z > look || c.z - car.z < -CAR_LENGTH || Math.abs(c.x - x) > 1.7,
      );
    const options = [blocker.x - 2.4, blocker.x + 2.4].filter(clear);
    if (options.length > 0) {
      targetX = options.sort((x, y) => Math.abs(x - car.x) - Math.abs(y - car.x))[0];
    } else if (blocker.z - car.z < 6 + 0.25 * car.speed) {
      vLimit = blocker.speed + 1; // boxed in: follow until a slot opens
    }
  }
  const vTarget = Math.min(tuning.topSpeed * factor, vCorner, vLimit);
  car.speed = car.speed < vTarget ? Math.min(vTarget, car.speed + 12 * dt) : Math.max(vTarget, car.speed - 30 * dt);

  // Hold the line while alongside another car: never steer back into it mid-pass.
  for (const other of cars) {
    if (other === car || Math.abs(other.z - car.z) >= CAR_LENGTH + 2 || Math.abs(other.x - car.x) >= 2.2) continue;
    targetX = other.x >= car.x ? Math.min(targetX, car.x) : Math.max(targetX, car.x);
  }
  targetX = clamp(targetX, -AI_X_LIMIT, AI_X_LIMIT);
  const move = clamp(targetX - car.x, -profile.laneSpeed * dt, profile.laneSpeed * dt);
  car.vx = move / dt;
  car.x += move;
  car.z += car.speed * dt;
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/ai.ts tests/ai.test.ts
git commit -m "feat(core): add AI driver with cornering, racing line, overtaking and rubber band"
```

---

### Task 10: 比赛

**Files:**
- Create: `src/core/race.ts`
- Test: `tests/race.test.ts`

**Interfaces:**
- Consumes: `config.ts`、`core/ai.ts`、`core/cars.ts`、`core/drift.ts`（`cancelDrift`）、`core/nitro.ts`（`addNitro`）、`core/physics.ts`（`stepPlayer`）、`core/track.ts`（`segmentIndexAt`）、`core/types.ts`
- Produces:
  - `class Race`：`constructor(opts: RaceOptions)`；`readonly state: RaceState`；`step(dt: number, input: InputState): void`；`drainEvents(): RaceEvent[]`；`get done(): boolean`；`get position(): number`（玩家的名次，从 1 开始）
  - 约定：`state.cars[i].id === i`，玩家是 `cars[0]`

- [ ] **Step 1: 写失败的测试**

`tests/race.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TrackBuilder } from '../src/core/track';
import type { InputState, RaceOptions, Track } from '../src/core/types';
import { DT, idle } from './helpers';

const short: Track = new TrackBuilder('sunset', 1).straight(20).build(2); // 300 m, two laps
const opts = (over: Partial<RaceOptions> = {}): RaceOptions => ({
  track: short,
  car: CARS[0],
  difficulty: DIFFICULTIES[1],
  seed: 1,
  autopilot: false,
  ...over,
});

function started(over: Partial<RaceOptions> = {}): Race {
  const race = new Race(opts(over));
  for (let i = 0; i < Math.ceil(3 / DT) + 1; i++) race.step(DT, idle);
  race.drainEvents();
  return race;
}

describe('Race', () => {
  it('starts on a six-car grid with the player last', () => {
    const race = new Race(opts());
    expect(race.state.cars).toHaveLength(6);
    expect(race.state.cars[0].isPlayer).toBe(true);
    expect(race.state.cars.map((c) => c.id)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(race.state.cars.map((c) => c.z)).toEqual([-31, -6, -11, -16, -21, -26]);
    expect(race.state.standings).toEqual([1, 2, 3, 4, 5, 0]);
    expect(race.position).toBe(6);
    expect(race.state.cars.every((c) => c.lap === -1)).toBe(true);
  });
  it('counts down without moving, then goes', () => {
    const race = new Race(opts());
    const z0 = race.state.cars.map((c) => c.z);
    const events = [];
    for (let i = 0; i < 3 / DT + 2; i++) {
      race.step(DT, { ...idle, throttle: true } satisfies InputState);
      events.push(...race.drainEvents());
    }
    expect(race.state.phase).toBe('racing');
    expect(race.state.time).toBeLessThan(3 * DT);
    race.state.cars.forEach((c, i) => expect(Math.abs(c.z - z0[i])).toBeLessThan(0.01)); // at most two racing steps have run
    expect(events.map((e) => e.type)).toEqual(['countdown', 'countdown', 'countdown', 'go']);
    expect(events.slice(0, 3).map((e) => e.value)).toEqual([3, 2, 1]);
  });
  it('lets an autopilot player drive and ranks cars by distance', () => {
    const race = started({ autopilot: true });
    for (let i = 0; i < 3 / DT; i++) race.step(DT, idle);
    const zs = race.state.standings.map((id) => race.state.cars[id].z);
    expect(zs).toEqual([...zs].sort((a, b) => b - a));
    expect(race.state.cars[0].z).toBeGreaterThan(20);
    expect(race.state.cars.slice(1).every((c) => c.z > -31)).toBe(true);
  });
  it('counts laps, finishes, and keeps simulating the others', () => {
    const race = started({ autopilot: true });
    const types: string[] = [];
    let guard = 0;
    while (!race.done && guard++ < 60 / DT) {
      race.step(DT, idle);
      types.push(...race.drainEvents().map((e) => e.type));
    }
    expect(race.done).toBe(true);
    expect(race.state.phase).toBe('finished');
    for (const car of race.state.cars) {
      expect(car.finished).toBe(true);
      expect(car.lapTimes).toHaveLength(2);
      expect(car.lapTimes.every((t) => t > 0)).toBe(true);
    }
    const times = race.state.standings.map((id) => race.state.cars[id].finishTime);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(types.filter((t) => t === 'finish')).toHaveLength(1);
    expect(types).toContain('lap');
    expect(types).toContain('final-lap');
  });
  it('bumps a car it drives into', () => {
    const race = started();
    const [player, rival] = race.state.cars;
    rival.z = player.z + 2;
    rival.x = player.x + 0.4;
    rival.speed = 30;
    player.speed = 50;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'collision-car')).toBe(true);
    expect(rival.x - player.x).toBeGreaterThanOrEqual(1.6);
    expect(player.speed).toBeLessThanOrEqual(rival.speed);
  });
  it('stops at a solid roadside object', () => {
    const track = new TrackBuilder('sunset', 1).straight(20).build(2);
    track.segments[10].sprites.push({ kind: 'pine', x: 5, w: 2, h: 6, solid: true });
    const race = started({ track });
    const player = race.state.cars[0];
    player.z = 50;
    player.x = 5;
    player.speed = 20;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'collision-scenery')).toBe(true);
    expect(player.speed).toBeLessThanOrEqual(8);
    expect(player.x).toBeLessThan(5 - 1.85);
  });
  it('rewards a close pass and fills nitro in a slipstream', () => {
    const race = started();
    const [player, rival] = race.state.cars;
    rival.z = player.z + 0.1;
    rival.x = player.x + 2;
    rival.speed = 40;
    player.speed = 50;
    player.z = rival.z - 0.05;
    const before = player.nitro.amount;
    race.step(DT, { ...idle, throttle: true });
    expect(race.drainEvents().some((e) => e.type === 'near-miss')).toBe(true);
    expect(player.nitro.amount).toBeGreaterThanOrEqual(before + 10);

    const race2 = started();
    const p2 = race2.state.cars[0];
    const r2 = race2.state.cars[3]; // ECHO, who keeps to the centre lane
    for (const c of race2.state.cars) if (c !== p2 && c !== r2) c.z = -500; // clear the road
    p2.x = 0;
    r2.x = 0;
    r2.z = p2.z + 12;
    r2.speed = 75;
    p2.speed = 60;
    const n0 = p2.nitro.amount;
    for (let i = 0; i < 1 / DT; i++) race2.step(DT, { ...idle, throttle: true });
    expect(p2.drafting).toBe(true);
    expect(p2.nitro.amount).toBeGreaterThan(n0 + 5);
  });
  it('fires nitro once per key press', () => {
    const race = started();
    const player = race.state.cars[0];
    player.nitro.amount = 50;
    for (let i = 0; i < 60; i++) race.step(DT, { ...idle, throttle: true, nitro: true });
    expect(race.drainEvents().filter((e) => e.type === 'nitro-start')).toHaveLength(1);
    expect(player.nitro.active).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/race.test.ts`
Expected: FAIL，找不到模块 `../src/core/race`。

- [ ] **Step 3: 写实现**

`src/core/race.ts`：

```ts
import { CAR_LENGTH, PLAYER_X_LIMIT } from '../config';
import { AI_ROSTER, AUTOPILOT, stepAi, type AiProfile, type AiTuning } from './ai';
import { CARS } from './cars';
import { cancelDrift } from './drift';
import { clamp } from './math';
import { addNitro } from './nitro';
import { stepPlayer } from './physics';
import { segmentIndexAt } from './track';
import type { Car, InputState, RaceEvent, RaceOptions, RaceState } from './types';

const COUNTDOWN = 3;
const GRID_FIRST = 6;
const GRID_GAP = 5;
const GRID_X = 1.2;
const HIT_Z = 3.8;
const HIT_X = 1.6;
const HIT_HALF_WIDTH = 0.85; // half a car, for scenery
const HIT_COOLDOWN = 0.3;

function makeCar(id: number, name: string, isPlayer: boolean, model: number, color: number, z: number, x: number): Car {
  return {
    id,
    name,
    isPlayer,
    model,
    color,
    z,
    x,
    speed: 0,
    vx: 0,
    steer: 0,
    lap: -1,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    drift: { active: false, dir: 0, angle: 0, charge: 0, tier: 0, boostTime: 0, boostTier: 0 },
    nitro: { amount: 0, active: false },
    drafting: false,
  };
}

export class Race {
  readonly state: RaceState;
  private readonly player: Car;
  private readonly ai: { car: Car; profile: AiProfile }[] = [];
  private readonly cooldown: number[] = [];
  private prevNitro = false;
  private prevPlayerZ = 0;
  private hitCooldown = 0;

  constructor(private readonly opts: RaceOptions) {
    const model = CARS.indexOf(opts.car);
    const player = makeCar(0, 'YOU', true, model, model, -(GRID_FIRST + GRID_GAP * AI_ROSTER.length), GRID_X);
    const cars: Car[] = [player];
    AI_ROSTER.forEach((profile, i) => {
      const car = makeCar(i + 1, profile.name, false, profile.model, profile.color, -(GRID_FIRST + GRID_GAP * i), i % 2 === 0 ? -GRID_X : GRID_X);
      cars.push(car);
      this.ai.push({ car, profile });
    });
    this.player = player;
    this.prevPlayerZ = player.z;
    this.state = {
      phase: 'countdown',
      countdown: COUNTDOWN,
      time: 0,
      cars,
      standings: cars.map((c) => c.id),
      events: [{ type: 'countdown', carId: 0, value: COUNTDOWN }],
    };
    this.updateStandings();
  }

  /** True once every car has completed all laps. */
  get done(): boolean {
    return this.state.cars.every((c) => c.finished);
  }

  /** Player's place, 1-based. */
  get position(): number {
    return this.state.standings.indexOf(this.player.id) + 1;
  }

  drainEvents(): RaceEvent[] {
    return this.state.events.splice(0);
  }

  step(dt: number, input: InputState): void {
    const s = this.state;
    if (s.phase === 'countdown') {
      const before = Math.ceil(s.countdown - 1e-9);
      s.countdown -= dt;
      if (s.countdown <= 1e-9) {
        s.countdown = 0;
        s.phase = 'racing';
        s.events.push({ type: 'go', carId: 0 });
      } else {
        const after = Math.ceil(s.countdown - 1e-9);
        if (after !== before && after > 0) s.events.push({ type: 'countdown', carId: 0, value: after });
      }
      this.prevNitro = input.nitro;
      return;
    }

    s.time += dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    for (let i = 0; i < this.cooldown.length; i++) this.cooldown[i] = Math.max(0, this.cooldown[i] - dt);

    const { track, car: spec, difficulty } = this.opts;
    const player = this.player;
    this.prevPlayerZ = player.z;
    const human = s.phase === 'racing' && !this.opts.autopilot;
    if (human) {
      this.updateDrafting(dt);
      stepPlayer(player, input, track, spec, dt, s.events, input.nitro && !this.prevNitro);
    } else {
      const autopilot: AiTuning = { topSpeed: spec.topSpeed, aLat: 40, rubber: 0 };
      stepAi(player, AUTOPILOT, s.cars, track, autopilot, dt, player.id);
    }
    const tuning: AiTuning = {
      topSpeed: spec.topSpeed * difficulty.speedFactor,
      aLat: difficulty.aLat,
      rubber: difficulty.rubber,
    };
    for (const { car, profile } of this.ai) stepAi(car, profile, s.cars, track, tuning, dt, player.id);

    const bumped = this.collideCars();
    if (human) this.collideScenery();
    this.updateLaps();
    if (human && !bumped) this.updateNearMiss();
    this.updateStandings();
    this.prevNitro = input.nitro;
  }

  private updateDrafting(dt: number): void {
    const p = this.player;
    p.drafting =
      p.speed > 30 &&
      this.state.cars.some((c) => !c.isPlayer && c.z - p.z > 3 && c.z - p.z < 30 && Math.abs(c.x - p.x) < 1.2);
    if (p.drafting) addNitro(p, this.opts.car, 6 * dt);
  }

  /** Separate overlapping cars; returns true when the player was involved. */
  private collideCars(): boolean {
    const cars = this.state.cars;
    let involved = false;
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dz = a.z - b.z;
        const dx = a.x - b.x;
        if (Math.abs(dz) >= HIT_Z || Math.abs(dx) >= HIT_X) continue;
        const push = (HIT_X - Math.abs(dx)) / 2 + 0.01;
        const side = dx !== 0 ? Math.sign(dx) : a.id < b.id ? -1 : 1;
        a.x += side * push;
        b.x -= side * push;
        const front = dz >= 0 ? a : b;
        const rear = dz >= 0 ? b : a;
        rear.speed = Math.max(0, Math.min(rear.speed, front.speed - 0.5));
        front.speed += 0.5;
        if (a.isPlayer || b.isPlayer) {
          involved = true;
          cancelDrift(this.player, this.state.events);
          if (this.hitCooldown <= 0) {
            this.state.events.push({ type: 'collision-car', carId: 0 });
            this.hitCooldown = HIT_COOLDOWN;
          }
        }
      }
    }
    for (const c of cars) c.x = clamp(c.x, -PLAYER_X_LIMIT, PLAYER_X_LIMIT);
    return involved;
  }

  private collideScenery(): void {
    const p = this.player;
    const segs = this.opts.track.segments;
    for (const seg of [segs[segmentIndexAt(this.opts.track, p.z)], segs[segmentIndexAt(this.opts.track, p.z + CAR_LENGTH)]]) {
      for (const sp of seg.sprites) {
        if (!sp.solid || p.speed <= 5 || Math.abs(p.x - sp.x) >= sp.w / 2 + HIT_HALF_WIDTH) continue;
        // Push back to the side the car came from; if it was dead centre, toward the road.
        const side = Math.sign(p.x - sp.x) || (sp.x > 0 ? -1 : 1);
        p.x = sp.x + side * (sp.w / 2 + HIT_HALF_WIDTH + 0.02);
        p.speed = Math.min(p.speed * 0.25, 8);
        cancelDrift(p, this.state.events);
        if (this.hitCooldown <= 0) {
          this.state.events.push({ type: 'collision-scenery', carId: 0 });
          this.hitCooldown = HIT_COOLDOWN;
        }
        return;
      }
    }
  }

  private updateLaps(): void {
    const s = this.state;
    const laps = this.opts.track.laps;
    for (const car of s.cars) {
      const lap = Math.floor(car.z / this.opts.track.length);
      if (lap <= car.lap) continue;
      car.lap = lap;
      if (lap < 1) continue; // rolling off the grid over the start line
      const lapTime = s.time - car.lapStart;
      car.lapStart = s.time;
      car.lapTimes.push(lapTime);
      if (lap >= laps && !car.finished) {
        car.finished = true;
        car.finishTime = s.time;
      }
      if (!car.isPlayer) continue;
      s.events.push({ type: 'lap', carId: 0, value: lapTime });
      if (lapTime <= Math.min(...car.lapTimes)) s.events.push({ type: 'best-lap', carId: 0, value: lapTime });
      if (laps > 1 && lap === laps - 1) s.events.push({ type: 'final-lap', carId: 0 });
      if (car.finished) {
        s.phase = 'finished';
        s.events.push({ type: 'finish', carId: 0, value: s.time });
      }
    }
  }

  private updateNearMiss(): void {
    const p = this.player;
    for (const { car } of this.ai) {
      if (this.prevPlayerZ < car.z && p.z >= car.z && Math.abs(p.x - car.x) < 2.2 && p.speed - car.speed > 3) {
        if (this.cooldown[car.id] > 0) continue;
        addNitro(p, this.opts.car, 10);
        this.cooldown[car.id] = 3;
        this.state.events.push({ type: 'near-miss', carId: car.id });
      }
    }
  }

  private updateStandings(): void {
    const cars = this.state.cars;
    this.state.standings.sort((ia, ib) => {
      const a = cars[ia];
      const b = cars[ib];
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished) return a.finishTime - b.finishTime;
      return b.z - a.z;
    });
  }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/race.ts tests/race.test.ts
git commit -m "feat(core): add race with grid, laps, standings, collisions and events"
```

---

### Task 11: 成绩纪录

**Files:**
- Create: `src/core/records.ts`
- Test: `tests/records.test.ts`

**Interfaces:**
- Consumes: 无（存储由外部注入）
- Produces:
  - `interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void }`
  - `interface BoardEntry { time: number; difficulty: number; date: string }`
  - `interface TrackRecord { bestLap: number | null; bestRace: number | null; board: BoardEntry[] }`
  - `interface SubmitResult { newBestLap: boolean; newBestRace: boolean; rank: number | null }`
  - `class Records`：`constructor(storage: Storage | null)`；`get(trackId: string): TrackRecord`；`submit(trackId: string, raceTime: number, bestLap: number, difficulty: number, date: string): SubmitResult`
  - 时间单位是秒，和 `RaceState.time` 一致；存储键是 `neon-racer.records.v1`

- [ ] **Step 1: 写失败的测试**

`tests/records.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { Records, type Storage } from '../src/core/records';
import { MemoryStorage } from './helpers';

const empty = { bestLap: null, bestRace: null, board: [] };

describe('Records', () => {
  it('starts empty', () => {
    expect(new Records(new MemoryStorage()).get('sunset')).toEqual(empty);
  });
  it('keeps the best lap and race time per track', () => {
    const r = new Records(new MemoryStorage());
    expect(r.submit('sunset', 200, 62, 1, '2026-12-23')).toEqual({ newBestLap: true, newBestRace: true, rank: 1 });
    expect(r.submit('sunset', 210, 60, 1, '2026-12-23')).toEqual({ newBestLap: true, newBestRace: false, rank: 2 });
    expect(r.submit('sunset', 190, 65, 2, '2026-12-23')).toEqual({ newBestLap: false, newBestRace: true, rank: 1 });
    expect(r.get('sunset').bestLap).toBe(60);
    expect(r.get('sunset').bestRace).toBe(190);
    expect(r.get('sunset').board.map((e) => e.time)).toEqual([190, 200, 210]);
    expect(r.get('city')).toEqual(empty);
  });
  it('keeps only the five fastest results', () => {
    const r = new Records(new MemoryStorage());
    for (const t of [300, 290, 280, 270, 260, 250, 240]) r.submit('city', t, 60, 0, 'x');
    expect(r.get('city').board.map((e) => e.time)).toEqual([240, 250, 260, 270, 280]);
    expect(r.submit('city', 400, 60, 0, 'x').rank).toBeNull();
    expect(r.submit('city', 245, 60, 0, 'x').rank).toBe(2);
    expect(r.get('city').board).toHaveLength(5);
  });
  it('persists across instances', () => {
    const storage = new MemoryStorage();
    new Records(storage).submit('aurora', 123.4, 40, 2, '2026-12-23');
    const again = new Records(storage).get('aurora');
    expect(again.bestRace).toBe(123.4);
    expect(again.board).toEqual([{ time: 123.4, difficulty: 2, date: '2026-12-23' }]);
  });
  it('survives broken, blocked or missing storage', () => {
    const broken: Storage = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const r = new Records(broken);
    expect(r.submit('sunset', 100, 30, 0, 'x').newBestRace).toBe(true);
    expect(r.get('sunset').bestRace).toBe(100);
    expect(new Records(null).get('sunset')).toEqual(empty);
    const junk = new MemoryStorage();
    junk.setItem('neon-racer.records.v1', JSON.stringify({ sunset: { bestLap: 'x', board: 'nope' } }));
    expect(new Records(junk).get('sunset')).toEqual(empty);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/records.test.ts`
Expected: FAIL，找不到模块 `../src/core/records`。

- [ ] **Step 3: 写实现**

`src/core/records.ts`：

```ts
const KEY = 'neon-racer.records.v1';
const BOARD_SIZE = 5;

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface BoardEntry {
  time: number; // seconds
  difficulty: number;
  date: string;
}

export interface TrackRecord {
  bestLap: number | null; // seconds
  bestRace: number | null; // seconds
  board: BoardEntry[]; // fastest race times, best first
}

export interface SubmitResult {
  newBestLap: boolean;
  newBestRace: boolean;
  rank: number | null; // place on the board, or null if it did not make the top five
}

const empty = (): TrackRecord => ({ bestLap: null, bestRace: null, board: [] });

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function sanitize(raw: unknown): Record<string, TrackRecord> {
  const out: Record<string, TrackRecord> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue;
    const v = value as Partial<TrackRecord>;
    const board = Array.isArray(v.board)
      ? v.board
          .filter((e): e is BoardEntry => typeof e === 'object' && e !== null && num((e as BoardEntry).time))
          .map((e) => ({ time: e.time, difficulty: num(e.difficulty) ? e.difficulty : 0, date: String(e.date ?? '') }))
      : [];
    out[id] = { bestLap: num(v.bestLap) ? v.bestLap : null, bestRace: num(v.bestRace) ? v.bestRace : null, board };
  }
  return out;
}

export class Records {
  private readonly data: Record<string, TrackRecord>;

  constructor(private readonly storage: Storage | null) {
    this.data = this.load();
  }

  get(trackId: string): TrackRecord {
    return this.data[trackId] ?? empty();
  }

  submit(trackId: string, raceTime: number, bestLap: number, difficulty: number, date: string): SubmitResult {
    const rec = this.data[trackId] ?? (this.data[trackId] = empty());
    const newBestLap = bestLap > 0 && (rec.bestLap === null || bestLap < rec.bestLap);
    if (newBestLap) rec.bestLap = bestLap;
    const newBestRace = raceTime > 0 && (rec.bestRace === null || raceTime < rec.bestRace);
    if (newBestRace) rec.bestRace = raceTime;
    let rank: number | null = null;
    if (raceTime > 0) {
      const entry: BoardEntry = { time: raceTime, difficulty, date };
      rec.board.push(entry);
      rec.board.sort((a, b) => a.time - b.time);
      rank = rec.board.indexOf(entry) + 1;
      rec.board.length = Math.min(rec.board.length, BOARD_SIZE);
      if (rank > BOARD_SIZE) rank = null;
    }
    this.save();
    return { newBestLap, newBestRace, rank };
  }

  private load(): Record<string, TrackRecord> {
    try {
      const raw = this.storage?.getItem(KEY);
      return raw ? sanitize(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  }

  private save(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage full or blocked: records stay in memory for this session.
    }
  }
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/core/records.ts tests/records.test.ts
git commit -m "feat(core): add race records with injected storage"
```

---

### Task 12: 整场无头模拟与平衡

**Files:**
- Create: `scripts/sim.ts`、`tests/sim.test.ts`

**Interfaces:**
- Consumes: `core/race.ts`、`core/tracks.ts`、`core/cars.ts`、`core/difficulty.ts`
- Produces: `npm run sim` 在终端打印每条赛道、每档难度的完赛表

- [ ] **Step 1: 写模拟脚本**

`scripts/sim.ts`：

```ts
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TRACKS, buildTrack } from '../src/core/tracks';
import type { InputState } from '../src/core/types';

const DT = 1 / 120;
const idle: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };

for (const def of TRACKS) {
  const track = buildTrack(def);
  for (const difficulty of DIFFICULTIES) {
    const race = new Race({ track, car: CARS[0], difficulty, seed: 1, autopilot: true });
    let steps = 0;
    while (!race.done && steps < 600 / DT) {
      race.step(DT, idle);
      steps++;
    }
    console.log(`\n${def.id} / ${difficulty.id}  (${(track.length / 1000).toFixed(2)} km x ${track.laps})`);
    race.state.standings.forEach((id, i) => {
      const c = race.state.cars[id];
      console.log(`${i + 1}. ${c.name.padEnd(6)} ${c.finishTime.toFixed(2)}s   best lap ${Math.min(...c.lapTimes).toFixed(2)}s`);
    });
  }
}
```

- [ ] **Step 2: 运行脚本，看清当前平衡**

Run: `npm run sim`
Expected: 打印 9 张完赛表，每张 6 行，每辆车都有完赛时间。

- [ ] **Step 3: 写整场模拟测试**

`tests/sim.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { AI_X_LIMIT, PLAYER_X_LIMIT } from '../src/config';
import { CARS } from '../src/core/cars';
import { DIFFICULTIES } from '../src/core/difficulty';
import { Race } from '../src/core/race';
import { TRACKS, buildTrack } from '../src/core/tracks';
import { DT, idle } from './helpers';

function runFull(defIndex: number, difficultyIndex: number): Race {
  const race = new Race({
    track: buildTrack(TRACKS[defIndex]),
    car: CARS[0],
    difficulty: DIFFICULTIES[difficultyIndex],
    seed: 1,
    autopilot: true,
  });
  let steps = 0;
  while (!race.done && steps < 600 / DT) {
    race.step(DT, idle);
    steps++;
  }
  return race;
}

describe('full race simulation', () => {
  TRACKS.forEach((def, ti) => {
    DIFFICULTIES.forEach((difficulty, di) => {
      it(`${def.id} on ${difficulty.id}: everyone finishes three clean laps`, () => {
        const race = runFull(ti, di);
        expect(race.done).toBe(true);
        let bad = false;
        for (const c of race.state.cars) {
          if (!Number.isFinite(c.z + c.x + c.speed) || c.speed < 0) bad = true;
          if (Math.abs(c.x) > (c.isPlayer ? PLAYER_X_LIMIT : AI_X_LIMIT)) bad = true;
          if (!c.finished || c.lapTimes.length !== 3) bad = true;
        }
        expect(bad).toBe(false);
        const times = race.state.standings.map((id) => race.state.cars[id].finishTime);
        expect(times).toEqual([...times].sort((a, b) => a - b));
      });
    });
  });

  it('is winnable: the autopilot wins on easy and reaches the podium on hard', () => {
    expect(runFull(0, 0).position).toBe(1);
    expect(runFull(0, 2).position).toBeLessThanOrEqual(3);
  });
});
```

- [ ] **Step 4: 运行测试**

Run: `npm test -- tests/sim.test.ts`
Expected: 9 场完赛测试通过。如果最后一条「winnable」失败，不要放宽断言：调整 `src/core/difficulty.ts` 的数值（困难档的 `speedFactor` 或 `rubber`），直到代驾能进前三，同时保持三档递增，并把新数值同步到设计文档 6.7 节的表里。

- [ ] **Step 5: 全量验证**

Run: `npm run typecheck && npm test && npm run build`
Expected: 三条命令退出码都是 0。

- [ ] **Step 6: 提交**

```bash
git add scripts/sim.ts tests/sim.test.ts
git commit -m "test(core): simulate full races headlessly and check balance"
```

---

计划 1 到此完成：`src/core/` 可以脱离浏览器运行，`npm run sim` 能打印完整比赛结果。计划 2 在它上面加世界渲染和比赛场景。
