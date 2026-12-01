"use client";

import Link from "next/link";
import { useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RowMoreIcon } from "@/components/ui/lp-icons";
import type { BuildSummary } from "@/lib/validators/build";

import { useDuplicatePage } from "../builds/use-duplicate-page";
import { VariantsDialog } from "../offers/variants-dialog";
import { StartTestDialog } from "../tests/start-test-dialog";
import { MoveToTrashDialog } from "../trash/move-to-trash-dialog";

const ITEM =
  "rounded-xsm px-1 py-0.5 text-type-caption-1 font-medium text-heading-02 focus:bg-foreground-03 focus:text-heading-02";

/**
 * The ⋯ at the end of a page row (Figma: Page List, Hover) and its menu: an 18 px button on
 * foreground-03, shown on row hover, keyboard focus or touch; the menu is 160 px (Figma's 132 px
 * fits no "Duplicate with offers…", owner 2026-11-11) with 2 px padding, 6 px corners, a 0.7 px
 * stroke-strong outline and the pop shadow. Duplicate makes a copy once the page is built (B7.1,
 * D144); Move to Trash asks first (D92). `onChanged` reads a list kept by React Query again (the
 * batch screen's) after a copy, a move to Trash or its Undo; the others refresh by themselves. A
 * published page can start a split test (B8.1a, D151).
 */
export function PageRowMenu({
  buildId,
  pageKey,
  href,
  built = true,
  onDuplicated,
  onChanged,
  brandId = null,
  offerId = null,
  published = false,
  test = null,
}: {
  buildId: string;
  pageKey: string;
  href: string;
  /** Built (to review, approved or published): only then can it be duplicated. */
  built?: boolean;
  onDuplicated?: (copy: BuildSummary) => void;
  /** After a move to Trash or its Undo: for a list the page refresh doesn't read again. */
  onChanged?: () => void;
  /** For Duplicate with offers (B7.3a): the page's brand and its offer. */
  brandId?: string | null;
  offerId?: string | null;
  /** Published: it can start a split test (B8.1a). */
  published?: boolean;
  /** The split test it's in now (B8.1b): Open split test instead of starting one. */
  test?: { id: string; key: string } | null;
}) {
  const [trashing, setTrashing] = useState(false);
  const [variants, setVariants] = useState(false);
  const [testing, setTesting] = useState(false);
  // Mounted from its first opening on (it reads the brand's live pages), so long lists don't
  // carry one per published row.
  const [testOpened, setTestOpened] = useState(false);
  const duplicating = useDuplicatePage(buildId, onDuplicated);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Actions for ${pageKey}`}
            className="flex size-4.5 items-center justify-center rounded-xsm bg-foreground-03 text-body opacity-0 outline-none group-hover/row:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:opacity-100 data-open:opacity-100"
          >
            <RowMoreIcon />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={5}
          className="flex w-menu-page flex-col gap-0.5 rounded-sm bg-surface-modal p-0.5 shadow-float edge-hairline"
        >
          <DropdownMenuItem asChild className={ITEM}>
            <Link href={href}>Open</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            className={ITEM}
            disabled={!built || duplicating.busy}
            onSelect={duplicating.start}
          >
            Duplicate
          </DropdownMenuItem>
          {brandId ? (
            <DropdownMenuItem
              className={ITEM}
              disabled={!built}
              onSelect={() => setVariants(true)}
            >
              Duplicate with offers…
            </DropdownMenuItem>
          ) : null}
          {test ? (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href={`/tests/${test.id}`}>Open split test</Link>
            </DropdownMenuItem>
          ) : null}
          {published && !test ? (
            <DropdownMenuItem
              className={ITEM}
              onSelect={() => {
                setTestOpened(true);
                setTesting(true);
              }}
            >
              Start a split test…
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            className={ITEM}
            onSelect={() => void navigator.clipboard?.writeText(pageKey)}
          >
            Copy key
          </DropdownMenuItem>
          <DropdownMenuItem className={ITEM} onSelect={() => setTrashing(true)}>
            Move to Trash
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {brandId ? (
        <VariantsDialog
          open={variants}
          onOpenChange={setVariants}
          buildId={buildId}
          pageKey={pageKey}
          brandId={brandId}
          currentOfferId={offerId}
          onMade={() =>
            onDuplicated?.({ id: buildId, key: pageKey, status: "", title: "" })
          }
        />
      ) : null}
      {published && testOpened ? (
        <StartTestDialog
          open={testing}
          onOpenChange={setTesting}
          buildId={buildId}
          pageKey={pageKey}
        />
      ) : null}
      <MoveToTrashDialog
        open={trashing}
        onOpenChange={setTrashing}
        kind="page"
        id={buildId}
        name={pageKey}
        onChanged={onChanged}
      />
    </>
  );
}
