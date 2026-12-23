import { Records } from '../core/records';
import type { Lang } from './i18n';
import { SettingsStore } from './settings';
import { browserStorage } from './storage';

/** Shared singletons, created once in BootScene. */
export const services = {
  settings: null as unknown as SettingsStore,
  records: null as unknown as Records,
  /** Last choices made in the garage and track select; remembered for the session. */
  selection: { car: 0, difficulty: 1, track: 0 },
};

export function initServices(langOverride: Lang | null): void {
  const storage = browserStorage();
  services.settings = new SettingsStore(storage, langOverride);
  services.records = new Records(storage);
}
