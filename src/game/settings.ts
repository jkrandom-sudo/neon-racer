import type { Storage } from '../core/records';
import { getLang, setLang, type Lang } from './i18n';

export interface Settings {
  lang: Lang;
  volume: number; // 0..10
  music: boolean;
  sfx: boolean;
  bloom: boolean;
}

const KEY = 'neon-racer.settings.v1';

function sanitize(raw: unknown): Partial<Settings> {
  if (typeof raw !== 'object' || raw === null) return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<Settings> = {};
  if (r.lang === 'zh' || r.lang === 'en') out.lang = r.lang;
  if (typeof r.volume === 'number' && Number.isInteger(r.volume) && r.volume >= 0 && r.volume <= 10) out.volume = r.volume;
  if (typeof r.music === 'boolean') out.music = r.music;
  if (typeof r.sfx === 'boolean') out.sfx = r.sfx;
  if (typeof r.bloom === 'boolean') out.bloom = r.bloom;
  return out;
}

export class SettingsStore {
  private data: Settings;

  constructor(
    private readonly storage: Storage | null,
    langOverride: Lang | null,
  ) {
    let stored: Partial<Settings> = {};
    try {
      const raw = storage?.getItem(KEY);
      stored = raw ? sanitize(JSON.parse(raw)) : {};
    } catch {
      stored = {};
    }
    this.data = { lang: getLang(), volume: 7, music: true, sfx: true, bloom: true, ...stored };
    if (langOverride) this.data.lang = langOverride;
    setLang(this.data.lang);
  }

  get(): Settings {
    return { ...this.data };
  }

  set(patch: Partial<Settings>): void {
    this.data = { ...this.data, ...patch };
    setLang(this.data.lang);
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage blocked: settings last for this session only.
    }
  }
}
