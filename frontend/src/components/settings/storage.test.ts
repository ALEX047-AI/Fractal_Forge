import { beforeEach, describe, expect, it } from 'vitest';
import { clearOwned, exportFits, ownedKeys, usedBytes } from './storage';

/** In-memory Storage (Node's own global localStorage may shadow jsdom's in recent Node versions). */
class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

let localStorage: Storage;

describe('settings storage helpers', () => {
  beforeEach(() => {
    localStorage = new MemoryStorage();
  });
  it('only touches fractalforge.* keys', () => {
    localStorage.setItem('fractalforge.v2', '{"a":1}');
    localStorage.setItem('fractalforge.learn.read', '["intro"]');
    localStorage.setItem('other.app', 'x');
    expect(ownedKeys(localStorage)).toEqual(['fractalforge.learn.read', 'fractalforge.v2']);
    expect(usedBytes(localStorage)).toBeGreaterThan(0);
    expect(clearOwned(localStorage)).toHaveLength(2);
    expect(localStorage.getItem('other.app')).toBe('x');
    expect(ownedKeys(localStorage)).toEqual([]);
  });
  it('checks export size against server limits', () => {
    const limits = { max_export_pixels: 67108864, max_side: 8192 };
    expect(exportFits(3840, 2160, limits)).toBe(true);
    expect(exportFits(9000, 100, limits)).toBe(false);
    expect(exportFits(8192, 8192, limits)).toBe(true);
    expect(exportFits(8192, 8193, limits)).toBe(false);
    expect(exportFits(1.5, 100, null)).toBe(false);
  });
});
