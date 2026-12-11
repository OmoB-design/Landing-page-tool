import Link from "next/link";

import { EmptyState } from "@/components/app/empty-state";
import { GroupedList, ListGroup, ListRow } from "@/components/app/grouped-list";
import { PageHeader } from "@/components/app/page-header";
import { RelativeTime } from "@/components/app/row-meta";
import {
  SkeletonMark,
  SkeletonRow,
  SkeletonText,
  SkeletonTray,
} from "@/components/app/skeletons";
import { Button } from "@/components/ui/button";
import { SplitTestIcon } from "@/components/ui/icons";
import { verdictShort } from "@/lib/tests/verdict";
import type { SplitTestRow } from "@/lib/validators/split-test";

const GROUPS: { label: string; statuses: SplitTestRow["status"][] }[] = [
  { label: "Running", statuses: ["starting", "running", "ending"] },
  { label: "Ended", statuses: ["ended"] },
  { label: "Didn’t start", statuses: ["failed"] },
];

/**
 * Tests (B8.1b, D152): the workspace's split tests as the Pages list draws pages, grouped Running
 * (starting and ending too), Ended and Didn't start; each row the test's key and name, its
 * brand, visitors, the verdict in a few words and when it started.
 */
export function TestsView({ tests }: { tests: SplitTestRow[] }) {
  return (
    <>
      <PageHeader icon={SplitTestIcon} title="Tests" />
      <div className="mx-auto box-content flex w-full max-w-pages flex-col gap-2 px-6 py-12">
        <TestsTitle />
        {tests.length === 0 ? (
          <EmptyState
            art="tests"
            title="No tests yet"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/pages">Open Pages</Link>
              </Button>
            }
          >
            To start one, open a published page’s ⋯ menu and choose Start a
            split test.
          </EmptyState>
        ) : (
          <GroupedList label="Tests by status">
            {GROUPS.map((group) => {
              const rows = tests.filter((t) =>
                group.statuses.includes(t.status),
              );
              if (rows.length === 0) return null;
              return (
                <ListGroup
                  key={group.label}
                  label={group.label}
                  count={rows.length}
                >
                  {rows.map((test) => (
                    <TestRow key={test.id} test={test} />
                  ))}
                </ListGroup>
              );
            })}
          </GroupedList>
        )}
      </div>
    </>
  );
}

function TestsTitle() {
  return (
    <div className="flex flex-col gap-1.5 pr-1 pb-6">
      <h1 className="font-serif text-type-title font-medium text-button-secondary-text">
        Tests
      </h1>
      <p className="text-type-body-small leading-5 font-medium text-sub-text">
        One link shared between pages, to see which gets more clicks and sales.
      </p>
    </div>
  );
}

function TestRow({ test }: { test: SplitTestRow }) {
  const when = test.started_at ?? test.created_at;
  return (
    <ListRow
      href={`/tests/${test.id}`}
      leading={
        // Lander's split test icon in the rows' 20 x 21 tile (Figma Tests/List, 8 Dec 2026).
        <span className="flex h-5.25 w-5 shrink-0 items-center justify-center rounded-xsm bg-foreground-01 text-heading-01 dark:bg-foreground-02 dark:text-icon-system">
          <SplitTestIcon aria-hidden className="size-3" />
        </span>
      }
      title={`${test.key} · ${test.name}`}
      meta={
        // Figma: 10 px apart, a 4 px Foreground-03 dot between the brand, visitors, orders and
        // the verdict.
        <span className="flex items-center gap-2.5 text-type-caption-1 text-sub-text tabular-nums">
          <span className="shrink-0">{test.brand}</span>
          <MetaDot />
          <span className="shrink-0">
            {test.visitors.toLocaleString()}{" "}
            {test.visitors === 1 ? "visitor" : "visitors"}
          </span>
          {test.orders > 0 ? (
            <>
              <MetaDot />
              <span className="shrink-0">
                {test.orders.toLocaleString()}{" "}
                {test.orders === 1 ? "order" : "orders"}
              </span>
            </>
          ) : null}
          <MetaDot />
          <span className="flex shrink-0 items-center rounded-sm px-1.5 whitespace-nowrap text-heading-03 ring-thin ring-stroke">
            {verdictShort(test.status, test.verdict, test.winner_letter)}
          </span>
          <RelativeTime date={new Date(when)} />
        </span>
      }
    />
  );
}

export function TestsViewSkeleton() {
  return (
    <>
      <PageHeader icon={SplitTestIcon} title="Tests" />
      <div className="mx-auto box-content flex w-full max-w-pages flex-col gap-2 px-6 py-12">
        <div className="flex flex-col gap-1.5 pr-1 pb-6">
          <SkeletonText className="text-type-title" width={96} />
          <SkeletonText className="text-type-body-small" width={320} />
        </div>
        <SkeletonTray band={56} glyph={false}>
          {[0, 1, 2].map((i) => (
            <SkeletonRow
              key={i}
              leading={<SkeletonMark size={20} />}
              name={220}
              meta={[56, 64, 72, 64]}
            />
          ))}
        </SkeletonTray>
      </div>
    </>
  );
}

function MetaDot() {
  return (
    <span
      aria-hidden
      className="size-1 shrink-0 rounded-full bg-foreground-03"
    />
  );
}
