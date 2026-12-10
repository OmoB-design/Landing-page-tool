// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/app/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { WorkspacesState } from "@/lib/validators/admin";

import { AdminWorkspaces } from "./admin-workspaces";

vi.mock("@/components/app/toaster", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const WAITING = {
  id: "o-wait",
  name: "Lumé",
  owner_name: "Kim",
  owner_email: "kim@lume.test",
  created_at: "2026-12-10T08:00:00Z",
  members: 1,
  pages_this_month: 0,
  spend_today_usd: 0,
  daily_ai_limit_usd: null,
  waitlisted_at: "2026-12-10T08:00:00Z",
};
const ACTIVE = {
  id: "o-in",
  name: "Tanbark Studio",
  owner_name: "Ada",
  owner_email: "ada@tanbark.test",
  created_at: "2026-11-01T08:00:00Z",
  members: 3,
  pages_this_month: 12,
  spend_today_usd: 4.2,
  daily_ai_limit_usd: 50,
  waitlisted_at: null,
};

function state(overrides: Partial<WorkspacesState> = {}): WorkspacesState {
  return {
    your_role: "admin",
    signup_open: true,
    default_daily_ai_limit_usd: 20,
    totals: {
      spend_today_usd: 4.2,
      workspaces: 2,
      waiting: 1,
      pages_this_month: 12,
    },
    workspaces: [WAITING, ACTIVE],
    matching: 2,
    ...overrides,
  };
}

function renderWorkspaces(initial: WorkspacesState) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <AdminWorkspaces initial={initial} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.success).mockClear();
});

function openMenu(label: string) {
  fireEvent.pointerDown(
    screen.getByRole("button", { name: `Actions for ${label}` }),
    { button: 0, ctrlKey: false },
  );
  return screen.getByRole("menu");
}

describe("Admin → Workspaces (B10.2a, D165)", () => {
  it("shows Lander's totals and each workspace's owner, usage, limit and state", () => {
    renderWorkspaces(state());
    const totals = screen.getByRole("region", { name: "Across Lander" });
    expect(within(totals).getByText("$4.20")).toBeTruthy();
    expect(within(totals).getByText("Waiting")).toBeTruthy();

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]!.textContent).toContain("Lumé");
    expect(rows[0]!.textContent).toContain("kim@lume.test");
    expect(rows[0]!.textContent).toContain("$20 default");
    expect(rows[0]!.textContent).toContain("Waiting");
    expect(rows[1]!.textContent).toContain("$4.20");
    expect(rows[1]!.textContent).toContain("$50");
    expect(rows[1]!.textContent).toContain("Active");
  });

  it("lets a waiting workspace in from its menu", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/let-in")
        ? new Response(JSON.stringify({ ...WAITING, waitlisted_at: null }))
        : new Response(
            JSON.stringify(
              state({
                workspaces: [{ ...WAITING, waitlisted_at: null }, ACTIVE],
              }),
            ),
          ),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspaces(state());

    expect(within(openMenu("Tanbark Studio")).queryByText("Let in")).toBeNull();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.click(within(openMenu("Lumé")).getByText("Let in"));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Lumé is in", {
        description: "It can start building now.",
      }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/workspaces/o-wait/let-in",
      expect.objectContaining({ method: "POST" }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("row")[1]!.textContent).toContain("Active"),
    );
  });

  it("asks before sending new sign-ups to the waitlist", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ signup_open: false })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspaces(state());
    fireEvent.click(screen.getByRole("switch", { name: "Sign-up open" }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use the waitlist" }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "New sign-ups go on the waitlist",
      ),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/signup",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ signup_open: false }),
      }),
    );
  });

  it("sets a daily AI limit, and refuses an amount that isn't one", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ...ACTIVE, daily_ai_limit_usd: 75 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWorkspaces(state());
    fireEvent.click(
      within(openMenu("Tanbark Studio")).getByText(/Daily AI limit/),
    );
    const form = screen.getByRole("form", { name: "Daily AI limit" });
    const amount = within(form).getByLabelText("Amount a day, in US dollars");
    fireEvent.change(amount, { target: { value: "lots" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect(within(form).getByRole("alert").textContent).toBe(
      "Enter an amount between $0.01 and $10,000.",
    );
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(amount, { target: { value: "$75" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Daily AI limit saved for Tanbark Studio",
      ),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/workspaces/o-in",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ daily_ai_limit_usd: 75 }),
      }),
    );
  });

  it("leaves the sign-up switch to admins", () => {
    renderWorkspaces(state({ your_role: "staff" }));
    const toggle = screen.getByRole("switch", { name: "Sign-up open" });
    expect(toggle.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByText(/Only Lander admins can change this\./),
    ).toBeTruthy();
  });
});
