/**
 * Minimal WebGL ray-marching renderer. Isolated from React so the rest of the
 * Studio (and the unit tests, which run in jsdom without WebGL) do not depend on it.
 */
import { errorText } from '../../api/client';
import { SHADER_UNIFORMS, shaderSources } from './shaders';
import type { UniformSet } from './uniforms';

export type GLApi = 'webgl2' | 'webgl1';

export type GLFailure = { reason: 'unsupported' | 'compile' | 'link'; log: string };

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

export class RayMarcher {
  readonly api: GLApi;
  readonly gpu: string;
  private gl: GL;
  private program: WebGLProgram;
  private buffer: WebGLBuffer | null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private pixel = new Uint8Array(4);

  private constructor(gl: GL, api: GLApi, program: WebGLProgram, buffer: WebGLBuffer | null, gpu: string) {
    this.gl = gl;
    this.api = api;
    this.program = program;
    this.buffer = buffer;
    this.gpu = gpu;
    for (const name of [...SHADER_UNIFORMS, 'uRes']) this.loc[name] = gl.getUniformLocation(program, name);
  }

  /** Create a renderer on `canvas`: WebGL2 first, WebGL1 as fallback. */
  static create(canvas: HTMLCanvasElement): { marcher: RayMarcher } | { failure: GLFailure } {
    const attrs: WebGLContextAttributes = {
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    };
    let gl: GL | null = null;
    let api: GLApi = 'webgl2';
    try {
      gl = canvas.getContext('webgl2', attrs);
      if (!gl) {
        api = 'webgl1';
        gl = (canvas.getContext('webgl', attrs) ||
          canvas.getContext('experimental-webgl', attrs)) as WebGLRenderingContext | null;
      }
    } catch (e) {
      return { failure: { reason: 'unsupported', log: errorText(e) } };
    }
    if (!gl) return { failure: { reason: 'unsupported', log: 'getContext("webgl2"/"webgl") returned null' } };

    const src = shaderSources(api);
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
    return { marcher: new RayMarcher(gl, api, program, buffer, gpu) };
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  /**
   * Draw one frame at the canvas' current backing size. Returns the wall time
   * in ms including GPU completion (a 1-pixel readPixels forces the sync).
   */
  render(uniforms: UniformSet): number {
    const gl = this.gl;
    if (gl.isContextLost()) return 0;
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const t0 = performance.now();
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);
    const res = this.loc.uRes;
    if (res) gl.uniform2f(res, w, h);
    for (const [name, u] of Object.entries(uniforms)) {
      const l = this.loc[name];
      if (!l) continue; // optimised away by the compiler
      switch (u.type) {
        case '1f':
          gl.uniform1f(l, u.value);
          break;
        case '1i':
          gl.uniform1i(l, u.value);
          break;
        case '3f':
          gl.uniform3f(l, u.value[0], u.value[1], u.value[2]);
          break;
        case '1fv':
          gl.uniform1fv(l, u.value);
          break;
        case '3fv':
          gl.uniform3fv(l, u.value);
          break;
        default:
          break;
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.pixel);
    return performance.now() - t0;
  }

  /**
   * Free GPU objects. The context itself is left to the browser so that a
   * re-mount on the same canvas (React StrictMode) keeps working.
   */
  dispose(): void {
    const gl = this.gl;
    try {
      if (!gl.isContextLost()) {
        gl.deleteBuffer(this.buffer);
        gl.deleteProgram(this.program);
      }
    } catch {
      /* already gone */
    }
  }
}
