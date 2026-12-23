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
  constructor() {
    super('PreviewScene');
  }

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
