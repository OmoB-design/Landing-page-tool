"use client";

import { AnimatePresence, motion } from "motion/react";
import { type ComponentProps, useState } from "react";

import { HeaderBellIcon } from "@/components/ui/lp-icons";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { MorphText } from "@/components/ui/text-morph";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useArchiveNotifications,
  useMarkNotificationsRead,
  useNotifications,
} from "@/lib/queries/notifications";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

import { NotificationsPanel, TRAY_SHELL } from "./notifications-tray";

/** The tray in its popover: grows from the bell, never taller or wider than the window allows. */
const TRAY = cn(
  TRAY_SHELL,
  "max-h-(--radix-popover-content-available-height) max-w-(--radix-popover-content-available-width) gap-0 p-0 data-open:animate-tray-in data-closed:animate-tray-out motion-reduce:data-open:animate-tray-fade-in motion-reduce:data-closed:animate-tray-fade-out",
);

/**
 * Notifications in the page header (owner's Figma, 8 Dec 2026: Tests/List - Dark): the bell and
 * its count, and the tray. Opening it marks nothing read.
 */
export function NotificationsButton() {
  const { data, isError, refetch } = useNotifications();
  const markRead = useMarkNotificationsRead();
  const archive = useArchiveNotifications();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const unread = data?.unread ?? 0;
  // The count appears after hydration (the server has no notifications data).
  const showUnread = hydrated && unread > 0;
  const label = showUnread
    ? `Notifications, ${unread} unread`
    : "Notifications";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <BellButton count={showUnread ? unread : 0} aria-label={label} />
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className={TRAY}
      >
        <NotificationsPanel
          notifications={data?.notifications}
          failed={isError}
          onRetry={() => void refetch()}
          unread={unread}
          onOpen={(note) => {
            if (note.read_at === null) markRead.mutate([note.id]);
            if (note.href) setOpen(false);
          }}
          onMarkAllRead={() => markRead.mutate(undefined)}
          onArchive={(ids, archived) => archive.mutate({ ids, archived })}
          onSettle={archive.settle}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * The bell (owner's Figma, 8 Dec 2026): 16 px in a 32 px box, with a 12 px blue count at its top
 * right ("9+" past nine) that springs in as on Clearlook (0.3 s from 25 % and a 4 px blur) and
 * rolls when it changes. No count at 0.
 */
export function BellButton({
  count,
  className,
  ...props
}: { count: number } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "relative flex size-8 items-center justify-center rounded-sm text-icon-system outline-none hover:bg-foreground-02 hover:text-icon-nav-active focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-foreground-01 aria-expanded:text-icon-nav-active",
        className,
      )}
    >
      <HeaderBellIcon className="size-4" />
      <AnimatePresence initial={false}>
        {count > 0 ? (
          <motion.span
            key="count"
            aria-hidden
            data-count
            initial={{ scale: 0.25, opacity: 0, filter: "blur(4px)" }}
            animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
            exit={{
              scale: 0.25,
              opacity: 0,
              filter: "blur(4px)",
              transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] },
            }}
            transition={{ type: "spring", duration: 0.3, bounce: 0.3 }}
            // Figma: 12 px, 10 px right of the bell's left and 6 px above its top.
            className="absolute top-0.5 left-4.5 flex h-3 min-w-3 items-center justify-center rounded-full bg-spot-500-blue px-0.75 text-type-caption-3 leading-none font-medium text-on-dark tabular-nums"
          >
            <MorphText>{count > 9 ? "9+" : String(count)}</MorphText>
          </motion.span>
        ) : null}
      </AnimatePresence>
    </button>
  );
}
