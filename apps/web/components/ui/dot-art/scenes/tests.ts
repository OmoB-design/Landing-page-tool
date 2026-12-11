import { TONE, type Kit } from "../kit";
import type { Scene } from "../scene";
import { onLeft, smooth } from "./util";

/*
 * Split tests: a balance with a page on each pan, level. Hovering tips it: one page wins.
 */

const ARM = 30;
const DROP = 20;
const TOP = 40;

/** Where the beam's end at `s` (−1 or 1) is, with the beam turned by `tilt`. */
function end(s: number, tilt: number): [number, number, number] {
  const along = s * ARM * Math.cos(tilt);
  return [
    along * Math.SQRT1_2,
    -along * Math.SQRT1_2,
    TOP - s * ARM * Math.sin(tilt),
  ];
}

function pan(kit: Kit, [x, y, z]: [number, number, number], tall: number) {
  const pz = z - DROP;
  for (const a of [0.6, 2.6, 4.6])
    kit.line(
      [
        [x, y, z],
        [x + 9 * Math.cos(a), y + 9 * Math.sin(a), pz + 1],
      ],
      TONE.left,
      1.1,
    );
  kit.cylinder(x, y, 10, pz - 1.2, pz + 1);
  kit.box(x - 6.5, y - 2, pz + 1, x + 6.5, y + 2, pz + 1 + tall, 1.2);
  onLeft(kit, y + 2, () => {
    kit.plate(
      x - 4.4,
      pz + tall - 7,
      x + 4.4,
      pz + tall - 1.5,
      1.2,
      -0.02,
      TONE.hole,
    );
    kit.gap(
      [
        [x - 4.4, pz + 6, -0.02],
        [x + 3, pz + 6, -0.02],
      ],
      false,
      1.6,
    );
  });
}

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const tilt = 0.2 * smooth(hover) + Math.sin(t * 3) * 0.012 * hover;
    kit.shadow(0, 0, 44, 18, 0.12);
    kit.cylinder(0, 0, 11, 0, 3.4);
    kit.cylinder(0, 0, 2.6, 3.4, TOP);
    pan(kit, end(-1, tilt), 17);
    pan(kit, end(1, tilt), 17);
    kit.push();
    kit.translate(0, 0, TOP);
    kit.rotate("z", -Math.PI / 4);
    kit.rotate("y", tilt);
    kit.box(-ARM - 2, -2.2, -2, ARM + 2, 2.2, 2, 2);
    kit.pop();
    kit.cylinder(0, 0, 3.4, TOP + 2, TOP + 4.4);
  },
};

export default scene;
