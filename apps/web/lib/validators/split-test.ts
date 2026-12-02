import { z } from "zod";

/** Split tests (B8.1a, D151): what the worker's /split-tests and split-candidates return. */

export const splitLetterSchema = z.enum(["a", "b", "c", "d"]);
export type SplitLetter = z.infer<typeof splitLetterSchema>;

export const livePageSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  title: z.string(),
  url: z.string(),
  /** A copy of the page, the page it was copied from, or another copy of it. */
  family: z.boolean(),
  /** The test it's in now (it can't join another), e.g. "BRE-T1". */
  in_test: z.string().nullable(),
});
export type LivePage = z.infer<typeof livePageSchema>;

export const splitCandidatesSchema = z.object({
  page: livePageSchema.nullable(),
  /** Why the page can't start a test now (not live, Vercel not connected, …). */
  reason: z.string().nullable(),
  others: z.array(livePageSchema),
  /** The test the page is in now, if any. */
  active: z
    .object({
      id: z.uuid(),
      key: z.string(),
      name: z.string(),
      status: z.string(),
    })
    .nullable(),
});
export type SplitCandidates = z.infer<typeof splitCandidatesSchema>;

export const splitStatusSchema = z.enum([
  "starting",
  "running",
  "ending",
  "ended",
  "failed",
]);
export type SplitStatus = z.infer<typeof splitStatusSchema>;

export const splitVersionSchema = z.object({
  letter: splitLetterSchema,
  build_id: z.uuid().nullable(),
  key: z.string(),
  title: z.string().nullable(),
  url: z.string().nullable(),
  live: z.boolean(),
  /** Published again since the test started: its numbers mix the two. */
  changed: z.boolean(),
  visitors: z.number().int(),
  views: z.number().int(),
  clickers: z.number().int(),
  /** Its chance to have the best click rate (D152), or purchase rate once the test judges on
   * purchases (D153); null while it's too early to tell. */
  chance_best: z.number().nullable(),
  /** Orders traced to it in the brand's Shopify store, and their total (B8.2). */
  orders: z.number().int().default(0),
  revenue: z.number().default(0),
});
export type SplitVersion = z.infer<typeof splitVersionSchema>;

/** Who's ahead and how sure (D152). */
export const splitVerdictSchema = z.object({
  kind: z.enum(["too_early", "too_close", "ahead", "winning"]),
  letter: splitLetterSchema.nullable(),
  chance: z.number().nullable(),
  /** While too early: the version furthest from 100 visitors, how many it needs, and the store
   * clicks the test still needs. */
  need_letter: splitLetterSchema.nullable(),
  need_visitors: z.number().int(),
  need_clicks: z.number().int(),
  /** Judged on store clicks, or on purchases once the test has 10 traced orders (D153). */
  basis: z.enum(["clicks", "purchases"]).default("clicks"),
});
export type SplitVerdict = z.infer<typeof splitVerdictSchema>;

export const splitTestStateSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  brand_id: z.uuid(),
  brand: z.string(),
  status: splitStatusSchema,
  url: z.string().nullable(),
  error: z.string().nullable(),
  winner_letter: splitLetterSchema.nullable(),
  job_id: z.uuid().nullable(),
  created_at: z.string(),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
  versions: z.array(splitVersionSchema),
  days: z.array(
    z.object({
      day: z.string(),
      letter: splitLetterSchema,
      visitors: z.number().int(),
      views: z.number().int(),
      clickers: z.number().int(),
      orders: z.number().int().default(0),
    }),
  ),
  verdict: splitVerdictSchema,
  /** Purchases from the brand's Shopify store (B8.2, D153). */
  purchases: z.object({
    counting: z.boolean(),
    /** Why it isn't counting (no store, no read_orders, Shopify refusing), or a note. */
    reason: z.string().nullable(),
    checked_at: z.string().nullable(),
    /** Orders Shopify hasn't traced to a visit yet. */
    pending: z.number().int(),
    currency: z.string().nullable(),
  }),
});
export type SplitTestState = z.infer<typeof splitTestStateSchema>;
export type SplitDay = SplitTestState["days"][number];

/** The Tests list (B8.1b). */
export const splitTestRowSchema = z.object({
  id: z.uuid(),
  key: z.string(),
  name: z.string(),
  brand_id: z.uuid(),
  brand: z.string(),
  status: splitStatusSchema,
  winner_letter: splitLetterSchema.nullable(),
  pages: z.array(z.string()),
  visitors: z.number().int(),
  orders: z.number().int().default(0),
  created_at: z.string(),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
  /** Running tests only. */
  verdict: splitVerdictSchema.nullable(),
});
export type SplitTestRow = z.infer<typeof splitTestRowSchema>;
export const splitTestListSchema = z.object({
  tests: z.array(splitTestRowSchema),
});

/** Pages in a test that's starting, running or ending, with the test. */
export const pageTestsSchema = z.array(
  z.object({
    build_id: z.uuid(),
    test_id: z.uuid(),
    key: z.string(),
    status: splitStatusSchema,
  }),
);
export type PageTests = z.infer<typeof pageTestsSchema>;

export const splitStartedSchema = z.object({ test_id: z.uuid() });

/** The bodies the web's route handlers accept. */
export const splitStartBodySchema = z.object({
  build_ids: z.array(z.uuid()).min(2).max(4),
  name: z.string().trim().max(80).optional(),
});
export const splitEndBodySchema = z.object({ winner: splitLetterSchema });
