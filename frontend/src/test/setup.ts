import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Node 25 exposes a stub global localStorage when --localstorage-file is omitted.
// Ensure a working Web Storage implementation is available for jsdom tests.
const createMemoryStorage = (): Storage => {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
};

if (typeof globalThis.localStorage?.getItem !== 'function') {
  const memLocal = createMemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: memLocal, configurable: true, writable: true });
  Object.defineProperty(window, 'localStorage', { value: memLocal, configurable: true, writable: true });
}

if (typeof globalThis.sessionStorage?.getItem !== 'function') {
  const memSession = createMemoryStorage();
  Object.defineProperty(globalThis, 'sessionStorage', { value: memSession, configurable: true, writable: true });
  Object.defineProperty(window, 'sessionStorage', { value: memSession, configurable: true, writable: true });
}

// JSDOM does not implement scrollIntoView
window.HTMLElement.prototype.scrollIntoView = vi.fn();

