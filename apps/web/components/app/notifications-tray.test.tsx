// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  NotificationsPanel,
  type NotificationsPanelProps,
} from "@/components/app/notifications-tray";
import type { Notification } from "@/lib/validators/jobs";

// jsdom can't measure or play the archive exit: it ends at once here (the browser plays it), and so
// do the tab transition's exits (D157).
vi.mock("motion/react", async (original) => {
  const motion = await original<typeof import("motion/react")>();
  const { useRef } = await import("react");
  motion.MotionGlobalConfig.skipAnimations = true;
  return {
    ...motion,
    useAnimate: () => [useRef(null), async () => {}],
  };
});

const AT = "2026-12-08T10:00:00.000Z";

function note(
  id: string,
  group: Notification["group"],
  title: string,
  extra: Partial<Notification> = {},
): Notification {
  return {
    id,
    kind: "job_succeeded",
    title,
    body: null,
    read_at: null,
    archived_at: null,
    created_at: AT,
    job_id: null,
    build_id: null,
    group,
    subject: null,
    href: null,
    ...extra,
  };
}

const NOTES = [
  note("1", "pages", "Page build finished"),
  note("2", "publishing", "Publish to Shopify failed", { kind: "job_failed" }),
  note("3", "spend", "Bré has used 80% of its monthly AI budget", {
    kind: "budget_80",
  }),
  note("4", "pages", "Redraft finished", { read_at: AT }),
  note("5", "brands", "Brand fetch finished", { archived_at: AT, read_at: AT }),
];

function renderPanel(props: Partial<NotificationsPanelProps> = {}) {
  const handlers = {
    onOpen: vi.fn(),
    onMarkAllRead: vi.fn(),
    onArchive: vi.fn(),
    onSettle: vi.fn(),
  };
  render(
    <NotificationsPanel
      notifications={NOTES}
      unread={3}
      {...handlers}
      {...props}
    />,
  );
  return handlers;
}

const titles = () =>
  within(screen.getByRole("tabpanel"))
    .queryAllByRole("listitem")
    .map((item) => item.textContent ?? "");

describe("NotificationsPanel", () => {
  it("opens on All: every group outside Archived, and the unread count", () => {
    renderPanel();
    const all = screen.getByRole("tab", { name: /^All/ });
    expect(all.getAttribute("aria-selected")).toBe("true");
    expect(all.textContent).toContain("3");
    expect(titles()).toHaveLength(4);
    expect(titles().some((text) => text.includes("Brand fetch"))).toBe(false);
  });

  // Rows of the tab left blur out before they go (D157): these wait for the exit.
  it("shows one group on its tab; spend alerts stay under All", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("tab", { name: /^Pages/ }));
    await waitFor(() => expect(titles()).toHaveLength(2));
    expect(titles().every((text) => /Page build|Redraft/.test(text))).toBe(
      true,
    );
  });

  it("shows only archived rows under Archived", async () => {
    renderPanel();
    fireEvent.click(screen.getByRole("tab", { name: /^Archived/ }));
    await waitFor(() => expect(titles()).toHaveLength(1));
    expect(titles()[0]).toContain("Brand fetch finished");
  });

  it("moves between tabs with the arrow keys", () => {
    renderPanel();
    const all = screen.getByRole("tab", { name: /^All/ });
    all.focus();
    fireEvent.keyDown(all, { key: "ArrowRight" });
    const pages = screen.getByRole("tab", { name: /^Pages/ });
    expect(pages.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(pages);
    fireEvent.keyDown(pages, { key: "End" });
    expect(document.activeElement).toBe(
      screen.getByRole("tab", { name: /^Archived/ }),
    );
  });

  it("says when a tab is empty", () => {
    renderPanel();
    fireEvent.click(screen.getByRole("tab", { name: /^Tests/ }));
    expect(screen.getByText("Nothing about split tests yet")).toBeTruthy();
  });

  it("says when loading failed, with Try again", () => {
    const onRetry = vi.fn();
    renderPanel({ notifications: undefined, failed: true, onRetry });
    expect(screen.getByText("Couldn't load notifications")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("archives a row: the request at once, the move after its exit", async () => {
    const { onArchive, onSettle } = renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: "Archive: Page build finished" }),
    );
    expect(onArchive).toHaveBeenCalledWith(["1"], true);
    expect(onSettle).not.toHaveBeenCalled();
    await waitFor(() => expect(onSettle).toHaveBeenCalledWith(["1"], true));
  });

  it("brings an archived row back", () => {
    const { onArchive } = renderPanel();
    fireEvent.click(screen.getByRole("tab", { name: /^Archived/ }));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Move to inbox: Brand fetch finished",
      }),
    );
    expect(onArchive).toHaveBeenCalledWith(["5"], false);
  });

  it("opens a row", () => {
    const { onOpen } = renderPanel();
    fireEvent.click(
      screen.getByRole("button", { name: /^Unread:\s*Page build finished$/ }),
    );
    expect(onOpen).toHaveBeenCalledWith(NOTES[0]);
  });

  it("turns Mark all as read off when nothing is unread", () => {
    renderPanel({ unread: 0 });
    const button = screen.getByRole("button", { name: "Mark all as read" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows rows in their shape while loading", () => {
    renderPanel({ notifications: undefined });
    expect(screen.getByLabelText("Loading notifications")).toBeTruthy();
  });
});
