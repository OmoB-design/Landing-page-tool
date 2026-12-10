"use client";

import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHero,
  DialogNote,
  DialogTile,
} from "@/components/ui/dialog";
import { type Icon as IconComponent, OfferIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/**
 * The offer windows (Change offer, a batch's Change offer, Duplicate with offers; B7.3a), drawn as
 * Settings → Connect a Shopify store (owner, 2026-11-10), in Lander's modal (D167): a white card
 * on the grey frame, its header centred under an icon tile, the lists and any error in the card,
 * Cancel and the action on the frame below.
 */
export function OfferModal({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton className="sm:max-w-md">
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function OfferCard({
  title,
  description,
  error,
  actions,
  band,
  icon: Icon = OfferIcon,
  note,
  children,
}: {
  /** The header's tile (the offer's tag; Approve and publish all's upload arrow). */
  icon?: IconComponent;
  title: string;
  description: string;
  error?: string | null;
  actions: ReactNode;
  /**
   * The offer list, in a band across the card as the Shopify window's steps (Dashboard grey, black
   * in dark), so it stands out from the card (owner, 2026-11-10).
   */
  band?: { title: string; content: ReactNode };
  /** A quiet line beside the actions (what it costs), when there's no error. */
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <DialogBody className="gap-0 p-0">
        <DialogHero
          picture={
            <DialogTile>
              <Icon aria-hidden className="size-5" />
            </DialogTile>
          }
          title={title}
        >
          {description}
        </DialogHero>
        {band ? (
          <section className="flex flex-col gap-2 bg-dashboard px-6 py-4 text-type-body-small divider-y-half dark:bg-surface-primary">
            <h3 className="font-medium text-heading-02">{band.title}</h3>
            {band.content}
          </section>
        ) : null}
        {children || error ? (
          <div className="flex flex-col gap-5 p-6">
            {children}
            {error ? <DialogNote>{error}</DialogNote> : null}
          </div>
        ) : null}
      </DialogBody>
      <DialogFooter>
        {note ? (
          <div className="mr-auto min-w-0 flex-1 text-type-body-small text-text-help">
            {note}
          </div>
        ) : null}
        {actions}
      </DialogFooter>
    </>
  );
}

/** Cancel as the Shopify window's: plain text on the grey frame. */
export function CancelButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-body hover:bg-foreground-03"
      {...props}
    >
      Cancel
    </Button>
  );
}

/** A list's name in an offer window ("Offer", "Pages"). */
export function ListName({ children }: { children: ReactNode }) {
  return (
    <p className="text-type-body-small font-medium text-heading-02">
      {children}
    </p>
  );
}

/**
 * The lists' rows, each its own tile, 4 px apart: their edges sit outside them, so this leaves 2 to
 * 3 px you can see between them (owner, 2026-11-10: "a visible spacing … that doesn't make it
 * cramped").
 */
export const LIST = "flex flex-col gap-1";

/** A list in its own well, as the first batch window drew its pages: grey, black in dark. */
export const WELL =
  "rounded-md bg-dashboard p-1 ring-half ring-stroke dark:bg-surface-primary";

/**
 * One row of an offer window's list, framed on its own: white on the band (the card's grey in
 * dark); the chosen or ticked one without the frame (its dot or box says which).
 */
export function tile(chosen: boolean): string {
  return cn(
    "flex items-center gap-2 rounded-md bg-surface-primary px-2.5 py-2 text-left text-type-body-small outline-none hover:bg-foreground-01 focus-visible:ring-2 focus-visible:ring-ring dark:bg-surface-modal dark:hover:bg-foreground-02",
    // The chosen or ticked one without an edge (owner, 2026-11-10): its dot or box says it.
    !chosen && "ring-thin ring-stroke",
  );
}
