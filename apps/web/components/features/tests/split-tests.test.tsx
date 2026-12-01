// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StartTestDialog } from "./start-test-dialog";
import { TestView } from "./test-view";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push }),
}));

const BUILD = "11111111-1111-4111-8111-111111111111";
const COPY = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const TEST = "44444444-4444-4444-8444-444444444444";
const BRAND = "55555555-5555-4555-8555-555555555555";

const live = (
  id: string,
  key: string,
  family: boolean,
  inTest: string | null = null,
) => ({
  id,
  key,
  title: `${key} title`,
  url: `https://lp-bre.vercel.app/${key.toLowerCase()}`,
  family,
  in_test: inTest,
});

let candidates: Record<string, unknown>;
let posts: { url: string; body: unknown }[];
let test: Record<string, unknown>;

const version = (
  letter: string,
  key: string,
  id: string,
  visitors: number,
  clickers: number,
  over: Record<string, unknown> = {},
) => ({
  letter,
  build_id: id,
  key,
  title: `${key} title`,
  url: `https://lp-bre.vercel.app/${key.toLowerCase()}`,
  live: true,
  changed: false,
  visitors,
  views: visitors + 3,
  clickers,
  ...over,
});

beforeEach(() => {
  push.mockReset();
  posts = [];
  candidates = {
    page: live(BUILD, "BRE-12", true),
    reason: null,
    others: [live(OTHER, "BRE-3", false), live(COPY, "BRE-14", true)],
    active: null,
  };
  test = {
    id: TEST,
    key: "BRE-T1",
    name: "BRE-12 vs BRE-14",
    brand_id: BRAND,
    brand: "BREZ",
    status: "running",
    url: "https://lp-bre.vercel.app/bre-t1",
    error: null,
    winner_letter: null,
    job_id: null,
    created_at: "2026-12-01T10:00:00Z",
    started_at: "2026-12-01T10:01:00Z",
    ended_at: null,
    versions: [
      version("a", "BRE-12", BUILD, 200, 10),
      version("b", "BRE-14", COPY, 180, 18, { changed: true }),
    ],
    days: [],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), { status });
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      if (url === `/api/builds/${BUILD}/split-candidates`)
        return json(candidates);
      if (url === "/api/split-tests" && init?.method === "POST") {
        posts.push({ url, body });
        return json({ test_id: TEST }, 201);
      }
      if (url === `/api/split-tests/${TEST}/end` && init?.method === "POST") {
        posts.push({ url, body });
        return json({ ...test, status: "ending", winner_letter: body.winner });
      }
      if (url === `/api/split-tests/${TEST}`) return json(test);
      return json({ error: `unexpected ${url}` }, 500);
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function wrap(children: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  );
}

describe("Start a split test", () => {
  it("offers the brand's live pages, copies first, and starts a test of the ticked ones", async () => {
    wrap(
      <StartTestDialog
        open
        onOpenChange={() => {}}
        buildId={BUILD}
        pageKey="BRE-12"
      />,
    );
    const boxes = await screen.findAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    expect(screen.getByText("BRE-14 · Copy")).toBeTruthy();
    const start = screen.getByRole("button", { name: "Start test" });
    expect(start.hasAttribute("disabled")).toBe(true);
    fireEvent.click(boxes[1]!);
    fireEvent.click(screen.getByRole("button", { name: "Test 2 pages" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/tests/${TEST}`));
    expect(posts[0]?.body).toEqual({ build_ids: [BUILD, COPY] });
  });

  it("says why a page can't start one", async () => {
    candidates = {
      ...candidates,
      reason: "BRE-12 isn't live on Vercel. Publish it first.",
    };
    wrap(
      <StartTestDialog
        open
        onOpenChange={() => {}}
        buildId={BUILD}
        pageKey="BRE-12"
      />,
    );
    expect(
      await screen.findByText("BRE-12 isn't live on Vercel. Publish it first."),
    ).toBeTruthy();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("links to the test a page is in already", async () => {
    candidates = {
      ...candidates,
      active: { id: TEST, key: "BRE-T1", name: "x", status: "running" },
    };
    wrap(
      <StartTestDialog
        open
        onOpenChange={() => {}}
        buildId={BUILD}
        pageKey="BRE-12"
      />,
    );
    const open = await screen.findByRole("link", { name: "Open BRE-T1" });
    expect(open.getAttribute("href")).toBe(`/tests/${TEST}`);
  });
});

describe("A split test's screen", () => {
  it("shows the link, each version's numbers and a republished version's note", async () => {
    wrap(<TestView testId={TEST} />);
    expect(
      await screen.findByText("https://lp-bre.vercel.app/bre-t1"),
    ).toBeTruthy();
    expect(screen.getByText("Running")).toBeTruthy();
    expect(screen.getByText("5.0%")).toBeTruthy(); // 10 of 200
    expect(screen.getByText("10.0%")).toBeTruthy(); // 18 of 180
    expect(screen.getByText(/BRE-14 was published again/)).toBeTruthy();
  });

  it("ends the test on the chosen version, the best click rate first", async () => {
    wrap(<TestView testId={TEST} />);
    fireEvent.click(await screen.findByRole("button", { name: "End test…" }));
    const send = await screen.findByRole("button", {
      name: "Send everyone to B",
    });
    fireEvent.click(send);
    await waitFor(() =>
      expect(posts).toContainEqual({
        url: `/api/split-tests/${TEST}/end`,
        body: { winner: "b" },
      }),
    );
    expect(await screen.findByText("Ending")).toBeTruthy();
  });

  it("says why a test didn't start", async () => {
    test = {
      ...test,
      status: "failed",
      url: null,
      started_at: null,
      error: "Vercel isn't connected any more. Connect it in Settings.",
    };
    wrap(<TestView testId={TEST} />);
    expect(
      await screen.findByText(
        "Vercel isn't connected any more. Connect it in Settings.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
