import { z } from "zod";

/** Analytics (B1.6b, D159; worker app/models/analytics.py). Money arrives as decimal strings. */
const usd = z.union([z.string(), z.number()]).transform(Number);

export const analyticsRangeSchema = z.enum(["30d", "90d", "12m"]);
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;

const shareSchema = z.object({
  key: z.string(),
  label: z.string(),
  spend_usd: usd,
  /** Pages that spent (brands, templates) or calls made (kinds of call); D159. */
  count: z.number().default(0),
});
export type Share = z.infer<typeof shareSchema>;

// D159's fields default, so the page still loads against a worker that hasn't caught up.
const pointSchema = z.object({
  start: z.string(),
  spend_usd: usd,
  pages_built: z.number().default(0),
  pages_published: z.number().default(0),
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
  spend_usd: usd,
});
export type ActivityDay = z.infer<typeof activityDaySchema>;

export const analyticsSchema = z.object({
  range: analyticsRangeSchema,
  since: z.string(),
  bucket: z.enum(["day", "week", "month"]),
  spend_usd: usd,
  pages_built: z.number(),
  average_page_cost_usd: usd.nullable(),
  pages_published: z.number(),
  spend_over_time: z.array(pointSchema),
  by_brand: z.array(shareSchema),
  by_template: z.array(shareSchema),
  by_kind: z.array(shareSchema),
  pages_by_status: z.array(z.object({ status: z.string(), count: z.number() })),
  previous: z
    .object({
      spend_usd: usd,
      pages_built: z.number(),
      average_page_cost_usd: usd.nullable(),
      pages_published: z.number(),
    })
    .nullable()
    .default(null),
  activity: z.array(activityDaySchema).default([]),
  started: z.string().nullable().default(null),
});
export type Analytics = z.infer<typeof analyticsSchema>;
