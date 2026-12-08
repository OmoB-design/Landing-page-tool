"use client";

import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { useEffect, useLayoutEffect, useRef } from "react";

import { EASE_COUNT } from "@/lib/motion";

/**
 * A number that counts to its new value when it changes (Clearlook's count-up, D157: 0.6 s on an
 * expo ease-out). The first paint shows the value as it is, with no count; under reduced motion
 * it changes at once. The text updates without re-rendering React, so a table of these stays
 * cheap while a test's counts refresh.
 */
export function CountUp({
  value,
  format,
  className,
}: {
  value: number;
  /** How a value shows, e.g. `(n) => `${n.toFixed(1)}%``; also used for the in-between values. */
  format: (value: number) => string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const shown = useMotionValue(value);
  const formatter = useRef(format);
  useLayoutEffect(() => {
    formatter.current = format;
  });
  const text = useTransform(shown, (v) => formatter.current(v));

  useEffect(() => {
    if (shown.get() === value) return;
    if (reduced) {
      shown.set(value);
      return;
    }
    const controls = animate(shown, value, { duration: 0.6, ease: EASE_COUNT });
    return () => controls.stop();
  }, [value, reduced, shown]);

  return <motion.span className={className}>{text}</motion.span>;
}
