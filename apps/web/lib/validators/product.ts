import { z } from "zod";

// Products (BUILD_SPEC §7.2): the edit form, the JSON columns written by the worker's
// product_pull job (services/worker/app/models/product.py) and the cached briefing (§7.5).

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Keep it under ${max} characters.` });
const amount = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{1,9}(\.\d{1,2})?$/.test(value), {
    error: "Use a number like 24 or 24.99.",
  });

/** The URL pasted into "Add product". */
export const productUrlSchema = z
  .string()
  .trim()
  .regex(/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i, {
    error: "Enter the product's page, e.g. https://brand.com/products/name",
  });

export const productFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: "Enter the product name." })
      .max(200),
    url: z
      .string()
      .trim()
      .refine((value) => value === "" || /^https?:\/\/\S+\.\S+/.test(value), {
        error: "Enter a full address, e.g. https://brand.com/products/name",
      }),
    currency: z
      .string()
      .trim()
      .regex(/^([A-Za-z]{3})?$/, { error: "Use a 3-letter code like USD." }),
    price: amount,
    sale_price: amount,
    description: text(3000),
    usps: text(2000),
    specs: text(3000),
    selling_context: text(1200),
  })
  .refine(
    (values) =>
      values.sale_price === "" ||
      values.price === "" ||
      Number(values.sale_price) < Number(values.price),
    {
      path: ["sale_price"],
      error: "The sale price should be lower than the regular price.",
    },
  );
export type ProductFormValues = z.infer<typeof productFormSchema>;

const money = z.string().nullable().catch(null);

export const productImageSchema = z.object({
  source_url: z.string(),
  alt: z.string().nullable().catch(null),
  asset_id: z.string().nullable().catch(null),
});
export const productVariantSchema = z.object({
  name: z.string(),
  options: z.record(z.string(), z.string()).catch({}),
  price: money,
  compare_at_price: money,
  available: z.boolean().nullable().catch(null),
  image_asset_id: z.string().nullable().catch(null),
});
export const pricingLineSchema = z.object({
  label: z.string(),
  group: z.string().nullable().catch(null),
  price: money,
  compare_at_price: money,
});
export const productSpecSchema = z.object({
  label: z.string(),
  value: z.string(),
});

/** A JSON column as a list of items, skipping any that don't parse. */
export function jsonList<T>(schema: z.ZodType<T>, value: unknown): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export type ProductImage = z.infer<typeof productImageSchema>;
export type ProductVariant = z.infer<typeof productVariantSchema>;
export type PricingLine = z.infer<typeof pricingLineSchema>;
export type ProductSpec = z.infer<typeof productSpecSchema>;

/** What a finished product_pull job returns. */
export const productPullResultSchema = z.object({
  product_id: z.string(),
  brand_id: z.string(),
  name: z.string(),
  created: z.boolean(),
  pull_source: z.string(),
  ai: z.enum(["mock", "live"]),
  warnings: z.array(z.string()),
});

export const briefingSchema = z.object({
  audiences: z.array(z.object({ name: z.string(), description: z.string() })),
  benefits: z.array(z.string()),
  features: z.array(z.string()),
  objections: z.array(z.string()),
});
export type Briefing = z.infer<typeof briefingSchema>;

// Products by hand (B15.4a, D166) ─────────────────────────────────────────────

/** The currencies offered when adding a product by hand (the store's own code otherwise). */
export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "NGN"] as const;

/** "Add by hand": what a page needs to sell the product. Specs and selling points come later,
 * on the product page. */
export const manualProductFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: "Enter the product name." })
      .max(200, { error: "Keep it under 200 characters." }),
    price: amount,
    sale_price: amount,
    currency: z
      .string()
      .trim()
      .regex(/^[A-Z]{3}$/, { error: "Choose a currency." }),
    description: text(3000),
    url: z
      .string()
      .trim()
      .refine((value) => value === "" || /^https?:\/\/\S+\.\S+/.test(value), {
        error: "Enter a full address, e.g. https://brand.com/products/name",
      }),
  })
  .refine((values) => values.sale_price === "" || values.price !== "", {
    path: ["price"],
    error: "Add the regular price too.",
  })
  .refine(
    (values) =>
      values.sale_price === "" ||
      values.price === "" ||
      Number(values.sale_price) < Number(values.price),
    {
      path: ["sale_price"],
      error: "The sale price should be lower than the regular price.",
    },
  );
export type ManualProductFormValues = z.infer<typeof manualProductFormSchema>;

/** POST /api/brands/[brandId]/products: the form, with empty fields left out. */
export const manualProductRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  price: z.string().nullable(),
  sale_price: z.string().nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  description: z.string().max(5000).nullable(),
  url: z.string().max(2000).nullable(),
});
export type ManualProductRequest = z.infer<typeof manualProductRequestSchema>;

export function manualProductRequest(
  values: ManualProductFormValues,
): ManualProductRequest {
  const or = (value: string) => (value.trim() === "" ? null : value.trim());
  return {
    name: values.name.trim(),
    price: or(values.price),
    sale_price: or(values.sale_price),
    currency: values.currency,
    description: or(values.description),
    url: or(values.url),
  };
}

export const manualProductCreatedSchema = z.object({
  id: z.string(),
  handle: z.string(),
});

/** POST /api/products/[productId]/photos: a picture prepared in the browser (lib/pages/images). */
export const productPhotoUploadSchema = z.object({
  data_url: z
    .string()
    .max(6_000_000, { error: "That picture is too large. Try one under 4 MB." })
    .regex(/^data:image\/(png|jpeg|webp);base64,/, {
      error: "Pictures must be PNG, JPEG or WebP.",
    }),
});

/** PUT /api/products/[productId]/photos: the photos in their new order; left out = removed. */
export const productPhotoOrderSchema = z.object({
  photos: z.array(z.string().min(1)).max(200),
});

export const productPhotoSchema = z.object({
  source_url: z.string(),
  asset_id: z.string().nullable(),
  alt: z.string().nullable(),
  url: z.string().nullable(),
});
export type ProductPhoto = z.infer<typeof productPhotoSchema>;
export const productPhotosSchema = z.object({
  photos: z.array(productPhotoSchema),
});

/** A product can have up to this many photos (the worker's MAX_PHOTOS). */
export const MAX_PHOTOS = 24;
