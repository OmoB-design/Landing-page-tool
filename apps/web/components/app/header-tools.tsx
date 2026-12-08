"use client";

import { NotificationsButton } from "./notifications-button";
import { useInShell } from "./sidebar-state";

/** Notifications at the right of every page header (Figma: a 32 px icon button; the jobs icon
 * went on 8 Dec 2026, D154). Renders nothing outside the app shell (e.g. a page header in a
 * component test). */
export function HeaderTools() {
  if (!useInShell()) return null;
  return (
    <div className="flex items-center">
      <NotificationsButton />
    </div>
  );
}
