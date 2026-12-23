import Phaser from 'phaser';
import { VIEW_W } from '../config';
import { CARS } from '../core/cars';
import { DIFFICULTIES } from '../core/difficulty';
import { TRACKS } from '../core/tracks';
import { getCarFrames } from '../render/carSprites';
import { t, type StringKey } from './i18n';
import { bindKeys, KEY, onKeys, type KeyMap } from './keyboard';
import { CJK_FONT, NUM_FONT, menuBackground, neonTitle } from './menuKit';
import { services } from './services';

export class GarageScene extends Phaser.Scene {
  constructor() {
    super('GarageScene');
  }

  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private carImage!: Phaser.GameObjects.Image;
  private name!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private readonly diffTexts: Phaser.GameObjects.Text[] = [];
  private diffIndex = 0;
  private disposeKeys!: () => void;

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
    this.add.text(1000, 190, t('garage.difficulty'), { fontFamily: CJK_FONT, fontSize: '24px', color: '#ff2a85' }).setOrigin(0.5, 0.5);
    DIFFICULTIES.forEach((_d, i) => {
      this.diffTexts.push(this.add.text(1000, 262 + i * 52, '', { fontFamily: NUM_FONT, fontSize: '28px', color: '#ffffff' }).setOrigin(0.5, 0.5));
    });
    this.add.text(VIEW_W / 2, 650, t('garage.hint'), { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(0.5, 0.5);
    this.diffIndex = services.selection.difficulty;
    this.refresh();
    this.disposeKeys = onKeys(this, (code) => {
      const sel = services.selection;
      const n = DIFFICULTIES.length;
      if (code === KEY.LEFT || code === KEY.A) sel.car = (sel.car + CARS.length - 1) % CARS.length;
      if (code === KEY.RIGHT || code === KEY.D) sel.car = (sel.car + 1) % CARS.length;
      if (code === KEY.UP || code === KEY.W) this.diffIndex = (this.diffIndex + n - 1) % n;
      if (code === KEY.DOWN || code === KEY.S) this.diffIndex = (this.diffIndex + 1) % n;
      this.refresh();
      if (code === KEY.ENTER || code === KEY.SPACE) {
        sel.difficulty = this.diffIndex;
        this.scene.start('TrackSelectScene');
      } else if (code === KEY.ESC) {
        this.scene.start('MenuScene');
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.disposeKeys());
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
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
      g.fillRect(660, y, 240, 22);
      g.fillStyle(0x22d3ee, 1);
      g.fillRect(660, y, 240 * v, 22);
    });
    this.diffTexts.forEach((text, d) => {
      text.setText(t(`garage.${DIFFICULTIES[d].id}` as StringKey));
      text.setColor(d === this.diffIndex ? '#22d3ee' : '#ffffff');
      text.setScale(d === this.diffIndex ? 1.15 : 1);
    });
  }
}
