import Phaser from 'phaser';
import { VIEW_W } from '../config';
import { DIFFICULTIES } from '../core/difficulty';
import { TRACKS, buildTrack } from '../core/tracks';
import type { TrackRecord } from '../core/records';
import { getWorldAssets } from '../render/assets';
import { formatTime } from './format';
import { t, type StringKey } from './i18n';
import { bindKeys, KEY, onKeys, type KeyMap } from './keyboard';
import { CJK_FONT, NUM_FONT, menuBackground, neonTitle } from './menuKit';
import { services } from './services';

const CARD_W = 380;
const CARD_Y = 380;

export class TrackSelectScene extends Phaser.Scene {
  constructor() {
    super('TrackSelectScene');
  }

  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private index = 0;
  private readonly cards: Phaser.GameObjects.Container[] = [];
  private frame!: Phaser.GameObjects.Graphics;
  private disposeKeys!: () => void;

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
    this.disposeKeys = onKeys(this, (code) => {
      const n = TRACKS.length;
      let moved = false;
      if (code === KEY.LEFT || code === KEY.A) {
        this.index = (this.index + n - 1) % n;
        moved = true;
      }
      if (code === KEY.RIGHT || code === KEY.D) {
        this.index = (this.index + 1) % n;
        moved = true;
      }
      if (moved) {
        this.bg = menuBackground(this, TRACKS[this.index].id);
        this.refresh();
      }
      if (code === KEY.ENTER || code === KEY.SPACE) {
        services.selection.track = this.index;
        this.scene.start('RaceScene');
      } else if (code === KEY.ESC) {
        this.scene.start('GarageScene');
      }
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.disposeKeys());
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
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
