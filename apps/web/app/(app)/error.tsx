"use client";

import { ErrorScreen } from "@/components/app/error-screen";

/**
 * A screen that failed to load (B1.6c): inside the workspace shell, what happened, Try again and
 * Go home, and the error's reference for support. The sidebar and header stay usable.
 */
export default function AppError({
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
      back={{ href: "/home", label: "Go home" }}
    />
  );
}
