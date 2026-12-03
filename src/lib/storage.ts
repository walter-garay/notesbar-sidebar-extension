import type { SupportedStorage } from '@supabase/supabase-js';

const hasChromeStorage =
  typeof chrome !== 'undefined' &&
  typeof chrome.storage !== 'undefined' &&
  typeof chrome.storage.local !== 'undefined';

/**
 * Persists Supabase auth sessions in chrome.storage.local when running
 * inside Chrome/Brave, falling back to localStorage during local Vite dev.
 */
export const extensionStorage: SupportedStorage = {
  async getItem(key: string): Promise<string | null> {
    if (hasChromeStorage) {
      const result = await chrome.storage.local.get(key);
      const value = result[key];
      return typeof value === 'string' ? value : null;
    }
    return window.localStorage.getItem(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (hasChromeStorage) {
      await chrome.storage.local.set({ [key]: value });
      return;
    }
    window.localStorage.setItem(key, value);
  },

  async removeItem(key: string): Promise<void> {
    if (hasChromeStorage) {
      await chrome.storage.local.remove(key);
      return;
    }
    window.localStorage.removeItem(key);
  },
};
