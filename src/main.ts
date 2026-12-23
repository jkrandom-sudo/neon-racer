import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';

class PlaceholderScene extends Phaser.Scene {
  create(): void {
    this.add.text(40, 40, 'NEON RACER', { fontFamily: 'Orbitron, sans-serif', fontSize: '48px', color: '#22d3ee' });
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 1280,
  height: 720,
  backgroundColor: '#05010f',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [PlaceholderScene],
});
