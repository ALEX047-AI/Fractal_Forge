/**
 * Browser validation of the GPU renderer against the server reference.
 *
 * For a view it renders on the GPU (offscreen canvas) and requests the same
 * frame from the server, then reports
 *   - escape-class agreement: same escape iteration (smooth = false) or both inside,
 *     server data from POST /api/gpu/field;
 *   - inside/outside agreement;
 *   - colour agreement with POST /api/render (exact RGB and max channel diff ≤ 2);
 *   - GPU frame time (median of several draws, incl. GPU sync) and server times.
 */
import type { ColorParams, FractalParams } from '../../api/types';
import { renderRequest } from '../../lib/store';
import { buildUniforms } from './engine';
import { fetchLut } from './lut';
import { EscapeRenderer } from './renderer2d';

export interface GpuCheckResult {
  label: string;
  width: number;
  height: number;
  max_iter: number;
  api: string;
  gpu: string;
  classAgreement: number;
  insideAgreement: number;
  rgbExact: number;
  rgbNear: number;
  gpuMs: number;
  gpuMsAll: number[];
  serverComputeMs: number;
  serverRequestMs: number;
  serverCached: boolean;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

async function serverField(p: FractalParams, w: number, h: number): Promise<{ data: Float32Array; ms: number }> {
  const body = { ...p, smooth: false, width: w, height: h };
  const res = await fetch('/api/gpu/field', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`field HTTP ${res.status}`);
  const stats = JSON.parse(res.headers.get('X-FF-Stats') || '{}') as { compute_ms?: number };
  return { data: new Float32Array(await res.arrayBuffer()), ms: stats.compute_ms ?? NaN };
}

async function serverImage(p: FractalParams, c: ColorParams, w: number, h: number) {
  const t0 = performance.now();
  // the server field cache may answer a repeated request; the `cached` flag is reported with the time
  const res = await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(renderRequest(p, c, w, h, 1)) });
  if (!res.ok) throw new Error(`render HTTP ${res.status}`);
  const blob = await res.blob();
  const ms = performance.now() - t0;
  const stats = JSON.parse(res.headers.get('X-FF-Stats') || '{}') as { compute_ms?: number; cached?: boolean };
  const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  return { rgba: ctx.getImageData(0, 0, w, h).data, ms, computeMs: stats.compute_ms ?? NaN, cached: Boolean(stats.cached) };
}

export async function checkView(label: string, p: FractalParams, c: ColorParams, w = 1280, h = 800, frames = 5): Promise<GpuCheckResult> {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const made = EscapeRenderer.create(cv);
  if ('failure' in made) throw new Error(`${made.failure.reason}: ${made.failure.log}`);
  const r = made.renderer;
  try {
    const lut = await fetchLut(c);
    r.setLut(lut.key, lut.rgb, lut.size);

    // 1) escape class
    r.render(buildUniforms(p, c, w, h, 1, lut.size, 1), w, h, p.max_iter, 1);
    const cls = r.readTopDown(w, h);
    const field = await serverField(p, w, h);
    let same = 0;
    let sameInside = 0;
    for (let k = 0; k < w * h; k++) {
      const gInside = cls[k * 4 + 2] === 255;
      const gIter = cls[k * 4] * 256 + cls[k * 4 + 1];
      const s = field.data[k];
      const sInside = Number.isNaN(s);
      if (gInside === sInside) sameInside++;
      if (gInside ? sInside : !sInside && Math.round(s) === gIter) same++;
    }

    // 2) colour + timing
    const u = buildUniforms(p, c, w, h, 1, lut.size, 0);
    const times: number[] = [];
    for (let i = 0; i < frames; i++) times.push(r.render(u, w, h, p.max_iter, 1));
    const gpuRgba = r.readTopDown(w, h);
    const img = await serverImage(p, c, w, h);
    let exact = 0;
    let near = 0;
    for (let k = 0; k < w * h; k++) {
      const d = Math.max(
        Math.abs(gpuRgba[k * 4] - img.rgba[k * 4]),
        Math.abs(gpuRgba[k * 4 + 1] - img.rgba[k * 4 + 1]),
        Math.abs(gpuRgba[k * 4 + 2] - img.rgba[k * 4 + 2])
      );
      if (d === 0) exact++;
      if (d <= 2) near++;
    }
    const n = w * h;
    return {
      label, width: w, height: h, max_iter: p.max_iter, api: r.api, gpu: r.gpu,
      classAgreement: same / n, insideAgreement: sameInside / n, rgbExact: exact / n, rgbNear: near / n,
      gpuMs: median(times), gpuMsAll: times.map((x) => Math.round(x * 10) / 10),
      serverComputeMs: field.ms, serverRequestMs: img.ms, serverCached: img.cached
    };
  } finally {
    r.dispose();
    (cv.getContext('webgl2') || cv.getContext('webgl'))?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
