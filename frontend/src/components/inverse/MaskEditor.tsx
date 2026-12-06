/**
 * Square mask editor: Target / ROI / Protected layers drawn over the source render.
 * Mask pixels map 1:1 to the viewport (row 0 = top), so edits stay aligned with the
 * mathematical view that the backend searches in.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brush,
  Eraser,
  FlipVertical2,
  Focus,
  Layers as LayersIcon,
  PaintBucket,
  Redo2,
  RotateCcw,
  Shield,
  SquareDashed,
  Trash2,
  Undo2
} from 'lucide-react';
import { useFF } from '../../lib/store';
import { Button, Chip, IconButton, Slider, Toggle } from '../ui';
import { cn } from '../../lib/cn';
import {
  compositeRgba,
  countInside,
  fillRect,
  floodFill,
  invertMask,
  pointerToMask,
  strokeLine,
  type LayerId,
  type Layers
} from './mask';
import type { LayersHandle } from './useLayers';

export type Tool = 'brush' | 'eraser' | 'roi' | 'roiRect' | 'protect' | 'fill';
const TOOLS: { id: Tool; icon: typeof Brush; key: string }[] = [
  { id: 'brush', icon: Brush, key: 'B' },
  { id: 'eraser', icon: Eraser, key: 'E' },
  { id: 'fill', icon: PaintBucket, key: 'F' },
  { id: 'roi', icon: Focus, key: 'R' },
  { id: 'roiRect', icon: SquareDashed, key: 'R ×2' },
  { id: 'protect', icon: Shield, key: 'P' }
];

export interface SourceMask {
  mask: Uint8Array;
  size: number;
}

export const MAX_RADIUS = 48;

function layerOf(tool: Tool): LayerId {
  return tool === 'roi' || tool === 'roiRect' ? 'roi' : tool === 'protect' ? 'protected' : 'target';
}

export default function MaskEditor({
  ed,
  source,
  underlay,
  underlayContain,
  active,
  loading
}: {
  ed: LayersHandle;
  source: SourceMask | null;
  /** colour render (or uploaded image) shown below the mask */
  underlay: string | null;
  /** letter-box the underlay (uploaded images) instead of stretching it */
  underlayContain?: boolean;
  /** keyboard shortcuts are active */
  active: boolean;
  loading?: boolean;
}) {
  const { t } = useFF();
  const [tool, setTool] = useState<Tool>('brush');
  const [radius, setRadius] = useState(6);
  const [opacity, setOpacity] = useState(0.55);
  const [showSource, setShowSource] = useState(true);
  const [showRender, setShowRender] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; erase: boolean; sx: number; sy: number } | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const layers = ed.layers;
  const size = layers.size;

  const redraw = useCallback(() => {
    const c = canvasRef.current;
    const l = ed.get();
    if (!c) return;
    if (c.width !== l.size) {
      c.width = l.size;
      c.height = l.size;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(l.size, l.size);
    const src = source?.size === l.size ? source.mask : null;
    img.data.set(compositeRgba(l, { opacity, source: src, showSource, solid: !showRender || !underlay }));
    ctx.putImageData(img, 0, 0);
  }, [ed, source, opacity, showSource, showRender, underlay]);

  useEffect(redraw, [redraw, ed.version]);

  // ------------------------------------------------------------------ painting
  const toMask = (e: React.PointerEvent) => {
    const r = (wrapRef.current as HTMLDivElement).getBoundingClientRect();
    return pointerToMask(e.clientX - r.left, e.clientY - r.top, r.width, r.height, size);
  };

  const paint = (l: Layers, x0: number, y0: number, x1: number, y1: number, erase: boolean) => {
    const value: 0 | 1 = tool === 'eraser' || erase ? 0 : 1;
    strokeLine(l[layerOf(tool)], l.size, x0, y0, x1, y1, radius, value);
  };

  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = toMask(e);
    const erase = e.button === 2 || e.altKey;
    if (tool === 'fill') {
      const x = Math.floor(p.x);
      const y = Math.floor(p.y);
      const l = ed.get();
      if (x < 0 || y < 0 || x >= l.size || y >= l.size) return;
      const cur = l.target[y * l.size + x];
      ed.apply((m) => floodFill(m.target, m.size, x, y, cur ? 0 : 1));
      return;
    }
    ed.checkpoint();
    drag.current = { x: p.x, y: p.y, erase, sx: p.x, sy: p.y };
    if (tool === 'roiRect') {
      setRect({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      return;
    }
    ed.mutate((l) => paint(l, p.x, p.y, p.x, p.y, erase));
    redraw();
  };

  const onMove = (e: React.PointerEvent) => {
    const p = toMask(e);
    setCursor(p);
    const d = drag.current;
    if (!d) return;
    if (tool === 'roiRect') {
      setRect({ x0: d.sx, y0: d.sy, x1: p.x, y1: p.y });
      return;
    }
    ed.mutate((l) => paint(l, d.x, d.y, p.x, p.y, d.erase));
    d.x = p.x;
    d.y = p.y;
    redraw();
  };

  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (tool === 'roiRect') {
      const p = toMask(e);
      ed.mutate((l) =>
        fillRect(l.roi, l.size, Math.floor(d.sx), Math.floor(d.sy), Math.floor(p.x), Math.floor(p.y), d.erase ? 0 : 1)
      );
      setRect(null);
    }
    ed.touch();
  };

  // ------------------------------------------------------------------ keyboard
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
      )
        return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        // capture phase: handled here so the global Studio undo does not fire on this page
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          ed.undo();
        } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
          e.preventDefault();
          e.stopPropagation();
          ed.redo();
        }
        return;
      }
      if (e.altKey) return;
      if (k === 'b') setTool('brush');
      else if (k === 'e') setTool('eraser');
      else if (k === 'f') setTool('fill');
      else if (k === 'r') setTool((prev) => (prev === 'roi' ? 'roiRect' : 'roi'));
      else if (k === 'p') setTool('protect');
      else if (e.key === '[') setRadius((r) => Math.max(1, r - (r > 10 ? 2 : 1)));
      else if (e.key === ']') setRadius((r) => Math.min(MAX_RADIUS, r + (r >= 10 ? 2 : 1)));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, ed]);

  const counts = {
    target: countInside(layers.target),
    roi: countInside(layers.roi),
    protected: countInside(layers.protected)
  };
  const total = size * size;
  const pct = (n: number) => `${((n / total) * 100).toFixed(1)}%`;
  const brushPx = (radius * 2 * 100) / size; // in % of the canvas width

  const layerActions: { id: LayerId; label: string }[] = [
    { id: 'target', label: t('inverse.layer.target') },
    { id: 'roi', label: t('inverse.layer.roi') },
    { id: 'protected', label: t('inverse.layer.protected') }
  ];

  return (
    <section className="border border-ff-line bg-ff-panel">
      <header className="flex flex-wrap items-center gap-1 border-b border-ff-line px-2 py-1">
        <h3 className="mr-1 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
          {t('inverse.editor')}
        </h3>
        <div className="flex items-center gap-0.5" role="toolbar" aria-label={t('inverse.tools')}>
          {TOOLS.map((it) => (
            <IconButton
              key={it.id}
              icon={it.icon}
              active={tool === it.id}
              onClick={() => setTool(it.id)}
              label={`${t(`inverse.tool.${it.id}`)} (${it.key})`}
            />
          ))}
        </div>
        <span className="mx-1 h-4 w-px bg-ff-line" aria-hidden />
        <IconButton icon={Undo2} label={`${t('inverse.undo')} (Ctrl+Z)`} onClick={ed.undo} disabled={!ed.canUndo} />
        <IconButton
          icon={Redo2}
          label={`${t('inverse.redo')} (Ctrl+Shift+Z)`}
          onClick={ed.redo}
          disabled={!ed.canRedo}
        />
        <span className="font-mono text-[10px] text-ff-mute" title={t('inverse.historyHint')}>
          {ed.depth}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-[10px] text-ff-mute">{t('inverse.brushSize')}</span>
          <div className="w-[90px]">
            <Slider
              value={radius}
              min={1}
              max={MAX_RADIUS}
              step={1}
              onChange={setRadius}
              label={t('inverse.brushSize')}
            />
          </div>
          <span className="w-[34px] font-mono text-[10px] tabular-nums text-ff-dim">{radius} px</span>
        </div>
      </header>

      <div className="flex flex-col gap-2 p-2 xl:flex-row">
        <div className="min-w-0 flex-1">
          <div
            ref={wrapRef}
            className={cn(
              'relative mx-auto aspect-square w-full max-w-[512px] touch-none select-none overflow-hidden border border-ff-line bg-black',
              tool === 'fill' ? 'cursor-crosshair' : 'cursor-none'
            )}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onPointerLeave={() => setCursor(null)}
            onContextMenu={(e) => e.preventDefault()}
            role="img"
            aria-label={t('inverse.canvasAria')}
          >
            {showRender && underlay ? (
              <img
                src={underlay}
                alt=""
                draggable={false}
                className={cn(
                  'pointer-events-none absolute inset-0 h-full w-full',
                  underlayContain ? 'object-contain' : 'object-fill'
                )}
              />
            ) : null}
            <canvas
              ref={canvasRef}
              width={size}
              height={size}
              className="absolute inset-0 h-full w-full"
              style={{ imageRendering: 'pixelated' }}
            />
            {rect ? (
              <div
                className="pointer-events-none absolute border border-dashed border-ff-cyan bg-ff-cyan/10"
                style={{
                  left: `${(Math.min(rect.x0, rect.x1) / size) * 100}%`,
                  top: `${(Math.min(rect.y0, rect.y1) / size) * 100}%`,
                  width: `${(Math.abs(rect.x1 - rect.x0) / size) * 100}%`,
                  height: `${(Math.abs(rect.y1 - rect.y0) / size) * 100}%`
                }}
              />
            ) : null}
            {cursor && tool !== 'fill' && tool !== 'roiRect' ? (
              <div
                className={cn(
                  'pointer-events-none absolute rounded-full border',
                  tool === 'eraser'
                    ? 'border-ff-err'
                    : tool === 'roi'
                      ? 'border-ff-cyan'
                      : tool === 'protect'
                        ? 'border-ff-warn'
                        : 'border-white'
                )}
                style={{
                  left: `${(cursor.x / size) * 100}%`,
                  top: `${(cursor.y / size) * 100}%`,
                  width: `${brushPx}%`,
                  height: `${brushPx}%`,
                  transform: 'translate(-50%, -50%)',
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.6)'
                }}
              />
            ) : null}
            {loading ? <div className="ff-pulse absolute inset-0 bg-black/40" aria-hidden /> : null}
          </div>
          <p className="mx-auto mt-1 max-w-[512px] text-[10px] leading-relaxed text-ff-mute">
            {t('inverse.editorHint')}
          </p>
        </div>

        <div className="w-full shrink-0 space-y-2 xl:w-[200px]">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] text-ff-dim">
              <span>{t('inverse.showRender')}</span>
              <Toggle
                checked={showRender}
                onChange={setShowRender}
                label={t('inverse.showRender')}
                disabled={!underlay}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-ff-dim">
              <span>{t('inverse.showSource')}</span>
              <Toggle
                checked={showSource}
                onChange={setShowSource}
                label={t('inverse.showSource')}
                disabled={!source}
              />
            </div>
            <div>
              <div className="mb-0.5 flex justify-between text-[10px] text-ff-mute">
                <span>{t('inverse.opacity')}</span>
                <span className="font-mono">{Math.round(opacity * 100)}%</span>
              </div>
              <Slider
                value={opacity}
                min={0.1}
                max={1}
                step={0.05}
                onChange={setOpacity}
                label={t('inverse.opacity')}
              />
            </div>
          </div>

          <div className="space-y-1 border-t border-ff-line pt-2">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
              <LayersIcon size={11} aria-hidden /> {t('inverse.layers')}
            </div>
            {layerActions.map((la) => (
              <div key={la.id} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'h-2.5 w-2.5 shrink-0 border border-ff-line',
                    la.id === 'target' ? 'bg-white' : la.id === 'roi' ? 'bg-ff-cyan/70' : 'bg-ff-warn/80'
                  )}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-[11px] text-ff-dim">{la.label}</span>
                <span className="font-mono text-[9.5px] text-ff-mute">{pct(counts[la.id])}</span>
                <IconButton
                  icon={Trash2}
                  size={12}
                  label={`${t('inverse.clearLayer')}: ${la.label}`}
                  disabled={!counts[la.id]}
                  onClick={() => ed.apply((l) => l[la.id].fill(0))}
                />
              </div>
            ))}
            <div className="flex flex-wrap gap-1 pt-1">
              <Button size="xs" icon={FlipVertical2} onClick={() => ed.apply((l) => invertMask(l.target))}>
                {t('inverse.invertTarget')}
              </Button>
              <Button
                size="xs"
                icon={RotateCcw}
                disabled={source?.size !== size}
                onClick={() => source && ed.apply((l) => l.target.set(source.mask))}
                title={t('inverse.resetTargetHint')}
              >
                {t('inverse.resetTarget')}
              </Button>
            </div>
          </div>

          <div className="space-y-1 border-t border-ff-line pt-2 text-[10px] text-ff-mute">
            <div className="flex flex-wrap gap-1">
              <Chip>
                {size}×{size}
              </Chip>
              <Chip tone="neutral">{t(`inverse.tool.${tool}`)}</Chip>
            </div>
            <p className="leading-relaxed">{t('inverse.legendEditor')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
