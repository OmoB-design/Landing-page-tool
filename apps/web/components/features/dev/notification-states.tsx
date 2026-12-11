"use client";

import { type ReactNode, useState } from "react";

import { BellButton } from "@/components/app/notifications-button";
import {
  NotificationsPanel,
  TRAY_SHELL,
} from "@/components/app/notifications-tray";
import { Button } from "@/components/ui/button";
import type {
  NotificationGroup,
  NotificationTab,
} from "@/lib/notifications/groups";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/validators/jobs";

// /dev/notifications (development only, D154): the bell's count and the tray in every state, in
// light and dark. Each tray works on its own sample list: open a row to mark it read, archive it,
// bring it back from Archived, Mark all as read. Nothing is sent anywhere.

const MINUTE = 60_000;

type Sample = {
  minutes: number;
  group: NotificationGroup;
  title: string;
  subject?: string;
  body?: string;
  failed?: boolean;
  read?: boolean;
  archived?: boolean;
  budget?: boolean;
};

const SAMPLES: Sample[] = [
  {
    minutes: 2,
    group: "pages",
    title: "Page build finished",
    subject: "TBK-6 · Advertorial: the calm-skin routine",
  },
  {
    minutes: 9,
    group: "publishing",
    title: "Publish to Shopify failed",
    subject: "TBK-4 · Listicle: 7 reasons to switch",
    body: "The store refused the theme access password. Connect the store again in Settings → Integrations.",
    failed: true,
  },
  {
    minutes: 26,
    group: "tests",
    title: "Split test link finished",
    subject: "TBK-T2 · Headline: calm vs clear",
  },
  {
    minutes: 48,
    group: "spend",
    title: "Tanbark Studio has used 80% of its monthly AI budget",
    body: "$16.00 of $20.00 this month. Paid steps stop at 100%.",
    budget: true,
  },
  {
    minutes: 70,
    group: "brands",
    title: "Brand fetch finished",
    subject: "Tanbark Studio",
    read: true,
  },
  {
    minutes: 3 * 60,
    group: "pages",
    title: "Fix for phone finished",
    subject: "TBK-5 · Product page: Everyday tote",
    read: true,
  },
  {
    minutes: 5 * 60,
    group: "brands",
    title: "Product pull failed",
    subject: "Tanbark Studio",
    body: "Shopify didn't answer in time. Try again in a minute.",
    failed: true,
    read: true,
  },
  {
    minutes: 26 * 60,
    group: "publishing",
    title: "Publish to Vercel finished",
    subject: "TBK-3 · Advertorial: why we waxed the canvas",
    read: true,
  },
  {
    minutes: 50 * 60,
    group: "other",
    title: "Demo job finished",
    read: true,
  },
  {
    minutes: 3 * 24 * 60,
    group: "pages",
    title: "Redraft finished",
    subject: "TBK-2 · Listicle: 5 bags for the weekend",
    read: true,
    archived: true,
  },
  {
    minutes: 4 * 24 * 60,
    group: "tests",
    title: "Split test purchases finished",
    subject: "TBK-T1 · Price: $89 vs $99",
    read: true,
    archived: true,
  },
];

function toNotes(samples: Sample[], now: number): Notification[] {
  return samples.map((sample, index) => {
    const at = new Date(now - sample.minutes * MINUTE).toISOString();
    return {
      id: `sample-${index}`,
      kind: sample.budget
        ? "budget_80"
        : sample.failed
          ? "job_failed"
          : "job_succeeded",
      title: sample.title,
      body: sample.body ?? null,
      read_at: sample.read ? at : null,
      archived_at: sample.archived ? at : null,
      created_at: at,
      job_id: null,
      build_id: null,
      group: sample.group,
      subject: sample.subject ?? null,
      // Samples open nothing (a real row links to what it's about).
      href: null,
    };
  });
}

/** Twenty-four rows, to show the list scrolling inside the tray. */
const MANY: Sample[] = Array.from({ length: 24 }, (_, index) => ({
  ...(SAMPLES[index % 9] as Sample),
  minutes: 5 + index * 37,
  read: index > 5,
}));

const STATES: {
  label: string;
  when: string;
  samples?: Sample[];
  tab?: NotificationTab;
  loading?: boolean;
  failed?: boolean;
}[] = [
  {
    label: "1 · Every group, some unread, two failures",
    when: "All, the tray's first tab. The blue count on All is unread outside Archived; spend alerts show under All only.",
    samples: SAMPLES,
  },
  {
    label: "2 · One group's tab",
    when: "Pages: only notifications about making or changing a page. Its grey count is its unread.",
    samples: SAMPLES,
    tab: "pages",
  },
  {
    label: "3 · Archived",
    when: "Archived rows, newest first. The row's button brings one back to its tab.",
    samples: SAMPLES,
    tab: "archived",
  },
  {
    label: "4 · A tab with nothing on it",
    when: "Tests when no split test has written to this person.",
    samples: SAMPLES.filter((sample) => sample.group !== "tests"),
    tab: "tests",
  },
  {
    label: "5 · Everything read",
    when: "Mark all as read is off; no counts on the tabs or the bell.",
    samples: SAMPLES.map((sample) => ({ ...sample, read: true })),
  },
  {
    label: "6 · Nothing yet",
    when: "A new account.",
    samples: [],
  },
  {
    label: "7 · Loading",
    when: "The first open before the list arrives (it's usually there already: the bell polls).",
    loading: true,
  },
  {
    label: "8 · Couldn't load",
    when: "The list failed to arrive and nothing is cached (offline, or the server is down). Try again asks again; the bell keeps polling.",
    loading: true,
    failed: true,
  },
  {
    label: "9 · Many",
    when: "The list scrolls inside the tray (440 px), with the fade at the bottom while there's more.",
    samples: MANY,
  },
];

export function NotificationStates() {
  const [now] = useState(() => Date.now());
  return (
    <div className="flex flex-col gap-12">
      <BellStates />
      {STATES.map((state) => (
        <State key={state.label} label={state.label} when={state.when}>
          {(["theme-light", "theme-dark"] as const).map((theme) => (
            <div
              key={theme}
              className={cn(theme, "rounded-card bg-dashboard p-6 edge")}
            >
              <SampleTray
                initial={
                  state.loading ? undefined : toNotes(state.samples ?? [], now)
                }
                tab={state.tab}
                failed={state.failed}
              />
            </div>
          ))}
        </State>
      ))}
    </div>
  );
}

/** One tray working on its own copy of the samples. */
function SampleTray({
  initial,
  tab,
  failed = false,
}: {
  initial: Notification[] | undefined;
  tab?: NotificationTab;
  failed?: boolean;
}) {
  const [notes, setNotes] = useState(initial);
  const unread = (notes ?? []).filter(
    (note) => note.read_at === null && note.archived_at === null,
  ).length;
  const stamp = () => new Date().toISOString();

  return (
    <div className={TRAY_SHELL}>
      <NotificationsPanel
        notifications={notes}
        failed={failed}
        onRetry={() => {}}
        unread={unread}
        initialTab={tab}
        onOpen={(opened) =>
          setNotes((list) =>
            list?.map((note) =>
              note.id === opened.id && note.read_at === null
                ? { ...note, read_at: stamp() }
                : note,
            ),
          )
        }
        onMarkAllRead={() =>
          setNotes((list) =>
            list?.map((note) =>
              note.read_at === null ? { ...note, read_at: stamp() } : note,
            ),
          )
        }
        onArchive={() => {}}
        onSettle={(ids, archived) =>
          setNotes((list) =>
            list?.map((note) =>
              ids.includes(note.id)
                ? { ...note, archived_at: archived ? stamp() : null }
                : note,
            ),
          )
        }
      />
    </div>
  );
}

/** The bell at 0, 3 and past nine, and one to count up and clear (the spring and the roll). */
function BellStates() {
  const [count, setCount] = useState(1);
  return (
    <State
      label="0 · The bell"
      when="No count at 0; 1 to 9; then 9+. The count springs in, rolls as it changes and shrinks away at 0."
    >
      {(["theme-light", "theme-dark"] as const).map((theme) => (
        <div
          key={theme}
          className={cn(
            theme,
            "flex items-center gap-6 rounded-card bg-surface-primary p-6 edge",
          )}
        >
          {[0, 3, 12].map((value) => (
            <BellButton
              key={value}
              count={value}
              aria-label={`Bell with ${value}`}
            />
          ))}
          <span aria-hidden className="h-5 w-px bg-stroke-strong" />
          <BellButton count={count} aria-label={`Bell with ${count}`} />
          <Button
            variant="secondary"
            size="compact"
            onClick={() => setCount((n) => n + 1)}
          >
            +1
          </Button>
          <Button
            variant="secondary"
            size="compact"
            onClick={() => setCount(0)}
          >
            Clear
          </Button>
        </div>
      ))}
    </State>
  );
}

function State({
  label,
  when,
  children,
}: {
  label: string;
  when: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-type-body-small font-medium text-heading-01">
          {label}
        </h2>
        <p className="text-type-caption-1 text-heading-05">{when}</p>
      </div>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </section>
  );
}
