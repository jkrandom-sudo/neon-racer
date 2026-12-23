import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { KEY, onKeys } from './keyboard';

const FONT = 'Orbitron, "PingFang SC", "Microsoft YaHei", sans-serif';

export class PauseMenu {
  readonly objects: Phaser.GameObjects.GameObject[] = [];
  private index = 0;
  private open = false;
  private dispose?: () => void;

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
    this.dispose = onKeys(this.scene, (code) => this.handleCode(code));
  }

  hide(): void {
    this.open = false;
    this.dispose?.();
    this.dispose = undefined;
    for (const o of this.objects) o.destroy();
    this.objects.length = 0;
  }

  private handleCode(code: number): void {
    if (!this.open) return;
    const n = this.labels.items.length;
    if (code === KEY.UP || code === KEY.W) this.index = (this.index + n - 1) % n;
    if (code === KEY.DOWN || code === KEY.S) this.index = (this.index + 1) % n;
    this.refresh();
    if (code === KEY.SPACE || code === KEY.ENTER) this.onPick(this.index);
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
