import type { ReactNode } from "react";

import { GridBackground } from "@/components/ui/grid-background";
import { cn } from "@/lib/utils";

import { AuthThemeToggle } from "./auth-theme-toggle";
import { BuddyMark } from "./buddy-mark";

type AuthFrameProps = {
  /** The card's title. Leave it out when the form draws its own header (sign-in's two modes). */
  title?: string;
  description?: string;
  children: ReactNode;
  /** In the tray under the card, e.g. a link to the other auth page. */
  footer?: ReactNode;
};

/**
 * Signed-out pages in Clearlook's sign-in shape (owner, 2026-12-10: "use the same form as
 * clearlook … maintain the grid on the background"), in Lander's tokens: the mark top left; in the
 * middle a 400 px tray (Brief-Card, 18 px corners, 3.5 px in) holding the white card (14 px
 * corners, the panel shadow) with Buddy, the title and the form, and the footer line under the card
 * inside the tray; the drifting grid behind (AffectUI); the light and dark switch 80 px from the
 * bottom right, which the dashboard follows after sign-in.
 */
export function AuthFrame({
  title,
  description,
  children,
  footer,
}: AuthFrameProps) {
  return (
    <GridBackground className="min-h-dvh bg-dashboard">
      {/* Lander, with Buddy in the mark's tile until there's a logo (owner, 2026-12-10; D162). */}
      <div className="absolute top-6 left-7 z-10 flex items-center gap-1.75 text-body">
        <span
          aria-hidden
          className="flex size-6 items-center justify-center rounded-sm bg-body buddy-inverse"
        >
          <BuddyMark size="xs" />
        </span>
        <span className="text-type-h6 font-semibold tracking-tight">
          Lander
        </span>
      </div>
      <main className="flex min-h-dvh flex-col items-center justify-center px-4 pt-20 pb-28 text-body">
        <div className="p-0.875 flex w-full max-w-100 flex-col rounded-card bg-brief-card ring-thin ring-stroke ring-inset">
          <div className="flex flex-col rounded-well bg-surface-primary px-7 pt-6 pb-5.25 shadow-panel ring-half ring-stroke-strong">
            <div className="flex justify-center pt-1 pb-5">
              <BuddyMark size="xl" />
            </div>
            {title ? (
              <AuthHeader
                title={title}
                description={description}
                className="mb-6"
              />
            ) : null}
            {children}
          </div>
          {footer ? (
            <div className="px-3.5 pt-2.25 pb-1.75 text-center text-type-body-large text-sub-text">
              {footer}
            </div>
          ) : null}
        </div>
      </main>
      <AuthThemeToggle />
    </GridBackground>
  );
}

/** The card's title and the line under it, centred. */
export function AuthHeader({
  title,
  description,
  className,
}: {
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1.5 text-center",
        className,
      )}
    >
      <h1 className="text-type-auth-title font-semibold text-heading-01">
        {title}
      </h1>
      {description ? (
        <p className="text-type-body-large text-sub-text">{description}</p>
      ) : null}
    </div>
  );
}

/** An underlined text link for auth messages. */
export const authLinkClass =
  "font-medium text-body underline underline-offset-4 hover:text-sub-text";

/** The footer's link ("Create an account"): dark and medium, as Clearlook's. */
export const authFooterLinkClass =
  "font-medium text-heading-01 hover:text-sub-text transition-colors duration-150 ease-out";
