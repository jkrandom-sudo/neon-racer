import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import type { KeyMap } from './keyboard';

const FONT = 'Orbitron, "PingFang SC", "Microsoft YaHei", sans-serif';

export class PauseMenu {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private open = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly labels: { title: string; items: string[] },
    private readonly onPick: (index: number) => void,
  ) {}

  get isOpen(): boolean {
    return this.open;
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.index = 0;
    const dim = this.scene.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x05010f, 0.72);
    const title = this.scene.add
      .text(VIEW_W / 2, VIEW_H * 0.3, this.labels.title, { fontFamily: FONT, fontSize: '64px', color: '#22d3ee', fontStyle: 'bold' })
      .setOrigin(0.5, 0.5);
    this.objects.push(dim, title);
    this.labels.items.forEach((label, i) => {
      const item = this.scene.add
        .text(VIEW_W / 2, VIEW_H * 0.46 + i * 56, label, { fontFamily: FONT, fontSize: '30px', color: '#ffffff' })
        .setOrigin(0.5, 0.5);
      item.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.onPick(i));
      this.objects.push(item);
    });
    this.refresh();
  }

  hide(): void {
    this.open = false;
    for (const o of this.objects) o.destroy();
    this.objects.length = 0;
  }

  /** Feed the keyboard while open. Returns true when the menu is open. */
  handle(keys: KeyMap): boolean {
    if (!this.open) return false;
    const n = this.labels.items.length;
    const just = Phaser.Input.Keyboard.JustDown;
    if (just(keys.up) || just(keys.w)) this.index = (this.index + n - 1) % n;
    if (just(keys.down) || just(keys.s)) this.index = (this.index + 1) % n;
    this.refresh();
    if (just(keys.space) || just(keys.enter)) this.onPick(this.index);
    return true;
  }

  private refresh(): void {
    for (let i = 2; i < this.objects.length; i++) {
      const item = this.objects[i] as Phaser.GameObjects.Text;
      const selected = i - 2 === this.index;
      item.setColor(selected ? '#22d3ee' : '#ffffff');
      item.setScale(selected ? 1.15 : 1);
    }
  }
}
