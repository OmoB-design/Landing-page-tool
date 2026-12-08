import { formatDistanceToNowStrict } from "date-fns";

import { OfferIcon, SplitTestIcon } from "@/components/ui/icons";
import { ScoreShieldIcon } from "@/components/ui/lp-icons";
import { cn } from "@/lib/utils";

import { StatusGlyph, type StatusGlyphKind } from "./status-glyph";

// Small labels shown in list rows (DESIGN.md §3, "Right side of each row").

/** The 4 px dot between a title's parts, 6 px either side (Figma: Foreground-02), read as a comma. */
export function TitleDot() {
  return (
    <>
      <span
        aria-hidden
        className="mx-1.5 inline-block size-1 rounded-full bg-foreground-02 align-middle"
      />
      <span className="sr-only">, </span>
    </>
  );
}

/** Human key such as LUM-23, in muted tabular figures. */
export function KeyLabel({ children }: { children: string }) {
  return (
    <span className="min-w-16 shrink-0 text-type-caption-1 text-sub-text tabular-nums">
      {children}
    </span>
  );
}

/** Owned (library) or Cloned (competitor page) origin (Figma: a 0.7 px stroke tag, 12 px). */
export function OriginBadge({ origin }: { origin: "owned" | "cloned" }) {
  return (
    <span className="flex shrink-0 items-center rounded-sm px-1.5 text-type-caption-1 text-sub-text ring-thin ring-stroke">
      {origin === "cloned" ? "Cloned" : "Owned"}
    </span>
  );
}

/**
 * The deal a page sells (its offer's current name), as the Owned badge with the offer tag
 * (owner, 2026-11-12: every page of a batch shows its offer, not only a copy selling another).
 */
export function OfferBadge({ name }: { name: string }) {
  return (
    <span
      title={name}
      className="flex max-w-32 shrink-0 items-center gap-1 rounded-sm px-1.5 text-type-caption-1 text-sub-text ring-thin ring-stroke"
    >
      <OfferIcon aria-hidden className="size-3 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
}

/**
 * A page in a running split test (B8.1b, D152): the test's icon and key, drawn as the Offer tag;
 * inside the row's link, so the test opens from the page's ⋯ (Open split test).
 */
export function TestingBadge({ testKey }: { testKey: string }) {
  return (
    <span
      title={`In the split test ${testKey}`}
      className="flex shrink-0 items-center gap-1 rounded-sm px-1.5 text-type-caption-1 text-sub-text ring-thin ring-stroke"
    >
      <SplitTestIcon aria-hidden className="size-3 shrink-0" />
      Testing
    </span>
  );
}

const STATUS_WORDS: Record<StatusGlyphKind, string> = {
  building: "Building",
  needs_review: "Ready to review",
  approved: "Approved",
  published: "Published",
  failed: "Failed",
};

/**
 * A page's status where the group doesn't say it (B7.1: a copy under its original sits in the
 * original's group): the batch screen's neutral pill, the status icon at 12 px and its words.
 */
export function StatusBadge({ status }: { status: string }) {
  const kind: StatusGlyphKind =
    status === "queued" ? "building" : (status as StatusGlyphKind);
  if (!(kind in STATUS_WORDS)) return null;
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-sm px-1.5 text-type-caption-1 whitespace-nowrap text-heading-03 ring-thin ring-stroke">
      <StatusGlyph status={kind} className="size-3" iconClassName="size-3" />
      {STATUS_WORDS[kind]}
    </span>
  );
}

export type ScoreTone = "good" | "fair" | "poor";

/** Residue score bands: at or above the publish threshold is good; up to 15 below is fair. */
export function scoreTone(score: number, min: number): ScoreTone {
  if (score >= min) return "good";
  if (score >= min - 15) return "fair";
  return "poor";
}

// Figma: the score chips in All Pages/states (light and dark). Poor uses Text-Danger, where the
// dark frame's dark red text on a dark red tint would be unreadable.
const TONE_CLASSES: Record<ScoreTone, string> = {
  good: "bg-tint-green text-highlight-green-500",
  fair: "bg-tint-yellow text-highlight-yellow-500",
  poor: "bg-tint-red text-text-danger",
};

/**
 * A clone's source-leak (residue) score, coloured against the publish threshold `min` (Figma:
 * an 18 px chip with 6 px corners, the 11 px shield and the score in 12 px, 2 px apart).
 */
export function ScoreChip({ score, min }: { score: number; min: number }) {
  const tone = scoreTone(score, min);
  return (
    <span
      data-tone={tone}
      title={`Source-leak score ${score} (publish needs ${min}+)`}
      className={cn(
        "flex h-4.5 shrink-0 items-center gap-0.5 rounded-sm px-1.5 text-type-caption-1 tabular-nums",
        TONE_CLASSES[tone],
      )}
    >
      <ScoreShieldIcon />
      <span className="sr-only">Source-leak score </span>
      {score}
    </span>
  );
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** $1.84; amounts under a cent but above zero read "<$0.01". */
export function formatCost(costUsd: number): string {
  if (costUsd > 0 && costUsd < 0.01) return "<$0.01";
  return usd.format(costUsd);
}

export function CostLabel({ costUsd }: { costUsd: number }) {
  return (
    <span className="shrink-0 text-type-caption-1 text-sub-text tabular-nums">
      <span className="sr-only">Cost </span>
      {formatCost(costUsd)}
    </span>
  );
}

/**
 * "5 minutes ago". Render on the server only: the text is fixed at request time, so a client
 * re-render would not match the server HTML.
 */
export function RelativeTime({ date }: { date: Date }) {
  return (
    <time
      dateTime={date.toISOString()}
      title={date.toLocaleString("en-GB")}
      className="shrink-0 text-type-caption-1 text-sub-text tabular-nums"
    >
      {formatDistanceToNowStrict(date, { addSuffix: true })}
    </time>
  );
}

/** Up to two initials from a name ("Ada Lovelace" → "AL"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : [parts[0]];
  return (
    letters
      .map((part) => part?.charAt(0).toUpperCase() ?? "")
      .join("")
      .slice(0, 2) || "?"
  );
}

/**
 * A 22 px avatar with initials in 10 px (Figma: Page List); the creator until profiles have
 * pictures.
 */
export function PersonAvatar({ name }: { name: string }) {
  return (
    <span
      title={name}
      className="flex size-5.5 shrink-0 items-center justify-center rounded-full bg-foreground-02 text-type-caption-3 font-medium text-body"
    >
      <span aria-hidden>{initials(name)}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
