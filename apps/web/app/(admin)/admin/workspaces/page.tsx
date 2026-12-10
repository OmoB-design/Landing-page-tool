import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app/page-header";
import { SkeletonStatus } from "@/components/app/skeletons";
import {
  AdminWorkspaces,
  AdminWorkspacesSkeleton,
} from "@/components/features/settings/admin-workspaces";
import { AdminUnreachable } from "@/components/features/settings/admin-parts";
import { ShieldIcon } from "@/components/ui/icons";

import { loadAdminWorkspaces } from "../_load";

// Not drawn for anyone but staff (the layout shows the not-found page instead): out of Next's
// instant-navigation check, as the layout is.
export const instant = false;

export const metadata: Metadata = { title: "Workspaces · Lander admin" };

/** Admin → Workspaces (B10.2a, D165): sign-ups, the waitlist and daily AI limits. */
export default function AdminWorkspacesPage() {
  return (
    <>
      <PageHeader icon={ShieldIcon} title="Lander admin" tools={false} />
      <Suspense
        fallback={
          <>
            <SkeletonStatus label="Loading workspaces" />
            <AdminWorkspacesSkeleton />
          </>
        }
      >
        <Workspaces />
      </Suspense>
    </>
  );
}

async function Workspaces() {
  const state = await loadAdminWorkspaces();
  if (!state) return <AdminUnreachable title="Workspaces" />;
  return <AdminWorkspaces initial={state} />;
}
