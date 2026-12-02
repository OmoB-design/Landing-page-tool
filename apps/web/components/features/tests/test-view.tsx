"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNowStrict } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { z } from "zod";

import { JobSteps } from "@/components/app/job-steps";
import { PageBody } from "@/components/app/page-body";
import { PageHeader } from "@/components/app/page-header";
import { SkeletonText } from "@/components/app/skeletons";
import { toast } from "@/components/app/toaster";
import { Button } from "@/components/ui/button";
import {
  CopyIcon,
  ExternalLinkIcon,
  SplitTestIcon,
} from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api/client";
import type { StepDefinition } from "@/lib/jobs/steps";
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

  if (query.isError) {
    return (
      <>
        <PageHeader title="Split test" crumb={TESTS} />
        <PageBody width="lg">
          <p className="text-type-body-small text-heading-05">
            {query.error.message}
          </p>
        </PageBody>
      </>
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
              className="h-7 px-2.5 text-type-caption-1"
            >
              End test…
            </Button>
          ) : test.status === "failed" ? (
            <span className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="compact"
                disabled={busy}
                onClick={() => void remove()}
                className="h-7 px-2.5 text-type-caption-1"
              >
                Delete
              </Button>
              <Button
                size="compact"
                disabled={busy}
                onClick={() => void retry()}
                className="h-7 px-2.5 text-type-caption-1"
              >
                {busy ? <Spinner className="size-3.5" /> : null}
                Try again
              </Button>
            </span>
          ) : null
        }
      />
      <PageBody width="lg">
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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-type-body-small font-medium text-heading-01">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Who's ahead (D152), or how it ended. */
function ResultSection({ test }: { test: SplitTestState }) {
  const winner = test.versions.find((v) => v.letter === test.winner_letter);
  const line =
    test.status === "running"
      ? verdictLine(test.verdict)
      : test.status === "ended" && winner
        ? `Ended ${test.ended_at ? format(new Date(test.ended_at), "d MMM yyyy") : ""}. Everyone who opens the link now sees ${winner.key} (${letter(winner.letter)}).`
        : null;
  if (!line) return null;
  return (
    <Section title="Result">
      <p className="text-type-body-small font-medium text-heading-01">{line}</p>
      {test.status === "running" ? (
        <p className="text-type-caption-1 text-heading-05">
          {basisLine(test)} Chance to win: how likely each page is to get the
          most{" "}
          {test.verdict.basis === "purchases" ? "purchases" : "store clicks"},
          given the visitors so far.
        </p>
      ) : null}
    </Section>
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
  const [metric, setMetric] = useState<Metric>("rate");
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-type-body-small font-medium text-heading-01">
          By day
        </h2>
        <div role="group" aria-label="Show" className="flex items-center gap-1">
          {(
            [
              ["rate", "Click rate"],
              ["visitors", "Visitors"],
              ...(test.purchases.counting ? [["orders", "Orders"]] : []),
            ] as [Metric, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={metric === id}
              onClick={() => setMetric(id)}
              className={cn(
                "flex h-7 items-center rounded-sm px-2.5 text-type-caption-1 outline-none hover:bg-foreground-02 focus-visible:ring-2 focus-visible:ring-ring",
                metric === id
                  ? "bg-foreground-02 font-medium text-heading-01"
                  : "text-sub-text",
              )}
            >
              {label}
            </button>
          ))}
        </div>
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
  return (
    <Section title="Purchases">
      {purchases.counting ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-1/4">Page</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                Orders
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                Revenue
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                Conversion
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                Per visitor
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {test.versions.map((v) => (
              <TableRow key={v.letter}>
                <TableCell>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-xsm bg-foreground-03 text-type-caption-1 font-medium text-heading-02">
                      {letter(v.letter)}
                    </span>
                    <span className="shrink-0 font-medium">{v.key}</span>
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {v.orders.toLocaleString()}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(v.revenue)}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {v.visitors > 0
                    ? `${((v.orders / v.visitors) * 100).toFixed(1)}%`
                    : "—"}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {v.visitors > 0 ? money(v.revenue / v.visitors) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-type-body-small text-heading-02">
          {purchases.reason ?? "Purchases aren’t counted for this test."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-type-caption-1 text-heading-05">
        {purchases.checked_at ? (
          <span>
            Checked{" "}
            {formatDistanceToNowStrict(new Date(purchases.checked_at), {
              addSuffix: true,
            })}
            .
          </span>
        ) : null}
        {purchases.counting && purchases.pending > 0 ? (
          <span>
            {purchases.pending} recent{" "}
            {purchases.pending === 1 ? "order is" : "orders are"} waiting for
            Shopify to trace the visit (up to 2 days).
          </span>
        ) : null}
        {purchases.counting && purchases.reason ? (
          <span>{purchases.reason}</span>
        ) : null}
        {!noStore ? (
          <Button
            variant="ghost"
            size="compact"
            disabled={checking.running}
            onClick={check}
            className="h-6 px-1.5 text-type-caption-1"
          >
            {checking.running ? <Spinner className="size-3" /> : null}
            Check now
          </Button>
        ) : null}
      </div>
      {error ? (
        <p
          role="alert"
          className="text-type-caption-1 font-medium text-text-danger"
        >
          {error}
        </p>
      ) : null}
      {purchases.counting ? (
        <p className="text-type-caption-1 text-heading-05">
          An order counts when Shopify traces its visit to this test’s link.
          Visitors who declined tracking can’t be traced.
        </p>
      ) : null}
    </Section>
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
      <Section title="Test link">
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
      </Section>
    );
  }
  if (test.status === "failed") {
    return (
      <Section title="Test link">
        <p
          role="alert"
          className="text-type-body-small font-medium text-text-danger"
        >
          {test.error ?? "The test didn’t start."}
        </p>
        <p className="text-type-caption-1 text-heading-05">
          Nothing changed on the site.
        </p>
      </Section>
    );
  }
  return (
    <Section title="Test link">
      <div className="flex items-center gap-2 rounded-md bg-surface-primary px-3 py-2 ring-thin ring-stroke">
        <SplitTestIcon aria-hidden className="size-4 shrink-0 text-sub-text" />
        <span className="min-w-0 flex-1 truncate text-type-body-small text-heading-01">
          {test.url}
        </span>
        <Button
          variant="ghost"
          size="compact"
          onClick={() => {
            if (!test.url) return;
            void navigator.clipboard?.writeText(test.url);
            toast.success("Link copied");
          }}
          className="h-7 gap-1 px-2 text-type-caption-1"
        >
          <CopyIcon aria-hidden className="size-3.5" />
          Copy
        </Button>
        {test.url ? (
          <Button
            asChild
            variant="ghost"
            size="compact"
            className="h-7 gap-1 px-2 text-type-caption-1"
          >
            <a href={test.url} target="_blank" rel="noreferrer">
              <ExternalLinkIcon aria-hidden className="size-3.5" />
              Open
            </a>
          </Button>
        ) : null}
      </div>
      {test.status === "running" ? (
        <p className="text-type-caption-1 text-heading-05">
          Use it in your ads. Each visitor sees one version and keeps it.
          Running since{" "}
          {test.started_at
            ? format(new Date(test.started_at), "d MMM, HH:mm")
            : "now"}
          .
        </p>
      ) : null}
      {test.status === "running" && test.error ? (
        <p
          role="alert"
          className="text-type-caption-1 font-medium text-text-danger"
        >
          Couldn’t end the test: {test.error} It’s still running.
        </p>
      ) : null}
    </Section>
  );
}

function VersionsSection({ test }: { test: SplitTestState }) {
  const changed = test.versions.filter((v) => v.changed);
  return (
    <Section title="Versions">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-1/4">Page</TableHead>
            <TableHead className="text-right whitespace-nowrap">
              Visitors
            </TableHead>
            <TableHead className="text-right whitespace-nowrap">
              Views
            </TableHead>
            <TableHead className="text-right whitespace-nowrap">
              Store clicks
            </TableHead>
            <TableHead className="text-right whitespace-nowrap">
              Click rate
            </TableHead>
            {test.status === "running" ? (
              <TableHead className="text-right whitespace-nowrap">
                Chance to win
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {test.versions.map((version) => (
            <TableRow key={version.letter}>
              <TableCell>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-xsm bg-foreground-03 text-type-caption-1 font-medium text-heading-02">
                    {letter(version.letter)}
                  </span>
                  {version.build_id ? (
                    <Link
                      href={`/pages/${version.build_id}`}
                      className="shrink-0 font-medium hover:underline"
                    >
                      {version.key}
                    </Link>
                  ) : (
                    <span className="shrink-0 font-medium">{version.key}</span>
                  )}
                  <span className="min-w-0 truncate text-sub-text">
                    {version.title}
                  </span>
                  {test.winner_letter === version.letter ? (
                    <span className="shrink-0 rounded-sm px-1.5 text-type-caption-1 text-heading-03 ring-thin ring-stroke">
                      Winner
                    </span>
                  ) : !version.live && test.status !== "ended" ? (
                    <span className="shrink-0 rounded-sm px-1.5 text-type-caption-1 text-text-danger ring-thin ring-stroke">
                      Not live
                    </span>
                  ) : null}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {version.visitors.toLocaleString()}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {version.views.toLocaleString()}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {version.clickers.toLocaleString()}
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {rate(version)}
              </TableCell>
              {test.status === "running" ? (
                <TableCell className="text-right tabular-nums">
                  {chance(version)}
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {changed.length > 0 ? (
        <p className="text-type-caption-1 text-heading-05">
          {changed.map((v) => v.key).join(" and ")} changed mid-test, so{" "}
          {changed.length === 1 ? "its" : "their"} numbers mix both versions.
        </p>
      ) : null}
    </Section>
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
              size="compact"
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

export function TestViewSkeleton() {
  return (
    <>
      <PageHeader title="Split test" crumb={TESTS} />
      <PageBody width="lg">
        <div className="flex flex-col gap-2">
          <SkeletonText className="text-type-body-small" width={64} />
          <SkeletonText className="text-type-body-small" width="100%" />
        </div>
        <div className="flex flex-col gap-2">
          <SkeletonText className="text-type-body-small" width={56} />
          <SkeletonText className="text-type-body-small" width="100%" />
          <SkeletonText className="text-type-body-small" width="100%" />
        </div>
      </PageBody>
    </>
  );
}
