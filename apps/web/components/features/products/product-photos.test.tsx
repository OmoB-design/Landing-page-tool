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

import { toast } from "@/components/app/toaster";
import type { ProductPhoto } from "@/lib/validators/product";

import { ProductPhotos } from "./product-photos";

vi.mock("@/components/app/toaster", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/pages/images", () => ({
  UPLOADABLE: ["image/png", "image/jpeg", "image/webp"],
  uploadable: (file: File) => file.type.startsWith("image/"),
  prepareUpload: async (file: File) => `data:image/png;base64,${file.name}`,
}));

const photo = (name: string): ProductPhoto => ({
  source_url: `https://cdn.test/${name}`,
  asset_id: `a-${name}`,
  alt: name,
  url: `https://cdn.test/${name}`,
});
const FRONT = photo("front.png");
const BACK = photo("back.png");

function renderPhotos(photos: ProductPhoto[], onChange = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ProductPhotos productId="p-1" photos={photos} onChange={onChange} />
    </QueryClientProvider>,
  );
  return onChange;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.error).mockClear();
});

describe("Product photos (B15.4a, D166)", () => {
  it("marks the first as the main shot and removes one by saving the rest", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ photos: [BACK] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onChange = renderPhotos([FRONT, BACK]);
    expect(screen.getAllByText("Main")).toHaveLength(1);
    expect(
      screen.getByText(
        "Drag to reorder. The first is the main product shot on pages.",
      ),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([BACK]));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/products/p-1/photos",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ photos: [BACK.source_url] }),
      }),
    );
    expect(screen.queryByAltText("front.png")).toBeNull();
  });

  it("puts a photo back when the change can't be saved", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: "The photos changed. Reload the page." }),
            { status: 422 },
          ),
      ),
    );
    renderPhotos([FRONT, BACK]);
    fireEvent.click(screen.getByRole("button", { name: "Remove photo 2" }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "The photos changed. Reload the page.",
      ),
    );
    expect(screen.getByAltText("back.png")).toBeTruthy();
  });

  it("adds photos from the computer, one at a time", async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({ photos: [FRONT] }), {
          status: 200,
        });
      }),
    );
    const onChange = renderPhotos([]);
    expect(screen.getByText(/No photos yet/)).toBeTruthy();
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, {
      target: {
        files: [
          new File(["a"], "front.png", { type: "image/png" }),
          new File(["x"], "notes.pdf", { type: "application/pdf" }),
        ],
      },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith([FRONT]));
    expect(bodies).toEqual([{ data_url: "data:image/png;base64,front.png" }]);
    expect(toast.error).toHaveBeenCalledWith(
      "Photos must be PNG, JPEG or WebP.",
    );
    expect(screen.getByAltText("front.png")).toBeTruthy();
  });
});
