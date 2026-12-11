import { TONE } from "../kit";
import type { Scene } from "../scene";
import { lerp, onLeft, smooth } from "./util";

/*
 * Connections: a wall socket and a plug on its cable, apart. Hovering plugs it in; the socket's
 * light comes on.
 */

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    const gap = lerp(18, 0, e) + Math.sin(t * 2.4) * 0.3 * (1 - e);
    kit.shadow(4, 14, 34, 18, 0.12);
    kit.box(-15, -7, 0, 15, 0, 32, 4);
    onLeft(kit, 0, () => {
      const f = -0.02;
      kit.gap(
        Array.from({ length: 33 }, (_, k): [number, number, number] => [
          10.5 * Math.cos((k / 32) * Math.PI * 2),
          16 + 10.5 * Math.sin((k / 32) * Math.PI * 2),
          f,
        ]),
        true,
        1.4,
      );
      kit.plate(-6.2, 12, -3.4, 20, 1, f, TONE.hole);
      kit.plate(3.4, 12, 6.2, 20, 1, f, TONE.hole);
      kit.disc(
        11,
        28,
        1.6,
        f,
        lerp(TONE.faint, TONE.bright, e > 0.95 ? 1 : 0),
        false,
      );
    });
    // The prongs, only where they're outside the socket.
    const y = gap;
    if (y > 0.2)
      for (const x of [-5.8, 3.8])
        kit.box(x, Math.max(0, y - 7), 14.5, x + 2, y, 17.5, 0.4);
    kit.box(-9, y, 8.5, 9, y + 13, 23.5, 3.5);
    kit.line(
      [
        [0, y + 13, 14],
        [0, y + 19, 12],
        [3, y + 23, 5],
        [10, y + 26, 1.4],
        [24, y + 27, 1.2],
      ],
      TONE.left,
      5.5,
    );
  },
};

export default scene;
