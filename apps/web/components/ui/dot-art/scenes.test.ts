import { describe, expect, it } from "vitest";

import { createKit } from "./kit";
import { sceneAspect, sceneBounds } from "./scene";
import { SCENES, type SceneName } from "./scenes";

const NAMES = Object.keys(SCENES) as SceneName[];

describe("dot-art scenes", () => {
  it.each(NAMES)("%s draws in every pose and fits a box", async (name) => {
    const scene = await SCENES[name]();
    const bounds = sceneBounds(scene);
    for (const value of Object.values(bounds))
      expect(Number.isFinite(value)).toBe(true);
    const aspect = sceneAspect(scene);
    // Wide or tall scenes would leave most of a 190 × 150 box empty.
    expect(aspect).toBeGreaterThan(0.55);
    expect(aspect).toBeLessThan(2.6);
  });

  it.each(NAMES)("%s changes when hovered", async (name) => {
    const scene = await SCENES[name]();
    // Every drawing call with its arguments: a hovered pose moves, turns or adds something, even
    // when it stays inside the resting pose's box.
    const calls = (hover: number) => {
      const log: unknown[] = [];
      const kit = createKit(null, 1);
      const recorded = new Proxy(kit, {
        get(target, key: keyof typeof kit) {
          const value = target[key];
          return typeof value === "function"
            ? (...args: unknown[]) => {
                log.push([key, args]);
                return (value as (...a: unknown[]) => unknown)(...args);
              }
            : value;
        },
      });
      scene.draw(recorded, scene.kind === "loop" ? 1 : 0, hover);
      return JSON.stringify(log);
    };
    expect(calls(1)).not.toBe(calls(0));
  });
});
