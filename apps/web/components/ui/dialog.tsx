"use client";

// shadcn Dialog (Radix), rebuilt as Lander's one modal (D167): the Live modal's zones (the owner's
// frame 686:15456) drawn with Clearlook's dialog measurements (taken in a browser from its own code
// and stylesheet, 2026-12-11).
//
// - Backdrop: Clearlook's navy ink at 20 % (black in dark), no blur.
// - Frame: solid grey (Foreground-01; Dashboard in dark), 20 px corners and Clearlook's shadow,
//   5.25 px round the white card (Clearlook's rim). The header and footer sit on it, 21 px in; the
//   content is on the white card between them (DialogBody: 14 px corners, 21 px in, Clearlook's
//   hairline and 2 px drop), which scrolls on its own.
// - Placement: centred on the screen; on phones a sheet from the bottom.
// - Type: titles 17 px Inter Tight, help lines 14 px, field hints and errors 13 px, in colours that
//   clear 4.5:1 on both the card and the frame. Errors are tinted notes in the card (DialogNote).
// - Motion: in from 97 %, 8 px low and a 4 px blur in 250 ms; out in 150 ms; fades only under
//   reduced motion.
//
// Two headers: DialogHeader on the frame (title left, × at the end; the Live modal), and
// DialogHero in the card (a picture or tile, the title and line centred; the connect windows, with
// DialogContent's floating ×).

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";

import { Button } from "@/components/ui/button";
import { AlertIcon, BackIcon, WarningIcon } from "@/components/ui/icons";
import { CloseFigmaIcon } from "@/components/ui/lp-icons";
import { cn } from "@/lib/utils";

/**
 * Whether the card being drawn is the front one (a ModalStack draws the cards behind too). Only the
 * front card names the dialog; the others draw plain headings.
 */
const DialogLayerContext = React.createContext<{ front: boolean }>({
  front: true,
});
export const DialogLayerProvider = DialogLayerContext.Provider;

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

/** Behind every dialog and sheet: Clearlook's scrim, no blur (D167). */
export const SCRIM =
  "fixed inset-0 z-50 bg-scrim data-open:animate-scrim-in data-closed:animate-scrim-out";

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(SCRIM, "isolate", className)}
      {...props}
    />
  );
}

/** The grey frame the header, card and footer sit on: solid, 5.25 px round the card (Clearlook's rim). */
export const MODAL_RIM =
  "rounded-modal bg-foreground-01 p-[5.25px] shadow-modal dark:bg-dashboard";

/** The column inside the frame: header, card, footer. */
export const MODAL_FRAME = "flex min-h-0 flex-col";

/** How a dialog arrives and leaves: Clearlook's, as a sheet on phones; fades under reduced motion. */
export const MODAL_MOTION = cn(
  "data-open:animate-modal-in data-closed:animate-modal-out",
  "max-sm:data-open:animate-sheet-in max-sm:data-closed:animate-sheet-out",
  "motion-reduce:data-open:animate-modal-fade-in motion-reduce:data-closed:animate-modal-fade-out",
);

/**
 * The × of a dialog: 28 px with a 40 px target, pressing in when clicked. In a DialogHeader it's
 * at the end of the title row; with `showCloseButton`, it floats in the card's corner.
 */
function DialogCloseButton({ className }: { className?: string }) {
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      aria-label="Close"
      className={cn(
        "relative flex size-7 shrink-0 items-center justify-center rounded-md text-icon-system transition-[color,background-color,scale] duration-150 ease-out outline-none after:absolute after:-inset-1.5 hover:bg-foreground-03 hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring active:scale-96",
        className,
      )}
    >
      <CloseFigmaIcon aria-hidden className="size-4" />
    </DialogPrimitive.Close>
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = false,
  closeClassName,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  /** A floating × in the card's corner, for a dialog whose header is a DialogHero. */
  showCloseButton?: boolean;
  closeClassName?: string;
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          // Centred both ways: pinned to every edge with auto margins round a box as tall as its
          // content, at most the screen less 24 px above and below.
          "fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-48px)] w-[calc(100%-2rem)] max-w-sm flex-col text-type-body-small text-heading-02 outline-none",
          MODAL_RIM,
          MODAL_MOTION,
          // Phones: a sheet along the bottom, clear of the home bar.
          "max-sm:mb-0 max-sm:max-h-[calc(100dvh-2rem)] max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[max(5.25px,env(safe-area-inset-bottom))]",
          className,
        )}
        {...props}
      >
        <div data-slot="dialog-frame" className={cn(MODAL_FRAME, "flex-1")}>
          {children}
        </div>
        {showCloseButton ? (
          <DialogCloseButton
            // Where a DialogHeader's × sits: 21 px from the top, 19.25 px from the side.
            className={cn(
              "absolute top-[21px] right-[19.25px]",
              closeClassName,
            )}
          />
        ) : null}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

/**
 * The header on the grey frame (the Live modal's): an optional icon, the title and its help line,
 * and the × at the end of the row.
 */
function DialogHeader({
  className,
  icon,
  showClose = true,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  /** A 16 px icon before the title (the Live modal's tick). */
  icon?: React.ReactNode;
  /** The ×; off for a question answered in the footer (Cancel). */
  showClose?: boolean;
}) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        // Clearlook's header: 21 px in, 17.5 px above the title, 14 px under the help line.
        "flex shrink-0 items-start gap-[10.5px] px-[21px] pt-[17.5px] pb-[14px]",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        {icon ? (
          <span className="flex h-6 shrink-0 items-center text-heading-01">
            {icon}
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-[1.75px]">
          {children}
        </div>
      </div>
      {showClose ? (
        <DialogCloseButton className="-mt-[1.75px] -mr-[7px]" />
      ) : null}
    </div>
  );
}

/**
 * The header inside the card, centred (the connect windows, Figma 683:15111): ← Back when the card
 * is stacked, a picture or DialogTile, then the title and its line.
 */
function DialogHero({
  className,
  picture,
  onBack,
  title,
  children,
}: {
  className?: string;
  picture?: React.ReactNode;
  /** Stacked on another card: ← Back goes back to it. */
  onBack?: () => void;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div
      data-slot="dialog-hero"
      className={cn(
        "flex shrink-0 flex-col gap-5 px-6 pb-6",
        onBack ? "pt-4" : "pt-7",
        className,
      )}
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="-mx-1.5 -my-0.5 -mb-2.5 flex w-fit items-center gap-1 rounded-sm px-1.5 py-0.5 text-type-body-small font-medium text-text-help transition-colors duration-150 ease-out outline-none hover:bg-foreground-02 hover:text-heading-01 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BackIcon aria-hidden className="size-3.5" />
          Back
        </button>
      ) : null}
      <div className="flex flex-col items-center gap-3.5 text-center">
        {picture}
        <div className="flex flex-col gap-1">
          <DialogTitle>{title}</DialogTitle>
          {children ? <DialogDescription>{children}</DialogDescription> : null}
        </div>
      </div>
    </div>
  );
}

/** A hero's icon on a white tile inside a washed one. */
function DialogTile({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md bg-dashboard p-0.5 ring-half ring-stroke dark:bg-surface-primary">
      <div className="flex size-10 items-center justify-center rounded-sm bg-surface-primary text-heading-01 ring-half ring-stroke dark:bg-foreground-02">
        {children}
      </div>
    </div>
  );
}

/** The white card between the header and the footer; it scrolls when the dialog runs out of room. */
function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        "flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain rounded-well bg-surface-primary p-[21px] shadow-modal-card dark:bg-surface-modal",
        // Field hints in a dialog are 13 px help text (D167), the shadcn Field's too.
        "[&_[data-slot=field-description]]:text-type-body-small [&_[data-slot=field-description]]:text-text-help",
        className,
      )}
      {...props}
    />
  );
}

/** The actions on the grey frame below the card, at the end, 7 px apart; no line above them. */
function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // Clearlook's footer: 10.5 px above the buttons, 21 px under them and at the sides.
        "flex shrink-0 items-center justify-end gap-[7px] px-[21px] pt-[10.5px] pb-[21px]",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Cancel (or Close, Done) on the frame, as the Live modal draws it (Figma 686:15362): plain text,
 * Foreground-03 under the pointer. It doesn't close anything itself: wrap it in DialogClose, or
 * give it an onClick (a stacked card goes back instead).
 */
function DialogCancel({
  className,
  children = "Cancel",
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn("text-body hover:bg-foreground-03", className)}
      {...props}
    >
      {children}
    </Button>
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  const { front } = React.useContext(DialogLayerContext);
  const classes = cn(
    "font-tight text-type-dialog-title font-medium text-balance text-heading-01",
    className,
  );
  // One title per dialog: a card behind the front one draws a plain heading.
  return front ? (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={classes}
      {...props}
    />
  ) : (
    <h2 className={classes}>{props.children}</h2>
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  const { front } = React.useContext(DialogLayerContext);
  const classes = cn(
    "text-type-body-large leading-5 text-pretty text-text-help *:[a]:font-medium *:[a]:text-text-link *:[a]:hover:underline",
    className,
  );
  return front ? (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={classes}
      {...props}
    />
  ) : (
    <p className={classes}>{props.children}</p>
  );
}

/**
 * A field in a dialog (Clearlook's): the label 14 px medium, the control 7 px under it, then its
 * error, or else its hint, in 13 px, 5.25 px under the control.
 */
function DialogField({
  label,
  htmlFor,
  hint,
  error,
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  hint?: React.ReactNode;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot="dialog-field"
      className={cn("flex flex-col gap-[7px]", className)}
    >
      <label
        htmlFor={htmlFor}
        className="text-type-body-large leading-5 font-medium text-heading-01"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={htmlFor ? `${htmlFor}-error` : undefined}
          role="alert"
          className="-mt-[1.75px] text-type-body-small font-medium text-text-danger"
        >
          {error}
        </p>
      ) : hint ? (
        <p className="-mt-[1.75px] text-type-body-small text-text-help">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const NOTE_TONES = {
  // In dark the danger text is a pale pink, so the box takes the dark red tint to read as red.
  danger:
    "bg-text-danger/6 text-text-danger ring-text-danger/16 dark:bg-tint-red dark:ring-text-danger/20",
  warning: "bg-text-warning/8 text-text-warning ring-text-warning/20",
} as const;

/**
 * A note in the card (Clearlook's): a tinted box with an icon, not loose text. A danger note is an
 * alert, and it scrolls itself into view when it appears.
 */
function DialogNote({
  tone = "danger",
  className,
  children,
}: {
  tone?: keyof typeof NOTE_TONES;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (tone === "danger") ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [tone]);
  const Icon = tone === "danger" ? AlertIcon : WarningIcon;
  return (
    <div
      ref={ref}
      role={tone === "danger" ? "alert" : undefined}
      data-slot="dialog-note"
      className={cn(
        "flex shrink-0 items-start gap-[8.75px] rounded-[10px] px-[12.25px] py-[10.5px] text-type-body-small font-medium ring-1 ring-inset",
        NOTE_TONES[tone],
        className,
      )}
    >
      <Icon aria-hidden className="mt-px size-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export {
  Dialog,
  DialogBody,
  DialogCancel,
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogField,
  DialogFooter,
  DialogHeader,
  DialogHero,
  DialogNote,
  DialogOverlay,
  DialogPortal,
  DialogTile,
  DialogTitle,
  DialogTrigger,
};
