import { z } from "zod";

/**
 * Analytics (B1.6b, D159; worker app/models/analytics.py). Money arrives as decimal strings, and
 * only for Lander staff (D164): everyone else gets null, read here as 0, with `costs` false so the
 * page shows counts instead.
 */
const usd = z.union([z.string(), z.number()]).transform(Number);
const spend = z
  .union([z.string(), z.number()])
  .nullable()
  .default(null)
  .transform((v) => (v === null ? 0 : Number(v)));

export const analyticsRangeSchema = z.enum(["30d", "90d", "12m"]);
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;

const shareSchema = z.object({
  key: z.string(),
  label: z.string(),
  spend_usd: spend,
  /**
   * Pages that spent (brands, templates) or calls made (kinds of call), D159; for customers
   * (D164), pages built in the period.
   */
  count: z.number().default(0),
});
export type Share = z.infer<typeof shareSchema>;

// D159's fields default, so the page still loads against a worker that hasn't caught up.
const pointSchema = z.object({
  start: z.string(),
  spend_usd: spend,
  pages_built: z.number().default(0),
  pages_published: z.number().default(0),
  // D164: the bucket's pages approved (or published) now, and the edits made in it.
  pages_approved: z.number().default(0),
  edits: z.number().default(0),
  average_page_cost_usd: usd.nullable().default(null),
  by_kind: z.record(z.string(), usd).default({}),
});
export type AnalyticsPoint = z.infer<typeof pointSchema>;

const activityDaySchema = z.object({
  day: z.string(),
  built: z.number(),
  edited: z.number(),
  approved: z.number(),
  published: z.number(),
  spend_usd: spend,
});
export type ActivityDay = z.infer<typeof activityDaySchema>;

export const analyticsSchema = z.object({
  range: analyticsRangeSchema,
  since: z.string(),
  bucket: z.enum(["day", "week", "month"]),
  /** D164: the amounts are filled in (Lander staff); without them, the counts view. */
  costs: z.boolean().default(false),
  spend_usd: spend,
  pages_built: z.number(),
  average_page_cost_usd: usd.nullable(),
  pages_published: z.number(),
  pages_approved: z.number().default(0),
  edits: z.number().default(0),
  spend_over_time: z.array(pointSchema),
  by_brand: z.array(shareSchema),
  by_template: z.array(shareSchema),
  by_kind: z.array(shareSchema),
  pages_by_status: z.array(z.object({ status: z.string(), count: z.number() })),
  previous: z
    .object({
      spend_usd: spend,
      pages_built: z.number(),
      average_page_cost_usd: usd.nullable().default(null),
      pages_published: z.number(),
      pages_approved: z.number().default(0),
      edits: z.number().default(0),
    })
    .nullable()
    .default(null),
  activity: z.array(activityDaySchema).default([]),
  started: z.string().nullable().default(null),
});
export type Analytics = z.infer<typeof analyticsSchema>;
