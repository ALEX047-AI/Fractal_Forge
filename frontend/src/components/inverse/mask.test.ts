import {
  UndoStack,
  cloneLayers,
  compositeRgba,
  countInside,
  coverage,
  emptyLayers,
  emptyMask,
  fillRect,
  floodFill,
  invertMask,
  maskToRgba,
  masksEqual,
  pointerToMask,
  resample,
  resampleLayers,
  rgbaToMask,
  stampDisc,
  strokeLine
} from './mask';

describe('brush rasterisation', () => {
  it('stamps a disc of the expected area', () => {
    const m = emptyMask(64);
    const changed = stampDisc(m, 64, 32, 32, 10, 1);
    expect(changed).toBe(countInside(m));
    // area ≈ πr² within a few percent
    expect(Math.abs(countInside(m) - Math.PI * 100) / (Math.PI * 100)).toBeLessThan(0.05);
    expect(m[32 * 64 + 32]).toBe(1);
    expect(m[0]).toBe(0);
  });
  it('a radius-0.5 stamp sets exactly one pixel', () => {
    const m = emptyMask(8);
    stampDisc(m, 8, 3.5, 4.5, 0.5, 1);
    expect(countInside(m)).toBe(1);
    expect(m[4 * 8 + 3]).toBe(1);
  });
  it('clips at the borders', () => {
    const m = emptyMask(16);
    stampDisc(m, 16, 0, 0, 5, 1);
    expect(countInside(m)).toBeGreaterThan(10);
    expect(m.length).toBe(256);
  });
  it('erasing restores zeros and reports no change on a second pass', () => {
    const m = emptyMask(32);
    stampDisc(m, 32, 16, 16, 6, 1);
    stampDisc(m, 32, 16, 16, 6, 0);
    expect(countInside(m)).toBe(0);
    expect(stampDisc(m, 32, 16, 16, 6, 0)).toBe(0);
  });
  it('strokes have no gaps along a long line', () => {
    const m = emptyMask(128);
    strokeLine(m, 128, 5, 64, 120, 64, 1.5, 1);
    for (let x = 6; x < 120; x++) expect(m[64 * 128 + x]).toBe(1);
  });
  it('diagonal strokes are connected', () => {
    const m = emptyMask(64);
    strokeLine(m, 64, 2, 2, 60, 60, 1, 1);
    for (let i = 3; i < 60; i++) expect(m[i * 64 + i]).toBe(1);
  });
  it('fills a rectangle regardless of corner order', () => {
    const m = emptyMask(20);
    expect(fillRect(m, 20, 15, 12, 5, 2, 1)).toBe(11 * 11);
    expect(m[2 * 20 + 5]).toBe(1);
    expect(m[12 * 20 + 15]).toBe(1);
    expect(m[1 * 20 + 5]).toBe(0);
  });
  it('flood fill stays inside a closed outline', () => {
    const m = emptyMask(20);
    fillRect(m, 20, 4, 4, 15, 15, 1);
    fillRect(m, 20, 5, 5, 14, 14, 0); // ring
    const n = floodFill(m, 20, 10, 10, 1);
    expect(n).toBe(10 * 10);
    expect(m[0]).toBe(0);
    expect(floodFill(m, 20, 10, 10, 1)).toBe(0);
    expect(floodFill(m, 20, -1, 3, 1)).toBe(0);
  });
  it('inverts', () => {
    const m = emptyMask(4);
    m[0] = 1;
    invertMask(m);
    expect(countInside(m)).toBe(15);
    expect(coverage(m)).toBeCloseTo(15 / 16);
  });
  it('maps pointer coordinates to mask pixels', () => {
    expect(pointerToMask(256, 128, 512, 512, 128)).toEqual({ x: 64, y: 32 });
  });
});

describe('mask encode / decode', () => {
  it('round-trips through RGBA', () => {
    const m = emptyMask(16);
    stampDisc(m, 16, 8, 8, 4, 1);
    const rgba = maskToRgba(m);
    expect(rgba.length).toBe(16 * 16 * 4);
    expect(rgba[3]).toBe(255);
    expect(masksEqual(rgbaToMask(rgba), m)).toBe(true);
  });
  it('uses the >127 rule and treats transparency as outside', () => {
    const px = new Uint8ClampedArray([127, 127, 127, 255, 128, 128, 128, 255, 255, 255, 255, 0]);
    expect(Array.from(rgbaToMask(px))).toEqual([0, 1, 0]);
  });
  it('resamples with nearest neighbour', () => {
    const m = emptyMask(4);
    m[0] = 1; // top-left pixel
    const up = resample(m, 4, 8);
    expect(countInside(up)).toBe(4);
    expect(up[0]).toBe(1);
    expect(up[9]).toBe(1);
    const down = resample(up, 8, 4);
    expect(masksEqual(down, m)).toBe(true);
    const l = emptyLayers(4);
    l.roi[15] = 1;
    const r = resampleLayers(l, 8);
    expect(r.size).toBe(8);
    expect(r.roi[63]).toBe(1);
  });
});

describe('overlay compositing', () => {
  it('draws target white with the requested opacity and leaves empty pixels transparent', () => {
    const l = emptyLayers(2);
    l.target[0] = 1;
    const out = compositeRgba(l, { opacity: 0.5 });
    expect(Array.from(out.slice(0, 4))).toEqual([255, 255, 255, 128]);
    expect(out[7]).toBe(0);
  });
  it('tints ROI and protected areas and shows the source underlay', () => {
    const l = emptyLayers(2);
    l.roi[1] = 1;
    l.protected[2] = 1;
    const src = emptyMask(2);
    src[3] = 1;
    const out = compositeRgba(l, { opacity: 1, source: src, showSource: true, solid: true });
    expect(out[4 + 2]).toBeGreaterThan(out[4]); // cyan-ish: blue > red
    expect(out[8]).toBeGreaterThan(out[8 + 2]); // amber: red > blue
    expect(out[12 + 2]).toBeGreaterThan(0); // violet underlay
    expect(out[3]).toBe(255); // solid background
  });
});

describe('undo stack', () => {
  const edit = (l: ReturnType<typeof emptyLayers>, i: number) => {
    const n = cloneLayers(l);
    n.target[i] = 1;
    return n;
  };
  it('undoes and redoes edits in order', () => {
    const s = new UndoStack(60);
    let cur = emptyLayers(4);
    s.push(cur);
    cur = edit(cur, 0);
    s.push(cur);
    cur = edit(cur, 1);
    expect(countInside(cur.target)).toBe(2);
    cur = s.undo(cur)!;
    expect(countInside(cur.target)).toBe(1);
    cur = s.undo(cur)!;
    expect(countInside(cur.target)).toBe(0);
    expect(s.undo(cur)).toBeNull();
    cur = s.redo(cur)!;
    cur = s.redo(cur)!;
    expect(countInside(cur.target)).toBe(2);
    expect(s.redo(cur)).toBeNull();
  });
  it('a new edit clears the redo branch', () => {
    const s = new UndoStack();
    let cur = emptyLayers(4);
    s.push(cur);
    cur = edit(cur, 0);
    cur = s.undo(cur)!;
    expect(s.canRedo).toBe(true);
    s.push(cur);
    cur = edit(cur, 3);
    expect(s.canRedo).toBe(false);
  });
  it('keeps at least 50 steps and drops the oldest beyond the limit', () => {
    const s = new UndoStack(60);
    let cur = emptyLayers(8);
    for (let i = 0; i < 64; i++) {
      s.push(cur);
      cur = edit(cur, i);
    }
    expect(s.depth).toBe(60);
    let steps = 0;
    for (let r = s.undo(cur); r; r = s.undo(cur)) {
      cur = r;
      steps++;
    }
    expect(steps).toBeGreaterThanOrEqual(50);
    expect(countInside(cur.target)).toBe(4); // the 4 oldest edits are beyond the limit
  });
  it('snapshots are independent copies', () => {
    const s = new UndoStack();
    const cur = emptyLayers(4);
    s.push(cur);
    cur.target[0] = 1; // mutate after push
    const prev = s.undo(cur)!;
    expect(prev.target[0]).toBe(0);
  });
});
