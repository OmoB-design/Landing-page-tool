"use client";

import {
  Fragment,
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { ChartTip } from "@/components/ui/chart-tip";
import { cn } from "@/lib/utils";

export type ActivityCell = {
  /** The day, as an ISO date (UTC). */
  day: string;
  /** How much happened: it sets the cell's step. */
  value: number;
  /** Before it all began (the workspace was made later): drawn at 45 %. */
  before?: boolean;
};

/** The five steps: none, then four of the accent (Clearlook's blues, in Lander's indigo). */
const STEPS = [
  "bg-foreground-02 ring-half ring-inset ring-stroke-strong",
  "bg-series-a/25",
  "bg-series-a/45",
  "bg-series-a/70",
  "bg-series-a",
];
const WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];
const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  timeZone: "UTC",
});

/** Four steps over the days with anything, split at their quartiles. */
function stepper(values: number[]) {
  const sorted = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return () => 0;
  const at = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
  const cuts = [at(0.25), at(0.5), at(0.75)];
  return (value: number) =>
    value <= 0 ? 0 : 1 + cuts.filter((cut) => value > cut).length;
}

/**
 * Clearlook's activity grid (People profile, docs/reference/clearlook-study.md §9.14; D159): weeks
 * across, weekdays down, one cell a day in five steps of the accent. Empty days are neutral with a
 * faint edge; today has a 1 px accent ring; days before `before` sit at 45 %.
 *
 * Cells grow in from 40 % (`cell-in`, 450 ms), sweeping from the top left: a delay of
 * min(500, column × 14 + row × 10) ms. The hovered or focused day grows to 1.18 with a 1.5 px
 * ring and the chart card beside it. Keyboard: one tab stop; arrows move a day (up, down) or a
 * week (left, right), Home and End jump to the ends, Escape hides the card. Up to 22 px a cell,
 * narrower to fit; past that it scrolls sideways, opened at today.
 */
export function ActivityGrid({
  days,
  today,
  label,
  describe,
  renderTip,
  className,
}: {
  /** Consecutive days from a Monday, ending today. */
  days: ActivityCell[];
  today: string;
  /** What the grid shows, for screen readers. */
  label: string;
  /** A day's accessible name: "Tue 2 Dec: 3 pages built". */
  describe: (index: number) => string;
  renderTip: (index: number) => ReactNode;
  className?: string;
}) {
  const tipId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(days.length - 1);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const step = stepper(days.map((d) => d.value));
  const weeks = Math.ceil(days.length / 7);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setBox({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    // Open at today when it doesn't all fit.
    if (scroller.current) scroller.current.scrollLeft = 1e6;
    return () => observer.disconnect();
  }, []);

  const show = (index: number | null) => {
    setActive(index);
    const cell = index === null ? null : cells.current[index];
    const outer = frame.current;
    if (!cell || !outer) return setAnchor(null);
    const a = cell.getBoundingClientRect();
    const b = outer.getBoundingClientRect();
    setAnchor({
      x: a.left - b.left + a.width / 2,
      y: a.top - b.top + a.height / 2,
    });
  };
  const move = (to: number) => {
    const index = Math.max(0, Math.min(days.length - 1, to));
    setFocused(index);
    cells.current[index]?.focus();
  };
  const onKey = (event: KeyboardEvent, index: number) => {
    const to = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 7,
      ArrowRight: index + 7,
      Home: 0,
      End: days.length - 1,
    }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      move(to);
    } else if (event.key === "Escape") {
      show(null);
    }
  };

  // A month's name over the first week it starts in, if there's room since the last one.
  const months: (string | null)[] = [];
  let last = -3;
  for (let w = 0; w < weeks; w += 1) {
    const first = days[w * 7];
    const start = days
      .slice(w * 7, w * 7 + 7)
      .find((d) => d.day.endsWith("-01"));
    const name = w === 0 && first ? first.day : start ? start.day : null;
    if (name && w - last >= 3) {
      months.push(MONTH.format(new Date(`${name}T00:00:00Z`)));
      last = w;
    } else months.push(null);
  }

  return (
    <div ref={frame} className={cn("relative", className)}>
      <div ref={scroller} className="overflow-x-auto pb-1">
        <div
          role="group"
          aria-label={label}
          className="grid grid-flow-col grid-cols-[auto] grid-rows-[auto_repeat(7,auto)] gap-0.75"
          style={{
            gridAutoColumns: "minmax(0, 1fr)",
            minWidth: `${2 + weeks * 0.8125}rem`,
            maxWidth: `${2 + weeks * 1.5625}rem`,
          }}
          onPointerLeave={() => show(null)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node))
              show(null);
          }}
        >
          <span aria-hidden />
          {WEEKDAYS.map((name, row) => (
            <span
              key={row}
              aria-hidden
              className="flex items-center pr-1.5 font-mono text-type-caption-3 leading-none text-heading-06"
            >
              {name}
            </span>
          ))}
          {Array.from({ length: weeks }, (_, w) => (
            <Fragment key={w}>
              <span
                aria-hidden
                className="h-4 overflow-visible font-mono text-type-caption-3 leading-4 whitespace-nowrap text-heading-06"
              >
                {months[w]}
              </span>
              {Array.from({ length: 7 }, (_, row) => {
                const index = w * 7 + row;
                const day = days[index];
                if (!day) return <span key={row} aria-hidden />;
                const on = active === index;
                return (
                  <button
                    key={row}
                    ref={(element) => {
                      cells.current[index] = element;
                    }}
                    type="button"
                    tabIndex={
                      index === Math.min(focused, days.length - 1) ? 0 : -1
                    }
                    aria-label={describe(index)}
                    aria-describedby={on ? tipId : undefined}
                    onPointerEnter={() => show(index)}
                    onFocus={() => {
                      setFocused(index);
                      show(index);
                    }}
                    onKeyDown={(event) => onKey(event, index)}
                    className={cn(
                      "relative aspect-square w-full rounded-[3px] transition-[scale,box-shadow] duration-200 ease-out outline-none motion-safe:animate-cell-in",
                      STEPS[step(day.value)],
                      day.before && "opacity-45",
                      day.day === today &&
                        !on &&
                        "ring-1 ring-series-a ring-offset-0",
                      on && "z-10 scale-118 ring-[1.5px] ring-heading-01",
                      "focus-visible:ring-2 focus-visible:ring-ring",
                    )}
                    style={{
                      animationDelay: `${Math.min(500, w * 14 + row * 10)}ms`,
                    }}
                  />
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      <ChartTip id={tipId} anchor={anchor} bounds={box}>
        {active !== null ? renderTip(active) : null}
      </ChartTip>
    </div>
  );
}
