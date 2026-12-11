"use client";

import Link from "next/link";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type ViewTab<T extends string> = {
  id: T;
  label: string;
  /** A count pill after the label (list pages); leave out for plain section tabs. */
  count?: number;
  href: string;
};

/**
 * The views of a list page (Figma: All pages / My pages, Library / Yours): 13 px medium labels
 * with a count pill, 32 px apart, and a 2 px line under the current view that slides to the
 * other on click. The line moves as soon as you click (the list follows when the server
 * answers); before the first measurement it is drawn under the current tab so nothing jumps on
 * load. Place it in a 36 px bar on a hairline (`h-9 divider-b-thin`). `muted` greys the other
 * tabs (Heading-04; Figma Brands Details: Overview, Products, Pages, Brand DNA).
 */
export function ViewTabs<T extends string>({
  label,
  tabs,
  active,
  muted = false,
}: {
  /** Names the tab list for screen readers ("Page views"). */
  label: string;
  tabs: ViewTab<T>[];
  active: T;
  muted?: boolean;
}) {
  const [pending, setPending] = useState<T | null>(null);
  const [shown, setShown] = useState(active);
  // A new view from the server replaces the optimistic one.
  if (shown !== active) {
    setShown(active);
    setPending(null);
  }
  const current = pending ?? active;

  const refs = useRef<Partial<Record<T, HTMLAnchorElement>>>({});
  const [line, setLine] = useState<{ x: number; width: number } | null>(null);
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const tab = refs.current[current];
    if (!tab) return;
    const measure = () =>
      setLine({ x: tab.offsetLeft, width: tab.offsetWidth });
    measure();
    // Only slide after the first placement, so the line doesn't fly in on load.
    const frame = requestAnimationFrame(() => setAnimate(true));
    const observer = new ResizeObserver(measure);
    observer.observe(tab);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [current]);

  return (
    <nav aria-label={label} className="relative flex h-full gap-8">
      {tabs.map((tab) => {
        const isCurrent = tab.id === current;
        return (
          <Link
            key={tab.id}
            ref={(element) => {
              if (element) refs.current[tab.id] = element;
            }}
            href={tab.href}
            aria-current={isCurrent ? "page" : undefined}
            onClick={(event) => {
              setPending(tab.id);
              // The tabs stay mounted across views, so a clicked tab would keep focus and show
              // the keyboard ring on the next key press. A mouse click lets go (detail counts
              // clicks; Enter gives 0, so keyboard users keep their place).
              if (event.detail > 0) event.currentTarget.blur();
            }}
            className={cn(
              "relative flex h-full shrink-0 items-center gap-1 text-type-body-small font-medium whitespace-nowrap text-heading-01 outline-none focus-visible:ring-2 focus-visible:ring-ring",
              muted && !isCurrent && "text-heading-04 hover:text-heading-01",
            )}
          >
            {tab.label}
            {tab.count !== undefined ? (
              <span className="min-w-5.75 rounded-lg bg-foreground-01 px-1 text-center text-type-caption-1 font-medium text-heading-01 tabular-nums">
                {tab.count}
              </span>
            ) : null}
            {isCurrent && line === null ? <Line className="inset-x-0" /> : null}
          </Link>
        );
      })}
      {line ? (
        <Line
          className={cn(
            "left-0",
            animate && "transition-slide motion-reduce:transition-none",
          )}
          // Where the current tab is (measured), not a style choice.
          style={{ translate: `${line.x}px 0`, width: line.width }}
        />
      ) : null}
    </nav>
  );
}

/** The current-view line (Figma: Surface/Tab-Indicator; near-black in light, Foreground-03 in dark). */
function Line({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-0 h-0.5 bg-tab-indicator",
        className,
      )}
      style={style}
    />
  );
}
