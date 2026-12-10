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
import type { StaffState } from "@/lib/validators/admin";

import { AdminStaff } from "./admin-staff";

vi.mock("@/components/app/toaster", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const ADA = {
  user_id: "u-ada",
  name: "Ada",
  email: "ada@lander.test",
  avatar_url: null,
  role: "admin" as const,
  added_at: "2026-12-10T09:26:00Z",
  added_by: null,
  you: true,
};
const SAM = {
  user_id: "u-sam",
  name: "Sam",
  email: "sam@lander.test",
  avatar_url: null,
  role: "staff" as const,
  added_at: "2026-12-10T12:00:00Z",
  added_by: "Ada",
  you: false,
};

function renderStaff(initial: StaffState) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <AdminStaff initial={initial} />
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

describe("Admin → Staff (B10.2a, D165)", () => {
  it("lets an admin add an existing account with a role, but never touch their own row", async () => {
    const added: StaffState = {
      your_role: "admin",
      staff: [
        ADA,
        SAM,
        { ...SAM, user_id: "u-kim", name: "Kim", email: "kim@lander.test" },
      ],
    };
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(added), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderStaff({ your_role: "admin", staff: [ADA, SAM] });

    // Your own row has no menu; Sam's does.
    expect(
      screen.queryByRole("button", { name: "Actions for Ada" }),
    ).toBeNull();
    const menu = openMenu("Sam");
    expect(within(menu).getByText("Take off staff")).toBeTruthy();
    fireEvent.keyDown(menu, { key: "Escape" });

    fireEvent.click(screen.getByRole("button", { name: "Add staff" }));
    const form = screen.getByRole("form", { name: "Add staff" });
    fireEvent.change(within(form).getByLabelText("Email"), {
      target: { value: "kim@lander.test" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(screen.getByText("Kim")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/staff",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ email: "kim@lander.test", role: "staff" }),
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("kim@lander.test is now staff");
  });

  it("shows the worker's refusal in the dialog", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error:
                "No Lander account uses that email. Ask them to sign up first.",
            }),
            { status: 422 },
          ),
      ),
    );
    renderStaff({ your_role: "admin", staff: [ADA] });
    fireEvent.click(screen.getByRole("button", { name: "Add staff" }));
    const form = screen.getByRole("form", { name: "Add staff" });
    fireEvent.change(within(form).getByLabelText("Email"), {
      target: { value: "nobody@lander.test" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Add" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "No Lander account uses that email. Ask them to sign up first.",
    );
  });

  it("gives staff who aren't admins a read-only list", () => {
    renderStaff({
      your_role: "staff",
      staff: [
        { ...ADA, you: false },
        { ...SAM, you: true },
      ],
    });
    expect(screen.queryByRole("button", { name: "Add staff" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Actions for/ })).toBeNull();
    expect(
      screen.getByText("Only Lander admins can change who’s staff."),
    ).toBeTruthy();
    expect(screen.getByText("Admin")).toBeTruthy();
  });
});
