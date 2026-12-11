import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EmptyStatesGallery } from "@/components/features/dev/empty-states-gallery";

export const metadata: Metadata = { title: "Empty states" };

const WATCH = [
  "Each picture is a small isometric scene drawn as dots (D170, after Clearlook's empty states). Hover: the scene moves to its second pose (what's missing arriving). Move across it: the dots scatter and spring back. Press: a hole opens and heals.",
  "Page size 190 × 150 (a page or tab with nothing in it); inline 112 × 88 (inside a card, panel, tray or dialog).",
  "Still until hovered; off screen it stops; reduced motion shows one still frame; touch is ignored. The colours come from tokens (--color-dot-art-a/-b) and follow the theme.",
  "The dial (bottom right) tunes how the dots feel and their size; Copy sends the values.",
];

/**
 * /dev/empty-states (development only): every dot-art scene at both sizes, light and dark, and the
 * empty states built from them. Open without signing in, in development only (lib/supabase/proxy.ts).
 */
export default function EmptyStatesPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="min-h-dvh bg-surface-primary px-6 pt-12 pb-40">
      <div className="mx-auto flex max-w-5xl flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h1 className="font-serif text-type-title font-medium text-button-secondary-text">
            Empty states
          </h1>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-type-body-small text-sub-text">
            {WATCH.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <EmptyStatesGallery />
      </div>
    </main>
  );
}
