"use client";

import "./globals.css";

import { useEffect } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

/**
 * When even the root layout fails (B1.6c): Next replaces the whole document, so this page brings
 * its own html, body and styles. The app's one empty state, with the error art (D170). Try again
 * fetches the page again (Next's `retry`); Go home is a plain link (B15.7, D173), since the app's
 * router went down with the layout.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest =
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : null;
  return (
    <html lang="en">
      <body className="flex min-h-dvh flex-col bg-surface-primary font-sans text-heading-01">
        <main className="flex flex-1 flex-col">
          <EmptyState
            art="error"
            heading="h1"
            title="Something went wrong"
            action={
              <>
                <Button size="sm" onClick={() => retry()}>
                  Try again
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href="/home">Go home</a>
                </Button>
              </>
            }
          >
            Lander couldn’t load. Try again in a moment.
            {digest ? (
              <span className="block pt-2 text-type-caption-2 text-heading-05">
                Reference: {digest}
              </span>
            ) : null}
          </EmptyState>
        </main>
      </body>
    </html>
  );
}
