import '@fontsource/orbitron/700.css';
import Phaser from 'phaser';
import { RaceScene } from './game/RaceScene';
import { PreviewScene } from './game/PreviewScene';
import { readDebugParams } from './game/debugParams';

const params = readDebugParams();

async function start(): Promise<void> {
  try {
    await document.fonts.load('700 16px Orbitron');
  } catch {
    // Font failed to load; text falls back to the system sans-serif.
  }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1280,
    height: 720,
    backgroundColor: '#05010f',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: params.preview ? [PreviewScene] : params.track !== null ? [RaceScene] : [],
  });
  if (params.debug) (window as unknown as { __neon?: unknown }).__neon = { game };
}

void start();
