"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { toast } from "@/components/app/toaster";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ExternalLinkFigmaIcon,
  PlusFigmaIcon,
  RowMoreIcon,
  TrashFigmaIcon,
} from "@/components/ui/lp-icons";
import { addTemplate } from "@/lib/templates/actions";
import { cn } from "@/lib/utils";

import { MoveToTrashDialog } from "../trash/move-to-trash-dialog";

// Figma Template/Yours: 26 px rows on 4 px corners, 4 px in, a 14 px icon 4 px from a 12 px
// medium label; Foreground-03 on hover and focus.
const ITEM =
  "h-6.5 gap-1 rounded-xsm p-1 text-type-caption-1 font-medium text-heading-02 focus:bg-foreground-03 focus:text-heading-02 [&_svg:not([class*='size-'])]:size-3.5 [&_svg]:text-icon-nav-active";

const TRIGGER =
  "flex h-6.5 w-7 shrink-0 items-center justify-center rounded-md bg-foreground-02 text-icon-nav-active outline-none hover:bg-foreground-03 focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-foreground-03";
const MENU =
  "flex w-menu-row flex-col gap-0.5 rounded-sm bg-surface-modal p-0.5 shadow-float edge-hairline";

/**
 * The ⋯ on a library template's card (B15.5, D169): Add to my templates, which copies it into
 * Yours to edit its sections, or opens the copy the workspace already has. Either way the list
 * moves to Yours.
 */
export function LibraryCardMenu({
  templateId,
  name,
}: {
  templateId: string;
  name: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const add = () =>
    startTransition(async () => {
      const result = await addTemplate(templateId);
      if (!result.ok) {
        toast.error(result.error ?? "Couldn’t add the template.");
        return;
      }
      toast.success(
        result.existing
          ? `${name} is already in your templates`
          : `Added ${name} to your templates`,
      );
      router.push("/templates?view=yours");
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`More actions for ${name}`}
          disabled={pending}
          className={TRIGGER}
        >
          <RowMoreIcon />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={4}
        className={cn(MENU, "w-max min-w-menu-row")}
      >
        <DropdownMenuItem className={ITEM} onSelect={add}>
          <PlusFigmaIcon />
          Add to my templates
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The ⋯ beside Use Template on your own templates (Figma: Template/Yours): a 28 x 26 button on
 * Foreground-02 with 8 px corners, and its 132 px menu, Preview and Move to Trash, with the app's
 * menu frame (2 px padding, 6 px corners, the float shadow and a 0.5 px edge). Moving to Trash asks
 * first (D92); pages built from the template keep working.
 */
export function TemplateCardMenu({
  templateId,
  name,
  previewHref,
}: {
  templateId: string;
  name: string;
  previewHref: string;
}) {
  const [trashing, setTrashing] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`More actions for ${name}`}
            className={TRIGGER}
          >
            <RowMoreIcon />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={4} className={MENU}>
          <DropdownMenuItem asChild className={ITEM}>
            <a href={previewHref} target="_blank" rel="noreferrer">
              <ExternalLinkFigmaIcon />
              Preview
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} onSelect={() => setTrashing(true)}>
            <TrashFigmaIcon />
            Move to Trash
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <MoveToTrashDialog
        open={trashing}
        onOpenChange={setTrashing}
        kind="template"
        id={templateId}
        name={name}
      />
    </>
  );
}
