import { ROAD_HALF_WIDTH, SEGMENT_LENGTH, VIEW_W } from '../config';
import { wrap } from '../core/math';
import { projectOnRoad, projectSegments, type Camera, type ProjectedSegment } from '../core/projection';
import type { Theme } from '../core/themes';
import type { ScenerySprite, Track } from '../core/types';
import type { WorldAssets } from './assets';
import { drawBackdrop, type Backdrop } from './backdrop';
import { CAR_ANCHOR_X, CAR_ANCHOR_Y, CAR_NATIVE_SCALE, CAR_SPRITE_H, CAR_SPRITE_W } from './carSprites';
import { Effects, type EffectsState } from './effects';
import { glowStroke } from './glow';
import type { SpriteImage } from './scenery';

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
  private readonly effects: Effects;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly assets: WorldAssets,
  ) {
    this.effects = new Effects(ctx);
  }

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
    const isPlayer = car.id === view.playerId;
    const pt = projectOnRoad(view.track, view.camera, view.focal, this.segs, car.z, car.x);
    // The chase camera is behind the player, so a crest ahead cannot occlude
    // their car. Clipping its sprite at the ground line cuts the nearer rear
    // bumper and lights as the line moves, making them flicker while driving.
    if (!pt || (!isPlayer && !pt.visible)) return;
    const k = pt.scale / CAR_NATIVE_SCALE;
    const w = CAR_SPRITE_W * k;
    const h = CAR_SPRITE_H * k;
    const x = pt.x - CAR_ANCHOR_X * k;
    const y = pt.y - CAR_ANCHOR_Y * k;
    const visible = isPlayer ? h : Math.min(h, pt.clip - y);
    if (visible <= 0) return;
    const img = this.assets.carFrame(car.model, car.color, car.yaw);
    this.ctx.drawImage(img, 0, 0, CAR_SPRITE_W, (visible / h) * CAR_SPRITE_H, x, y, w, visible);
  }
}
