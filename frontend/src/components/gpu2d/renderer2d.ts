/**
 * WebGL renderer for 2D escape-time fractals (WebGL2 first, WebGL1 fallback).
 * Isolated from React so the rest of the app and the unit tests (jsdom, no
 * WebGL) do not depend on it. Pattern: components/studio3d/glRenderer.ts.
 */
import { errorText } from '../../api/client';
import { shaderSources2d, UNIFORMS_2D, type GLApi } from './shader2d';
import { stripCount, type Uniforms2D } from './engine';

export type GLFailure2D = { reason: 'unsupported' | 'compile' | 'link' | 'precision'; log: string };
type GL = WebGLRenderingContext | WebGL2RenderingContext;

function compile(gl: GL, type: number, src: string): { shader: WebGLShader | null; log: string } {
  const sh = gl.createShader(type);
  if (!sh) return { shader: null, log: 'createShader returned null' };
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    const log = gl.getShaderInfoLog(sh) || 'unknown compile error';
    gl.deleteShader(sh);
    return { shader: null, log };
  }
  return { shader: sh, log: '' };
}

/** Cheap capability probe (cached): is a WebGL2 or WebGL1 context with highp fragment floats available? */
let probeCache: GLApi | null | undefined;
export function probeWebGL(): GLApi | null {
  if (probeCache !== undefined) return probeCache;
  probeCache = null;
  try {
    if (typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    const gl2 = cv.getContext('webgl2');
    if (gl2) {
      probeCache = 'webgl2';
      gl2.getExtension('WEBGL_lose_context')?.loseContext();
      return probeCache;
    }
    const gl1 = cv.getContext('webgl');
    if (gl1) {
      const hp = gl1.getShaderPrecisionFormat(gl1.FRAGMENT_SHADER, gl1.HIGH_FLOAT);
      probeCache = hp && hp.precision >= 23 ? 'webgl1' : null;
      gl1.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    probeCache = null;
  }
  return probeCache;
}

export class EscapeRenderer {
  readonly api: GLApi;
  readonly gpu: string;
  readonly canvas: HTMLCanvasElement;
  private gl: GL;
  private program: WebGLProgram;
  private buffer: WebGLBuffer | null;
  private lut: WebGLTexture | null;
  private lutKey = '';
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private pixel = new Uint8Array(4);

  private constructor(
    canvas: HTMLCanvasElement,
    gl: GL,
    api: GLApi,
    program: WebGLProgram,
    buffer: WebGLBuffer | null,
    gpu: string
  ) {
    this.canvas = canvas;
    this.gl = gl;
    this.api = api;
    this.program = program;
    this.buffer = buffer;
    this.gpu = gpu;
    this.lut = gl.createTexture();
    for (const name of UNIFORMS_2D) this.loc[name] = gl.getUniformLocation(program, name);
  }

  static create(
    canvas: HTMLCanvasElement,
    prefer: GLApi = 'webgl2'
  ): { renderer: EscapeRenderer } | { failure: GLFailure2D } {
    const attrs: WebGLContextAttributes = {
      antialias: false,
      depth: false,
      stencil: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    };
    let gl: GL | null = null;
    let api: GLApi = prefer;
    try {
      if (prefer === 'webgl2') gl = canvas.getContext('webgl2', attrs);
      if (!gl) {
        api = 'webgl1';
        gl = canvas.getContext('webgl', attrs);
      }
    } catch (e) {
      return { failure: { reason: 'unsupported', log: errorText(e) } };
    }
    if (!gl) return { failure: { reason: 'unsupported', log: 'getContext("webgl2"/"webgl") returned null' } };
    if (api === 'webgl1') {
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
      if (!hp || hp.precision < 23)
        return { failure: { reason: 'precision', log: 'no highp float in fragment shaders' } };
    }
    const src = shaderSources2d(api);
    const vs = compile(gl, gl.VERTEX_SHADER, src.vertex);
    if (!vs.shader) return { failure: { reason: 'compile', log: `vertex: ${vs.log}` } };
    const fs = compile(gl, gl.FRAGMENT_SHADER, src.fragment);
    if (!fs.shader) return { failure: { reason: 'compile', log: `fragment: ${fs.log}` } };
    // null when the context is lost (the DOM typings do not say so)
    const program = gl.createProgram() as WebGLProgram | null;
    if (!program) return { failure: { reason: 'link', log: 'createProgram returned null' } };
    gl.attachShader(program, vs.shader);
    gl.attachShader(program, fs.shader);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return { failure: { reason: 'link', log: gl.getProgramInfoLog(program) || 'unknown link error' } };
    }
    gl.deleteShader(vs.shader);
    gl.deleteShader(fs.shader);
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    let gpu = '';
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    } catch {
      gpu = '';
    }
    return { renderer: new EscapeRenderer(canvas, gl, api, program, buffer, gpu) };
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  /** Upload the palette LUT (size × RGB bytes) unless it is already current. */
  setLut(key: string, rgb: Uint8Array, size: number): void {
    if (key === this.lutKey) return;
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, size, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, rgb);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.lutKey = key;
  }

  /**
   * Draw one frame at (width × height) into the canvas. Large workloads are drawn
   * in horizontal strips (scissor) with a sync between them so a single draw call
   * never runs long enough to trip the GPU watchdog. Returns wall time in ms
   * including GPU completion (1-pixel readPixels forces the sync).
   */
  render(u: Uniforms2D, width: number, height: number, maxIter: number, supersample: number): number {
    const gl = this.gl;
    if (gl.isContextLost()) return -1;
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const t0 = performance.now();
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    for (const [name, v] of Object.entries(u)) {
      const l = this.loc[name];
      if (!l) continue;
      switch (v.type) {
        case '1f':
          gl.uniform1f(l, v.value);
          break;
        case '1i':
          gl.uniform1i(l, v.value);
          break;
        case '2f':
          gl.uniform2f(l, v.value[0], v.value[1]);
          break;
        case '3f':
          gl.uniform3f(l, v.value[0], v.value[1], v.value[2]);
          break;
        default:
          break;
      }
    }
    const lutLoc = this.loc.uLut;
    if (lutLoc) gl.uniform1i(lutLoc, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    const strips = stripCount(width, height, maxIter, supersample);
    if (strips <= 1) {
      gl.disable(gl.SCISSOR_TEST);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
    } else {
      gl.enable(gl.SCISSOR_TEST);
      const rows = Math.ceil(height / strips);
      for (let y = 0; y < height; y += rows) {
        const hh = Math.min(rows, height - y);
        gl.scissor(0, y, width, hh);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.readPixels(0, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
        if (gl.isContextLost()) return -1;
      }
      gl.disable(gl.SCISSOR_TEST);
    }
    return performance.now() - t0;
  }

  /** Read the whole frame (RGBA, rows top → bottom like the server image). */
  readTopDown(width: number, height: number): Uint8Array {
    const gl = this.gl;
    const raw = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    const out = new Uint8Array(raw.length);
    const row = width * 4;
    for (let y = 0; y < height; y++) out.set(raw.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    return out;
  }

  dispose(): void {
    const gl = this.gl;
    try {
      if (!gl.isContextLost()) {
        gl.deleteBuffer(this.buffer);
        gl.deleteTexture(this.lut);
        gl.deleteProgram(this.program);
      }
    } catch {
      /* already gone */
    }
  }
}
