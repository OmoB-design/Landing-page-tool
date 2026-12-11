"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import {
  CheckIcon,
  ChevronDownIcon,
  SearchIcon,
  WarningIcon,
} from "@/components/ui/icons";
import { INPUT_FIELD } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useFonts } from "@/lib/queries/fonts";
import { type FontFamily, fontKind, sampleHref } from "@/lib/validators/fonts";
import { cn } from "@/lib/utils";

const SHOWN = 80; // rows drawn at once; typing narrows the rest
const SAMPLE = "The quick brown fox jumps over the lazy dog";

/** Loads one family into the app (once), so its name and sample can be drawn in it. */
function useFontSample(family: string | null) {
  useEffect(() => {
    if (!family) return;
    const id = `font-sample-${family.replace(/\s+/g, "-").toLowerCase()}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = sampleHref(family);
    document.head.appendChild(link);
  }, [family]);
}

/** Families whose name has the query, those starting with it first; all of them, popular first,
 * without one. */
export function matchFonts(fonts: FontFamily[], query: string): FontFamily[] {
  const q = query.trim().toLowerCase();
  if (!q) return fonts;
  const starts: FontFamily[] = [];
  const has: FontFamily[] = [];
  for (const font of fonts) {
    const name = font.family.toLowerCase();
    if (name.startsWith(q)) starts.push(font);
    else if (name.includes(q)) has.push(font);
  }
  return [...starts, ...has];
}

/**
 * A brand font (B15.4b, D168): picked from Google Fonts, so every visitor's browser can load it.
 * Empty is "the template's font". A saved name that isn't on Google Fonts (typed before, or read
 * from the brand's site) says pages use the template's font instead. The open list searches as you
 * type; ↑ ↓ move, Enter picks, Esc closes; the font under the pointer or the keys shows a sample.
 */
export function FontField({
  id,
  label,
  value,
  onChange,
  onBlur,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const hintId = `${id}-hint`;
  const list = useRef<HTMLDivElement>(null);
  const fonts = useFonts();
  const all = useMemo(() => fonts.data ?? [], [fonts.data]);
  const known = useMemo(
    () => new Map(all.map((font) => [font.family.toLowerCase(), font])),
    [all],
  );
  const current = value.trim();
  const chosen = current ? (known.get(current.toLowerCase()) ?? null) : null;
  const missing = Boolean(current) && fonts.isSuccess && chosen === null;

  // Rows: "Template's font" first while nothing is typed, then the matches.
  const matches = useMemo(() => matchFonts(all, query), [all, query]);
  const rows: (FontFamily | null)[] = [
    ...(query.trim() ? [] : [null]),
    ...matches.slice(0, SHOWN),
  ];
  const activeRow = rows[Math.min(active, rows.length - 1)] ?? null;
  useFontSample(chosen?.family ?? null);
  useFontSample(open ? (activeRow?.family ?? null) : null);

  // Keep the active row in view; on opening, the chosen font sits in the middle. A frame later:
  // the list mounts in a portal one render after the popover opens.
  const settled = useRef(false);
  useEffect(() => {
    if (!open) {
      settled.current = false;
      return;
    }
    const frame = requestAnimationFrame(() => {
      list.current
        ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
        ?.scrollIntoView({ block: settled.current ? "nearest" : "center" });
      settled.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [active, open]);

  const pick = (font: FontFamily | null) => {
    onChange(font?.family ?? "");
    setOpen(false);
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setQuery("");
            const at = chosen ? all.indexOf(chosen) : -1;
            setActive(at >= 0 && at < SHOWN ? at + 1 : 0);
          } else onBlur?.();
        }}
      >
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            aria-describedby={missing ? hintId : undefined}
            aria-label={`${label}: ${current || "the template's font"}`}
            className={cn(
              INPUT_FIELD,
              "flex items-center justify-between gap-2 text-left",
              missing && "border-text-warning",
            )}
          >
            <span
              className={cn("truncate", !current && "text-caption-1")}
              style={chosen ? { fontFamily: `"${chosen.family}"` } : undefined}
            >
              {current || "Template's font"}
            </span>
            <ChevronDownIcon
              aria-hidden
              className="size-4 shrink-0 text-icon-system"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="w-(--radix-popover-trigger-width) min-w-72 gap-0 rounded-lg border border-stroke-strong bg-surface-modal p-0 shadow-float ring-0"
        >
          <div className="flex items-center gap-2 border-b border-stroke px-3">
            <SearchIcon aria-hidden className="size-4 text-icon-system" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-label={`Search Google Fonts for the ${label.toLowerCase()}`}
              aria-activedescendant={
                rows.length ? `${listId}-${active}` : undefined
              }
              placeholder={
                fonts.isSuccess
                  ? `Search ${all.length.toLocaleString("en")} Google Fonts`
                  : "Search Google Fonts"
              }
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setActive((n) => Math.min(n + 1, rows.length - 1));
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setActive((n) => Math.max(n - 1, 0));
                } else if (event.key === "Enter") {
                  event.preventDefault();
                  if (rows.length) pick(activeRow);
                }
              }}
              className="h-10 min-w-0 flex-1 bg-transparent text-type-body-small text-heading-02 outline-none placeholder:text-caption-1"
            />
          </div>
          <div
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            className="max-h-64 overflow-y-auto overscroll-contain p-1"
          >
            {fonts.isPending ? (
              <p className="px-2 py-2.5 text-type-caption-1 text-text-help">
                Loading the fonts…
              </p>
            ) : fonts.isError ? (
              <p className="px-2 py-2.5 text-type-caption-1 text-text-help">
                The fonts couldn’t be loaded. Close this and try again.
              </p>
            ) : rows.length === 0 ? (
              <p className="px-2 py-2.5 text-type-caption-1 text-text-help">
                No Google Font is called that.
              </p>
            ) : (
              rows.map((font, index) => {
                const selected = font
                  ? font.family === chosen?.family
                  : !current;
                return (
                  <div
                    key={font?.family ?? ""}
                    id={`${listId}-${index}`}
                    data-index={index}
                    role="option"
                    aria-selected={selected}
                    onPointerMove={() => setActive(index)}
                    onClick={() => pick(font)}
                    className={cn(
                      "flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-type-body-small text-heading-02",
                      index === active && "bg-foreground-02",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {font?.family ?? "Template's font"}
                    </span>
                    <span className="shrink-0 text-type-caption-1 text-text-help">
                      {font ? fontKind(font.category) : "Each template's own"}
                    </span>
                    <CheckIcon
                      aria-hidden
                      className={cn(
                        "size-3.5 shrink-0 text-heading-02",
                        !selected && "invisible",
                      )}
                    />
                  </div>
                );
              })
            )}
            {matches.length > SHOWN ? (
              <p className="px-2 py-2 text-type-caption-1 text-text-help">
                {(matches.length - SHOWN).toLocaleString("en")} more: keep
                typing to find one.
              </p>
            ) : null}
          </div>
          {open && activeRow ? (
            <div
              aria-hidden
              className="truncate border-t border-stroke px-3 py-2.5 text-type-body-large text-heading-01"
              style={{ fontFamily: `"${activeRow.family}"` }}
            >
              {SAMPLE}
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
      {missing ? (
        <p
          id={hintId}
          className="flex items-start gap-1.5 text-type-caption-1 text-text-warning"
        >
          <WarningIcon aria-hidden className="mt-px size-3.5 shrink-0" />
          {current} isn’t on Google Fonts, so pages use the template’s font.
          Pick one from the list.
        </p>
      ) : null}
    </>
  );
}
