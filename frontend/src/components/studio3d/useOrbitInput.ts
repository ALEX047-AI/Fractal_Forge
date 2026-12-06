/** Pointer / wheel / keyboard orbit controls shared by the GPU and CPU viewports. */
import { useEffect, useRef } from 'react';
import { CAMERA_LIMITS, clamp, dolly, orbit, wrapDeg, type CameraState } from './camera';

export interface OrbitHandlers {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => void;
  onDoubleClick: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
}

/**
 * @param camera   current camera
 * @param onChange receives the new camera; `interacting` is true while a gesture is in progress
 * @param onReset  double-click / R / Home
 */
export function useOrbitInput(
  elementRef: React.RefObject<HTMLElement | null>,
  camera: CameraState,
  onChange: (c: CameraState, interacting: boolean) => void,
  onReset: () => void,
  onInteractEnd?: () => void
): OrbitHandlers {
  const camRef = useRef(camera);
  camRef.current = camera;
  const cbRef = useRef({ onChange, onInteractEnd });
  cbRef.current = { onChange, onInteractEnd };
  const drag = useRef<{ x: number; y: number; start: CameraState; id: number } | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const endSoon = (ms = 160) => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => cbRef.current.onInteractEnd?.(), ms);
  };

  // wheel must be a non-passive native listener to prevent page scroll
  useEffect(() => {
    const el = elementRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      cbRef.current.onChange(dolly(camRef.current, dy), true);
      endSoon(220);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [elementRef]);

  useEffect(
    () => () => {
      if (idle.current) clearTimeout(idle.current);
    },
    []
  );

  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      drag.current = { x: e.clientX, y: e.clientY, start: camRef.current, id: e.pointerId };
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.focus({ preventScroll: true });
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (d?.id !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) < 1) return;
      cbRef.current.onChange(orbit(d.start, dx, dy), true);
    },
    onPointerUp: (e) => {
      if (!drag.current) return;
      drag.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      endSoon(60);
    },
    onDoubleClick: () => onReset(),
    onKeyDown: (e) => {
      const c = camRef.current;
      const step = e.shiftKey ? 15 : 5;
      let next: CameraState | null = null;
      switch (e.key) {
        case 'ArrowLeft':
          next = { ...c, yaw: wrapDeg(c.yaw + step) };
          break;
        case 'ArrowRight':
          next = { ...c, yaw: wrapDeg(c.yaw - step) };
          break;
        case 'ArrowUp':
          next = { ...c, pitch: clamp(c.pitch + step, CAMERA_LIMITS.pitchMin, CAMERA_LIMITS.pitchMax) };
          break;
        case 'ArrowDown':
          next = { ...c, pitch: clamp(c.pitch - step, CAMERA_LIMITS.pitchMin, CAMERA_LIMITS.pitchMax) };
          break;
        case '+':
        case '=':
        case 'PageUp':
          next = dolly(c, -120);
          break;
        case '-':
        case '_':
        case 'PageDown':
          next = dolly(c, 120);
          break;
        case 'Home':
        case 'r':
        case 'R':
          e.preventDefault();
          onReset();
          return;
        default:
          return;
      }
      e.preventDefault();
      cbRef.current.onChange(next, true);
      endSoon(250);
    }
  };
}
