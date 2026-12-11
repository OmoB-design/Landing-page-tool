import { TONE } from "../kit";
import type { Scene } from "../scene";
import { smooth } from "./util";

/*
 * Trash: an empty bin with its lid on. Hovering lifts the lid open on its back hinge.
 */

const R = 15;
const H = 30;

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 26, 13, 0.14);
    kit.cylinder(0, 0, R, 0, H);
    // Ribs down the front.
    for (const a of [-20, 10, 40, 70, 100])
      kit.gap(
        [
          [
            R * Math.cos((a * Math.PI) / 180),
            R * Math.sin((a * Math.PI) / 180),
            6,
          ],
          [
            R * Math.cos((a * Math.PI) / 180),
            R * Math.sin((a * Math.PI) / 180),
            H - 6,
          ],
        ],
        false,
        1.5,
      );
    kit.cylinder(0, 0, R + 1.2, H - 3, H);
    kit.disc(0, 0, R - 1.6, H + 0.02, TONE.hole);
    // The lid, on a hinge at the back.
    const back = (R + 1.4) * Math.SQRT1_2;
    kit.push();
    kit.translate(-back, -back, H);
    kit.rotate("z", -Math.PI / 4);
    kit.rotate("x", 1.05 * e + Math.sin(t * 2.6) * 0.03 * e);
    kit.cylinder(0, R + 1.4, R + 1.6, 0, 3);
    kit.box(-6, R + 1.4 - 2, 3, 6, R + 1.4 + 2, 6.4, 1.8);
    kit.pop();
  },
};

export default scene;
