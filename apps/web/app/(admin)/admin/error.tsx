"use client";

import { ErrorScreen } from "@/components/app/error-screen";

/** A Lander admin screen that failed to load (B15.7, D173): Try again, or back to the workspaces. */
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      back={{ href: "/admin", label: "Back to admin" }}
    />
  );
}
