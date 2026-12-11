"use client";

import { ErrorScreen } from "@/components/app/error-screen";

/** The section editor failed to load (B15.7, D173): Try again, or back to Templates. The layout's
 * panel stays around it. */
export default function TemplateEditorError({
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
      back={{ href: "/templates", label: "Back to Templates" }}
    />
  );
}
