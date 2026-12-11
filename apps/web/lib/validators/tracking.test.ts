import { describe, expect, it } from "vitest";

import { EMPTY_TRACKING, trackingFormSchema } from "./tracking";

describe("tracking codes (B15.6b, D172)", () => {
  it("keeps each code in its vendor's format, upper-casing Google's and TikTok's", () => {
    const parsed = trackingFormSchema.parse({
      meta_pixel_id: " 1234567890123456 ",
      ga4_id: "g-ab12cd34ef",
      gtm_id: "gtm-ab12cd3",
      tiktok_pixel_id: "c4abcdefghijklmnopqr",
      head_code: "  <script>/* consent */</script>\n",
    });
    expect(parsed).toEqual({
      meta_pixel_id: "1234567890123456",
      ga4_id: "G-AB12CD34EF",
      gtm_id: "GTM-AB12CD3",
      tiktok_pixel_id: "C4ABCDEFGHIJKLMNOPQR",
      head_code: "<script>/* consent */</script>",
    });
  });

  it("saves blank fields as none", () => {
    expect(trackingFormSchema.parse(EMPTY_TRACKING)).toEqual({
      meta_pixel_id: null,
      ga4_id: null,
      gtm_id: null,
      tiktok_pixel_id: null,
      head_code: null,
    });
  });

  it("explains a code in the wrong format", () => {
    const result = trackingFormSchema.safeParse({
      ...EMPTY_TRACKING,
      meta_pixel_id: "fb-123",
      ga4_id: "UA-12345-1",
      gtm_id: "G-AB12CD",
    });
    expect(result.success).toBe(false);
    const messages = result.error!.issues.map((i) => [i.path[0], i.message]);
    expect(messages).toEqual([
      [
        "meta_pixel_id",
        "A Meta Pixel ID is only digits, like 1234567890123456.",
      ],
      ["ga4_id", "A GA4 Measurement ID starts with G-, like G-AB12CD34EF."],
      ["gtm_id", "A Tag Manager ID starts with GTM-, like GTM-AB12CD3."],
    ]);
  });

  it("keeps custom code under 20,000 characters", () => {
    const result = trackingFormSchema.safeParse({
      ...EMPTY_TRACKING,
      head_code: "x".repeat(20_001),
    });
    expect(result.success).toBe(false);
  });
});
