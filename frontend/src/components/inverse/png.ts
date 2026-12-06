/** Browser glue: masks ⇄ greyscale PNG data URLs (via <canvas>). Pure parts live in mask.ts. */
import { maskToRgba, rgbaToMask } from './mask';

function canvas2d(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas 2D is not available');
  return ctx;
}

/** Encode a square mask as a PNG data URL of exactly size×size pixels (white = inside). */
export function encodeMask(m: Uint8Array, size: number): string {
  const ctx = canvas2d(size, size);
  const img = ctx.createImageData(size, size);
  img.data.set(maskToRgba(m));
  ctx.putImageData(img, 0, 0);
  return ctx.canvas.toDataURL('image/png');
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = src;
  });
}

/**
 * Decode a mask PNG. When `size` is given the image is drawn scaled (nearest) to size×size,
 * otherwise its own width is used (masks are square).
 */
export async function decodeMask(src: string, size?: number): Promise<{ mask: Uint8Array; size: number }> {
  const img = await loadImage(src);
  const n = size || img.naturalWidth;
  const ctx = canvas2d(n, n);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, n, n);
  ctx.drawImage(img, 0, 0, n, n);
  return { mask: rgbaToMask(ctx.getImageData(0, 0, n, n).data), size: n };
}

export function dataUrlToBlob(url: string): Blob {
  const [head, body] = url.split(',', 2);
  const mime = /data:([^;]+)/.exec(head)?.[1] || 'application/octet-stream';
  const bin = atob(body || '');
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
