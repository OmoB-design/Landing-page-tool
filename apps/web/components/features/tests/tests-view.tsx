import { GroupedList, ListGroup, ListRow } from "@/components/app/grouped-list";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { RelativeTime } from "@/components/app/row-meta";
import { SkeletonRow, SkeletonText } from "@/components/app/skeletons";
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
          <EmptyState icon={SplitTestIcon} title="No tests yet">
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
        <SplitTestIcon
          aria-hidden
          className="size-4 shrink-0 text-icon-system"
        />
      }
      title={`${test.key} · ${test.name}`}
      meta={
        <>
          <span className="shrink-0 text-type-caption-1 text-sub-text">
            {test.brand}
          </span>
          <span className="shrink-0 text-type-caption-1 text-sub-text tabular-nums">
            {test.visitors.toLocaleString()}{" "}
            {test.visitors === 1 ? "visitor" : "visitors"}
          </span>
          {test.orders > 0 ? (
            <span className="shrink-0 text-type-caption-1 text-sub-text tabular-nums">
              {test.orders.toLocaleString()}{" "}
              {test.orders === 1 ? "order" : "orders"}
            </span>
          ) : null}
          <span className="flex shrink-0 items-center rounded-sm px-1.5 text-type-caption-1 whitespace-nowrap text-heading-03 ring-thin ring-stroke">
            {verdictShort(test.status, test.verdict, test.winner_letter)}
          </span>
          <RelativeTime date={new Date(when)} />
        </>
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
        <ul className="flex flex-col">
          {[0, 1, 2].map((i) => (
            <SkeletonRow key={i} name={220} meta={[56, 64, 72, 64]} />
          ))}
        </ul>
      </div>
    </>
  );
}
