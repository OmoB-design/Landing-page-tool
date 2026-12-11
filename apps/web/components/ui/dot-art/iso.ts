/*
 * The isometric camera and rounded footprints the dot art is drawn with (D170). The camera and the
 * rings follow Hairline's kernel (@lucasmarkes/hairline, MIT; THIRD_PARTY_NOTICES.md), so the
 * figures share the Build page's geometry: world x/y on the ground, z up, the 2:1 view with +x
 * running down to the right and +y down to the left.
 */

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

/** A sample of a rounded footprint: where it is, and which way its edge faces (unit). */
export type RingSample = { u: number; v: number; nu: number; nv: number };

/** sin(elevation): 0.5 is the 2:1 view. */
const K = 0.5;
const ZF = Math.sqrt(1 - K * K);
const S = Math.SQRT1_2;

/** World to screen (units, before fitting): Hairline's `proj` at azimuth 45°, k 0.5, scale 1. */
export function project([x, y, z]: Vec3): Vec2 {
  return [(x - y) * S, (x + y) * S * K - z * ZF];
}

/** The unit vector from the scene toward the camera; a face is seen when its normal points along it. */
export const TOWARD_CAMERA: Vec3 = [S * ZF, S * ZF, K];

/** How near a world point is to the camera (larger is nearer): for painting far to near. */
export const depth = ([x, y, z]: Vec3): number =>
  x * TOWARD_CAMERA[0] + y * TOWARD_CAMERA[1] + z * TOWARD_CAMERA[2];

const rad = (deg: number) => (deg * Math.PI) / 180;

/** A rounded rectangle as a ring of samples, `n` steps round each corner (Hairline's `rrect`). */
export function rrect(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  r: number,
  n = 5,
): RingSample[] {
  const radius = Math.max(0, Math.min(r, (u1 - u0) / 2, (v1 - v0) / 2));
  const out: RingSample[] = [];
  const corners: [number, number, number][] = [
    [u1 - radius, v1 - radius, 0],
    [u0 + radius, v1 - radius, 90],
    [u0 + radius, v0 + radius, 180],
    [u1 - radius, v0 + radius, 270],
  ];
  for (const [cu, cv, a0] of corners)
    for (let k = 0; k <= n; k++) {
      const a = rad(a0 + (90 * k) / n);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      out.push({ u: cu + radius * ca, v: cv + radius * sa, nu: ca, nv: sa });
    }
  return out;
}

/** A circle of radius `r` round (cu, cv) as a ring (Hairline's `circ`, moved). */
export function circle(
  cu: number,
  cv: number,
  r: number,
  n = 48,
): RingSample[] {
  const out: RingSample[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    out.push({ u: cu + r * ca, v: cv + r * sa, nu: ca, nv: sa });
  }
  return out;
}

/** A 3 × 4 affine matrix, row by row. */
export type Mat = number[];

export const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

export function multiply(a: Mat, b: Mat): Mat {
  const out = new Array<number>(12);
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++)
      out[r * 4 + c] =
        a[r * 4]! * b[c]! +
        a[r * 4 + 1]! * b[4 + c]! +
        a[r * 4 + 2]! * b[8 + c]! +
        (c === 3 ? a[r * 4 + 3]! : 0);
  return out;
}

export function apply(m: Mat, [x, y, z]: Vec3): Vec3 {
  return [
    m[0]! * x + m[1]! * y + m[2]! * z + m[3]!,
    m[4]! * x + m[5]! * y + m[6]! * z + m[7]!,
    m[8]! * x + m[9]! * y + m[10]! * z + m[11]!,
  ];
}

/** A direction through the matrix (no translation), normalised. */
export function applyNormal(m: Mat, [x, y, z]: Vec3): Vec3 {
  const v: Vec3 = [
    m[0]! * x + m[1]! * y + m[2]! * z,
    m[4]! * x + m[5]! * y + m[6]! * z,
    m[8]! * x + m[9]! * y + m[10]! * z,
  ];
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export const translation = (x: number, y: number, z: number): Mat => [
  1,
  0,
  0,
  x,
  0,
  1,
  0,
  y,
  0,
  0,
  1,
  z,
];

export function rotation(axis: "x" | "y" | "z", angle: number): Mat {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
  if (axis === "y") return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
}

export const scaling = (s: number): Mat => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0];
