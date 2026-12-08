"use client";

import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";
import {
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { EASE_OUT, SPRING_FOLLOW } from "@/lib/motion";
import { cn } from "@/lib/utils";

const GAP = 14;

/**
 * Clearlook's chart tooltip card (docs/reference/clearlook-study.md §2.2; D157, D159), for charts
 * drawn in the DOM (bars, the activity grid). LiveChart has its own for Liveline's canvas.
 *
 * It sits beside its anchor (a bar's top, a day's cell), on the right unless that runs out of
 * room, centred on it and held inside the box it's drawn in. The first time it shows it grows from
 * 97 % out of a 4 px blur on a 0.35 s spring; then it follows the next anchor on a stiff spring
 * (520 / 42), and leaves in 120 ms. Under reduced motion it jumps. `role="tooltip"`: the control
 * it describes points at `id` with aria-describedby.
 */
export function ChartTip({
  id,
  anchor,
  bounds,
  className,
  children,
}: {
  id: string;
  /** Where it points, in the box's pixels; null hides it. */
  anchor: { x: number; y: number } | null;
  /** The box it must stay inside (its width and height). */
  bounds: { width: number; height: number };
  className?: string;
  children: ReactNode;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const followX = useSpring(x, SPRING_FOLLOW);
  const followY = useSpring(y, SPRING_FOLLOW);
  const shown = useRef(false);

  useLayoutEffect(() => {
    if (!anchor) {
      shown.current = false;
      return;
    }
    const right = anchor.x + GAP;
    const left =
      right + size.width <= bounds.width
        ? right
        : Math.max(0, anchor.x - GAP - size.width);
    const top = Math.max(
      0,
      Math.min(
        anchor.y - size.height / 2,
        Math.max(0, bounds.height - size.height),
      ),
    );
    x.set(left);
    y.set(top);
    // The first frame, and every frame under reduced motion, lands where it should at once.
    if (!shown.current || reduced) {
      followX.jump(left);
      followY.jump(top);
    }
    shown.current = true;
  }, [anchor, bounds, size, reduced, x, y, followX, followY]);

  // The card's own size, so it can stay inside the box (a ref callback: it comes and goes).
  const card = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.offsetWidth, height: element.offsetHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <AnimatePresence>
      {anchor ? (
        <motion.div
          ref={card}
          id={id}
          role="tooltip"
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
            transition: { duration: 0.12, ease: EASE_OUT },
          }}
          className={cn(
            "pointer-events-none absolute top-0 left-0 z-20 flex w-56 origin-left flex-col rounded-[9px] bg-chart-tip p-1.5 text-type-caption-1 text-on-dark shadow-chart-tip",
            className,
          )}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** The card's header: what it's about on the left, a quiet note on the right. */
export function ChartTipHead({
  title,
  note,
}: {
  title: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-1.5">
      <span className="text-on-dark">{title}</span>
      {note ? <span className="text-on-dark/55">{note}</span> : null}
    </div>
  );
}

/** A 28 px row: an optional swatch, the name, the figure. `lit` raises it (the leader, the total). */
export function ChartTipRow({
  swatch,
  label,
  value,
  lit,
}: {
  /** A background class for the 8 px square, e.g. `bg-series-a`. */
  swatch?: string;
  label: ReactNode;
  value: ReactNode;
  lit?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-7 items-center gap-2 rounded-sm px-2",
        lit && "bg-on-dark/8",
      )}
    >
      {swatch ? (
        <span
          aria-hidden
          className={cn("size-2 shrink-0 rounded-[2px]", swatch)}
        />
      ) : null}
      <span className="min-w-0 flex-1 truncate text-on-dark/70">{label}</span>
      <span
        className={cn(
          "font-medium tabular-nums",
          lit ? "text-on-dark" : "text-on-dark/80",
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** A hairline and a closing line under the rows (a total, a comparison). */
export function ChartTipFoot({ children }: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden className="mx-1 my-1 h-px bg-on-dark/10" />
      <div className="flex min-h-7 items-center px-2 text-on-dark/70">
        {children}
      </div>
    </>
  );
}
