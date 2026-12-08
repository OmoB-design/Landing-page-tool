"use client";

import Link from "next/link";
import {
  type KeyboardEvent,
  type ReactNode,
  createContext,
  use,
  useRef,
  useState,
} from "react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { GroupChevronIcon } from "@/components/ui/lp-icons";
import { cn } from "@/lib/utils";

import {
  LIST_BAND,
  LIST_ROW,
  LIST_ROW_CARD,
  LIST_ROWS,
  LIST_TRAY,
} from "./list-classes";

// Lists in trays (DESIGN.md §2; owner's Figma, 8 Dec 2026; the classes in ./list-classes). Each
// group is a Dashboard-grey tray holding a white 30 px header card, then 40 px rows with 12 px
// corners, 2 px apart, a hairline between them. Flat lists are the same tray without the card.
// Keyboard: ↑/↓ move between group headers and rows, Home/End jump to the ends, Enter opens a
// row, and Enter/Space on a group header collapses or expands it.

const NAV_ITEM = "[data-list-nav]";

/** Whether the list's rows keep room for a fold chevron, so their icons line up (Figma batch). */
const FoldSlot = createContext(false);

/** Moves focus between the list's headers and rows in response to arrow keys. */
export function GroupedList({
  label,
  foldSlot = false,
  children,
}: {
  /** Accessible name, e.g. "Pages by status". */
  label: string;
  /** Some row folds its children away: every top-level row keeps the chevron's 18 px. */
  foldSlot?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || !ref.current) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(
      ref.current.querySelectorAll<HTMLElement>(NAV_ITEM),
    );
    // Only when focus is on a header or row: menus opened from a row also bubble keys here.
    const index = items.indexOf(event.target as HTMLElement);
    if (index === -1) return;

    const last = items.length - 1;
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? last
          : event.key === "ArrowDown"
            ? Math.min(index + 1, last)
            : Math.max(index - 1, 0);
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <FoldSlot value={foldSlot}>
      <div
        ref={ref}
        role="group"
        aria-label={label}
        onKeyDown={handleKeyDown}
        // Figma: trays sit 16 px apart.
        className="flex flex-col gap-4"
      >
        {children}
      </div>
    </FoldSlot>
  );
}

/** A flat list in its tray: no header card, rows straight away. */
export function ListTray({
  label,
  children,
}: {
  /** The rows' accessible name, when the surrounding GroupedList's isn't enough. */
  label?: string;
  children: ReactNode;
}) {
  return (
    <div className={LIST_TRAY}>
      <ul role="list" aria-label={label} className={LIST_ROWS}>
        {children}
      </ul>
    </div>
  );
}

type ListGroupProps = {
  label: string;
  count: number;
  /** Status glyph shown before the label (drawn 16 px: its ring is Figma's 14). */
  glyph?: ReactNode;
  defaultOpen?: boolean;
  /** The rows' accessible name (the batch screen: "Pages in this batch"). */
  rowsLabel?: string;
  children: ReactNode;
};

/** A collapsible group: its tray, the header card, then its rows. */
export function ListGroup({
  label,
  count,
  glyph,
  defaultOpen = true,
  rowsLabel,
  children,
}: ListGroupProps) {
  return (
    <Collapsible defaultOpen={defaultOpen} asChild>
      <section className={LIST_TRAY}>
        <h2>
          <CollapsibleTrigger
            data-list-nav=""
            className={cn(LIST_BAND, "group -outline-offset-2")}
          >
            <span className="flex items-center gap-0.5">
              {glyph}
              <span>{label}</span>
            </span>
            <span className="min-w-5.75 rounded-lg bg-foreground-01 px-1 text-center text-type-caption-1 font-medium text-heading-03 tabular-nums">
              {count}
            </span>
            <GroupChevronIcon className="size-4 text-icon-system transition-transform duration-150 ease-out group-data-closed:-rotate-90 motion-reduce:transition-none" />
          </CollapsibleTrigger>
        </h2>
        <CollapsibleContent className="overflow-hidden">
          {/* Figma: rows 2 px apart, the first 2 px under the header card. */}
          <ul
            role="list"
            aria-label={rowsLabel}
            className={cn(LIST_ROWS, "pt-0.5")}
          >
            {children}
          </ul>
        </CollapsibleContent>
      </section>
    </Collapsible>
  );
}

type ListRowProps = {
  href: string;
  title: ReactNode;
  /** Left of the title: type glyph, key label. */
  leading?: ReactNode;
  /** Right side, inside the link: badges, cost, time, avatar. */
  meta?: ReactNode;
  /** A row menu, outside the link; shown on hover and keyboard focus. */
  actions?: ReactNode;
  /** 1 for a child row (a copy), 56 px in. */
  level?: 0 | 1;
  /** A child row's place among its siblings: draws its branch from the parent (B7.1). */
  branch?: { first: boolean; last: boolean };
  /** Nested child rows. */
  children?: ReactNode;
  /** Children that fold away under a chevron before the row's icon, with its two labels. */
  fold?: { show: string; hide: string };
  /** A mouse came onto the row or left it (a batch folder's animation, B3.5b). */
  onHoverChange?: (hovered: boolean) => void;
};

/**
 * One 40 px row (Figma: Page List in a tray): 16 px in, a hairline below, Foreground-02 on hover.
 * The whole row is a link, with an optional menu after it, 12 px from the meta. A page with copies
 * is a white card like the group's header (Figma batch), its chevron 16 px in before its icon;
 * the copies hang from it as a tree (B7.1, owner 2026-11-10), 56 px in.
 */
export function ListRow({
  href,
  title,
  leading,
  meta,
  actions,
  level = 0,
  branch,
  children,
  fold,
  onHoverChange,
}: ListRowProps) {
  const [open, setOpen] = useState(true);
  const slot = use(FoldSlot);
  const card = Boolean(fold && children);
  return (
    <li className={branch ? "group/branch relative" : undefined}>
      <div
        data-row=""
        // A mouse only: touch fires hover on tap.
        onPointerEnter={
          onHoverChange
            ? (event) => event.pointerType === "mouse" && onHoverChange(true)
            : undefined
        }
        onPointerLeave={
          onHoverChange
            ? (event) => event.pointerType === "mouse" && onHoverChange(false)
            : undefined
        }
        className={card ? LIST_ROW_CARD : LIST_ROW}
      >
        {fold && children ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? fold.hide : fold.show}
            onClick={() => setOpen(!open)}
            // The 12 px chevron 16 px in (Figma), in a 24 px target that stops at the icon.
            className="absolute inset-y-0 left-2.5 z-10 flex w-6 items-center justify-center rounded-xsm text-icon-system outline-none hover:text-heading-01 focus-visible:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <GroupChevronIcon
              className={cn(
                "transition-transform duration-150 ease-out motion-reduce:transition-none",
                !open && "-rotate-90",
              )}
            />
          </button>
        ) : null}
        <Link
          href={href}
          data-list-nav=""
          className={cn(
            "flex h-full min-w-0 flex-1 items-center gap-3 rounded-item -outline-offset-2",
            level === 1 ? "pl-14" : slot ? "pl-8.5" : "pl-4",
          )}
        >
          {leading}
          <span className="min-w-0 flex-1 truncate text-type-body-small font-medium text-heading-01">
            {title}
          </span>
          {meta ? (
            <span className="hidden shrink-0 items-center gap-3 md:flex">
              {meta}
            </span>
          ) : null}
        </Link>
        {actions ? <div className="flex shrink-0">{actions}</div> : null}
      </div>
      {branch ? <Branch {...branch} /> : null}
      {children && (open || !fold) ? (
        <ul role="list" className="flex flex-col gap-0.5 pt-0.5">
          {children}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * A copy's branch (B7.1; Figma batch): from just under its original's icon (its middle, 44 px in)
 * down to the copy's middle, turning on a 6 px curve to stop 2 px short of the copy's icon (56 px
 * in); the line goes on down to the next copy unless this is the last. A hovered copy's branch
 * turns dark.
 */
function Branch({ first, last }: { first: boolean; last: boolean }) {
  const line =
    "pointer-events-none absolute left-11 border-tree-line transition-colors duration-150 ease-out group-hover/branch:border-heading-01 motion-reduce:transition-none";
  return (
    <>
      <span
        aria-hidden
        className={cn(
          line,
          "w-2.5 rounded-bl-sm border-b border-l",
          first ? "-top-2.25 h-7.5" : "-top-0.5 h-5.75",
        )}
      />
      {last ? null : (
        <span aria-hidden className={cn(line, "top-5 bottom-0 border-l")} />
      )}
    </>
  );
}
