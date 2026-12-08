import { type ReactNode, useId } from "react";

import { cn } from "@/lib/utils";

/**
 * A titled tray around a white sheet (owner's Figma, Tests/Running - winning 1084:18473; D157):
 * Surface/Brief-Card with a 0.7 px Stroke edge and 12 px corners, the title in 13 px medium 10 px
 * in, then the sheet (Surface-Primary, 10 px corners, a 0.5 px Stroke-Strong edge and the panel
 * shadow), 2 px from the tray's sides and bottom; a note under the sheet in 12 px Sub-Text.
 *
 * The sheet's edge is drawn outside it so the rows inside (Brief-Row) never cover it.
 */
export function Tray({
  title,
  action,
  note,
  className,
  sheetClassName,
  children,
}: {
  title: ReactNode;
  /** Beside the title, on the right. */
  action?: ReactNode;
  /** Under the sheet. */
  note?: ReactNode;
  className?: string;
  sheetClassName?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col rounded-item bg-brief-card px-0.5 pb-0.5 ring-thin ring-stroke ring-inset",
        className,
      )}
    >
      <div className="flex min-h-9 items-center gap-1.5 px-2.5 py-2">
        <h2
          id={id}
          className="min-w-0 flex-1 text-type-body-small leading-5 font-medium text-heading-01"
        >
          {title}
        </h2>
        {action}
      </div>
      <div className="flex flex-1 flex-col gap-1">
        <div
          className={cn(
            "overflow-hidden rounded-lg bg-surface-primary shadow-panel ring-half ring-stroke-strong",
            sheetClassName,
          )}
        >
          {children}
        </div>
        {note ? (
          <div className="flex flex-col gap-0.5 px-2 text-type-caption-1 text-sub-text">
            {note}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * A sheet's table (Figma 1109:26337): a header row in 12 px Heading-06 (27 px: Figma's 26 px row
 * plus the sheet's 0.5 px edges), then 36 px rows on Brief-Row with a 0.5 px hairline between them;
 * the page column, then equal number columns (`grid-sheet`, `--cols`). Rows and cells carry table
 * roles, so it reads as a table. Narrower than 600 px, it scrolls sideways.
 */
export const SHEET_SCROLL = "overflow-x-auto";
export const SHEET_TABLE = "flex min-w-150 flex-col";
export const SHEET_HEAD =
  "grid-sheet h-6.75 items-center px-2 text-type-caption-1 text-heading-06 divider-b-half";
export const SHEET_ROW =
  "grid-sheet h-9 items-center bg-brief-row px-2 text-type-caption-1 font-medium text-heading-04 tabular-nums not-last:divider-b-half";
