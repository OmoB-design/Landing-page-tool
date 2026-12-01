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
});
export type SplitVersion = z.infer<typeof splitVersionSchema>;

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
    }),
  ),
});
export type SplitTestState = z.infer<typeof splitTestStateSchema>;

export const splitStartedSchema = z.object({ test_id: z.uuid() });

/** The bodies the web's route handlers accept. */
export const splitStartBodySchema = z.object({
  build_ids: z.array(z.uuid()).min(2).max(4),
  name: z.string().trim().max(80).optional(),
});
export const splitEndBodySchema = z.object({ winner: splitLetterSchema });
