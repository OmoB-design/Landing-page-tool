"use client";

import { EmptyState } from "@/components/app/empty-state";
import { RetryButton } from "@/components/app/retry-button";
import { Button } from "@/components/ui/button";
import { LinkIcon, RenameIcon } from "@/components/ui/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { useDesk } from "./desk-context";

/** Why the buttons are off, in their tooltips. */
export const UNREACHABLE_HINT =
  "Lander can’t reach its service right now. Try again in a moment.";

/** A button that's off for a reason: the tooltip says why (a disabled button gets no pointer
 * events, so the tooltip sits on a span around it). */
function Off({
  label,
  hint,
  children,
}: {
  label: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} aria-label={`${label}: ${hint}`} className="flex">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The page's header buttons when its review desk couldn't be asked for (B15.7, D173): the same
 * buttons in the same places (the next step filled: Approve, or Publish once approved; then Edit
 * page and Client link), switched off, each saying why. The screen doesn't change shape when
 * Lander's service is back.
 */
export function DeskUnavailableActions({ status }: { status: string }) {
  const next =
    status === "needs_review"
      ? "Approve"
      : status === "approved"
        ? "Publish"
        : null;
  return (
    <>
      {next ? (
        <Off label={next} hint={UNREACHABLE_HINT}>
          <Button
            type="button"
            variant="ink"
            size="compact"
            disabled
            className="px-3"
          >
            {next}
          </Button>
        </Off>
      ) : null}
      <Off label="Edit page" hint={UNREACHABLE_HINT}>
        <Button
          type="button"
          variant="outline"
          size="compact"
          disabled
          className="px-3"
        >
          <RenameIcon aria-hidden className="size-3.5" />
          Edit page
        </Button>
      </Off>
      <Off label="Client link" hint={UNREACHABLE_HINT}>
        <Button
          type="button"
          variant="outline"
          size="compact"
          disabled
          className="px-3"
        >
          <LinkIcon aria-hidden className="size-3.5" />
          Client link
        </Button>
      </Off>
    </>
  );
}

/**
 * Where the review desk would be, when it couldn't be asked for (D170; B15.7): what's off and
 * Try again, which asks again.
 */
export function DeskUnavailable() {
  return (
    <EmptyState
      art="error"
      size="inline"
      title="Editing and publishing are unavailable right now"
      action={<RetryButton />}
    >
      Lander can’t reach its service. The page is safe; checks, copy, history
      and publishing come back once it answers.
    </EmptyState>
  );
}

/**
 * Publish when the page's publishing couldn't be asked for but its desk could (B15.7, D173): on an
 * approved page, the filled button stays in its place, switched off, and says why.
 */
export function PublishUnavailable() {
  const { desk } = useDesk();
  if (desk.build.status !== "approved") return null;
  return (
    <Off
      label="Publish"
      hint="Publishing couldn’t load. Reload the page to try again."
    >
      <Button
        type="button"
        variant="ink"
        size="compact"
        disabled
        className="px-3"
      >
        Publish
      </Button>
    </Off>
  );
}
