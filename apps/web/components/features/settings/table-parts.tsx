"use client";

import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SearchIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { RowMoreIcon } from "@/components/ui/lp-icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** A row menu's panel and items (Members, B6.3; the admin tables, B10.2a). */
export const MENU =
  "flex min-w-40 flex-col gap-0.5 rounded-sm bg-surface-modal p-0.5 shadow-float edge-hairline";
export const ITEM =
  "rounded-xsm px-1 py-0.5 text-type-caption-1 font-medium text-heading-02 focus:bg-foreground-03 focus:text-heading-02";
export const DANGER =
  "rounded-xsm px-1 py-0.5 text-type-caption-1 font-medium text-text-danger focus:bg-foreground-03 focus:text-text-danger";

/** The ⋯ at the end of a row, as on the Pages list: shown on row hover, keyboard focus or touch. */
export function RowMenuButton({ label }: { label: string }) {
  return (
    <DropdownMenuTrigger asChild>
      <button
        type="button"
        aria-label={`Actions for ${label}`}
        className="inline-flex size-4.5 items-center justify-center rounded-xsm bg-foreground-03 text-body opacity-0 outline-none group-hover/row:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:opacity-100 data-open:opacity-100"
      >
        <RowMoreIcon />
      </button>
    </DropdownMenuTrigger>
  );
}

/** A row's status, with its date on hover (and for screen readers). */
export function Status({
  label,
  when,
  danger = false,
}: {
  label: string;
  when: string | null;
  danger?: boolean;
}) {
  const text = (
    <span className={danger ? "text-text-danger" : "text-heading-05"}>
      {label}
      {when ? <span className="sr-only">{`, ${when}`}</span> : null}
    </span>
  );
  if (!when) return text;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{text}</TooltipTrigger>
      <TooltipContent>{when}</TooltipContent>
    </Tooltip>
  );
}

/** A table toolbar's search box (Quality's). */
export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1 sm:max-w-56 sm:flex-none sm:basis-56">
      <SearchIcon
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-icon-system"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder="Search"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-7 rounded-sm pr-2 pl-7"
      />
    </div>
  );
}
