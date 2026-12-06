/**
 * GLSL for the browser (WebGL) renderer of 2D escape-time fractals.
 *
 * Line-by-line port of the server reference (backend/core/viewport.py,
 * backend/core/jit.py `_escape_kernel`, backend/render/colorize.py, palettes.py):
 *   pixel centres, span = visible width, imaginary axis up, rotation CCW;
 *   z_{n+1} per family (quadratic families use p = 2; Mandelbrot skips the main
 *   cardioid and the period-2 bulb with the exact test, as on the server);
 *   escape when !(|z|² <= R²); smooth  mu = n + 1 − log(log|z| / log R) / log p,
 *   clamped at 0, integer n for non-finite |z|² or smooth = false;
 *   colour modes cyclic / normalized / log with offset, wrap/clamp, contrast,
 *   invert and the same 2048-entry LUT (index = trunc(t·(L−1)));
 *   supersampling = mean of the n×n sub-pixel colours rounded half-to-even
 *   (numpy `round`), like render/colorize.downsample.
 * Arithmetic is float32 (highp) — the only intended difference from the server.
 *
 * Written in GLSL ES 1.00 style (constant loop bounds + break) so the same body
 * compiles on WebGL1 and, with a small header, as GLSL ES 3.00 on WebGL2.
 */
export type GLApi = 'webgl2' | 'webgl1';

/** Hard upper bound of the iteration loop (= server LIMITS.max_iter). */
export const SHADER_MAX_ITER = 20000;

const HEADER_GL2 = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 ffFragColor;
#define FRAG_OUT ffFragColor
#define TEX texture
`;

const HEADER_GL1 = `precision highp float;
precision highp int;
#define FRAG_OUT gl_FragColor
#define TEX texture2D
`;

const VERT_GL2 = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const VERT_GL1 = `attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const UNIFORMS_2D = [
  'uRes',
  'uCenter',
  'uPix',
  'uRot',
  'uSS',
  'uFamily',
  'uPower',
  'uIPow',
  'uC',
  'uP',
  'uMaxIter',
  'uR2',
  'uLogR',
  'uLogP',
  'uSmooth',
  'uColorMode',
  'uDensity',
  'uOffset',
  'uContrast',
  'uInvert',
  'uInterior',
  'uLut',
  'uLutSize',
  'uOut'
] as const;

const BODY = `
uniform vec2 uRes;        // output size in pixels (W, H)
uniform vec2 uCenter;     // view centre (float32)
uniform float uPix;       // sub-sample size = span / (W * ss)
uniform vec2 uRot;        // cos, sin of the rotation
uniform int uSS;          // supersampling factor 1..3
uniform int uFamily;      // 0 mandelbrot, 1 julia, 2 burningship, 3 multibrot, 4 multijulia, 5 tricorn, 6 phoenix
uniform float uPower;
uniform int uIPow;        // integer power 1..16, or 0 for the polar (non-integer) form
uniform vec2 uC;          // Julia parameter
uniform vec2 uP;          // Phoenix parameter
uniform int uMaxIter;
uniform float uR2;
uniform float uLogR;
uniform float uLogP;
uniform int uSmooth;
uniform int uColorMode;   // 0 cyclic, 1 normalized, 2 log
uniform float uDensity;
uniform float uOffset;
uniform float uContrast;
uniform int uInvert;
uniform vec3 uInterior;   // 0..255
uniform sampler2D uLut;   // L x 1 RGB, nearest
uniform float uLutSize;
uniform int uOut;         // 0 colour, 1 escape class (R,G = iteration hi/lo, B = 255 inside)

vec2 cpowi(vec2 z, int k) {
  vec2 w = z;
  for (int j = 1; j < 16; j++) {
    if (j >= k) break;
    w = vec2(w.x * z.x - w.y * z.y, w.x * z.y + w.y * z.x);
  }
  return w;
}

vec2 cpowf(vec2 z, float p) {
  float r = sqrt(z.x * z.x + z.y * z.y);
  float th = atan(z.y, z.x) * p;
  float rp = pow(r, p);
  return vec2(rp * cos(th), rp * sin(th));
}

// returns (mu, escaped, iteration)
vec3 escapeAt(vec2 pt) {
  vec2 z;
  vec2 c;
  if (uFamily == 1 || uFamily == 4 || uFamily == 6) { z = pt; c = uC; } else { z = vec2(0.0); c = pt; }
  if (uFamily == 0) {
    float xq = pt.x - 0.25;
    float q = xq * xq + pt.y * pt.y;
    if (q * (q + xq) <= 0.25 * pt.y * pt.y || (pt.x + 1.0) * (pt.x + 1.0) + pt.y * pt.y <= 0.0625) return vec3(0.0, 0.0, 0.0);
  }
  vec2 o = vec2(0.0);
  for (int i = 1; i <= ${SHADER_MAX_ITER}; i++) {
    if (i > uMaxIter) break;
    vec2 n;
    if (uFamily == 2) {
      vec2 a = abs(z);
      n = vec2(a.x * a.x - a.y * a.y, 2.0 * a.x * a.y) + c;
    } else if (uFamily == 5) {
      n = vec2(z.x * z.x - z.y * z.y, -2.0 * z.x * z.y) + c;
    } else if (uFamily == 6) {
      n = vec2(z.x * z.x - z.y * z.y + c.x + (uP.x * o.x - uP.y * o.y),
               2.0 * z.x * z.y + c.y + (uP.x * o.y + uP.y * o.x));
      o = z;
    } else if (uFamily == 0 || uFamily == 1 || uIPow == 2) {
      n = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
    } else if (uIPow > 0) {
      n = cpowi(z, uIPow) + c;
    } else {
      n = cpowf(z, uPower) + c;
    }
    z = n;
    float m2 = z.x * z.x + z.y * z.y;
    if (!(m2 <= uR2)) {
      float fi = float(i);
      float mu = fi;
      // finite and > 1 (inf/NaN fail the comparison)
      if (uSmooth == 1 && m2 > 1.0 && m2 < 3.0e38) {
        float lz = 0.5 * log(m2);
        float nu = log(max(lz / uLogR, 1.0e-30)) / uLogP;
        mu = max(fi + 1.0 - nu, 0.0);
      }
      return vec3(mu, 1.0, fi);
    }
  }
  return vec3(0.0, 0.0, 0.0);
}

vec3 colourOf(float mu) {
  float mi = float(uMaxIter);
  float t;
  bool wrap;
  if (uColorMode == 0) { t = mu * uDensity * 0.02; wrap = true; }
  else if (uColorMode == 1) { t = mu / mi * uDensity; wrap = uDensity > 1.0; }
  else { t = log(1.0 + mu) / log(1.0 + mi) * uDensity; wrap = uDensity > 1.0; }
  t = t + uOffset;
  t = wrap ? (t - floor(t)) : clamp(t, 0.0, 1.0);
  if (uContrast != 1.0) t = pow(t, 1.0 / uContrast);
  if (uInvert == 1) t = 1.0 - t;
  float idx = clamp(floor(t * (uLutSize - 1.0)), 0.0, uLutSize - 1.0);
  return floor(TEX(uLut, vec2((idx + 0.5) / uLutSize, 0.5)).rgb * 255.0 + 0.5);
}

float ffRoundHalfEven(float x) {
  float f = floor(x);
  float d = x - f;
  if (d > 0.5) return f + 1.0;
  if (d < 0.5) return f;
  return f + mod(f, 2.0);
}

void main() {
  float ss = float(uSS);
  float W = uRes.x * ss;
  float H = uRes.y * ss;
  float col = gl_FragCoord.x - 0.5;                       // output column (0 = left)
  float row = uRes.y - 0.5 - gl_FragCoord.y;              // output row (0 = top)
  if (uOut == 1) {
    float u = (col + 0.5 - W * 0.5) * uPix;
    float v = (H * 0.5 - (row + 0.5)) * uPix;
    vec2 pt = uCenter + vec2(u * uRot.x - v * uRot.y, u * uRot.y + v * uRot.x);
    vec3 e = escapeAt(pt);
    if (e.y < 0.5) { FRAG_OUT = vec4(0.0, 0.0, 1.0, 1.0); return; }
    float hi = floor(e.z / 256.0);
    FRAG_OUT = vec4(hi / 255.0, (e.z - hi * 256.0) / 255.0, 0.0, 1.0);
    return;
  }
  vec3 acc = vec3(0.0);
  for (int a = 0; a < 3; a++) {
    if (a >= uSS) break;
    for (int b = 0; b < 3; b++) {
      if (b >= uSS) break;
      float u = (col * ss + float(b) + 0.5 - W * 0.5) * uPix;
      float v = (H * 0.5 - (row * ss + float(a) + 0.5)) * uPix;
      vec2 pt = uCenter + vec2(u * uRot.x - v * uRot.y, u * uRot.y + v * uRot.x);
      vec3 e = escapeAt(pt);
      acc += e.y > 0.5 ? colourOf(e.x) : uInterior;
    }
  }
  vec3 rgb = acc / (ss * ss);
  rgb = vec3(ffRoundHalfEven(rgb.r), ffRoundHalfEven(rgb.g), ffRoundHalfEven(rgb.b));
  FRAG_OUT = vec4(rgb / 255.0, 1.0);
}
`;

export function shaderSources2d(api: GLApi): { vertex: string; fragment: string } {
  return api === 'webgl2'
    ? { vertex: VERT_GL2, fragment: HEADER_GL2 + BODY }
    : { vertex: VERT_GL1, fragment: HEADER_GL1 + BODY };
}
