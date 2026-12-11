"use server";

import { z } from "zod";

import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import {
  type TrackingFormInput,
  trackingFormSchema,
} from "@/lib/validators/tracking";

export type TrackingActionResult = {
  ok?: true;
  error?: string;
  fieldErrors?: Partial<Record<keyof TrackingFormInput, string[]>>;
};

/** Saves a brand's tracking codes (B15.6b, D172). Owners and admins only (D160); the database's
 * policies hold to the same, and check each code's format again. */
export async function saveTracking(
  brandId: string,
  values: TrackingFormInput,
): Promise<TrackingActionResult> {
  const parsed = trackingFormSchema.safeParse(values);
  if (!parsed.success)
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const { currentOrg } = await getSessionContext();
  if (currentOrg.role !== "owner" && currentOrg.role !== "admin")
    return { error: "Only owners and admins can change tracking codes." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("brand_tracking")
    .upsert(
      { brand_id: brandId, org_id: currentOrg.id, ...parsed.data },
      { onConflict: "brand_id" },
    );
  if (error) {
    console.error("Couldn't save the tracking codes", error);
    return { error: "Couldn’t save the codes. Try again." };
  }
  return { ok: true };
}
