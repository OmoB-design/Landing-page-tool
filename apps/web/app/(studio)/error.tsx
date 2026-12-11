"use client";

import { useParams } from "next/navigation";

import { ErrorScreen } from "@/components/app/error-screen";

/** The page editor failed to load (B15.7, D173): Try again, or back to the page. The studio layout
 * draws no panel of its own (the editor lays out its panels), so this brings one. */
export default function StudioError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { buildId } = useParams<{ buildId?: string }>();
  return (
    <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel bg-surface-primary edge">
      <ErrorScreen
        error={error}
        retry={retry}
        back={
          buildId
            ? { href: `/pages/${buildId}`, label: "Back to the page" }
            : { href: "/pages", label: "Back to Pages" }
        }
      />
    </main>
  );
}
