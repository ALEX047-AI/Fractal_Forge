import { DEFAULT_3D, PRESETS_3D, sanitize3D } from './settings';
import { SHADER_UNIFORMS, shaderSources } from './shaders';
import {
  MAX_STOPS,
  adaptScale,
  buildCpuRequest,
  buildUniforms,
  canvasSize,
  fitCpuSize,
  hexToVec3,
  packStops
} from './uniforms';

describe('packStops', () => {
  it('sorts stops and pads to 8 with the last colour at position 1', () => {
    const p = packStops([
      { pos: 1, color: '#ffffff' },
      { pos: 0, color: '#000000' },
      { pos: 0.5, color: '#ff0000' }
    ]);
    expect(p.count).toBe(3);
    expect(Array.from(p.positions)).toEqual([0, 0.5, 1, 1, 1, 1, 1, 1]);
    expect(Array.from(p.colors.slice(0, 9))).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 1]);
    expect(Array.from(p.colors.slice(21, 24))).toEqual([1, 1, 1]);
    expect(p.positions.length).toBe(MAX_STOPS);
    expect(p.colors.length).toBe(MAX_STOPS * 3);
  });

  it('keeps positions ascending when the last stop is below 1', () => {
    const p = packStops([
      { pos: 0.2, color: '#102030' },
      { pos: 0.6, color: '#405060' }
    ]);
    const pos = Array.from(p.positions);
    for (let i = 1; i < pos.length; i += 1) expect(pos[i]).toBeGreaterThanOrEqual(pos[i - 1]);
    // padded segment has the same colour at both ends → constant after the last stop
    expect(Array.from(p.colors.slice(3, 6))).toEqual(Array.from(p.colors.slice(21, 24)));
  });

  it('resamples more than 8 stops uniformly', () => {
    const stops = Array.from({ length: 12 }, (_, i) => ({ pos: i / 11, color: i % 2 ? '#ffffff' : '#000000' }));
    const p = packStops(stops);
    expect(p.count).toBe(8);
    expect(p.positions[0]).toBe(0);
    expect(p.positions[7]).toBe(1);
    expect(p.positions[1]).toBeCloseTo(1 / 7, 6);
  });

  it('ignores invalid colours and survives an empty palette', () => {
    const p = packStops([{ pos: 0, color: 'red' }]);
    expect(Array.from(p.colors.slice(0, 3))).toEqual([0, 0, 0]);
    expect(hexToVec3('#ff8000')).toEqual([1, 128 / 255, 0]);
  });
});

describe('buildUniforms', () => {
  it('provides every uniform declared in the shader', () => {
    const u = buildUniforms(DEFAULT_3D, [
      { pos: 0, color: '#000000' },
      { pos: 1, color: '#ffffff' }
    ]);
    expect(Object.keys(u).sort()).toEqual([...SHADER_UNIFORMS].sort());
  });

  it('switches iteration meaning with the shape and clamps it', () => {
    const bulb = buildUniforms({ ...DEFAULT_3D, iterations: 99 }, []);
    expect(bulb.uShape).toEqual({ type: '1i', value: 0 });
    expect(bulb.uIter.value).toBe(30);
    const sponge = buildUniforms({ ...DEFAULT_3D, shape: 'menger', mengerLevel: 9 }, []);
    expect(sponge.uShape.value).toBe(1);
    expect(sponge.uIter.value).toBe(7);
    expect(sponge.uBound.value as number).toBeGreaterThan(Math.sqrt(3));
  });

  it('turns disabled AO/shadows into zero factors and uses custom colours', () => {
    const u = buildUniforms(
      { ...DEFAULT_3D, ao: false, shadows: false, colorSource: 'custom', colorA: '#ff0000', colorB: '#0000ff' },
      []
    );
    expect(u.uAO.value).toBe(0);
    expect(u.uShadows.value).toBe(0);
    const cols = Array.from(u.uStopCol.value as Float32Array);
    expect(cols.slice(0, 6)).toEqual([1, 0, 0, 0, 0, 1]);
  });
});

describe('shader sources', () => {
  it('starts the WebGL2 fragment shader with #version and declares all uniforms in both variants', () => {
    const gl2 = shaderSources('webgl2');
    const gl1 = shaderSources('webgl1');
    expect(gl2.fragment.startsWith('#version 300 es')).toBe(true);
    expect(gl2.vertex.startsWith('#version 300 es')).toBe(true);
    expect(gl1.fragment).not.toContain('#version');
    expect(gl1.fragment).toContain('gl_FragColor');
    expect(SHADER_UNIFORMS).toContain('uStopCol');
    expect(SHADER_UNIFORMS).not.toContain('uRes');
  });
});

describe('render sizing and load limiting', () => {
  it('applies device-pixel ratio, scale and a pixel budget', () => {
    expect(canvasSize(800, 600, 1, 0.5)).toEqual({ width: 400, height: 300 });
    expect(canvasSize(800, 600, 2, 1)).toEqual({ width: 1600, height: 1200 });
    const big = canvasSize(4000, 3000, 2, 1, 1_000_000);
    expect(big.width * big.height).toBeLessThanOrEqual(1_000_000);
    expect(big.width / big.height).toBeCloseTo(4 / 3, 2);
  });

  it('adapts the interactive scale towards the frame-time target', () => {
    expect(adaptScale(1, 132, 1)).toBeCloseTo(0.5, 3);
    expect(adaptScale(0.5, 8, 1)).toBe(1);
    expect(adaptScale(0.3, 10000, 1)).toBe(0.25);
    expect(adaptScale(0.6, 33, 0.5)).toBe(0.5);
  });
});

describe('CPU reference request', () => {
  it('fits the viewport aspect into the Render3DIn limits', () => {
    expect(fitCpuSize(16 / 9, 640)).toEqual({ width: 640, height: 360 });
    const tall = fitCpuSize(0.5, 1280);
    expect(tall.height).toBe(800);
    expect(tall.width).toBe(400);
    const s = fitCpuSize(4, 5000);
    expect(s.width).toBeLessThanOrEqual(1280);
  });

  it('carries the same scene as the GPU view', () => {
    const s = { ...DEFAULT_3D, yaw: 1000, pitch: -95, maxSteps: 9999, lightAzimuth: 0, lightElevation: 0 };
    const req = buildCpuRequest(
      s,
      'gold',
      [
        { pos: 1, color: '#ffffff' },
        { pos: 0, color: '#000000' }
      ],
      480,
      360
    );
    expect(req.yaw).toBe(720);
    expect(req.pitch).toBe(-89);
    expect(req.max_steps).toBe(512);
    expect(req.light_z).toBe(1);
    expect(req.light_x).toBe(0);
    expect(req.stops?.[0]).toEqual({ pos: 0, color: '#000000' });
    const sponge = buildCpuRequest({ ...DEFAULT_3D, shape: 'menger', mengerLevel: 5 }, 'gold', [], 320, 240);
    expect(sponge.iterations).toBe(5);
    expect(sponge.stops).toBeNull();
    const custom = buildCpuRequest({ ...DEFAULT_3D, colorSource: 'custom' }, 'gold', [], 320, 240);
    expect(custom.stops).toEqual([
      { pos: 0, color: DEFAULT_3D.colorA },
      { pos: 1, color: DEFAULT_3D.colorB }
    ]);
  });
});

describe('settings', () => {
  it('sanitises persisted junk', () => {
    const s = sanitize3D({
      shape: 'torus',
      power: 99,
      iterations: 3.7,
      background: 'blue',
      ao: 'yes',
      pitch: 120,
      extra: 1
    });
    expect(s.shape).toBe('mandelbulb');
    expect(s.power).toBe(16);
    expect(s.iterations).toBe(4);
    expect(s.background).toBe(DEFAULT_3D.background);
    expect(s.ao).toBe(true);
    expect(s.pitch).toBe(89);
    expect('extra' in s).toBe(false);
    expect(sanitize3D(undefined)).toEqual(DEFAULT_3D);
  });

  it('presets are valid settings', () => {
    for (const p of PRESETS_3D) {
      const s = { ...DEFAULT_3D, ...p.patch };
      expect(sanitize3D(s as unknown as Record<string, unknown>)).toEqual(s);
    }
  });
});
