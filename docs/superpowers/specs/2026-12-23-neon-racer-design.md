# NEON RACER 设计文档

- 日期：2026-12-23
- 状态：设计已确认，待实现
- 位置：`~/games/neon-racer`

## 1. 目标

做一个网页版 2.5D 伪 3D 赛车游戏：追尾视角，霓虹合成波画风，玩家与 5 辆 AI 赛车同场跑 3 圈。不使用任何外部图片或音频素材，所有图形和声音都由代码生成。

## 2. 已定决策

| 项目 | 决定 |
|---|---|
| 画面 | 追尾视角伪 3D，公路带弯道和起伏 |
| 画风 | 霓虹合成波 |
| 玩法 | 与 AI 对手竞速 |
| 规模 | 3 条赛道、3 辆赛车、3 档难度；漂移、氮气、尾流、成绩榜 |
| 技术栈 | Vite + TypeScript + Phaser 3.90 |
| 渲染 | 世界层自绘到一张 CanvasTexture；Phaser 负责场景、HUD、输入、音频、设置 |
| 测试 | Vitest 单元测试 + Playwright 浏览器冒烟测试 |
| 交付 | 独立 git 仓库，推送到 GitHub 公开仓库 |

## 3. 工程

- 运行环境：Node 22。
- 命令：
  - `npm install` 安装依赖
  - `npm run dev` 启动开发服务器
  - `npm run build` 产出静态文件到 `dist/`
  - `npm run preview` 预览构建结果
  - `npm test` 单元测试（Vitest）
  - `npm run test:e2e` 浏览器冒烟测试（Playwright，使用本机 Chrome）
  - `npm run typecheck` 类型检查（`tsc --noEmit`）
- 逻辑分辨率 1280×720，`Phaser.Scale.FIT` 加 `CENTER_BOTH` 自适应窗口。
- 字体：数字和英文标题用 Orbitron（npm 包 `@fontsource/orbitron`，OFL 许可，随构建打包）；中文用系统字体。
- 依赖：运行时依赖 `phaser` 和 `@fontsource/orbitron`；开发依赖 `vite`、`typescript`、`vitest`、`@playwright/test`。

## 4. 目录结构

```
neon-racer/
  index.html
  package.json  tsconfig.json  vite.config.ts  playwright.config.ts
  README.md
  docs/superpowers/specs/2026-12-23-neon-racer-design.md
  src/
    main.ts                     Phaser 启动
    config.ts                   全局常量
    core/                       纯逻辑，不依赖 Phaser
      math.ts                   clamp / lerp / 缓动 / 可复现随机数
      types.ts                  共享类型
      projection.ts             世界 → 屏幕投影
      track.ts                  赛道段、赛道构建器、采样函数
      tracks.ts                 三条赛道的数据
      themes.ts                 三套主题配色
      cars.ts                   三辆赛车的参数
      difficulty.ts             三档难度
      input.ts                  输入平滑
      physics.ts                玩家车辆物理
      drift.ts                  漂移状态机
      nitro.ts                  氮气
      ai.ts                     AI 车手
      race.ts                   比赛：发车、计圈、名次、碰撞、结束
      records.ts                成绩纪录存取（存储由外部注入）
    render/                     Canvas 2D 世界渲染，不依赖 Phaser
      worldRenderer.ts          每帧绘制的总入口
      backdrop.ts               天空、太阳、视差远景
      scenery.ts                程序生成的景物贴图
      carSprites.ts             程序生成的赛车贴图
      effects.ts                速度线、火花、氮气尾焰
      glow.ts                   霓虹描边工具
    game/                       Phaser 场景与界面
      BootScene.ts  MenuScene.ts  GarageScene.ts  TrackSelectScene.ts  RaceScene.ts  ResultScene.ts
      Hud.ts  PauseMenu.ts  keyboard.ts  menuKit.ts  services.ts  settings.ts  storage.ts  format.ts  debugParams.ts  i18n.ts
    audio/
      dsp.ts                    采样级合成（纯函数）
      soundBank.ts              生成 AudioBuffer
      audio.ts                  Phaser 音频封装
  tests/                        Vitest 单元测试
  e2e/                          Playwright 冒烟测试
```

## 5. 单位、坐标与常量

- 长度单位是米。`z` 沿赛道方向，`x` 横向（0 是路中心，向右为正），`y` 是海拔。
- `SEGMENT_LENGTH = 5`：每段 5 米。
- `ROAD_HALF_WIDTH = 3.6`：路面宽 7.2 米，3 条车道，每道 2.4 米。
- 赛车碰撞盒：宽 1.7 米，长 4.2 米。
- 曲率 `curve`（单位 1/m）：正值表示向右弯。
- 绘制距离：60 段（300 米）。
- 逻辑分辨率 1280×720，地平线在画面高度的 45% 处。
- 玩家横向硬边界：`|x| ≤ 9` 米。
- AI 横向活动范围：`|x| ≤ 2.6` 米（不压路肩）。

## 6. 核心逻辑

`core/` 里的所有模块都不依赖 Phaser，可以在 Node 里直接运行。比赛模拟的入口是 `Race`：

```ts
const race = new Race({ track, playerCar, difficulty, seed, autopilot });
race.step(dt, input);   // 推进一个子步，dt ≤ 1/120 秒
race.state              // 只读状态：车辆、时间、阶段、名次、事件队列
```

调用方负责把一帧拆成若干子步：`n = ceil(frameDt / (1/120))`，每步 `dt = frameDt / n`。一帧的 `frameDt` 封顶 1/20 秒。

### 6.1 赛道

每条赛道是一组首尾相接的段：

```ts
interface Segment {
  index: number;
  curve: number;      // 曲率，1/m，正值向右
  shift: number;      // curve × SEGMENT_LENGTH²，投影时用
  y1: number; y2: number;   // 段首尾的海拔
  slope: number;      // (y2 − y1) / SEGMENT_LENGTH
  sprites: ScenerySprite[];
  clip: number;       // 每帧投影时写入的裁剪线
}

interface ScenerySprite {
  kind: SpriteKind;
  x: number;          // 离路中心的横向距离（米）
  w: number; h: number;   // 实际尺寸（米）
  solid: boolean;     // 是否可碰撞
}
```

赛道用构建器写成数据：`road(enter, hold, leave, curve, hill)`、`straight(n)`、`curve(n, κ)`、`hill(n, 高度)`、`sCurve(n, κ)`、`hairpin()`、`rollers(n, 高度, 个数)`。进入段和离开段用缓动过渡曲率和高度。

`build()` 做三件事：生成段列表；沿路按主题规则摆放景物；积分曲率得到平面路径，做闭合修正后归一化，供小地图使用。

三条赛道各 3 圈：

| 赛道 | 长度 | 最大曲率 | 起伏 | 特点 |
|---|---|---|---|---|
| 落日海岸 | 约 3.6 km | 0.008（半径 ≥ 125 m） | ±8 m | 长直道、缓弯 |
| 霓虹都市 | 约 4.0 km | 0.016（半径 ≥ 62 m） | ±15 m | 连续 S 弯 |
| 极光雪原 | 约 4.4 km | 0.028（半径 ≥ 36 m） | ±30 m | 发卡弯、大起伏 |

### 6.2 玩家物理

每个子步依次做：

1. **输入平滑**：`steer` 以 6/s 逼近目标值，回正速率 8/s。
2. **有效极速**：`vTopEff = topSpeed × boostFactor`。氮气中 `boostFactor = 1.22`，漂移加速中 `1.08`，否则 `1`。
3. **加速**：`a = accel × (1 − (v / vTopEff)³)`，下限 −10 m/s²。氮气中 `accel × 2.2`。尾流中 `accel + 3`。
4. **刹车**：踩刹车时 −40 m/s²。
5. **自然减速**：没踩油门时 −(0.2 + 0.012 v) m/s²。
6. **坡度**：−6 × slope m/s²。
7. **漂移阻力**：漂移中额外 −3 m/s²。
8. **路面外**：`|x| > ROAD_HALF_WIDTH` 时，有效极速降到 30 m/s，`v` 以 3/s 的速率向 30 m/s 衰减，转向力降到 60%。
9. **横向**：
   - 抓地时：`vx = steer × auth(v)`，其中 `auth(v) = 2.2 × 3.6 × min(1, v / 15) × (1 − 0.45 × v / topSpeed)` m/s。
   - 离心力：`x −= curve × v² × 0.085 × dt`。
   - `x += vx × dt`，然后限制在 ±9 米内。

这组数值下，玩家不减速能通过的弯道极限如下（以均衡型赛车为准）：

| 曲率 | 半径 | 不减速的极限速度 |
|---|---|---|
| 0.008 | 125 m | 约 79 m/s（285 km/h），落日海岸可以全油门 |
| 0.016 | 62 m | 约 56 m/s（202 km/h） |
| 0.028 | 36 m | 约 43 m/s（153 km/h），极光雪原的发卡弯需要刹车或漂移 |

### 6.3 漂移

状态：`active`、`dir`（±1）、`angle`（车身偏角，弧度）、`charge`（秒）、`tier`（0–3）、`boostTime`、`boostTier`。

- **进入**：漂移键按住，`|steer| > 0.3`，`v > 0.45 × topSpeed`，且在路面上。`dir = sign(steer)`。
- **持续**（键按住且 `v > 0.3 × topSpeed`）：
  - `angle` 以 5/s 逼近 `dir × (0.30 + 0.22 × steer × dir)`。顺着漂移方向打满约 30°，反打约 5°。
  - 横向目标速度 `dir × 0.35 × auth(v) + steer × 1.35 × auth(v)`，`vx` 以 2.5/s 逼近它，形成惯性滑移。转向力是抓地时的 1.7 倍，所以漂移能过更急的弯。
  - 离心力照常作用。
  - `charge += dt × (0.5 + 0.5 × |steer|)`。档位阈值：0.8 秒、1.8 秒、3.0 秒，对应蓝、橙、紫火花。
  - 滑出路面（`|x| > ROAD_HALF_WIDTH + 0.5`）或发生碰撞：`charge` 和 `tier` 归零。
- **退出**（松开键，或速度低于 0.3 × topSpeed）：
  - 在路面上且 `tier ≥ 1`：获得漂移加速，`boostTime` 取 0.5 / 0.9 / 1.4 秒，氮气加 8 / 16 / 26。
  - `angle` 以 6/s 回到 0，`vx` 恢复为抓地值。
- **漂移加速**：`accel × 1.6`，`vTopEff × 1.08`。

### 6.4 氮气

- 容量由赛车决定。充能来源：漂移加速（见上）、尾流（每秒 +6）、擦身超车（每次 +10）。
- 按一下氮气键开始喷射，再按一下停止。喷射时每秒消耗 28，槽空自动停。开始喷射要求槽内至少有 10。
- 效果：`accel × 2.2`，`vTopEff × 1.22`，视野从 60° 拉到 72°。

### 6.5 尾流与擦身超车

- **尾流**：前方 3 到 30 米内有对手，横向差小于 1.2 米，且自己速度高于 30 m/s。效果是在油门加速度上再加 3 m/s²（不受极速衰减影响），能把车速拉到略高于极速（最多约 7%），离开尾流后回落到极速；氮气每秒 +6。
- **擦身超车**：超过对手的瞬间横向差小于 2.2 米、相对速度大于 3 m/s，且没有发生碰撞。氮气 +10。同一对手 3 秒内只算一次。

### 6.6 碰撞

- **车与车**（玩家和 AI、AI 和 AI 都算）：两车纵向差小于 3.8 米且横向差小于 1.6 米时判定重叠。双方各向相反方向横移半个重叠量；后车速度取 `min(后车速度, 前车速度 − 0.5)`，前车速度加 0.5。玩家参与时发出事件。
- **车与景物**（只算玩家）：玩家所在段和下一段的 `solid` 景物，横向差小于 `w/2 + 0.85` 且速度高于 5 m/s 时判定撞上。速度乘 0.25 并被限制在 8 m/s 以内，`x` 被推回碰撞前所在的一侧（与景物不重叠的位置），漂移充能清零，发出事件。

### 6.7 AI 车手

5 辆 AI 车，每辆有固定的车型、颜色、名字和一组个人参数（极速系数 ±1.5%、走线偏好、变道速度）。

- **速度**：极速 `= 玩家赛车的 topSpeed × 难度系数 × 个人系数`。过弯速度 `= sqrt(aLat / 前方最大曲率)`，前方距离取 `20 + 0.9 v` 米。
- **走线**：目标横向位置 `= 偏好车道 × 0.4 + 弯道内侧 × 1.8 × min(1, κ / 0.015)`。
- **超车**：前方 12 米加 `0.5 v` 米内有更慢的车且横向差小于 2 米时，在左右各 2.4 米处挑一个在路内且没车的位置作为目标。
- **横向移动**：以 4 到 6 m/s 逼近目标位置。
- **橡皮筋**：领先玩家超过 40 米时极速下调，落后超过 40 米时上调，幅度最多 8%，按难度系数缩放。

三档难度：

| 难度 | 极速系数 | 过弯 aLat（m/s²） | 橡皮筋系数 |
|---|---|---|---|
| 简单 | 0.90 | 24 | 1.0 |
| 普通 | 0.95 | 30 | 0.6 |
| 困难 | 1.00 | 36 | 0.3 |

### 6.8 比赛规则

- **发车**：6 辆车排成两列，交错 5 米。玩家排在第 6 位。
- **阶段**：`countdown`（3 秒倒计时，期间不能动）→ `racing` → `finished`。
- **计圈**：车辆 `z` 是从起点线算起的总里程（米），只增不减。`z` 每跨过一次赛道长度记一圈。比赛计时从「GO」开始。
- **名次**：已完赛的车按完赛时间排前面，其余按 `z` 从大到小排。
- **结束**：玩家跑完 3 圈时比赛进入 `finished`。玩家名次确定；此刻没跑完的 AI 按当前名次排。模拟继续运行：玩家车交给 AI 代驾，AI 跑完后补记完赛时间，直到所有车都完赛。
- **事件**：模拟把需要反馈的事写进队列，由场景层消费：`countdown`、`go`、`collision-car`、`collision-scenery`、`lap`、`best-lap`、`final-lap`、`nitro-start`、`nitro-end`、`drift-start`、`drift-boost`、`drift-lost`、`near-miss`、`finish`。

### 6.9 成绩纪录

```ts
interface TrackRecord {
  bestLap: number | null;      // 秒
  bestRace: number | null;     // 秒
  board: { time: number; difficulty: number; date: string }[];  // 前 5 名
}
```

按赛道分别保存。存储通过接口注入，测试里用内存实现。写入规则：最快圈只在刷新时覆盖；成绩榜保留前 5 名的完赛时间。

### 6.10 调试用代驾

`autopilot` 打开时，玩家车由 AI 车手逻辑代驾（参数略高于困难档）。它有两个用途：冒烟测试里跑完一场；标题画面后面的演示。

## 7. 世界渲染

`render/` 把一帧画进一张 Canvas 2D 画布，不依赖 Phaser。Phaser 用 `CanvasTexture` 持有这张画布，每帧 `refresh()` 后作为一张图片显示。

### 7.1 投影

```
f = depth × H / 2                      // 焦距（像素），depth = 1 / tan(垂直视角 / 2)
scale = f / (z − cameraZ)
screenX = W / 2 + scale × (x − cameraX)
screenY = horizonY − scale × (y − cameraY)
```

- 垂直视角 60°（`depth = 1.732`），氮气时 72°（`depth = 1.376`），平滑过渡。
- 相机在玩家车后 9 米、高 3.2 米处。`cameraX` 以 8/s 逼近 `player.x × 0.9`；`cameraY` 以 6/s 逼近路面海拔加 3.2 米。这组数值让玩家车底部落在画面高度约 85% 处，车尾宽度约占画面 12%。

弯道用经典累积：

```
x = 0; dx = −seg[base].shift × percent
每段：p1.x = cameraX + x；p2.x = cameraX + x + dx；x += dx；dx += seg.shift
```

`shift = curve × SEGMENT_LENGTH²`，远端横向位移约等于 `s² / 2R`，和真实圆弧一致。

坡顶裁剪用经典做法：从近到远投影时记录 `maxy`，每段记下 `clip = maxy`；可见的段把 `maxy` 压到该段远端的 screenY，也就是到目前画出的路面最高点。绘制由远到近，被裁剪的段和景物按 `clip` 截断。

### 7.2 每帧绘制顺序

1. **背景**：天空渐变 → 星星 → 太阳或极光 → 两层视差远景。远景的横向偏移随弯道和速度累积。
2. **路面**：由远到近逐段画：地面带（含横向网格线）→ 路面 → 路边霓虹线（外发光加芯线）→ 车道虚线 → 纵向网格线。
3. **景物和赛车**：插在同一遍由远到近的循环里，尺寸按投影缩放，被 `clip` 截断。
4. **特效**：漂移火花、氮气尾焰、速度线、暗角。

### 7.3 贴图

全部在加载阶段程序生成。

- **赛车**：每辆车是一个低多边形 3D 模型（车身、座舱、尾翼、尾灯、车轮），渲染成 9 个偏航角（−28° 到 28°）的后视图。3 种车型各有一个招牌色给玩家，AI 用另外 5 种配色；8 种组合 × 9 帧，共 72 张，每张约 320×180 像素，按游戏相机的几何渲染，贴在玩家车的深度时是 1:1 像素。漂移时按 `angle` 选帧；没漂移时按横向速度给一个小的偏角，让车身看起来在跟着走。只画玩家车前方或并排的对手，在玩家车后面的不画。
- **景物**：棕榈树、路灯、霓虹广告牌、楼、松树、冰柱、弯道指示牌、起点拱门。每种带霓虹描边。
- **背景**：每套主题预渲染天空（含星星和天体）、远景、近景三张画布。

### 7.4 三套主题

| | 落日海岸 | 霓虹都市 | 极光雪原 |
|---|---|---|---|
| 英文名 | SUNSET COAST | NEON CITY | AURORA PEAKS |
| 天空 | 深紫 → 洋红 → 橙 | 近黑 → 深紫 → 品红 | 深蓝 → 墨绿 → 青 |
| 天体 | 条纹落日 | 品红月亮 | 淡绿极光带 |
| 远景 | 山脉剪影，青色描边 | 城市天际线，亮窗 | 雪山剪影，白色描边 |
| 地面 | 深紫，洋红网格 | 近黑，青色网格 | 深蓝白，青绿网格 |
| 路边线 | 青色 | 品红 | 青绿 |
| 景物 | 棕榈树 | 路灯、霓虹牌、楼 | 松树、冰柱 |

### 7.5 Bloom

Phaser 的 `postFX.addBloom` 加在世界相机上，HUD 用独立相机，不参与 Bloom。设置里可关；渲染器不是 WebGL 时自动跳过。霓虹线条本身在 Canvas 2D 里已经用分层描边做出辉光，所以关掉 Bloom 只是少一层柔光。

## 8. Phaser 场景与界面

### 8.1 场景

| 场景 | 内容 |
|---|---|
| `BootScene` | 生成全部贴图和音频缓冲，显示加载进度 |
| `MenuScene` | 标题、开始、设置、玩法说明 |
| `GarageScene` | 选车（极速、加速、操控三项属性条）、选难度 |
| `TrackSelectScene` | 三条赛道卡片，显示最佳圈速和成绩榜前 5 |
| `RaceScene` | 倒计时 → 比赛 → 冲线；内含 HUD 和暂停菜单 |
| `ResultScene` | 名次表、每圈时间、新纪录提示；再来一局 / 返回选赛道 |

切换语言时重启当前场景。

### 8.2 操作

| 动作 | 按键 |
|---|---|
| 加速 | ↑ 或 W |
| 刹车 | ↓ 或 S |
| 转向 | ← → 或 A D |
| 漂移 | 空格 |
| 氮气 | Shift 或 N |
| 暂停 | P 或 Esc |
| 菜单确认 | Enter 或空格 |
| 菜单返回 | Esc |

### 8.3 HUD 布局

- 左上：名次（`3/6`）、圈数（`LAP 2/3`）
- 左侧：实时排名榜，6 行
- 右上：本圈时间、最快圈、上一圈
- 右下：速度表（弧形仪表加 km/h 数字）、氮气槽
- 左下：小地图
- 中央：倒计时和提示文字（最后一圈、新纪录、漂移档位等）

### 8.4 设置

```ts
interface Settings {
  lang: 'zh' | 'en';
  volume: number;   // 0–10
  music: boolean;
  sfx: boolean;
  bloom: boolean;
}
```

## 9. 音频

全部由 `audio/dsp.ts` 在采样级合成，不带音频文件。`soundBank.ts` 在加载阶段生成 AudioBuffer，`audioManager.ts` 通过 Phaser 的声音管理器播放。

- **引擎**：循环音，按速度分 5 个档位换挡，音调在档内随速度升高，换挡时回落。
- **胎噪**：循环的滤波噪声，漂移或出路面时响起。
- **氮气**：循环的喷射声。
- **单次音效**：倒计时滴声、GO、碰撞、漂移加速、擦身超车、计圈、冲线、界面移动和确认。
- **音乐**：一段 8 小节的合成器循环（底鼓、军鼓、镲、贝斯、铺底、琶音）。

## 10. 容错

| 情况 | 处理 |
|---|---|
| 浏览器不支持 WebGL | Phaser 自动退回 Canvas 渲染，关闭 Bloom |
| 音频被浏览器拦截 | 首次按键或点击后自动解锁 |
| 本地存储不可用 | 设置和纪录只在本次运行内有效 |
| 掉帧或卡顿 | 单帧步长封顶 1/20 秒，物理不会失控 |
| 页面失去焦点 | 自动暂停 |
| 窗口缩放 | 画面等比缩放并居中 |

## 11. 测试

### 11.1 单元测试（Vitest）

- `track`：三条赛道都能生成；段数大于 0；没有 NaN；首尾海拔闭合；曲率不超过上表的上限。
- `projection`：距离越远缩放越小；投影结果单调；弯道累积的横向位移符号正确。
- `physics`：平路能加速到 95% 极速；刹车能停下；路面外会减速到上限；弯道里不打方向会被甩出去；上坡比下坡慢。
- `drift`：进入和退出条件；三档充能阈值；出路面清零；退出时给加速和氮气。
- `nitro`：充能和消耗；槽空自动停。
- `ai`：始终在路内；前方有慢车会变道；过弯会减速。
- `race`：倒计时期间不能动；计圈正确；名次排序正确；完赛时间递增。
- `records`：写入和读取；前 5 名排序；存储抛异常时不崩溃。
- **整场无头模拟**：每条赛道、每档难度各跑一场 3 圈比赛（玩家车用代驾），一直跑到所有车完赛，断言每辆车都记满 3 圈、没有 NaN、`x` 不越界、名次有序。

### 11.2 浏览器冒烟测试（Playwright）

- 页面加载没有控制台报错。
- 从标题菜单依次进入车库、选赛道、比赛。
- 倒计时结束后按住加速键，速度上升。
- 用调试参数 `autopilot=1&timescale=8&laps=1` 跑完一场，进入结算页。
- 切换语言后界面文字变化。
- 刷新页面后纪录仍在。

### 11.3 画面检查

开发过程中，每条赛道和每个场景都截图检查。

## 12. 调试参数

通过 URL 查询参数传入，只用于测试和演示：

| 参数 | 含义 |
|---|---|
| `track`、`car`、`difficulty` | 指定赛道、赛车、难度（从 0 开始的序号）。给出 `track` 时跳过菜单直接进入比赛 |
| `laps` | 圈数 |
| `autopilot=1` | 玩家车由 AI 代驾 |
| `timescale=N` | 模拟加速 N 倍 |
| `lang=zh\|en` | 覆盖语言 |
| `mute=1` | 不生成也不播放音频 |

## 13. 交付

- `~/games/neon-racer` 独立 git 仓库，分支 `main`。
- README 包含：简介、运行方式、操作、目录结构、测试方式、调试参数。
- 完成后用 `gh repo create neon-racer --public --source=. --push` 推送。

## 14. 验收标准

1. `npm run typecheck`、`npm test`、`npm run build` 全部通过。
2. `npm run test:e2e` 通过。
3. 三条赛道、三辆车、三档难度都能选、能跑；漂移、氮气、尾流、碰撞都有画面和声音反馈。
4. 纪录在刷新页面后仍在；切换语言后界面文字随之变化。
5. 每条赛道和每个场景都截图检查过。

## 15. 不做的事

触屏和手柄操作、联机、在线排行榜、名字输入、回放和幽灵车、赛道编辑器、按键自定义。
