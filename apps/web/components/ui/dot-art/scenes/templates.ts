import { TONE } from "../kit";
import type { Scene } from "../scene";
import { onLeft, smooth } from "./util";

/*
 * Templates: a rack with three empty slots, and a page template above the back one. Hovering drops
 * it into its slot.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    const lift = 14 * (1 - e) + Math.sin(t * 2.2) * 0.5 * (1 - e);
    kit.shadow(0, 2, 40, 20, 0.14);
    kit.box(-22, -18, 0, 22, 18, 7, 4);
    for (const s of [-9.5, 0, 9.5])
      kit.plate(-17, s - 1.6, 17, s + 1.6, 1.4, 7.02, TONE.hole);
    // The template: a long page standing in the back slot, its sections printed on its face.
    const y = -9.5;
    const z0 = 5 + lift;
    const z1 = z0 + 46;
    kit.box(-15, y - 1.5, z0, 15, y + 1.5, z1, 1);
    onLeft(kit, y + 1.5, () => {
      const f = -0.02;
      kit.plate(-11, z0 + 30, 11, z0 + 41, 2, f, TONE.hole);
      kit.gap(
        [
          [-11, z0 + 26.5, f],
          [6, z0 + 26.5, f],
        ],
        false,
        1.6,
      );
      kit.gap(
        [
          [-11, z0 + 23, f],
          [1, z0 + 23, f],
        ],
        false,
        1.6,
      );
      for (const x0 of [-11, -3.2, 4.6])
        kit.plate(x0, z0 + 12, x0 + 6.4, z0 + 18.5, 1.2, f, TONE.hole);
      kit.plate(-6.5, z0 + 4.5, 6.5, z0 + 8.5, 2, f, TONE.hole);
    });
  },
};

export default scene;
