import type { Metadata } from "next";
import { Suspense } from "react";

import { BrandColumn, BrandFrame } from "@/components/app/brand-frame";
import {
  BrandTracking,
  BrandTrackingSkeleton,
} from "@/components/features/brands/tracking-form";
import { getBrandSite } from "@/lib/api/worker";
import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EMPTY_TRACKING } from "@/lib/validators/tracking";

import { loadBrand } from "../brand";

export const metadata: Metadata = { title: "Tracking" };

/** A brand's tracking codes and its live pages (B15.6b, D172). */
export default function BrandTrackingPage({
  params,
}: PageProps<"/brands/[brandId]/tracking">) {
  return (
    <Suspense
      fallback={
        <BrandFrame>
          <BrandColumn>
            <BrandTrackingSkeleton />
          </BrandColumn>
        </BrandFrame>
      }
    >
      <Tracking params={params} />
    </Suspense>
  );
}

async function Tracking({ params }: { params: Promise<{ brandId: string }> }) {
  const [brand, { currentOrg }, supabase] = await Promise.all([
    loadBrand(params),
    getSessionContext(),
    createClient(),
  ]);
  const [{ data: codes }, site] = await Promise.all([
    supabase
      .from("brand_tracking")
      .select(
        "meta_pixel_id, ga4_id, gtm_id, tiktok_pixel_id, head_code, updated_at",
      )
      .eq("brand_id", brand.row.id)
      .eq("org_id", currentOrg.id)
      .maybeSingle(),
    supabase.auth
      .getSession()
      .then(({ data: { session } }) =>
        session
          ? getBrandSite(session.access_token, currentOrg.id, brand.row.id)
          : null,
      )
      .catch(() => null),
  ]);
  return (
    <BrandFrame>
      <BrandColumn>
        <BrandTracking
          brandId={brand.row.id}
          brandName={brand.row.name}
          defaults={{
            meta_pixel_id: codes?.meta_pixel_id ?? EMPTY_TRACKING.meta_pixel_id,
            ga4_id: codes?.ga4_id ?? EMPTY_TRACKING.ga4_id,
            gtm_id: codes?.gtm_id ?? EMPTY_TRACKING.gtm_id,
            tiktok_pixel_id:
              codes?.tiktok_pixel_id ?? EMPTY_TRACKING.tiktok_pixel_id,
            head_code: codes?.head_code ?? EMPTY_TRACKING.head_code,
          }}
          savedAt={codes?.updated_at ?? null}
          canEdit={currentOrg.role === "owner" || currentOrg.role === "admin"}
          site={site}
        />
      </BrandColumn>
    </BrandFrame>
  );
}
