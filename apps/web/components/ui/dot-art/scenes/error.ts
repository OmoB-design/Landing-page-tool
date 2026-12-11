import type { Scene } from "../scene";
import { lerp, onLeft, polygon, smooth } from "./util";
import { TONE } from "../kit";

/*
 * Something went wrong: a page standing on the desk, cracked in two, the halves apart. Hovering
 * puts it back together.
 */

const W = 34;
const H = 44;
const CRACK: [number, number][] = [
  [17, 44],
  [21, 36],
  [15, 28],
  [22, 19],
  [16, 10],
  [20, 0],
];

/** Where the crack crosses height v. */
function crackAt(v: number): number {
  for (let i = 1; i < CRACK.length; i++) {
    const [u0, v0] = CRACK[i - 1]!;
    const [u1, v1] = CRACK[i]!;
    if (v <= v0 && v >= v1) return lerp(u0, u1, (v0 - v) / (v0 - v1));
  }
  return W / 2;
}

const LEFT = polygon([[0, 0], ...[...CRACK].reverse(), [0, H]]);
const RIGHT = polygon([[W, 0], [W, H], ...CRACK]);
const ROWS = [16, 12, 8];

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    const apart = 1 - e;
    kit.shadow(W / 2, 4, 28, 12, 0.14);
    onLeft(kit, 0, () => {
      const f = -4.02;
      const half = (side: -1 | 1) => {
        kit.push();
        kit.translate(side * 3.2 * apart, Math.sin(t * 2) * 0.2 * apart, 0);
        kit.rotate("z", -side * 0.09 * apart, [side < 0 ? 0 : W, 0, 0]);
        kit.solid(side < 0 ? LEFT : RIGHT, -4, 0);
        const mid = crackAt(27.5);
        if (side < 0) kit.plate(4, 22, mid - 1, 33, 1.6, f, TONE.hole);
        else kit.plate(mid + 1, 22, W - 4, 33, 1.6, f, TONE.hole);
        kit.gap(
          side < 0
            ? [
                [4, 38.5, f],
                [crackAt(38.5) - 1.2, 38.5, f],
              ]
            : [
                [crackAt(38.5) + 1.2, 38.5, f],
                [24, 38.5, f],
              ],
          false,
          1.8,
        );
        for (const [k, v] of ROWS.entries()) {
          const c = crackAt(v);
          const end = W - 4 - k * 5;
          kit.gap(
            side < 0
              ? [
                  [4, v, f],
                  [c - 1.2, v, f],
                ]
              : [
                  [c + 1.2, v, f],
                  [end, v, f],
                ],
            false,
            1.4,
          );
        }
        kit.pop();
      };
      half(-1);
      half(1);
    });
  },
};

export default scene;
