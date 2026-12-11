import { z } from "zod";

/**
 * A brand's tracking codes (B15.6b, D172). The formats match the database's checks
 * (`brand_tracking`) and the worker's (`app/engines/tracking.py`); a blank field means none.
 */
export const HEAD_CODE_MAX = 20_000;

/** An optional code: trimmed (and upper-cased where the vendor's ids are), blank as null. */
function code(pattern: RegExp, message: string, upper: boolean) {
  return z
    .string()
    .trim()
    .transform((value) => (upper ? value.toUpperCase() : value))
    .refine((value) => value === "" || pattern.test(value), { message })
    .transform((value) => value || null);
}

export const trackingFormSchema = z.object({
  meta_pixel_id: code(
    /^[0-9]{6,20}$/,
    "A Meta Pixel ID is only digits, like 1234567890123456.",
    false,
  ),
  ga4_id: code(
    /^G-[A-Z0-9]{4,20}$/,
    "A GA4 Measurement ID starts with G-, like G-AB12CD34EF.",
    true,
  ),
  gtm_id: code(
    /^GTM-[A-Z0-9]{4,12}$/,
    "A Tag Manager ID starts with GTM-, like GTM-AB12CD3.",
    true,
  ),
  tiktok_pixel_id: code(
    /^[A-Z0-9]{10,30}$/,
    "A TikTok Pixel ID is letters and digits, like C4ABCDEFGHIJKLMNOPQR.",
    true,
  ),
  head_code: z
    .string()
    .trim()
    .max(HEAD_CODE_MAX, "Keep custom code under 20,000 characters.")
    .transform((value) => value || null),
});

/** What the form edits (strings; blank for none). */
export type TrackingFormInput = z.input<typeof trackingFormSchema>;
/** What is saved (null for none). */
export type TrackingCodes = z.output<typeof trackingFormSchema>;

export const EMPTY_TRACKING: TrackingFormInput = {
  meta_pixel_id: "",
  ga4_id: "",
  gtm_id: "",
  tiktok_pixel_id: "",
  head_code: "",
};

/** The brand's site on Vercel (worker GET /brands/{id}/site): its live pages and updates. */
export const siteStateSchema = z.object({
  brand_id: z.string(),
  vercel_connected: z.boolean(),
  live: z.array(
    z.object({ build_id: z.string(), key: z.string(), url: z.string() }),
  ),
  job_id: z.string().nullable().default(null),
  last_update: z
    .object({
      status: z.enum(["succeeded", "failed", "cancelled"]),
      finished_at: z.string(),
      error: z.string().nullable().default(null),
    })
    .nullable()
    .default(null),
  /** When the site last went out; codes saved after it aren't on the live pages yet. */
  deployed_at: z.string().nullable().default(null),
});
export type SiteState = z.infer<typeof siteStateSchema>;
