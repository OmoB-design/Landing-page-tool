import { TONE } from "../kit";
import type { Scene } from "../scene";
import { onLeft, stagger } from "./util";

/*
 * Invites and links: a sealed envelope. Hovering opens the flap and a card with a link rises out.
 */

const W = 25;
const D = 16;
const H = 4;

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const open = stagger(hover, 0, 2, 0.45);
    const rise = stagger(hover, 1, 2, 0.45);
    const angle = open * 2.3;
    kit.shadow(0, 0, 36, 18, 0.14);
    const flap = () => {
      kit.push();
      kit.rotate("x", angle, [0, -D, H]);
      kit.face(
        [
          [-W, -D, H + 0.04],
          [W, -D, H + 0.04],
          [0, 3, H + 0.04],
        ],
        "lit",
      );
      kit.disc(0, -3, 2.6, H + 0.06, TONE.print, false);
      kit.pop();
    };
    if (angle > Math.PI / 2) flap();
    kit.box(-W, -D, 0, W, D, H, 2);
    kit.gap(
      [
        [-W + 1, D - 1, H + 0.02],
        [0, 0, H + 0.02],
        [W - 1, D - 1, H + 0.02],
      ],
      false,
      1.4,
    );
    if (rise > 0.01) {
      const top = H + 24 * rise + Math.sin(t * 2.2) * 0.4 * rise;
      const y = -9;
      kit.box(-18, y - 0.8, H, 18, y + 0.8, top, 1);
      onLeft(kit, y + 0.8, () => {
        const f = -0.02;
        const v = top - 9;
        if (v > H + 3) {
          for (const [u0, u1] of [
            [-9, 2],
            [-2, 9],
          ] as const)
            kit.gap(
              [
                [u0 + 2.4, v - 2.6, f],
                [u1 - 2.4, v - 2.6, f],
                [u1, v, f],
                [u1 - 2.4, v + 2.6, f],
                [u0 + 2.4, v + 2.6, f],
                [u0, v, f],
              ],
              true,
              1.6,
            );
        }
      });
    }
    if (angle <= Math.PI / 2) flap();
  },
};

export default scene;
