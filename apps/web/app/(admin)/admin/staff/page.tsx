import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/app/page-header";
import { SkeletonStatus } from "@/components/app/skeletons";
import { AdminUnreachable } from "@/components/features/settings/admin-parts";
import {
  AdminStaff,
  AdminStaffSkeleton,
} from "@/components/features/settings/admin-staff";
import { ShieldIcon } from "@/components/ui/icons";

import { loadStaff } from "../_load";

// Not drawn for anyone but staff (the layout shows the not-found page instead): out of Next's
// instant-navigation check, as the layout is.
export const instant = false;

export const metadata: Metadata = { title: "Staff · Lander admin" };

/** Admin → Staff (B10.2a, D165): who is Lander staff, and their roles. */
export default function AdminStaffPage() {
  return (
    <>
      <PageHeader icon={ShieldIcon} title="Lander admin" tools={false} />
      <Suspense
        fallback={
          <>
            <SkeletonStatus label="Loading staff" />
            <AdminStaffSkeleton />
          </>
        }
      >
        <Staff />
      </Suspense>
    </>
  );
}

async function Staff() {
  const state = await loadStaff();
  if (!state) return <AdminUnreachable title="Staff" />;
  return <AdminStaff initial={state} />;
}
