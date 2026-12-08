"use client";

import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { useState } from "react";

import { LiveChart } from "@/components/ui/live-chart";
import { versionLetter } from "@/lib/tests/verdict";
import { cn } from "@/lib/utils";
import type {
  SplitDay,
  SplitLetter,
  SplitVersion,
} from "@/lib/validators/split-test";

export type Metric = "rate" | "visitors" | "orders";

// The version colours (D152), in letter order, checked with the dataviz validator in both modes.
const COLOR_VAR: Record<SplitLetter, string> = {
  a: "--color-series-a",
  b: "--color-series-b",
  c: "--color-series-c",
  d: "--color-series-d",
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

function formatValue(value: number | null, metric: Metric): string {
  if (value === null) return "—";
  return metric === "rate"
    ? `${value.toFixed(1)}%`
    : Math.round(value).toLocaleString();
}

/** Axis labels: 7.5%, 10%; whole counts. */
function formatTick(value: number, metric: Metric): string {
  return metric === "rate"
    ? `${Number(value.toFixed(1))}%`
    : Math.round(value).toLocaleString();
}

const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

/**
 * A test's days (B8.1b, D152; Liveline since D157): one line per version in its colour (A indigo,
 * B amber, C pink, D blue) on Clearlook's canvas chart, ending in a live dot at today; the legend
 * above. Switching what's shown stretches the lines into their new shape rather than redrawing.
 * Under the pointer, a crosshair and Clearlook's card: the day, each version's value (the leader's
 * row lit), and how far ahead it is. Click rate (store clicks ÷ visitors; a day without visitors
 * is skipped), visitors or orders. The same numbers are in a table for screen readers.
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
  const [hover, setHover] = useState<number | null>(null);
  // The test's first day to now, with a little room on the left.
  const [now] = useState(() => Date.now() / 1000);
  const { dates, lines } = series(days, versions, metric);

  const chartSeries = lines.map((line) => {
    const points = line.points
      .filter((p): p is { day: Date; value: number } => p.value !== null)
      .map((p) => ({ time: seconds(p.day), value: p.value }));
    return {
      id: line.letter,
      label: versionLetter(line.letter),
      colorVar: COLOR_VAR[line.letter],
      points,
      value: points.at(-1)?.value ?? 0,
    };
  });
  const first = dates[0] ? seconds(dates[0]) : now;
  const span = Math.max(now - first, 86_400);

  // The day under the pointer: the nearest one (Clearlook snaps to its buckets).
  const pick = (time: number | null) => {
    if (time === null || dates.length === 0) return setHover(null);
    const index = Math.round((time - first) / 86_400);
    const next = Math.min(dates.length - 1, Math.max(0, index));
    setHover((current) => (current === next ? current : next));
  };

  return (
    <div className="flex flex-col gap-2.25">
      {/* Figma 1109:26050: 8 px dots, "A · TBK-17", 15 px apart, 4 px in. */}
      <ul className="flex flex-wrap items-center gap-x-3.75 gap-y-1 p-1 text-type-caption-1 text-heading-03">
        {versions.map((v) => (
          <li key={v.letter} className="flex items-center gap-1">
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", SWATCH[v.letter])}
            />
            {versionLetter(v.letter)} · {v.key}
          </li>
        ))}
      </ul>
      {dates.length === 0 ? (
        <p className="flex h-42 items-center justify-center rounded-lg text-type-caption-1 text-heading-05 ring-thin ring-stroke">
          No visitors yet.
        </p>
      ) : (
        <LiveChart
          label={`${LABEL[metric]} per day for each version`}
          className="h-42 w-full"
          series={chartSeries}
          window={span * 1.04}
          formatValue={(value) => formatTick(value, metric)}
          formatTime={(time) => format(new Date(time * 1000), "d MMM")}
          onHoverTime={pick}
          tooltip={
            hover !== null && dates[hover] ? (
              <DayCard
                day={dates[hover]}
                metric={metric}
                rows={lines.map((line) => ({
                  letter: line.letter,
                  key: versions.find((v) => v.letter === line.letter)?.key,
                  value: line.points[hover]?.value ?? null,
                }))}
              />
            ) : null
          }
        />
      )}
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

/**
 * Clearlook's tooltip card for one day (§2.2): the day and what's shown; a 32 px row per version
 * (the leader's lit); after a hairline, how far the leader is ahead.
 */
function DayCard({
  day,
  metric,
  rows,
}: {
  day: Date;
  metric: Metric;
  rows: {
    letter: SplitLetter;
    key: string | undefined;
    value: number | null;
  }[];
}) {
  const ranked = rows
    .filter((r): r is typeof r & { value: number } => r.value !== null)
    .sort((a, b) => b.value - a.value);
  const leader = ranked.length > 1 ? ranked[0] : undefined;
  const lead = leader && ranked[1] ? leader.value - ranked[1].value : null;
  return (
    <>
      <div className="flex items-center justify-between px-2 pt-1 pb-1.5">
        <span className="text-on-dark">{format(day, "EEE d MMM")}</span>
        <span className="text-on-dark/55">{LABEL[metric]}</span>
      </div>
      {rows.map((row) => {
        const top = leader?.letter === row.letter && (lead ?? 0) > 0;
        return (
          <div
            key={row.letter}
            className={cn(
              "flex h-8 items-center gap-2 rounded-sm px-2",
              top && "bg-on-dark/8",
            )}
          >
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", SWATCH[row.letter])}
            />
            <span className="min-w-0 flex-1 truncate text-on-dark/70">
              {versionLetter(row.letter)}
              {row.key ? ` · ${row.key}` : ""}
            </span>
            <span
              className={cn(
                "font-medium tabular-nums",
                top ? "text-on-dark" : "text-on-dark/80",
              )}
            >
              {formatValue(row.value, metric)}
            </span>
          </div>
        );
      })}
      {leader && lead !== null ? (
        <>
          <span aria-hidden className="mx-1 my-1 h-px bg-on-dark/10" />
          <div className="flex h-7 items-center px-2 text-on-dark/70">
            {lead > 0
              ? `${versionLetter(leader.letter)} ahead by ${
                  metric === "rate"
                    ? `${lead.toFixed(1)} pts`
                    : Math.round(lead).toLocaleString()
                }`
              : "Level"}
          </div>
        </>
      ) : null}
    </>
  );
}
