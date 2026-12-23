import Phaser from 'phaser';
import { VIEW_W } from '../config';
import type { SubmitResult } from '../core/records';
import { TRACKS } from '../core/tracks';
import { formatTime } from './format';
import { t } from './i18n';
import { bindKeys, type KeyMap } from './keyboard';
import { CJK_FONT, MenuList, NUM_FONT, menuBackground, neonTitle } from './menuKit';

export interface ResultData {
  trackIndex: number;
  carIndex: number;
  difficultyIndex: number;
  position: number;
  rows: { name: string; isPlayer: boolean; time: number | null }[];
  lapTimes: number[];
  bestLap: number;
  record: SubmitResult;
}

export class ResultScene extends Phaser.Scene {
  private keys!: KeyMap;
  private bg!: (delta: number) => void;
  private list!: MenuList;

  constructor() {
    super('ResultScene');
  }

  create(data: ResultData): void {
    this.keys = bindKeys(this);
    this.bg = menuBackground(this, TRACKS[data.trackIndex].id);
    neonTitle(this, VIEW_W / 2, 70, t('result.title'), 52);
    this.add
      .text(VIEW_W / 2, 146, t('result.place', { n: data.position }), {
        fontFamily: NUM_FONT,
        fontSize: '44px',
        color: data.position === 1 ? '#fde047' : '#22d3ee',
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0.5);

    const left = 300;
    const cols = [0, 150, 330];
    ['#', t('result.driver'), t('result.time')].forEach((label, i) => {
      this.add.text(left + cols[i], 210, label, { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(i === 0 ? 0 : 0.5, 0.5);
    });
    data.rows.forEach((row, i) => {
      const y = 246 + i * 34;
      const colour = row.isPlayer ? '#22d3ee' : '#e2e8f0';
      this.add.text(left + cols[0], y, String(i + 1), { fontFamily: NUM_FONT, fontSize: '22px', color: colour }).setOrigin(0, 0.5);
      this.add.text(left + cols[1], y, row.name, { fontFamily: NUM_FONT, fontSize: '22px', color: colour }).setOrigin(0.5, 0.5);
      this.add
        .text(left + cols[2], y, row.time === null ? t('result.dnf') : formatTime(row.time), { fontFamily: NUM_FONT, fontSize: '22px', color: colour })
        .setOrigin(0.5, 0.5);
    });

    const right = 900;
    this.add.text(right, 210, `${t('result.bestLap')}  ${formatTime(data.bestLap)}`, { fontFamily: CJK_FONT, fontSize: '22px', color: '#ffffff' }).setOrigin(0.5, 0.5);
    data.lapTimes.forEach((time, i) => {
      this.add.text(right, 250 + i * 32, `${t('result.lap', { n: i + 1 })}  ${formatTime(time)}`, { fontFamily: NUM_FONT, fontSize: '20px', color: '#cbd5e1' }).setOrigin(0.5, 0.5);
    });
    const flags: string[] = [];
    if (data.record.newBestRace) flags.push(t('result.newBestRace'));
    if (data.record.newBestLap) flags.push(t('result.newBestLap'));
    if (data.record.rank !== null) flags.push(t('result.onBoard', { n: data.record.rank }));
    flags.forEach((line, i) => {
      this.add.text(right, 370 + i * 34, line, { fontFamily: CJK_FONT, fontSize: '20px', color: '#fde047' }).setOrigin(0.5, 0.5);
    });

    this.list = new MenuList(
      this,
      VIEW_W / 2,
      560,
      [
        { text: () => t('result.retry'), action: () => this.scene.start('RaceScene') },
        { text: () => t('result.tracks'), action: () => this.scene.start('TrackSelectScene') },
      ],
      () => this.scene.start('TrackSelectScene'),
      52,
      '28px',
    );
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    this.list.handle(this.keys);
  }
}
