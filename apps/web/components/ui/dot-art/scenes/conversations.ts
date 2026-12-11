import { type RingSample, rrect } from "../iso";
import { TONE } from "../kit";
import type { Scene } from "../scene";
import { onLeft, smooth } from "./util";

/*
 * Conversations: two empty speech bubbles. Hovering, the front one starts typing.
 */

/** A rounded bubble with a tail at its bottom, pointing down at `tip`. */
function bubble(
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  tip: [number, number],
  at: number,
): RingSample[] {
  const ring = rrect(u0, v0, u1, v1, 7, 5);
  // The bottom edge runs from the third corner's last sample to the fourth's first.
  const cut = 18;
  const tail: RingSample[] = [[at - 4, v0], tip, [at + 4, v0]].map(
    ([u, v]) => ({
      u: u!,
      v: v!,
      nu: 0,
      nv: -1,
    }),
  );
  return [...ring.slice(0, cut), ...tail, ...ring.slice(cut)];
}

const BACK = bubble(-36, 16, 4, 42, [-31, 9], -24);
const FRONT = bubble(-4, 0, 36, 25, [31, -7], 24);

const scene: Scene = {
  kind: "hover",
  draw(kit, t, hover) {
    const e = smooth(hover);
    kit.shadow(0, 6, 34, 14, 0.12);
    onLeft(kit, -10, () => kit.solid(BACK, -7, 0));
    onLeft(kit, 6, () => {
      kit.solid(FRONT, -7, 0);
      if (e > 0.02)
        for (let i = 0; i < 3; i++) {
          const bounce = Math.max(0, Math.sin(t * 7 - i * 0.9)) * 1.6 * e;
          kit.disc(8 + i * 8, 12.5 + bounce, 2.4 * e, -7.02, TONE.hole, false);
        }
    });
  },
};

export default scene;
