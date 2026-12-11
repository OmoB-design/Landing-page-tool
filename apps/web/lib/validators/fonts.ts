import { z } from "zod";

/** A Google Fonts family a brand font is picked from (B15.4b, D168). */
export const fontFamilySchema = z.object({
  family: z.string(),
  category: z.string(),
});
export type FontFamily = z.infer<typeof fontFamilySchema>;

export const fontListSchema = z.array(fontFamilySchema);

/** Google Fonts' categories, as the picker says them. */
export function fontKind(category: string): string {
  switch (category) {
    case "Sans Serif":
      return "Sans serif";
    case "Handwriting":
      return "Script";
    case "Monospace":
      return "Mono";
    default:
      return category;
  }
}

/** The address that loads one family in the app, for the picker's sample (regular weight only). */
export function sampleHref(family: string): string {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}&display=swap`;
}
