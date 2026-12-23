# NEON RACER 计划 3：菜单流程、设置、纪录与音频

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把比赛场景接进完整的游戏流程：加载、标题菜单、设置、车库、选赛道、结算、纪录，加程序生成的音效和音乐。

**Architecture:** 每个菜单是一个 Phaser 场景，共用 `menuKit.ts`（动态背景、标题、列表）。设置和纪录通过 `services.ts` 注入的存储持久化。音频由 `audio/dsp.ts` 在采样级合成，`audioManager.ts` 用 Phaser 的声音管理器播放。

**Tech Stack:** Phaser 3.90.0（场景、`Text`、`Graphics`、`Image`、声音管理器、`postFX`）、Canvas 2D、Playwright 截图。

## Global Constraints

- 依赖计划 1 的 `src/core/` 和计划 2 的 `src/render/`、`src/game/`。不改它们的接口，只扩展。
- `src/core/` 和 `src/render/` 不得 import `phaser`。
- 场景键名固定：`BootScene`、`MenuScene`、`GarageScene`、`TrackSelectScene`、`RaceScene`、`ResultScene`。
- 界面文案走 `t(key)`。例外：品牌名 NEON RACER、LOADING、语言名（中文 / English）、单位 km/h、按键名、赛道拱门上的 START 美术字。
- 每个任务结束时提交。提交信息用英文，结尾加 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。只提交，不推送。
- 截图存到 `/tmp/neon-shots/`，不要提交进仓库。

---

### Task 19: 设置、存储与界面文案

**Files:**
- Create: `src/game/storage.ts`、`src/game/settings.ts`、`src/game/services.ts`、`src/game/menuKit.ts`
- Modify: `src/game/i18n.ts`
- Test: `tests/settings.test.ts`

**Interfaces:**
- Consumes: `core/records.ts`（`Storage`、`Records`）、`game/i18n.ts`（`Lang`、`setLang`）、`game/keyboard.ts`（`KeyMap`）
- Produces:
  - `browserStorage(): Storage | null`
  - `interface Settings { lang: Lang; volume: number; music: boolean; sfx: boolean; bloom: boolean }`
  - `class SettingsStore`：`constructor(storage: Storage | null, langOverride: Lang | null)`；`get(): Settings`；`set(patch: Partial<Settings>): void`
  - `services`：`{ settings: SettingsStore; records: Records; selection: { car: number; difficulty: number; track: number } }`；`initServices(langOverride: Lang | null): void`
  - `menuBackground(scene, themeId): (delta: number) => void`；`neonTitle(scene, x, y, text, sizePx): Phaser.GameObjects.Text`
  - `interface MenuItem { text: () => string; action: () => void; adjust?: (dir: -1 | 1) => void }`；`class MenuList`：`constructor(scene, x, y, items, onBack, gap?, fontSize?)`；`handle(keys)`；`destroy()`
  - `t(key, params?)` 支持 `{n}` 占位符

- [ ] **Step 1: 写失败的测试**

`tests/settings.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import type { Storage } from '../src/core/records';
import { SettingsStore } from '../src/game/settings';
import { MemoryStorage } from './helpers';

describe('SettingsStore', () => {
  it('uses defaults when nothing is stored', () => {
    const s = new SettingsStore(new MemoryStorage(), null).get();
    expect(s.volume).toBe(7);
    expect(s.music).toBe(true);
    expect(s.sfx).toBe(true);
    expect(s.bloom).toBe(true);
    expect(['zh', 'en']).toContain(s.lang);
  });
  it('persists changes across instances', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage, null).set({ volume: 3, music: false, bloom: false });
    const again = new SettingsStore(storage, null).get();
    expect(again.volume).toBe(3);
    expect(again.music).toBe(false);
    expect(again.bloom).toBe(false);
    expect(again.sfx).toBe(true);
  });
  it('lets the debug parameter override the stored language', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage, null).set({ lang: 'zh' });
    expect(new SettingsStore(storage, 'en').get().lang).toBe('en');
  });
  it('ignores junk in storage and survives blocked writes', () => {
    const junk = new MemoryStorage();
    junk.setItem('neon-racer.settings.v1', JSON.stringify({ volume: 99, music: 'yes', lang: 'fr' }));
    const s = new SettingsStore(junk, null).get();
    expect(s.volume).toBe(7);
    expect(s.music).toBe(true);
    expect(['zh', 'en']).toContain(s.lang);
    const blocked: Storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => new SettingsStore(blocked, null).set({ volume: 1 })).not.toThrow();
    expect(new SettingsStore(null, null).get().volume).toBe(7);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/settings.test.ts`
Expected: FAIL，找不到模块 `../src/game/settings`。

- [ ] **Step 3: 写实现**

`src/game/storage.ts`：

```ts
import type { Storage } from '../core/records';

/** localStorage when it works, otherwise null (private mode, blocked storage). */
export function browserStorage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__neon_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
```

`src/game/settings.ts`：

```ts
import type { Storage } from '../core/records';
import { getLang, setLang, type Lang } from './i18n';

export interface Settings {
  lang: Lang;
  volume: number; // 0..10
  music: boolean;
  sfx: boolean;
  bloom: boolean;
}

const KEY = 'neon-racer.settings.v1';

function sanitize(raw: unknown): Partial<Settings> {
  if (typeof raw !== 'object' || raw === null) return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  if (r.lang === 'zh' || r.lang === 'en') out.lang = r.lang;
  if (typeof r.volume === 'number' && Number.isInteger(r.volume) && r.volume >= 0 && r.volume <= 10) out.volume = r.volume;
  if (typeof r.music === 'boolean') out.music = r.music;
  if (typeof r.sfx === 'boolean') out.sfx = r.sfx;
  if (typeof r.bloom === 'boolean') out.bloom = r.bloom;
  return out;
}

export class SettingsStore {
  private data: Settings;

  constructor(
    private readonly storage: Storage | null,
    langOverride: Lang | null,
  ) {
    let stored: Partial<Settings> = {};
    try {
      const raw = storage?.getItem(KEY);
      stored = raw ? sanitize(JSON.parse(raw)) : {};
    } catch {
      stored = {};
    }
    this.data = { lang: getLang(), volume: 7, music: true, sfx: true, bloom: true, ...stored };
    if (langOverride) this.data.lang = langOverride;
    setLang(this.data.lang);
  }

  get(): Settings {
    return { ...this.data };
  }

  set(patch: Partial<Settings>): void {
    this.data = { ...this.data, ...patch };
    setLang(this.data.lang);
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage blocked: settings last for this session only.
    }
  }
}
```

`src/game/services.ts`：

```ts
import { Records } from '../core/records';
import type { Lang } from './i18n';
import { SettingsStore } from './settings';
import { browserStorage } from './storage';

/** Shared singletons, created once in BootScene. */
export const services = {
  settings: null as unknown as SettingsStore,
  records: null as unknown as Records,
  /** Last choices made in the garage and track select; remembered for the session. */
  selection: { car: 0, difficulty: 1, track: 0 },
};

export function initServices(langOverride: Lang | null): void {
  const storage = browserStorage();
  services.settings = new SettingsStore(storage, langOverride);
  services.records = new Records(storage);
}
```

`src/game/menuKit.ts`：

```ts
import Phaser from 'phaser';
import { HORIZON_Y, VIEW_H, VIEW_W } from '../config';
import { THEMES } from '../core/themes';
import type { ThemeId } from '../core/types';
import { getWorldAssets } from '../render/assets';
import { drawBackdrop } from '../render/backdrop';
import { makeCanvas } from '../render/canvas';
import type { KeyMap } from './keyboard';

export const NUM_FONT = 'Orbitron, "PingFang SC", "Microsoft YaHei", sans-serif';
export const CJK_FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

const backgrounds = new WeakMap<Phaser.Scene, Phaser.GameObjects.Image>();

/** Animated synthwave backdrop behind a menu. Call the returned function every frame with the frame delta in ms. */
export function menuBackground(scene: Phaser.Scene, themeId: ThemeId): (delta: number) => void {
  const assets = getWorldAssets(themeId);
  const theme = THEMES[themeId];
  const tex = scene.textures.exists('menu-bg')
    ? (scene.textures.get('menu-bg') as Phaser.Textures.CanvasTexture)
    : scene.textures.createCanvas('menu-bg', VIEW_W, VIEW_H);
  if (!tex) throw new Error('cannot create canvas texture');
  const ctx = tex.getContext();

  const { canvas: floor, ctx: f } = makeCanvas(VIEW_W, VIEW_H);
  f.fillStyle = theme.ground[0];
  f.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  f.strokeStyle = theme.grid;
  f.globalAlpha = 0.5;
  f.lineWidth = 1;
  f.beginPath();
  for (let i = 1; i <= 8; i++) {
    const y = HORIZON_Y + (VIEW_H - HORIZON_Y) * (i / 8) ** 2;
    f.moveTo(0, y);
    f.lineTo(VIEW_W, y);
  }
  for (let i = -4; i <= 12; i++) {
    f.moveTo(VIEW_W / 2, HORIZON_Y);
    f.lineTo(i * (VIEW_W / 4), VIEW_H);
  }
  f.stroke();

  let image = backgrounds.get(scene);
  if (!image) {
    image = scene.add.image(0, 0, 'menu-bg').setOrigin(0, 0);
    backgrounds.set(scene, image);
  }
  let offset = 0;
  return (delta: number) => {
    offset += delta * 0.03;
    drawBackdrop(ctx, assets.backdrop, offset);
    ctx.drawImage(floor, 0, 0);
    tex.refresh();
  };
}

export function neonTitle(scene: Phaser.Scene, x: number, y: number, text: string, sizePx: number): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, text, {
      fontFamily: NUM_FONT,
      fontSize: `${sizePx}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#ff2a85',
      strokeThickness: 6,
      shadow: { color: '#22d3ee', blur: 24, fill: true },
    })
    .setOrigin(0.5, 0.5);
}

export interface MenuItem {
  text: () => string;
  action: () => void;
  adjust?: (dir: -1 | 1) => void;
}

/** A keyboard- and mouse-driven vertical list. Up/Down move, Enter/Space activate, Left/Right adjust, Esc goes back. */
export class MenuList {
  private index = 0;
  private readonly texts: Phaser.GameObjects.Text[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly items: MenuItem[],
    private readonly onBack: () => void,
    gap = 54,
    fontSize = '30px',
  ) {
    items.forEach((item, i) => {
      const label = scene.add.text(x, y + i * gap, item.text(), { fontFamily: NUM_FONT, fontSize, color: '#ffffff' }).setOrigin(0.5, 0.5);
      label.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        this.index = i;
        this.refresh();
        item.action();
      });
      this.texts.push(label);
    });
    this.refresh();
  }

  handle(keys: KeyMap): void {
    const just = Phaser.Input.Keyboard.JustDown;
    const n = this.items.length;
    if (just(keys.up) || just(keys.w)) this.index = (this.index + n - 1) % n;
    if (just(keys.down) || just(keys.s)) this.index = (this.index + 1) % n;
    this.refresh();
    const item = this.items[this.index];
    if (just(keys.left) || just(keys.a)) item.adjust?.(-1);
    if (just(keys.right) || just(keys.d)) item.adjust?.(1);
    if (just(keys.enter) || just(keys.space)) item.action();
    else if (just(keys.esc)) this.onBack();
  }

  destroy(): void {
    for (const label of this.texts) label.destroy();
    this.texts.length = 0;
  }

  private refresh(): void {
    this.texts.forEach((label, i) => {
      label.setText(this.items[i].text());
      label.setColor(i === this.index ? '#22d3ee' : '#ffffff');
      label.setScale(i === this.index ? 1.12 : 1);
    });
  }
}
```

`src/game/i18n.ts` 的改动：

1. `t` 改成支持占位符：

```ts
export function t(key: StringKey, params?: Record<string, string | number>): string {
  let s: string = STRINGS[lang][key];
  if (params) for (const [k, v] of Object.entries(params)) s = s.replace(`{${k}}`, String(v));
  return s;
}
```

2. 在 `zh` 和 `en` 两个对象里各追加下面这些键（`zh` / `en`）：

```
'menu.subtitle': '霓虹赛车' / 'NEON RACING'
'menu.start': '开始' / 'START'
'menu.settings': '设置' / 'SETTINGS'
'menu.howto': '玩法说明' / 'HOW TO PLAY'
'settings.title': '设置' / 'SETTINGS'
'settings.language': '语言' / 'Language'
'settings.volume': '音量' / 'Volume'
'settings.music': '音乐' / 'Music'
'settings.sfx': '音效' / 'Sound'
'settings.bloom': '辉光' / 'Bloom'
'settings.on': '开' / 'On'
'settings.off': '关' / 'Off'
'settings.back': '返回' / 'Back'
'howto.title': '玩法说明' / 'HOW TO PLAY'
'howto.goal': '3 圈比赛，6 辆车，先冲线者胜' / '3 laps, 6 cars, first across the line wins'
'howto.drive': '↑ / W 加速    ↓ / S 刹车    ← → / A D 转向' / '↑ / W accelerate    ↓ / S brake    ← → / A D steer'
'howto.drift': '空格 漂移：高速时按住并转向，松开获得加速' / 'SPACE drift: hold while steering at speed, release for a boost'
'howto.nitro': 'Shift / N 氮气：漂移、尾流、擦身超车可充能' / 'SHIFT / N nitro: charged by drifting, slipstream and near misses'
'howto.pause': 'P / Esc 暂停' / 'P / Esc pause'
'howto.back': 'Enter / Esc 返回' / 'Enter / Esc back'
'garage.title': '选择赛车' / 'CHOOSE YOUR CAR'
'garage.balanced': '均衡型' / 'BALANCED'
'garage.speed': '极速型' / 'TOP SPEED'
'garage.agile': '灵巧型' / 'AGILE'
'garage.stat.topSpeed': '极速' / 'TOP SPEED'
'garage.stat.accel': '加速' / 'ACCEL'
'garage.stat.handling': '操控' / 'HANDLING'
'garage.stat.nitro': '氮气' / 'NITRO'
'garage.difficulty': '难度' / 'DIFFICULTY'
'garage.easy': '简单' / 'EASY'
'garage.normal': '普通' / 'NORMAL'
'garage.hard': '困难' / 'HARD'
'garage.hint': '← → 选车    ↑ ↓ 选难度    Enter 继续    Esc 返回' / '← → car    ↑ ↓ difficulty    Enter continue    Esc back'
'track.title': '选择赛道' / 'CHOOSE A TRACK'
'track.sunset': '落日海岸' / 'SUNSET COAST'
'track.city': '霓虹都市' / 'NEON CITY'
'track.aurora': '极光雪原' / 'AURORA PEAKS'
'track.desc.sunset': '长直道、缓弯，适合上手' / 'Long straights and gentle bends'
'track.desc.city': '连续 S 弯，节奏紧凑' / 'Tight S-bends and quick rhythm'
'track.desc.aurora': '发卡弯加大起伏，最难' / 'Hairpins and big hills, the hardest'
'track.laps': '圈数' / 'LAPS'
'track.length': '长度' / 'LENGTH'
'track.bestLap': '最快圈' / 'BEST LAP'
'track.bestRace': '最佳成绩' / 'BEST RACE'
'track.board': '成绩榜' / 'RESULTS'
'track.noRecord': '暂无纪录' / 'No records yet'
'track.hint': '← → 选赛道    Enter 开始    Esc 返回' / '← → track    Enter race    Esc back'
'result.title': '比赛结果' / 'RESULTS'
'result.place': '第 {n} 名' / 'PLACE {n}'
'result.driver': '车手' / 'DRIVER'
'result.time': '时间' / 'TIME'
'result.lap': '第 {n} 圈' / 'LAP {n}'
'result.bestLap': '最快圈' / 'BEST LAP'
'result.newBestLap': '新的最快圈纪录!' / 'NEW BEST LAP!'
'result.newBestRace': '新的赛道纪录!' / 'NEW TRACK RECORD!'
'result.onBoard': '进入成绩榜第 {n} 名' / 'No. {n} on the results board'
'result.dnf': '未完赛' / 'DNF'
'result.retry': '再来一局' / 'RETRY'
'result.tracks': '返回选赛道' / 'TRACKS'
'common.km': '{n} km' / '{n} km'
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test`
Expected: 退出码 0，全部测试通过。

- [ ] **Step 5: 提交**

```bash
git add src/game/storage.ts src/game/settings.ts src/game/services.ts src/game/menuKit.ts src/game/i18n.ts tests/settings.test.ts
git commit -m "feat(game): add settings store, shared services, menu kit and full UI strings"
```

---

### Task 20: 加载场景与标题菜单

**Files:**
- Create: `src/game/BootScene.ts`、`src/game/MenuScene.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: `game/services.ts`、`game/menuKit.ts`、`game/i18n.ts`、`game/keyboard.ts`、`game/debugParams.ts`、`render/assets.ts`、`core/tracks.ts`
- Produces: `BootScene`、`MenuScene`（场景键同名）

- [ ] **Step 1: 写加载场景**

`src/game/BootScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { TRACKS } from '../core/tracks';
import { getWorldAssets } from '../render/assets';
import { readDebugParams } from './debugParams';
import { NUM_FONT } from './menuKit';
import { initServices } from './services';

/** Builds every theme's art, then hands over to the menu or straight into a race. */
export class BootScene extends Phaser.Scene {
  create(): void {
    const params = readDebugParams();
    initServices(params.lang);
    const bar = this.add.graphics();
    const label = this.add.text(VIEW_W / 2, VIEW_H / 2 - 40, 'LOADING', { fontFamily: NUM_FONT, fontSize: '28px', color: '#22d3ee' }).setOrigin(0.5, 0.5);
    const draw = (p: number): void => {
      bar.clear();
      bar.fillStyle(0x1e293b, 1);
      bar.fillRect(VIEW_W / 2 - 200, VIEW_H / 2, 400, 10);
      bar.fillStyle(0xff2a85, 1);
      bar.fillRect(VIEW_W / 2 - 200, VIEW_H / 2, 400 * p, 10);
    };
    const nextFrame = (): Promise<void> => new Promise((resolve) => this.time.delayedCall(0, () => resolve()));
    void (async () => {
      draw(0);
      await nextFrame();
      const ids = TRACKS.map((t) => t.id);
      for (let i = 0; i < ids.length; i++) {
        getWorldAssets(ids[i]);
        draw((i + 1) / (ids.length + 1));
        await nextFrame();
      }
      draw(1);
      await nextFrame();
      label.destroy();
      bar.destroy();
      this.scene.start(params.track !== null ? 'RaceScene' : 'MenuScene');
    })();
  }
}
```

- [ ] **Step 2: 写标题菜单**

`src/game/MenuScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { TRACKS } from '../core/tracks';
import { t } from './i18n';
import { bindKeys, type KeyMap } from './keyboard';
import { CJK_FONT, MenuList, menuBackground, neonTitle, type MenuItem } from './menuKit';
import { services } from './services';

type Mode = 'main' | 'settings' | 'howto';

export class MenuScene extends Phaser.Scene {
  private static startMode: Mode = 'main';
  private keys!: KeyMap;
  private list: MenuList | null = null;
  private bg!: (delta: number) => void;
  private mode: Mode = 'main';
  private extras: Phaser.GameObjects.GameObject[] = [];
  private restart = false;

  create(): void {
    this.mode = MenuScene.startMode;
    MenuScene.startMode = 'main';
    this.restart = false;
    this.keys = bindKeys(this);
    this.bg = menuBackground(this, TRACKS[services.selection.track].id);
    this.show(this.mode);
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    if (this.restart) {
      this.scene.restart();
      return;
    }
    if (this.mode === 'howto') {
      const just = Phaser.Input.Keyboard.JustDown;
      if (just(this.keys.enter) || just(this.keys.space) || just(this.keys.esc)) this.show('main');
      return;
    }
    this.list?.handle(this.keys);
  }

  private show(mode: Mode): void {
    this.mode = mode;
    this.list?.destroy();
    this.list = null;
    for (const o of this.extras) o.destroy();
    this.extras = [];
    if (mode === 'main') {
      this.extras.push(neonTitle(this, VIEW_W / 2, 170, 'NEON RACER', 96));
      this.extras.push(this.add.text(VIEW_W / 2, 250, t('menu.subtitle'), { fontFamily: CJK_FONT, fontSize: '30px', color: '#ff2a85' }).setOrigin(0.5, 0.5));
      this.list = new MenuList(
        this,
        VIEW_W / 2,
        380,
        [
          { text: () => t('menu.start'), action: () => this.scene.start('GarageScene') },
          { text: () => t('menu.settings'), action: () => this.show('settings') },
          { text: () => t('menu.howto'), action: () => this.show('howto') },
        ],
        () => undefined,
      );
    } else if (mode === 'settings') {
      this.extras.push(neonTitle(this, VIEW_W / 2, 150, t('settings.title'), 64));
      const s = services.settings;
      const onOff = (on: boolean): string => (on ? t('settings.on') : t('settings.off'));
      const toggle = (key: 'music' | 'sfx' | 'bloom') => (): void => {
        s.set({ [key]: !s.get()[key] });
      };
      const items: MenuItem[] = [
        {
          text: () => `${t('settings.language')}    ◀ ${s.get().lang === 'zh' ? '中文' : 'English'} ▶`,
          action: () => this.setLang(s.get().lang === 'zh' ? 'en' : 'zh'),
          adjust: () => this.setLang(s.get().lang === 'zh' ? 'en' : 'zh'),
        },
        {
          text: () => `${t('settings.volume')}    ◀ ${s.get().volume} ▶`,
          action: () => undefined,
          adjust: (dir) => s.set({ volume: Math.min(10, Math.max(0, s.get().volume + dir)) }),
        },
        { text: () => `${t('settings.music')}    ◀ ${onOff(s.get().music)} ▶`, action: toggle('music'), adjust: toggle('music') },
        { text: () => `${t('settings.sfx')}    ◀ ${onOff(s.get().sfx)} ▶`, action: toggle('sfx'), adjust: toggle('sfx') },
        { text: () => `${t('settings.bloom')}    ◀ ${onOff(s.get().bloom)} ▶`, action: toggle('bloom'), adjust: toggle('bloom') },
        { text: () => t('settings.back'), action: () => this.show('main') },
      ];
      this.list = new MenuList(this, VIEW_W / 2, 290, items, () => this.show('main'), 58, '28px');
    } else {
      this.extras.push(neonTitle(this, VIEW_W / 2, 150, t('howto.title'), 64));
      const lines = ['howto.goal', 'howto.drive', 'howto.drift', 'howto.nitro', 'howto.pause'] as const;
      lines.forEach((key, i) => {
        this.extras.push(
          this.add.text(VIEW_W / 2, 290 + i * 56, t(key), { fontFamily: CJK_FONT, fontSize: '24px', color: '#e2e8f0' }).setOrigin(0.5, 0.5),
        );
      });
      this.extras.push(this.add.text(VIEW_W / 2, 620, t('howto.back'), { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(0.5, 0.5));
    }
  }

  /** Switching language rebuilds the scene; come back to the settings screen afterwards. */
  private setLang(lang: 'zh' | 'en'): void {
    if (services.settings.get().lang === lang) return;
    services.settings.set({ lang });
    MenuScene.startMode = 'settings';
    this.restart = true;
  }
}

```

- [ ] **Step 3: 入口注册场景**

`src/main.ts`：

```ts
import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';
import { BootScene } from './game/BootScene';
import { readDebugParams } from './game/debugParams';

const params = readDebugParams();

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
    scene: params.preview ? [] : [BootScene],
  });
}

void start();
```

（`?preview=1` 的预览入口在计划 2 之后不再需要；如果调试时还想看贴图，临时在 `scene:` 里加 `PreviewScene` 即可。）

- [ ] **Step 4: 截图检查**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/" /tmp/neon-shots/menu.png 2500
node scripts/shot.mjs "http://localhost:5173/" /tmp/neon-shots/menu-settings.png 2500 ArrowDown:100,Enter:100
node scripts/shot.mjs "http://localhost:5173/?lang=en" /tmp/neon-shots/menu-en.png 2500 ArrowDown:100,ArrowDown:100,Enter:100
```

Expected: `errors` 都是空数组。用 Read 工具看图：
- 第一张：霓虹标题、副标题、三项菜单，背景是落日海岸的动态背景加透视网格地面。
- 第二张：设置页，六项，当前项高亮。
- 第三张：英文界面下的玩法说明页。

- [ ] **Step 5: 提交**

```bash
git add src/game/BootScene.ts src/game/MenuScene.ts src/main.ts
git commit -m "feat(game): add boot scene and title menu with settings and how-to"
```

---

### Task 21: 车库与选赛道

**Files:**
- Create: `src/game/GarageScene.ts`、`src/game/TrackSelectScene.ts`

**Interfaces:**
- Consumes: `core/cars.ts`、`core/difficulty.ts`、`core/tracks.ts`、`core/records.ts`、`render/carSprites.ts`、`render/assets.ts`、`game/services.ts`、`game/menuKit.ts`、`game/i18n.ts`、`game/format.ts`
- Produces: `GarageScene`、`TrackSelectScene`（场景键同名）。选择结果写进 `services.selection`，`RaceScene` 从那里读。

- [ ] **Step 1: 写车库场景**

`src/game/GarageScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_W } from '../config';
import { CARS } from '../core/cars';
import { DIFFICULTIES } from '../core/difficulty';
import { TRACKS } from '../core/tracks';
import { getCarFrames } from '../render/carSprites';
import { t, type StringKey } from './i18n';
import { bindKeys, type KeyMap } from './keyboard';
import { CJK_FONT, NUM_FONT, menuBackground, neonTitle } from './menuKit';
import { services } from './services';

export class GarageScene extends Phaser.Scene {
  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private carImage!: Phaser.GameObjects.Image;
  private name!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private readonly diffTexts: Phaser.GameObjects.Text[] = [];
  private diffIndex = 0;

  create(): void {
    this.keys = bindKeys(this);
    this.bg = menuBackground(this, TRACKS[services.selection.track].id);
    neonTitle(this, VIEW_W / 2, 90, t('garage.title'), 56);

    CARS.forEach((_car, i) => {
      const key = `car-preview-${i}`;
      if (!this.textures.exists(key)) this.textures.addCanvas(key, getCarFrames(i, i)[4]);
    });
    this.carImage = this.add.image(360, 350, `car-preview-${services.selection.car}`).setScale(1.7);
    this.name = this.add.text(360, 500, '', { fontFamily: NUM_FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5, 0.5);
    this.bars = this.add.graphics();
    (['garage.stat.topSpeed', 'garage.stat.accel', 'garage.stat.handling', 'garage.stat.nitro'] as const).forEach((key, i) => {
      this.add.text(640, 262 + i * 44, t(key), { fontFamily: CJK_FONT, fontSize: '20px', color: '#94a3b8' }).setOrigin(1, 0.5);
    });
    this.add.text(900, 190, t('garage.difficulty'), { fontFamily: CJK_FONT, fontSize: '24px', color: '#ff2a85' }).setOrigin(0.5, 0.5);
    DIFFICULTIES.forEach((_d, i) => {
      this.diffTexts.push(this.add.text(900, 262 + i * 52, '', { fontFamily: NUM_FONT, fontSize: '28px', color: '#ffffff' }).setOrigin(0.5, 0.5));
    });
    this.add.text(VIEW_W / 2, 650, t('garage.hint'), { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(0.5, 0.5);
    this.diffIndex = services.selection.difficulty;
    this.refresh();
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    const just = Phaser.Input.Keyboard.JustDown;
    const sel = services.selection;
    const n = DIFFICULTIES.length;
    if (just(this.keys.left) || just(this.keys.a)) sel.car = (sel.car + CARS.length - 1) % CARS.length;
    if (just(this.keys.right) || just(this.keys.d)) sel.car = (sel.car + 1) % CARS.length;
    if (just(this.keys.up) || just(this.keys.w)) this.diffIndex = (this.diffIndex + n - 1) % n;
    if (just(this.keys.down) || just(this.keys.s)) this.diffIndex = (this.diffIndex + 1) % n;
    this.refresh();
    if (just(this.keys.enter) || just(this.keys.space)) {
      sel.difficulty = this.diffIndex;
      this.scene.start('TrackSelectScene');
    } else if (just(this.keys.esc)) {
      this.scene.start('MenuScene');
    }
  }

  private refresh(): void {
    const i = services.selection.car;
    const car = CARS[i];
    this.carImage.setTexture(`car-preview-${i}`);
    this.name.setText(t(`garage.${car.id}` as StringKey));
    const max = {
      topSpeed: Math.max(...CARS.map((c) => c.topSpeed)),
      accel: Math.max(...CARS.map((c) => c.accel)),
      steer: Math.max(...CARS.map((c) => c.steer)),
      nitroCap: Math.max(...CARS.map((c) => c.nitroCap)),
    };
    const values = [car.topSpeed / max.topSpeed, car.accel / max.accel, car.steer / max.steer, car.nitroCap / max.nitroCap];
    const g = this.bars;
    g.clear();
    values.forEach((v, row) => {
      const y = 250 + row * 44;
      g.fillStyle(0x1e293b, 1);
      g.fillRect(660, y, 320, 22);
      g.fillStyle(0x22d3ee, 1);
      g.fillRect(660, y, 320 * v, 22);
    });
    this.diffTexts.forEach((text, d) => {
      text.setText(t(`garage.${DIFFICULTIES[d].id}` as StringKey));
      text.setColor(d === this.diffIndex ? '#22d3ee' : '#ffffff');
      text.setScale(d === this.diffIndex ? 1.15 : 1);
    });
  }
}
```

- [ ] **Step 2: 写选赛道场景**

`src/game/TrackSelectScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_W } from '../config';
import { DIFFICULTIES } from '../core/difficulty';
import { TRACKS, buildTrack } from '../core/tracks';
import type { TrackRecord } from '../core/records';
import { getWorldAssets } from '../render/assets';
import { formatTime } from './format';
import { t, type StringKey } from './i18n';
import { bindKeys, type KeyMap } from './keyboard';
import { CJK_FONT, NUM_FONT, menuBackground, neonTitle } from './menuKit';
import { services } from './services';

const CARD_W = 380;
const CARD_Y = 380;

export class TrackSelectScene extends Phaser.Scene {
  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private index = 0;
  private readonly cards: Phaser.GameObjects.Container[] = [];
  private frame!: Phaser.GameObjects.Graphics;

  create(): void {
    this.keys = bindKeys(this);
    this.index = services.selection.track;
    this.bg = menuBackground(this, TRACKS[this.index].id);
    neonTitle(this, VIEW_W / 2, 60, t('track.title'), 52);

    TRACKS.forEach((def, i) => {
      const track = buildTrack(def);
      const rec = services.records.get(def.id);
      const thumbKey = `thumb-${def.id}`;
      if (!this.textures.exists(thumbKey)) this.textures.addCanvas(thumbKey, getWorldAssets(def.id).backdrop.sky);
      const card = this.add.container(220 + i * 420, CARD_Y);
      const thumb = this.add.image(0, -150, thumbKey).setDisplaySize(CARD_W, 214);
      const name = this.add
        .text(0, -18, t(`track.${def.id}` as StringKey), { fontFamily: NUM_FONT, fontSize: '28px', color: '#ffffff', fontStyle: 'bold' })
        .setOrigin(0.5, 0.5);
      const desc = this.add
        .text(0, 22, t(`track.desc.${def.id}` as StringKey), { fontFamily: CJK_FONT, fontSize: '17px', color: '#cbd5e1' })
        .setOrigin(0.5, 0.5);
      const info = this.add
        .text(0, 58, `${t('track.length')} ${t('common.km', { n: (track.length / 1000).toFixed(1) })}    ${t('track.laps')} ${track.laps}`, {
          fontFamily: CJK_FONT,
          fontSize: '17px',
          color: '#94a3b8',
        })
        .setOrigin(0.5, 0.5);
      const best = this.add
        .text(0, 94, `${t('track.bestLap')}  ${rec.bestLap === null ? '-:--.--' : formatTime(rec.bestLap)}`, { fontFamily: CJK_FONT, fontSize: '17px', color: '#22d3ee' })
        .setOrigin(0.5, 0.5);
      const board = this.add
        .text(0, 180, boardText(rec), { fontFamily: NUM_FONT, fontSize: '16px', color: '#e2e8f0', align: 'center', lineSpacing: 6 })
        .setOrigin(0.5, 0.5);
      card.add([thumb, name, desc, info, best, board]);
      card.setSize(CARD_W, 520);
      card.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        this.index = i;
        this.refresh();
      });
      this.cards.push(card);
    });
    this.frame = this.add.graphics();
    this.add.text(VIEW_W / 2, 680, t('track.hint'), { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(0.5, 0.5);
    this.refresh();
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    const just = Phaser.Input.Keyboard.JustDown;
    const n = TRACKS.length;
    let moved = false;
    if (just(this.keys.left) || just(this.keys.a)) {
      this.index = (this.index + n - 1) % n;
      moved = true;
    }
    if (just(this.keys.right) || just(this.keys.d)) {
      this.index = (this.index + 1) % n;
      moved = true;
    }
    if (moved) {
      this.bg = menuBackground(this, TRACKS[this.index].id);
      this.refresh();
    }
    if (just(this.keys.enter) || just(this.keys.space)) {
      services.selection.track = this.index;
      this.scene.start('RaceScene');
    } else if (just(this.keys.esc)) {
      this.scene.start('GarageScene');
    }
  }

  private refresh(): void {
    this.cards.forEach((card, i) => {
      card.setAlpha(i === this.index ? 1 : 0.55);
      card.setScale(i === this.index ? 1.04 : 0.96);
    });
    const x = 220 + this.index * 420;
    this.frame.clear();
    this.frame.lineStyle(3, 0x22d3ee, 1);
    this.frame.strokeRect(x - CARD_W / 2 - 8, CARD_Y - 272, CARD_W + 16, 544);
  }
}

function boardText(rec: TrackRecord): string {
  if (rec.board.length === 0) return t('track.noRecord');
  const head = t('track.board');
  const lines = rec.board.map((e, i) => `${i + 1}.  ${formatTime(e.time)}  ${t(`garage.${DIFFICULTIES[e.difficulty]?.id ?? 'normal'}` as StringKey)}`);
  return [head, ...lines].join('\n');
}
```

- [ ] **Step 3: 入口注册场景**

`src/main.ts` 的 `scene:` 改成 `[BootScene]`（`BootScene` 会跳到菜单或比赛）。菜单跳转用到的 `GarageScene`、`TrackSelectScene` 必须在 `main.ts` 里注册，否则 `scene.start` 找不到：

```ts
import { GarageScene } from './game/GarageScene';
import { TrackSelectScene } from './game/TrackSelectScene';
...
    scene: params.preview ? [] : [BootScene, MenuScene, GarageScene, TrackSelectScene, RaceScene],
```

（同时 import `MenuScene` 和 `RaceScene`。）

- [ ] **Step 4: 截图检查**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/" /tmp/neon-shots/garage.png 2500 Enter:100,ArrowRight:100,Shift:400
node scripts/shot.mjs "http://localhost:5173/" /tmp/neon-shots/tracks.png 2500 Enter:100,Shift:300,Enter:100,Shift:400
```

Expected: `errors` 都是空数组。用 Read 工具看图：
- 车库：左侧是放大的赛车图和名称，中间四条属性条，右侧三档难度，当前难度高亮。
- 选赛道：三张卡片，各有主题缩略图、名称、描述、长度、圈数、最快圈和成绩榜；当前卡片有青色边框，背景换成对应主题。

- [ ] **Step 5: 提交**

```bash
git add src/game/GarageScene.ts src/game/TrackSelectScene.ts src/main.ts
git commit -m "feat(game): add garage and track select scenes"
```

---

### Task 22: 结算与纪录

**Files:**
- Create: `src/game/ResultScene.ts`
- Modify: `src/game/RaceScene.ts`、`src/main.ts`

**Interfaces:**
- Consumes: `core/records.ts`（`SubmitResult`）、`game/services.ts`、`game/menuKit.ts`、`game/i18n.ts`、`game/format.ts`
- Produces:
  - `interface ResultData { trackIndex: number; carIndex: number; difficultyIndex: number; position: number; rows: { name: string; isPlayer: boolean; time: number | null }[]; lapTimes: number[]; bestLap: number; record: SubmitResult }`
  - `ResultScene`（场景键同名），接收 `ResultData`
  - `RaceScene` 冲线 2.5 秒后写入纪录并进入 `ResultScene`；没有调试参数时从 `services.selection` 读取赛道、赛车、难度

- [ ] **Step 1: 写结算场景**

`src/game/ResultScene.ts`：

```ts
import Phaser from 'phaser';
import { VIEW_W } from '../config';
import type { SubmitResult } from '../core/records';
import { TRACKS } from '../core/tracks';
import { formatTime } from './format';
import { t } from './i18n';
import { bindKeys, type KeyMap } from './keyboard';
import { CJK_FONT, MenuList, NUM_FONT, menuBackground, neonTitle } from './menuKit';

export interface ResultData {
  trackIndex: number;
  carIndex: number;
  difficultyIndex: number;
  position: number;
  rows: { name: string; isPlayer: boolean; time: number | null }[];
  lapTimes: number[];
  bestLap: number;
  record: SubmitResult;
}

export class ResultScene extends Phaser.Scene {
  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private list!: MenuList;

  create(data: ResultData): void {
    this.keys = bindKeys(this);
    this.bg = menuBackground(this, TRACKS[data.trackIndex].id);
    neonTitle(this, VIEW_W / 2, 70, t('result.title'), 52);
    this.add
      .text(VIEW_W / 2, 146, t('result.place', { n: data.position }), {
        fontFamily: NUM_FONT,
        fontSize: '44px',
        color: data.position === 1 ? '#fde047' : '#22d3ee',
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0.5);

    const left = 300;
    const cols = [0, 150, 330];
    ['#', t('result.driver'), t('result.time')].forEach((label, i) => {
      this.add.text(left + cols[i], 210, label, { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(i === 0 ? 0 : 0.5, 0.5);
    });
    data.rows.forEach((row, i) => {
      const y = 246 + i * 34;
      const colour = row.isPlayer ? '#22d3ee' : '#e2e8f0';
      this.add.text(left + cols[0], y, String(i + 1), { fontFamily: NUM_FONT, fontSize: '22px', color: colour }).setOrigin(0, 0.5);
      this.add.text(left + cols[1], y, row.name, { fontFamily: NUM_FONT, fontSize: '22px', color: colour }).setOrigin(0.5, 0.5);
      this.add
        .text(left + cols[2], y, row.time === null ? t('result.dnf') : formatTime(row.time), { fontFamily: NUM_FONT, fontSize: '22px', color: colour })
        .setOrigin(0.5, 0.5);
    });

    const right = 900;
    this.add.text(right, 210, `${t('result.bestLap')}  ${formatTime(data.bestLap)}`, { fontFamily: CJK_FONT, fontSize: '22px', color: '#ffffff' }).setOrigin(0.5, 0.5);
    data.lapTimes.forEach((time, i) => {
      this.add.text(right, 250 + i * 32, `${t('result.lap', { n: i + 1 })}  ${formatTime(time)}`, { fontFamily: NUM_FONT, fontSize: '20px', color: '#cbd5e1' }).setOrigin(0.5, 0.5);
    });
    const flags: string[] = [];
    if (data.record.newBestRace) flags.push(t('result.newBestRace'));
    if (data.record.newBestLap) flags.push(t('result.newBestLap'));
    if (data.record.rank !== null) flags.push(t('result.onBoard', { n: data.record.rank }));
    flags.forEach((line, i) => {
      this.add.text(right, 370 + i * 34, line, { fontFamily: CJK_FONT, fontSize: '20px', color: '#fde047' }).setOrigin(0.5, 0.5);
    });

    this.list = new MenuList(
      this,
      VIEW_W / 2,
      560,
      [
        { text: () => t('result.retry'), action: () => this.scene.start('RaceScene') },
        { text: () => t('result.tracks'), action: () => this.scene.start('TrackSelectScene') },
      ],
      () => this.scene.start('TrackSelectScene'),
      52,
      '28px',
    );
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    this.list.handle(this.keys);
  }
}
```


- [ ] **Step 2: 比赛场景写入纪录并跳转**

`src/game/RaceScene.ts`：

1. 顶部加 `import type { SubmitResult } from '../core/records';`、`import { services } from './services';`、`import type { ResultData } from './ResultScene';`
2. 类里加字段：

```ts
  private finishTimer = -1;
  private trackIndex = 0;
  private carIndex = 0;
  private difficultyIndex = 0;
```

3. `create()` 里，取参数那段改成（没有调试参数时用菜单里的选择）：

```ts
    this.trackIndex = clamp(params.track ?? services.selection.track, 0, TRACKS.length - 1);
    this.carIndex = clamp(params.car ?? services.selection.car, 0, CARS.length - 1);
    this.difficultyIndex = clamp(params.difficulty ?? services.selection.difficulty, 0, DIFFICULTIES.length - 1);
    const def = TRACKS[this.trackIndex];
    this.track = buildTrack(def);
    if (params.laps !== null) this.track.laps = clamp(params.laps, 1, 9);
    this.spec = CARS[this.carIndex];
    this.race = new Race({
      track: this.track,
      car: this.spec,
      difficulty: DIFFICULTIES[this.difficultyIndex],
      seed: 1,
      autopilot: params.autopilot,
    });
```

（`params.car` 和 `params.difficulty` 在 `debugParams.ts` 里是 `number`（默认 0 和 1），所以要支持菜单选择，把它们改成 `number | null`，默认值改成 `null`：`car: int('car'), difficulty: int('difficulty')`。）

4. 事件处理的 `case 'finish':` 改成：

```ts
        case 'finish':
          this.hud.flash(t('msg.finish'), '#ffffff');
          this.finishTimer = 2.5;
          break;
```

5. `update()` 里，在 `this.hud.update(...)` 之后加：

```ts
    if (this.finishTimer > 0) {
      this.finishTimer -= delta / 1000;
      if (this.finishTimer <= 0) this.showResults();
    }
```

6. 类里加方法：

```ts
  private showResults(): void {
    const s = this.race.state;
    const p = this.player;
    const bestLap = Math.min(...p.lapTimes);
    const record: SubmitResult = services.records.submit(
      this.track.id,
      p.finishTime,
      bestLap,
      this.difficultyIndex,
      new Date().toISOString().slice(0, 10),
    );
    const data: ResultData = {
      trackIndex: this.trackIndex,
      carIndex: this.carIndex,
      difficultyIndex: this.difficultyIndex,
      position: this.race.position,
      rows: s.standings.map((id) => ({
        name: s.cars[id].name,
        isPlayer: s.cars[id].isPlayer,
        time: s.cars[id].finished ? s.cars[id].finishTime : null,
      })),
      lapTimes: p.lapTimes,
      bestLap,
      record,
    };
    this.scene.start('ResultScene', data);
  }
```

7. `src/main.ts` 注册 `ResultScene`。

- [ ] **Step 3: 验证整条流程和纪录持久化**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/?track=0&autopilot=1&timescale=8&laps=1&mute=1" /tmp/neon-shots/result.png 14000
node scripts/shot.mjs "http://localhost:5173/?track=0&autopilot=1&timescale=8&laps=1&mute=1" /tmp/neon-shots/tracks-after.png 14000 Enter:100,Shift:300,Enter:100,Shift:500
```

Expected: `errors` 都是空数组。用 Read 工具看图：
- 第一张：结算页，有名次、6 行成绩表、每圈时间、纪录提示和两项菜单。
- 第二张：选赛道页，赛道卡片上显示出刚才那场的最快圈和成绩榜。

- [ ] **Step 4: 提交**

```bash
git add src/game/ResultScene.ts src/game/RaceScene.ts src/game/debugParams.ts src/main.ts
git commit -m "feat(game): add results scene and persist race records"
```

---

### Task 23: 音频

**Files:**
- Create: `src/audio/dsp.ts`、`src/audio/soundBank.ts`、`src/audio/audio.ts`
- Modify: `src/game/BootScene.ts`、`src/game/RaceScene.ts`、`src/game/MenuScene.ts`、`src/game/menuKit.ts`
- Test: `tests/audio.test.ts`

**Interfaces:**
- Consumes: `core/math.ts`（`mulberry32`）、`game/services.ts`、Phaser 声音管理器
- Produces:
  - `src/audio/dsp.ts`：`Wave`、`Note`、`renderNotes`、`renderNoise`、`mixInto`、`lowpass`、`highpass`、`normalize`、`makeLoop`
  - `src/audio/soundBank.ts`：`SoundId`、`SoundBank`、`buildSoundBank(sampleRate): Record<SoundId, SoundBank>`
  - `src/audio/audio.ts`：`initAudio(scene, muted)`、`playSfx(id, volume?)`、`setLoop(id, level, rate?)`、`startMusic()`、`stopMusic()`、`refreshVolumes()`、`stopLoops()`、`pauseAudio()`、`resumeAudio()`

- [ ] **Step 1: 写失败的测试**

`tests/audio.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { makeLoop, normalize, renderNotes } from '../src/audio/dsp';
import { buildSoundBank, type SoundId } from '../src/audio/soundBank';

const RATE = 22050;

function peak(buf: Float32Array): number {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  return max;
}

describe('sound bank', () => {
  const bank = buildSoundBank(RATE);
  const ids = Object.keys(bank) as SoundId[];

  it('has every sound, finite and audible but not clipping', () => {
    expect(ids).toEqual(expect.arrayContaining(['engine', 'skid', 'nitro', 'music', 'beep', 'go', 'hit', 'boost', 'whoosh', 'lap', 'finish', 'move', 'select', 'back']));
    for (const id of ids) {
      for (const ch of bank[id].channels) {
        expect(ch.length).toBeGreaterThan(0);
        expect(ch.every((v) => Number.isFinite(v))).toBe(true);
        expect(peak(ch)).toBeGreaterThan(0.05);
        expect(peak(ch)).toBeLessThanOrEqual(1);
      }
    }
  });
  it('marks loops and one-shots correctly', () => {
    expect(bank.engine.loop).toBe(true);
    expect(bank.skid.loop).toBe(true);
    expect(bank.nitro.loop).toBe(true);
    expect(bank.music.loop).toBe(true);
    expect(bank.beep.loop).toBe(false);
    expect(bank.hit.loop).toBe(false);
  });
  it('makes an engine loop of exactly one second that joins without a click', () => {
    const e = bank.engine.channels[0];
    expect(e.length).toBe(RATE);
    expect(Math.abs(e[0] - e[e.length - 1])).toBeLessThan(0.2);
  });
  it('makes eight bars of stereo music at 110 bpm', () => {
    expect(bank.music.channels).toHaveLength(2);
    expect(bank.music.channels[0].length).toBe(Math.floor(8 * 4 * (60 / 110) * RATE));
    expect(bank.music.channels[0]).not.toBe(bank.music.channels[1]);
  });
  it('is deterministic', () => {
    expect(buildSoundBank(RATE).hit.channels[0][10]).toBe(bank.hit.channels[0][10]);
  });
});

describe('dsp', () => {
  it('renders a note at the right pitch and length', () => {
    const buf = renderNotes([{ t: 0, dur: 0.5, freq: 100, gain: 1, wave: 'sine' }], 1000, 0.5);
    expect(buf.length).toBe(500);
    expect(buf[25]).toBeCloseTo(Math.sin(2 * Math.PI * 100 * 0.025), 2);
    expect(buf[499]).toBeCloseTo(0, 5);
  });
  it('normalises to the requested peak', () => {
    expect(peak(normalize(new Float32Array([2, -4, 1]), 0.8))).toBeCloseTo(0.8, 6);
  });
  it('fades a loop so its end flows into its start', () => {
    const ramp = new Float32Array(100).map((_v, i) => i);
    const loop = makeLoop(ramp, 10);
    expect(loop.length).toBe(90);
    expect(loop[0]).toBeCloseTo(90, 6);
    expect(loop[9]).toBeCloseTo(9, 6);
    expect(loop[89]).toBe(89);
  });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `npm test -- tests/audio.test.ts`
Expected: FAIL，找不到模块 `../src/audio/soundBank`。

- [ ] **Step 3: 写合成与音效库**

`src/audio/dsp.ts`：

```ts
import { mulberry32 } from '../core/math';

export type Wave = 'sine' | 'saw' | 'square' | 'tri';

export interface Note {
  t: number; // start, seconds
  dur: number; // seconds
  freq: number;
  gain: number;
  wave: Wave;
}

const TAU = Math.PI * 2;

function sample(wave: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(TAU * p);
    case 'saw':
      return 2 * p - 1;
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'tri':
      return 1 - 4 * Math.abs(p - 0.5);
  }
}

/** Mix notes into a mono buffer with short attack and release envelopes. */
export function renderNotes(notes: Note[], sampleRate: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  const attackSamples = 0.004 * sampleRate;
  const releaseSamples = 0.03 * sampleRate;
  for (const n of notes) {
    const start = Math.floor(n.t * sampleRate);
    const count = Math.min(out.length - start, Math.floor(n.dur * sampleRate));
    let phase = 0;
    for (let i = 0; i < count; i++) {
      // Sample i sits at time i / sampleRate, so the phase is stepped after writing it.
      const env = Math.min(1, i / attackSamples) * Math.min(1, (count - 1 - i) / releaseSamples);
      out[start + i] += sample(n.wave, phase) * n.gain * Math.max(0, env);
      phase += n.freq / sampleRate;
    }
  }
  return out;
}

/** White noise with an exponential decay, for drums and hits. A long decay gives a steady hiss. */
export function renderNoise(sampleRate: number, seconds: number, seed: number, gain: number, decay: number): Float32Array {
  const rng = mulberry32(seed);
  const out = new Float32Array(Math.floor(seconds * sampleRate));
  for (let i = 0; i < out.length; i++) out[i] = (rng() * 2 - 1) * gain * Math.exp(-i / sampleRate / decay);
  return out;
}

export function mixInto(target: Float32Array, source: Float32Array, at = 0): void {
  const start = Math.floor(at);
  for (let i = 0; i < source.length && start + i < target.length; i++) target[start + i] += source[i];
}

/** One-pole low-pass filter. */
export function lowpass(buf: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const a = 1 - Math.exp((-TAU * cutoffHz) / sampleRate);
  const out = new Float32Array(buf.length);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += a * (buf[i] - y);
    out[i] = y;
  }
  return out;
}

export function highpass(buf: Float32Array, cutoffHz: number, sampleRate: number): Float32Array {
  const lp = lowpass(buf, cutoffHz, sampleRate);
  return buf.map((v, i) => v - lp[i]);
}

export function normalize(buf: Float32Array, peak = 0.9): Float32Array {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < buf.length; i++) buf[i] *= peak / max;
  return buf;
}

/** Make a buffer loop cleanly by fading the part after its end into its head. Returns a buffer `fade` samples shorter. */
export function makeLoop(buf: Float32Array, fade: number): Float32Array {
  const n = buf.length - fade;
  const out = buf.slice(0, n);
  // The first fade sample is the continuation of the tail, the last is the untouched head.
  const span = Math.max(1, fade - 1);
  for (let i = 0; i < fade; i++) {
    const w = i / span;
    out[i] = buf[i] * w + buf[n + i] * (1 - w);
  }
  return out;
}
```

`src/audio/soundBank.ts`：

```ts
import { highpass, lowpass, makeLoop, mixInto, normalize, renderNoise, renderNotes, type Note } from './dsp';

export type SoundId =
  | 'engine'
  | 'skid'
  | 'nitro'
  | 'music'
  | 'beep'
  | 'go'
  | 'hit'
  | 'boost'
  | 'whoosh'
  | 'lap'
  | 'finish'
  | 'move'
  | 'select'
  | 'back';

export interface SoundBank {
  channels: Float32Array[];
  loop: boolean;
}

const sine = (t: number, dur: number, freq: number, gain: number): Note => ({ t, dur, freq, gain, wave: 'sine' });
const square = (t: number, dur: number, freq: number, gain: number): Note => ({ t, dur, freq, gain, wave: 'square' });

export function buildSoundBank(sampleRate: number): Record<SoundId, SoundBank> {
  return {
    engine: { channels: [engine(sampleRate)], loop: true },
    skid: { channels: [skid(sampleRate)], loop: true },
    nitro: { channels: [nitro(sampleRate)], loop: true },
    music: { channels: music(sampleRate), loop: true },
    beep: { channels: [renderNotes([square(0, 0.12, 440, 0.5)], sampleRate, 0.14)], loop: false },
    go: { channels: [renderNotes([square(0, 0.45, 880, 0.5)], sampleRate, 0.48)], loop: false },
    hit: { channels: [hit(sampleRate)], loop: false },
    boost: { channels: [boost(sampleRate)], loop: false },
    whoosh: { channels: [normalize(highpass(renderNoise(sampleRate, 0.35, 5, 1, 0.12), 900, sampleRate), 0.6)], loop: false },
    lap: { channels: [renderNotes([sine(0, 0.1, 660, 0.4), sine(0.1, 0.18, 990, 0.4)], sampleRate, 0.3)], loop: false },
    finish: {
      channels: [renderNotes([523, 659, 784, 1047].map((freq, i) => square(i * 0.14, i === 3 ? 0.5 : 0.14, freq, 0.4)), sampleRate, 1.0)],
      loop: false,
    },
    move: { channels: [renderNotes([sine(0, 0.05, 660, 0.3)], sampleRate, 0.06)], loop: false },
    select: { channels: [renderNotes([sine(0, 0.06, 880, 0.3), sine(0.06, 0.1, 1320, 0.3)], sampleRate, 0.18)], loop: false },
    back: { channels: [renderNotes([sine(0, 0.06, 440, 0.3), sine(0.06, 0.1, 330, 0.3)], sampleRate, 0.18)], loop: false },
  };
}

/** One second of engine drone. Every partial is a whole number of hertz, so the loop is seamless. */
function engine(sampleRate: number): Float32Array {
  const out = new Float32Array(sampleRate);
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    let v = 0;
    for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * 80 * h * t) / Math.pow(h, 0.8);
    v += 0.6 * Math.sin(2 * Math.PI * 40 * t);
    out[i] = Math.tanh(v * 0.6 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 20 * t)));
  }
  return normalize(out, 0.8);
}

function skid(sampleRate: number): Float32Array {
  const noise = renderNoise(sampleRate, 1.1, 11, 1, 1000);
  const band = highpass(lowpass(noise, 3200, sampleRate), 700, sampleRate);
  return normalize(makeLoop(band, Math.floor(sampleRate * 0.1)), 0.7);
}

function nitro(sampleRate: number): Float32Array {
  const hiss = lowpass(renderNoise(sampleRate, 1.1, 13, 1, 1000), 1500, sampleRate);
  for (let i = 0; i < hiss.length; i++) {
    const t = i / sampleRate;
    hiss[i] += 0.3 * Math.sin(2 * Math.PI * 55 * t) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 11 * t));
  }
  return normalize(makeLoop(hiss, Math.floor(sampleRate * 0.1)), 0.7);
}

function hit(sampleRate: number): Float32Array {
  const out = renderNoise(sampleRate, 0.3, 3, 0.8, 0.06);
  mixInto(out, renderNotes([sine(0, 0.2, 70, 0.9)], sampleRate, 0.3));
  return normalize(lowpass(out, 2500, sampleRate), 0.9);
}

function boost(sampleRate: number): Float32Array {
  const out = new Float32Array(Math.floor(sampleRate * 0.5));
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    phase += (180 + (900 * t) / 0.5) / sampleRate;
    out[i] = (2 * (phase - Math.floor(phase)) - 1) * 0.4 * (1 - t / 0.5);
  }
  mixInto(out, highpass(renderNoise(sampleRate, 0.5, 7, 0.5, 0.2), 600, sampleRate));
  return normalize(out, 0.8);
}

/** Eight bars at 110 bpm over A minor, F, C and G, two bars each. */
function music(sampleRate: number): Float32Array[] {
  const beat = 60 / 110;
  const bars = 8;
  const seconds = bars * 4 * beat;
  const length = Math.floor(seconds * sampleRate);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  const roots = [55.0, 43.65, 65.41, 49.0];
  const thirds = [1.189, 1.26, 1.26, 1.26]; // minor third on A minor, major on the rest
  const bass: Note[] = [];
  const arp: Note[] = [];
  const pad: Note[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const root = roots[bar >> 1];
    const third = thirds[bar >> 1];
    const t0 = bar * 4 * beat;
    for (let e = 0; e < 8; e++) {
      bass.push({ t: t0 + (e * beat) / 2, dur: (beat / 2) * 0.9, freq: root * (e % 2 === 1 ? 2 : 1), gain: 0.5, wave: 'saw' });
    }
    const tones = [root * 4, root * 4 * 1.498, root * 8, root * 4 * third * 2];
    for (let s = 0; s < 16; s++) {
      arp.push({ t: t0 + (s * beat) / 4, dur: (beat / 4) * 0.8, freq: tones[s % 4], gain: 0.12, wave: 'square' });
    }
    if (bar % 2 === 0) {
      for (const mult of [4, 4 * third, 4 * 1.498]) pad.push({ t: t0, dur: 8 * beat * 0.98, freq: root * mult, gain: 0.05, wave: 'saw' });
    }
  }
  const bassBuf = lowpass(renderNotes(bass, sampleRate, seconds), 500, sampleRate);
  const arpBuf = renderNotes(arp, sampleRate, seconds);
  const padBuf = lowpass(renderNotes(pad, sampleRate, seconds), 1200, sampleRate);
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    for (let b = 0; b < 4; b++) {
      const kick = renderNotes([sine(0, 0.16, 48, 0.9)], sampleRate, 0.16);
      mixInto(left, kick, t0 + b * beat);
      mixInto(right, kick, t0 + b * beat);
      if (b % 2 === 1) {
        const snare = renderNoise(sampleRate, 0.14, 20 + bar * 4 + b, 0.45, 0.05);
        mixInto(left, snare, t0 + b * beat);
        mixInto(right, snare, t0 + b * beat);
      }
      const hat = highpass(renderNoise(sampleRate, 0.03, 40 + bar * 4 + b, 0.12, 0.01), 6000, sampleRate);
      mixInto(left, hat, t0 + b * beat);
      mixInto(right, hat, t0 + b * beat + beat / 2);
    }
  }
  const layers: [Float32Array, number, number][] = [
    [bassBuf, 0.9, 0.9],
    [arpBuf, 0.8, 0.45],
    [padBuf, 0.9, 1.0],
  ];
  let peak = 0;
  for (const [buf, gl, gr] of layers) {
    for (let i = 0; i < length; i++) {
      left[i] += buf[i] * gl;
      right[i] += buf[i] * gr;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
  }
  const k = peak > 0 ? 0.8 / peak : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= k;
    right[i] *= k;
  }
  return [left, right];
}
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `npm run typecheck && npm test -- tests/audio.test.ts`
Expected: 退出码 0，音频测试通过。

- [ ] **Step 5: 写音频管理器**

`src/audio/audio.ts`：

```ts
import Phaser from 'phaser';
import { services } from '../game/services';
import { buildSoundBank, type SoundId } from './soundBank';

type LoopId = 'engine' | 'skid' | 'nitro';

let scene: Phaser.Scene | null = null;
let ready = false;
let music: Phaser.Sound.WebAudioSound | null = null;
const loops = new Map<LoopId, { sound: Phaser.Sound.WebAudioSound; level: number }>();

const sfxLevel = (): number => {
  const s = services.settings.get();
  return s.sfx ? s.volume / 10 : 0;
};
const musicLevel = (): number => {
  const s = services.settings.get();
  return s.music ? (s.volume / 10) * 0.6 : 0;
};

/** Generate every buffer and register it with Phaser. Call once, from BootScene. */
export function initAudio(bootScene: Phaser.Scene, muted: boolean): void {
  scene = bootScene;
  if (muted) return;
  const manager = bootScene.sound as Phaser.Sound.WebAudioSoundManager;
  if (!manager.context) return; // no Web Audio: stay silent
  const bank = buildSoundBank(manager.context.sampleRate);
  for (const id of Object.keys(bank) as SoundId[]) {
    const { channels } = bank[id];
    const buffer = manager.context.createBuffer(channels.length, channels[0].length, manager.context.sampleRate);
    channels.forEach((data, c) => buffer.copyToChannel(data, c));
    bootScene.cache.audio.add(id, buffer);
  }
  ready = true;
}

export function playSfx(id: SoundId, volume = 1): void {
  if (!ready || !scene || sfxLevel() === 0) return;
  scene.sound.play(id, { volume: volume * sfxLevel() });
}

/** Drive a looping sound. `level` is 0..1 before the settings volume. */
export function setLoop(id: LoopId, level: number, rate = 1): void {
  if (!ready || !scene) return;
  let entry = loops.get(id);
  if (!entry) {
    entry = { sound: scene.sound.add(id, { loop: true, volume: 0 }) as Phaser.Sound.WebAudioSound, level };
    loops.set(id, entry);
    entry.sound.play();
  }
  entry.level = level;
  entry.sound.setVolume(level * sfxLevel());
  entry.sound.setRate(rate);
}

export function stopLoops(): void {
  for (const entry of loops.values()) entry.sound.destroy();
  loops.clear();
}

export function startMusic(): void {
  if (!ready || !scene || music) return;
  music = scene.sound.add('music', { loop: true, volume: musicLevel() }) as Phaser.Sound.WebAudioSound;
  music.play();
}

export function refreshVolumes(): void {
  if (music) music.setVolume(musicLevel());
  for (const entry of loops.values()) entry.sound.setVolume(entry.level * sfxLevel());
}

export function pauseAudio(): void {
  scene?.sound.pauseAll();
}

export function resumeAudio(): void {
  scene?.sound.resumeAll();
}
```

- [ ] **Step 6: 接进场景**

1. `src/game/BootScene.ts`：顶部加 `import { initAudio } from '../audio/audio';`，在 `initServices(params.lang);` 之后加 `initAudio(this, params.mute);`。

2. `src/game/menuKit.ts`：`MenuList` 的构造函数末尾加参数 `private readonly sounds?: { move: () => void; select: () => void; back: () => void }`，`handle` 改成：

```ts
  handle(keys: KeyMap): void {
    const just = Phaser.Input.Keyboard.JustDown;
    const n = this.items.length;
    const before = this.index;
    if (just(keys.up) || just(keys.w)) this.index = (this.index + n - 1) % n;
    if (just(keys.down) || just(keys.s)) this.index = (this.index + 1) % n;
    this.refresh();
    if (this.index !== before) this.sounds?.move();
    const item = this.items[this.index];
    if (just(keys.left) || just(keys.a)) item.adjust?.(-1);
    if (just(keys.right) || just(keys.d)) item.adjust?.(1);
    if (just(keys.enter) || just(keys.space)) {
      this.sounds?.select();
      item.action();
    } else if (just(keys.esc)) {
      this.sounds?.back();
      this.onBack();
    }
  }
```

鼠标点击的回调里，在 `item.action()` 之前加 `this.sounds?.select();`。

3. `src/game/MenuScene.ts`：顶部加 `import { playSfx, refreshVolumes, startMusic } from '../audio/audio';`。`create()` 里加 `startMusic();`。三处 `new MenuList(...)` 都传最后一个参数 `{ move: () => playSfx('move'), select: () => playSfx('select'), back: () => playSfx('back') }`。设置页每一项的 `action` 和 `adjust` 末尾加 `refreshVolumes();`。

4. `src/game/RaceScene.ts`：
   - 顶部加 `import { pauseAudio, playSfx, resumeAudio, setLoop, startMusic, stopLoops } from '../audio/audio';` 和 `import { gearFor } from './format';`
   - `create()` 里加 `startMusic();` 和 `this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stopLoops());`
   - 事件处理的 `switch` 里加上音效：倒计时 `case 'countdown'` 加 `playSfx('beep')`；`'go'` 加 `playSfx('go')`；两个碰撞 case 加 `playSfx('hit')`；`'drift-boost'` 加 `playSfx('boost')`；`'near-miss'` 加 `playSfx('whoosh')`；`'lap'` 和 `'best-lap'` 加 `playSfx('lap')`；`'finish'` 加 `playSfx('finish')`；`'nitro-start'` 加 `playSfx('boost', 0.5)`。
   - `update()` 里，`this.hud.update(...)` 之后加：

```ts
    const ratio = p.speed / this.spec.topSpeed;
    const within = ratio * 5 - (gearFor(ratio) - 1); // 0..1 inside the current gear
    setLoop('engine', 0.25 + 0.2 * Math.min(1, ratio * 2), 0.7 + 0.25 * (gearFor(ratio) - 1) + 0.5 * within);
    const offRoad = Math.abs(p.x) > ROAD_HALF_WIDTH && p.speed > 10;
    setLoop('skid', p.drift.active ? 0.35 : offRoad ? 0.2 : 0);
    setLoop('nitro', p.nitro.active ? 0.4 : 0);
```

   （`ROAD_HALF_WIDTH` 从 `../config` 导入。）
   - `pauseGame()` 末尾加 `pauseAudio();`，`resume()` 末尾加 `resumeAudio();`。

- [ ] **Step 7: 验证音频在浏览器里创建并播放**

Run:

```bash
node -e "
import('@playwright/test').then(async ({ chromium }) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('http://localhost:5173/?track=0&autopilot=1');
  await p.waitForTimeout(5000);
  const info = await p.evaluate(() => {
    const s = window.__neon.scene.sound;
    return { cached: ['engine', 'skid', 'nitro', 'music', 'hit'].filter((k) => s.game.cache.audio.exists(k)), playing: s.sounds.filter((x) => x.isPlaying).map((x) => x.key) };
  });
  console.log(JSON.stringify({ info, errors }));
  await b.close();
});
"
```

Expected: `cached` 包含 `engine`、`skid`、`nitro`、`music`、`hit`；`playing` 包含 `engine`、`skid`、`nitro`、`music`；`errors` 是空数组。

- [ ] **Step 8: 提交**

```bash
git add src/audio src/game/BootScene.ts src/game/RaceScene.ts src/game/MenuScene.ts src/game/menuKit.ts tests/audio.test.ts
git commit -m "feat(audio): synthesise engine, effects and music and wire them into scenes"
```

---

### Task 24: Bloom 后处理

**Files:**
- Modify: `src/game/RaceScene.ts`、`src/game/debugParams.ts`

**Interfaces:**
- Consumes: `game/services.ts`、Phaser `postFX`
- Produces: 调试参数 `bloom=0|1` 覆盖设置；设置里的「辉光」开关在下一场比赛生效

- [ ] **Step 1: 调试参数加 `bloom`**

`src/game/debugParams.ts`：`DebugParams` 加 `bloom: boolean | null;`，返回值加 `bloom: q.get('bloom') === '0' ? false : q.get('bloom') === '1' ? true : null,`。

- [ ] **Step 2: 比赛场景按设置加 Bloom**

`src/game/RaceScene.ts` 的 `create()` 里，在两台相机都建好之后加：

```ts
    const bloom = params.bloom ?? services.settings.get().bloom;
    if (bloom && this.game.renderer.type === Phaser.WEBGL) {
      this.cameras.main.postFX.addBloom(0xffffff, 1, 1, 1, 1.1, 6);
    }
```

Bloom 只加在世界相机上，HUD 相机不受影响。非 WebGL 渲染器下 `postFX` 不存在，所以先判断渲染器类型。

- [ ] **Step 3: 截图对比**

Run:

```bash
node scripts/shot.mjs "http://localhost:5173/?track=0&autopilot=1&mute=1&bloom=1" /tmp/neon-shots/bloom-on.png 6000
node scripts/shot.mjs "http://localhost:5173/?track=0&autopilot=1&mute=1&bloom=0" /tmp/neon-shots/bloom-off.png 6000
```

Expected: 两张图 `errors` 都是空数组，`fps` 相差不超过 10。用 Read 工具对比：开 Bloom 时霓虹线条、尾灯和太阳周围有一圈柔光，HUD 文字保持锐利；关掉后画面和计划 2 的截图一致。

- [ ] **Step 4: 全量验证并提交**

Run: `npm run typecheck && npm test && npm run build`
Expected: 三条命令退出码都是 0。

```bash
git add src/game/RaceScene.ts src/game/debugParams.ts
git commit -m "feat(game): add optional bloom post-processing on the world camera"
```

---

计划 3 到此完成：从标题菜单可以一路走到结算，纪录会保存，音效和音乐齐全。计划 4 加自动化冒烟测试、README 和发布。