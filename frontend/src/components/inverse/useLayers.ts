/**
 * Live editable mask layers with bounded undo/redo.
 *
 * The current layers live in a ref and are mutated in place during a stroke (so a
 * drag does not re-render the page on every pointer move); `version` is bumped when
 * an edit is finished, which re-renders the consumers.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { UndoStack, emptyLayers, type Layers } from './mask';

export interface LayersHandle {
  layers: Layers;
  version: number;
  /** current layers object (always fresh, also inside callbacks) */
  get: () => Layers;
  /** record the state before an edit */
  checkpoint: () => void;
  /** mutate in place without re-rendering (during a stroke); call `touch` at the end */
  mutate: (fn: (l: Layers) => void) => void;
  /** checkpoint + mutate + re-render */
  apply: (fn: (l: Layers) => void) => void;
  /** replace the layers (recorded in history unless `record` is false) */
  replace: (l: Layers, record?: boolean) => void;
  /** re-render consumers after in-place mutations */
  touch: () => void;
  undo: () => void;
  redo: () => void;
  clearHistory: () => void;
  canUndo: boolean;
  canRedo: boolean;
  depth: number;
}

export function useLayers(initialSize: number, limit = 60): LayersHandle {
  const cur = useRef<Layers>(emptyLayers(initialSize));
  const stack = useRef(new UndoStack(limit));
  const [version, setVersion] = useState(0);
  const touch = useCallback(() => setVersion((v) => v + 1), []);
  const get = useCallback(() => cur.current, []);
  const checkpoint = useCallback(() => stack.current.push(cur.current), []);
  const mutate = useCallback((fn: (l: Layers) => void) => fn(cur.current), []);
  const apply = useCallback(
    (fn: (l: Layers) => void) => {
      stack.current.push(cur.current);
      fn(cur.current);
      touch();
    },
    [touch]
  );
  const replace = useCallback(
    (l: Layers, record = true) => {
      if (record) stack.current.push(cur.current);
      cur.current = l;
      touch();
    },
    [touch]
  );
  const undo = useCallback(() => {
    const prev = stack.current.undo(cur.current);
    if (prev) {
      cur.current = prev;
      touch();
    }
  }, [touch]);
  const redo = useCallback(() => {
    const next = stack.current.redo(cur.current);
    if (next) {
      cur.current = next;
      touch();
    }
  }, [touch]);
  const clearHistory = useCallback(() => {
    stack.current.clear();
    touch();
  }, [touch]);
  return useMemo(
    () => ({
      layers: cur.current,
      version,
      get,
      checkpoint,
      mutate,
      apply,
      replace,
      touch,
      undo,
      redo,
      clearHistory,
      canUndo: stack.current.canUndo,
      canRedo: stack.current.canRedo,
      depth: stack.current.depth
    }),
    [version, get, checkpoint, mutate, apply, replace, touch, undo, redo, clearHistory]
  );
}
