import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lines, smooth } from "./util";

/*
 * Pages: the Build page's Assemble figure as dots. A landing page lies on the desk with its hero in
 * place; the features and the offer float over their slots. Hovering builds it: each lands in turn.
 */

const W = 90;
const L = 118;
const T = 7;
type Plate = [number, number, number, number, number];
const SECTIONS: { plate: Plate; lift: number }[] = [
  { plate: [8, 16, W - 8, 50, 4], lift: 0 },
  { plate: [8, 57, W - 8, 82, 4], lift: 20 },
  { plate: [24, 90, W - 24, 104, 7], lift: 40 },
];

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    kit.shadow(W / 2, L / 2, 92, 42, 0.12);
    kit.box(0, 0, -7, W, L, 0, 6);
    for (const x of [8, 14.5, 21]) kit.disc(x, 8, 2.3, 0.02, TONE.hole, false);
    for (const [i, { plate, lift }] of SECTIONS.entries()) {
      const [x0, y0, x1, y1, r] = plate;
      const p = smooth((hover - (i - 1) * 0.3) / 0.55);
      const z =
        lift * (1 - p) + Math.sin(t * 2.4 + i) * 0.8 * (1 - p) * (lift ? 1 : 0);
      kit.box(x0, y0, z, x1, y1, z + T, r);
      const top = z + T + 0.02;
      if (i === 0) {
        kit.plate(48, 21, W - 13, 45, 3, top, TONE.print);
        lines(
          kit,
          [
            [14, 40, 27],
            [14, 34, 33.5],
          ],
          top,
          1.8,
        );
      }
      if (i === 1)
        for (const x of [15, 40, 65])
          kit.plate(x, 63, x + 10, 76, 2.4, top, TONE.print);
    }
  },
};

export default scene;
