"use client";

import { useRouter } from "next/navigation";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useOptimistic,
  useState,
  useTransition,
} from "react";

import { AutoHeight } from "@/components/app/auto-height";
import { CountUp } from "@/components/app/count-up";
import { EmptyState } from "@/components/app/empty-state";
import { MetricTabs } from "@/components/app/metric-tabs";
import { PageBody } from "@/components/app/page-body";
import { PageHeader } from "@/components/app/page-header";
import { formatCost } from "@/components/app/row-meta";
import { SegmentedControl } from "@/components/app/segmented-control";
import { SkeletonStatus } from "@/components/app/skeletons";
import {
  StatusGlyph,
  type StatusGlyphKind,
} from "@/components/app/status-glyph";
import {
  SHEET_HEAD,
  SHEET_ROW,
  SHEET_SCROLL,
  SHEET_TABLE,
  Tray,
} from "@/components/app/tray";
import { ActivityGrid } from "@/components/ui/activity-grid";
import { Button } from "@/components/ui/button";
import {
  type BarColumn,
  BarChart,
  type BarSeries,
} from "@/components/ui/bar-chart";
import {
  ChartTipFoot,
  ChartTipHead,
  ChartTipRow,
} from "@/components/ui/chart-tip";
import { FunnelChart } from "@/components/ui/funnel-chart";
import { AnalyticsIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { STATUS_GROUPS } from "@/lib/pages/list";
import { LOADER_DELAY_MS, STILL_WORKING_MS } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type {
  ActivityDay,
  Analytics,
  AnalyticsPoint,
  AnalyticsRange,
  Share,
} from "@/lib/validators/analytics";

// ── Words and numbers ────────────────────────────────────────────────────────────────────────

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "12m", label: "12 months" },
];
const RANGE_LABEL: Record<AnalyticsRange, string> = {
  "30d": "30 days",
  "90d": "90 days",
  "12m": "12 months",
};
const BUCKET_LABEL = { day: "By day", week: "By week", month: "By month" };
const STATUS_LABEL = new Map(
  STATUS_GROUPS.flatMap((group) =>
    group.statuses.map((status) => [status as string, group.label] as const),
  ),
);
const SHOWN = 6;

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const WEEKDAY_DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const WEEKDAY_LONG = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  timeZone: "UTC",
});
const WHOLE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const ONE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const SHARE = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** The period on the axis and in the table: "28 Oct", "w/c 27 Oct" or "Oct 2026". */
function period(start: string, bucket: Analytics["bucket"]) {
  if (bucket === "month") return MONTH.format(utc(start));
  return bucket === "week"
    ? `w/c ${DAY.format(utc(start))}`
    : DAY.format(utc(start));
}

/** The period in a tooltip's header: "Tue 28 Oct", "Week of 27 Oct" or "October 2026". */
function periodLong(start: string, bucket: Analytics["bucket"]) {
  if (bucket === "month") return MONTH_LONG.format(utc(start));
  return bucket === "week"
    ? `Week of ${DAY.format(utc(start))}`
    : WEEKDAY_DAY.format(utc(start));
}

const count = (n: number) => WHOLE.format(Math.round(n));
const pages = (n: number) => `${count(n)} ${n === 1 ? "page" : "pages"}`;
/** Clearlook's way with counts in a tooltip: once, twice, 3 times. */
const times = (n: number) =>
  n === 1 ? "once" : n === 2 ? "twice" : `${count(n)} times`;
/** The axis: $0, $0.25, $2.50, $5, $1.2k. */
function axisMoney(value: number) {
  if (value === 0) return "$0";
  if (value >= 1000) return `$${ONE.format(value / 1000)}k`;
  if (value < 10) return `$${value.toFixed(2).replace(/\.00$/, "")}`;
  return `$${WHOLE.format(value)}`;
}
const axisCount = (value: number) =>
  Number.isInteger(value) ? count(value) : ONE.format(value);

// ── The page ─────────────────────────────────────────────────────────────────────────────────

type Metric =
  "spend" | "pages" | "average" | "published" | "edits" | "approved";

/** True once `on` has stayed true for `ms` (a loader that never flashes on a quick load). */
function useLate(on: boolean, ms: number) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setLate(true), ms);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [on, ms]);
  return on && late;
}

/**
 * /analytics (BUILD_SPEC §14; D159): the Tests page's trays (D157) with Clearlook's charts
 * (docs/reference/clearlook-study.md §2, §9.5, §9.14, §9.15).
 *
 * - The period (30 days, 90 days, 12 months) is a segmented control; it lives in the URL, the
 *   thumb moves at once and the figures count to the new period's when it arrives.
 * - The four figures are the chart's tabs (Clearlook's KPI strip), each with its change on the
 *   period before; the chart under them is bars, stacked by kind of call for spend.
 * - Where the money went (brands, templates, kinds of call) as a sheet with share bars behind the
 *   rows; from built to live as Clearlook's funnel; and the past year day by day as the People
 *   page's activity grid.
 * - Amounts are Lander staff's only (D164): everyone else sees counts (pages built, edits,
 *   approved, published), pages by brand and template, and the activity without spend.
 */
export function AnalyticsView({ data }: { data: Analytics | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [range, setRange] = useOptimistic<AnalyticsRange>(data?.range ?? "30d");
  const loading = useLate(pending, LOADER_DELAY_MS);
  const choose = (next: AnalyticsRange) =>
    startTransition(() => {
      setRange(next);
      router.push(next === "30d" ? "/analytics" : `/analytics?range=${next}`, {
        scroll: false,
      });
    });

  return (
    <>
      <PageHeader icon={AnalyticsIcon} title="Analytics" />
      <PageBody width="pages" className="reveal-children gap-6.25 py-12">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <AnalyticsTitle costs={data?.costs ?? false} />
          {data === null ? null : (
            <div className="flex items-center gap-2.5">
              {loading ? (
                <Spinner
                  label="Loading the period"
                  className="size-3.5 text-heading-05"
                />
              ) : null}
              <SegmentedControl
                label="Period"
                options={RANGES}
                value={range}
                onChange={choose}
              />
            </div>
          )}
        </div>
        {data === null ? (
          <EmptyState
            art="error"
            title="Analytics couldn’t load"
            action={
              <Button
                size="sm"
                disabled={pending}
                onClick={() => startTransition(() => router.refresh())}
              >
                {pending ? "Trying again…" : "Try again"}
              </Button>
            }
          >
            The service behind it isn’t answering. Try again in a moment.
          </EmptyState>
        ) : (
          <Loaded data={data} />
        )}
      </PageBody>
    </>
  );
}

function AnalyticsTitle({ costs }: { costs: boolean }) {
  return (
    <div className="flex flex-col gap-1.5 pr-1">
      <h1 className="font-serif text-type-title font-medium text-button-secondary-text">
        Analytics
      </h1>
      <p className="text-type-body-small leading-5 font-medium text-sub-text">
        {costs
          ? "What your workspace spent on AI, and what it built."
          : "What your workspace built, edited and published."}
      </p>
    </div>
  );
}

function Loaded({ data }: { data: Analytics }) {
  const [metric, setMetric] = useState<Metric>(data.costs ? "spend" : "pages");
  return (
    <>
      <OverviewTray data={data} metric={metric} onMetric={setMetric} />
      {/* Side by side, the two trays are as tall as each other (Clearlook's fixed card heights). */}
      <div className="grid gap-6.25 lg:grid-cols-5">
        <SpendTray data={data} className="lg:col-span-3" />
        <PagesTray data={data} className="lg:col-span-2" />
      </div>
      <ActivityTray data={data} />
    </>
  );
}

// ── The figures and the chart ────────────────────────────────────────────────────────────────

/** The change on the period before, in a raised pill: "+26%", "−12%"; nothing from zero. */
function Change({
  now,
  before,
  range,
}: {
  now: number | null;
  before: number | null | undefined;
  range: AnalyticsRange;
}) {
  if (now === null || before === null || before === undefined || before === 0)
    return null;
  const change = ((now - before) / before) * 100;
  const text =
    Math.abs(change) < 0.5
      ? "Same"
      : `${change > 0 ? "+" : "−"}${
          Math.abs(change) < 10
            ? ONE.format(Math.abs(change))
            : WHOLE.format(Math.abs(change))
        }%`;
  return (
    <span className="rounded-sm bg-surface-primary px-1.5 py-0.5 text-type-caption-2 font-medium text-heading-03 tabular-nums ring-half ring-stroke-strong ring-inset">
      <span className="sr-only">
        Compared with the {RANGE_LABEL[range]} before:{" "}
      </span>
      {text}
    </span>
  );
}

/** Spend's stack: the three kinds that spent most, then the rest as one. */
const KIND_SWATCHES = ["bg-series-a", "bg-series-d", "bg-series-b"];

function spendSeries(data: Analytics): BarSeries[] {
  // One series when there's nothing to split by (or a worker from before D159 sent no kinds a day).
  const split = data.spend_over_time.some(
    (p) => Object.keys(p.by_kind).length > 0,
  );
  if (data.by_kind.length === 0 || !split)
    return [{ id: "spend", label: "AI spend", swatch: "bg-series-a" }];
  const top = data.by_kind.slice(0, 3).map((share, i) => ({
    id: share.key,
    label: share.label,
    swatch: KIND_SWATCHES[i]!,
  }));
  return data.by_kind.length > 3
    ? [
        ...top,
        { id: "rest", label: "Everything else", swatch: "bg-heading-06" },
      ]
    : top;
}

function OverviewTray({
  data,
  metric,
  onMetric,
}: {
  data: Analytics;
  metric: Metric;
  onMetric: (metric: Metric) => void;
}) {
  const panel = useId();
  const before = data.previous;
  return (
    <Tray
      title={`The last ${RANGE_LABEL[data.range]}`}
      action={
        <span className="text-type-caption-1 text-heading-05">
          {BUCKET_LABEL[data.bucket]}
        </span>
      }
    >
      <MetricTabs<Metric>
        label="Figures"
        panelId={panel}
        value={metric}
        onChange={onMetric}
        tabs={
          data.costs
            ? costTabs(data)
            : [
                countTab(
                  "pages",
                  "Pages built",
                  data.pages_built,
                  before?.pages_built,
                  data.range,
                ),
                countTab(
                  "edits",
                  "Edits",
                  data.edits,
                  before?.edits,
                  data.range,
                ),
                countTab(
                  "approved",
                  "Approved",
                  data.pages_approved,
                  before?.pages_approved,
                  data.range,
                ),
                countTab(
                  "published",
                  "Published",
                  data.pages_published,
                  before?.pages_published,
                  data.range,
                ),
              ]
        }
      />
      <div
        id={panel}
        role="tabpanel"
        aria-labelledby={`${panel}-${metric}`}
        className="px-4 pt-4 pb-3.5"
      >
        <MetricChart key={data.range} data={data} metric={metric} />
      </div>
    </Tray>
  );
}

/** A figure that's a count, with its change on the period before. */
function countTab(
  id: Metric,
  label: string,
  now: number,
  before: number | undefined,
  range: AnalyticsRange,
) {
  return {
    id,
    label,
    value: <CountUp value={now} format={count} />,
    change: <Change now={now} before={before} range={range} />,
  };
}

/** Lander staff's figures (D164): spend, pages, the average cost and publishes. */
function costTabs(data: Analytics) {
  const before = data.previous;
  return [
    {
      id: "spend" as const,
      label: "AI spend",
      value: <CountUp value={data.spend_usd} format={formatCost} />,
      change: (
        <Change
          now={data.spend_usd}
          before={before?.spend_usd}
          range={data.range}
        />
      ),
    },
    countTab(
      "pages",
      "Pages built",
      data.pages_built,
      before?.pages_built,
      data.range,
    ),
    {
      id: "average" as const,
      label: "Average cost per page",
      value:
        data.average_page_cost_usd === null ? (
          "—"
        ) : (
          <CountUp value={data.average_page_cost_usd} format={formatCost} />
        ),
      change: (
        <Change
          now={data.average_page_cost_usd}
          before={before?.average_page_cost_usd}
          range={data.range}
        />
      ),
    },
    countTab(
      "published",
      "Published",
      data.pages_published,
      before?.pages_published,
      data.range,
    ),
  ];
}

/** Each count's value in a period's bar, and over the whole period. */
const COUNTED = {
  pages: {
    point: (p: AnalyticsPoint) => p.pages_built,
    all: (d: Analytics) => d.pages_built,
  },
  edits: {
    point: (p: AnalyticsPoint) => p.edits,
    all: (d: Analytics) => d.edits,
  },
  approved: {
    point: (p: AnalyticsPoint) => p.pages_approved,
    all: (d: Analytics) => d.pages_approved,
  },
  published: {
    point: (p: AnalyticsPoint) => p.pages_published,
    all: (d: Analytics) => d.pages_published,
  },
};

function MetricChart({ data, metric }: { data: Analytics; metric: Metric }) {
  const points = data.spend_over_time;
  const n = Math.max(1, points.length);
  const series: BarSeries[] =
    metric === "spend"
      ? spendSeries(data)
      : [{ id: metric, label: metric, swatch: "bg-series-a" }];
  const column = (p: AnalyticsPoint): BarColumn => {
    const key = p.start;
    const label = period(p.start, data.bucket);
    if (metric === "spend") {
      const values: Record<string, number> = {};
      let shown = 0;
      for (const s of series) {
        if (s.id === "rest" || s.id === "spend") continue;
        values[s.id] = p.by_kind[s.id] ?? 0;
        shown += values[s.id]!;
      }
      if (series.some((s) => s.id === "rest"))
        values.rest = Math.max(0, p.spend_usd - shown);
      if (series[0]?.id === "spend") values.spend = p.spend_usd;
      return { key, label, values, total: p.spend_usd };
    }
    const total =
      metric === "average" ? p.average_page_cost_usd : COUNTED[metric].point(p);
    return { key, label, values: { [metric]: total ?? 0 }, total };
  };
  const columns = points.map(column);
  const money = metric === "spend" || metric === "average";
  const average =
    metric === "spend"
      ? data.spend_usd / n
      : metric === "average"
        ? data.average_page_cost_usd
        : COUNTED[metric].all(data) / n;
  const word = {
    spend: "AI spend",
    pages: "Pages built",
    average: "Average cost per page",
    published: "Published",
    edits: "Edits",
    approved: "Approved",
  }[metric];
  const spentBy = new Map(data.by_kind.map((s) => [s.key, s.spend_usd]));

  return (
    <BarChart
      columns={columns}
      series={series}
      label={`${word}, ${BUCKET_LABEL[data.bucket].toLowerCase()}`}
      valueLabel={word}
      formatValue={money ? formatCost : count}
      formatAxis={money ? axisMoney : axisCount}
      whole={!money}
      average={average}
      legendValue={(s) =>
        formatCost(
          s.id === "rest"
            ? data.by_kind.slice(3).reduce((sum, k) => sum + k.spend_usd, 0)
            : (spentBy.get(s.id) ?? data.spend_usd),
        )
      }
      describe={(i) => {
        const p = points[i]!;
        const c = columns[i]!;
        const value =
          c.total === null
            ? "no pages"
            : metric === "pages"
              ? `${pages(c.total)} built`
              : metric === "published"
                ? `${count(c.total)} published`
                : metric === "approved"
                  ? `${count(c.total)} approved`
                  : metric === "edits"
                    ? `${count(c.total)} ${c.total === 1 ? "edit" : "edits"}`
                    : formatCost(c.total);
        return `${period(p.start, data.bucket)}: ${value}`;
      }}
      renderTip={(i) => (
        <MetricTip
          point={points[i]!}
          metric={metric}
          series={series}
          column={columns[i]!}
          data={data}
        />
      )}
      empty={EMPTY[metric]}
    />
  );
}

const EMPTY: Record<Metric, { title: string; text: string }> = {
  spend: {
    title: "Nothing spent in this period",
    text: "Build a page and its AI costs show here.",
  },
  pages: {
    title: "No pages built in this period",
    text: "Pick a longer period, or build a page.",
  },
  average: {
    title: "No pages built in this period",
    text: "Pick a longer period, or build a page.",
  },
  published: {
    title: "No pages built in this period",
    text: "Pick a longer period, or build a page.",
  },
  approved: {
    title: "No pages built in this period",
    text: "Pick a longer period, or build a page.",
  },
  edits: {
    title: "No edits in this period",
    text: "Edits to any page, by you or Buddy, show here.",
  },
};

function MetricTip({
  point,
  metric,
  series,
  column,
  data,
}: {
  point: AnalyticsPoint;
  metric: Metric;
  series: BarSeries[];
  column: BarColumn;
  data: Analytics;
}) {
  const head = periodLong(point.start, data.bucket);
  if (metric === "spend") {
    const rows = series.filter((s) => (column.values[s.id] ?? 0) > 0);
    return (
      <>
        <ChartTipHead title={head} note="AI spend" />
        {rows.length === 0 ? (
          <ChartTipRow label="Nothing spent" value="$0" />
        ) : series.length === 1 ? null : (
          rows.map((s) => (
            <ChartTipRow
              key={s.id}
              swatch={s.swatch}
              label={s.label}
              value={formatCost(column.values[s.id] ?? 0)}
            />
          ))
        )}
        <ChartTipFoot>
          <span className="flex-1">
            Total
            {point.pages_built > 0
              ? ` · ${pages(point.pages_built)} built`
              : ""}
          </span>
          <span className="font-medium text-on-dark tabular-nums">
            {formatCost(point.spend_usd)}
          </span>
        </ChartTipFoot>
      </>
    );
  }
  if (metric === "average") {
    const period = data.average_page_cost_usd;
    const value = point.average_page_cost_usd;
    const diff =
      value !== null && period ? ((value - period) / period) * 100 : null;
    return (
      <>
        <ChartTipHead title={head} note="Average cost" />
        <ChartTipRow
          swatch="bg-series-a"
          label="Per page"
          value={value === null ? "—" : formatCost(value)}
          lit
        />
        <ChartTipRow
          label="Pages that cost anything"
          value={count(point.pages_built)}
        />
        {diff !== null ? (
          <ChartTipFoot>
            {Math.abs(diff) < 0.5
              ? "The same as the period’s average"
              : `${WHOLE.format(Math.abs(diff))}% ${
                  diff > 0 ? "above" : "below"
                } the period’s average`}
          </ChartTipFoot>
        ) : null}
      </>
    );
  }
  if (metric === "edits") {
    return (
      <>
        <ChartTipHead title={head} note="Edits" />
        <ChartTipRow
          swatch="bg-series-a"
          label="Edits"
          value={count(point.edits)}
          lit
        />
        <ChartTipRow label="Pages built" value={count(point.pages_built)} />
      </>
    );
  }
  const built = point.pages_built;
  const approved = point.pages_approved;
  const published = point.pages_published;
  const foot =
    metric === "published"
      ? `${WHOLE.format((published / built) * 100)}% of them went live`
      : metric === "approved"
        ? `${WHOLE.format((approved / built) * 100)}% of them approved`
        : !data.costs
          ? null
          : point.average_page_cost_usd !== null
            ? `${formatCost(point.average_page_cost_usd)} a page on average`
            : "None cost anything";
  return (
    <>
      <ChartTipHead
        title={head}
        note={
          metric === "pages"
            ? "Pages built"
            : metric === "approved"
              ? "Approved"
              : "Published"
        }
      />
      <ChartTipRow
        swatch={metric === "pages" ? "bg-series-a" : undefined}
        label="Built"
        value={count(built)}
        lit={metric === "pages"}
      />
      {data.costs ? null : (
        <ChartTipRow
          swatch={metric === "approved" ? "bg-series-a" : undefined}
          label="Approved now"
          value={count(approved)}
          lit={metric === "approved"}
        />
      )}
      <ChartTipRow
        swatch={metric === "published" ? "bg-series-a" : undefined}
        label="Published now"
        value={count(published)}
        lit={metric === "published"}
      />
      {built > 0 && foot ? <ChartTipFoot>{foot}</ChartTipFoot> : null}
    </>
  );
}

// ── Where the money went ─────────────────────────────────────────────────────────────────────

type View = "brand" | "template" | "kind";
const VIEWS: {
  id: View;
  label: string;
  heading: string;
  count: string;
  noun: string;
}[] = [
  {
    id: "brand",
    label: "Brands",
    heading: "Brand",
    count: "Pages",
    noun: "brand",
  },
  {
    id: "template",
    label: "Templates",
    heading: "Template",
    count: "Pages",
    noun: "template",
  },
  {
    id: "kind",
    label: "Kinds of call",
    heading: "Kind of call",
    count: "Calls",
    noun: "kind",
  },
];

/** Customers' split (D164): pages by brand and template, no kinds of call. */
const COUNT_VIEWS = VIEWS.filter((v) => v.id !== "kind");

/** Past six slices, the five largest stay and the rest fold into Other (n). */
function fold(shares: Share[]): Share[] {
  if (shares.length <= SHOWN) return shares;
  const rest = shares.slice(SHOWN - 1);
  return [
    ...shares.slice(0, SHOWN - 1),
    {
      key: "other",
      label: `Other (${rest.length})`,
      spend_usd: rest.reduce((sum, s) => sum + s.spend_usd, 0),
      count: rest.reduce((sum, s) => sum + s.count, 0),
    },
  ];
}

/**
 * Clearlook's header tabs ("Found you / Closed the sale"): words only, the chosen one in
 * Heading-01, the others quieter; the colour changes in 120 ms.
 */
function HeaderTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  panelId,
}: {
  label: string;
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  panelId: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex items-center gap-3">
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${panelId}-${tab.id}`}
          aria-selected={tab.id === value}
          aria-controls={panelId}
          tabIndex={tab.id === value ? 0 : -1}
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => {
            const step =
              event.key === "ArrowRight"
                ? 1
                : event.key === "ArrowLeft"
                  ? -1
                  : 0;
            if (!step) return;
            event.preventDefault();
            const next = tabs[(index + step + tabs.length) % tabs.length]!;
            onChange(next.id);
            const button =
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(
                `[id="${panelId}-${next.id}"]`,
              );
            button?.focus();
          }}
          className={cn(
            "rounded-xsm text-type-body-small leading-5 font-medium whitespace-nowrap transition-colors duration-120 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring",
            tab.id === value
              ? "text-heading-01"
              : "text-heading-05 hover:text-heading-02",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

function SpendTray({
  data,
  className,
}: {
  data: Analytics;
  className?: string;
}) {
  const costs = data.costs;
  const [view, setView] = useState<View>("brand");
  const panel = useId();
  const views = costs ? VIEWS : COUNT_VIEWS;
  const chosen = views.find((v) => v.id === view) ?? views[0]!;
  const shares =
    chosen.id === "brand"
      ? data.by_brand
      : chosen.id === "template"
        ? data.by_template
        : data.by_kind;
  const rows = fold(shares);
  // Staff weigh the slices by spend; everyone else by pages (D164).
  const measure = (s: Share) => (costs ? s.spend_usd : s.count);
  const total = shares.reduce((sum, s) => sum + measure(s), 0);
  const most = Math.max(0, ...rows.map(measure));
  return (
    <Tray
      title={costs ? "Where the money went" : "What was built"}
      className={className}
      sheetClassName="flex flex-1 flex-col"
      action={
        <HeaderTabs
          label="Split by"
          tabs={views}
          value={view}
          onChange={setView}
          panelId={panel}
        />
      }
    >
      <AutoHeight>
        <div
          key={view}
          id={panel}
          role="tabpanel"
          aria-labelledby={`${panel}-${view}`}
          className="animate-tray-fade-in"
        >
          {rows.length === 0 ? (
            <EmptyState
              art="chart"
              size="inline"
              title={
                costs
                  ? "No spend in this period"
                  : "No pages built in this period"
              }
            >
              {costs
                ? "Build a page and its AI costs show here, by brand, template and kind of call."
                : "Build a page and it shows here, by brand and template."}
            </EmptyState>
          ) : (
            <div className={SHEET_SCROLL}>
              <div
                role="table"
                aria-label={`${costs ? "Spend" : "Pages"} by ${chosen.heading.toLowerCase()}`}
                className={cn(SHEET_TABLE, "min-w-90")}
                style={{ "--cols": costs ? 3 : 2 } as CSSProperties}
              >
                <div role="row" className={SHEET_HEAD}>
                  <span role="columnheader">{chosen.heading}</span>
                  <span role="columnheader" className="text-right">
                    {chosen.count}
                  </span>
                  {costs ? (
                    <span role="columnheader" className="text-right">
                      Spend
                    </span>
                  ) : null}
                  <span role="columnheader" className="text-right">
                    Share
                  </span>
                </div>
                {rows.map((row) => (
                  <div
                    key={row.key}
                    role="row"
                    className={cn(
                      SHEET_ROW,
                      "relative transition-colors duration-120 ease-out hover:bg-foreground-01",
                    )}
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-1 left-1 rounded-icon bg-foreground-02 transition-all duration-200 ease-out motion-reduce:transition-none"
                      style={{
                        width: `calc((100% - 0.5rem) * ${most > 0 ? measure(row) / most : 0})`,
                      }}
                    />
                    <span
                      role="rowheader"
                      className="relative min-w-0 truncate pl-1 text-heading-02"
                    >
                      {row.label}
                    </span>
                    <span role="cell" className="relative text-right">
                      {count(row.count)}
                    </span>
                    {costs ? (
                      <span role="cell" className="relative text-right">
                        {formatCost(row.spend_usd)}
                      </span>
                    ) : null}
                    <span role="cell" className="relative flex justify-end">
                      <span className="rounded-sm bg-surface-primary px-1.5 py-0.5 text-type-caption-2 text-heading-03 ring-half ring-stroke-strong ring-inset">
                        {total > 0
                          ? `${SHARE.format((measure(row) / total) * 100)}%`
                          : "—"}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </AutoHeight>
      {rows.length > 0 ? (
        // Clearlook's pager line, at the foot of the card: how many, and the whole.
        <div className="mt-auto flex h-9 items-center justify-between gap-3 px-3 text-type-caption-1 text-heading-05 divider-t-half">
          <span>
            {count(shares.length)} {chosen.noun}
            {shares.length === 1 ? "" : "s"}
          </span>
          <span className="tabular-nums">
            Total{" "}
            <span className="font-medium text-heading-02">
              {costs ? formatCost(total) : pages(total)}
            </span>
          </span>
        </div>
      ) : null}
    </Tray>
  );
}

// ── From built to live ───────────────────────────────────────────────────────────────────────

const WAITING: { status: string; glyph: StatusGlyphKind }[] = [
  { status: "needs_review", glyph: "needs_review" },
  { status: "building", glyph: "building" },
  { status: "queued", glyph: "building" },
  { status: "failed", glyph: "failed" },
];

function PagesTray({
  data,
  className,
}: {
  data: Analytics;
  className?: string;
}) {
  const by = new Map(data.pages_by_status.map((s) => [s.status, s.count]));
  const built = data.pages_built;
  const published = by.get("published") ?? 0;
  const approved = (by.get("approved") ?? 0) + published;
  const rate = built > 0 ? (published / built) * 100 : 0;
  const waiting = WAITING.map((w) => ({ ...w, count: by.get(w.status) ?? 0 }))
    .filter((w) => w.count > 0)
    // Building and queued read as one.
    .reduce<{ status: string; glyph: StatusGlyphKind; count: number }[]>(
      (rows, w) => {
        const same = rows.find((r) => r.glyph === w.glyph);
        if (same) same.count += w.count;
        else rows.push({ ...w });
        return rows;
      },
      [],
    );
  return (
    <Tray
      title="From built to live"
      className={className}
      sheetClassName="flex-1"
    >
      {built === 0 ? (
        <EmptyState
          art="pages"
          size="inline"
          title="No pages built in this period"
        >
          Pages you build show here as they’re approved and published.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-col gap-5 px-4 pt-3.5 pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-type-title leading-9 font-medium tracking-tight text-heading-01 tabular-nums">
                  <CountUp value={rate} format={(v) => `${WHOLE.format(v)}%`} />
                </span>
                <span className="text-type-caption-1 text-heading-05">
                  of the pages built went live
                </span>
              </div>
              <span className="pt-1 text-type-caption-1 text-heading-05">
                Built to published
              </span>
            </div>
            <FunnelChart
              steps={[
                {
                  id: "built",
                  label: "Built",
                  value: built,
                  swatch: "bg-series-a",
                  shown: <CountUp value={built} format={count} />,
                },
                {
                  id: "approved",
                  label: "Approved",
                  value: approved,
                  swatch: "bg-series-d",
                  shown: <CountUp value={approved} format={count} />,
                },
                {
                  id: "published",
                  label: "Published",
                  value: published,
                  swatch: "bg-spot-500-green",
                  shown: <CountUp value={published} format={count} />,
                },
              ]}
            />
            {waiting.length > 0 ? (
              <ul aria-label="Not live yet" className="flex flex-wrap gap-2">
                {waiting.map((w) => (
                  <li
                    key={w.glyph}
                    className="flex h-7 items-center gap-1.5 rounded-lg bg-surface-primary pr-2.5 pl-2 text-type-caption-1 font-medium text-heading-02 ring-half ring-stroke-strong ring-inset"
                  >
                    <StatusGlyph status={w.glyph} />
                    {STATUS_LABEL.get(w.status) ?? w.status}
                    <span className="text-heading-05 tabular-nums">
                      {count(w.count)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </>
      )}
    </Tray>
  );
}

// ── The past year, day by day ────────────────────────────────────────────────────────────────

const things = (d: ActivityDay) =>
  d.built + d.edited + d.approved + d.published;

function ActivityTray({ data }: { data: Analytics }) {
  const days = data.activity;
  if (days.length === 0) {
    return (
      <Tray title="Activity">
        <EmptyState
          art="chart"
          size="inline"
          title="Nothing yet in the past year"
        >
          Each day you build, edit, approve or publish a page shows here.
        </EmptyState>
      </Tray>
    );
  }
  const today = days[days.length - 1]!.day;
  const started = data.started;
  const total = days.reduce((sum, d) => sum + things(d), 0);
  const active = days.filter((d) => things(d) > 0).length;
  const byWeekday = Array.from({ length: 7 }, (_, w) =>
    days.reduce((sum, d, i) => sum + (i % 7 === w ? things(d) : 0), 0),
  );
  const busiest = byWeekday.indexOf(Math.max(...byWeekday));
  const weekday = WEEKDAY_LONG.format(utc(days[busiest]!.day));
  const sums = {
    built: days.reduce((s, d) => s + d.built, 0),
    edited: days.reduce((s, d) => s + d.edited, 0),
    approved: days.reduce((s, d) => s + d.approved, 0),
    published: days.reduce((s, d) => s + d.published, 0),
    spend: days.reduce((s, d) => s + d.spend_usd, 0),
  };
  const lines = (d: ActivityDay) =>
    [
      d.built ? `${pages(d.built)} built` : null,
      d.edited ? `edited ${times(d.edited)}` : null,
      d.approved ? `${count(d.approved)} approved` : null,
      d.published ? `published ${times(d.published)}` : null,
      d.spend_usd > 0 ? `${formatCost(d.spend_usd)} on AI` : null,
    ].filter(Boolean);

  return (
    <Tray title="Activity" action={<Legend />}>
      <div className="flex flex-col gap-4 px-4 pt-3.5 pb-4">
        <p className="text-type-body-small leading-5 font-medium text-heading-01">
          {total === 0 ? (
            "Nothing yet in the past year"
          ) : (
            <>
              {count(total)} {total === 1 ? "thing" : "things"} done on{" "}
              {count(active)} {active === 1 ? "day" : "days"}
              <span className="text-heading-05">
                , mostly on {weekday}s, in the past year
              </span>
            </>
          )}
        </p>
        <ActivityGrid
          label="Activity in the past year"
          today={today}
          days={days.map((d) => ({
            day: d.day,
            value: things(d),
            before: started !== null && d.day < started,
          }))}
          describe={(i) => {
            const d = days[i]!;
            const said = lines(d);
            return `${WEEKDAY_DAY.format(utc(d.day))}: ${
              said.length ? said.join(", ") : "nothing"
            }`;
          }}
          renderTip={(i) => {
            const d = days[i]!;
            const rows: [string, number][] = [
              ["Pages built", d.built],
              ["Edits", d.edited],
              ["Approved", d.approved],
              ["Published", d.published],
            ];
            const shown = rows.filter(([, n]) => n > 0);
            return (
              <>
                <ChartTipHead
                  title={WEEKDAY_DAY.format(utc(d.day))}
                  note={
                    d.day === today
                      ? "Today"
                      : started !== null && d.day < started
                        ? "Before the workspace"
                        : undefined
                  }
                />
                {shown.length === 0 ? (
                  <ChartTipRow label="Nothing happened" value="" />
                ) : (
                  shown.map(([name, n]) => (
                    <ChartTipRow key={name} label={name} value={count(n)} />
                  ))
                )}
                {d.spend_usd > 0 ? (
                  <ChartTipFoot>
                    <span className="flex-1">Spent on AI</span>
                    <span className="font-medium text-on-dark tabular-nums">
                      {formatCost(d.spend_usd)}
                    </span>
                  </ChartTipFoot>
                ) : null}
              </>
            );
          }}
        />
        <ul aria-label="In the past year" className="flex flex-wrap gap-2">
          <Chip label="Pages built" value={count(sums.built)} />
          <Chip label="Edits" value={count(sums.edited)} />
          <Chip label="Approved" value={count(sums.approved)} />
          <Chip label="Published" value={count(sums.published)} />
          {data.costs ? (
            <Chip label="Spent on AI" value={formatCost(sums.spend)} />
          ) : null}
        </ul>
      </div>
    </Tray>
  );
}

/** Less ▢▢▢▢▢ More, as the grid's steps. */
function Legend() {
  return (
    <span
      aria-hidden
      className="flex items-center gap-1.5 text-type-caption-1 text-heading-05"
    >
      Less
      <span className="flex gap-0.75">
        <span className="size-2.5 rounded-xxs bg-foreground-02 ring-half ring-stroke-strong ring-inset" />
        <span className="size-2.5 rounded-xxs bg-series-a/25" />
        <span className="size-2.5 rounded-xxs bg-series-a/45" />
        <span className="size-2.5 rounded-xxs bg-series-a/70" />
        <span className="size-2.5 rounded-xxs bg-series-a" />
      </span>
      More
    </span>
  );
}

function Chip({ label, value }: { label: string; value: ReactNode }) {
  return (
    <li className="flex h-7 items-center gap-1.5 rounded-lg bg-surface-primary px-2.5 text-type-caption-1 font-medium text-heading-02 ring-half ring-stroke-strong ring-inset">
      {label}
      <span className="text-heading-05 tabular-nums">{value}</span>
    </li>
  );
}

// ── Loading ──────────────────────────────────────────────────────────────────────────────────

/**
 * Analytics while it loads (Clearlook §6): nothing for the first 180 ms, then the trays' frames
 * with their names as customers see them (D164; staff's differ only in words), `·` for each figure over the dotted rules and an empty chart, all at their
 * loaded heights (measured in the browser: tabs 90 px, the chart 294, the middle trays 396, the
 * activity grid 305), so nothing jumps when the data lands; after 4 s, a line that it's still loading.
 */
export function AnalyticsViewSkeleton() {
  const [shown, setShown] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const show = window.setTimeout(() => setShown(true), LOADER_DELAY_MS);
    const late = window.setTimeout(() => setSlow(true), STILL_WORKING_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(late);
    };
  }, []);
  return (
    <>
      <PageHeader icon={AnalyticsIcon} title="Analytics" />
      <PageBody width="pages" className="gap-6.25 py-12">
        <SkeletonStatus label="Loading analytics" />
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <AnalyticsTitle costs={false} />
        </div>
        {shown ? (
          <div
            aria-hidden
            className="flex animate-tray-fade-in flex-col gap-6.25"
          >
            <Tray title="The last 30 days">
              <div className="grid grid-cols-2 md:grid-cols-4">
                {["Pages built", "Edits", "Approved", "Published"].map(
                  (name) => (
                    <div
                      key={name}
                      className="relative flex flex-col gap-1 px-4 pt-3.5 pb-4"
                    >
                      <span className="flex items-center gap-1.5 text-type-body-small leading-5 font-medium text-heading-05">
                        <span className="size-1.5" />
                        {name}
                      </span>
                      <span className="text-type-title leading-9 font-medium text-heading-06">
                        ·
                      </span>
                      <span className="absolute inset-x-0 bottom-0 h-0.5 rule-dotted" />
                    </div>
                  ),
                )}
              </div>
              <div className="flex flex-col gap-3 px-4 pt-4 pb-3.5">
                <span className="h-4.5" />
                <div className="relative h-52">
                  {[0.25, 0.5, 0.75, 1].map((at) => (
                    <span
                      key={at}
                      className="absolute inset-x-0 h-0.5 translate-y-1/2 rule-dotted"
                      style={{ bottom: `${at * 100}%` }}
                    />
                  ))}
                  <span className="absolute inset-x-0 bottom-0 h-px bg-stroke-strong" />
                  {slow ? (
                    <span className="absolute inset-0 flex items-center justify-center text-type-caption-1 font-medium text-heading-05">
                      Still loading analytics…
                    </span>
                  ) : null}
                </div>
                <span className="h-3.5" />
              </div>
            </Tray>
            <div className="grid gap-6.25 lg:grid-cols-5">
              <Tray title="What was built" className="lg:col-span-3">
                <div className="h-89.5" />
              </Tray>
              <Tray title="From built to live" className="lg:col-span-2">
                <div className="h-89.5" />
              </Tray>
            </div>
            <Tray title="Activity">
              <div className="h-66.75" />
            </Tray>
          </div>
        ) : null}
      </PageBody>
    </>
  );
}
