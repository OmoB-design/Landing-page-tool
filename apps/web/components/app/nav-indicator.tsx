"use client";

import { useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

const ROW = '[data-nav-row][aria-current="page"]';

/**
 * The sidebar's current page (owner's Figma, 8 Dec 2026: Link · Tests — a white card with a
 * 0.9 px Stroke-Strong edge and the panel shadow, 10 px corners; D158). One card per nav, behind
 * its rows, that slides to the current row on the compositor (`nav-indicator`: a no-bounce
 * spring as a CSS curve, 320 ms), so it stays smooth while the next page renders; it starts on
 * the click (pending-nav.ts). A click mid-slide turns it from where it is. It follows the row
 * when a group opens or closes, the list scrolls or the sidebar becomes the rail, and hides when
 * the current page has no row (or its group is closed).
 *
 * Put it first inside the nav's own `relative` scroll box; rows mark themselves `data-nav-row`.
 */
export function NavIndicator({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const card = ref.current;
    const box = card?.parentElement;
    if (!card || !box) return;
    let placed = false;
    let frame = 0;

    const place = () => {
      const row = box.querySelector<HTMLElement>(ROW);
      // A row in a closed group has no box.
      if (!row || row.getClientRects().length === 0) {
        card.style.opacity = "0";
        return;
      }
      const outer = box.getBoundingClientRect();
      const inner = row.getBoundingClientRect();
      const x = inner.left - outer.left + box.scrollLeft;
      const y = inner.top - outer.top + box.scrollTop;
      card.style.width = `${inner.width}px`;
      card.style.height = `${inner.height}px`;
      if (!placed) {
        // The first place, or back from hidden: no slide.
        card.setAttribute("data-instant", "");
        card.style.transform = `translate(${x}px, ${y}px)`;
        card.getBoundingClientRect();
        card.removeAttribute("data-instant");
        placed = true;
      } else {
        card.style.transform = `translate(${x}px, ${y}px)`;
      }
      card.style.opacity = "1";
    };
    // Changes arrive in bursts (a click re-renders every row): place once per frame.
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };

    place();
    const mutations = new MutationObserver((records) => {
      // The current row changed: move now, before the next frame paints.
      if (records.some((r) => r.attributeName === "aria-current")) place();
      else schedule();
    });
    mutations.observe(box, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-current", "data-state", "hidden"],
    });
    // Groups opening and closing, the rail, a new brand: anything that moves the rows.
    const sizes = new ResizeObserver(schedule);
    sizes.observe(box);
    for (const child of box.children) sizes.observe(child);
    return () => {
      mutations.disconnect();
      sizes.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-surface-primary opacity-0 shadow-panel ring-card ring-stroke-strong nav-indicator ring-inset",
        className,
      )}
    />
  );
}
