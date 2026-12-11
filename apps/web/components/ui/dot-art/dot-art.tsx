"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

import { DotField, FEEL, type Feel, type Inks } from "./field";
import { type Scene, sceneAspect } from "./scene";
import { SCENES, type SceneName } from "./scenes";

/*
 * Dot art (D170): an empty state's picture, a small isometric scene drawn as blue-noise dots that
 * scatter from the pointer and spring back (Clearlook's empty states, read from its code). Still
 * until hovered; a hover eases the scene to its second pose. Off screen it stops; under reduced
 * motion it is one still frame; touch is ignored.
 */

/** The art boxes: a page's empty state, and one inside a card, panel or tray. */
export const ART_SIZE = {
  page: { width: 190, height: 150 },
  inline: { width: 112, height: 88 },
} as const;

// Scenes load on demand, once; components read them through a tiny store.
const loaded = new Map<SceneName, Scene>();
const pending = new Set<SceneName>();
const listeners = new Set<() => void>();

function load(name: SceneName) {
  if (loaded.has(name) || pending.has(name)) return;
  pending.add(name);
  void SCENES[name]().then((scene) => {
    loaded.set(name, scene);
    pending.delete(name);
    for (const listener of listeners) listener();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** A CSS colour as [r, g, b], whatever form the browser gives it in. */
function rgb(colour: string): [number, number, number] {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return [44, 102, 255];
  probe.fillStyle = "#000";
  probe.fillStyle = colour;
  const value = String(probe.fillStyle);
  if (value.startsWith("#"))
    return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as [
      number,
      number,
      number,
    ];
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [44, 102, 255];
  return [parts[0] ?? 44, parts[1] ?? 102, parts[2] ?? 255];
}

function readInks(el: HTMLElement): Inks {
  const style = getComputedStyle(el);
  return {
    a: rgb(style.getPropertyValue("--color-dot-art-a").trim() || "#2c66ff"),
    b: rgb(style.getPropertyValue("--color-dot-art-b").trim() || "#4787fe"),
  };
}

export type DotArtProps = {
  scene: SceneName;
  size?: keyof typeof ART_SIZE;
  className?: string;
  /** Dev page only: how the dots feel, and the dot pitch in device pixels. */
  feel?: Feel;
  cell?: number;
  /** Dev page only: hold the hover pose. */
  hold?: boolean;
};

export function DotArt({
  scene: name,
  size = "page",
  className,
  feel = FEEL,
  cell = 3,
  hold = false,
}: DotArtProps) {
  const box = ART_SIZE[size];
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useSyncExternalStore(
    subscribe,
    () => loaded.get(name) ?? null,
    () => null,
  );
  // The live parts the pointer handlers reach (set up by the effect below).
  const live = useRef<{
    field: DotField;
    over: boolean;
    wake: () => void;
    reduced: boolean;
  } | null>(null);

  useEffect(() => load(name), [name]);

  useEffect(() => {
    const el = host.current;
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!scene || !el || !cv || !ctx) return;

    // Fit the scene's shape inside the box, keeping its proportions.
    const aspect = sceneAspect(scene);
    const fit = scene.fit ?? 1;
    let width = box.width * fit;
    let height = width / aspect;
    if (height > box.height * fit) {
      height = box.height * fit;
      width = height * aspect;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const field = new DotField(
      scene,
      width,
      height,
      dpr,
      readInks(el),
      feel,
      cell,
    );
    const layout = field.layout();
    cv.width = field.W;
    cv.height = field.H;
    cv.style.width = `${layout.width}px`;
    cv.style.height = `${layout.height}px`;
    cv.style.margin = `${-layout.marginY}px ${-layout.marginX}px`;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const state = {
      field,
      over: hold,
      wake: () => {},
      reduced: motion.matches,
    };
    live.current = state;

    let raf = 0;
    let last = 0;
    let visible = true;
    let t = 0;
    let hover = hold ? 1 : 0;
    let shown = -1;
    let toneAge = 1;
    let shownAt = -1;
    let first = true;

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const reduced = state.reduced;
      const goal = !reduced && (state.over || hold) ? 1 : 0;
      hover += (goal - hover) * (1 - Math.exp(-dt * 7));
      if (Math.abs(goal - hover) < 0.002 || reduced) hover = goal;
      const runs = !reduced && (scene.kind === "loop" || goal === 1);
      if (runs) t += dt;
      toneAge += dt;
      let draw = false;
      const at = reduced ? (scene.period ?? 3) * 0.3 : t;
      if (first || ((hover !== shown || at !== shownAt) && toneAge >= 1 / 30)) {
        field.setTone(at, hover);
        shown = hover;
        shownAt = at;
        toneAge = 0;
        draw = true;
      }
      if (!reduced && field.active) {
        field.step(dt);
        draw = true;
      }
      if (draw) field.draw(ctx);
      if (first) {
        first = false;
        cv.style.opacity = "1";
      }
      const more =
        runs || hover !== goal || (!reduced && field.active) || shown !== hover;
      if (more && visible) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    state.wake = wake;
    wake();

    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = entry?.isIntersecting ?? true;
        if (visible) wake();
        else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "100px" },
    );
    seen.observe(el);

    const onMotion = () => {
      state.reduced = motion.matches;
      if (state.reduced) field.leave();
      first = true;
      wake();
    };
    motion.addEventListener("change", onMotion);

    // The theme can change under the art: read the inks again and repaint.
    const theme = new MutationObserver(() => {
      field.setInks(readInks(el));
      first = true;
      wake();
    });
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      seen.disconnect();
      theme.disconnect();
      motion.removeEventListener("change", onMotion);
      if (live.current === state) live.current = null;
    };
  }, [scene, box.width, box.height, feel, cell, hold]);

  const rect = () => canvas.current?.getBoundingClientRect();

  return (
    <div
      ref={host}
      aria-hidden
      data-dot-art={name}
      className={cn("flex shrink-0 items-center justify-center", className)}
      style={{ width: box.width, height: box.height }}
      onPointerEnter={(e) => {
        const s = live.current;
        if (!s || e.pointerType === "touch" || s.reduced) return;
        s.over = true;
        s.wake();
      }}
      onPointerMove={(e) => {
        const s = live.current;
        const r = rect();
        if (!s || !r || e.pointerType === "touch" || s.reduced) return;
        s.field.point(e.clientX, e.clientY, r);
        s.wake();
      }}
      onPointerDown={(e) => {
        const s = live.current;
        const r = rect();
        if (
          !s ||
          !r ||
          e.pointerType === "touch" ||
          e.button !== 0 ||
          s.reduced
        )
          return;
        s.field.down(e.clientX, e.clientY, r);
        s.wake();
      }}
      onPointerUp={() => live.current?.field.up()}
      onPointerLeave={() => {
        const s = live.current;
        if (!s) return;
        s.over = false;
        s.field.leave();
        s.wake();
      }}
    >
      <canvas
        ref={canvas}
        className="block opacity-0 transition-opacity duration-250 ease-out motion-reduce:transition-none"
      />
    </div>
  );
}
