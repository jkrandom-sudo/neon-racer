import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';
import { PreviewScene } from './game/PreviewScene';

const params = new URLSearchParams(location.search);

async function start(): Promise<void> {
  try {
    await document.fonts.load('700 16px Orbitron');
  } catch {
    // Font failed to load; text falls back to the system sans-serif.
  }
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: '#05010f',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: params.has('preview') ? [PreviewScene] : [],
  });
}

void start();
