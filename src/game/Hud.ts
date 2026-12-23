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
      this.times.push(this.text(VIEW_W - 36, 26 + i * 30, '-:--.--', { fontFamily: NUM, fontSize: '22px', color: '#ffffff' }).setOrigin(1, 0));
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
    this.times[0].setText(formatTime(raceTime));
    this.times[1].setText(formatTime(raceTime - p.lapStart));
    this.times[2].setText(best === null ? '-:--.--' : formatTime(best));
    this.times[3].setText(last === null ? '-:--.--' : formatTime(last));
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
