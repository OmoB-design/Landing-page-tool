"use client";

import { type HoverPoint, Liveline } from "liveline";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

// Liveline (benjitaylor/liveline, MIT; D157): the canvas line chart Clearlook's main chart runs on
// (docs/reference/clearlook-study.md §2.2). Values and the y-range never jump: every frame they ease
// toward their targets, so switching what's shown stretches the lines into their new shape. This
// wrapper gives it Lander's colours (CSS variables, read for the light or dark theme it sits in),
// hides its own series chips (screens draw their legend), stops it while it's off screen (its
// loop never idles) and adds Clearlook's tooltip card. Feature code uses this, not liveline.

export type LiveChartSeries = {
  id: string;
  label: string;
  /** A colour token's CSS variable, e.g. "--color-series-a". */
  colorVar: string;
  /** Points in time order: time in Unix seconds. */
  points: { time: number; value: number }[];
  /** The value at the line's live end. */
  value: number;
};

type Placed = { x: number; y: number };

const TIP_WIDTH = 264;
const TIP_GAP = 20;

/** Whether the element sits in the dark theme (the page's, or a theme island's). */
function isDarkAt(element: HTMLElement): boolean {
  const island = element.closest(".theme-light, .theme-dark, .dark");
  return island !== null && !island.classList.contains("theme-light");
}

export function LiveChart({
  series,
  window: windowSecs,
  formatValue,
  formatTime,
  label,
  className,
  tooltip,
  onHoverTime,
}: {
  series: LiveChartSeries[];
  /** Seconds shown, ending now. */
  window: number;
  formatValue: (value: number) => string;
  formatTime: (time: number) => string;
  /** What the chart shows, for screen readers (pair it with a table of the numbers). */
  label: string;
  className?: string;
  /** The card's content for the time under the pointer (null: no card). */
  tooltip?: ReactNode;
  /** The time under the pointer, or null when it leaves. Called on every frame of a hover. */
  onHoverTime?: (time: number | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [colors, setColors] = useState<Record<string, string> | null>(null);
  const [dark, setDark] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [width, setWidth] = useState(0);
  const [hovering, setHovering] = useState(false);
  const reduced = useReducedMotion();

  // The tooltip follows the pointer on a stiff spring (Clearlook: 520 / 42, no overshoot).
  const tipX = useMotionValue(0);
  const tipY = useMotionValue(0);
  const followX = useSpring(tipX, { stiffness: 520, damping: 42 });
  const followY = useSpring(tipY, { stiffness: 520, damping: 42 });
  const placed = useRef<Placed | null>(null);

  const colorKey = series.map((s) => s.colorVar).join(",");
  // Colours and theme: read from the CSS variables where the chart sits, again whenever the theme
  // changes (a class on <html>).
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const read = () => {
      const style = getComputedStyle(element);
      const next: Record<string, string> = {};
      for (const name of colorKey.split(",")) {
        if (name) next[name] = style.getPropertyValue(name).trim();
      }
      setColors(next);
      setDark(isDarkAt(element));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, [colorKey]);

  // Liveline draws every frame while mounted; off screen it isn't mounted at all.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const seen = new IntersectionObserver(
      ([entry]) => setOnScreen(entry?.isIntersecting ?? true),
      { rootMargin: "120px" },
    );
    seen.observe(element);
    const sized = new ResizeObserver(([entry]) =>
      setWidth(entry?.contentRect.width ?? 0),
    );
    sized.observe(element);
    return () => {
      seen.disconnect();
      sized.disconnect();
    };
  }, []);

  const onHover = (point: HoverPoint | null) => {
    onHoverTime?.(point ? point.time : null);
    if (!point) {
      placed.current = null;
      setHovering(false);
      return;
    }
    // Clearlook's placement: 20 px right of the pointer, flipping left near the edge; 60 px above
    // the line, kept inside the chart.
    const right = point.x + TIP_GAP;
    const x = right + TIP_WIDTH > width ? point.x - TIP_GAP - TIP_WIDTH : right;
    const y = Math.max(0, point.y - 60);
    const first = placed.current === null;
    placed.current = { x, y };
    if (first || reduced) {
      // The first place is where it appears, not where it slides from.
      tipX.jump(Math.max(0, x));
      tipY.jump(y);
      followX.jump(Math.max(0, x));
      followY.jump(y);
    } else {
      tipX.set(Math.max(0, x));
      tipY.set(y);
    }
    if (first) setHovering(true);
  };

  const ready = colors !== null && onScreen;
  return (
    <div
      ref={box}
      role="img"
      aria-label={label}
      className={cn("relative", className)}
    >
      {/* Liveline alone in here: live-chart-host shows only its last child, the canvas. */}
      <div className="absolute inset-0 live-chart-host">
        {ready ? (
          <Liveline
            data={[]}
            value={0}
            series={series.map((s) => ({
              id: s.id,
              label: s.label,
              color: colors[s.colorVar] || "#888888",
              data: s.points,
              value: s.value,
            }))}
            theme={dark ? "dark" : "light"}
            window={windowSecs}
            grid
            scrub
            pulse
            momentum={false}
            // Liveline's own hover text is replaced by the card below: drawn far above the canvas.
            tooltipY={-10_000}
            tooltipOutline={false}
            formatValue={formatValue}
            formatTime={formatTime}
            onHover={onHover}
          />
        ) : null}
      </div>
      <AnimatePresence>
        {hovering && tooltip ? (
          <motion.div
            key="tip"
            // The pointer's card; screen readers get the numbers from the screen's table.
            aria-hidden
            style={{ x: followX, y: followY }}
            initial={{ opacity: 0, scale: 0.97, filter: "blur(4px)" }}
            animate={{
              opacity: 1,
              scale: 1,
              filter: "blur(0px)",
              transition: { type: "spring", duration: 0.35, bounce: 0 },
            }}
            exit={{
              opacity: 0,
              scale: 0.98,
              filter: "blur(2px)",
              transition: { duration: 0.12, ease: [0.23, 1, 0.32, 1] },
            }}
            className="pointer-events-none absolute top-0 left-0 z-10 flex w-66 origin-top-left flex-col rounded-[9px] bg-chart-tip p-1.5 text-type-caption-1 text-on-dark shadow-chart-tip"
          >
            {tooltip}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
