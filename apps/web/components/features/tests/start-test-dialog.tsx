"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { SplitTestIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import {
  splitCandidatesSchema,
  splitStartedSchema,
} from "@/lib/validators/split-test";

import {
  CancelButton,
  LIST,
  OfferCard,
  OfferModal,
  tile,
} from "../offers/offer-modal";

/** Versions besides the page itself: a test has 2 to 4. */
const MAX_OTHERS = 3;

/**
 * Start a split test (B8.1a, D151; a published page's ⋯, drawn as the offer windows): the
 * brand's other pages live on Vercel to tick (the page's copies first), up to three; the test's
 * link then goes up on the brand's site in the background and its screen opens. A page that
 * can't start one says why (not live on Vercel, Vercel not connected); a page in a test already
 * links to it.
 */
export function StartTestDialog({
  open,
  onOpenChange,
  buildId,
  pageKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buildId: string;
  pageKey: string;
}) {
  const router = useRouter();
  const candidates = useQuery({
    queryKey: ["split-candidates", buildId],
    queryFn: () =>
      apiFetch(
        `/api/builds/${buildId}/split-candidates`,
        splitCandidatesSchema,
      ),
    enabled: open,
  });
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = candidates.data;
  const blocked = data?.active ? null : (data?.reason ?? null);
  const close = () => {
    onOpenChange(false);
    setTicked([]);
    setError(null);
  };
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const started = await apiFetch("/api/split-tests", splitStartedSchema, {
        method: "POST",
        body: JSON.stringify({ build_ids: [buildId, ...ticked] }),
      });
      close();
      router.push(`/tests/${started.test_id}`);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Couldn’t start the test.",
      );
    } finally {
      setBusy(false);
    }
  };
  const content = candidates.isPending ? (
    <p className="flex items-center gap-2 text-heading-05">
      <Spinner className="size-3.5" label="Loading pages" />
      Loading the brand’s live pages…
    </p>
  ) : candidates.isError ? (
    <p className="text-heading-05">{candidates.error.message}</p>
  ) : data?.active ? (
    <p className="text-heading-05">
      {pageKey} is in the test {data.active.key} now. A page can be in one test
      at a time.
    </p>
  ) : blocked ? (
    <p className="text-heading-05">{blocked}</p>
  ) : data && data.others.length === 0 ? (
    <p className="text-heading-05">
      The brand has no other page live on Vercel. Duplicate this page, change
      the copy, publish it, then test the two.
    </p>
  ) : (
    <div role="group" aria-label="Pages" className={LIST}>
      {data?.others.map((page) => {
        const on = ticked.includes(page.id);
        const full =
          !on && (ticked.length >= MAX_OTHERS || page.in_test !== null);
        return (
          <label
            key={page.id}
            className={`${tile(on)} ${full ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
          >
            <input
              type="checkbox"
              checked={on}
              disabled={full}
              onChange={(event) =>
                setTicked((all) =>
                  event.target.checked
                    ? [...all, page.id]
                    : all.filter((id) => id !== page.id),
                )
              }
              className="size-3.5 accent-spot-500-blue"
            />
            <span className="min-w-0 flex-1 truncate font-medium text-heading-01">
              {page.title}
            </span>
            <span className="shrink-0 text-sub-text">
              {page.in_test
                ? `${page.key} · in ${page.in_test}`
                : page.family
                  ? `${page.key} · Copy`
                  : page.key}
            </span>
          </label>
        );
      })}
    </div>
  );
  const versions = ticked.length + 1;
  return (
    <OfferModal open={open} onOpenChange={(next) => (next ? null : close())}>
      <OfferCard
        icon={SplitTestIcon}
        title="Start a split test"
        description={`One link for ${pageKey} and the pages you tick. Each visitor sees one of them and keeps seeing it; Lander counts visitors and clicks to your store for each.`}
        error={error}
        note="Free · updates the brand’s Vercel site"
        actions={
          <>
            <CancelButton disabled={busy} onClick={close} />
            {data?.active ? (
              <Button asChild type="button" size="compact">
                <Link href={`/tests/${data.active.id}`} onClick={close}>
                  Open {data.active.key}
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="compact"
                disabled={busy || blocked !== null || ticked.length === 0}
                onClick={() => void start()}
              >
                {busy ? (
                  <Spinner className="size-3.5" label="Starting the test" />
                ) : null}
                {ticked.length === 0 ? "Start test" : `Test ${versions} pages`}
              </Button>
            )}
          </>
        }
        band={{ title: "Test it against", content }}
      />
    </OfferModal>
  );
}
