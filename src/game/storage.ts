import type { Storage } from '../core/records';

/** localStorage when it works, otherwise null (private mode, blocked storage). */
export function browserStorage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__neon_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}
