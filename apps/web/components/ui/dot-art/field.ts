/*
 * The dots (D170). A scene's greys become a grid of square dots by blue-noise thresholding; a
 * displacement field moves them when the pointer passes, swipes or presses, and springs them home.
 * Behaviour and constants follow Clearlook's empty-state art as read from its code and measured
 * (docs/reference/clearlook-study.md §11); the implementation is Lander's.
 */

import { NOISE_SIZE, noise } from "./noise";
import { type Scene, paintScene } from "./scene";

/** How the dots feel; the dev page's dials change them. */
export type Feel = {
  /** Padding round the art for scattered dots, as a share of each side. */
  pad: number;
  /** The pointer's reach, as a share of the art's width in cells (at least 5 cells). */
  reach: number;
  /** How far a swipe drags the dots along. */
  drag: number;
  /** How far hovering pushes dots away. */
  push: number;
  /** The hole a press carves, in reaches. */
  carve: number;
  /** The kick a press gives the dots round it. */
  burst: number;
  /** How fast a carved hole closes (per second). */
  heal: number;
  spring: number;
  damping: number;
};

export const FEEL: Feel = {
  pad: 0.14,
  reach: 0.07,
  drag: 0.9,
  push: 0.22,
  carve: 1.05,
  burst: 120,
  heal: 3.4,
  spring: 36,
  damping: 7.4,
};

export type Inks = {
  /** The colour at the top left, and at the bottom right, as [r, g, b]. */
  a: [number, number, number];
  b: [number, number, number];
};

/** Tone to dot density: faint greys thin out fast, bright ones fill in. */
const CURVE: [number, number][] = [
  [0.05, 0],
  [0.3, 0.08],
  [0.55, 0.26],
  [0.63, 0.36],
  [0.7, 0.66],
  [0.76, 0.86],
  [0.85, 0.92],
  [1, 0.975],
];

function density(v: number): number {
  for (let i = 1; i < CURVE.length; i++) {
    const [x1, y1] = CURVE[i]!;
    if (v <= x1) {
      const [x0, y0] = CURVE[i - 1]!;
      return y0 + ((v - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return CURVE[CURVE.length - 1]![1];
}

/** A steady pseudo-random number in [0, 1) per cell, so each dot keeps its own small variation. */
const hash = (x: number, y: number, s = 0) =>
  ((((x * 73856093) ^ (y * 19349663) ^ (s * 83492791)) >>> 0) % 10007) / 10007;

type Buffer2D = {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
};

function makeBuffer(w: number, h: number): Buffer2D {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) return { canvas, ctx };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2D canvas");
  return { canvas, ctx };
}

export class DotField {
  readonly W: number;
  readonly H: number;
  readonly padX: number;
  readonly padY: number;
  private readonly cell: number;
  private readonly dot: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly ox: number;
  private readonly oy: number;
  /** The art's own grid (without the padding), and where it starts in the full grid. */
  private readonly ac: number;
  private readonly ar: number;
  private readonly aq: number;
  private readonly arow: number;
  private readonly tone: Buffer2D;
  private on: Int32Array;
  private colour: Uint32Array;
  private jitter: Float32Array;
  private was: Uint8Array;
  private count = 0;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  /** The displacement field: one cell per 2 × 2 dots, with velocities and a carved hole. */
  private readonly F = 2;
  private readonly fw: number;
  private readonly fh: number;
  private readonly Dx: Float32Array;
  private readonly Dy: Float32Array;
  private readonly Vx: Float32Array;
  private readonly Vy: Float32Array;
  private readonly Mx: Float32Array;
  private readonly My: Float32Array;
  private readonly R: number;
  private px = 0;
  private py = 0;
  private mx = 0;
  private my = 0;
  private inside = false;
  private pressed = false;
  private kick = false;
  private phase: [number, number, number] = [0, 0, 0];
  /** Whether anything is still displaced (the field needs stepping). */
  active = false;

  constructor(
    private readonly scene: Scene,
    /** The art's size in CSS pixels. */
    width: number,
    height: number,
    private readonly dpr: number,
    private inks: Inks,
    private readonly feel: Feel = FEEL,
    cell = 3,
  ) {
    const cw = width * dpr;
    const ch = height * dpr;
    this.padX = Math.round(cw * feel.pad);
    this.padY = Math.round(ch * feel.pad);
    this.W = Math.max(1, Math.round(cw) + this.padX * 2);
    this.H = Math.max(1, Math.round(ch) + this.padY * 2);
    this.cell = Math.max(3, Math.round(cell));
    this.dot = this.cell <= 4 ? this.cell - 1 : Math.round(this.cell * 0.72);
    this.cols = Math.floor(this.W / this.cell);
    this.rows = Math.floor(this.H / this.cell);
    this.ox = Math.floor((this.W - this.cols * this.cell) / 2);
    this.oy = Math.floor((this.H - this.rows * this.cell) / 2);
    this.ac = Math.max(1, Math.round(cw / this.cell));
    this.ar = Math.max(1, Math.round(ch / this.cell));
    this.aq = Math.round((this.padX - this.ox) / this.cell);
    this.arow = Math.round((this.padY - this.oy) / this.cell);
    this.tone = makeBuffer(this.ac * 2, this.ar * 2);
    const m = this.cols * this.rows;
    this.on = new Int32Array(m);
    this.colour = new Uint32Array(m);
    this.jitter = new Float32Array(m);
    this.was = new Uint8Array(this.ac * this.ar);
    this.image = new ImageData(this.W, this.H);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.fw = Math.ceil(this.cols / this.F) + 2;
    this.fh = Math.ceil(this.rows / this.F) + 2;
    const f = this.fw * this.fh;
    this.Dx = new Float32Array(f);
    this.Dy = new Float32Array(f);
    this.Vx = new Float32Array(f);
    this.Vy = new Float32Array(f);
    this.Mx = new Float32Array(f);
    this.My = new Float32Array(f);
    this.R = Math.max(5, this.ac * feel.reach);
  }

  setInks(inks: Inks) {
    this.inks = inks;
  }

  /** Paints the scene at time `t` and pose `hover`, and decides which cells hold a dot. */
  setTone(t: number, hover: number) {
    const { ac, ar, cols } = this;
    const tw = ac * 2;
    paintScene(this.tone.ctx, tw, ar * 2, this.scene, t, hover);
    const data = this.tone.ctx.getImageData(0, 0, tw, ar * 2).data;
    const thresholds = noise();
    const [a, b] = [this.inks.a, this.inks.b];
    // Light inks (a dark theme) lift the brightest faces toward white, as light catches them.
    const lightInks = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2] > 135;
    let n = 0;
    for (let y = 0; y < ar; y++)
      for (let x = 0; x < ac; x++) {
        // A 2 × 2 block becomes one value: its mean, pulled toward its darkest pixel so gaps stay sharp.
        let sum = 0;
        let min = 1;
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 2; i++) {
            const v = data[((y * 2 + j) * tw + x * 2 + i) * 4]! / 255;
            sum += v;
            if (v < min) min = v;
          }
        const mean = sum / 4;
        const v = Math.min(mean, (mean + min) / 2);
        const k = y * ac + x;
        if (v < 0.05) {
          this.was[k] = 0;
          continue;
        }
        const u = x / ac;
        const w = y / ar;
        const d = Math.min(
          0.985,
          density(v) * (1.12 - 0.3 * (u * 0.45 + w * 0.55)),
        );
        const gx = x + this.aq;
        const gy = y + this.arow;
        const t0 =
          thresholds[(gy % NOISE_SIZE) * NOISE_SIZE + (gx % NOISE_SIZE)]!;
        // Hysteresis: a dot that was on stays on a little longer, so moving scenes don't flicker.
        const on = this.was[k] ? d > t0 - 0.05 : d > t0 + 0.05;
        this.was[k] = on ? 1 : 0;
        if (!on) continue;
        const along = w * 0.75 + u * 0.25;
        const light =
          (0.6 + 0.4 * Math.min(1, v)) * (1 + (hash(x, y) - 0.5) * 0.16);
        const lift = lightInks ? Math.max(0, v - 0.85) * 0.9 + 0.05 : 0;
        const tint = hash(x, y, 1) - 0.5;
        const channel = (c: 0 | 1 | 2) => {
          let value = a[c] + (b[c] - a[c]) * along;
          value += (255 - value) * lift;
          value += (c === 0 ? 1 : c === 2 ? -1 : 0) * tint * 22;
          return Math.max(0, Math.min(255, Math.round(value * light)));
        };
        this.on[n] = gy * cols + gx;
        this.colour[n] =
          ((255 << 24) |
            (channel(2) << 16) |
            (channel(1) << 8) |
            channel(0)) >>>
          0;
        this.jitter[n] = 0.74 + 0.52 * hash(x, y, 2);
        n++;
      }
    this.count = n;
  }

  private cells(
    clientX: number,
    clientY: number,
    rect: DOMRect,
  ): [number, number] {
    return [
      ((clientX - rect.left) * (this.W / rect.width) - this.ox) / this.cell,
      ((clientY - rect.top) * (this.H / rect.height) - this.oy) / this.cell,
    ];
  }

  point(clientX: number, clientY: number, rect: DOMRect) {
    const [x, y] = this.cells(clientX, clientY, rect);
    if (this.inside) {
      this.mx += x - this.px;
      this.my += y - this.py;
    }
    this.px = x;
    this.py = y;
    this.inside = true;
    this.active = true;
  }

  down(clientX: number, clientY: number, rect: DOMRect) {
    this.point(clientX, clientY, rect);
    this.pressed = true;
    this.kick = true;
    this.phase = [
      Math.random() * 6.28,
      Math.random() * 6.28,
      Math.random() * 6.28,
    ];
  }

  up() {
    this.pressed = false;
  }

  leave() {
    this.inside = false;
    this.pressed = false;
    this.mx = 0;
    this.my = 0;
  }

  /** Advances the field by dt seconds (semi-implicit Euler). */
  step(dt: number) {
    const { F, fw, fh, R, Dx, Dy, Vx, Vy, Mx, My, pressed, phase, feel } = this;
    const heal = Math.exp(-dt * feel.heal);
    const heldHeal = Math.exp(-dt * feel.heal * 0.5);
    const cap = R * 1.2;
    const mx = Math.max(-cap, Math.min(cap, this.mx));
    const my = Math.max(-cap, Math.min(cap, this.my));
    this.mx = 0;
    this.my = 0;
    const kick = this.kick;
    this.kick = false;
    const R2 = R * R;
    const carve = R * feel.carve;
    const push = R * feel.push;
    const drag = pressed ? feel.drag * 0.38 : feel.drag;
    let moving = this.inside;
    for (let j = 0; j < fh; j++)
      for (let i = 0; i < fw; i++) {
        const m = j * fw + i;
        let tx = 0;
        let ty = 0;
        let stiffness = feel.spring;
        if (this.inside) {
          const dx = (i - 1) * F - this.px;
          const dy = (j - 1) * F - this.py;
          const d2 = dx * dx + dy * dy;
          if (d2 < R2 * 12) {
            const fall = Math.exp(-d2 / R2);
            const d = Math.sqrt(d2) + 1e-3;
            const nx = dx / d;
            const ny = dy / d;
            Dx[m]! += mx * fall * drag;
            Dy[m]! += my * fall * drag;
            if (pressed) {
              const angle = Math.atan2(dy, dx);
              const r =
                carve *
                (1 +
                  0.2 * Math.sin(3 * angle + phase[0]) +
                  0.13 * Math.sin(7 * angle + phase[1]) +
                  0.08 * Math.sin(13 * angle + phase[2]));
              const out =
                d < r
                  ? r - d + r * 0.16
                  : r * 0.16 * Math.exp(-((d - r) * (d - r)) / R2);
              const hx = nx * out;
              const hy = ny * out;
              if (hx * hx + hy * hy > Mx[m]! * Mx[m]! + My[m]! * My[m]!) {
                Mx[m] = hx;
                My[m] = hy;
              }
              stiffness = feel.spring * 2.4;
              if (kick) {
                const burst = feel.burst * Math.exp(-d2 / (R2 * 2.2));
                Vx[m]! += nx * burst;
                Vy[m]! += ny * burst;
              }
            } else {
              const e = push * Math.exp(-d2 / (R2 * 0.6));
              tx = nx * e;
              ty = ny * e;
            }
          }
        }
        const decay = !pressed || !this.inside ? heal : heldHeal;
        Mx[m]! *= decay;
        My[m]! *= decay;
        if (Mx[m]! * Mx[m]! + My[m]! * My[m]! > tx * tx + ty * ty) {
          tx = Mx[m]!;
          ty = My[m]!;
        }
        Vx[m]! += (-stiffness * (Dx[m]! - tx) - feel.damping * Vx[m]!) * dt;
        Vy[m]! += (-stiffness * (Dy[m]! - ty) - feel.damping * Vy[m]!) * dt;
        Dx[m]! += Vx[m]! * dt;
        Dy[m]! += Vy[m]! * dt;
        if (
          !moving &&
          (Math.abs(Mx[m]!) + Math.abs(My[m]!) > 0.05 ||
            Math.abs(Dx[m]!) + Math.abs(Dy[m]!) > 0.02 ||
            Math.abs(Vx[m]!) + Math.abs(Vy[m]!) > 0.05)
        )
          moving = true;
      }
    if (!moving) for (const field of [Dx, Dy, Vx, Vy, Mx, My]) field.fill(0);
    this.active = moving;
  }

  /** Writes the dots into the canvas: square, each moved by the field (sampled bilinearly). */
  draw(ctx: CanvasRenderingContext2D) {
    const { pixels, W, H, dot, cols, cell, ox, oy, F, fw, fh, Dx, Dy, active } =
      this;
    pixels.fill(0);
    for (let f = 0; f < this.count; f++) {
      const p = this.on[f]!;
      const cx = p % cols;
      const cy = (p / cols) | 0;
      let gx = cx;
      let gy = cy;
      if (active) {
        const u = cx / F + 1;
        const v = cy / F + 1;
        const i = Math.min(fw - 2, u | 0);
        const j = Math.min(fh - 2, v | 0);
        const a = u - i;
        const b = v - j;
        const m = j * fw + i;
        const s = this.jitter[f]!;
        gx +=
          ((Dx[m]! * (1 - a) + Dx[m + 1]! * a) * (1 - b) +
            (Dx[m + fw]! * (1 - a) + Dx[m + fw + 1]! * a) * b) *
          s;
        gy +=
          ((Dy[m]! * (1 - a) + Dy[m + 1]! * a) * (1 - b) +
            (Dy[m + fw]! * (1 - a) + Dy[m + fw + 1]! * a) * b) *
          s;
      }
      const x = Math.round(ox + gx * cell);
      const y = Math.round(oy + gy * cell);
      if (x < 0 || y < 0 || x + dot > W || y + dot > H) continue;
      const c = this.colour[f]!;
      for (let r = 0; r < dot; r++) {
        const row = (y + r) * W + x;
        for (let q = 0; q < dot; q++) pixels[row + q] = c;
      }
    }
    ctx.putImageData(this.image, 0, 0);
  }

  /** The canvas's CSS size and the negative margins that keep its layout box the art's own. */
  layout() {
    return {
      width: this.W / this.dpr,
      height: this.H / this.dpr,
      marginX: this.padX / this.dpr,
      marginY: this.padY / this.dpr,
    };
  }
}
