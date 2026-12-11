"use client";

import Link from "next/link";
import { type ReactNode, useEffect } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";

/**
 * A screen that failed to load (B1.6c; every area since B15.7, D173): what happened, Try again
 * (Next's `retry`, which fetches the screen again) and a way out (`back`), and the error's
 * reference for support. Never a dead end.
 */
export function ErrorScreen({
  error,
  retry,
  back,
  children = "This page couldn’t load. Try again; if it keeps happening, send us the reference below.",
}: {
  error: unknown;
  retry: () => void;
  back: { href: string; label: string };
  children?: ReactNode;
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
    <div className="flex h-full min-h-0 flex-1 items-center justify-center">
      <EmptyState
        art="error"
        title="Something went wrong"
        action={
          <>
            <Button size="sm" onClick={() => retry()}>
              Try again
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={back.href}>{back.label}</Link>
            </Button>
          </>
        }
      >
        {children}
        {digest ? (
          <span className="block pt-2 text-type-caption-2 text-heading-05">
            Reference: {digest}
          </span>
        ) : null}
      </EmptyState>
    </div>
  );
}
