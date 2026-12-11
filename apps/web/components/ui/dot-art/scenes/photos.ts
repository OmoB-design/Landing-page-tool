import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lerp, onLeft, polygon, smooth } from "./util";

/*
 * Photos: an empty picture frame standing on the desk, a faint hill and sun inside. Hovering
 * develops the picture: the sun rises and the hill fills in.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(20, 2, 32, 12, 0.14);
    onLeft(kit, 0, () => {
      // The canvas, set back inside the frame.
      const z = -1.2;
      kit.face(
        [
          [4, 4, z],
          [40, 4, z],
          [40, 32, z],
          [4, 32, z],
        ],
        TONE.hole,
        false,
      );
      const ink = lerp(0.62, 0.95, e);
      kit.disc(
        30,
        lerp(21, 25, e) + Math.sin(t * 2) * 0.3 * e,
        3.6,
        z - 0.02,
        ink,
        false,
      );
      kit.face(
        [
          [4, 4, z - 0.02],
          [4, 12, z - 0.02],
          [14, 21, z - 0.02],
          [21, 14, z - 0.02],
          [27, 18, z - 0.02],
          [40, 9, z - 0.02],
          [40, 4, z - 0.02],
        ],
        ink,
        false,
      );
      // The frame: four bars, the far ones first.
      const bar = (pts: [number, number][]) => kit.solid(polygon(pts), -5, 0);
      bar([
        [0, 32],
        [44, 32],
        [40, 28],
        [4, 28],
      ]);
      bar([
        [0, 0],
        [4, 4],
        [4, 28],
        [0, 32],
      ]);
      bar([
        [44, 0],
        [44, 32],
        [40, 28],
        [40, 4],
      ]);
      bar([
        [0, 0],
        [44, 0],
        [40, 4],
        [4, 4],
      ]);
    });
    // A foot behind, so it stands.
    kit.box(30, -14, 0, 34, -5, 2, 1);
  },
};

export default scene;
