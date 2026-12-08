import { describe, expect, it } from "vitest";

import {
  type NotificationRefs,
  notificationGroup,
  notificationHref,
  onTab,
} from "./groups";

const refs = (over: Partial<NotificationRefs> = {}): NotificationRefs => ({
  buildId: null,
  jobKind: null,
  brandId: null,
  testId: null,
  productId: null,
  productBrandId: null,
  templateId: null,
  ...over,
});

describe("notificationGroup", () => {
  it("groups by the job that wrote the notification", () => {
    expect(notificationGroup("job_succeeded", "build")).toBe("pages");
    expect(notificationGroup("job_failed", "agent_turn")).toBe("pages");
    expect(notificationGroup("job_succeeded", "publish_vercel")).toBe(
      "publishing",
    );
    expect(notificationGroup("job_succeeded", "unpublish_shopify_page")).toBe(
      "publishing",
    );
    expect(notificationGroup("job_failed", "split_test_deploy")).toBe("tests");
    expect(notificationGroup("job_succeeded", "product_pull")).toBe("brands");
  });

  it("keeps budget alerts apart, and unknown jobs as other", () => {
    expect(notificationGroup("budget_80", null)).toBe("spend");
    expect(notificationGroup("budget_100", null)).toBe("spend");
    expect(notificationGroup("job_succeeded", "noop_demo")).toBe("other");
    expect(notificationGroup("job_succeeded", null)).toBe("other");
  });
});

describe("notificationHref", () => {
  it("opens the page a job was about", () => {
    expect(
      notificationHref("publishing", refs({ buildId: "b1", jobKind: "qa" })),
    ).toBe("/pages/b1");
  });

  it("opens the test, the brand, its products or a product", () => {
    expect(notificationHref("tests", refs({ testId: "t1" }))).toBe("/tests/t1");
    expect(notificationHref("tests", refs({ brandId: "x" }))).toBe("/tests");
    expect(
      notificationHref(
        "brands",
        refs({ brandId: "br", jobKind: "brand_assets" }),
      ),
    ).toBe("/brands/br");
    expect(
      notificationHref(
        "brands",
        refs({ brandId: "br", jobKind: "product_pull" }),
      ),
    ).toBe("/brands/br/products");
    expect(
      notificationHref(
        "brands",
        refs({ productId: "p1", productBrandId: "br" }),
      ),
    ).toBe("/brands/br/products/p1");
    expect(notificationHref("brands", refs())).toBe("/brands");
  });

  it("opens a cloned template, the brands for a budget alert, and nothing else", () => {
    expect(notificationHref("pages", refs({ templateId: "tp" }))).toBe(
      "/templates/tp",
    );
    expect(notificationHref("spend", refs())).toBe("/brands");
    expect(notificationHref("other", refs())).toBeNull();
  });
});

describe("onTab", () => {
  const live = { group: "pages" as const, archived_at: null };
  const archived = { group: "pages" as const, archived_at: "2026-12-08" };

  it("shows a notification under All and its own group", () => {
    expect(onTab("all", live)).toBe(true);
    expect(onTab("pages", live)).toBe(true);
    expect(onTab("tests", live)).toBe(false);
    expect(onTab("archived", live)).toBe(false);
  });

  it("shows an archived one only under Archived", () => {
    expect(onTab("all", archived)).toBe(false);
    expect(onTab("pages", archived)).toBe(false);
    expect(onTab("archived", archived)).toBe(true);
  });

  it("shows budget alerts under All only", () => {
    const spend = { group: "spend" as const, archived_at: null };
    expect(onTab("all", spend)).toBe(true);
    expect(onTab("pages", spend)).toBe(false);
  });
});
