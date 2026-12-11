/*
 * The kit a dot-art scene is drawn with (D170). A scene builds rounded solids, faces and lines in
 * world space; the kit paints them as greys, back to front, into the buffer the dots are read from.
 * Grey is lighting: a face pointing up is nearly white (dense dots), one pointing down-left a
 * lighter grey, one pointing down-right darker (sparse dots), and edges are black (a one-dot gap
 * between faces). That is what makes a few hundred dots read as a solid object (Clearlook's
 * empty-state art, docs/reference/clearlook-study.md §11).
 */

import {
  IDENTITY,
  type Mat,
  type RingSample,
  TOWARD_CAMERA,
  type Vec3,
  apply,
  applyNormal,
  circle,
  depth,
  multiply,
  project,
  rotation,
  rrect,
  scaling,
  translation,
} from "./iso";

/** Greys by role. Faces default to their lighting; these are for prints, holes and lines. */
export const TONE = {
  /** A face pointing up. */
  top: 1,
  /** A side pointing down-left. */
  left: 0.79,
  /** A side pointing down-right. */
  right: 0.63,
  /** A recess or an empty slot: a few dots. */
  hole: 0.3,
  /** Something printed faintly on a face. */
  faint: 0.45,
  /** Something printed on a face, a step darker than it. */
  print: 0.6,
  /** A bright line or mark: the one place to look. */
  bright: 1,
} as const;

export type SolidOptions = {
  /** The cap's grey (the face at z1, or z0 when that one faces the camera); its lighting by default. */
  cap?: number;
  /** Scales every face's grey: below 1 for a lighter material (sparser dots). */
  material?: number;
  /** Gap lines round the cap, the outline and sharp corners. Default true. */
  edges?: boolean;
};

export type Kit = {
  push(): void;
  pop(): void;
  translate(x: number, y: number, z: number): void;
  /** Turns about an axis through `origin` (local units). */
  rotate(axis: "x" | "y" | "z", angle: number, origin?: Vec3): void;
  scale(s: number, origin?: Vec3): void;
  /** A footprint (a ring of samples) standing from z0 to z1. */
  solid(
    ring: RingSample[],
    z0: number,
    z1: number,
    options?: SolidOptions,
  ): void;
  /** A rounded box from (x0, y0, z0) to (x1, y1, z1). */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    radius?: number,
    options?: SolidOptions,
  ): void;
  /** A cylinder standing on the ground plane at (cx, cy). */
  cylinder(
    cx: number,
    cy: number,
    r: number,
    z0: number,
    z1: number,
    options?: SolidOptions,
  ): void;
  /** A filled polygon; `tone` "lit" shades it by the way it faces. */
  face(points: Vec3[], tone: number | "lit", rim?: boolean): void;
  /** A flat rounded rectangle at height z, printed on whatever it lies on. */
  plate(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    z: number,
    tone: number,
    rim?: boolean,
  ): void;
  /** A flat disc at height z. */
  disc(
    cx: number,
    cy: number,
    r: number,
    z: number,
    tone: number,
    rim?: boolean,
  ): void;
  /** A black line: a cut between parts, or a line of text printed on a face. */
  gap(points: Vec3[], closed?: boolean, width?: number): void;
  /** A grey line (bright by default): an edge to look at, a string, a guide. */
  line(points: Vec3[], tone?: number, width?: number, dash?: number[]): void;
  /** A soft shadow on the ground (z 0 in local space). */
  shadow(x: number, y: number, rx: number, ry: number, strength?: number): void;
};

/** Where a scene's drawing reaches on screen (world units, projected), for fitting it to its box. */
export type Bounds = { x0: number; y0: number; x1: number; y1: number };

const shade = (n: Vec3, material: number): number => {
  const wx = Math.max(0, n[0]);
  const wy = Math.max(0, n[1]);
  const wz = Math.max(0, n[2]);
  const sum = wx + wy + wz;
  const tone =
    sum < 1e-3
      ? TONE.right
      : (wz * TONE.top + wy * TONE.left + wx * TONE.right) / sum;
  return tone * material;
};

const facing = (n: Vec3) =>
  n[0] * TOWARD_CAMERA[0] + n[1] * TOWARD_CAMERA[1] + n[2] * TOWARD_CAMERA[2] >
  1e-3;

/** Default widths, in buffer pixels (the buffer is two pixels a dot). */
const GAP = 1.15;
const LINE = 1.7;

/**
 * A kit drawing into `ctx` (already transformed so world-projected units land in the buffer; `px`
 * is one buffer pixel in those units), or, with no context, one that only records `bounds`.
 */
export function createKit(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null,
  px: number,
  bounds?: Bounds,
): Kit {
  let m: Mat = IDENTITY;
  const stack: Mat[] = [];

  const screen = (p: Vec3) => {
    const s = project(apply(m, p));
    if (bounds) {
      if (s[0] < bounds.x0) bounds.x0 = s[0];
      if (s[0] > bounds.x1) bounds.x1 = s[0];
      if (s[1] < bounds.y0) bounds.y0 = s[1];
      if (s[1] > bounds.y1) bounds.y1 = s[1];
    }
    return s;
  };

  const grey = (v: number) => {
    const c = Math.round(Math.max(0, Math.min(1, v)) * 255);
    return `rgb(${c},${c},${c})`;
  };

  const trace = (points: Vec3[], closed: boolean) => {
    const path = new Path2D();
    points.forEach((p, i) => {
      const [x, y] = screen(p);
      if (i) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    if (closed) path.closePath();
    return path;
  };

  const fill = (points: Vec3[], tone: number) => {
    if (!ctx) return void points.forEach(screen);
    ctx.fillStyle = grey(tone);
    ctx.fill(trace(points, true));
  };

  const stroke = (
    points: Vec3[],
    closed: boolean,
    tone: number,
    width: number,
    dash?: number[],
  ) => {
    if (!ctx) return void points.forEach(screen);
    ctx.strokeStyle = grey(tone);
    ctx.lineWidth = width * px;
    ctx.setLineDash(dash ? dash.map((d) => d * px) : []);
    ctx.stroke(trace(points, closed));
    if (dash) ctx.setLineDash([]);
  };

  const kit: Kit = {
    push: () => void stack.push(m),
    pop: () => void (m = stack.pop() ?? IDENTITY),
    translate: (x, y, z) => void (m = multiply(m, translation(x, y, z))),
    rotate(axis, angle, origin = [0, 0, 0]) {
      m = multiply(m, translation(...origin));
      m = multiply(m, rotation(axis, angle));
      m = multiply(m, translation(-origin[0], -origin[1], -origin[2]));
    },
    scale(s, origin = [0, 0, 0]) {
      m = multiply(m, translation(...origin));
      m = multiply(m, scaling(s));
      m = multiply(m, translation(-origin[0], -origin[1], -origin[2]));
    },

    solid(ring, z0, z1, options = {}) {
      const material = options.material ?? 1;
      const edges = options.edges ?? true;
      const n = ring.length;
      type Quad = {
        i: number;
        pts: Vec3[];
        normal: Vec3;
        d: number;
        seen: boolean;
        len: number;
      };
      const quads: Quad[] = [];
      for (let i = 0; i < n; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % n]!;
        const pts: Vec3[] = [
          [a.u, a.v, z0],
          [b.u, b.v, z0],
          [b.u, b.v, z1],
          [a.u, a.v, z1],
        ];
        const normal = applyNormal(m, [
          (a.nu + b.nu) / 2,
          (a.nv + b.nv) / 2,
          0,
        ]);
        const world = pts.map((p) => apply(m, p));
        const centre: Vec3 = [
          (world[0]![0] + world[2]![0]) / 2,
          (world[0]![1] + world[2]![1]) / 2,
          (world[0]![2] + world[2]![2]) / 2,
        ];
        quads.push({
          i,
          pts,
          normal,
          d: depth(centre),
          seen: facing(normal),
          len: Math.hypot(b.u - a.u, b.v - a.v),
        });
      }
      for (const q of [...quads].sort((p, q2) => p.d - q2.d))
        if (q.seen && q.len > 1e-6) fill(q.pts, shade(q.normal, material));

      const up = applyNormal(m, [0, 0, 1]);
      const capZ = facing(up) ? z1 : z0;
      const capNormal: Vec3 = capZ === z1 ? up : [-up[0], -up[1], -up[2]];
      const cap = ring.map((q): Vec3 => [q.u, q.v, capZ]);
      if (facing(capNormal) || capZ === z1)
        fill(
          cap,
          options.cap !== undefined
            ? options.cap * material
            : shade(capNormal, material),
        );
      if (!edges) return;

      // The outline of the seen sides (both ends of the band and its two long edges), sharp corners.
      const seen = quads.filter((q) => q.seen && q.len > 1e-6);
      if (seen.length) {
        let previous: Quad | null = null;
        for (let k = 0; k < n; k++) {
          const q = quads[k]!;
          if (!q.seen || q.len <= 1e-6) continue;
          const a = ring[q.i]!;
          const b = ring[(q.i + 1) % n]!;
          stroke(
            [
              [a.u, a.v, z0],
              [b.u, b.v, z0],
            ],
            false,
            0,
            GAP,
          );
          stroke(
            [
              [a.u, a.v, z1],
              [b.u, b.v, z1],
            ],
            false,
            0,
            GAP,
          );
          // The neighbours along the ring, skipping zero-length steps (a sharp corner's samples).
          const near = (step: 1 | -1) => {
            for (let j = 1; j < n; j++) {
              const o = quads[(k + step * j + n * j) % n]!;
              if (o.len > 1e-6) return o;
            }
            return q;
          };
          const startsRun = !near(-1).seen;
          const sharp =
            previous !== null &&
            previous.normal[0] * q.normal[0] +
              previous.normal[1] * q.normal[1] +
              previous.normal[2] * q.normal[2] <
              0.8;
          if (startsRun || sharp)
            stroke(
              [
                [a.u, a.v, z0],
                [a.u, a.v, z1],
              ],
              false,
              0,
              GAP,
            );
          if (!near(1).seen)
            stroke(
              [
                [b.u, b.v, z0],
                [b.u, b.v, z1],
              ],
              false,
              0,
              GAP,
            );
          previous = q;
        }
      }
      stroke(cap, true, 0, GAP);
    },

    box(x0, y0, z0, x1, y1, z1, radius = 0.6, options) {
      kit.solid(rrect(x0, y0, x1, y1, radius), z0, z1, options);
    },

    cylinder(cx, cy, r, z0, z1, options) {
      kit.solid(circle(cx, cy, r), z0, z1, options);
    },

    face(points, tone, rim = true) {
      let grey = typeof tone === "number" ? tone : 1;
      if (tone === "lit" && points.length >= 3) {
        const [a, b, c] = points.map((p) => apply(m, p)) as [Vec3, Vec3, Vec3];
        const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let nrm: Vec3 = [
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        ];
        const l = Math.hypot(...nrm) || 1;
        nrm = [nrm[0] / l, nrm[1] / l, nrm[2] / l];
        if (!facing(nrm)) nrm = [-nrm[0], -nrm[1], -nrm[2]];
        grey = shade(nrm, 1);
      }
      fill(points, grey);
      if (rim) stroke(points, true, 0, GAP);
    },

    plate(x0, y0, x1, y1, r, z, tone, rim = true) {
      kit.face(
        rrect(x0, y0, x1, y1, r, 4).map((q): Vec3 => [q.u, q.v, z]),
        tone,
        rim,
      );
    },

    disc(cx, cy, r, z, tone, rim = true) {
      kit.face(
        circle(cx, cy, r).map((q): Vec3 => [q.u, q.v, z]),
        tone,
        rim,
      );
    },

    gap: (points, closed = false, width = GAP) =>
      stroke(points, closed, 0, width),

    line: (points, tone = TONE.bright, width = LINE, dash) =>
      stroke(points, false, tone, width, dash),

    shadow(x, y, rx, ry, strength = 0.16) {
      const [sx, sy] = screen([x, y, 0]);
      screen([x - rx, y, 0]);
      screen([x + rx, y, 0]);
      if (!ctx) return;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, grey(strength));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
  return kit;
}
