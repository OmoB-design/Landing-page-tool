"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";

import { toast } from "@/components/app/toaster";
import type { Viewport } from "@/components/app/viewport-switch";
import { TYPING_PAUSE_MS, textToSave } from "@/lib/pages/editor";
import { type SaveStatus, createTypingQueue } from "@/lib/pages/typing-queue";
import { cn } from "@/lib/utils";
import type { FormatRange, MapPart, TextFormat } from "@/lib/validators/desk";

import { useDesk } from "../builds/desk-context";
import {
  type CanvasSelection,
  type Formats,
  FormatToolbar,
  growSize,
  shrinkSize,
} from "./format-toolbar";
import { BUDDY_POINTER } from "@/components/app/buddy-mark";
import type { PartPointer } from "./section-panel";

export type { Viewport } from "@/components/app/viewport-switch";

/**
 * Show on page (B3.1b): lines to flash, once per `nonce`, scrolling the first into view, on the
 * first frame showing page `version` or later (a finished change flashes on the page it made, not
 * on the one still shown while that loads; 0 for the page as it is).
 */
export type FlashRequest = { nonce: number; blocks: number[]; version: number };

/**
 * The narrowest the page is laid out at in Desktop: a real desktop layout. A canvas narrower than
 * this (Buddy or Sections open, a small window) zooms the page out to fit instead of reflowing it
 * into a tablet layout whose wide parts scroll sideways (owner, 2026-11-04). Phone is 390 px
 * (`--spacing-preview-mobile`), zoomed out only when the canvas is narrower still.
 */
export const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 390;

/** The page version a frame's address loads (its `v`). */
function versionOf(address: string): number {
  return Number(/[?&]v=(\d+)/.exec(address)?.[1] ?? 0);
}

/** A line being typed: its number, what was saved last, and what's on the page now. */
type Line = { block: number; saved: string; text: string };

/** What leaving the editor uses (B15.7); see `leaveRef`. */
export type CanvasLeave = { save: () => Promise<boolean>; discard: () => void };

function highlight(): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue("--color-highlight-yellow-500")
    .trim();
}

/**
 * The page editor's canvas (B3.1a, D104): the built page in a sandboxed frame running the write
 * bridge (`/preview/[id]?mode=write`). Click a line and type: it saves a second after you stop and
 * when you leave the line, through the desk's copy save (which checks the line still reads as it
 * did), and a line's saves share one undo step. Lines filled from data say so instead. Clicking a
 * section selects it, and selecting one elsewhere scrolls to it. The frame loads the page again
 * after any change but your own typing (which it already shows), keeping your place. While a
 * redraft runs, typing waits. `onSaveStatus` tells the top bar a save is under way.
 *
 * B15.7 (D173): a save that doesn't get through (offline, Lander unreachable) keeps the words and
 * is sent again until it lands ("Not saved · retrying" in the top bar); one that's refused says
 * why and leaves the words on the page. Closing or reloading the tab asks first while anything
 * isn't saved.
 *
 * B3.1b (D105): the canvas fills the editor (Desktop / Phone moved to the top bar); while Buddy
 * rewrites, its lines breathe (`busyLines`), and Show on page flashes a change's lines (`flash`),
 * on the page that has them. A reload loads behind the page you see and takes
 * its place once it's ready and scrolled to your spot, so the canvas never goes blank.
 *
 * B3.2a (D109): clicking an image opens it in the image studio (`onImage`); the open one is
 * outlined (`image`), and a click anywhere else on the page closes it.
 */
const NO_LOCKS: number[] = [];

export function PageCanvas({
  buildId,
  updatedAt,
  selected,
  onSelect,
  part = null,
  onPart,
  treeHover = null,
  onHover,
  names,
  onAsk,
  typeRef,
  onSaveStatus,
  leaveRef,
  onUpdating,
  onZoom,
  onUndo,
  onRedo,
  settleRef,
  viewport,
  busyLines,
  flash,
  image,
  onImage,
  busyImage,
  probe,
  onTone,
}: {
  buildId: string;
  /** The build's last update as the editor opened (a rebuild), so the frame's address names one
   * version of it. */
  updatedAt: string;
  selected: string | null;
  onSelect: (key: string) => void;
  /** The part picked in the tree or on the page (B4.4): its line is outlined with its name. */
  part?: MapPart | null;
  /** A line was clicked once on the page: it's picked (a second click types in it); null: a
   * click on empty space cleared the pick. */
  onPart?: (line: number | null) => boolean;
  /** What the pointer is over in the tree: outlined on the page with its name. */
  treeHover?: PartPointer;
  /** What the pointer is over on the page, for the tree to light its row. */
  onHover?: (pointer: PartPointer) => void;
  /** The names the outline tabs show (a part's Shopify name, a section's label). */
  names?: {
    blocks: Record<number, string>;
    images: Record<number, string>;
    sections: Record<string, string>;
  };
  /** Ask Buddy, from the pill beside the picked part. */
  onAsk?: () => void;
  /** Set to a function the part's panel types through: the words show on the page and save as
   * typing on the page does. */
  typeRef?: React.RefObject<
    | ((line: number, text: string, done: boolean, original: string) => void)
    | null
  >;
  /** How typing's saves stand, for the top bar: all saved, saving, or not through and being sent
   * again (B15.7). */
  onSaveStatus: (status: SaveStatus) => void;
  /** Set to what leaving the editor needs (B15.7): `save` saves the line being typed and resolves
   * true once everything is saved, or false when something can't be saved now (Lander isn't
   * reachable, or a save was refused); `discard` drops what isn't saved and stops trying. */
  leaveRef?: React.RefObject<CanvasLeave | null>;
  /** A newer page is loading behind the one shown (the top bar says so). */
  onUpdating: (updating: boolean) => void;
  /** How far the page is zoomed out to fit (1 when it isn't), for the top bar. */
  onZoom: (zoom: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  /** Set to a function that saves the line being typed and waits for every typing save, so the
   * editor's other changes go after them (on the version they made). */
  settleRef: React.RefObject<(() => Promise<void>) | null>;
  viewport: Viewport;
  busyLines: number[];
  flash: FlashRequest | null;
  /** The image open in the image studio (its `data-lp-img` number). */
  image: number | null;
  /** An image was clicked on the page (null: somewhere else was). */
  onImage: (number: number | null) => void;
  /** An image whose AI picture is being made: it breathes on the page (B3.2b). */
  busyImage: number | null;
  /** "Work with Buddy", floating over the page: the page says whether what's behind it is dark
   * (owner, 2026-11-06), on load and as it scrolls. */
  probe?: React.RefObject<HTMLElement | null>;
  onTone?: (dark: boolean) => void;
}) {
  const { desk, saveTyping, frameVersion, format } = useDesk();
  const version = desk.build.page_version;
  // The build's last update as the editor opened: every desk change moves it too (a moment later,
  // through the refresh), which would load the same page twice. Rebuilds start from the review
  // desk, and a rebuild made while the editor is open shows once the editor opens again.
  const [rebuilt] = useState(updatedAt);
  // The frame loads again for every change but this tab's typing (which it already shows).
  const src = `/preview/${buildId}?mode=write&v=${frameVersion}&u=${encodeURIComponent(rebuilt)}`;
  // The frame you see, and the newest one loading behind it until it's ready (then it's shown).
  const [shown, setShown] = useState(src);
  const shownRef = useRef(src);
  const latest = useRef(src);
  useEffect(() => {
    latest.current = src;
  }, [src]);
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const show = useCallback((next: string) => {
    shownRef.current = next;
    setShown(next);
  }, []);
  const updating = shown !== src;
  useEffect(() => {
    onUpdating(updating);
  }, [onUpdating, updating]);

  // The room the page has, and the width it's laid out at: Desktop never narrower than 1280 px,
  // zoomed out to fit; Phone 390 px.
  const well = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ width: number; height: number } | null>(
    null,
  );
  useEffect(() => {
    const element = well.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const width = Math.floor(entry.contentRect.width);
      const height = Math.floor(entry.contentRect.height);
      setRoom((r) =>
        r && r.width === width && r.height === height ? r : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const layoutWidth =
    viewport === "phone"
      ? PHONE_WIDTH
      : Math.max(room?.width ?? 0, DESKTOP_WIDTH);
  const zoom =
    room && room.width > 0 ? Math.min(1, room.width / layoutWidth) : 1;
  useEffect(() => {
    onZoom(zoom);
  }, [onZoom, zoom]);
  const scrollY = useRef(0);
  // Your place as the line at the top of the window (the page sends it as you scroll), so a page
  // loaded again after a change scrolls that line back to the same spot.
  const scrollSpot = useRef<unknown>(null);
  // When the last flash was asked for, and the last one shown (its nonce): a flash waiting for its
  // page shows when that page is ready, within ten seconds.
  const flashAt = useRef(0);
  const flashed = useRef(0);
  const fromFrame = useRef(false);
  // A part picked on the page itself (B5.1): its own flag, so a pick in the tree after a pick on
  // the page still scrolls the page to it (one shared flag stayed set when the section didn't
  // change).
  const partFromFrame = useRef(false);

  // What the frame needs whenever it (re)loads or the desk changes: the locked lines, whether
  // typing waits for a redraft, and where you were.
  // Nothing is locked for your own typing (owner, 2026-11-06: the writer's name, a price):
  // words filled from data are editable on the page like any other.
  const locked: number[] = NO_LOCKS;
  const paused = desk.redraft !== null;
  const pickedLine = part?.kind === "text" ? (part.line ?? null) : null;
  const setup = useRef({
    locked,
    paused,
    busyLines,
    flash,
    image,
    busyImage,
    names,
    pickedLine,
  });
  useEffect(() => {
    setup.current = {
      locked,
      paused,
      busyLines,
      flash,
      image,
      busyImage,
      names,
      pickedLine,
    };
  });
  const post = useCallback(
    (message: Record<string, unknown>, to?: Window | null) => {
      const target =
        to ?? frames.current.get(shownRef.current)?.contentWindow ?? null;
      target?.postMessage({ colour: highlight(), ...message }, "*");
    },
    [],
  );

  // Where the bar sits, in the page's own px (the frame is zoomed out to fit).
  const toneRef = useRef(onTone);
  useEffect(() => {
    toneRef.current = onTone;
  });
  const probeRef = useRef<(address?: string) => void>(() => {});
  useEffect(() => {
    probeRef.current = (address?: string) => {
      const frame = frames.current.get(address ?? shownRef.current);
      const bar = probe?.current;
      if (!frame?.contentWindow || !bar) return;
      const f = frame.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      if (!f.width || !b.width) return;
      const scale = frame.offsetWidth / f.width;
      post(
        {
          type: "lp-probe",
          x: (b.left + b.width / 2 - f.left) * scale,
          y: (b.top + b.height / 2 - f.top) * scale,
        },
        frame.contentWindow,
      );
    };
  });
  useEffect(() => {
    const again = () => probeRef.current();
    window.addEventListener("resize", again);
    // Once the bar has risen into place after the editor opens.
    const settled = window.setTimeout(again, 900);
    return () => {
      window.removeEventListener("resize", again);
      window.clearTimeout(settled);
    };
  }, []);

  // Text formatting (B3.1g, D118): the selection on the page and the toolbar over it.
  const [selection, setSelection] = useState<CanvasSelection | null>(null);
  const selectionRef = useRef<CanvasSelection | null>(null);
  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);
  // Formatting saves still on their way, and the lines they came back with: swapped into the page
  // once the last is back, so a quick run of changes doesn't flicker.
  const formatting = useRef({
    pending: 0,
    lines: new Map<number, string>(),
    failed: false,
  });

  // Typing: one line at a time, saved in order (each save carries the version the last returned).
  const line = useRef<Line | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desks = useRef(desk);
  useEffect(() => {
    desks.current = desk;
  }, [desk]);
  // Typing's saves, in order; one that doesn't get through is sent again until it lands (B15.7).
  const [typing] = useState(createTypingQueue);
  useEffect(() => typing.listen(onSaveStatus), [onSaveStatus, typing]);
  const unsaved = useCallback(() => {
    const current = line.current;
    return (
      typing.busy() ||
      (current !== null && textToSave(current.saved, current.text) !== null)
    );
  }, [typing]);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const current = line.current;
    if (!current) return;
    const text = textToSave(current.saved, current.text);
    if (text === null) return;
    const original = current.saved;
    current.saved = text;
    typing.add(
      () => saveTyping(current.block, original, text),
      // Refused: the words stay on the page, and the next pause tries from the old text.
      () => {
        current.saved = original;
      },
    );
  }, [saveTyping, typing]);
  useEffect(() => {
    const again = () => typing.wake();
    // Closing or reloading the tab asks first while anything isn't saved (the browser's own prompt).
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved()) event.preventDefault();
    };
    window.addEventListener("online", again);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("online", again);
      window.removeEventListener("beforeunload", warn);
    };
  }, [typing, unsaved]);

  // Formatting shows at once (owner, 2026-11-06: "like Figma"): the page styles the selection
  // straight away, the change is saved after any typing before it, and the lines as saved take
  // the styled ones' place, without loading the page again (so it stays where you are).
  const applyFormat = useCallback(
    (change: TextFormat) => {
      const current = selectionRef.current;
      if (!current || paused) return;
      post({ type: "lp-paint", ranges: current.ranges, format: change });
      flush();
      const state = formatting.current;
      state.pending += 1;
      typing.after(async () => {
        const lines = await format(current.ranges, change);
        if (lines) for (const l of lines) state.lines.set(l.block, l.html);
        else state.failed = true;
        state.pending -= 1;
        if (state.pending > 0) return;
        post({
          type: "lp-lines",
          lines: [...state.lines].map(([block, html]) => ({ block, html })),
          revert: state.failed,
        });
        state.lines.clear();
        state.failed = false;
      });
    },
    [flush, format, paused, post, typing],
  );
  const applyRef = useRef(applyFormat);
  useEffect(() => {
    applyRef.current = applyFormat;
  }, [applyFormat]);
  const onPartRef = useRef(onPart);
  const onHoverRef = useRef(onHover);
  const onAskRef = useRef(onAsk);
  useEffect(() => {
    onPartRef.current = onPart;
    onHoverRef.current = onHover;
    onAskRef.current = onAsk;
  });

  useEffect(() => {
    // A frame that's ready gets the locked lines, the pause, your place, the selection, the busy
    // lines, and a flash still waiting for its page.
    function greet(to: Window, address: string) {
      const now = setup.current;
      post(
        {
          type: "lp-setup",
          locked: now.locked,
          paused: now.paused,
          y: scrollY.current,
          spot: scrollSpot.current,
        },
        to,
      );
      post({ type: "lp-section-select", key: selected, scroll: false }, to);
      post({ type: "lp-busy", blocks: now.busyLines }, to);
      post({ type: "lp-image-select", number: now.image, scroll: false }, to);
      post({ type: "lp-image-busy", number: now.busyImage }, to);
      if (now.names) post({ type: "lp-names", ...now.names }, to);
      post(
        { type: "lp-part-select", block: now.pickedLine, scroll: false },
        to,
      );
      probeRef.current(address);
      if (
        now.flash &&
        flashed.current !== now.flash.nonce &&
        versionOf(address) >= now.flash.version &&
        Date.now() - flashAt.current < 10_000
      ) {
        flashed.current = now.flash.nonce;
        post({ type: "lp-flash", blocks: now.flash.blocks, scroll: true }, to);
      }
    }
    function onMessage(event: MessageEvent) {
      const from = event.source as Window | null;
      if (!from) return;
      if (from !== frames.current.get(shownRef.current)?.contentWindow) {
        // The page loading behind: once ready it's set up and scrolled to your place ("lp-placed"),
        // then it takes the shown one's place.
        const next = latest.current;
        const incoming = frames.current.get(next)?.contentWindow;
        if (next === shownRef.current || from !== incoming) return;
        const type = (event.data as { type?: unknown } | null)?.type;
        if (type === "lp-ready") greet(from, next);
        else if (type === "lp-placed") {
          show(next);
          setSelection(null); // the new page has no selection yet
        } else if (type === "lp-tone")
          toneRef.current?.(Boolean((event.data as { dark?: unknown }).dark));
        return;
      }
      const data = event.data as {
        type?: unknown;
        key?: unknown;
        block?: unknown;
        text?: unknown;
        y?: unknown;
        number?: unknown;
      } | null;
      if (!data || typeof data.type !== "string") return;
      const block = typeof data.block === "number" ? data.block : null;
      const text = typeof data.text === "string" ? data.text : null;
      switch (data.type) {
        case "lp-ready":
          greet(from, shownRef.current);
          break;
        case "lp-scroll":
          if (typeof data.y === "number") scrollY.current = data.y;
          scrollSpot.current = (data as { spot?: unknown }).spot ?? null;
          break;
        case "lp-tone":
          toneRef.current?.(Boolean((data as { dark?: unknown }).dark));
          break;
        case "lp-pointer": {
          // The pointer over the page, in the editor's px, for Buddy's eyes (buddy-mark.tsx).
          const frame = frames.current.get(shownRef.current);
          const point = data as { x?: unknown; y?: unknown };
          if (
            !frame ||
            typeof point.x !== "number" ||
            typeof point.y !== "number"
          )
            break;
          const f = frame.getBoundingClientRect();
          const scale = f.width / (frame.offsetWidth || f.width);
          window.dispatchEvent(
            new CustomEvent(BUDDY_POINTER, {
              detail: {
                x: f.left + point.x * scale,
                y: f.top + point.y * scale,
              },
            }),
          );
          break;
        }
        case "lp-part":
          // A line picked on the page, or (null) the pick cleared by a click on empty space. The
          // flag is set only when the pick changes, so the effect that clears it runs.
          partFromFrame.current = onPartRef.current?.(block) ?? false;
          break;
        case "lp-hover": {
          const over = data as { key?: unknown; image?: unknown };
          onHoverRef.current?.(
            block !== null ||
              typeof over.image === "number" ||
              typeof over.key === "string"
              ? {
                  key: typeof over.key === "string" ? over.key : undefined,
                  line: block ?? undefined,
                  image:
                    typeof over.image === "number" ? over.image : undefined,
                }
              : null,
          );
          break;
        }
        case "lp-ask":
          onAskRef.current?.();
          break;
        case "lp-section":
          if (typeof data.key === "string") {
            fromFrame.current = true;
            onSelect(data.key);
          }
          break;
        case "lp-start": {
          if (block === null || text === null) break;
          const paragraph = desks.current.paragraphs.find(
            (p) => p.number === block,
          );
          // The line must read on the page as the desk has it, or a save couldn't be matched.
          if (!paragraph || paragraph.text !== text) {
            line.current = null;
            toast.error(
              "This line can’t be typed in here. Edit it in the page’s Copy tab.",
            );
            break;
          }
          line.current = { block, saved: text, text };
          break;
        }
        case "lp-input":
          if (line.current && block === line.current.block && text !== null) {
            line.current.text = text;
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(flush, TYPING_PAUSE_MS);
          }
          break;
        case "lp-commit":
          if (line.current && block === line.current.block && text !== null) {
            line.current.text = text;
            if (
              textToSave(line.current.saved, text) === null &&
              /^\s*$/.test(text)
            )
              toast.error("A line needs words. Undo puts it back.");
            flush();
          }
          line.current = null;
          break;
        case "lp-cancel":
          if (timer.current) clearTimeout(timer.current);
          line.current = null;
          break;
        case "lp-image":
          onImage(typeof data.number === "number" ? data.number : null);
          break;
        case "lp-logo":
          toast(
            "The logo comes from the brand, so change it on the brand’s page.",
          );
          break;
        case "lp-locked":
          toast(
            "This line is filled from your brand or product, so change it there.",
          );
          break;
        case "lp-paused":
          toast("The page is being rewritten. Typing waits until that’s done.");
          break;
        case "lp-key":
          if (data.key === "undo") onUndo();
          else if (data.key === "redo") onRedo();
          break;
        case "lp-selection": {
          const found = data as {
            ranges?: unknown;
            rect?: { x: number; y: number; w: number; h: number };
            formats?: Formats;
          };
          const frame = frames.current.get(shownRef.current);
          const box = well.current?.getBoundingClientRect();
          if (
            !Array.isArray(found.ranges) ||
            found.ranges.length === 0 ||
            !found.rect ||
            !found.formats ||
            !frame ||
            !box
          ) {
            setSelection(null);
            break;
          }
          const f = frame.getBoundingClientRect();
          const scale = f.width / (frame.offsetWidth || f.width);
          setSelection({
            ranges: found.ranges as FormatRange[],
            rect: {
              x: f.left - box.left + found.rect.x * scale,
              y: f.top - box.top + found.rect.y * scale,
              w: found.rect.w * scale,
              h: found.rect.h * scale,
            },
            formats: found.formats,
            bounds: { width: box.width, height: box.height },
          });
          break;
        }
        case "lp-format-key": {
          const current = selectionRef.current;
          if (!current) break;
          const formats = current.formats;
          const size = formats.size ?? 16;
          const change: TextFormat | null =
            data.key === "bold"
              ? { bold: !formats.bold }
              : data.key === "italic"
                ? { italic: !formats.italic }
                : data.key === "underline"
                  ? { underline: !formats.underline }
                  : data.key === "grow"
                    ? { size: growSize(size) }
                    : data.key === "shrink"
                      ? { size: shrinkSize(size) }
                      : null;
          if (change) applyRef.current(change);
          break;
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [flush, onImage, onRedo, onSelect, onUndo, post, selected, show]);

  // A selection made outside the frame scrolls it into view; the desk's changes reach the frame.
  useEffect(() => {
    post({
      type: "lp-section-select",
      key: selected,
      scroll: !fromFrame.current,
    });
    fromFrame.current = false;
  }, [post, selected]);
  useEffect(() => {
    post({ type: "lp-setup", locked, paused });
    // `locked` is a new array each render; its contents follow the page's version.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post, paused, version]);
  useEffect(() => {
    post({ type: "lp-image-select", number: image, scroll: true });
  }, [post, image]);
  // The section tree (B4.4): the picked line, what the tree's pointer is over, and the names.
  useEffect(() => {
    post({
      type: "lp-part-select",
      block: pickedLine,
      scroll: !partFromFrame.current,
    });
    partFromFrame.current = false;
  }, [post, pickedLine]);
  const hoverKey = treeHover
    ? `${treeHover.key ?? ""}|${treeHover.line ?? ""}|${treeHover.image ?? ""}`
    : "";
  useEffect(() => {
    const [key, line, picture] = hoverKey.split("|");
    post({
      type: "lp-hover-part",
      key: key || null,
      block: line ? Number(line) : null,
      image: picture ? Number(picture) : null,
    });
  }, [post, hoverKey]);
  useEffect(() => {
    if (names) post({ type: "lp-names", ...names });
  }, [post, names]);
  // Typing in a part's panel: the words show on the page at once, and save as typing on the page
  // does (a pause, or leaving the field).
  useEffect(() => {
    if (!typeRef) return;
    typeRef.current = (lineNumber, text, done, original) => {
      const paragraph = desks.current.paragraphs.find(
        (p) => p.number === lineNumber,
      );
      if (!paragraph) return;
      if (!line.current || line.current.block !== lineNumber) {
        flush();
        // Saved against the words the panel started from (B5.1): if the line changed meanwhile,
        // the save is refused as "changed elsewhere" instead of overwriting it.
        line.current = { block: lineNumber, saved: original, text };
      }
      line.current.text = text;
      post({ type: "lp-text", block: lineNumber, text });
      if (timer.current) clearTimeout(timer.current);
      if (done) {
        flush();
        line.current = null;
      } else timer.current = setTimeout(flush, TYPING_PAUSE_MS);
    };
    return () => {
      typeRef.current = null;
    };
  }, [flush, post, typeRef]);
  useEffect(() => {
    post({ type: "lp-image-busy", number: busyImage });
  }, [post, busyImage]);
  const busyKey = busyLines.join(",");
  useEffect(() => {
    post({
      type: "lp-busy",
      blocks: busyKey ? busyKey.split(",").map(Number) : [],
    });
  }, [post, busyKey]);
  useEffect(() => {
    if (!flash) return;
    flashAt.current = Date.now();
    // Shown now if the page on show is that version and no newer one is loading; otherwise the
    // page that is, once it's ready.
    const shownNow = shownRef.current;
    if (shownNow !== latest.current || versionOf(shownNow) < flash.version)
      return;
    flashed.current = flash.nonce;
    post({ type: "lp-flash", blocks: flash.blocks, scroll: true });
  }, [post, flash]);
  useEffect(() => {
    settleRef.current = async () => {
      flush();
      await typing.settled();
    };
  }, [flush, settleRef, typing]);
  useEffect(() => {
    if (!leaveRef) return;
    leaveRef.current = {
      save: async () => {
        flush();
        if (!unsaved()) return true;
        return (await typing.through()) && !unsaved();
      },
      discard: () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        line.current = null;
        typing.discard();
      },
    };
    return () => {
      leaveRef.current = null;
    };
  }, [flush, leaveRef, typing, unsaved]);
  // Leaving the editor mid-line still saves it.
  useEffect(() => () => flush(), [flush]);

  return (
    <section
      aria-label="Page"
      className="flex min-h-0 min-w-0 flex-1 flex-col p-3 lg:p-4"
    >
      <div
        ref={well}
        className="relative flex min-h-0 flex-1 justify-center overflow-hidden bg-foreground-02 p-3 ring-thin ring-stroke ring-inset dark:bg-surface-modal"
      >
        <FormatToolbar
          selection={selection}
          palette={desk.colors.page}
          busy={paused}
          onFormat={applyFormat}
        />
        <AnimatePresence>
          {updating ? (
            <motion.span
              key="updating"
              aria-hidden
              className="canvas-updating z-10"
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: { delay: 0.15, duration: 0.2 },
              }}
              exit={{ opacity: 0, transition: { duration: 0.25 } }}
            />
          ) : null}
        </AnimatePresence>
        <div
          className={cn(
            // Out of the flow, so the page's width never widens the editor; centred by margins
            // (a transform would blur the text).
            "absolute inset-3 mx-auto",
            !room && viewport === "phone" && "w-preview-mobile",
          )}
          // The page's width at its zoom (measured, not styling).
          style={room ? { width: Math.floor(layoutWidth * zoom) } : undefined}
        >
          {(updating ? [shown, src] : [src]).map((address) => {
            const loading = address !== shown;
            return (
              <iframe
                key={address}
                ref={(element) => {
                  if (element) frames.current.set(address, element);
                  else frames.current.delete(address);
                }}
                src={address}
                title={loading ? "The page, loading" : "The page, editable"}
                aria-hidden={loading || undefined}
                tabIndex={loading ? -1 : undefined}
                sandbox="allow-scripts"
                // A page that never says it's ready still replaces the old one once it has loaded.
                onLoad={
                  loading
                    ? () =>
                        setTimeout(() => {
                          if (
                            latest.current === address &&
                            shownRef.current !== address
                          )
                            show(address);
                        }, 400)
                    : undefined
                }
                // Laid out at its width and the height that fills the canvas once zoomed (measured).
                style={
                  room
                    ? {
                        width: layoutWidth,
                        height: room.height / zoom,
                        transform: zoom < 1 ? `scale(${zoom})` : undefined,
                      }
                    : undefined
                }
                className={cn(
                  "absolute top-0 left-0 origin-top-left border-0 bg-surface-primary",
                  !room && "h-full w-full",
                  viewport === "phone" && "border-x border-stroke",
                  loading && "pointer-events-none invisible",
                )}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
