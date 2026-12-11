// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { TypingSave } from "@/lib/pages/typing-queue";
import type { DeskState } from "@/lib/validators/desk";

import { DeskProvider, useDesk } from "./desk-context";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
const toastError = vi.fn();
vi.mock("@/components/app/toaster", () => ({
  toast: Object.assign(vi.fn(), {
    error: (...args: unknown[]) => toastError(...args),
    success: vi.fn(),
  }),
}));

const DESK = {
  build: {
    id: "b1",
    status: "needs_review",
    page_version: 3,
    approved_at: null,
    approved_by: null,
  },
  fragments: [],
  paragraphs: [],
  sections: {},
  snapshots: [],
  redraft: null,
  layout: [],
  can_redo: false,
} as unknown as DeskState;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  toastError.mockReset();
});

/** Renders the desk and hands back its saveTyping. */
function desk() {
  let save: ((b: number, o: string, t: string) => Promise<TypingSave>) | null =
    null;
  function Grab() {
    save = useDesk().saveTyping;
    return null;
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeskProvider buildId="b1" meId="me" initial={DESK}>
        <Grab />
      </DeskProvider>
    </QueryClientProvider>,
  );
  return (block: number, original: string, text: string) =>
    act(() => save!(block, original, text));
}

function answer(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

describe("typing saves (B15.7)", () => {
  it("says retry, quietly, when the request didn't get through", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const save = desk();
    await expect(save(1, "Old", "New")).resolves.toBe("retry");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("says retry when Lander's worker can't be reached", async () => {
    answer(503, { error: "Lander isn't reachable right now." });
    const save = desk();
    await expect(save(1, "Old", "New")).resolves.toBe("retry");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("says refused, with the reason, when the save is turned down", async () => {
    answer(409, { error: "This line was changed elsewhere." });
    const save = desk();
    await expect(save(1, "Old", "New")).resolves.toBe("refused");
    expect(toastError).toHaveBeenCalledWith(
      "This line was changed elsewhere.",
      expect.objectContaining({ action: expect.anything() }),
    );
  });
});
