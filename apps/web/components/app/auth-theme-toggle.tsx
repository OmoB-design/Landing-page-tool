"use client";

import { motion } from "motion/react";
import { useSyncExternalStore } from "react";

import { MoonIcon, SunIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

import { setThemePreference } from "./theme-preference";

/** Whether the page is dark right now (the `dark` class on <html>, set before first paint). */
function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function useIsDark() {
  return useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

const OPTIONS = [
  { value: "light", label: "Light", Icon: SunIcon },
  { value: "dark", label: "Dark", Icon: MoonIcon },
] as const;

/**
 * Light or dark on the signed-out pages (owner, 2026-12-10), 80 px from the bottom right (16 px
 * on a phone). It saves the same preference as Account → Appearance, for this browser, so the
 * dashboard opens in the theme picked here. Two icon buttons in a pill; the picked one sits on a
 * white thumb that slides between them (200 ms, ease-out).
 */
export function AuthThemeToggle() {
  const dark = useIsDark();
  const current = dark ? "dark" : "light";
  return (
    <div
      role="radiogroup"
      aria-label="Appearance"
      className="fixed right-4 bottom-4 z-10 flex rounded-full bg-brief-card p-0.5 ring-thin ring-stroke ring-inset sm:right-20 sm:bottom-20"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const picked = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={picked}
            aria-label={label}
            title={label}
            onClick={() => setThemePreference(value)}
            className={cn(
              "relative flex size-7 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "transition-colors duration-150 ease-out",
              picked ? "text-heading-01" : "text-caption-1 hover:text-body",
            )}
          >
            {picked ? (
              <motion.span
                layoutId="auth-theme-thumb"
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                className="absolute inset-0 rounded-full bg-surface-primary shadow-panel ring-half ring-stroke-strong"
              />
            ) : null}
            <Icon aria-hidden className="relative size-3.5" />
          </button>
        );
      })}
    </div>
  );
}
