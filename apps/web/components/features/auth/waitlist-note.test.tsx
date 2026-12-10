// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { WaitlistNote } from "./waitlist-note";

const rpc = vi.fn();
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc }),
}));

describe("WaitlistNote (B15.0, D161)", () => {
  beforeEach(() => rpc.mockReset());

  it("says new workspaces join a waitlist while sign-up is closed", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    render(await WaitlistNote());
    expect(rpc).toHaveBeenCalledWith("signup_open");
    expect(screen.getByText("New workspaces join a waitlist")).toBeTruthy();
  });

  it("shows nothing while sign-up is open, or when the switch can't be read", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await WaitlistNote()).toBeNull();
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await WaitlistNote()).toBeNull();
  });
});
