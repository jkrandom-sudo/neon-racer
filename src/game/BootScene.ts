import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { TRACKS } from '../core/tracks';
import { getWorldAssets } from '../render/assets';
import { readDebugParams } from './debugParams';
import { NUM_FONT } from './menuKit';
import { initServices } from './services';
import { initAudio } from '../audio/audio';

/** Builds every theme's art, then hands over to the menu or straight into a race. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create(): void {
    const params = readDebugParams();
    initServices(params.lang);
    initAudio(this, params.mute);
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
