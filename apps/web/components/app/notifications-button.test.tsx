// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NotificationsButton } from "@/components/app/notifications-button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useNotifications } from "@/lib/queries/notifications";

vi.mock("@/lib/queries/notifications", () => ({
  useNotifications: vi.fn(),
  useMarkNotificationsRead: vi.fn(() => ({ mutate: vi.fn() })),
  useArchiveNotifications: vi.fn(() => ({ mutate: vi.fn(), settle: vi.fn() })),
}));

function renderBell(unread: number) {
  vi.mocked(useNotifications).mockReturnValue({
    data: { notifications: [], unread },
  } as unknown as ReturnType<typeof useNotifications>);
  return render(
    <TooltipProvider>
      <NotificationsButton />
    </TooltipProvider>,
  );
}

describe("NotificationsButton", () => {
  it("announces unread notifications", () => {
    renderBell(3);
    expect(
      screen.getByRole("button", { name: "Notifications, 3 unread" }),
    ).toBeTruthy();
  });

  it("is a plain bell when everything is read", () => {
    const { container } = renderBell(0);
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(container.querySelector("[data-count]")).toBeNull();
  });

  it("counts up to 9, then shows 9+", () => {
    const { container, unmount } = renderBell(7);
    expect(container.querySelector("[data-count]")?.textContent).toContain("7");
    unmount();
    const many = renderBell(12);
    expect(many.container.querySelector("[data-count]")?.textContent).toContain(
      "9+",
    );
  });
});
