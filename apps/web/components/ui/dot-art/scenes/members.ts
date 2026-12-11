import { TONE, type Kit } from "../kit";
import type { Scene } from "../scene";
import { stagger } from "./util";

/*
 * Members: a platform with three places and only you on it. Hovering, two more people join.
 */

const PLACES = [-17, 0, 17];

function person(kit: Kit, x: number, y: number) {
  kit.cylinder(x, y, 5.6, 4, 6);
  kit.box(x - 4.6, y - 4.6, 6, x + 4.6, y + 4.6, 17, 4.2);
  kit.cylinder(x, y, 3.9, 18.2, 25.5);
}

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    kit.shadow(0, 0, 42, 16, 0.12);
    kit.push();
    kit.rotate("z", -Math.PI / 4);
    kit.box(-30, -10, 0, 30, 10, 4, 9);
    kit.pop();
    const spots = PLACES.map(
      (a) => [a * Math.SQRT1_2, -a * Math.SQRT1_2] as const,
    );
    for (const [x, y] of spots) kit.disc(x, y, 6, 4.02, TONE.hole);
    // Far to near: the places run across the view, so all are equally far; draw left to right.
    for (const [i, [x, y]] of spots.entries()) {
      const s = i === 1 ? 1 : stagger(hover, i === 0 ? 0 : 1, 2, 0.4);
      if (s < 0.02) continue;
      kit.push();
      kit.scale(s, [x, y, 4]);
      if (i !== 1) kit.translate(0, 0, Math.sin(t * 3 + i) * 0.3);
      person(kit, x, y);
      kit.pop();
    }
  },
};

export default scene;
