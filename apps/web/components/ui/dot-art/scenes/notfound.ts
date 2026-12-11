import type { RingSample } from "../iso";
import type { Scene } from "../scene";
import { polygon, smooth } from "./util";

/*
 * Not found: a jigsaw with its front piece missing, the piece lying off to the side. Hovering
 * slides it home.
 */

const S = 22;
const N = 2;
const H = 6;
const KNOB = 4.4;

/** Whether the edge between (i, j) and its neighbour along +x (or +y) has its knob on the far side. */
const outX = (i: number, j: number) => (i + j) % 2 === 0;
const outY = (i: number, j: number) => (i + j) % 2 === 1;

/** One piece's outline: a square whose inner edges carry a knob out or a socket in. */
function piece(i: number, j: number): RingSample[] {
  const x0 = i * S;
  const y0 = j * S;
  const pts: [number, number][] = [];
  const edge = (a: [number, number], b: [number, number], bump: number) => {
    pts.push(a);
    if (!bump) return;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const dx = (b[0] - a[0]) / S;
    const dy = (b[1] - a[1]) / S;
    // Outward is to the right of the way round (the ring runs counter-clockwise).
    const nx = dy * bump;
    const ny = -dx * bump;
    const neck = KNOB * 0.62;
    pts.push([mx - dx * neck, my - dy * neck]);
    for (let k = 0; k <= 12; k++) {
      const a2 = Math.PI * (1.18 - 1.36 * (k / 12));
      const c = Math.cos(a2);
      const s = Math.sin(a2);
      const out = KNOB * 0.9 + s * KNOB;
      pts.push([mx + dx * c * KNOB + nx * out, my + dy * c * KNOB + ny * out]);
    }
    pts.push([mx + dx * neck, my + dy * neck]);
  };
  edge([x0, y0], [x0 + S, y0], j > 0 ? (outY(i, j - 1) ? -1 : 1) : 0);
  edge([x0 + S, y0], [x0 + S, y0 + S], i < N - 1 ? (outX(i, j) ? 1 : -1) : 0);
  edge([x0 + S, y0 + S], [x0, y0 + S], j < N - 1 ? (outY(i, j) ? 1 : -1) : 0);
  edge([x0, y0 + S], [x0, y0], i > 0 ? (outX(i - 1, j) ? -1 : 1) : 0);
  return polygon(pts);
}

const PIECES = [
  [0, 0],
  [1, 0],
  [0, 1],
].map(([i, j]) => piece(i!, j!));
const LAST = piece(1, 1);

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(S, S, 44, 22, 0.12);
    for (const ring of PIECES) kit.solid(ring, 0, H);
    const away = 1 - e;
    kit.push();
    kit.translate(
      32 * away,
      -10 * away,
      8 * away + Math.sin(t * 2.4) * 0.4 * away,
    );
    kit.rotate("z", 0.5 * away, [1.5 * S, 1.5 * S, 0]);
    kit.solid(LAST, 0, H);
    kit.pop();
  },
};

export default scene;
