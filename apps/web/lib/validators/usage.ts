import { z } from "zod";

/**
 * What the workspace has used (B15.2, D164), shown in place of what it cost: pages started this
 * calendar month (UTC, trashed ones included) and Buddy requests left in the coming hour (null when
 * Buddy has no hourly cap).
 */
export const usageSchema = z.object({
  pages_this_month: z.number().int(),
  buddy_requests_left: z.number().int().nullable(),
  buddy_requests_per_hour: z.number().int().nullable(),
});
export type Usage = z.infer<typeof usageSchema>;

/** "3 pages", "1 page". */
export function pagesMade(count: number): string {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}
