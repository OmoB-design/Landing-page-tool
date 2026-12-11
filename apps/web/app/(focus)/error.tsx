"use client";

import { ErrorScreen } from "@/components/app/error-screen";

/** Create new page failed to load (B15.7, D173): Try again, or back to Pages. The layout's panel
 * stays around it. */
export default function FocusError({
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
      back={{ href: "/pages", label: "Back to Pages" }}
    />
  );
}
