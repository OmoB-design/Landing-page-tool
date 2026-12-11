"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

import { DotArt, type SceneName } from "@/components/ui/dot-art";
import { REVEAL } from "@/lib/motion";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  /** The dot-art scene above the title (D170); /dev/empty-states shows them all. */
  art?: SceneName;
  title: ReactNode;
  /** One or two sentences: why it's empty and what to do. */
  children?: ReactNode;
  /** Buttons or links, centred under the body, 7 px apart. */
  action?: ReactNode;
  /** "page": a page or tab with nothing in it; "inline": inside a card, panel, tray or dialog. */
  size?: "page" | "inline";
  /** The title's level: h1 where the empty state is the whole page (not found, a dead link). */
  heading?: "h1" | "h2" | "h3";
  className?: string;
};

/**
 * Lander's one empty state (D170, after Clearlook's, docs/reference/clearlook-study.md §11): a
 * dot-art scene, a title, a line of body and the actions, centred in whatever region holds it.
 * It arrives once (6 px up, a fade and a 3 px blur, 240 ms); under reduced motion the app's
 * MotionConfig drops the movement and it only fades.
 */
export function EmptyState({
  art,
  title,
  children,
  action,
  size = "page",
  heading: Heading = "h2",
  className,
}: EmptyStateProps) {
  const page = size === "page";
  return (
    <motion.div
      data-empty-state={size}
      initial={REVEAL.initial}
      animate={REVEAL.animate}
      transition={REVEAL.transition}
      className={cn(
        "flex flex-1 flex-col items-center justify-center self-stretch text-center",
        page ? "px-6 py-12" : "px-4 py-8",
        className,
      )}
    >
      {art ? <DotArt scene={art} size={size} /> : null}
      <Heading
        className={cn(
          "text-balance text-heading-01",
          page
            ? "text-type-dialog-title font-medium"
            : "text-type-body-large font-medium",
          art ? (page ? "mt-7" : "mt-5") : null,
        )}
      >
        {title}
      </Heading>
      {children ? (
        <div
          className={cn(
            "mt-0.5 max-w-100 text-pretty text-text-help",
            page ? "text-type-body-large" : "text-type-body-small",
          )}
        >
          {children}
        </div>
      ) : null}
      {action ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-1.75",
            page ? "mt-4.5" : "mt-3.5",
          )}
        >
          {action}
        </div>
      ) : null}
    </motion.div>
  );
}
