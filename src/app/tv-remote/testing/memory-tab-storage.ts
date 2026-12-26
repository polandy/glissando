import type { TabStorage } from "../tv-remote-holder";

/** A `sessionStorage` stand-in that forgets with the test. */
export function createTabStorage(initial: Record<string, string> = {}): TabStorage {
  const entries = new Map(Object.entries(initial));
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  };
}
