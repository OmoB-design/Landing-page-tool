"use client";

import "./globals.css";

import { useEffect } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

/**
 * When even the root layout fails (B1.6c): Next replaces the whole document, so this page brings
 * its own html, body and styles. The app's one empty state, with the error art (D170).
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-surface-primary font-sans text-heading-01">
        <main className="flex flex-1 flex-col">
          <EmptyState
            art="error"
            heading="h1"
            title="Something went wrong"
            action={
              <Button size="sm" onClick={reset}>
                Try again
              </Button>
            }
          >
            Lander couldn’t load. Try again in a moment.
            {error.digest ? (
              <span className="block pt-2 text-type-caption-2 text-heading-05">
                Reference: {error.digest}
              </span>
            ) : null}
          </EmptyState>
        </main>
      </body>
    </html>
  );
}
