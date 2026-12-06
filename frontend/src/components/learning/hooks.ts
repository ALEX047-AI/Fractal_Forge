/** Hooks shared by the Learning Center demos. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ColorParams, FractalParams } from '../../api/types';
import { useFF } from '../../lib/store';

/** Observe the rendered size of an element (used for SVG overlays on top of FractalCanvas). */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

/** Load a demo state into the main project and switch to the Studio. */
export function useOpenInStudio() {
  const { loadState, params } = useFF();
  const navigate = useNavigate();
  return useCallback(
    (p: FractalParams, c?: Partial<ColorParams>) => {
      // the user's custom formula is kept; everything else comes from the demo
      loadState(
        { ...p, formula: params.formula, formula_mode: params.formula_mode, formula_params: params.formula_params },
        c
      );
      void navigate('/studio');
    },
    [loadState, navigate, params.formula, params.formula_mode, params.formula_params]
  );
}
