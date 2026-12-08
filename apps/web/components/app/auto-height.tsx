"use client";

import { motion, useReducedMotion } from "motion/react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { EASE_HOUSE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * A box whose height eases to its content's (D157): when a tab swaps the list under it, or rows
 * close up, the frame around it grows or shrinks over 240 ms on the house curve instead of
 * jumping. It follows the content through a ResizeObserver; under reduced motion it jumps.
 */
export function AutoHeight({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | "auto">("auto");
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const element = inner.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setHeight(entry.borderBoxSize[0]?.blockSize ?? "auto");
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={
        reduced ? { duration: 0 } : { duration: 0.24, ease: EASE_HOUSE }
      }
      className={cn("overflow-hidden", className)}
    >
      <div ref={inner} className="flex flex-col">
        {children}
      </div>
    </motion.div>
  );
}
