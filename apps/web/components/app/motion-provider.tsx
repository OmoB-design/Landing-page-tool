"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Motion for the whole app follows the visitor's reduced-motion setting (D156; Clearlook study
 * §1, §6): with it on, movement (slides, scales, layout) jumps to its end and fades still play.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
