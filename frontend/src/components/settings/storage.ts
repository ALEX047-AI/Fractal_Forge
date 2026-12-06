/** Browser-side storage helpers for the Settings page (pure, testable with jsdom). */
export const STATE_KEY = 'fractalforge.v2';
export const PREFIX = 'fractalforge.';

/** Keys owned by FractalForge in this browser (main state + per-feature keys such as learning progress). */
export function ownedKeys(storage: Storage): string[] {
  const out: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (k?.startsWith(PREFIX)) out.push(k);
  }
  return out.sort();
}

export function usedBytes(storage: Storage): number {
  return ownedKeys(storage).reduce((sum, k) => sum + k.length + (storage.getItem(k) || '').length, 0) * 2; // UTF-16
}

export function clearOwned(storage: Storage): string[] {
  const keys = ownedKeys(storage);
  for (const k of keys) storage.removeItem(k);
  return keys;
}

export const EXPORT_PRESETS: { label: string; w: number; h: number }[] = [
  { label: 'Full HD', w: 1920, h: 1080 },
  { label: '4K UHD', w: 3840, h: 2160 },
  { label: '8K UHD', w: 7680, h: 4320 },
  { label: 'A4 300 dpi', w: 3508, h: 2480 },
  { label: '1:1 4096', w: 4096, h: 4096 }
];

/** Whether an export size fits the server limits (null limits = unknown, accept). */
export function exportFits(
  w: number,
  h: number,
  limits?: { max_export_pixels: number; max_side: number } | null
): boolean {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16) return false;
  if (!limits) return true;
  return w <= limits.max_side && h <= limits.max_side && w * h <= limits.max_export_pixels;
}
