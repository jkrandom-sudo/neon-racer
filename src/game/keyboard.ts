import Phaser from 'phaser';
import type { InputState } from '../core/types';

export interface KeyMap {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  a: Phaser.Input.Keyboard.Key;
  d: Phaser.Input.Keyboard.Key;
  w: Phaser.Input.Keyboard.Key;
  s: Phaser.Input.Keyboard.Key;
  space: Phaser.Input.Keyboard.Key;
  shift: Phaser.Input.Keyboard.Key;
  n: Phaser.Input.Keyboard.Key;
  p: Phaser.Input.Keyboard.Key;
  esc: Phaser.Input.Keyboard.Key;
  enter: Phaser.Input.Keyboard.Key;
}

export function bindKeys(scene: Phaser.Scene): KeyMap {
  const kb = scene.input.keyboard;
  if (!kb) throw new Error('keyboard input is not available');
  const c = Phaser.Input.Keyboard.KeyCodes;
  return kb.addKeys({
    left: c.LEFT,
    right: c.RIGHT,
    up: c.UP,
    down: c.DOWN,
    a: c.A,
    d: c.D,
    w: c.W,
    s: c.S,
    space: c.SPACE,
    shift: c.SHIFT,
    n: c.N,
    p: c.P,
    esc: c.ESC,
    enter: c.ENTER,
  }) as KeyMap;
}

export function readKeys(keys: KeyMap, out: InputState): void {
  out.steer = (keys.right.isDown || keys.d.isDown ? 1 : 0) - (keys.left.isDown || keys.a.isDown ? 1 : 0);
  out.throttle = keys.up.isDown || keys.w.isDown;
  out.brake = keys.down.isDown || keys.s.isDown;
  out.drift = keys.space.isDown;
  out.nitro = keys.shift.isDown || keys.n.isDown;
}

/**
 * Event-driven key handling for menus. Listen to DOM events directly: Phaser
 * synchronously replays its pending key queue on each DOM event, which can
 * dispatch the same keydown more than once before the queue is cleared.
 * Returns a disposer that removes the listener.
 */
export function onKeys(scene: Phaser.Scene, handler: (code: number) => void): () => void {
  const listener = (event: KeyboardEvent): void => {
    if (event.repeat || !scene.sys.isActive()) return;
    handler(event.keyCode);
  };
  window.addEventListener('keydown', listener);
  return () => window.removeEventListener('keydown', listener);
}

export const KEY = Phaser.Input.Keyboard.KeyCodes;
