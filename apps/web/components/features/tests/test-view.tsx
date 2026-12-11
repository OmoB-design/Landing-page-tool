"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNowStrict } from "date-fns";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ComponentProps,
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import { z } from "zod";

import { CountUp } from "@/components/app/count-up";
import { EmptyState } from "@/components/app/empty-state";
import { JobSteps } from "@/components/app/job-steps";
import { LIST_BAND, LIST_TRAY } from "@/components/app/list-classes";
import { PageBody } from "@/components/app/page-body";
import { PageHeader } from "@/components/app/page-header";
import { SegmentedControl } from "@/components/app/segmented-control";
import {
  SkeletonButton,
  SkeletonMark,
  SkeletonStatus,
  SkeletonText,
} from "@/components/app/skeletons";
import { toast } from "@/components/app/toaster";
import {
  SHEET_HEAD,
  SHEET_ROW,
  SHEET_SCROLL,
  SHEET_TABLE,
  Tray,
} from "@/components/app/tray";
import { Button } from "@/components/ui/button";
import {
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  SplitTestIcon,
} from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { MorphText } from "@/components/ui/text-morph";
import { ApiError, apiFetch } from "@/lib/api/client";
import type { StepDefinition } from "@/lib/jobs/steps";
import { LOADER_DELAY_MS, STILL_WORKING_MS } from "@/lib/motion";
import { useFollowedJob } from "@/lib/queries/jobs";
import { verdictLine, versionLetter } from "@/lib/tests/verdict";
import { cn } from "@/lib/utils";
import {
  type SplitLetter,
  type SplitStatus,
  type SplitTestState,
  type SplitVersion,
  splitTestStateSchema,
} from "@/lib/validators/split-test";

import {
  CancelButton,
  LIST,
  OfferCard,
  OfferModal,
  tile,
} from "../offers/offer-modal";

import { DailyChart, type Metric } from "./daily-chart";

/** The deploy job's steps (`split_test_deploy`). */
const DEPLOY_STEPS: StepDefinition[] = [
  { id: "pack", label: "Pack the brand’s pages" },
  { id: "deploy", label: "Deploy the brand’s site on Vercel" },
  { id: "ready", label: "Vercel finishes the deployment" },
  { id: "check", label: "Open the test’s link" },
];

const STATUS_WORDS: Record<SplitStatus, string> = {
  starting: "Starting",
  running: "Running",
  ending: "Ending",
  ended: "Ended",
  failed: "Didn’t start",
};

const testKey = (id: string) => ["split-test", id] as const;

/** While the site is being deployed, often; while counting, every 30 s; otherwise not. */
function pollEvery(status: SplitStatus | undefined): number | false {
  if (status === "starting" || status === "ending") return 2000;
  if (status === "running") return 30_000;
  return false;
}

const letter = versionLetter;
const TESTS = { label: "Tests", href: "/tests" };

function rate(version: SplitVersion): string {
  if (version.visitors === 0) return "—";
  return `${((version.clickers / version.visitors) * 100).toFixed(1)}%`;
}

const chance = (version: SplitVersion) =>
  version.chance_best === null
    ? "—"
    : `${Math.round(version.chance_best * 100)}%`;

const whole = (value: number) => Math.round(value).toLocaleString();
const percent1 = (value: number) => `${value.toFixed(1)}%`;
const percent0 = (value: number) => `${Math.round(value)}%`;

/** A sheet table's column count (`grid-sheet` reads it). */
const cols = (count: number) => ({ "--cols": count }) as CSSProperties;

/**
 * A split test (B8.1a, D151; B8.1b, D152): who's ahead (one line), its link (to copy into
 * ads), its versions (visitors who came through the link, views, store clicks, click rate and
 * chance to be best), their days, and End test (everyone sees the chosen version from then on).
 * While the brand's site is being deployed (starting, ending) the deploy's steps show; a test
 * that didn't start says why, with Try again and Delete. Copy kept short: the design comes later
 * (owner, 2026-12-01).
 */
export function TestView({ testId }: { testId: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const query = useQuery({
    queryKey: testKey(testId),
    queryFn: () => apiFetch(`/api/split-tests/${testId}`, splitTestStateSchema),
    refetchInterval: (q) => pollEvery(q.state.data?.status),
  });
  const test = query.data;
  const deploying = test?.status === "starting" || test?.status === "ending";
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: testKey(testId) });
  const followed = useFollowedJob(deploying ? (test?.job_id ?? null) : null, {
    succeeded: refresh,
    failed: refresh,
  });
  const [ending, setEnding] = useState(false);
  const [busy, setBusy] = useState(false);

  const act = async (run: () => Promise<void>) => {
    setBusy(true);
    try {
      await run();
    } catch (failure) {
      toast.error(
        failure instanceof Error ? failure.message : "Something went wrong.",
      );
    } finally {
      setBusy(false);
    }
  };
  const retry = () =>
    act(async () => {
      const next = await apiFetch(
        `/api/split-tests/${testId}/retry`,
        splitTestStateSchema,
        { method: "POST" },
      );
      queryClient.setQueryData(testKey(testId), next);
    });
  const remove = () =>
    act(async () => {
      await apiFetch(`/api/split-tests/${testId}`, z.null(), {
        method: "DELETE",
      });
      toast.success("Test deleted");
      router.push("/tests");
    });

  if (query.isError && !test) {
    // An unknown test reads as not found; anything else as an error with Try again (D170).
    const gone =
      query.error instanceof ApiError &&
      [400, 404, 422].includes(query.error.status);
    return (
      <div className="flex h-full flex-col">
        <PageHeader title="Split test" crumb={TESTS} />
        {gone ? (
          <EmptyState
            art="notfound"
            title="This test isn’t here"
            action={
              <Button asChild size="sm">
                <Link href="/tests">Go to Tests</Link>
              </Button>
            }
          >
            It may have been deleted, or the link may be wrong.
          </EmptyState>
        ) : (
          <EmptyState
            art="error"
            title="The test couldn’t load"
            action={
              <Button
                size="sm"
                disabled={query.isFetching}
                onClick={() => void query.refetch()}
              >
                Try again
              </Button>
            }
          >
            The service behind it isn’t answering. Try again in a moment.
          </EmptyState>
        )}
      </div>
    );
  }
  if (!test) return <TestViewSkeleton />;

  return (
    <>
      <PageHeader
        title={`${test.key} · ${test.name}`}
        crumb={TESTS}
        status={<StatusPill status={test.status} />}
        actions={
          test.status === "running" ? (
            <Button
              variant="outline"
              size="compact"
              onClick={() => setEnding(true)}
              className="px-3"
            >
              End test
            </Button>
          ) : test.status === "failed" ? (
            <span className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="compact"
                disabled={busy}
                onClick={() => void remove()}
                className="px-3"
              >
                Delete
              </Button>
              <Button
                size="compact"
                disabled={busy}
                onClick={() => void retry()}
                className="px-3"
              >
                {busy ? <Spinner className="size-3.5" /> : null}
                Try again
              </Button>
            </span>
          ) : null
        }
      />
      <PageBody width="pages" className="reveal-children gap-6.25">
        <ResultSection test={test} />
        <LinkSection test={test} job={followed.job ?? null} />
        <VersionsSection test={test} />
        {test.status !== "failed" && test.status !== "starting" ? (
          <PurchasesSection test={test} onChecked={refresh} />
        ) : null}
        {test.status !== "failed" && test.status !== "starting" ? (
          <DaysSection test={test} />
        ) : null}
        <p className="text-type-caption-1 text-heading-05">
          Only visitors who came through the link count. A click to the store
          counts once per visitor.
        </p>
      </PageBody>
      <EndTestDialog
        open={ending}
        onOpenChange={setEnding}
        test={test}
        onEnded={(next) => queryClient.setQueryData(testKey(testId), next)}
      />
    </>
  );
}

function StatusPill({ status }: { status: SplitStatus }) {
  const moving = status === "starting" || status === "ending";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1 rounded-sm px-1.5 text-type-caption-1 whitespace-nowrap ring-thin ring-stroke",
        status === "failed" ? "text-text-danger" : "text-heading-03",
      )}
    >
      {moving ? <Spinner className="size-3" /> : null}
      {STATUS_WORDS[status]}
    </span>
  );
}

/**
 * Who's ahead (D152), or how it ended: a list tray with the Result band (owner's Figma,
 * Tests/Running - winning 1109:26059), the line in 14 px and what it's judged on under it.
 */
function ResultSection({ test }: { test: SplitTestState }) {
  const id = useId();
  const winner = test.versions.find((v) => v.letter === test.winner_letter);
  const line =
    test.status === "running"
      ? verdictLine(test.verdict)
      : test.status === "ended" && winner
        ? `Ended ${test.ended_at ? format(new Date(test.ended_at), "d MMM yyyy") : ""}. Everyone who opens the link now sees ${winner.key} (${letter(winner.letter)}).`
        : null;
  if (!line) return null;
  return (
    <section
      aria-labelledby={id}
      className={cn(LIST_TRAY, "flex flex-col gap-2")}
    >
      <h2 id={id} className={LIST_BAND}>
        Result
      </h2>
      <div className="flex flex-col gap-2 px-4 pt-0.5">
        <p className="text-type-body-large leading-5 font-medium text-heading-01">
          {line}
        </p>
        {test.status === "running" ? (
          <p className="text-type-caption-1 text-heading-05">
            {basisLine(test)} Chance to win: how likely each page is to get the
            most{" "}
            {test.verdict.basis === "purchases" ? "purchases" : "store clicks"},
            given the visitors so far.
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** What the verdict judges (D153): purchases from 10 traced orders, store clicks before. */
function basisLine(test: SplitTestState): string {
  const orders = test.versions.reduce((sum, v) => sum + v.orders, 0);
  if (test.verdict.basis === "purchases")
    return `Judged on purchases (${orders} orders).`;
  if (test.purchases.counting)
    return `Judged on store clicks until 10 orders are traced (${orders} so far).`;
  return "Judged on store clicks.";
}

function DaysSection({ test }: { test: SplitTestState }) {
  const id = useId();
  const [metric, setMetric] = useState<Metric>("rate");
  const options: { id: Metric; label: string }[] = [
    { id: "rate", label: "Click rate" },
    { id: "visitors", label: "Visitors" },
    ...(test.purchases.counting
      ? [{ id: "orders" as const, label: "Orders" }]
      : []),
  ];
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2
          id={id}
          className="text-type-body-small font-medium text-heading-01"
        >
          By day
        </h2>
        <SegmentedControl
          label="Show"
          options={options}
          value={metric}
          onChange={setMetric}
        />
      </div>
      <DailyChart days={test.days} versions={test.versions} metric={metric} />
    </section>
  );
}

/**
 * Purchases (B8.2, D153): each version's orders from the brand's Shopify store, their revenue,
 * the conversion (orders ÷ visitors) and revenue per visitor; when the store was last checked,
 * Check now, and the orders Shopify hasn't traced yet. Without a store or read_orders, why not.
 */
function PurchasesSection({
  test,
  onChecked,
}: {
  test: SplitTestState;
  onChecked: () => void;
}) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const checking = useFollowedJob(jobId, {
    succeeded: () => {
      setJobId(null);
      onChecked();
    },
    failed: (job) => {
      setJobId(null);
      setError(job.error?.message ?? "Couldn’t check the orders.");
      onChecked();
    },
  });
  const { purchases } = test;
  const money = (value: number) =>
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: purchases.currency ?? "USD",
    }).format(value);
  // Starts a check; its state changes only once the worker answers.
  const request = async () => {
    try {
      const started = await apiFetch(
        `/api/split-tests/${test.id}/orders`,
        z.object({ job_id: z.string() }),
        { method: "POST" },
      );
      setJobId(started.job_id);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Couldn’t check the orders.",
      );
    }
  };
  const check = () => {
    setError(null);
    void request();
  };
  const noStore =
    !purchases.counting && purchases.reason?.startsWith("Connect");
  // Opening the test asks for a check when the last one is over ten minutes old (owner,
  // 2026-12-02: purchases should show without pressing Check now); once per visit.
  const asked = useRef(false);
  const checkOnOpen = useEffectEvent(() => {
    if (asked.current || noStore || test.status === "failed") return;
    const last = purchases.checked_at ? Date.parse(purchases.checked_at) : 0;
    if (Date.now() - last < 10 * 60_000) return;
    asked.current = true;
    void request();
  });
  useEffect(
    // eslint-disable-next-line react-hooks/set-state-in-effect -- starts a request; state changes only when it answers
    () => checkOnOpen(),
    [],
  );
  const checkedLine = purchases.checked_at
    ? `Checked ${formatDistanceToNowStrict(new Date(purchases.checked_at), { addSuffix: true })}`
    : null;
  return (
    <Tray
      title="Purchases"
      action={
        !noStore ? (
          <span className="flex shrink-0 items-center gap-2 text-type-caption-1 text-sub-text">
            {checkedLine}
            <SheetButton disabled={checking.running} onClick={check}>
              {checking.running ? <Spinner className="size-3" /> : null}
              Check now
            </SheetButton>
          </span>
        ) : null
      }
      note={
        purchases.counting || error ? (
          <>
            {purchases.counting && purchases.pending > 0 ? (
              <p>
                {purchases.pending} recent{" "}
                {purchases.pending === 1 ? "order is" : "orders are"} waiting
                for Shopify to trace the visit (up to 2 days).
              </p>
            ) : null}
            {purchases.counting && purchases.reason ? (
              <p>{purchases.reason}</p>
            ) : null}
            {purchases.counting ? (
              <p>
                An order counts when Shopify traces its visit to this test’s
                link. Visitors who declined tracking can’t be traced.
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="font-medium text-text-danger">
                {error}
              </p>
            ) : null}
          </>
        ) : null
      }
    >
      {purchases.counting ? (
        <div className={SHEET_SCROLL}>
          <div role="table" aria-label="Purchases" className={SHEET_TABLE}>
            <div role="row" className={SHEET_HEAD} style={cols(4)}>
              <span role="columnheader">Page</span>
              <span role="columnheader">Orders</span>
              <span role="columnheader">Revenue</span>
              <span role="columnheader">Conversion</span>
              <span role="columnheader">Per visitor</span>
            </div>
            {test.versions.map((v) => (
              <div
                key={v.letter}
                role="row"
                className={SHEET_ROW}
                style={cols(4)}
              >
                <span
                  role="rowheader"
                  className="flex min-w-0 items-center gap-2 pr-4 normal-nums"
                >
                  <LetterChip letter={v.letter} />
                  <span className="truncate text-type-body-small leading-5 font-medium text-heading-01">
                    {v.key}
                  </span>
                </span>
                <span role="cell">
                  <CountUp value={v.orders} format={whole} />
                </span>
                <span role="cell">
                  <CountUp value={v.revenue} format={money} />
                </span>
                <span role="cell">
                  {v.visitors > 0 ? (
                    <CountUp
                      value={(v.orders / v.visitors) * 100}
                      format={percent1}
                    />
                  ) : (
                    "—"
                  )}
                </span>
                <span role="cell">
                  {v.visitors > 0 ? (
                    <CountUp value={v.revenue / v.visitors} format={money} />
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        // Figma 1117:27010: why purchases aren't counted, centred, and the way to fix it.
        <div className="flex flex-col items-center gap-4 px-6 py-7.25 text-center">
          <p className="text-type-body-small text-heading-02">
            {purchases.reason ?? "Purchases aren’t counted for this test."}
          </p>
          {noStore ? (
            <Button asChild variant="outline" size="compact" className="px-3">
              <Link href="/settings/connections">Connect</Link>
            </Button>
          ) : null}
        </div>
      )}
    </Tray>
  );
}

function LinkSection({
  test,
  job,
}: {
  test: SplitTestState;
  job: Parameters<typeof JobSteps>[0]["job"];
}) {
  const winner = test.versions.find((v) => v.letter === test.winner_letter);
  if (test.status === "starting" || test.status === "ending") {
    return (
      <Tray title="Test link" sheetClassName="bg-brief-row p-3">
        <JobSteps
          title={
            test.status === "starting"
              ? `Putting the test on ${test.brand}’s site`
              : `Sending everyone to ${winner ? `${winner.key} (${letter(winner.letter)})` : "the winner"}`
          }
          steps={DEPLOY_STEPS}
          job={job}
          className="max-w-xl"
        />
      </Tray>
    );
  }
  if (test.status === "failed") {
    return (
      <Tray
        title="Test link"
        sheetClassName="bg-brief-row px-3 py-2.5"
        note={<p>Nothing changed on the site.</p>}
      >
        <p
          role="alert"
          className="text-type-body-small font-medium text-text-danger"
        >
          {test.error ?? "The test didn’t start."}
        </p>
      </Tray>
    );
  }
  return (
    <Tray
      title="Test link"
      note={
        test.status === "running" ? (
          <>
            <p>
              Use it in your ads. Each visitor sees one version and keeps it.
              Running since{" "}
              {test.started_at
                ? format(new Date(test.started_at), "d MMM, HH:mm")
                : "now"}
              .
            </p>
            {test.error ? (
              <p role="alert" className="font-medium text-text-danger">
                Couldn’t end the test: {test.error} It’s still running.
              </p>
            ) : null}
          </>
        ) : null
      }
    >
      {/* Figma 1109:26763: the chip, the link, then Copy and Open. */}
      <div className="flex h-9.75 items-center gap-2 bg-brief-row px-2">
        <span className="flex size-5 shrink-0 items-center justify-center rounded-xsm bg-foreground-03 text-heading-02">
          <SplitTestIcon aria-hidden className="size-3" />
        </span>
        <span className="min-w-0 flex-1 truncate text-type-body-small text-heading-01">
          {test.url}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {test.url ? <CopyButton text={test.url} /> : null}
          {test.url ? (
            <SheetButton asChild>
              <a href={test.url} target="_blank" rel="noreferrer">
                <ExternalLinkIcon aria-hidden className="size-3" />
                Open
              </a>
            </SheetButton>
          ) : null}
        </span>
      </div>
    </Tray>
  );
}

/**
 * The small buttons on a sheet (Figma 1109:26969: Copy, Open): 22 px, Surface/Dashboard, a 0.5 px
 * Stroke-Strong edge, 8 px corners, a 12 px icon and a 12 px medium label.
 */
function SheetButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="compact"
      className={cn(
        "h-5.5 gap-1 bg-dashboard px-2 text-heading-02 shadow-none",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Copy, confirmed in place (Clearlook §8): the icon turns into a tick and the label into
 * "Copied" for 1.6 s; screen readers hear "Link copied". No toast.
 */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error("Couldn’t copy the link. Select it and copy it instead.");
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <SheetButton onClick={() => void copy()} aria-label="Copy the link">
      <span aria-hidden className="relative size-3">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={copied ? "copied" : "copy"}
            initial={{ opacity: 0, scale: 0.5, filter: "blur(2px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.5, filter: "blur(2px)" }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className="absolute inset-0"
          >
            {copied ? (
              <CheckIcon className="size-3" />
            ) : (
              <CopyIcon className="size-3" />
            )}
          </motion.span>
        </AnimatePresence>
      </span>
      <MorphText aria-hidden>{copied ? "Copied" : "Copy"}</MorphText>
      <span role="status" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </SheetButton>
  );
}

/** A version's letter in its 20 px chip (Figma 1109:26642). */
function LetterChip({ letter: value }: { letter: SplitLetter }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-xsm bg-foreground-03 text-type-caption-1 font-medium text-heading-02">
      {letter(value)}
    </span>
  );
}

/**
 * Each version's numbers (Figma 1109:26318): visitors who came through the link, views, store
 * clicks, click rate and, while running, the chance to win. Numbers count to their new values
 * when the test refreshes.
 */
function VersionsSection({ test }: { test: SplitTestState }) {
  const changed = test.versions.filter((v) => v.changed);
  const running = test.status === "running";
  const columns = running ? 5 : 4;
  return (
    <Tray
      title="Versions"
      note={
        changed.length > 0 ? (
          <p>
            {changed.map((v) => v.key).join(" and ")} changed mid-test, so{" "}
            {changed.length === 1 ? "its" : "their"} numbers mix both versions.
          </p>
        ) : null
      }
    >
      <div className={SHEET_SCROLL}>
        <div role="table" aria-label="Versions" className={SHEET_TABLE}>
          <div role="row" className={SHEET_HEAD} style={cols(columns)}>
            <span role="columnheader">Page</span>
            <span role="columnheader">Visitors</span>
            <span role="columnheader">Views</span>
            <span role="columnheader">Store clicks</span>
            <span role="columnheader">Click rate</span>
            {running ? <span role="columnheader">Chance to win</span> : null}
          </div>
          {test.versions.map((version) => (
            <div
              key={version.letter}
              role="row"
              className={SHEET_ROW}
              style={cols(columns)}
            >
              <span
                role="rowheader"
                className="flex min-w-0 items-center gap-2 pr-4 normal-nums"
              >
                <LetterChip letter={version.letter} />
                {version.build_id ? (
                  <Link
                    href={`/pages/${version.build_id}`}
                    className="shrink-0 text-type-body-small leading-5 font-medium text-heading-01 hover:underline"
                  >
                    {version.key}
                  </Link>
                ) : (
                  <span className="shrink-0 text-type-body-small leading-5 font-medium text-heading-01">
                    {version.key}
                  </span>
                )}
                <span className="min-w-0 truncate text-type-body-small font-normal text-sub-text">
                  {version.title}
                </span>
                {test.winner_letter === version.letter ? (
                  <span className="shrink-0 rounded-sm px-1.5 font-normal text-heading-03 ring-thin ring-stroke">
                    Winner
                  </span>
                ) : !version.live && test.status !== "ended" ? (
                  <span className="shrink-0 rounded-sm px-1.5 font-normal text-text-danger ring-thin ring-stroke">
                    Not live
                  </span>
                ) : null}
              </span>
              <span role="cell">
                <CountUp value={version.visitors} format={whole} />
              </span>
              <span role="cell">
                <CountUp value={version.views} format={whole} />
              </span>
              <span role="cell">
                <CountUp value={version.clickers} format={whole} />
              </span>
              <span role="cell">
                {version.visitors > 0 ? (
                  <CountUp
                    value={(version.clickers / version.visitors) * 100}
                    format={percent1}
                  />
                ) : (
                  "—"
                )}
              </span>
              {running ? (
                <span role="cell">
                  {version.chance_best !== null ? (
                    <CountUp
                      value={version.chance_best * 100}
                      format={percent0}
                    />
                  ) : (
                    "—"
                  )}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </Tray>
  );
}

function EndTestDialog({
  open,
  onOpenChange,
  test,
  onEnded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  test: SplitTestState;
  onEnded: (next: SplitTestState) => void;
}) {
  const live = test.versions.filter((v) => v.live);
  // The verdict's leader when there is one, else the best click rate so far.
  const best =
    live.find((v) => v.letter === test.verdict.letter) ??
    [...live].sort(
      (a, b) =>
        b.clickers / Math.max(1, b.visitors) -
        a.clickers / Math.max(1, a.visitors),
    )[0];
  const [chosen, setChosen] = useState<SplitLetter | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = chosen ?? best?.letter ?? null;
  const picked = test.versions.find((v) => v.letter === pick);
  const close = () => {
    onOpenChange(false);
    setChosen(null);
    setError(null);
  };
  const end = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      const next = await apiFetch(
        `/api/split-tests/${test.id}/end`,
        splitTestStateSchema,
        { method: "POST", body: JSON.stringify({ winner: pick }) },
      );
      onEnded(next);
      close();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Couldn’t end the test.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <OfferModal open={open} onOpenChange={(next) => (next ? null : close())}>
      <OfferCard
        icon={SplitTestIcon}
        title={`End ${test.key}`}
        description="Everyone who opens the link will see the page you choose. Your ads keep working; counting stops."
        error={error}
        note="Free · updates the brand’s Vercel site"
        actions={
          <>
            <CancelButton disabled={busy} onClick={close} />
            <Button
              type="button"
              size="sm"
              disabled={busy || !picked}
              onClick={() => void end()}
            >
              {busy ? (
                <Spinner className="size-3.5" label="Ending the test" />
              ) : null}
              {picked
                ? `Send everyone to ${letter(picked.letter)}`
                : "End test"}
            </Button>
          </>
        }
        band={{
          title: "Everyone sees",
          content: (
            <div role="radiogroup" aria-label="Winner" className={LIST}>
              {live.map((version) => {
                const on = version.letter === pick;
                return (
                  <label
                    key={version.letter}
                    className={`${tile(on)} cursor-pointer`}
                  >
                    <input
                      type="radio"
                      name="winner"
                      checked={on}
                      onChange={() => setChosen(version.letter)}
                      className="size-3.5 accent-spot-500-blue"
                    />
                    <span className="min-w-0 flex-1 truncate font-medium text-heading-01">
                      {letter(version.letter)} · {version.key}
                    </span>
                    <span className="shrink-0 text-sub-text tabular-nums">
                      {rate(version)} of {version.visitors.toLocaleString()}
                      {version.chance_best !== null
                        ? ` · ${chance(version)} to win`
                        : ""}
                    </span>
                  </label>
                );
              })}
            </div>
          ),
        }}
      />
    </OfferModal>
  );
}

/**
 * The test while it loads, in the shape of the trays (owner's Figma, Tests/Running - winning):
 * nothing for the first 180 ms (a quick load never flashes a skeleton), then the trays with their
 * own titles and shimmering lines; after 4 s, a line that it's still loading (Clearlook §8).
 */
export function TestViewSkeleton() {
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
      <PageHeader title="Split test" crumb={TESTS} />
      <PageBody width="pages" className="gap-6.25">
        <SkeletonStatus label="Loading the test" />
        {shown ? (
          <>
            <div aria-hidden className={cn(LIST_TRAY, "flex flex-col gap-2")}>
              <div className={LIST_BAND}>Result</div>
              <div className="flex flex-col gap-2 px-4 pt-0.5">
                <SkeletonText
                  className="text-type-body-large leading-5"
                  width={360}
                />
                <SkeletonText className="text-type-caption-1" width="70%" />
              </div>
            </div>
            <div aria-hidden className="contents">
              <Tray title="Test link">
                <div className="flex items-center gap-2 bg-brief-row p-2">
                  <SkeletonMark size={20} />
                  <span className="min-w-0 flex-1">
                    <SkeletonText
                      className="text-type-body-small"
                      width={200}
                    />
                  </span>
                  <SkeletonButton
                    width={62}
                    height={22}
                    radius="var(--radius-md)"
                  />
                  <SkeletonButton
                    width={63}
                    height={22}
                    radius="var(--radius-md)"
                  />
                </div>
              </Tray>
              <Tray title="Versions">
                <div className={SHEET_HEAD} style={cols(5)}>
                  {[
                    "Page",
                    "Visitors",
                    "Views",
                    "Store clicks",
                    "Click rate",
                    "Chance to win",
                  ].map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
                {[0, 1].map((row) => (
                  <div key={row} className={SHEET_ROW} style={cols(5)}>
                    <span className="flex items-center gap-2">
                      <SkeletonMark size={20} />
                      <SkeletonText
                        className="text-type-body-small"
                        width={56}
                      />
                    </span>
                    {[0, 1, 2, 3, 4].map((cell) => (
                      <SkeletonText
                        key={cell}
                        className="text-type-caption-1"
                        width={28}
                      />
                    ))}
                  </div>
                ))}
              </Tray>
            </div>
            {slow ? (
              <p className="animate-reveal-fade text-type-caption-1 text-heading-05">
                Still loading the test…
              </p>
            ) : null}
          </>
        ) : null}
      </PageBody>
    </>
  );
}
