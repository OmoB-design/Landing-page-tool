// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SiteState } from "@/lib/validators/tracking";
import { EMPTY_TRACKING } from "@/lib/validators/tracking";

import { BrandTracking } from "./tracking-form";

const saveTracking = vi.fn();
vi.mock("@/lib/brands/tracking-actions", () => ({
  saveTracking: (...args: unknown[]) => saveTracking(...args) as unknown,
}));

const LIVE: SiteState = {
  brand_id: "brand-1",
  vercel_connected: true,
  live: [
    {
      build_id: "b1",
      key: "LUM-1",
      url: "https://lp-lum.vercel.app/lum-1",
    },
  ],
  job_id: null,
  last_update: null,
  deployed_at: "2026-12-10T10:00:00.000Z",
};

function renderTab(
  site: SiteState | null,
  { canEdit = true, savedAt = null as string | null } = {},
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <BrandTracking
        brandId="brand-1"
        brandName="Lumé"
        defaults={{ ...EMPTY_TRACKING, meta_pixel_id: "1234567890" }}
        savedAt={savedAt}
        canEdit={canEdit}
        site={site}
      />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  saveTracking.mockReset();
  vi.unstubAllGlobals();
});

describe("Tracking tab (B15.6b, D172)", () => {
  it("checks a code before saving, then saves", async () => {
    saveTracking.mockResolvedValue({ ok: true });
    renderTab(LIVE);
    const ga4 = screen.getByLabelText("Google Analytics 4");
    fireEvent.change(ga4, { target: { value: "UA-1234-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save codes" }));
    await waitFor(() =>
      expect(
        screen.getByText(/starts with G-, like G-AB12CD34EF/),
      ).toBeTruthy(),
    );
    expect(saveTracking).not.toHaveBeenCalled();
    fireEvent.change(ga4, { target: { value: "g-ab12cd34ef" } });
    fireEvent.click(screen.getByRole("button", { name: "Save codes" }));
    await waitFor(() => expect(saveTracking).toHaveBeenCalledOnce());
    expect(saveTracking.mock.calls[0]![0]).toBe("brand-1");
    // The field then shows what was saved, in capitals.
    await waitFor(() =>
      expect((ga4 as HTMLInputElement).value).toBe("G-AB12CD34EF"),
    );
    // Codes saved after the site last went out: the live pages carry the old ones.
    await waitFor(() =>
      expect(
        screen.getByText(/1 page below still carries the ones before/),
      ).toBeTruthy(),
    );
  });

  it("lets a member see the codes but not change them", () => {
    renderTab(LIVE, { canEdit: false });
    expect(
      (screen.getByLabelText("Meta Pixel ID") as HTMLInputElement).value,
    ).toBe("1234567890");
    // Out of reach inside the disabled fieldset.
    expect(screen.getByLabelText("Meta Pixel ID").matches(":disabled")).toBe(
      true,
    );
    expect(screen.queryByRole("button", { name: "Save codes" })).toBeNull();
    expect(
      screen.getByText("Only owners and admins can change these."),
    ).toBeTruthy();
    // Members may publish, so they may update the live pages too.
    expect(
      screen.getByRole("button", { name: "Update live pages" }),
    ).toBeTruthy();
  });

  it("lists the live pages and updates them", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ ...LIVE, job_id: "job-1" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderTab(LIVE, { savedAt: "2026-12-11T10:00:00.000Z" });
    expect(screen.getByText("LUM-1")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "lp-lum.vercel.app/lum-1" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Update live pages" }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/brands/brand-1/site",
        expect.objectContaining({ method: "POST" }),
      ),
    );
  });

  it("says when nothing is live, or Vercel isn't connected", () => {
    renderTab({ ...LIVE, live: [] });
    expect(
      screen.getByText(/None of Lumé’s pages is live on Vercel yet/),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Update live pages" }),
    ).toBeNull();
    cleanup();
    renderTab({ ...LIVE, vercel_connected: false, live: [] });
    expect(
      screen.getByRole("link", { name: "Settings → Connections" }),
    ).toBeTruthy();
  });
});
