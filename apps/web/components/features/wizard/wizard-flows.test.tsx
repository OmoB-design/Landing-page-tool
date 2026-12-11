// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { WizardData } from "@/lib/wizard/queries";
import { parseWizard } from "@/lib/wizard/state";

import { ProductStep, TemplateStep } from "./steps";

// The wizard never leaves the page (D171): everything below opens in a window.
const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push }),
  usePathname: () => "/pages/new",
}));
let cloneEnabled = true;
vi.mock("@/lib/api/client", async (original) => ({
  ...(await original<typeof import("@/lib/api/client")>()),
  apiFetch: vi.fn((path: string) =>
    path === "/api/clone-terms"
      ? Promise.resolve({
          accepted_at: "2026-12-01T00:00:00Z",
          accepted_by: "Sam",
          clone_enabled: cloneEnabled,
          can_accept: true,
        })
      : Promise.reject(new Error(`unexpected ${path}`)),
  ),
}));
vi.mock("@/lib/offers/actions", () => ({ createOffer: vi.fn() }));
vi.mock("@/lib/brands/actions", () => ({ createBrand: vi.fn() }));

const base = parseWizard(new URLSearchParams());
const BRAND = "00000000-0000-4000-8000-0000000000b1";
const brand = {
  id: BRAND,
  name: "Tanbark",
  hasVoice: true,
  hasPositioning: true,
  currency: "USD",
  colours: [],
};
const data = (patch: Partial<WizardData> = {}) =>
  ({
    brands: [],
    products: [],
    offers: [],
    templates: [],
    ...patch,
  }) as unknown as WizardData;

function wrap(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  cloneEnabled = true;
  refresh.mockClear();
  push.mockClear();
});

describe("the wizard's brand and product step (D171)", () => {
  it("adds a first-time user's first brand in a window", () => {
    wrap(<ProductStep data={data()} state={base} update={vi.fn()} />);
    expect(screen.getByText("No brands yet")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Add your first brand" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a brand" });
    expect(within(dialog).getByLabelText("Website")).toBeTruthy();
    expect(
      within(dialog).getByRole("button", { name: "Fill by hand" }),
    ).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("adds another brand from beside the list", () => {
    wrap(
      <ProductStep
        data={data({ brands: [brand] })}
        state={base}
        update={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add a brand" }));
    expect(screen.getByRole("dialog", { name: "Add a brand" })).toBeTruthy();
  });

  it("adds a product from its store page first, or by hand", () => {
    wrap(
      <ProductStep
        data={data({ brands: [brand] })}
        state={{ ...base, brand: BRAND }}
        update={vi.fn()}
      />,
    );
    const productLine = screen.getByText(/No products yet\./);
    fireEvent.click(
      within(productLine).getByRole("button", { name: "Add one" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a product" });
    expect(within(dialog).getByLabelText("Product page")).toBeTruthy();
    expect(
      within(dialog)
        .getByRole("button", { name: "From its store page" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(within(dialog).getByRole("button", { name: "By hand" }));
    expect(within(dialog).getByLabelText("Product name")).toBeTruthy();
    // No way out of the wizard in the step itself.
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("adds an offer in a window", () => {
    wrap(
      <ProductStep
        data={data({ brands: [brand] })}
        state={{ ...base, brand: BRAND }}
        update={vi.fn()}
      />,
    );
    expect(screen.getByText(/This brand has no offers yet/)).toBeTruthy();
    const offerLine = screen.getByText(/This brand has no offers yet/);
    fireEvent.click(within(offerLine).getByRole("button", { name: "Add one" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText(/Name/)).toBeTruthy();
  });
});

describe("the wizard's template step (D171)", () => {
  const library = {
    id: "00000000-0000-4000-8000-0000000000t1",
    name: "Top 5",
    type: "listicle",
    description: null,
    sections: 6,
    group: "Library" as const,
  };

  it("hides Build with every template when there are none", async () => {
    wrap(<TemplateStep data={data()} state={base} update={vi.fn()} />);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText("No library templates yet")).toBeTruthy();
    expect(
      await screen.findByRole("button", { name: "Add your own" }),
    ).toBeTruthy();
  });

  it("sends an empty Yours to the library, and offers a clone when cloning is on", async () => {
    wrap(
      <TemplateStep
        data={data({ templates: [library] })}
        state={base}
        update={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Yours/ }));
    expect(screen.getByText("No templates of your own yet")).toBeTruthy();
    fireEvent.click(
      await screen.findByRole("button", { name: "Add your own" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Add your own template" }),
    ).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    fireEvent.click(screen.getByRole("button", { name: "See our templates" }));
    expect(screen.getByRole("radio", { name: /Top 5/ })).toBeTruthy();
  });

  it("offers no clone when cloning is off for the workspace", async () => {
    cloneEnabled = false;
    wrap(
      <TemplateStep
        data={data({ templates: [library] })}
        state={base}
        update={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Yours/ }));
    expect(await screen.findByText(/Use one of ours: every page/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add your own" })).toBeNull();
  });
});
