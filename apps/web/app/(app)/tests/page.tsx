import type { Metadata } from "next";
import { Suspense } from "react";

import {
  TestsView,
  TestsViewSkeleton,
} from "@/components/features/tests/tests-view";
import { listSplitTests } from "@/lib/api/worker";
import { getSessionContext } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tests" };

/** /tests: the workspace's split tests, running, ended and didn't start (B8.1b, D152). */
export default function TestsPage() {
  return (
    <Suspense fallback={<TestsViewSkeleton />}>
      <Tests />
    </Suspense>
  );
}

async function Tests() {
  const { currentOrg } = await getSessionContext();
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const data = session
    ? await listSplitTests(session.access_token, currentOrg.id)
    : { tests: [] };
  return <TestsView tests={data.tests} />;
}
