"use client";

import {
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { ChartTip } from "@/components/ui/chart-tip";
import { cn } from "@/lib/utils";

export type BarSeries = {
  id: string;
  label: string;
  /** A background class for its segments and legend square, e.g. `bg-series-a`. */
  swatch: string;
};

export type BarColumn = {
  key: string;
  /** The period, for the axis, the table and screen readers: "28 Oct". */
  label: string;
  /** Each series' value; a series left out counts as 0. */
  values: Record<string, number>;
  /** The column's height; null when there's nothing to show (an average with no pages). */
  total: number | null;
};

/** A clean top for the axis: 1, 2, 2.5 or 5 × a power of ten; even whole numbers for counts. */
function niceTop(value: number, whole: boolean) {
  if (value <= 0) return whole ? 2 : 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * power >= value) ?? 10;
  const top = step * power;
  if (!whole) return top;
  const even = Math.max(2, Math.ceil(top));
  return even % 2 ? even + 1 : even;
}

/**
 * Clearlook's bars (docs/reference/clearlook-study.md §2.4 and §9.15; D159), stacked by series.
 *
 * - Bars are 68 % of their slot (80 % past 60), 2–40 px, with 3 px top corners and 1 px bottom
 *   ones; a zero is a 2 px grey stub. They rise from the baseline (`tick-in`: from a third of
 *   their height, 450 ms, left to right 8 ms apart) and, when the figures change, ease to their
 *   new heights over 500 ms instead of redrawing.
 * - One series: the best column is full accent, the rest a little lighter. Hovering one lights
 *   it and drops the rest to 55 % (120 ms).
 * - Dotted rules at quarters, a hairline baseline, the axis in 10 px mono on the right; a dashed
 *   line at the average, labelled in the axis.
 * - The tooltip is the chart card (ChartTip), beside the bar's top. The whole column is the
 *   target. Keyboard: the columns are one tab stop; arrows, Home and End move and show the card;
 *   Escape hides it. A hidden table keeps every value for screen readers.
 */
export function BarChart({
  columns,
  series,
  label,
  valueLabel,
  formatValue,
  formatAxis = formatValue,
  whole = false,
  average,
  describe,
  renderTip,
  legendValue,
  empty,
  className,
}: {
  columns: BarColumn[];
  series: BarSeries[];
  /** What the chart shows, for screen readers and the table's caption. */
  label: string;
  /** The total column's heading in the table ("Spend"). */
  valueLabel: string;
  formatValue: (value: number) => string;
  formatAxis?: (value: number) => string;
  /** Counts: the axis steps in whole numbers. */
  whole?: boolean;
  /** Where the dashed line sits; null or undefined for none. */
  average?: number | null;
  /** A column's accessible name: "28 Oct: $0.55". */
  describe: (index: number) => string;
  renderTip: (index: number) => ReactNode;
  /** Beside each series in the legend (its total); the legend shows with two series or more. */
  legendValue?: (series: BarSeries) => string;
  /** Over the bars when every column is empty. */
  empty: { title: string; text: string };
  className?: string;
}) {
  const tipId = useId();
  const plot = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(columns.length - 1);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const element = plot.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setBox({ width: element.clientWidth, height: element.clientHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const count = columns.length;
  const tabStop = Math.min(focused, count - 1);
  const peak = Math.max(0, average ?? 0, ...columns.map((c) => c.total ?? 0));
  const top = niceTop(peak, whole);
  const nothing = columns.every((c) => !c.total);
  const single = series.length === 1;
  const best = single
    ? columns.reduce(
        (at, c, i) => ((c.total ?? 0) > (columns[at]?.total ?? 0) ? i : at),
        0,
      )
    : -1;
  const width = count > 60 ? "w-[80%]" : "w-[68%]";
  const current = active === null ? null : columns[active];
  const anchor = current
    ? {
        x: ((active! + 0.5) / count) * box.width,
        y: box.height * (1 - Math.min(1, (current.total ?? 0) / top)),
      }
    : null;

  // The axis: 0, the middle (when it's a whole step) and the top; the average takes the place of
  // any label it would sit on.
  const ticks = [0, top / 2, top].filter((t) => !whole || Number.isInteger(t));
  const averageAt =
    average === null || average === undefined || nothing
      ? null
      : Math.min(1, average / top);
  const near = (t: number) =>
    averageAt !== null &&
    box.height > 0 &&
    Math.abs(t / top - averageAt) * box.height < 14;

  const move = (to: number) => {
    const index = Math.max(0, Math.min(count - 1, to));
    setFocused(index);
    setActive(index);
    buttons.current[index]?.focus();
  };
  const onKey = (event: KeyboardEvent, index: number) => {
    const to =
      event.key === "ArrowLeft"
        ? index - 1
        : event.key === "ArrowRight"
          ? index + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (to !== null) {
      event.preventDefault();
      move(to);
    } else if (event.key === "Escape") {
      setActive(null);
    }
  };

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      {series.length > 1 ? (
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-type-caption-1 text-heading-03">
          {series.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn("size-2.5 rounded-[3px]", s.swatch)}
              />
              {s.label}
              {legendValue ? (
                <span className="text-heading-05 tabular-nums">
                  {legendValue(s)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <div ref={plot} className="relative h-52 min-w-0 flex-1">
          {[0.25, 0.5, 0.75, 1].map((at) => (
            <span
              key={at}
              aria-hidden
              className="absolute inset-x-0 h-0.5 translate-y-1/2 rule-dotted"
              style={{ bottom: `${at * 100}%` }}
            />
          ))}
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-px bg-stroke-strong"
          />
          {averageAt !== null ? (
            <span
              aria-hidden
              className="absolute inset-x-0 border-t border-dashed border-heading-05/45 transition-[bottom] duration-500 ease-house motion-reduce:transition-none"
              style={{ bottom: `${averageAt * 100}%` }}
            />
          ) : null}
          <div
            role="group"
            aria-label={label}
            className="absolute inset-0 flex"
            onPointerLeave={() => setActive(null)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node))
                setActive(null);
            }}
          >
            {columns.map((column, i) => {
              const total = column.total;
              const tone =
                active !== null
                  ? i === active
                    ? 1
                    : 0.55
                  : single && i !== best
                    ? 0.72
                    : 1;
              return (
                <div
                  key={column.key}
                  className="relative flex h-full min-w-0 flex-1 items-end justify-center"
                >
                  <div
                    aria-hidden
                    className={cn(
                      "flex h-full max-w-10 min-w-0.5 items-end transition-opacity duration-120 ease-out",
                      width,
                    )}
                    style={{ opacity: tone }}
                  >
                    <div
                      className={cn(
                        "flex w-full origin-bottom flex-col-reverse overflow-hidden rounded-t-[3px] rounded-b-[1px] transition-[height] duration-500 ease-house motion-safe:animate-tick-in motion-reduce:transition-none",
                        total === 0 && "bg-foreground-03",
                      )}
                      style={{
                        height:
                          total === null
                            ? 0
                            : total > 0
                              ? `max(2px, ${Math.min(1, total / top) * 100}%)`
                              : "2px",
                        animationDelay: `${Math.min(i, 90) * 8}ms`,
                      }}
                    >
                      {total
                        ? series.map((s) => (
                            <span
                              key={s.id}
                              className={cn(
                                "block w-full shrink-0 transition-[height] duration-500 ease-house motion-reduce:transition-none",
                                s.swatch,
                              )}
                              style={{
                                height: `${((column.values[s.id] ?? 0) / total) * 100}%`,
                              }}
                            />
                          ))
                        : null}
                    </div>
                  </div>
                  <button
                    ref={(element) => {
                      buttons.current[i] = element;
                    }}
                    type="button"
                    tabIndex={i === tabStop ? 0 : -1}
                    aria-label={describe(i)}
                    aria-describedby={active === i ? tipId : undefined}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => {
                      setFocused(i);
                      setActive(i);
                    }}
                    onKeyDown={(event) => onKey(event, i)}
                    className="absolute inset-0 rounded-xsm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              );
            })}
          </div>
          {nothing ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 pb-6 text-center">
              <p className="text-type-body-small font-medium text-heading-02">
                {empty.title}
              </p>
              <p className="text-type-caption-1 text-heading-05">
                {empty.text}
              </p>
            </div>
          ) : null}
          <ChartTip id={tipId} anchor={anchor} bounds={box}>
            {active !== null ? renderTip(active) : null}
          </ChartTip>
        </div>
        <div
          aria-hidden
          className="relative w-15 shrink-0 font-mono text-type-caption-3 text-heading-06 tabular-nums"
        >
          {ticks
            .filter((t) => !near(t))
            .map((t) => (
              <span
                key={t}
                className="absolute left-0 translate-y-1/2 transition-[bottom] duration-500 ease-house"
                style={{ bottom: `${(t / top) * 100}%` }}
              >
                {formatAxis(t)}
              </span>
            ))}
          {averageAt !== null && average != null ? (
            <span
              className="absolute left-0 translate-y-1/2 whitespace-nowrap text-heading-04 transition-[bottom] duration-500 ease-house motion-reduce:transition-none"
              style={{ bottom: `${averageAt * 100}%` }}
            >
              avg {formatAxis(average)}
            </span>
          ) : null}
        </div>
      </div>
      <div
        aria-hidden
        className="relative mr-17 h-3.5 font-mono text-type-caption-3 text-heading-06"
      >
        {[0, Math.floor((count - 1) / 2), count - 1]
          .filter((i, at, all) => all.indexOf(i) === at && columns[i])
          .map((i) => (
            <span
              key={i}
              className={cn(
                "absolute top-0 whitespace-nowrap",
                i === 0
                  ? "left-0"
                  : i === count - 1
                    ? "right-0"
                    : "-translate-x-1/2",
              )}
              style={
                i === 0 || i === count - 1
                  ? undefined
                  : { left: `${((i + 0.5) / count) * 100}%` }
              }
            >
              {columns[i]!.label}
            </span>
          ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.length > 1
              ? series.map((s) => (
                  <th key={s.id} scope="col">
                    {s.label}
                  </th>
                ))
              : null}
            <th scope="col">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => (
            <tr key={column.key}>
              <th scope="row">{column.label}</th>
              {series.length > 1
                ? series.map((s) => (
                    <td key={s.id}>{formatValue(column.values[s.id] ?? 0)}</td>
                  ))
                : null}
              <td>{column.total === null ? "—" : formatValue(column.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
