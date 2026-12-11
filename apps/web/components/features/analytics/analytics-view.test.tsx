// @vitest-environment jsdom
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ActivityDay, Analytics } from "@/lib/validators/analytics";

import { AnalyticsView } from "./analytics-view";

MotionGlobalConfig.skipAnimations = true;

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const point = (start: string, spend: number, built = 0) => ({
  start,
  spend_usd: spend,
  pages_built: built,
  pages_published: 0,
  pages_approved: built ? 1 : 0,
  edits: built ? 4 : 0,
  average_page_cost_usd: built ? spend / built : null,
  by_kind: (spend ? { k0: spend * 0.6, k1: spend * 0.4 } : {}) as Record<
    string,
    number
  >,
});

// 14 days from Monday 24 Nov 2025 (UTC) to Sunday 7 Dec; today is the last.
const ACTIVITY: ActivityDay[] = Array.from({ length: 14 }, (_, i) => ({
  day: new Date(Date.UTC(2025, 10, 24 + i)).toISOString().slice(0, 10),
  built: i === 8 ? 3 : 0,
  edited: i === 8 ? 2 : i === 10 ? 1 : 0,
  approved: 0,
  published: i === 8 ? 1 : 0,
  spend_usd: i === 8 ? 1.2 : 0,
}));

const DATA: Analytics = {
  range: "30d",
  since: "2026-09-29",
  bucket: "day",
  costs: true,
  spend_usd: 1.39,
  pages_built: 3,
  average_page_cost_usd: 0.6,
  pages_published: 1,
  pages_approved: 2,
  edits: 5,
  spend_over_time: [
    point("2026-10-27", 0.05),
    point("2026-10-28", 0.55, 2),
    point("2026-10-29", 0),
  ],
  by_brand: [
    { key: "a", label: "Lumé", spend_usd: 0.9, count: 2 },
    { key: "b", label: "Bré", spend_usd: 0.49, count: 1 },
  ],
  by_template: [{ key: "t", label: "Advertorial", spend_usd: 1.39, count: 3 }],
  by_kind: Array.from({ length: 8 }, (_, i) => ({
    key: `k${i}`,
    label: `Kind ${i + 1}`,
    spend_usd: 1 - i / 10,
    count: 8 - i,
  })),
  pages_by_status: [
    { status: "needs_review", count: 1 },
    { status: "published", count: 1 },
    { status: "failed", count: 1 },
  ],
  previous: {
    spend_usd: 1,
    pages_built: 3,
    average_page_cost_usd: null,
    pages_published: 0,
    pages_approved: 1,
    edits: 5,
  },
  activity: ACTIVITY,
  started: "2025-11-26",
};

beforeEach(() => push.mockClear());

describe("AnalyticsView", () => {
  it("leads with the figures as the chart's tabs, with the change on the period before", () => {
    render(<AnalyticsView data={DATA} />);
    const spend = screen.getByRole("tab", { name: /AI spend/ });
    expect(spend.getAttribute("aria-selected")).toBe("true");
    expect(within(spend).getByText("$1.39")).toBeTruthy();
    expect(within(spend).getByText("+39%")).toBeTruthy();
    // Unchanged reads "Same"; from nothing, or to an unknown, there's no chip.
    expect(
      within(screen.getByRole("tab", { name: /Pages built/ })).getByText(
        "Same",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("tab", { name: /Published/ })).queryByText(/%/),
    ).toBeNull();
    expect(
      within(
        screen.getByRole("tab", { name: /Average cost per page/ }),
      ).getByText("$0.60"),
    ).toBeTruthy();
    expect(screen.getByText("By day")).toBeTruthy();
    // Spend is stacked by the three kinds that spent most, then the rest.
    expect(screen.getAllByText("Everything else").length).toBeGreaterThan(0);
  });

  it("moves to another period through the URL, with the thumb there at once", async () => {
    render(<AnalyticsView data={DATA} />);
    const period = screen.getByRole("group", { name: "Period" });
    expect(
      within(period)
        .getByRole("button", { name: "30 days" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(within(period).getByRole("button", { name: "90 days" }));
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/analytics?range=90d", {
        scroll: false,
      }),
    );
  });

  it("shows a column's figures in the chart card on hover, and keeps every value in a table", () => {
    render(<AnalyticsView data={DATA} />);
    const column = screen.getByRole("button", { name: "28 Oct: $0.55" });
    fireEvent.pointerEnter(column);
    const tip = screen.getByRole("tooltip");
    expect(within(tip).getByText("Wed 28 Oct")).toBeTruthy();
    expect(within(tip).getByText("$0.55")).toBeTruthy();
    expect(within(tip).getByText("Kind 1")).toBeTruthy();
    expect(within(tip).getByText(/2 pages built/)).toBeTruthy();
    expect(column.getAttribute("aria-describedby")).toBe(tip.id);
    const table = screen.getByRole("table", { name: "AI spend, by day" });
    expect(within(table).getAllByRole("row")).toHaveLength(4);
  });

  it("moves between columns with the arrow keys and hides the card with Escape", async () => {
    render(<AnalyticsView data={DATA} />);
    const columns = screen.getAllByRole("button", { name: /Oct: \$/ });
    // One tab stop: the latest column.
    expect(columns.map((c) => c.tabIndex)).toEqual([-1, -1, 0]);
    columns[2]!.focus();
    fireEvent.keyDown(columns[2]!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(columns[1]);
    expect(within(screen.getByRole("tooltip")).getByText("$0.55")).toBeTruthy();
    fireEvent.keyDown(columns[1]!, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("switches the chart with the figures", () => {
    render(<AnalyticsView data={DATA} />);
    fireEvent.click(screen.getByRole("tab", { name: /Pages built/ }));
    expect(
      screen
        .getByRole("tab", { name: /Pages built/ })
        .getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("button", { name: "28 Oct: 2 pages built" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("table", { name: "Pages built, by day" }),
    ).toBeTruthy();
  });

  it("splits the spend by brand, template or kind, folding past six into Other", () => {
    render(<AnalyticsView data={DATA} />);
    const tray = screen.getByText("Where the money went").closest("section")!;
    const brands = within(tray).getByRole("table", { name: "Spend by brand" });
    const lume = within(brands).getByRole("rowheader", { name: "Lumé" });
    const row = lume.closest('[role="row"]') as HTMLElement;
    expect(within(row).getByText("$0.90")).toBeTruthy();
    expect(within(row).getByText("64.7%")).toBeTruthy();
    fireEvent.click(within(tray).getByRole("tab", { name: "Kinds of call" }));
    const kinds = within(tray).getByRole("table", {
      name: "Spend by kind of call",
    });
    expect(within(kinds).getByText("Other (3)")).toBeTruthy();
    expect(within(kinds).queryByText("Kind 8")).toBeNull();
    expect(
      within(kinds).getByRole("columnheader", { name: "Calls" }),
    ).toBeTruthy();
  });

  it("draws the pages from built to live, and what's not live yet", () => {
    render(<AnalyticsView data={DATA} />);
    const tray = screen.getByText("From built to live").closest("section")!;
    expect(within(tray).getByText("33%")).toBeTruthy();
    expect(within(tray).getByText("Approved")).toBeTruthy();
    const waiting = within(tray).getByRole("list", { name: "Not live yet" });
    expect(within(waiting).getByText("Needs review")).toBeTruthy();
    expect(within(waiting).getByText("Failed")).toBeTruthy();
  });

  it("lays the past year out day by day, with each day's card", () => {
    render(<AnalyticsView data={DATA} />);
    const tray = screen.getByText("Activity").closest("section")!;
    expect(within(tray).getByText(/7 things done on 2 days/)).toBeTruthy();
    expect(within(tray).getByText(/mostly on Tuesdays/)).toBeTruthy();
    const day = within(tray).getByRole("button", {
      name: "Tue 2 Dec: 3 pages built, edited twice, published once, $1.20 on AI",
    });
    fireEvent.pointerEnter(day);
    const tip = screen.getByRole("tooltip");
    expect(within(tip).getByText("Pages built")).toBeTruthy();
    expect(within(tip).getByText("3")).toBeTruthy();
    expect(within(tip).getByText("$1.20")).toBeTruthy();
    // One tab stop: today.
    const days = within(tray).getAllByRole("button");
    expect(days.filter((d) => d.tabIndex === 0)).toHaveLength(1);
    expect(days.at(-1)!.tabIndex).toBe(0);
  });

  it("shows customers counts, never amounts (D164)", () => {
    // What the worker sends anyone who isn't Lander staff: no amounts, no kinds of call, and
    // brands and templates counted in pages.
    const counts: Analytics = {
      ...DATA,
      costs: false,
      spend_usd: 0,
      average_page_cost_usd: null,
      previous: { ...DATA.previous!, spend_usd: 0 },
      spend_over_time: DATA.spend_over_time.map((p) => ({
        ...p,
        spend_usd: 0,
        average_page_cost_usd: null,
        by_kind: {},
      })),
      by_brand: DATA.by_brand.map((b) => ({ ...b, spend_usd: 0 })),
      by_template: DATA.by_template.map((t) => ({ ...t, spend_usd: 0 })),
      by_kind: [],
      activity: ACTIVITY.map((d) => ({ ...d, spend_usd: 0 })),
    };
    const { container } = render(<AnalyticsView data={counts} />);
    expect(container.textContent).not.toMatch(/\$|AI spend|cost|money/i);
    const tabs = screen
      .getAllByRole("tab")
      .slice(0, 4)
      .map((t) => t.getAttribute("aria-selected") === "true");
    expect(tabs).toEqual([true, false, false, false]);
    expect(
      within(screen.getByRole("tab", { name: /Edits/ })).getByText("5"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("tab", { name: /Approved/ })).getByText("+100%"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Edits/ }));
    expect(
      screen.getByRole("button", { name: "28 Oct: 4 edits" }),
    ).toBeTruthy();
    // Pages by brand and template, weighed by pages; no kinds of call.
    const tray = screen.getByText("What was built").closest("section")!;
    expect(
      within(tray).queryByRole("tab", { name: "Kinds of call" }),
    ).toBeNull();
    const brands = within(tray).getByRole("table", { name: "Pages by brand" });
    const row = within(brands)
      .getByRole("rowheader", { name: "Lumé" })
      .closest('[role="row"]') as HTMLElement;
    expect(within(row).getByText("66.7%")).toBeTruthy();
    expect(within(tray).getByText("3 pages")).toBeTruthy();
    // The activity grid without spend.
    const activity = screen.getByText("Activity").closest("section")!;
    expect(
      within(activity).getByRole("button", {
        name: "Tue 2 Dec: 3 pages built, edited twice, published once",
      }),
    ).toBeTruthy();
  });

  it("says when analytics can't be loaded, with Try again", () => {
    render(<AnalyticsView data={null} />);
    expect(screen.getByText("Analytics couldn’t load")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
