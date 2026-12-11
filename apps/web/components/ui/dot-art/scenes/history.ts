import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lerp, lines, smooth } from "./util";

/*
 * Version history: a stack of snapshots, a little askew. Hovering lifts the top one off to look.
 */

const TURN = [-0.14, 0.08, -0.05, 0.1];

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 32, 18, 0.14);
    for (let i = 0; i < TURN.length; i++) {
      const top = i === TURN.length - 1;
      const z =
        i * 3.2 + (top ? lerp(0, 13, e) + Math.sin(t * 2.2) * 0.4 * e : 0);
      kit.push();
      kit.rotate("z", TURN[i]! + (top ? lerp(0, 0.22, e) : 0), [0, 0, 0]);
      if (top) kit.rotate("x", lerp(0, 0.18, e), [0, 0, z]);
      kit.box(-20, -14, z, 20, 14, z + 2.4, 2.4);
      if (top) {
        const f = z + 2.42;
        kit.plate(-16, -10, -1, 10, 1.6, f, TONE.hole);
        lines(
          kit,
          [
            [3, 15, -7],
            [3, 12, -2.5],
            [3, 14, 2],
            [3, 9, 6.5],
          ],
          f,
          1.5,
        );
      }
      kit.pop();
    }
  },
};

export default scene;
