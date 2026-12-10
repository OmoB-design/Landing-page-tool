// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/app/toaster";
import {
  manualProductFormSchema,
  manualProductRequest,
} from "@/lib/validators/product";

import { AddProductDialog } from "./add-product-dialog";

vi.mock("@/components/app/toaster", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/pages/images", () => ({
  UPLOADABLE: ["image/png", "image/jpeg", "image/webp"],
  uploadable: (file: File) => file.type.startsWith("image/"),
  prepareUpload: async (file: File) => `data:image/png;base64,${file.name}`,
}));

const FORM = {
  name: "Merino crew",
  price: "",
  sale_price: "",
  currency: "GBP",
  description: "",
  url: "",
};

beforeEach(() => {
  URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.mocked(toast.success).mockClear();
  vi.mocked(toast.error).mockClear();
});

function renderDialog(onCreated = vi.fn()) {
  render(
    <AddProductDialog
      brandId="b-1"
      currency="GBP"
      defaultUrl="https://shop.test/products/crew"
      open
      onOpenChange={() => {}}
      onCreated={onCreated}
    />,
  );
  return onCreated;
}

const field = (name: string) => screen.getByLabelText(name);

describe("Add a product by hand (B15.4a, D166)", () => {
  it("checks the prices and leaves empty fields out of the request", () => {
    const check = (patch: Partial<typeof FORM>) =>
      manualProductFormSchema.safeParse({ ...FORM, ...patch }).success;
    expect(check({})).toBe(true);
    expect(check({ name: " " })).toBe(false);
    expect(check({ price: "24.99", sale_price: "19" })).toBe(true);
    expect(check({ price: "24", sale_price: "30" })).toBe(false);
    expect(check({ sale_price: "19" })).toBe(false); // a sale price needs the price
    expect(check({ price: "24.999" })).toBe(false);
    expect(check({ url: "shop.test" })).toBe(false);
    expect(manualProductRequest({ ...FORM, price: " 24 " })).toEqual({
      name: "Merino crew",
      price: "24",
      sale_price: null,
      currency: "GBP",
      description: null,
      url: null,
    });
  });

  it("saves the product, then its photos one at a time in the order chosen", async () => {
    const calls: { url: string; body: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push({ url, body: JSON.parse(String(init.body)) });
        return url.endsWith("/photos")
          ? new Response(JSON.stringify({ photos: [] }), { status: 200 })
          : new Response(JSON.stringify({ id: "p-9", handle: "merino-crew" }), {
              status: 201,
            });
      }),
    );
    const onCreated = renderDialog();
    expect(field("Store link")).toHaveProperty(
      "value",
      "https://shop.test/products/crew",
    );
    fireEvent.change(field("Product name"), {
      target: { value: "Merino crew" },
    });
    fireEvent.change(field("Price"), { target: { value: "24.99" } });
    const input =
      document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, {
      target: {
        files: [
          new File(["a"], "front.png", { type: "image/png" }),
          new File(["b"], "back.png", { type: "image/png" }),
        ],
      },
    });
    expect(screen.getByAltText("Photo 1")).toHaveProperty(
      "src",
      "blob:front.png",
    );
    expect(screen.getByText("Main")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));

    await waitFor(() =>
      expect(onCreated).toHaveBeenCalledWith({
        id: "p-9",
        handle: "merino-crew",
      }),
    );
    expect(calls.map((c) => c.url)).toEqual([
      "/api/brands/b-1/products",
      "/api/products/p-9/photos",
      "/api/products/p-9/photos",
    ]);
    expect(calls[0]?.body).toMatchObject({
      name: "Merino crew",
      price: "24.99",
      currency: "GBP",
      url: "https://shop.test/products/crew",
    });
    expect(calls[1]?.body).toEqual({
      data_url: "data:image/png;base64,front.png",
    });
    expect(calls[2]?.body).toEqual({
      data_url: "data:image/png;base64,back.png",
    });
    expect(toast.success).toHaveBeenCalledWith("Product added");
  });

  it("shows why the product wasn't saved and stays open", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: "That brand isn't available." }),
            {
              status: 404,
            },
          ),
      ),
    );
    const onCreated = renderDialog();
    fireEvent.change(field("Product name"), { target: { value: "Crew" } });
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "That brand isn't available.",
    );
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("doesn't send a sale price above the price", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderDialog();
    fireEvent.change(field("Product name"), { target: { value: "Crew" } });
    fireEvent.change(field("Price"), { target: { value: "20" } });
    fireEvent.change(field("Sale price"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
    expect(
      await screen.findByText(
        "The sale price should be lower than the regular price.",
      ),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
