import type { RingSample, Vec3 } from "../iso";
import type { Kit } from "../kit";

/** 0 → 1 with soft ends; clamps. */
export function smooth(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

/** Part `i` of `n`'s own 0 → 1 within a shared progress `p`, each starting a little after the last. */
export function stagger(p: number, i: number, n: number, spread = 0.5): number {
  return smooth((p - (i / Math.max(1, n - 1)) * spread) / (1 - spread));
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Draws on a wall facing +y (the lit left side of the view) through world y = `y`: inside, local
 * u is world x, local v is height, and local z runs away from the camera (world y = y − z). A solid
 * from z −t to 0 is a slab t thick standing in front of y; print on it at z −t − 0.02.
 */
export function onLeft(kit: Kit, y: number, draw: () => void) {
  kit.push();
  kit.translate(0, y, 0);
  kit.rotate("x", Math.PI / 2);
  draw();
  kit.pop();
}

/**
 * Draws on a wall facing +x (the shaded right side) through world x = `x`: local u is world y
 * (which runs down to the left on screen), local v is height, local z is toward the camera.
 */
export function onRight(kit: Kit, x: number, draw: () => void) {
  kit.push();
  kit.translate(x, 0, 0);
  kit.rotate("z", Math.PI / 2);
  kit.rotate("x", Math.PI / 2);
  draw();
  kit.pop();
}

/** A sharp-cornered polygon (any winding) as a footprint ring with outward normals. */
export function polygon(points: [number, number][]): RingSample[] {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[(i + 1) % points.length]!;
    area += x0 * y1 - x1 * y0;
  }
  const pts = area >= 0 ? points : [...points].reverse();
  const out: RingSample[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nu = (y1 - y0) / l;
    const nv = -(x1 - x0) / l;
    out.push({ u: x0, v: y0, nu, nv }, { u: x1, v: y1, nu, nv });
  }
  return out;
}

/** Printed text: one black line per row of [u0, u1, v], at depth z. */
export function lines(
  kit: Kit,
  rows: [number, number, number][],
  z: number,
  width?: number,
) {
  for (const [u0, u1, v] of rows)
    kit.gap([[u0, v, z] as Vec3, [u1, v, z] as Vec3], false, width);
}
