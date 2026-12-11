import type { Scene } from "../scene";
import { lerp, lines, smooth } from "./util";

/*
 * Notifications: an empty in-tray. Hovering drops a note into it.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 36, 18, 0.14);
    kit.box(-24, -17, 0, 24, 17, 3, 3);
    kit.box(-24, -17, 3, 24, -13.5, 11, 1.4);
    kit.box(-24, -13.5, 3, -20.5, 13.5, 11, 1.4);
    if (e > 0.02) {
      const z = lerp(16, 3.02, e) + Math.sin(t * 2.4) * 0.3 * e;
      kit.push();
      kit.scale(lerp(0.7, 1, e), [0, 0, z]);
      kit.rotate("z", (1 - e) * 0.3);
      kit.box(-15, -10, z, 15, 10, z + 1.4, 1.5);
      lines(
        kit,
        [
          [-11, 4, -5],
          [-11, 9, -1],
          [-11, 1, 3],
        ],
        z + 1.42,
        1.5,
      );
      kit.pop();
    } else {
      kit.plate(-17, -10, 17, 10, 2, 3.02, 0.88);
    }
    kit.box(-24, 13.5, 3, 24, 17, 11, 1.4);
    kit.box(20.5, -13.5, 3, 24, 13.5, 11, 1.4);
  },
};

export default scene;
