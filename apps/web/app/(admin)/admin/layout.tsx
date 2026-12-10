import { type ReactNode, Suspense } from "react";

import { AdminSidebar } from "@/components/app/admin-sidebar";
import { AppShell } from "@/components/app/app-shell";
import { QueryProvider } from "@/components/app/query-provider";
import { Toaster } from "@/components/app/toaster";
import { getSessionContext } from "@/lib/auth/session";

import NotFound from "../../not-found";

/**
 * The admin page (B10.2a, D165): Lander staff only, in the workspace's shell with a sidebar of its
 * own. Anyone else gets the not-found page, and sees nothing of it while the session loads (an
 * empty shell). The page is drawn rather than thrown (`notFound()`): the answer is streaming by
 * then, so it would be a 200 either way, and Next's dev checks stumble on a throw from a layout.
 */
// The whole area waits on the session (staff or not), so Next's instant-navigation check, which
// expects a static shell to prefetch, is turned off here (Next's guide to authentication with
// Cache Components). Only staff come here, and rarely.
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <QueryProvider>
      <Suspense fallback={<AppShell sidebar={null}>{null}</AppShell>}>
        <StaffOnly>
          <AppShell sidebar={<AdminSidebar />}>{children}</AppShell>
        </StaffOnly>
      </Suspense>
      <Toaster />
    </QueryProvider>
  );
}

async function StaffOnly({ children }: { children: ReactNode }) {
  const { staff } = await getSessionContext();
  if (!staff) return <NotFound />;
  return children;
}
