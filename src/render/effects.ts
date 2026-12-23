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
