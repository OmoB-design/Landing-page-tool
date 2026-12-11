import type { Scene } from "../scene";
import { lerp, stagger } from "./util";

/*
 * Analytics: a chart base with its bars flat, nothing counted yet. Hovering grows them.
 */

const REST = [3, 2.2, 3.4, 2.6, 3];
const GROWN = [11, 17, 14, 25, 34];

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    kit.shadow(32, 12, 40, 18, 0.12);
    kit.box(0, 0, 0, 66, 22, 4, 4);
    kit.gap(
      [
        [4, 18.5, 4.02],
        [62, 18.5, 4.02],
      ],
      false,
      1.4,
    );
    for (let i = 0; i < REST.length; i++) {
      const x = 5 + i * 11.6;
      const p = stagger(hover, i, REST.length, 0.45);
      const h = lerp(REST[i]!, GROWN[i]!, p) + Math.sin(t * 2.6 + i) * 0.4 * p;
      kit.box(x, 4, 4, x + 8.4, 14, 4 + h, 1.6);
    }
  },
};

export default scene;
