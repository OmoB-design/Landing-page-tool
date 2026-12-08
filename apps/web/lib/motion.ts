// Lander's motion vocabulary (D157; docs/reference/clearlook-study.md §0, Emil's rules in
// DESIGN.md §6). The CSS side is in app/globals.css (--ease-house, --ease-spring, animate-reveal,
// animate-menu-in); these are the same values for motion/react.

/** The house curve: one strong ease-out for entrances, menus and anything arriving. */
export const EASE_HOUSE = [0.32, 0.72, 0, 1] as const;
/** Emil's ease-out: things leaving, presses, colour. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Things moving on screen from one place to another (a row closing up). */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
/** Headline numbers counting to a new value (Clearlook's count-up, a quint-like ease-out). */
export const EASE_COUNT = [0.22, 1, 0.36, 1] as const;

/** Anything sliding between options (tab underlines, segmented thumbs): no bounce, ~0.3 s. */
export const SPRING_INDICATOR = {
  type: "spring",
  duration: 0.3,
  bounce: 0,
} as const;

/** A tooltip following the pointer: stiff, no overshoot (Clearlook: 520 / 42). */
export const SPRING_FOLLOW = {
  type: "spring",
  stiffness: 520,
  damping: 42,
} as const;

/** A region arriving when its data is ready: 6 px up, a fade and a 3 px blur, 240 ms. */
export const REVEAL = {
  initial: { opacity: 0, y: 6, filter: "blur(3px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.24, ease: EASE_HOUSE },
} as const;

/** Leaving: a fast fade with a little blur and shrink (ease-out, never ease-in). */
export const LEAVE = {
  opacity: 0,
  scale: 0.98,
  filter: "blur(4px)",
  transition: { duration: 0.12, ease: EASE_OUT },
} as const;

/** How long a load can take before anything says it's loading, and before it says it's slow. */
export const LOADER_DELAY_MS = 180;
export const STILL_WORKING_MS = 4000;
