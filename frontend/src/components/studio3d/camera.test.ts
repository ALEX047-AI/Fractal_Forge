import {
  cameraBasis,
  clampCamera,
  dolly,
  dot,
  eyePosition,
  length,
  lightDirection,
  orbit,
  rayDirection,
  wrapDeg,
  type Vec3
} from './camera';

const close = (a: Vec3 | number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));

describe('camera convention (matches backend/core/mandelbulb.py)', () => {
  it('places the eye on the +Z axis for yaw 0, pitch 0', () => {
    close(eyePosition({ yaw: 0, pitch: 0, distance: 3, fov: 45 }), [0, 0, 3]);
  });

  it('yaw 90° moves the eye to +X, pitch 90° to +Y', () => {
    close(eyePosition({ yaw: 90, pitch: 0, distance: 2, fov: 45 }), [2, 0, 0]);
    const top = eyePosition({ yaw: 0, pitch: 89.999999, distance: 2, fov: 45 });
    expect(top[1]).toBeCloseTo(2, 6);
  });

  it('builds an orthonormal right-handed basis looking at the origin', () => {
    const b = cameraBasis({ yaw: 37, pitch: -22, distance: 4, fov: 60 });
    expect(length(b.forward)).toBeCloseTo(1, 12);
    expect(length(b.right)).toBeCloseTo(1, 12);
    expect(length(b.up)).toBeCloseTo(1, 12);
    expect(dot(b.forward, b.right)).toBeCloseTo(0, 12);
    expect(dot(b.forward, b.up)).toBeCloseTo(0, 12);
    expect(dot(b.right, [0, 1, 0])).toBeCloseTo(0, 12); // horizon stays level
    expect(b.up[1]).toBeGreaterThan(0);
    // forward points at the origin
    close(
      b.forward,
      b.eye.map((v) => -v / 4)
    );
  });

  it('reproduces the backend pixel rays (Camera(30, 20, 3, 45), 4×2)', () => {
    const b = cameraBasis({ yaw: 30, pitch: 20, distance: 3, fov: 45 });
    close(b.eye, [1.4095389311788624, 1.0260604299770062, 2.4413930440481213]);
    const px = (i: number, j: number, w: number, h: number) =>
      rayDirection(b, ((i + 0.5) / w) * 2 - 1, 1 - ((j + 0.5) / h) * 2, w / h);
    close(px(0, 0, 4, 2), [-0.872813063145634, -0.12331098811089306, -0.4722200302967363]);
    close(px(3, 0, 4, 2), [0.02745198915998622, -0.12331098811089303, -0.9919883005873986]);
    close(px(1, 1, 4, 2), [-0.5890425688501094, -0.515001259625183, -0.6227379502382515]);
  });

  it('reproduces the backend pixel rays (Camera(-120, -35, 5, 70), 3×3)', () => {
    const b = cameraBasis({ yaw: -120, pitch: -35, distance: 5, fov: 70 });
    close(b.eye, [-3.547032399581113, -2.8678821817552302, -2.0478801107224784]);
    const px = (i: number, j: number) => rayDirection(b, ((i + 0.5) / 3) * 2 - 1, 1 - ((j + 0.5) / 3) * 2, 1);
    close(px(0, 0), [0.593306433916148, 0.7977943931314238, -0.10729203960111289]);
    close(px(1, 1), [0.7094064799162226, 0.5735764363510462, 0.40957602214449573]);
    close(px(2, 2), [0.5907600156655655, 0.1595588786262847, 0.7909131230055192]);
  });
});

describe('orbit controls', () => {
  const start = { yaw: 30, pitch: 20, distance: 3, fov: 45 };
  it('drag right decreases yaw, drag down increases pitch', () => {
    const c = orbit(start, 100, 0);
    expect(c.yaw).toBeLessThan(30);
    expect(orbit(start, 0, 50).pitch).toBeGreaterThan(20);
  });
  it('clamps pitch to ±89° and wraps yaw', () => {
    expect(orbit(start, 0, 10000).pitch).toBe(89);
    expect(orbit(start, 0, -10000).pitch).toBe(-89);
    expect(wrapDeg(190)).toBe(-170);
    expect(wrapDeg(-180)).toBe(180);
    expect(wrapDeg(720)).toBe(0);
  });
  it('dolly is exponential and clamped to the backend range 1.2–12', () => {
    const a = dolly(start, 100).distance;
    const b = dolly({ ...start, distance: a }, -100).distance;
    expect(a).toBeGreaterThan(3);
    expect(b).toBeCloseTo(3, 3);
    expect(dolly(start, 1e6).distance).toBe(12);
    expect(dolly(start, -1e6).distance).toBe(1.2);
  });
  it('clampCamera repairs non-finite values', () => {
    expect(clampCamera({ yaw: NaN, pitch: 400, distance: 0, fov: 500 })).toEqual({
      yaw: 30,
      pitch: 89,
      distance: 1.2,
      fov: 120
    });
  });
});

describe('light direction', () => {
  it('uses the camera convention and is a unit vector', () => {
    close(lightDirection(0, 0), [0, 0, 1]);
    close(lightDirection(90, 0), [1, 0, 0]);
    expect(length(lightDirection(37, 53))).toBeCloseTo(1, 12);
    expect(lightDirection(10, 89)[1]).toBeGreaterThan(0.99);
  });
});
