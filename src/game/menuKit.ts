import Phaser from 'phaser';
import { HORIZON_Y, VIEW_H, VIEW_W } from '../config';
import { THEMES } from '../core/themes';
import type { ThemeId } from '../core/types';
import { getWorldAssets } from '../render/assets';
import { drawBackdrop } from '../render/backdrop';
import { makeCanvas } from '../render/canvas';
import type { KeyMap } from './keyboard';
import { KEY, onKeys } from './keyboard';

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
  private readonly dispose: () => void;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly items: MenuItem[],
    private readonly onBack: () => void,
    gap = 54,
    fontSize = '30px',
    private readonly sounds?: { move: () => void; select: () => void; back: () => void },
  ) {
    items.forEach((item, i) => {
      const label = scene.add.text(x, y + i * gap, item.text(), { fontFamily: NUM_FONT, fontSize, color: '#ffffff' }).setOrigin(0.5, 0.5);
      label.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        this.index = i;
        this.refresh();
        this.sounds?.select();
        item.action();
      });
      this.texts.push(label);
    });
    this.refresh();
    this.dispose = onKeys(scene, (code) => this.handleCode(code));
  }

  private handleCode(code: number): void {
    const n = this.items.length;
    const before = this.index;
    if (code === KEY.UP || code === KEY.W) this.index = (this.index + n - 1) % n;
    if (code === KEY.DOWN || code === KEY.S) this.index = (this.index + 1) % n;
    this.refresh();
    if (this.index !== before) this.sounds?.move();
    const item = this.items[this.index];
    if (code === KEY.LEFT || code === KEY.A) item.adjust?.(-1);
    if (code === KEY.RIGHT || code === KEY.D) item.adjust?.(1);
    if (code === KEY.ENTER || code === KEY.SPACE) {
      this.sounds?.select();
      item.action();
    } else if (code === KEY.ESC) {
      this.sounds?.back();
      this.onBack();
    }
  }

  destroy(): void {
    this.dispose();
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
