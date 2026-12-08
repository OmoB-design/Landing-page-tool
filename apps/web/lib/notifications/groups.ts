// The notification tray's groups (owner, 2026-12-08: "group the notification types we have, so
// users can navigate between them", D154). A notification's group comes from the job that wrote
// it; budget alerts are their own (they show under All only).

export type NotificationGroup =
  "pages" | "publishing" | "tests" | "brands" | "spend" | "other";

/** The tray's tabs, in order. All holds every group; Archived comes after a divider. */
export const NOTIFICATION_TABS = [
  { id: "all", label: "All" },
  { id: "pages", label: "Pages" },
  { id: "publishing", label: "Publishing" },
  { id: "tests", label: "Tests" },
  { id: "brands", label: "Brands" },
  { id: "archived", label: "Archived" },
] as const;
export type NotificationTab = (typeof NOTIFICATION_TABS)[number]["id"];

/** Every job kind the worker runs (services/worker/app/jobs/registry.py) and its group. */
const JOB_GROUPS: Record<string, NotificationGroup> = {
  // Making and changing a page.
  build: "pages",
  redraft: "pages",
  offer_apply: "pages",
  agent_turn: "pages",
  image_generate: "pages",
  image_edit: "pages",
  product_fidelity: "pages",
  mobile_optimize: "pages",
  qa: "pages",
  export: "pages",
  template_clone: "pages",
  template_analyze: "pages",
  // Putting a page live, or taking it down.
  publish_vercel: "publishing",
  publish_shopify_page: "publishing",
  publish_shopify_editable: "publishing",
  shopify_layout_check: "publishing",
  unpublish_vercel: "publishing",
  unpublish_shopify_page: "publishing",
  // Split tests.
  split_test_deploy: "tests",
  split_test_orders: "tests",
  // Brands and their products.
  brand_autofetch: "brands",
  brand_assets: "brands",
  product_pull: "brands",
  product_briefing: "brands",
};

/** A notification's group: budget alerts are spend; the rest follow their job's kind. */
export function notificationGroup(
  kind: string,
  jobKind: string | null,
): NotificationGroup {
  if (kind.startsWith("budget_")) return "spend";
  return (jobKind && JOB_GROUPS[jobKind]) || "other";
}

/** What a notification points at, from its build and its job's payload. */
export type NotificationRefs = {
  buildId: string | null;
  jobKind: string | null;
  brandId: string | null;
  testId: string | null;
  productId: string | null;
  /** The product's brand (product briefings carry only the product). */
  productBrandId: string | null;
  templateId: string | null;
};

/** Where opening a notification goes: its page, test, brand, product or template. */
export function notificationHref(
  group: NotificationGroup,
  refs: NotificationRefs,
): string | null {
  if (refs.buildId) return `/pages/${refs.buildId}`;
  switch (group) {
    case "tests":
      return refs.testId ? `/tests/${refs.testId}` : "/tests";
    case "brands": {
      const brandId = refs.brandId ?? refs.productBrandId;
      if (refs.productId && brandId)
        return `/brands/${brandId}/products/${refs.productId}`;
      if (brandId)
        return refs.jobKind === "product_pull"
          ? `/brands/${brandId}/products`
          : `/brands/${brandId}`;
      return "/brands";
    }
    case "pages":
      return refs.templateId ? `/templates/${refs.templateId}` : null;
    case "spend":
      return "/brands";
    default:
      return null;
  }
}

/** Whether a notification belongs on a tab: archived ones only on Archived. */
export function onTab(
  tab: NotificationTab,
  note: { group: NotificationGroup; archived_at: string | null },
): boolean {
  if (tab === "archived") return note.archived_at !== null;
  if (note.archived_at !== null) return false;
  return tab === "all" || note.group === tab;
}
