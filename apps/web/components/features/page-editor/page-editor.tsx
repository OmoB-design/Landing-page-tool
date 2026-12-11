"use client";

import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { Mover } from "@/components/app/mover";
import { toast } from "@/components/app/toaster";
import { apiFetch } from "@/lib/api/client";
import { isActive } from "@/lib/jobs/progress";
import {
  type BuddySuggestion,
  type BuddyTarget,
  changedLineNumbers,
  partName,
  suggestions as suggestionsFor,
} from "@/lib/pages/buddy";
import { useJob } from "@/lib/queries/jobs";
import { useUsage } from "@/lib/queries/usage";
import type { SaveStatus } from "@/lib/pages/typing-queue";
import { addedKey, selectionAfterRemove } from "@/lib/templates/editor";
import {
  type ImageAiInput,
  type ImageJob,
  imageJobSchema,
  matchStartedSchema,
} from "@/lib/validators/images";
import {
  type MapPart,
  pagePartsSchema,
  type SectionAction,
} from "@/lib/validators/desk";

import { useDesk } from "../builds/desk-context";
import { EditorTopBar } from "./editor-top-bar";
import { ImagePanel, type Making } from "./image-panel";
import type { UndoState } from "./buddy/change-card";
import { FloatingComposer } from "./buddy/floating-composer";
import { BuddyComposer } from "./buddy/buddy-composer";
import { BuddyRecents } from "./buddy/buddy-recents";
import { BuddyPanel, PANEL_WIDTH } from "./buddy/buddy-panel";
import { BuddyThread } from "./buddy/buddy-thread";
import { type TurnView, useBuddy } from "./buddy/use-buddy";
import { BuddyMotionProvider, useBuddyMotion } from "./buddy-motion";
import { LeaveDialog } from "./leave-dialog";
import {
  type CanvasLeave,
  type FlashRequest,
  PageCanvas,
  type Viewport,
} from "./page-canvas";
import { type PartPointer, SectionPanel } from "./section-panel";

/**
 * The drawer's drill-in (the image studio over the section list) and back: `custom` is 1 going in,
 * -1 coming back. The panel on top slides the full width; the one beneath drifts a quarter and dims.
 * Hardware-accelerated transform strings (emil-design-eng).
 */
const DRILL = {
  enter: (direction: number) =>
    direction > 0
      ? { transform: "translateX(100%)", opacity: 1, zIndex: 2 }
      : { transform: "translateX(-25%)", opacity: 0.4, zIndex: 1 },
  center: { transform: "translateX(0%)", opacity: 1 },
  exit: (direction: number) =>
    direction > 0
      ? { transform: "translateX(-25%)", opacity: 0.4, zIndex: 1 }
      : { transform: "translateX(100%)", opacity: 1, zIndex: 2 },
};
const FADE = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 },
};

/** The canvas gap between the page and Buddy's panel (the frame's 6 px). */
const GAP = 6;
/** The section list's widths: Shopify's theme editor size by default (owner, 2026-11-04). */
const SECTIONS_MIN = 260;
const SECTIONS_MAX = 420;
const SECTIONS_DEFAULT = 300;
/** Buddy's panel squeezes the page from this width; narrower, it lies over the page. */
const WIDE = "(min-width: 1100px)";
const STORE = {
  sections: "lp-page-editor-sections",
  // v2: the list got narrower (300 px); widths remembered from the wider list start over.
  sectionsWidth: "lp-page-editor-sections-width-v2",
};

const noSubscribe = () => () => {};
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}
function widthIn(min: number, max: number) {
  return (raw: string | null) => {
    const value = Number(raw);
    return raw !== null && value >= min && value <= max ? value : null;
  };
}
function useStored<T>(key: string, parse: (raw: string | null) => T | null) {
  return useSyncExternalStore(
    noSubscribe,
    () => parse(read(key)),
    () => null,
  );
}
function useWide(): boolean {
  return useSyncExternalStore(
    (change) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", change);
      return () => query.removeEventListener("change", change);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

/**
 * The page editor (BUILD_SPEC §11.2; B3.1a, D104; reorganised in B3.1b, D105, after Shopify's
 * Sidekick, docs/reference/sidekick-study.md). The page fills the editor: the top bar, then the page
 * (Desktop or Phone; click a line to type), with "Work with Buddy" floating at its foot. Sections
 * opens the section list on the left (resizable, remembered). Opening Buddy (its bar, ⌘J, Improve
 * with AI, or sending a request) sinks the bar, squeezes the page and brings Buddy's panel in
 * beside it, and puts the section list away so the page keeps its room; closing Buddy reverses
 * it, and brings the list back if it was open. Sections pressed while Buddy is open shows both.
 * Clicking an image on the page opens the image studio in the same drawer (B3.2a, D109); its back
 * arrow returns to the section list. In development a DialKit panel tunes all of the motion.
 */
export function PageEditor({
  build,
}: {
  build: {
    id: string;
    key: string;
    title: string;
    updatedAt: string;
    /** The page's product, where its photos are added (D170). */
    productHref?: string | null;
  };
}) {
  const [buddyOpen, setBuddyOpen] = useState(false);
  const replay = useCallback(() => {
    setBuddyOpen(false);
    window.setTimeout(() => setBuddyOpen(true), 900);
  }, []);
  return (
    <BuddyMotionProvider onReplay={replay}>
      <Editor build={build} buddyOpen={buddyOpen} setBuddyOpen={setBuddyOpen} />
    </BuddyMotionProvider>
  );
}

function Editor({
  build,
  buddyOpen,
  setBuddyOpen,
}: {
  build: {
    id: string;
    key: string;
    title: string;
    updatedAt: string;
    /** The page's product, where its photos are added (D170). */
    productHref?: string | null;
  };
  buddyOpen: boolean;
  setBuddyOpen: (open: boolean | ((open: boolean) => boolean)) => void;
}) {
  const motionConfig = useBuddyMotion();
  const { desk, undo, redo, editSections, pending, restoreTo, reload } =
    useDesk();
  // "Work with Buddy" contrasts with the page behind it (owner, 2026-11-06): white over a dark
  // page, dark over a light one, whatever the app's own theme; the page says which (PageCanvas).
  const barSpot = useRef<HTMLDivElement>(null);
  const [pageDark, setPageDark] = useState<boolean | null>(null);

  // The selected section: drives the canvas's outline and what Buddy's requests are about.
  const layout = desk.layout;
  const [chosen, setChosen] = useState<string | null>(layout[0]?.key ?? null);
  const [after, setAfter] = useState<{ before: string[] } | null>(null);
  const keys = layout.map((s) => s.key);
  if (after && keys.join() !== after.before.join()) {
    setAfter(null);
    setChosen(addedKey(after.before, keys) ?? chosen);
  }
  const selected = chosen && keys.includes(chosen) ? chosen : (keys[0] ?? null);
  const section = layout.find((s) => s.key === selected) ?? null;
  // Buddy's requests are about the whole page until you pick a section (on the page or the list).
  const [wholePage, setWholePage] = useState(true);
  // The section tree (B4.4, D123): each section's parts for the page shown, the part picked (in
  // the tree or on the page), whether its panel is open, the sections opened in the tree, and
  // what the pointer is over on the page.
  const parts = useQuery({
    queryKey: ["page-parts", build.id, desk.build.page_version],
    queryFn: () => apiFetch(`/api/builds/${build.id}/parts`, pagePartsSchema),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
  // The names the page's outline tabs show: a section's label, a part's Shopify name.
  const names = useMemo(() => {
    const blocks: Record<number, string> = {};
    const images: Record<number, string> = {};
    for (const s of parts.data?.sections ?? [])
      for (const p of s.parts) {
        if (p.line != null) blocks[p.line] = p.name;
        if (p.image != null) images[p.image] = p.name;
      }
    const sections = Object.fromEntries(layout.map((s) => [s.key, s.label]));
    return { blocks, images, sections };
  }, [parts.data, layout]);
  const [part, setPart] = useState<MapPart | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [pointer, setPointer] = useState<PartPointer>(null);
  const [treeHover, setTreeHover] = useState<PartPointer>(null);
  const target: BuddyTarget =
    section && !wholePage
      ? {
          key: section.key,
          label: section.label,
          part: part
            ? {
                kind: part.kind,
                name: partName(part),
                line: part.line,
                image: part.image,
              }
            : null,
        }
      : null;

  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [typing, setTyping] = useState<SaveStatus>("saved");
  const [updating, setUpdating] = useState(false);
  // Back to the page (B15.7): what's typed is saved first; words that can't be saved now ask.
  const router = useRouter();
  const leaveRef = useRef<CanvasLeave | null>(null);
  const [asking, setAsking] = useState(false);
  const pageHref = `/pages/${build.id}`;
  const back = async () => {
    const saved = (await leaveRef.current?.save()) ?? true;
    if (saved) router.push(pageHref);
    else setAsking(true);
  };
  const [zoom, setZoom] = useState(1);
  const [focusSignal, setFocusSignal] = useState(0);
  // The bar's first rise (opening the editor) waits a moment; later rises don't.
  const [barArrived, setBarArrived] = useState(false);
  const settleRef = useRef<(() => Promise<void>) | null>(null);
  // Words typed in a part's panel go to the canvas, which shows them and saves them as typing.
  const typeRef = useRef<
    | ((line: number, text: string, done: boolean, original: string) => void)
    | null
  >(null);
  const settle = useCallback(async () => {
    await settleRef.current?.();
  }, []);
  const buddy = useBuddy(build.id, settle);
  const usage = useUsage();

  // The section list: closed by default, its state and width remembered per browser.
  const savedOpen = useStored(STORE.sections, (raw) =>
    raw === null ? null : raw === "open",
  );
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const sectionsWanted = openChoice ?? savedOpen ?? false;
  // Buddy puts the list away while it's open (the page keeps its room) unless Sections was pressed
  // with Buddy open; each time Buddy opens, that starts over.
  const [beside, setBeside] = useState(false);
  const [buddyWasOpen, setBuddyWasOpen] = useState(buddyOpen);
  if (buddyWasOpen !== buddyOpen) {
    setBuddyWasOpen(buddyOpen);
    if (buddyOpen) setBeside(false);
  }
  const sectionsOpen = sectionsWanted && (!buddyOpen || beside);
  // The image open in the image studio, which takes the drawer while it's open (B3.2a).
  const [image, setImage] = useState<number | null>(null);
  const drawerOpen = sectionsOpen || image !== null;
  const toggleSections = () => {
    if (drawerOpen) {
      setImage(null);
      setOpenChoice(false);
      setBeside(false);
      remember(STORE.sections, "closed");
      return;
    }
    setOpenChoice(true);
    if (buddyOpen) setBeside(true);
    remember(STORE.sections, "open");
  };
  const savedSectionsWidth = useStored(
    STORE.sectionsWidth,
    widthIn(SECTIONS_MIN, SECTIONS_MAX),
  );
  const [sectionsChoice, setSectionsWidth] = useState<number | null>(null);
  const sectionsWidth =
    sectionsChoice ?? savedSectionsWidth ?? SECTIONS_DEFAULT;
  const buddyWidth = PANEL_WIDTH;
  const wide = useWide();
  const page = useRef<HTMLElement>(null);
  const sectionsMax = useCallback(
    () => Math.min(SECTIONS_MAX, (page.current?.clientWidth ?? 1200) - 520),
    [],
  );

  const busy = desk.redraft
    ? "Buddy is rewriting the page. Changes wait until he’s done."
    : pending
      ? "Saving…"
      : null;
  const select = (key: string) => {
    setChosen(key);
    setWholePage(false);
    setPart(null);
    setPanelOpen(true);
  };
  // A part picked in the tree or on the page: a picture opens in the image studio (as a click on
  // it does), anything else opens its panel under the tree, its section opened in the tree.
  const selectPart = (key: string, picked: MapPart) => {
    setChosen(key);
    setWholePage(false);
    setPart(picked);
    setExpanded((open) => (open.includes(key) ? open : [...open, key]));
    if (picked.kind === "image" && picked.image != null) {
      setImage(picked.image);
      return;
    }
    setPanelOpen(true);
    if (!sectionsOpen) {
      setOpenChoice(true);
      if (buddyOpen) setBeside(true);
    }
  };
  const closePanel = () => {
    setPanelOpen(false);
    setPart(null);
    setWholePage(true);
  };
  // The part a line on the page is (from the tree's list, or a plain line when the list hasn't
  // loaded or doesn't have it).
  const partOfLine = (line: number): { key: string; part: MapPart } | null => {
    for (const s of parts.data?.sections ?? []) {
      const found = s.parts.find((p) => p.line === line);
      if (found && keys.includes(s.key)) return { key: s.key, part: found };
    }
    const paragraph = desk.paragraphs.find((p) => p.number === line);
    if (!paragraph?.section || !keys.includes(paragraph.section)) return null;
    return {
      key: paragraph.section,
      part: {
        kind: "text",
        name: "Text",
        role: "text",
        excerpt: paragraph.text.slice(0, 60),
        line,
        image: null,
        thumb: "",
        hidden: false,
      },
    };
  };
  const partOfImage = (
    number: number,
  ): { key: string; part: MapPart } | null => {
    for (const s of parts.data?.sections ?? []) {
      const found = s.parts.find((p) => p.image === number);
      if (found && keys.includes(s.key)) return { key: s.key, part: found };
    }
    return null;
  };
  const askAbout = (key: string, picked: MapPart | null) => {
    setChosen(key);
    setWholePage(false);
    setPart(picked);
    openBuddy();
  };
  // Back from an image shows the section list, open beside Buddy if Buddy is open.
  const backToSections = () => {
    setImage(null);
    if (sectionsOpen) return;
    setOpenChoice(true);
    if (buddyOpen) setBeside(true);
  };
  const edit = async (action: SectionAction) => {
    const before = keys;
    await settle();
    const done = await editSections(action);
    if (!done) return;
    if (action.type === "remove")
      setChosen(selectionAfterRemove(before, action.key));
    else if (action.type === "duplicate") setAfter({ before });
  };

  const openBuddy = useCallback(() => {
    setBuddyOpen(true);
    setFocusSignal((n) => n + 1);
  }, [setBuddyOpen]);
  const send = (
    text: string,
    to: BuddyTarget = target,
    images: string[] = [],
  ) => {
    setBuddyOpen(true);
    void buddy.send(text, to, images);
  };

  // Show on page: a card's lines flash on the page as it is; a request that finished in this visit
  // flashes everything it rewrote, on the page it made.
  const [flash, setFlash] = useState<FlashRequest | null>(null);
  const showOnPage = (lines: number[], section: string | null) => {
    if (section) select(section);
    setFlash((f) => ({
      nonce: (f?.nonce ?? 0) + 1,
      blocks: lines,
      version: 0,
    }));
  };
  const lastDone = [...buddy.views]
    .reverse()
    .find(
      (v) =>
        (v.state === "done" || v.state === "stopped") && v.turn.saved === null,
    );
  const [flashedFor, setFlashedFor] = useState<string | null>(null);
  if (lastDone && lastDone.turn.id !== flashedFor) {
    setFlashedFor(lastDone.turn.id);
    setFlash((f) => ({
      nonce: (f?.nonce ?? 0) + 1000,
      blocks: changedLineNumbers(lastDone.changes),
      version: lastDone.versionAfter ?? 0,
    }));
  }

  // Undo under a request's changes: only the newest request of its kind, and only while nothing
  // came after it.
  const undoFor = (view: TurnView): UndoState => {
    const finished = view.state === "done" || view.state === "stopped";
    if (!finished || view.versionAfter === null || !view.reason) return "none";
    const newest = [...buddy.views]
      .reverse()
      .find(
        (v) =>
          (v.state === "done" || v.state === "stopped") &&
          v.reason === view.reason,
      );
    if (newest?.turn.id !== view.turn.id) return "later";
    if (desk.redraft) return "later";
    if (
      desk.snapshots[0]?.reason === view.reason &&
      desk.build.page_version >= view.versionAfter
    )
      return "can-undo";
    if (desk.can_redo && desk.redo_reason === view.reason) return "undone";
    return "later";
  };

  const canUndo = desk.snapshots.length > 0 && !busy;
  const canRedo = desk.can_redo && !busy;
  const latest = useRef({ undo, redo, canUndo, canRedo });
  useEffect(() => {
    latest.current = { undo, redo, canUndo, canRedo };
  });
  const onUndo = useCallback(() => {
    if (!latest.current.canUndo) return;
    void settle().then(() => latest.current.undo());
  }, [settle]);
  const onRedo = useCallback(() => {
    if (!latest.current.canRedo) return;
    void settle().then(() => latest.current.redo());
  }, [settle]);
  // ⌘Z / ⇧⌘Z undo and redo (not while typing in a field); ⌘J opens or closes Buddy.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "j") {
        event.preventDefault();
        setBuddyOpen((open) => !open);
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (key === "z" && !event.shiftKey) onUndo();
      else if ((key === "z" && event.shiftKey) || key === "y") onRedo();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onRedo, onUndo, setBuddyOpen]);

  // An AI picture being made (B3.2b, D110): one at a time in the editor, followed by its job;
  // the page stays editable, and when it's done the page catches up with a toast and Undo.
  const [making, setMaking] = useState<
    (Making & { number: number; jobId: string }) | null
  >(null);
  const makingJob = useJob(making?.jobId ?? null);
  const finishedJob = useRef<string | null>(null);
  useEffect(() => {
    const job = makingJob.data;
    if (!making || !job || job.id !== making.jobId) return;
    if (isActive(job.status) || finishedJob.current === job.id) return;
    finishedJob.current = job.id;
    if (job.status === "succeeded") {
      const mock = Boolean((job.result as { mock?: unknown } | null)?.mock);
      toast.success(
        mock
          ? "A placeholder picture is on the page"
          : "The new picture is on the page",
        { action: { label: "Undo", onClick: () => onUndo() } },
      );
      void reload().then(() => setMaking(null));
    } else {
      toast.error(job.error?.message ?? "The picture couldn’t be made.");
      void Promise.resolve().then(() => setMaking(null));
    }
  }, [makingJob.data, making, reload, onUndo]);
  // Match product everywhere (B3.2c, D116): followed by its job whoever started it (the image
  // studio, or Buddy's match_product, seen on the desk); when it's done the page catches up with
  // a toast and Undo.
  const queryClient = useQueryClient();
  const [startedMatch, setStartedMatch] = useState<string | null>(null);
  const [doneMatch, setDoneMatch] = useState<string | null>(null);
  const matchId = startedMatch ?? desk.matching ?? null;
  const following = matchId !== null && matchId !== doneMatch ? matchId : null;
  const matchJob = useJob(following);
  useEffect(() => {
    const job = matchJob.data;
    if (!following || !job || job.id !== following || isActive(job.status)) {
      return;
    }
    const result = (job.result ?? {}) as { fixed?: unknown; mock?: unknown };
    const fixed = typeof result.fixed === "number" ? result.fixed : 0;
    void Promise.resolve().then(() => setDoneMatch(job.id));
    if (job.status === "succeeded" && fixed > 0) {
      toast.success(
        `Matched the product in ${fixed} picture${fixed === 1 ? "" : "s"}` +
          (result.mock ? " (placeholders for now)" : ""),
        { action: { label: "Undo", onClick: () => onUndo() } },
      );
      void reload().then(() => setStartedMatch(null));
    } else if (job.status === "succeeded") {
      toast.success("Every picture already shows the product");
      void Promise.resolve().then(() => setStartedMatch(null));
    } else {
      toast.error(job.error?.message ?? "The product couldn’t be matched.");
      void Promise.resolve().then(() => setStartedMatch(null));
    }
    void queryClient.invalidateQueries({
      queryKey: ["image-studio", build.id],
    });
  }, [matchJob.data, following, reload, onUndo, queryClient, build.id]);
  const matching = following
    ? { message: matchJob.data?.events.at(-1)?.message ?? null }
    : null;
  const startMatch = useCallback(async () => {
    await settle();
    try {
      const job = await apiFetch(
        `/api/builds/${build.id}/images/match`,
        matchStartedSchema,
        { method: "POST" },
      );
      setStartedMatch(job.job_id);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Couldn’t start matching the product.",
      );
    }
  }, [build.id, settle]);
  const makePicture = useCallback(
    async (number: number, input: ImageAiInput) => {
      await settle();
      try {
        const job = await apiFetch(
          `/api/builds/${build.id}/images/${number}/ai`,
          imageJobSchema,
          { method: "POST", body: JSON.stringify(input) },
        );
        setMaking({
          number,
          jobId: job.job_id,
          mode: job.mode,
          startedAt: Date.now(),
        });
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Couldn’t start the picture.",
        );
      }
    },
    [build.id, settle],
  );
  const adoptPicture = useCallback((number: number, job: ImageJob) => {
    // Never a picture that already finished (B5.2): the studio's data from before it ended can
    // still list it as being made, which would bring the spinner back for good.
    if (job.job_id === finishedJob.current) return;
    setMaking(
      (current) =>
        current ?? {
          number,
          jobId: job.job_id,
          mode: job.mode,
          startedAt: Date.now(),
        },
    );
  }, []);

  const first = buddy.views[0]?.turn;
  const title = first
    ? first.request ||
      `Fresh words for ${first.target ? first.target.label : "the page"}`
    : null;
  const picks = suggestionsFor(layout, section, desk.paragraphs);

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <LeaveDialog
        open={asking}
        onStay={() => setAsking(false)}
        onLeave={() => {
          leaveRef.current?.discard();
          setAsking(false);
          router.push(pageHref);
        }}
      />
      <main
        ref={page}
        className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-panel bg-surface-primary edge"
      >
        <EditorTopBar
          build={build}
          save={
            typing !== "saved" ? typing : pending !== null ? "saving" : "saved"
          }
          onBack={() => void back()}
          updating={updating}
          zoom={zoom}
          rewriting={desk.redraft !== null}
          sectionsOpen={drawerOpen}
          onToggleSections={toggleSections}
          viewport={viewport}
          onViewport={setViewport}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={onUndo}
          onRedo={onRedo}
        />
        <div className="flex min-h-0 min-w-0 flex-1">
          <motion.div
            initial={false}
            animate={{ width: drawerOpen ? sectionsWidth : 0 }}
            transition={motionConfig.sectionsToggle}
            className="relative shrink-0"
          >
            <div className="absolute inset-0 overflow-hidden">
              {/* The divider to the preview (owner, 2026-11-06): a line drawn over the drawer's
                  content, as the review desk's panel has it (an inset shadow sat under the
                  content and didn't show). */}
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-px bg-stroke-strong"
              />
              {/* The list keeps its width while the drawer slides, so nothing reflows inside it. */}
              <div
                className="relative h-full overflow-hidden"
                style={{ width: sectionsWidth }}
              >
                {/* Opening an image drills in, iOS-style: the studio slides over from the right
                    while the list drifts left and dims; Back reverses it (emil-design-eng:
                    transform and opacity only, a strong drawer ease, fades only with reduced
                    motion). Switching between images stays in place. */}
                <AnimatePresence
                  initial={false}
                  custom={image !== null ? 1 : -1}
                >
                  <motion.div
                    key={image !== null ? "image" : "sections"}
                    custom={image !== null ? 1 : -1}
                    variants={motionConfig.reduced ? FADE : DRILL}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
                    className="absolute inset-0 overflow-x-hidden overflow-y-auto bg-surface-primary"
                  >
                    {image !== null ? (
                      <ImagePanel
                        buildId={build.id}
                        productHref={build.productHref ?? null}
                        number={image}
                        busy={busy}
                        onBack={backToSections}
                        making={making?.number === image ? making : null}
                        makingElsewhere={
                          making !== null && making.number !== image
                        }
                        onMake={makePicture}
                        onAdopt={adoptPicture}
                        matching={matching}
                        onMatch={startMatch}
                      />
                    ) : (
                      <SectionPanel
                        layout={layout}
                        paragraphs={desk.paragraphs}
                        parts={parts.data?.sections}
                        partsFailed={parts.isError && !parts.data}
                        onRetryParts={() => void parts.refetch()}
                        selected={selected}
                        part={part}
                        open={panelOpen}
                        hovered={pointer}
                        busy={busy}
                        reduced={motionConfig.reduced}
                        onSelect={select}
                        onSelectPart={selectPart}
                        onClose={closePanel}
                        onHover={setTreeHover}
                        onEdit={(action) => void edit(action)}
                        onAsk={askAbout}
                        onType={(line, text, done, original) =>
                          typeRef.current?.(line, text, done, original)
                        }
                        card={{
                          enter: motionConfig.panelEnter,
                          exit: motionConfig.panelExit,
                          scaleFrom: motionConfig.panelScaleFrom,
                          blurFrom: motionConfig.panelBlurFrom,
                        }}
                        expanded={expanded}
                        onExpand={(key, open) =>
                          setExpanded((list) =>
                            open
                              ? [...list, key]
                              : list.filter((k) => k !== key),
                          )
                        }
                      />
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
            {drawerOpen ? (
              <Mover
                value={sectionsWidth}
                min={SECTIONS_MIN}
                max={sectionsMax}
                defaultValue={SECTIONS_DEFAULT}
                side="left"
                label="Resize the section list"
                onChange={setSectionsWidth}
                onCommit={(value) =>
                  remember(STORE.sectionsWidth, String(value))
                }
                className="absolute top-1/2 -right-2 z-10 hidden -translate-y-1/2 lg:flex"
              />
            ) : null}
          </motion.div>
          <div className="relative flex min-w-0 flex-1 flex-col">
            <PageCanvas
              buildId={build.id}
              updatedAt={build.updatedAt}
              // Outlined once something's picked (Shopify's), not the first section by default.
              selected={
                panelOpen || image !== null || !wholePage ? selected : null
              }
              onSelect={select}
              part={panelOpen || image !== null ? part : null}
              onPart={(line) => {
                // Whether the picked line changes (the canvas scrolls only for picks made
                // elsewhere). Null: a click on empty space on the page cleared the pick.
                const picked = part?.kind === "text" ? part.line : null;
                if (line === null) {
                  if (picked !== null) setPart(null);
                  return picked !== null;
                }
                const found = partOfLine(line);
                if (found) selectPart(found.key, found.part);
                return Boolean(found) && picked !== line;
              }}
              treeHover={treeHover}
              onHover={setPointer}
              names={names}
              onAsk={() => {
                if (section) askAbout(section.key, part);
              }}
              typeRef={typeRef}
              onSaveStatus={setTyping}
              leaveRef={leaveRef}
              onUpdating={setUpdating}
              onZoom={setZoom}
              onUndo={onUndo}
              onRedo={onRedo}
              settleRef={settleRef}
              viewport={viewport}
              busyLines={buddy.busyLines}
              flash={flash}
              image={image}
              onImage={(number) => {
                setImage(number);
                const found = number === null ? null : partOfImage(number);
                if (found) {
                  setChosen(found.key);
                  setWholePage(false);
                  setPart(found.part);
                }
              }}
              busyImage={making?.number ?? null}
              probe={barSpot}
              onTone={setPageDark}
            />
            <div
              ref={barSpot}
              className="pointer-events-none absolute inset-x-4 z-20 flex justify-center"
              // The bar's place, tunable on the DialKit panel (data, not styling).
              style={{ bottom: motionConfig.barFromBottom }}
            >
              {/* Opening the editor, the bar rises into place from the page's foot (owner,
                  2026-11-05); afterwards it rises as Buddy's panel closes. */}
              <AnimatePresence>
                {buddyOpen ? null : (
                  <motion.div
                    key="bar"
                    className="flex w-full justify-center"
                    initial={{
                      y: motionConfig.barDistance,
                      opacity: motionConfig.reduced ? 0 : 1,
                    }}
                    animate={{
                      y: 0,
                      opacity: 1,
                      transition: barArrived
                        ? motionConfig.barRise
                        : {
                            ...motionConfig.barRise,
                            delay: motionConfig.barEnterDelay,
                          },
                    }}
                    onAnimationComplete={() => setBarArrived(true)}
                    exit={{
                      y: motionConfig.barDistance,
                      opacity: motionConfig.reduced ? 0 : 1,
                      transition: motionConfig.barSink,
                    }}
                  >
                    <FloatingComposer
                      tone={
                        pageDark === null
                          ? undefined
                          : pageDark
                            ? "light"
                            : "dark"
                      }
                      working={buddy.working}
                      onSend={(text) => send(text)}
                      onOpen={openBuddy}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>
      <AnimatePresence initial={false}>
        {buddyOpen ? (
          <motion.div
            key="buddy"
            className="relative shrink-0"
            initial={{ width: 0 }}
            animate={{
              width: wide ? buddyWidth + GAP : 0,
              transition: motionConfig.pageSqueeze,
            }}
            exit={{ width: 0, transition: motionConfig.pageWiden }}
          >
            <motion.aside
              aria-label="Buddy"
              className={
                wide
                  ? "absolute inset-y-0 right-0 z-10"
                  : "absolute inset-y-0 right-0 z-30 rounded-panel shadow-float"
              }
              // The panel's width follows the Mover (data, not styling).
              style={{ width: buddyWidth, transformOrigin: "right center" }}
              initial={{
                opacity: 0,
                scale: motionConfig.panelScaleFrom,
                filter: `blur(${motionConfig.panelBlurFrom}px)`,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                filter: "blur(0px)",
                transition: motionConfig.panelEnter,
              }}
              exit={{
                opacity: 0,
                scale: motionConfig.panelScaleFrom,
                filter: `blur(${motionConfig.panelBlurFrom}px)`,
                transition: motionConfig.panelExit,
              }}
            >
              <BuddyPanel
                title={title}
                working={buddy.working}
                recents={
                  <BuddyRecents
                    current={buddy.threadId}
                    disabled={buddy.working}
                    onList={buddy.listThreads}
                    onOpen={(id) => void buddy.openThread(id)}
                  />
                }
                onNewChat={buddy.reset}
                onClose={() => setBuddyOpen(false)}
              >
                <BuddyThread
                  views={buddy.views}
                  suggestions={picks}
                  undoFor={undoFor}
                  onSuggestion={(s: BuddySuggestion) => {
                    if (s.target) select(s.target.key);
                    else setWholePage(true);
                    send(s.text, s.target);
                  }}
                  onUndo={onUndo}
                  onRedo={onRedo}
                  onShow={showOnPage}
                  onRefine={(to, request) => send(request, to)}
                  onRetry={(view) => send(view.turn.request, view.turn.target)}
                  // Out of budget (B3.1f): carry on in the same conversation, on the same target.
                  onKeepGoing={(view) =>
                    send("Keep going where you stopped.", view.turn.target)
                  }
                  onRate={(jobId, feedback) => void buddy.rate(jobId, feedback)}
                  onImage={setImage}
                  onRestore={(messageId) =>
                    void settle().then(() => restoreTo(messageId))
                  }
                  composer={
                    <BuddyComposer
                      target={target}
                      working={buddy.working}
                      hasThread={buddy.views.length > 0}
                      stopping={buddy.stopping}
                      onStop={() => void buddy.stop()}
                      focusSignal={focusSignal}
                      onClearTarget={() => setWholePage(true)}
                      onSend={(text, images) => send(text, target, images)}
                      requestsLeft={usage.data?.buddy_requests_left ?? null}
                    />
                  }
                />
              </BuddyPanel>
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
