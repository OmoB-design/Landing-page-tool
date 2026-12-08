"use client";

import { AnimatePresence, motion } from "motion/react";
import { type KeyboardEvent, type ReactNode, useId, useRef } from "react";

import { SPRING_INDICATOR } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type MetricTab<T extends string> = {
  id: T;
  label: string;
  /** The figure (a count-up). */
  value: ReactNode;
  /** Beside the figure: the change on the period before. */
  change?: ReactNode;
};

/**
 * Clearlook's KPI strip, which is also the chart's tab bar (docs/reference/clearlook-study.md
 * §2.3; D159). Each figure is a tab: its name, the figure in 28 px medium with tabular numbers,
 * the change beside it. The chosen one shows a 6 px accent dot after its name (fading, growing and
 * unblurring in 200 ms), its figure darkens from Heading-04, and it sits over a 2 px underline that slides to the next choice on a no-bounce spring; the
 * baselines are dotted rules. Names change colour in 120 ms. Tabs in a tablist: arrows, Home and
 * End move between them; the chart under them is the panel.
 */
export function MetricTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  panelId,
  className,
}: {
  label: string;
  tabs: MetricTab<T>[];
  value: T;
  onChange: (value: T) => void;
  /** The id of what the tabs switch (the chart). */
  panelId: string;
  className?: string;
}) {
  const underline = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (event: KeyboardEvent, index: number) => {
    const to = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.id);
    buttons.current[(to + tabs.length) % tabs.length]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn("grid grid-cols-2 md:grid-cols-4", className)}
    >
      {tabs.map((tab, index) => {
        const on = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`${panelId}-${tab.id}`}
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKey(event, index)}
            className="group/tab relative flex min-w-0 flex-col items-start gap-1 px-4 pt-3.5 pb-4 text-left outline-none focus-visible:bg-foreground-01"
          >
            <span
              className={cn(
                "flex items-center gap-1.5 text-type-body-small leading-5 font-medium transition-colors duration-120 ease-out",
                on
                  ? "text-heading-01"
                  : "text-heading-05 group-hover/tab:text-heading-02",
              )}
            >
              <span className="truncate">{tab.label}</span>
              <span aria-hidden className="flex size-1.5 shrink-0">
                <AnimatePresence initial={false}>
                  {on ? (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.4, filter: "blur(2px)" }}
                      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                      exit={{ opacity: 0, scale: 0.4, filter: "blur(2px)" }}
                      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
                      className="size-1.5 rounded-full bg-series-a"
                    />
                  ) : null}
                </AnimatePresence>
              </span>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span
                className={cn(
                  "text-type-title leading-9 font-medium tracking-tight tabular-nums transition-colors duration-120 ease-out",
                  on ? "text-heading-01" : "text-heading-04",
                )}
              >
                {tab.value}
              </span>
              {tab.change}
            </span>
            <span
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-0.5 rule-dotted"
            />
            {on ? (
              <motion.span
                aria-hidden
                layoutId={underline}
                transition={SPRING_INDICATOR}
                className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-heading-01"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
