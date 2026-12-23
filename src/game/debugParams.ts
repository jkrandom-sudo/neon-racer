export interface DebugParams {
  track: number | null; // set it to skip the menus and jump straight into a race
  car: number | null;
  difficulty: number | null;
  laps: number | null;
  autopilot: boolean;
  timescale: number;
  nitro: boolean; // keep the nitro tank full
  lang: 'zh' | 'en' | null;
  mute: boolean;
  bloom: boolean | null;
  debug: boolean; // expose window.__neon for tests
  preview: boolean;
}

export function readDebugParams(): DebugParams {
  const q = new URLSearchParams(location.search);
  const int = (key: string): number | null => {
    const raw = q.get(key);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  };
  const lang = q.get('lang');
  return {
    track: int('track'),
    car: int('car'),
    difficulty: int('difficulty'),
    laps: int('laps'),
    autopilot: q.get('autopilot') === '1',
    timescale: Math.max(1, int('timescale') ?? 1),
    nitro: q.get('nitro') === '1',
    lang: lang === 'zh' || lang === 'en' ? lang : null,
    mute: q.get('mute') === '1',
    bloom: q.get('bloom') === '0' ? false : q.get('bloom') === '1' ? true : null,
    debug: q.get('debug') === '1',
    preview: q.has('preview'),
  };
}
