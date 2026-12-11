import { TONE } from "../kit";
import type { Scene } from "../scene";
import { smooth } from "./util";

/*
 * No results: a magnifier over a blank sheet. Hovering sets it searching round the sheet.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 38, 19, 0.12);
    kit.box(-26, -20, 0, 26, 20, 2.4, 2.4);
    kit.gap(
      [
        [-20, -14, 2.42],
        [-6, -14, 2.42],
      ],
      false,
      1.5,
    );
    const a = t * 1.8;
    const cx = -3 + Math.cos(a) * 9 * e;
    const cy = -2 + Math.sin(a) * 7 * e;
    const z = 12 + 2 * e;
    kit.cylinder(cx, cy, 12.5, z, z + 3.6);
    kit.disc(cx, cy, 9.4, z + 3.62, TONE.faint);
    kit.line(
      [
        [cx - 5, cy - 3.5, z + 3.64],
        [cx - 2, cy - 6, z + 3.64],
      ],
      TONE.bright,
      1.6,
    );
    kit.push();
    kit.translate(cx, cy, z);
    kit.rotate("z", 0.42);
    kit.box(11.5, -2.4, 0, 29, 2.4, 3.6, 2.2);
    kit.pop();
  },
};

export default scene;
