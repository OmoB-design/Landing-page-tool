import { TONE } from "../kit";
import type { Scene } from "../scene";
import { polygon, smooth } from "./util";

/*
 * Offers: a price tag floating over the desk. Hovering flips it over to a percent off.
 */

const TAG = polygon([
  [-25, 0],
  [-15, -13],
  [25, -13],
  [25, 13],
  [-15, 13],
]);

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    const angle = Math.PI * e;
    kit.shadow(0, 0, 30, 15, 0.14 - 0.04 * Math.sin(angle));
    kit.push();
    kit.translate(0, 0, 12 + Math.sin(angle) * 8 + Math.sin(t * 2) * 0.4 * e);
    kit.rotate("x", angle);
    kit.solid(TAG, -1.4, 1.4);
    const front = Math.cos(angle) >= 0;
    const z = front ? 1.42 : -1.42;
    kit.disc(-15, 0, 2.6, z, TONE.hole, false);
    if (front) {
      kit.plate(-6, -7, 17, -1, 2.4, z, TONE.print);
      kit.gap(
        [
          [-6, 5, z],
          [12, 5, z],
        ],
        false,
        1.6,
      );
    } else {
      // The back reads the right way up once the tag has turned (the turn mirrors y).
      const ring = (cu: number, cv: number) =>
        kit.gap(
          Array.from({ length: 17 }, (_, k): [number, number, number] => [
            cu + 3.4 * Math.cos((k / 16) * Math.PI * 2),
            cv + 3.4 * Math.sin((k / 16) * Math.PI * 2),
            z,
          ]),
          true,
          1.7,
        );
      ring(-2, 5);
      ring(14, -5);
      kit.gap(
        [
          [-4, -8, z],
          [16, 8, z],
        ],
        false,
        1.9,
      );
    }
    kit.pop();
  },
};

export default scene;
