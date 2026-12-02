"use client";

import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import {
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";
import { versionLetter } from "@/lib/tests/verdict";
import type {
  SplitDay,
  SplitLetter,
  SplitVersion,
} from "@/lib/validators/split-test";

export type Metric = "rate" | "visitors" | "orders";

// The version colours (D152), in letter order, checked with the dataviz validator in both modes.
const STROKE: Record<SplitLetter, string> = {
  a: "stroke-series-a",
  b: "stroke-series-b",
  c: "stroke-series-c",
  d: "stroke-series-d",
};
const FILL: Record<SplitLetter, string> = {
  a: "fill-series-a",
  b: "fill-series-b",
  c: "fill-series-c",
  d: "fill-series-d",
};
const SWATCH: Record<SplitLetter, string> = {
  a: "bg-series-a",
  b: "bg-series-b",
  c: "bg-series-c",
  d: "bg-series-d",
};

const LABEL: Record<Metric, string> = {
  rate: "Click rate",
  visitors: "Visitors",
  orders: "Orders",
};

const HEIGHT = 168;
const PAD = { top: 8, right: 28, bottom: 22, left: 40 };
const TICKS = 4;

type Point = { day: Date; value: number | null };

/** Every day from the first count to the last (days without counts: 0 visitors, no rate). */
function series(
  days: SplitDay[],
  versions: SplitVersion[],
  metric: Metric,
): { dates: Date[]; lines: { letter: SplitLetter; points: Point[] }[] } {
  if (days.length === 0) return { dates: [], lines: [] };
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const first = parseISO(sorted[0]!.day);
  const span = differenceInCalendarDays(
    parseISO(sorted[sorted.length - 1]!.day),
    first,
  );
  const dates = Array.from({ length: span + 1 }, (_, i) => addDays(first, i));
  const byKey = new Map(days.map((d) => [`${d.letter}${d.day}`, d]));
  return {
    dates,
    lines: versions.map((v) => ({
      letter: v.letter,
      points: dates.map((date) => {
        const found = byKey.get(`${v.letter}${format(date, "yyyy-MM-dd")}`);
        const visitors = found?.visitors ?? 0;
        if (metric === "visitors") return { day: date, value: visitors };
        if (metric === "orders")
          return { day: date, value: found?.orders ?? 0 };
        return {
          day: date,
          value: visitors > 0 ? (found!.clickers / visitors) * 100 : null,
        };
      }),
    })),
  };
}

/** A round top for the axis: 1, 2 or 5 times a power of ten (never below 1). */
function niceMax(max: number): number {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 5, 10].find((m) => m * power >= max) ?? 10;
  return step * power;
}

function formatValue(value: number | null, metric: Metric): string {
  if (value === null) return "—";
  return metric === "rate"
    ? `${value.toFixed(1)}%`
    : Math.round(value).toLocaleString();
}

/**
 * A test's days (B8.1b, D152): one 2 px line per version in its colour (A indigo, B amber,
 * C pink, D blue), its letter at the line's end, a legend above; hairline gridlines from 0; a
 * crosshair and a tooltip with every version's value for the day under the pointer (or the arrow
 * keys). Click rate (store clicks ÷ visitors, a gap on a day without visitors) or visitors. The
 * same numbers are in a table for screen readers.
 */
export function DailyChart({
  days,
  versions,
  metric,
}: {
  days: SplitDay[];
  versions: SplitVersion[];
  metric: Metric;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry?.contentRect.width ?? 0),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { dates, lines } = series(days, versions, metric);
  const values = lines.flatMap((l) =>
    l.points.map((p) => p.value).filter((v): v is number => v !== null),
  );
  const top = niceMax(Math.max(0, ...values));
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left +
    (dates.length <= 1 ? plotW / 2 : (i / (dates.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    if (dates.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const at = event.clientX - rect.left;
    const i =
      dates.length <= 1
        ? 0
        : Math.round(
            ((at - PAD.left) / Math.max(1, plotW)) * (dates.length - 1),
          );
    setHover(Math.min(dates.length - 1, Math.max(0, i)));
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    if (dates.length === 0) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const from = hover ?? dates.length - 1;
    const next = from + (event.key === "ArrowLeft" ? -1 : 1);
    setHover(Math.min(dates.length - 1, Math.max(0, next)));
  };

  // The letters at the lines' ends, pushed apart so they don't overlap.
  const ends = lines
    .map((line) => {
      const last = [...line.points].reverse().find((p) => p.value !== null);
      return last?.value != null
        ? { letter: line.letter, y: y(last.value) }
        : null;
    })
    .filter((e): e is { letter: SplitLetter; y: number } => e !== null)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) {
    if (ends[i]!.y - ends[i - 1]!.y < 12) ends[i]!.y = ends[i - 1]!.y + 12;
  }

  const ticks = Array.from({ length: TICKS + 1 }, (_, i) => (top / TICKS) * i);
  const labelDays =
    dates.length <= 1
      ? [0]
      : [...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])];

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-type-caption-1 text-heading-03">
        {versions.map((v) => (
          <li key={v.letter} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", SWATCH[v.letter])}
            />
            {versionLetter(v.letter)} · {v.key}
          </li>
        ))}
      </ul>
      <div ref={box} className="relative w-full">
        {dates.length === 0 ? (
          <p className="flex h-42 items-center justify-center rounded-md text-type-caption-1 text-heading-05 ring-thin ring-stroke">
            No visitors yet.
          </p>
        ) : (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`${LABEL[metric]} per day for each version`}
            tabIndex={0}
            onPointerMove={pick}
            onPointerLeave={() => setHover(null)}
            onKeyDown={keys}
            onBlur={() => setHover(null)}
            className="block outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={PAD.left}
                  x2={PAD.left + plotW}
                  y1={y(tick)}
                  y2={y(tick)}
                  className="stroke-stroke"
                  strokeWidth={1}
                />
                <text
                  x={PAD.left - 8}
                  y={y(tick)}
                  textAnchor="end"
                  dominantBaseline="middle"
                  className="fill-heading-05 text-type-caption-2 tabular-nums"
                >
                  {metric === "rate"
                    ? `${Number(tick.toFixed(1))}%`
                    : Math.round(tick).toLocaleString()}
                </text>
              </g>
            ))}
            {labelDays.map((i) => (
              <text
                key={i}
                x={x(i)}
                y={HEIGHT - 4}
                textAnchor={
                  dates.length <= 1
                    ? "middle"
                    : i === 0
                      ? "start"
                      : i === dates.length - 1
                        ? "end"
                        : "middle"
                }
                className="fill-heading-05 text-type-caption-2"
              >
                {format(dates[i]!, "d MMM")}
              </text>
            ))}
            {hover !== null ? (
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                className="stroke-heading-05"
                strokeWidth={1}
              />
            ) : null}
            {lines.map((line) => {
              // Runs of days with a value, so a day without visitors leaves a gap.
              const runs: string[] = [];
              let run: string[] = [];
              line.points.forEach((p, i) => {
                if (p.value === null) {
                  if (run.length) runs.push(run.join(" "));
                  run = [];
                } else
                  run.push(`${run.length ? "L" : "M"}${x(i)},${y(p.value)}`);
              });
              if (run.length) runs.push(run.join(" "));
              return (
                <g key={line.letter}>
                  {runs.map((d) => (
                    <path
                      key={d}
                      d={d}
                      fill="none"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={STROKE[line.letter]}
                    />
                  ))}
                  {line.points.map((p, i) =>
                    p.value !== null && (dates.length <= 1 || hover === i) ? (
                      <circle
                        key={i}
                        cx={x(i)}
                        cy={y(p.value)}
                        r={4}
                        strokeWidth={2}
                        className={cn(
                          FILL[line.letter],
                          "stroke-surface-primary",
                        )}
                      />
                    ) : null,
                  )}
                </g>
              );
            })}
            {ends.map((end) => (
              <text
                key={end.letter}
                x={PAD.left + plotW + 8}
                y={end.y}
                dominantBaseline="middle"
                className="fill-heading-03 text-type-caption-2 font-medium"
              >
                {versionLetter(end.letter)}
              </text>
            ))}
          </svg>
        )}
        {hover !== null && dates[hover] ? (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 flex animate-tooltip-in flex-col gap-1 rounded-md bg-surface-modal px-2.5 py-2 text-type-caption-1 shadow-float edge-hairline"
            style={{
              left: Math.min(
                Math.max(0, x(hover) + 12),
                Math.max(0, width - 160),
              ),
            }}
          >
            <span className="font-medium text-heading-01">
              {format(dates[hover], "EEE d MMM")}
            </span>
            {lines.map((line) => (
              <span key={line.letter} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn("size-2 rounded-full", SWATCH[line.letter])}
                />
                <span className="text-heading-03">
                  {versionLetter(line.letter)}
                </span>
                <span className="ml-auto pl-3 text-heading-01 tabular-nums">
                  {formatValue(line.points[hover]?.value ?? null, metric)}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <table className="sr-only">
        <caption>{LABEL[metric]} per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            {lines.map((l) => (
              <th key={l.letter}>{versionLetter(l.letter)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((date, i) => (
            <tr key={date.toISOString()}>
              <th>{format(date, "d MMM yyyy")}</th>
              {lines.map((l) => (
                <td key={l.letter}>
                  {formatValue(l.points[i]?.value ?? null, metric)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
