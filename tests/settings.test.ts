import { describe, expect, it } from 'vitest';
import type { Storage } from '../src/core/records';
import { SettingsStore } from '../src/game/settings';
import { MemoryStorage } from './helpers';

describe('SettingsStore', () => {
  it('uses defaults when nothing is stored', () => {
    const s = new SettingsStore(new MemoryStorage(), null).get();
    expect(s.volume).toBe(7);
    expect(s.music).toBe(true);
    expect(s.sfx).toBe(true);
    expect(s.bloom).toBe(true);
    expect(['zh', 'en']).toContain(s.lang);
  });
  it('persists changes across instances', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage, null).set({ volume: 3, music: false, bloom: false });
    const again = new SettingsStore(storage, null).get();
    expect(again.volume).toBe(3);
    expect(again.music).toBe(false);
    expect(again.bloom).toBe(false);
    expect(again.sfx).toBe(true);
  });
  it('lets the debug parameter override the stored language', () => {
    const storage = new MemoryStorage();
    new SettingsStore(storage, null).set({ lang: 'zh' });
    expect(new SettingsStore(storage, 'en').get().lang).toBe('en');
  });
  it('ignores junk in storage and survives blocked writes', () => {
    const junk = new MemoryStorage();
    junk.setItem('neon-racer.settings.v1', JSON.stringify({ volume: 99, music: 'yes', lang: 'fr' }));
    const s = new SettingsStore(junk, null).get();
    expect(s.volume).toBe(7);
    expect(s.music).toBe(true);
    expect(['zh', 'en']).toContain(s.lang);
    const blocked: Storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => new SettingsStore(blocked, null).set({ volume: 1 })).not.toThrow();
    expect(new SettingsStore(null, null).get().volume).toBe(7);
  });
});
