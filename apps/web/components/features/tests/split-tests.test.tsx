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
import { TestsView } from "./tests-view";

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
  chance_best: null as number | null,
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
      version("a", "BRE-12", BUILD, 200, 10, {
        chance_best: 0.18,
        orders: 4,
        revenue: 120,
      }),
      version("b", "BRE-14", COPY, 180, 18, {
        changed: true,
        chance_best: 0.82,
        orders: 10,
        revenue: 315.5,
      }),
    ],
    days: [
      { day: "2026-11-30", letter: "a", visitors: 90, views: 95, clickers: 4 },
      { day: "2026-11-30", letter: "b", visitors: 80, views: 84, clickers: 8 },
      {
        day: "2026-12-01",
        letter: "a",
        visitors: 110,
        views: 108,
        clickers: 6,
      },
      {
        day: "2026-12-01",
        letter: "b",
        visitors: 100,
        views: 99,
        clickers: 10,
      },
    ],
    verdict: {
      kind: "ahead",
      letter: "b",
      chance: 0.82,
      need_letter: null,
      need_visitors: 0,
      need_clicks: 0,
      basis: "clicks",
    },
    purchases: {
      counting: true,
      reason: null,
      checked_at: "2026-12-01T10:30:00Z",
      pending: 2,
      currency: "USD",
    },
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
      if (
        url === `/api/split-tests/${TEST}/orders` &&
        init?.method === "POST"
      ) {
        posts.push({ url, body });
        return json({ job_id: "66666666-6666-4666-8666-666666666666" }, 202);
      }
      if (url.startsWith("/api/jobs/"))
        return json({ error: "no jobs here" }, 404);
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
    expect(screen.getAllByText("5.0%").length).toBeGreaterThan(0); // 10 of 200
    expect(screen.getAllByText("10.0%").length).toBeGreaterThan(0); // 18 of 180
    expect(screen.getByText(/BRE-14 changed mid-test/)).toBeTruthy();
    expect(
      screen.getByText("B is ahead: 82% chance it’s the better page."),
    ).toBeTruthy();
    expect(screen.getByText("82%")).toBeTruthy(); // B's chance to be best
    // The days, for screen readers: B's click rate on 1 Dec (10 of 100).
    expect(
      screen.getByRole("table", { name: /Click rate per day/ }),
    ).toBeTruthy();
    expect(screen.getAllByText("10.0%").length).toBeGreaterThan(1);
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

describe("Tests", () => {
  it("groups the workspace's tests by status, each with its verdict", async () => {
    const row = (over: Record<string, unknown>) => ({
      id: TEST,
      key: "BRE-T1",
      name: "BRE-12 vs BRE-14",
      brand_id: BRAND,
      brand: "BREZ",
      status: "running",
      winner_letter: null,
      pages: ["BRE-12", "BRE-14"],
      visitors: 380,
      created_at: "2026-12-01T10:00:00Z",
      started_at: "2026-12-01T10:01:00Z",
      ended_at: null,
      verdict: {
        kind: "ahead",
        letter: "b",
        chance: 0.82,
        need_letter: null,
        need_visitors: 0,
        need_clicks: 0,
      },
      ...over,
    });
    render(
      <TestsView
        tests={
          [
            row({}),
            row({
              id: OTHER,
              key: "BRE-T0",
              status: "ended",
              winner_letter: "a",
              visitors: 1200,
              verdict: null,
            }),
          ] as never
        }
      />,
    );
    expect(screen.getByText("Running")).toBeTruthy();
    expect(screen.getByText("Ended")).toBeTruthy();
    expect(screen.getByText("B ahead · 82%")).toBeTruthy();
    expect(screen.getByText("Winner: A")).toBeTruthy();
    expect(screen.getByText("380 visitors")).toBeTruthy();
    expect(screen.getByText("1,200 visitors")).toBeTruthy();
  });

  it("explains how to start one when there are none", async () => {
    render(<TestsView tests={[]} />);
    expect(screen.getByText("No tests yet")).toBeTruthy();
  });
});

describe("Purchases", () => {
  it("shows each version's orders, revenue and conversion, and checks now", async () => {
    wrap(<TestView testId={TEST} />);
    expect(await screen.findByText("Purchases")).toBeTruthy();
    expect(screen.getByText("$315.50")).toBeTruthy(); // B's revenue
    expect(screen.getByText("5.6%")).toBeTruthy(); // B: 10 of 180
    expect(screen.getByText(/2 recent orders are waiting/)).toBeTruthy();
    expect(
      screen.getByText(
        /Judged on store clicks until 10 orders are traced \(14 so far\)/,
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    await waitFor(() =>
      expect(posts).toContainEqual({
        url: `/api/split-tests/${TEST}/orders`,
        body: undefined,
      }),
    );
  });

  it("checks the orders on opening when the last check is old, not when it's recent", async () => {
    wrap(<TestView testId={TEST} />); // last checked a day ago
    await waitFor(() =>
      expect(posts.filter((p) => p.url.endsWith("/orders"))).toHaveLength(1),
    );
    cleanup();
    posts = [];
    test = {
      ...test,
      purchases: {
        ...(test.purchases as Record<string, unknown>),
        checked_at: new Date().toISOString(),
      },
    };
    wrap(<TestView testId={TEST} />);
    await screen.findByText("Purchases");
    expect(posts.filter((p) => p.url.endsWith("/orders"))).toHaveLength(0);
  });

  it("says how to count purchases without a store", async () => {
    test = {
      ...test,
      purchases: {
        counting: false,
        reason:
          "Connect the brand's Shopify store in Settings → Connections to count purchases.",
        checked_at: null,
        pending: 0,
        currency: null,
      },
    };
    wrap(<TestView testId={TEST} />);
    expect(
      await screen.findByText(/Connect the brand's Shopify store/),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check now" })).toBeNull();
    expect(screen.getByText(/Judged on store clicks\./)).toBeTruthy();
  });
});
