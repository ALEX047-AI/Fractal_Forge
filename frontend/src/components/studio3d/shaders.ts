/**
 * GLSL for the WebGL ray marcher (full-screen triangle + fragment shader).
 *
 * The distance estimators are line-by-line ports of backend/core/mandelbulb.py:
 *   Mandelbulb (White–Nylander):  theta = acos(z/r)·n, phi = atan2(y, x)·n,
 *     dr = n·r^(n-1)·dr + 1,  z = r^n (sin θ cos φ, sin θ sin φ, cos θ) + c,
 *     DE = 0.5·log(r)·r/dr, orbit trap = min r;
 *   Menger sponge: box SDF of [-1,1]^3 intersected with the cross-shaped holes
 *     of each level, trap = last level that carved the point / levels.
 * Hit test and step:  d < eps·max(t, 1),  t += max(d, eps/2)  (as on the CPU).
 * AO is step-count based: 1 − (steps/maxSteps)^0.6  (as on the CPU).
 *
 * The body is written in GLSL ES 1.00 style (constant loop bounds with break,
 * uniform arrays indexed only by loop indices) so it compiles on WebGL1 and,
 * with a tiny header, as GLSL ES 3.00 on WebGL2.
 */

const HEADER_GL2 = `#version 300 es
precision highp float;
precision highp int;
out vec4 ffFragColor;
#define FRAG_OUT ffFragColor
`;

const HEADER_GL1 = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp int;
#else
precision mediump float;
precision mediump int;
#endif
#define FRAG_OUT gl_FragColor
`;

const VERT_GL2 = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const VERT_GL1 = `attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const BODY = `
uniform vec2 uRes;
uniform vec3 uEye;
uniform vec3 uFwd;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTanHalf;
uniform int uShape;
uniform float uPower;
uniform int uIter;
uniform float uBail;
uniform int uMaxSteps;
uniform float uEps;
uniform float uBound;
uniform vec3 uLight;
uniform float uAmbient;
uniform float uDiffuse;
uniform float uSpecular;
uniform float uAO;
uniform float uShadows;
uniform float uShadowK;
uniform float uStopPos[8];
uniform vec3 uStopCol[8];
uniform float uColScale;
uniform float uColOffset;
uniform vec3 uBg;
uniform float uGlow;
uniform vec3 uGlowCol;

const int MAX_ITER = 30;
const int MAX_LEVEL = 7;
const int MAX_STEPS = 512;
const int SHADOW_STEPS = 64;

// x = distance estimate, y = orbit trap
vec2 bulbDE(vec3 p) {
  vec3 z = p;
  float dr = 1.0;
  float r = length(z);
  float trap = 1000.0;
  for (int i = 0; i < MAX_ITER; i++) {
    if (i >= uIter) break;
    r = length(z);
    if (r > uBail) break;
    trap = min(trap, r);
    float rs = max(r, 1.0e-7);
    float theta = acos(clamp(z.z / rs, -1.0, 1.0)) * uPower;
    float phi = (abs(z.x) + abs(z.y) > 0.0) ? atan(z.y, z.x) * uPower : 0.0;
    float rp = pow(rs, uPower - 1.0);
    dr = uPower * rp * dr + 1.0;
    float zr = rp * rs;
    z = zr * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)) + p;
  }
  r = length(z);
  float de = 0.5 * log(max(r, 1.0e-7)) * r / dr;
  return vec2(de, trap > 999.0 ? 0.0 : trap);
}

vec2 mengerDE(vec3 p) {
  vec3 q = abs(p) - vec3(1.0);
  float d = length(max(q, vec3(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
  float s = 1.0;
  float trap = 0.0;
  for (int k = 0; k < MAX_LEVEL; k++) {
    if (k >= uIter) break;
    vec3 a = mod(p * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    if (c > d) {
      d = c;
      trap = float(k + 1);
    }
  }
  return vec2(d, trap / max(1.0, float(uIter)));
}

vec2 sceneDE(vec3 p) {
  if (uShape == 1) return mengerDE(p);
  return bulbDE(p);
}

vec2 sphereHit(vec3 ro, vec3 rd, float radius) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - radius * radius;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0, -1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

vec3 paletteAt(float x) {
  if (x <= uStopPos[0]) return uStopCol[0];
  for (int i = 0; i < 7; i++) {
    float a = uStopPos[i];
    float b = uStopPos[i + 1];
    if (x >= a && x <= b) {
      float k = clamp((x - a) / max(b - a, 1.0e-5), 0.0, 1.0);
      return mix(uStopCol[i], uStopCol[i + 1], k);
    }
  }
  return uStopCol[7];
}

float softShadow(vec3 ro, vec3 rd, float k) {
  float res = 1.0;
  float t = 0.0;
  for (int i = 0; i < SHADOW_STEPS; i++) {
    float h = sceneDE(ro + rd * t).x;
    if (h < 1.0e-4) return 0.0;
    res = min(res, k * h / max(t, 1.0e-3));
    t += clamp(h, 0.004, 0.25);
    if (t > 4.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  float aspect = uRes.x / uRes.y;
  vec3 ro = uEye;
  vec3 rd = normalize(uFwd + ndc.x * uTanHalf * aspect * uRight + ndc.y * uTanHalf * uUp);

  vec3 col = uBg * (1.0 - 0.18 * dot(ndc, ndc));
  vec2 range = sphereHit(ro, rd, uBound);
  if (range.y > 0.0) {
    float t = max(range.x, 0.0);
    float tFar = range.y;
    bool hit = false;
    float steps = 0.0;
    float trap = 0.0;
    for (int i = 0; i < MAX_STEPS; i++) {
      if (i >= uMaxSteps) break;
      vec2 h = sceneDE(ro + rd * t);
      steps += 1.0;
      if (h.x < uEps * max(t, 1.0)) {
        hit = true;
        trap = h.y;
        break;
      }
      t += max(h.x, uEps * 0.5);
      if (t > tFar) break;
    }
    float stepRatio = clamp(steps / float(uMaxSteps), 0.0, 1.0);
    if (hit) {
      vec3 p = ro + rd * t;
      float e = max(uEps * max(t, 1.0), 1.0e-5);
      vec3 g = vec3(
        sceneDE(p + vec3(e, 0.0, 0.0)).x - sceneDE(p - vec3(e, 0.0, 0.0)).x,
        sceneDE(p + vec3(0.0, e, 0.0)).x - sceneDE(p - vec3(0.0, e, 0.0)).x,
        sceneDE(p + vec3(0.0, 0.0, e)).x - sceneDE(p - vec3(0.0, 0.0, e)).x);
      float glen = length(g);
      vec3 n = glen > 0.0 ? g / glen : -rd;
      vec3 L = normalize(uLight);
      float diff = max(dot(n, L), 0.0);
      float sh = 1.0;
      if (uShadows > 0.5 && diff > 0.0) sh = softShadow(p + n * e * 4.0, L, uShadowK);
      float ao = mix(1.0, 1.0 - pow(stepRatio, 0.6), uAO);
      float x = clamp(trap * uColScale + uColOffset, 0.0, 1.0);
      vec3 base = paletteAt(x);
      vec3 H = normalize(L - rd);
      float spec = pow(max(dot(n, H), 0.0), 40.0) * uSpecular * sh;
      col = base * (uAmbient + uDiffuse * diff * sh) * ao + vec3(spec) * ao;
    } else {
      col = mix(col, uGlowCol, clamp(uGlow * pow(stepRatio * 3.0, 1.5), 0.0, 1.0));
    }
  }
  FRAG_OUT = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export function shaderSources(api: 'webgl2' | 'webgl1'): { vertex: string; fragment: string } {
  return api === 'webgl2'
    ? { vertex: VERT_GL2, fragment: HEADER_GL2 + BODY }
    : { vertex: VERT_GL1, fragment: HEADER_GL1 + BODY };
}

/** Names of all uniforms in the fragment shader except uRes (set by the renderer). */
export const SHADER_UNIFORMS = Array.from(BODY.matchAll(/^uniform \w+ (\w+)(\[\d+\])?;/gm), (m) => m[1]).filter(
  (n) => n !== 'uRes'
);
