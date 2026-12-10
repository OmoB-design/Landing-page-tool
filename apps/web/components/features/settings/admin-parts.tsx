import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { SettingsPage } from "./settings-page";

/** An admin page while the worker can't be reached (B10.2a). */
export function AdminUnreachable({ title }: { title: string }) {
  return (
    <SettingsPage
      title={title}
      description="This can’t be loaded right now: the service behind it isn’t reachable. Try again in a minute."
    >
      {null}
    </SettingsPage>
  );
}

/** A labelled row: the label and its hint on the left, the control on the right (as General's). */
export function AdminRow({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="min-w-0">
        <label
          htmlFor={htmlFor}
          className="text-type-body-small font-medium text-heading-01"
        >
          {label}
        </label>
        {hint ? (
          <p className="mt-0.5 text-type-caption-1 text-heading-05">{hint}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

/**
 * A row of figures in a card (B10.2a): Lander's totals over the Workspaces table. Two across on a
 * phone, four from the small breakpoint.
 */
export function Figures({
  label,
  items,
}: {
  label: string;
  items: { label: string; value: ReactNode }[];
}) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <h2 className="text-type-body-small font-medium text-heading-01">
        {label}
      </h2>
      <dl className="grid grid-cols-2 gap-y-4 overflow-hidden rounded-panel bg-surface-primary px-4 py-3.5 edge sm:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-col gap-1">
            <dt className="truncate text-type-caption-1 text-heading-05">
              {item.label}
            </dt>
            <dd className="text-type-body-large font-medium text-heading-01 tabular-nums">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A row's state as a coloured dot and a word: Waiting (yellow) or Active (green). */
export function StateDot({ waiting }: { waiting: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        waiting ? "text-heading-03" : "text-heading-05",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          waiting ? "bg-spot-500-yellow" : "bg-spot-500-green",
        )}
      />
      {waiting ? "Waiting" : "Active"}
    </span>
  );
}
