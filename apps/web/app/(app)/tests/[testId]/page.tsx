import type { Metadata } from "next";
import { Suspense } from "react";

import {
  TestView,
  TestViewSkeleton,
} from "@/components/features/tests/test-view";

export const metadata: Metadata = { title: "Split test" };

/** /tests/[testId]: a split test, its link and each version's numbers (B8.1a, D151). */
export default function SplitTestPage({
  params,
}: PageProps<"/tests/[testId]">) {
  return (
    <Suspense fallback={<TestViewSkeleton />}>
      <SplitTest params={params} />
    </Suspense>
  );
}

async function SplitTest({
  params,
}: Pick<PageProps<"/tests/[testId]">, "params">) {
  const { testId } = await params;
  return <TestView testId={testId} />;
}
