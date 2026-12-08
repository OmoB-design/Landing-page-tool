"use client";

import { motion } from "motion/react";
import { useId } from "react";

import { SPRING_INDICATOR } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * A segmented control (owner's Figma, Tests/Running - winning 1109:26046; D157): a Foreground-03
 * track with 12 px corners, 2 px in; the chosen option on a white thumb (10 px corners) that slides
 * to the next choice on a no-bounce spring (Clearlook's segmented thumb). Options are 28 px, 12 px
 * medium. Buttons with aria-pressed, in a labelled group.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** What the options choose, for screen readers ("Show"). */
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const thumb = useId();
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex shrink-0 items-center gap-0.5 rounded-item bg-foreground-03 p-0.5",
        className,
      )}
    >
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.id)}
            className="relative flex h-7 items-center rounded-lg px-2.5 text-type-caption-1 font-medium whitespace-nowrap text-heading-01 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {on ? (
              <motion.span
                layoutId={thumb}
                transition={SPRING_INDICATOR}
                aria-hidden
                className="absolute inset-0 rounded-lg bg-surface-primary"
              />
            ) : null}
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
