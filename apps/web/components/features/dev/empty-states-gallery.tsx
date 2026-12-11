"use client";

import { useState, useSyncExternalStore } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Dial, DialPanel } from "@/components/ui/dial";
import {
  DotArt,
  FEEL,
  type Feel,
  SCENE_NAMES,
  type SceneName,
} from "@/components/ui/dot-art";

type Range = [number, number, number, number];

/** Where each scene is used (D170). */
export const SCENE_USES: Record<SceneName, string> = {
  pages:
    "Pages and a brand's Pages tab with none yet, Library, a batch with no pages, Analytics' From built to live, the editor's empty Sections list",
  templates:
    "Templates (Yours, and the Library tab when empty), a template with no sections, the wizard's template step",
  brands: "Brands with none yet, the wizard's brand step",
  products: "A brand's Products tab",
  photos: "The preview check when a screenshot is missing",
  offers: "A brand's Offers tab",
  tests: "Split tests with none yet",
  chart: "Analytics' breakdown and Activity cards with nothing in the period",
  trash: "Settings → Trash, empty",
  members: "Settings → Members, only you so far",
  connections: "Settings → Connections → Vercel, no brand projects yet",
  notifications: "The notification tray's tabs",
  noresults:
    "Pages and Library filters that find nothing, the review desk's Copy search",
  notfound: "Not-found pages, an unknown batch or split test",
  error:
    "Error pages, and anything that couldn't load: Analytics, Settings, Admin, Trash, the review desk, the preview check, notifications, Buddy's Recents, a review link",
  conversations: "Buddy's Recents with no conversations",
  history:
    "The review desk's History tab, a template's Version history, the tray's Archived tab",
  competitors: "A comparison page's Competitors panel with none read",
  envelope: "A client review link that has expired or been turned off",
  notes:
    "A product's briefing not written yet, the Copy tab on a page with no lines",
};

/** Empty states as the app shows them: art, words and actions, at both sizes. */
const EXAMPLES: {
  art: SceneName;
  size: "page" | "inline";
  title: string;
  body: string;
  actions: string[];
  where: string;
}[] = [
  {
    art: "pages",
    size: "page",
    title: "No pages yet",
    body: "Choose New page to build your first page.",
    actions: ["New page"],
    where: "/pages",
  },
  {
    art: "templates",
    size: "page",
    title: "Start with a template",
    body: "Use one of ours, or bring a page you already like. Every page you build is rewritten for your brand and product.",
    actions: ["Use our templates", "Add your own"],
    where: "/templates (Yours)",
  },
  {
    art: "noresults",
    size: "page",
    title: "No pages match these filters",
    body: "Try fewer filters, or clear them to see every page.",
    actions: ["Clear filters"],
    where: "/pages and /library, filtered",
  },
  {
    art: "error",
    size: "page",
    title: "Something went wrong",
    body: "This page couldn’t load. Try again; if it keeps happening, send us the reference below.",
    actions: ["Try again", "Go home"],
    where: "Any page that throws",
  },
  {
    art: "notifications",
    size: "inline",
    title: "No notifications yet",
    body: "Builds, publishes, split tests and brand reads tell you here when they finish.",
    actions: [],
    where: "The notification tray",
  },
  {
    art: "members",
    size: "inline",
    title: "Only you so far",
    body: "Invite teammates or clients to build, edit and approve pages with you.",
    actions: ["Invite people"],
    where: "Settings → Members",
  },
  {
    art: "history",
    size: "inline",
    title: "No changes yet",
    body: "Each change you make saves the page first, so you can undo it.",
    actions: [],
    where: "A page's History tab",
  },
  {
    art: "chart",
    size: "inline",
    title: "No pages built in this period",
    body: "Build a page and it shows here, by brand and template.",
    actions: [],
    where: "Analytics' cards",
  },
];

const DIAL = {
  hold: false,
  cell: [3, 3, 6, 1] as Range,
  feel: {
    pad: [FEEL.pad, 0, 0.3, 0.01] as Range,
    reach: [FEEL.reach, 0.02, 0.2, 0.005] as Range,
    drag: [FEEL.drag, 0, 2, 0.05] as Range,
    push: [FEEL.push, 0, 1, 0.01] as Range,
    carve: [FEEL.carve, 0, 2, 0.05] as Range,
    burst: [FEEL.burst, 0, 400, 5] as Range,
    heal: [FEEL.heal, 0.5, 10, 0.1] as Range,
    spring: [FEEL.spring, 5, 120, 1] as Range,
    damping: [FEEL.damping, 1, 20, 0.1] as Range,
  },
};

/** /dev/empty-states: every dot-art scene at both sizes, light and dark, and where each is used. */
const noSubscribe = () => () => {};

/** /dev/empty-states?hold=1 holds every scene in its hover pose (for screenshots). */
export function EmptyStatesGallery({ only }: { only?: SceneName }) {
  const hold = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("hold") === "1",
    () => false,
  );
  const [filter, setFilter] = useState<SceneName | "all" | "in place">(
    only ?? "all",
  );
  const names =
    filter === "all" ? SCENE_NAMES : filter === "in place" ? [] : [filter];
  return (
    <Dial name="Dot art" config={DIAL}>
      {(values) => {
        const feel = values.feel as Feel;
        return (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "in place", ...SCENE_NAMES] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setFilter(name)}
                  aria-pressed={filter === name}
                  className="aria-pressed:bg-surface-secondary rounded-md border border-stroke px-2 py-0.5 text-type-body-small text-sub-text aria-pressed:text-heading-05"
                >
                  {name}
                </button>
              ))}
            </div>
            {filter === "in place" ? (
              <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-stroke bg-stroke md:grid-cols-2">
                {EXAMPLES.map((example) =>
                  (["theme-light", "theme-dark"] as const).map((theme) => (
                    <section
                      key={`${example.title}-${theme}`}
                      data-example={example.art}
                      data-theme={theme}
                      className={`${theme} flex flex-col gap-3 bg-surface-primary p-4`}
                    >
                      <div
                        className={
                          example.size === "page"
                            ? "flex min-h-110 flex-col rounded-panel bg-surface-primary edge"
                            : "mx-auto flex w-full max-w-90 flex-col rounded-panel bg-surface-primary shadow-float edge-hairline"
                        }
                      >
                        <EmptyState
                          art={example.art}
                          size={example.size}
                          title={example.title}
                          action={
                            example.actions.length ? (
                              <>
                                {example.actions.map((label, i) => (
                                  <Button
                                    key={label}
                                    size="sm"
                                    variant={i === 0 ? "default" : "outline"}
                                  >
                                    {label}
                                  </Button>
                                ))}
                              </>
                            ) : null
                          }
                        >
                          {example.body}
                        </EmptyState>
                      </div>
                      <p className="text-center text-type-caption-1 text-text-help">
                        {example.size} · {example.where}
                      </p>
                    </section>
                  )),
                )}
              </div>
            ) : null}
            <div
              hidden={names.length === 0}
              className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-stroke bg-stroke md:grid-cols-2"
            >
              {names.map((name) =>
                (["theme-light", "theme-dark"] as const).map((theme) => (
                  <section
                    key={`${name}-${theme}`}
                    data-scene={name}
                    data-theme={theme}
                    className={`${theme} flex flex-col gap-4 bg-surface-primary p-6`}
                  >
                    <div className="flex items-end justify-center gap-10">
                      <DotArt
                        scene={name}
                        size="page"
                        feel={feel}
                        cell={values.cell}
                        hold={values.hold || hold}
                      />
                      <DotArt
                        scene={name}
                        size="inline"
                        feel={feel}
                        cell={values.cell}
                        hold={values.hold || hold}
                      />
                    </div>
                    <div className="flex flex-col gap-0.5 text-center">
                      <p className="text-type-body-small font-medium text-heading-05">
                        {name}
                      </p>
                      <p className="text-type-caption-1 text-text-help">
                        {SCENE_USES[name]}
                      </p>
                    </div>
                  </section>
                )),
              )}
            </div>
            <DialPanel position="bottom-right" defaultOpen={false} />
          </div>
        );
      }}
    </Dial>
  );
}
