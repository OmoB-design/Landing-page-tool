import { type Bounds, type Kit, createKit } from "./kit";

/**
 * A dot-art scene (D170): one object, drawn with the kit. Its rest pose is the picture most people
 * see; hovering eases it to a second pose (`hover` 0 → 1) that shows what's missing arriving.
 */
export type Scene = {
  /** "hover": still until hovered, then its second pose; "loop": always moving (`t` in seconds). */
  kind: "hover" | "loop";
  /** A loop's length in seconds (reduced motion shows the frame 30 % through it). */
  period?: number;
  /** How much of its box the scene fills, 1 by default. */
  fit?: number;
  draw(kit: Kit, t: number, hover: number): void;
};

const measured = new WeakMap<Scene, Bounds>();

/** Where a scene reaches on screen over its poses, measured once. */
export function sceneBounds(scene: Scene): Bounds {
  const known = measured.get(scene);
  if (known) return known;
  const bounds: Bounds = {
    x0: Infinity,
    y0: Infinity,
    x1: -Infinity,
    y1: -Infinity,
  };
  const period = scene.period ?? 3;
  for (const hover of [0, 0.5, 1])
    for (let i = 0; i < 6; i++)
      scene.draw(createKit(null, 1, bounds), (period * i) / 6, hover);
  measured.set(scene, bounds);
  return bounds;
}

/** Paints the scene as greys into a w × h buffer, fitted and centred. */
export function paintScene(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  w: number,
  h: number,
  scene: Scene,
  t: number,
  hover: number,
) {
  const b = sceneBounds(scene);
  const s = Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(
    s,
    0,
    0,
    s,
    w / 2 - ((b.x0 + b.x1) / 2) * s,
    h / 2 - ((b.y0 + b.y1) / 2) * s,
  );
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  scene.draw(createKit(ctx, 1 / s), t, hover);
}

/** The scene's width over its height. */
export function sceneAspect(scene: Scene): number {
  const b = sceneBounds(scene);
  return (b.x1 - b.x0) / (b.y1 - b.y0);
}
