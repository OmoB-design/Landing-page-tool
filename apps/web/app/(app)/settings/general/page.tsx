import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app/page-header";
import { SkeletonStatus } from "@/components/app/skeletons";
import {
  GeneralSettings,
  GeneralSettingsSkeleton,
} from "@/components/features/settings/general";
import { Unreachable } from "@/components/features/settings/unreachable";
import { SettingsIcon } from "@/components/ui/icons";
import { getSessionContext } from "@/lib/auth/session";

import { loadIntegrations, loadUsage } from "../_load";

export const metadata: Metadata = { title: "General · Settings" };

/** Settings → General (D88). */
export default function GeneralPage() {
  return (
    <>
      <PageHeader icon={SettingsIcon} title="Settings" tools={false} />
      <Suspense
        fallback={
          <>
            <SkeletonStatus label="Loading settings" />
            <GeneralSettingsSkeleton />
          </>
        }
      >
        <General />
      </Suspense>
    </>
  );
}

async function General() {
  const { currentOrg, staff } = await getSessionContext();
  const [state, usage] = await Promise.all([
    loadIntegrations(currentOrg.id),
    loadUsage(currentOrg.id),
  ]);
  if (!state) return <Unreachable title="General settings" />;
  return (
    <GeneralSettings
      workspace={{ name: currentOrg.name }}
      initial={state}
      pagesThisMonth={usage?.pages_this_month ?? null}
      staff={staff}
    />
  );
}
