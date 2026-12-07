import type { StorageAdapter } from './index';

const KEY = 'japones:progress';

export const localStorageAdapter: StorageAdapter = {
  load() {
    const text = window.localStorage.getItem(KEY);
    if (text === null) return null;
    return JSON.parse(text) as unknown;
  },
  loadRaw() {
    return window.localStorage.getItem(KEY);
  },
  save(data) {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  },
  backupRaw(text) {
    window.localStorage.setItem(`${KEY}:corrupto:${Date.now()}`, text);
  },
};
