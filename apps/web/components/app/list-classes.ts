// Lists in trays (DESIGN.md §2; owner's Figma, 8 Dec 2026: All Pages 84:4699, Pages/Batch
// 1096:22817, Tests/List - Dark 1084:19120). Plain strings, so server components (skeletons) and
// the client list share them.

/** The grey tray around a group or a flat list (Figma: Surface/Dashboard, 14 px corners, 4 px in). */
export const LIST_TRAY = "rounded-well bg-dashboard p-1";

/** The rows inside a tray: 2 px apart, and no hairline under the last (`list-rows`). */
export const LIST_ROWS = "list-rows flex flex-col gap-0.5";

/**
 * The header card of a group (Figma: List / Group band): 30 px, white, 10 px corners, a 0.5 px
 * Stroke-Strong edge inside and the panel shadow; 16 px in, the status icon (14 px), the label in
 * 13 px medium, the count in a pill and a 16 px chevron, 4 px apart.
 */
export const LIST_BAND =
  "flex h-7.5 w-full items-center gap-1 rounded-lg bg-surface-primary pl-4 text-left text-type-body-small font-medium text-heading-01 shadow-panel ring-half ring-stroke-strong ring-inset";

/**
 * A 40 px row (Figma: Page List in a tray): 12 px corners, a straight 0.5 px hairline below
 * (row-line; owner 2026-12-10), Foreground-02 on hover (Foreground-01 in dark, Figma Tests/List -
 * Dark). Rows of their own making (Brands, Products, Offers) use it too, with `data-row` on them.
 */
export const LIST_ROW =
  "group/row relative flex h-10 items-center gap-3 rounded-item pr-4 row-line hover:bg-foreground-02 has-focus-visible:bg-foreground-02 dark:hover:bg-foreground-01 dark:has-focus-visible:bg-foreground-01";

/** A page with copies: a white card like the header (Figma batch, TBK-6). */
export const LIST_ROW_CARD =
  "group/row relative flex h-10 items-center gap-3 rounded-lg bg-surface-primary pr-4 shadow-panel ring-half ring-stroke-strong ring-inset hover:bg-foreground-01 has-focus-visible:bg-foreground-01";
