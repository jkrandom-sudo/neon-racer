# NEON RACER 计划 4：冒烟测试、验收与发布

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用 Playwright 把整条流程自动化跑通，逐场景截图验收，写 README，推送到 GitHub。

**Architecture:** 冒烟测试针对生产构建（`vite build` 加 `vite preview`），通过 `?debug=1` 暴露的 `window.__neon` 读取场景和比赛状态。

**Tech Stack:** @playwright/test 1.66.1（本机 Chrome，`channel: 'chrome'`）、GitHub CLI。

## Global Constraints

- 前三份计划产出的代码不再改接口，只补调试钩子和修画面问题。
- e2e 不下载浏览器：用本机已装的 Google Chrome。
- 每个任务结束时提交。提交信息用英文，结尾加 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。
- 只有最后一个任务推送；推送前必须让用户确认。

---

### Task 25: 浏览器冒烟测试

**Files:**
- Create: `playwright.config.ts`、`e2e/smoke.spec.ts`
- Modify: `src/main.ts`、`src/game/RaceScene.ts`、`src/game/debugParams.ts`、`index.html`

**Interfaces:**
- Consumes: 计划 1 到 3 的全部成果
- Produces:
  - 调试参数 `debug=1`：`window.__neon = { game }`，比赛中再加 `{ scene, race }`
  - `npm run test:e2e`

- [ ] **Step 1: 加调试钩子**

`src/game/debugParams.ts`：`DebugParams` 加 `debug: boolean;`，返回值加 `debug: q.get('debug') === '1',`。

`src/main.ts`：`new Phaser.Game({...})` 之后加：

```ts
  if (params.debug) (window as unknown as { __neon?: unknown }).__neon = { game };
```

`src/game/RaceScene.ts`：把 `if (import.meta.env.DEV) (window as ...).__neon = { scene: this, race: this.race };` 改成：

```ts
    if (import.meta.env.DEV || params.debug) {
      const hook = (window as unknown as { __neon?: Record<string, unknown> }).__neon ?? {};
      hook.scene = this;
      hook.race = this.race;
      (window as unknown as { __neon?: Record<string, unknown> }).__neon = hook;
    }
```

`index.html`：`<title>` 下面加一行，避免浏览器请求不存在的 favicon 而报 404：

```html
    <link rel="icon" href="data:," />
```

- [ ] **Step 2: 写 Playwright 配置**

`playwright.config.ts`：

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1280, height: 720 },
    channel: 'chrome',
    headless: true,
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

- [ ] **Step 3: 写冒烟测试**

`e2e/smoke.spec.ts`：

```ts
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __neon: any; // set by ?debug=1: { game, scene?, race? }
  }
}

const activeScenes = (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__neon.game.scene.getScenes(true).map((s) => s.scene.key));

async function waitForScene(page: Page, key: string): Promise<void> {
  await expect.poll(() => activeScenes(page), { timeout: 60_000 }).toContain(key);
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

test('boots to the title menu without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1');
  await waitForScene(page, 'MenuScene');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('walks from the menu into a race and the car accelerates', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'GarageScene');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'TrackSelectScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'RaceScene');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.phase), { timeout: 10_000 }).toBe('racing');
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__neon.race.state.cars[0].speed), { timeout: 10_000 }).toBeGreaterThan(10);
  await page.keyboard.up('ArrowUp');
  expect(errors).toEqual([]);
});

test('an autopilot race reaches the results and the record is saved', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?debug=1&mute=1&track=0&autopilot=1&timescale=8&laps=1');
  await waitForScene(page, 'ResultScene');
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.records.v1') ?? '{}'));
  expect(board.sunset.board).toHaveLength(1);
  expect(board.sunset.bestLap).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await waitForScene(page, 'RaceScene');
  expect(errors).toEqual([]);
});

test('records and settings survive a reload', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&track=1&autopilot=1&timescale=8&laps=1');
  await waitForScene(page, 'ResultScene');
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  const board = await page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.records.v1') ?? '{}'));
  expect(board.city.board).toHaveLength(1);
});

test('switching language in the settings is stored', async ({ page }) => {
  await page.goto('/?debug=1&mute=1&lang=zh');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('neon-racer.settings.v1') ?? '{}').lang)).toBe('en');
  await waitForScene(page, 'MenuScene');
});

test('boots when local storage is blocked', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    });
  });
  await page.goto('/?debug=1&mute=1');
  await waitForScene(page, 'MenuScene');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'GarageScene');
  expect(errors).toEqual([]);
});
```

- [ ] **Step 4: 运行冒烟测试**

Run: `npm run test:e2e`
Expected: 6 个测试全部通过。如果有失败，按报错修代码或测试，不要删断言。

- [ ] **Step 5: 提交**

```bash
git add playwright.config.ts e2e/smoke.spec.ts src/main.ts src/game/RaceScene.ts src/game/debugParams.ts index.html
git commit -m "test(e2e): add Playwright smoke tests for the full game flow"
```

---

### Task 26: 全场景截图验收

**Files:**
- Create: `scripts/gallery.mjs`
- Modify: 验收中发现问题的文件

**Interfaces:**
- Consumes: 计划 2、3 的全部场景
- Produces: `/tmp/neon-shots/gallery/*.png`（不进仓库）

- [ ] **Step 1: 写批量截图脚本**

`scripts/gallery.mjs`：

```js
// Usage: node scripts/gallery.mjs [baseUrl] [outDir]
// Screenshots every scene and track so they can be reviewed by eye.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = process.argv[3] ?? '/tmp/neon-shots/gallery';
mkdirSync(out, { recursive: true });

const shots = [
  ['menu', '/?mute=1', 2500, ''],
  ['settings', '/?mute=1', 2500, 'ArrowDown:100,Enter:100'],
  ['howto', '/?mute=1', 2500, 'ArrowDown:100,ArrowDown:100,Enter:100'],
  ['garage', '/?mute=1', 2500, 'Enter:100,ArrowRight:100'],
  ['tracks', '/?mute=1', 2500, 'Enter:100,Enter:100'],
  ['countdown', '/?mute=1&track=1', 1200, ''],
  ['race-sunset', '/?mute=1&track=0&autopilot=1', 7000, ''],
  ['race-city', '/?mute=1&track=1&autopilot=1', 7000, ''],
  ['race-aurora', '/?mute=1&track=2&autopilot=1', 9000, ''],
  ['race-nitro', '/?mute=1&track=0&nitro=1', 3500, 'ArrowUp:3000,Shift:1200'],
  ['pause', '/?mute=1&track=0', 4500, 'ArrowUp:1500,p:100'],
  ['results', '/?mute=1&track=0&autopilot=1&timescale=8&laps=1', 14000, ''],
];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));
for (const [name, path, waitMs, keys] of shots) {
  await page.goto(base + path);
  await page.waitForTimeout(waitMs);
  for (const step of keys.split(',').filter(Boolean)) {
    const [key, ms] = step.split(':');
    await page.keyboard.down(key);
    await page.waitForTimeout(Number(ms));
    await page.keyboard.up(key);
  }
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log('shot', name);
}
console.log(JSON.stringify({ errors }));
await browser.close();
```

- [ ] **Step 2: 拍图并逐张检查**

Run（开发服务器在另一个终端运行）：`node scripts/gallery.mjs`
Expected: 打印 12 行 `shot …`，最后一行 `errors` 是空数组。

用 Read 工具逐张看图，按下面的清单检查：

| 截图 | 检查项 |
|---|---|
| `menu`、`settings`、`howto` | 标题和文字没有被裁切或互相重叠；文字在背景上看得清 |
| `garage` | 赛车图、属性条、难度列表各占一块，没有重叠 |
| `tracks` | 三张卡片都在画面内，当前卡片有边框 |
| `countdown` | 倒计时数字在画面中央，HUD 已经显示 |
| `race-sunset`、`race-city`、`race-aurora` | 路面、路边线、景物、远景都正常；玩家车和 AI 车大小合理；起伏路段没有穿帮（景物悬空、路面断开）；HUD 文字在各主题上都看得清 |
| `race-nitro` | 尾焰、速度线、青色暗角都在 |
| `pause` | 遮罩和三项菜单清晰 |
| `results` | 名次、成绩表、每圈时间、纪录提示排版整齐 |

- [ ] **Step 3: 修掉发现的问题**

把每个问题记下来，改对应的绘制或布局代码，改完重拍那一张确认。常见的修法：
- 文字被裁切或重叠：调坐标、字号或锚点。
- 景物悬空或被裁掉一半：检查 `drawScenery` 的 `y` 和 `visible` 计算。
- HUD 看不清：给文字加描边或阴影，或把底色调暗。
- 车太小或太大：调 `CAR_ANCHOR` 或相机常量。

配色和整体风格保持设计文档的三套主题不变。修完后 `npm run typecheck && npm test` 必须通过。

- [ ] **Step 4: 提交**

```bash
git add scripts/gallery.mjs
git add -u
git commit -m "fix: polish menu, HUD and world rendering after screenshot review"
```

---

### Task 27: README、最终验证与发布

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: 全部代码和测试
- Produces: GitHub 上的公开仓库

- [ ] **Step 1: 写 README**

`README.md`（中文）包含这几节：

```markdown
# NEON RACER

网页版 2.5D 伪 3D 赛车游戏：追尾视角、霓虹合成波画风，和 5 辆 AI 赛车同场跑 3 圈。
所有图形和声音都由代码生成，没有图片和音频素材。

## 功能

- 3 条赛道：落日海岸、霓虹都市、极光雪原
- 3 辆赛车：均衡型、极速型、灵巧型
- 3 档难度，AI 会过弯、超车、避让
- 漂移（三档充能）、氮气、尾流、擦身超车、碰撞
- 速度表、氮气槽、名次、圈数、计时、排名榜、小地图
- 每条赛道的最快圈和成绩榜保存在浏览器本地
- 中英文切换、音量、音乐和音效开关、辉光开关
- 程序合成的引擎声、音效和背景音乐

## 运行

需要 Node 22。

    npm install
    npm run dev        # 开发服务器，按提示打开 http://localhost:5173
    npm run build      # 构建到 dist/
    npm run preview    # 预览构建结果

## 操作

| 动作 | 按键 |
|---|---|
| 加速 | ↑ 或 W |
| 刹车 | ↓ 或 S |
| 转向 | ← → 或 A D |
| 漂移 | 空格（高速时按住并转向） |
| 氮气 | Shift 或 N |
| 暂停 | P 或 Esc |
| 菜单 | 方向键移动，Enter 确认，Esc 返回 |

## 测试

    npm test           # 单元测试（Vitest）
    npm run test:e2e   # 浏览器冒烟测试（Playwright，使用本机 Chrome）
    npm run typecheck
    npm run sim        # 无头跑完 9 场比赛并打印成绩

## 目录结构

    src/core/      纯逻辑：赛道、物理、漂移、氮气、AI、比赛、纪录（不依赖 Phaser）
    src/render/    Canvas 2D 世界渲染：背景、景物、赛车、路面、特效
    src/game/      Phaser 场景：菜单、车库、选赛道、比赛、结算、HUD
    src/audio/     程序合成的音效和音乐
    tests/         单元测试
    e2e/           冒烟测试
    docs/superpowers/  设计文档和实现计划

## 调试参数

加在网址后面，例如 `http://localhost:5173/?track=1&autopilot=1`。

| 参数 | 作用 |
|---|---|
| `track=0..2` | 跳过菜单直接进比赛 |
| `car=0..2`、`difficulty=0..2` | 指定赛车和难度 |
| `laps=N` | 圈数 |
| `autopilot=1` | 玩家车由 AI 代驾 |
| `timescale=N` | 模拟加速 N 倍 |
| `nitro=1` | 氮气槽保持满 |
| `lang=zh\|en`、`bloom=0\|1`、`mute=1` | 覆盖语言、辉光、关闭音频 |
| `debug=1` | 暴露 `window.__neon` 供测试读取状态 |

## 第三方

- [Phaser 3](https://phaser.io)（MIT）
- [Orbitron](https://fonts.google.com/specimen/Orbitron) 字体（OFL 1.1）
```

- [ ] **Step 2: 最终验证**

Run: `npm run typecheck && npm test && npm run build && npm run test:e2e`
Expected: 四条命令退出码都是 0，单元测试和 6 个冒烟测试全部通过。

- [ ] **Step 3: 提交 README**

```bash
git add README.md
git commit -m "docs: add README"
```

- [ ] **Step 4: 推送前确认**

推送是对外操作。执行下一步之前，向用户报告验证结果并取得明确同意。

- [ ] **Step 5: 建仓库并推送（用户同意后）**

```bash
gh repo create neon-racer --public --source=. --remote=origin --push
```

Expected: 输出新仓库的网址。`git status` 显示工作区干净，`git log --oneline` 的顶部是 README 提交。

- [ ] **Step 6: 收尾**

把仓库网址告诉用户。仓库里的 `.gitignore` 已经排除了 `node_modules/`、`dist/`、`.superpowers/`。
