import Phaser from 'phaser';
import { services } from '../game/services';
import { buildSoundBank, type SoundId } from './soundBank';

type LoopId = 'engine' | 'skid' | 'nitro';

let scene: Phaser.Scene | null = null;
let ready = false;
let music: Phaser.Sound.WebAudioSound | null = null;
const loops = new Map<LoopId, { sound: Phaser.Sound.WebAudioSound; level: number }>();

const sfxLevel = (): number => {
  const s = services.settings.get();
  return s.sfx ? s.volume / 10 : 0;
};
const musicLevel = (): number => {
  const s = services.settings.get();
  return s.music ? (s.volume / 10) * 0.6 : 0;
};

/** Generate every buffer and register it with Phaser. Call once, from BootScene. */
export function initAudio(bootScene: Phaser.Scene, muted: boolean): void {
  scene = bootScene;
  if (muted) return;
  const manager = bootScene.sound as Phaser.Sound.WebAudioSoundManager;
  if (!manager.context) return; // no Web Audio: stay silent
  const bank = buildSoundBank(manager.context.sampleRate);
  for (const id of Object.keys(bank) as SoundId[]) {
    const { channels } = bank[id];
    const buffer = manager.context.createBuffer(channels.length, channels[0].length, manager.context.sampleRate);
    channels.forEach((data, c) => buffer.copyToChannel(new Float32Array(data), c));
    bootScene.cache.audio.add(id, buffer);
  }
  ready = true;
}

export function playSfx(id: SoundId, volume = 1): void {
  if (!ready || !scene || sfxLevel() === 0) return;
  scene.sound.play(id, { volume: volume * sfxLevel() });
}

/** Drive a looping sound. `level` is 0..1 before the settings volume. */
export function setLoop(id: LoopId, level: number, rate = 1): void {
  if (!ready || !scene) return;
  let entry = loops.get(id);
  if (!entry) {
    entry = { sound: scene.sound.add(id, { loop: true, volume: 0 }) as Phaser.Sound.WebAudioSound, level };
    loops.set(id, entry);
    entry.sound.play();
  }
  entry.level = level;
  entry.sound.setVolume(level * sfxLevel());
  entry.sound.setRate(rate);
}

export function stopLoops(): void {
  for (const entry of loops.values()) entry.sound.destroy();
  loops.clear();
}

export function startMusic(): void {
  if (!ready || !scene || music) return;
  music = scene.sound.add('music', { loop: true, volume: musicLevel() }) as Phaser.Sound.WebAudioSound;
  music.play();
}

export function refreshVolumes(): void {
  if (music) music.setVolume(musicLevel());
  for (const entry of loops.values()) entry.sound.setVolume(entry.level * sfxLevel());
}

export function pauseAudio(): void {
  scene?.sound.pauseAll();
}

export function resumeAudio(): void {
  scene?.sound.resumeAll();
}
