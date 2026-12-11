import type { Kit } from "../kit";
import type { Scene } from "../scene";
import { onLeft, smooth } from "./util";

/*
 * Competitors: an empty podium, second, first and third. Hovering sets a cup on the top step.
 */

type Digit = [number, number][];
const DIGITS: Record<number, Digit> = {
  1: [
    [-1.6, 2.6],
    [0, 4],
    [0, -4],
  ],
  2: [
    [-2.6, 2.4],
    [-1.4, 4],
    [1.6, 4],
    [2.6, 2.4],
    [-2.6, -4],
    [2.8, -4],
  ],
  3: [
    [-2.6, 4],
    [2.6, 4],
    [0, 0.6],
    [2.6, -1],
    [1.8, -4],
    [-2.6, -4],
  ],
};

function step(kit: Kit, a: number, h: number, place: number) {
  const x = a;
  const y = -a;
  kit.box(x - 7, y - 7, 0, x + 7, y + 7, h, 1.4);
  onLeft(kit, y + 7, () =>
    kit.gap(
      DIGITS[place]!.map(
        ([u, v]) =>
          [x + u * 0.9, h / 2 + v * 0.9, -0.02] as [number, number, number],
      ),
      false,
      2.4,
    ),
  );
}

function cup(kit: Kit, z: number) {
  kit.cylinder(0, 0, 3.4, z, z + 1.6);
  kit.cylinder(0, 0, 1.1, z + 1.6, z + 5);
  kit.cylinder(0, 0, 5, z + 5, z + 12);
}

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 0, 40, 16, 0.12);
    step(kit, -15, 20, 2);
    step(kit, 0, 30, 1);
    step(kit, 15, 13, 3);
    if (e > 0.02) {
      kit.push();
      kit.scale(e, [0, 0, 30]);
      cup(kit, 30 + Math.sin(t * 2.6) * 0.3 * e);
      kit.pop();
    }
  },
};

export default scene;
