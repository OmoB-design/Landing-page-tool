"use client";

import { formatDistanceToNowStrict } from "date-fns";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useAnimate,
  useReducedMotion,
} from "motion/react";
import Link from "next/link";
import {
  type ComponentType,
  type KeyboardEvent,
  type Ref,
  type SVGProps,
  useId,
  useRef,
  useState,
} from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import {
  ArchiveIcon,
  BellIcon,
  PublishingIcon,
  SpendIcon,
  SplitTestIcon,
  StatusFailedIcon,
  UnarchiveIcon,
} from "@/components/ui/icons";
import { NavBrandsIcon, NavPagesIcon } from "@/components/ui/lp-icons";
import {
  NOTIFICATION_TABS,
  type NotificationGroup,
  type NotificationTab,
  onTab,
} from "@/lib/notifications/groups";
import {
  EASE_HOUSE,
  EASE_IN_OUT,
  EASE_OUT,
  SPRING_INDICATOR,
} from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Notification } from "@/lib/validators/jobs";

import { AutoHeight } from "./auto-height";
import { PopoverScroll } from "./header-popover";
import { SkeletonMark, SkeletonText } from "./skeletons";

// The notification tray (owner, 2026-12-08: "use the clearlook notification tray for ours, group
// the notification types we have", D154; docs/reference/clearlook-study.md §9.3). Tabs for each
// group of notifications, rows that open what they're about, and Archive on each row.

/**
 * The tray: 420 px on Surface-Modal, 20 px corners (Clearlook's panel in Lander's tokens, D154),
 * edged like the sidebar's current page (owner, 2026-12-08): a 0.9 px Stroke-Strong stroke and
 * the panel shadow, over the float shadow that lifts it off the page (`shadow-tray`, D158).
 */
export const TRAY_SHELL =
  "flex w-notifications max-w-full flex-col overflow-hidden rounded-tray bg-surface-modal text-type-caption-1 shadow-tray ring-card ring-stroke-strong";

const GROUPS: Record<
  NotificationGroup,
  { label: string; icon: ComponentType<SVGProps<SVGSVGElement>> }
> = {
  pages: { label: "Pages", icon: NavPagesIcon },
  publishing: { label: "Publishing", icon: PublishingIcon },
  tests: { label: "Tests", icon: SplitTestIcon },
  brands: { label: "Brands", icon: NavBrandsIcon },
  spend: { label: "Usage", icon: SpendIcon }, // D164: words, not amounts
  other: { label: "", icon: BellIcon },
};

const EMPTY: Record<NotificationTab, { title: string; body: string }> = {
  all: {
    title: "No notifications yet",
    body: "Builds, publishes, split tests and brand reads tell you here when they finish.",
  },
  pages: {
    title: "Nothing about pages yet",
    body: "You hear here when a page is built, changed or exported.",
  },
  publishing: {
    title: "Nothing about publishing yet",
    body: "You hear here when a page goes live or comes down.",
  },
  tests: {
    title: "Nothing about split tests yet",
    body: "You hear here when a split test starts or its orders come in.",
  },
  brands: {
    title: "Nothing about brands yet",
    body: "You hear here when a brand or a product has been read.",
  },
  archived: {
    title: "Nothing archived",
    body: "Archive a notification to keep it out of the way. It waits here.",
  },
};

/** A state of the list (loading, empty, the rows) coming in, and the one before it leaving. */
const SWAP = {
  initial: { opacity: 0, filter: "blur(3px)" },
  animate: {
    opacity: 1,
    filter: "blur(0px)",
    transition: { duration: 0.2, ease: EASE_HOUSE },
  },
  exit: {
    opacity: 0,
    filter: "blur(4px)",
    transition: { duration: 0.12, ease: EASE_OUT },
  },
} as const;

export type NotificationsPanelProps = {
  /** Undefined while loading (or when loading failed: see `failed`). */
  notifications: Notification[] | undefined;
  /** Loading failed and nothing is cached: say so, with Try again, instead of the skeleton. */
  failed?: boolean;
  onRetry?: () => void;
  /** Unread outside Archived. */
  unread: number;
  /** A row was opened (mark it read; close the tray). */
  onOpen: (note: Notification) => void;
  onMarkAllRead: () => void;
  /** Archive (or bring back) these: send the request. */
  onArchive: (ids: string[], archived: boolean) => void;
  /** The row's exit has played: move it in the list. */
  onSettle: (ids: string[], archived: boolean) => void;
  initialTab?: NotificationTab;
};

/**
 * The tray's content: "Notifications" and Mark all as read, the tabs (All with its unread count,
 * Pages, Publishing, Tests and Brands with a blue dot while they have unread, then Archived; the
 * underline slides between them), and the list.
 */
export function NotificationsPanel({
  notifications,
  failed = false,
  onRetry,
  unread,
  onOpen,
  onMarkAllRead,
  onArchive,
  onSettle,
  initialTab = "all",
}: NotificationsPanelProps) {
  const [tab, setTab] = useState<NotificationTab>(initialTab);
  // Rows playing their exit stay on their tab until it ends, whatever the cache says by then.
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const groupId = useId();
  const tabRefs = useRef(new Map<NotificationTab, HTMLButtonElement>());

  const unreadOn = (id: NotificationTab) =>
    id === "all"
      ? unread
      : id === "archived"
        ? 0
        : (notifications ?? []).filter(
            (note) => note.read_at === null && onTab(id, note),
          ).length;
  const visible = (notifications ?? []).filter(
    (note) => onTab(tab, note) || leaving.has(note.id),
  );

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const order = NOTIFICATION_TABS.map((t) => t.id);
    const index = order.indexOf(tab);
    const next =
      event.key === "ArrowRight"
        ? order[(index + 1) % order.length]
        : event.key === "ArrowLeft"
          ? order[(index - 1 + order.length) % order.length]
          : event.key === "Home"
            ? order[0]
            : event.key === "End"
              ? order.at(-1)
              : undefined;
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current.get(next)?.focus();
  }

  return (
    <LayoutGroup id={groupId}>
      <div className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 pt-3 pr-2.5 pb-1.5 pl-4">
          <h2 className="text-type-body-small font-medium text-heading-01">
            Notifications
          </h2>
          <button
            type="button"
            disabled={unread === 0}
            onClick={onMarkAllRead}
            className="rounded-sm px-1.5 py-1 text-type-caption-1 font-medium text-sub-text outline-none hover:bg-foreground-01 hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:text-heading-06 disabled:hover:bg-transparent"
          >
            Mark all as read
          </button>
        </div>
        <div
          role="tablist"
          aria-label="Kinds of notification"
          onKeyDown={moveTab}
          className="flex shrink-0 items-center gap-3 overflow-x-auto px-4 divider-b-half"
        >
          {NOTIFICATION_TABS.map(({ id, label }) => {
            const selected = tab === id;
            const count = unreadOn(id);
            return (
              <div key={id} className="flex shrink-0 items-center gap-3">
                {id === "archived" ? (
                  <span aria-hidden className="h-3 w-px bg-stroke-strong" />
                ) : null}
                <button
                  ref={(node) => {
                    if (node) tabRefs.current.set(id, node);
                    else tabRefs.current.delete(id);
                  }}
                  type="button"
                  role="tab"
                  id={`${groupId}-${id}`}
                  aria-selected={selected}
                  aria-controls={`${groupId}-panel`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(id)}
                  className="relative flex h-8.5 items-center gap-1 text-type-caption-1 font-medium text-heading-05 outline-none hover:text-heading-02 focus-visible:text-heading-01 aria-selected:text-heading-01"
                >
                  {label}
                  {count > 0 && id === "all" ? (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-spot-500-blue px-1 text-type-caption-2 leading-none text-on-dark tabular-nums">
                      {count > 99 ? "99+" : count}
                      <span className="sr-only"> unread</span>
                    </span>
                  ) : count > 0 ? (
                    // A group's tab: a dot while it has unread (the count would crowd the row).
                    <span className="size-1.5 rounded-full bg-spot-500-blue">
                      <span className="sr-only">, {count} unread</span>
                    </span>
                  ) : null}
                  {selected ? (
                    <motion.span
                      layoutId="notifications-tab"
                      aria-hidden
                      transition={SPRING_INDICATOR}
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-heading-01"
                    />
                  ) : null}
                </button>
              </div>
            );
          })}
        </div>
        {/* Moving between tabs (Clearlook's tray, owner 2026-12-08): rows the two tabs share glide
            to their new places, the others blur away as the new ones rise in, and the tray's
            height eases to the new list. */}
        <div
          role="tabpanel"
          id={`${groupId}-panel`}
          aria-labelledby={`${groupId}-${tab}`}
          className="flex min-h-0 flex-col"
        >
          <AutoHeight className="min-h-0">
            <AnimatePresence mode="popLayout" initial={false}>
              {notifications === undefined && failed ? (
                <motion.div key="failed" {...SWAP}>
                  <EmptyState
                    art="error"
                    size="inline"
                    title="Couldn't load notifications"
                    action={
                      onRetry ? (
                        <Button size="sm" variant="outline" onClick={onRetry}>
                          Try again
                        </Button>
                      ) : null
                    }
                  >
                    Check your connection. Nothing has been lost.
                  </EmptyState>
                </motion.div>
              ) : notifications === undefined ? (
                <motion.div key="loading" {...SWAP}>
                  <NotificationsSkeleton />
                </motion.div>
              ) : visible.length === 0 ? (
                <motion.div key={`empty-${tab}`} {...SWAP}>
                  <EmptyState
                    art={tab === "archived" ? "history" : "notifications"}
                    size="inline"
                    title={EMPTY[tab].title}
                  >
                    {EMPTY[tab].body}
                  </EmptyState>
                </motion.div>
              ) : (
                <motion.div key="list" {...SWAP}>
                  <PopoverScroll className="max-h-110">
                    <ul role="list" className="relative flex flex-col">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {visible.map((note, index) => (
                          <NotificationRow
                            key={note.id}
                            note={note}
                            index={index}
                            onOpen={() => onOpen(note)}
                            onLeave={async (archived, play) => {
                              setLeaving((ids) => new Set(ids).add(note.id));
                              onArchive([note.id], archived);
                              await play();
                              onSettle([note.id], archived);
                              setLeaving((ids) => {
                                const next = new Set(ids);
                                next.delete(note.id);
                                return next;
                              });
                            }}
                          />
                        ))}
                      </AnimatePresence>
                    </ul>
                  </PopoverScroll>
                </motion.div>
              )}
            </AnimatePresence>
          </AutoHeight>
        </div>
      </div>
    </LayoutGroup>
  );
}

/**
 * One notification: a blue dot while unread, its group's icon in a tile (a red cross on it when
 * the job failed), the title, what it was about, the error if any, then when and its group. The
 * whole row opens what it's about; Archive fades in on hover (150 ms). Archiving slides the row
 * 24 px right as it fades (200 ms), holds the gap 400 ms, then the rows below close up. Moving
 * between tabs, a row that stays glides to its new place (a spring with no bounce), one that
 * arrives rises 6 px out of a blur (240 ms, 25 ms after the row above), one that goes blurs away
 * (120 ms).
 */
function NotificationRow({
  ref,
  note,
  index,
  onOpen,
  onLeave,
}: {
  /** AnimatePresence's popLayout measures the leaving row through it. */
  ref?: Ref<HTMLLIElement>;
  note: Notification;
  index: number;
  onOpen: () => void;
  onLeave: (archived: boolean, play: () => Promise<void>) => Promise<void>;
}) {
  const [scope, animate] = useAnimate<HTMLLIElement>();
  const body = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const group = GROUPS[note.group];
  const GroupIcon = group.icon;
  const unread = note.read_at === null;
  const failed = note.kind === "job_failed";
  const archived = note.archived_at !== null;
  const time = formatDistanceToNowStrict(new Date(note.created_at), {
    addSuffix: true,
  });

  // The slide and fade play on the row's content, the closing up on the row itself, so they
  // never meet the row's own glide between tabs.
  async function play() {
    const row = scope.current;
    const content = body.current;
    if (!row || !content) return;
    if (reduced) {
      await animate(
        content,
        { opacity: 0 },
        { duration: 0.15, ease: EASE_OUT },
      );
      await animate(row, { height: 0 }, { duration: 0 });
      return;
    }
    await animate(
      content,
      { x: 24, opacity: 0 },
      { duration: 0.2, ease: EASE_OUT },
    );
    await animate(
      row,
      { height: 0 },
      { duration: 0.22, delay: 0.4, ease: EASE_IN_OUT },
    );
  }

  const content = (
    <>
      {unread ? <span className="sr-only">Unread: </span> : null}
      {note.title}
    </>
  );
  const stretch = "outline-none after:absolute after:inset-0";

  return (
    <motion.li
      ref={(node: HTMLLIElement | null) => {
        Object.assign(scope, { current: node });
        if (typeof ref === "function") ref(node);
        else if (ref) Object.assign(ref, { current: node });
      }}
      layout="position"
      initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
      animate={{
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        transition: {
          duration: 0.24,
          ease: EASE_HOUSE,
          delay: Math.min(index, 8) * 0.025,
        },
      }}
      exit={{
        opacity: 0,
        filter: "blur(4px)",
        transition: { duration: 0.12, ease: EASE_OUT },
      }}
      transition={{ layout: SPRING_INDICATOR }}
      className="relative overflow-hidden not-last:divider-b-half"
    >
      <div
        ref={body}
        className="group/note relative flex gap-2.5 py-3 pr-11 pl-4 hover:bg-foreground-01 has-focus-visible:bg-foreground-01 dark:hover:bg-foreground-02 dark:has-focus-visible:bg-foreground-02"
      >
        {unread ? (
          <span
            aria-hidden
            className="absolute top-5.25 left-1.5 size-1.5 rounded-full bg-spot-500-blue"
          />
        ) : null}
        <span className="relative flex size-7 shrink-0 items-center justify-center rounded-md bg-foreground-01 text-heading-02 group-hover/note:bg-surface-modal dark:bg-foreground-02 dark:text-icon-system">
          <GroupIcon aria-hidden className="size-3.5" />
          {failed ? (
            <span className="absolute -right-1 -bottom-1 flex size-3.5 items-center justify-center rounded-full bg-surface-modal">
              <StatusFailedIcon
                aria-hidden
                className="size-3 text-spot-500-red"
              />
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          {note.href ? (
            <Link
              href={note.href}
              onClick={onOpen}
              className={cn(
                "text-type-caption-1 font-medium text-heading-01",
                stretch,
              )}
            >
              {content}
            </Link>
          ) : (
            <button
              type="button"
              onClick={onOpen}
              className={cn(
                "text-left text-type-caption-1 font-medium text-heading-01",
                stretch,
              )}
            >
              {content}
            </button>
          )}
          {note.subject ? (
            <span className="truncate text-type-caption-1 text-heading-03">
              {note.subject}
            </span>
          ) : null}
          {note.body ? (
            <span
              className={cn(
                "line-clamp-2 text-type-caption-1",
                failed ? "text-text-danger" : "text-heading-05",
              )}
            >
              {note.body}
            </span>
          ) : null}
          <span className="text-type-caption-2 text-heading-05">
            <time dateTime={note.created_at}>{time}</time>
            {group.label ? ` · ${group.label}` : ""}
          </span>
        </span>
        <button
          type="button"
          disabled={busy}
          aria-label={
            archived ? `Move to inbox: ${note.title}` : `Archive: ${note.title}`
          }
          title={archived ? "Move to inbox" : "Archive"}
          onClick={() => {
            setBusy(true);
            void onLeave(!archived, play);
          }}
          className="absolute top-2.5 right-3 z-10 flex size-6 items-center justify-center rounded-sm text-icon-system opacity-0 transition-opacity duration-150 ease-out outline-none group-hover/note:opacity-100 hover:bg-foreground-02 hover:text-heading-01 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none dark:hover:bg-foreground-03 pointer-coarse:opacity-100"
        >
          {archived ? (
            <UnarchiveIcon aria-hidden className="size-3.5" />
          ) : (
            <ArchiveIcon aria-hidden className="size-3.5" />
          )}
        </button>
      </div>
    </motion.li>
  );
}

/** Rows in their shape while the list loads: the tile, the title, what it was about, the time. */
function NotificationsSkeleton() {
  return (
    <div aria-label="Loading notifications" className="flex flex-col">
      {[168, 132, 184].map((width) => (
        <div
          key={width}
          aria-hidden
          className="flex gap-2.5 py-3 pr-11 pl-4 not-last:divider-b-half"
        >
          <SkeletonMark size={28} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <SkeletonText className="text-type-caption-1" width={width} />
            <SkeletonText className="text-type-caption-1" width="70%" />
            <SkeletonText className="text-type-caption-2" width={96} />
          </span>
        </div>
      ))}
    </div>
  );
}
