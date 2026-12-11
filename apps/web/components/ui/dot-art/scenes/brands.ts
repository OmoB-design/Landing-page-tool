import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lerp, lines, stagger } from "./util";

/*
 * Brands: a swatch fan, half open. Hovering fans it wide, one blade after another,
 * each with its colour chip.
 */

const CHIPS = [0.36, 0.5, 0.62, 0.74, 0.88];

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const n = CHIPS.length;
    kit.shadow(22, -14, 44, 22, 0.12);
    for (let i = 0; i < n; i++) {
      const p = stagger(hover, n - 1 - i, n, 0.4);
      const angle = (lerp(-100 + i * 14, -118 + i * 26, p) * Math.PI) / 180;
      const z = i * 2.8;
      kit.push();
      kit.rotate("z", angle + Math.sin(t * 2 + i) * 0.01 * p, [0, 0, 0]);
      kit.box(-7, -7, z, 58, 7, z + 2.4, 7);
      const top = z + 2.42;
      kit.plate(34, -5, 53, 5, 3, top, CHIPS[i]!);
      lines(kit, [[10, 24, 0]], top, 1.5);
      kit.pop();
    }
    kit.cylinder(0, 0, 3.4, 0, n * 2.8 + 1.2);
    kit.disc(0, 0, 1.4, n * 2.8 + 1.22, TONE.hole, false);
  },
};

export default scene;
