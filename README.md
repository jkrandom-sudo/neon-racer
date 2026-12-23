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
