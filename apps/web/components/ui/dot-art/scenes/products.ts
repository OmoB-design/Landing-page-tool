import { TONE } from "../kit";
import type { Scene } from "../scene";
import { onLeft, polygon } from "./util";

/*
 * Products: an empty plinth, the spot for a product outlined on top, and a price tag hanging on its
 * front. Hovering sets the tag swinging.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    kit.shadow(0, 0, 34, 17, 0.14);
    kit.cylinder(0, 0, 22, 0, 5);
    kit.cylinder(0, 0, 17, 5, 26);
    kit.disc(0, 0, 9, 26.02, 0.9);
    // The tag, on a string from the plinth's top edge.
    const swing = Math.sin(t * 3.2) * 0.22 * hover + 0.08 * hover;
    onLeft(kit, 19, () => {
      kit.push();
      kit.rotate("z", swing, [-1.6, 12, 0]);
      kit.solid(
        polygon([
          [-8, 12],
          [-2, 18],
          [14, 18],
          [14, 6],
          [-2, 6],
        ]),
        -2.4,
        0,
      );
      kit.disc(-1.6, 12, 1.7, -2.42, TONE.hole, false);
      kit.gap(
        [
          [2.5, 14.2, -2.42],
          [11, 14.2, -2.42],
        ],
        false,
        1.7,
      );
      kit.gap(
        [
          [2.5, 9.6, -2.42],
          [8, 9.6, -2.42],
        ],
        false,
        1.7,
      );
      kit.pop();
    });
    kit.line(
      [
        [-1.6, 16.8, 26],
        [-1.6, 18.6, 20],
        [-1.6 + Math.sin(swing) * 2, 19, 13.4],
      ],
      TONE.bright,
      1.2,
    );
  },
};

export default scene;
