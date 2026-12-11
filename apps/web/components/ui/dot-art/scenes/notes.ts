import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lerp, lines, polygon, smooth } from "./util";

/*
 * A product's notes: a ruled pad, nothing written yet, a pencil resting on it. Hovering, the
 * pencil writes the first line.
 */

const TIP = polygon([
  [-7, 0],
  [0, -3],
  [0, 3],
]);

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 32, 20, 0.14);
    kit.box(-18, -25, 0, 18, 25, 4, 3);
    const z = 4.02;
    kit.plate(-18, -25, 18, -18, 3, z, TONE.print, false);
    for (const x of [-11, -4, 3, 10])
      kit.disc(x, -21.5, 1.3, z + 0.02, TONE.hole, false);
    lines(
      kit,
      [-8, 0, 8, 16].map((y): [number, number, number] => [-13, 13, y]),
      z,
      1,
    );
    // The written line, a little wavy, and the pencil's point at its end.
    const x = lerp(-13, 10, e) + Math.sin(t * 9) * 0.25 * e;
    if (e > 0.02)
      kit.gap(
        Array.from({ length: 24 }, (_, k): [number, number, number] => {
          const u = -13 + ((x + 13) * k) / 23;
          return [u, -15 + Math.sin(u * 1.2) * 0.8, z];
        }),
        false,
        2.4,
      );
    kit.push();
    kit.translate(x, -15, z + 0.6);
    kit.rotate("z", 0.35);
    kit.solid(TIP, 0, 5, { material: 0.9 });
    kit.box(0, -3, 0, 22, 3, 5, 1.2);
    kit.box(22, -3, 0, 26, 3, 5, 1.2, { material: 0.8 });
    kit.pop();
  },
};

export default scene;
