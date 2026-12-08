import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type FunnelStep = {
  id: string;
  label: string;
  value: number;
  /** A background class for its bar, e.g. `bg-series-a`. */
  swatch: string;
  /** How the value shows (a count-up); the plain number when left out. */
  shown?: ReactNode;
};

const PERCENT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/**
 * Clearlook's funnel card (docs/reference/clearlook-study.md §9.5, key frame 09-cards-funnels;
 * D159). Each step is a grey track as tall as the step before it, with the step's own bar,
 * hatched, rising inside it, so the grey left over is what was lost; a red chip over the track
 * gives the drop. Tracks rise from the baseline over 600 ms, 60 ms apart, and the bars 100 ms
 * later, 80 ms apart (`rise`); when the figures change they ease to their new heights. The bars
 * have no hover. Values and names sit under each step.
 */
export function FunnelChart({
  steps,
  className,
}: {
  steps: FunnelStep[];
  className?: string;
}) {
  const first = steps[0]?.value ?? 0;
  return (
    <ol
      className={cn("grid items-end gap-4", className)}
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((step, i) => {
        const before = i === 0 ? step.value : (steps[i - 1]?.value ?? 0);
        const track = first > 0 ? before / first : 0;
        const bar = first > 0 ? step.value / first : 0;
        const drop = i > 0 && before > 0 ? 1 - step.value / before : null;
        return (
          <li key={step.id} className="flex flex-col items-center gap-2">
            <span className="flex h-5 items-center">
              {drop !== null && drop > 0 ? (
                <span className="rounded-sm bg-highlight-red-50 px-1.5 py-0.5 text-type-caption-2 font-medium text-highlight-red-500 tabular-nums">
                  <span className="sr-only">Down </span>−
                  {PERCENT.format(drop * 100)}%
                </span>
              ) : null}
            </span>
            <div aria-hidden className="relative h-32 w-full max-w-18">
              <div
                className="absolute inset-x-0 bottom-0 origin-bottom rounded-lg bg-foreground-02 transition-[height] duration-500 ease-house motion-safe:animate-rise motion-reduce:transition-none"
                style={{
                  height: `${track * 100}%`,
                  animationDelay: `${i * 60}ms`,
                }}
              />
              <div
                className={cn(
                  "absolute inset-x-0 bottom-0 origin-bottom overflow-hidden rounded-lg transition-[height] duration-500 ease-house motion-safe:animate-rise motion-reduce:transition-none",
                  step.swatch,
                )}
                style={{
                  height: bar > 0 ? `max(6px, ${bar * 100}%)` : 0,
                  animationDelay: `${100 + i * 80}ms`,
                }}
              >
                <span className="absolute inset-0 bg-hatch" />
              </div>
            </div>
            <div className="flex flex-col items-center gap-0.5 text-center">
              <span className="text-type-body-large leading-5 font-medium text-heading-01 tabular-nums">
                {step.shown ?? step.value}
              </span>
              <span className="text-type-caption-1 text-heading-05">
                {step.label}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
