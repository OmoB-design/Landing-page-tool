// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FontField, matchFonts } from "./font-field";

const FONTS = [
  { family: "Roboto", category: "Sans Serif" },
  { family: "Inter", category: "Sans Serif" },
  { family: "Playfair Display", category: "Serif" },
  { family: "Roboto Slab", category: "Serif" },
  { family: "Fraunces", category: "Serif" },
  { family: "DM Sans", category: "Sans Serif" },
];

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <FontField
        id="font"
        label="Heading font"
        value={value}
        onChange={setValue}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

function renderField(initial?: string) {
  const client = new QueryClient();
  client.setQueryData(["fonts"], FONTS);
  render(
    <QueryClientProvider client={client}>
      <Harness initial={initial} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  // Radix positions the list with these; jsdom has none.
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});
afterEach(() => {
  cleanup();
  document.head
    .querySelectorAll("link[id^=font-sample-]")
    .forEach((link) => link.remove());
});

describe("matchFonts", () => {
  it("puts names that start with the text before names that contain it", () => {
    expect(matchFonts(FONTS, "ro").map((f) => f.family)).toEqual([
      "Roboto",
      "Roboto Slab",
    ]);
    expect(matchFonts(FONTS, "sans").map((f) => f.family)).toEqual(["DM Sans"]);
    expect(matchFonts(FONTS, " ")).toHaveLength(FONTS.length);
  });
});

describe("FontField", () => {
  it("shows the template's font when empty", () => {
    renderField();
    expect(
      screen.getByRole("button", {
        name: "Heading font: the template's font",
      }),
    ).toBeTruthy();
  });

  it("searches Google Fonts and picks one with the keyboard", async () => {
    renderField();
    fireEvent.click(screen.getByRole("button", { name: /Heading font/ }));
    const search = await screen.findByRole("combobox");
    fireEvent.change(search, { target: { value: "play" } });
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(search, { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByTestId("value").textContent).toBe("Playfair Display"),
    );
    expect(
      document
        .getElementById("font-sample-playfair-display")
        ?.getAttribute("href"),
    ).toContain("family=Playfair+Display");
  });

  it("clears back to the template's font", async () => {
    renderField("Inter");
    fireEvent.click(screen.getByRole("button", { name: /Heading font/ }));
    fireEvent.click(await screen.findByRole("option", { name: /Template/ }));
    await waitFor(() =>
      expect(screen.getByTestId("value").textContent).toBe(""),
    );
  });

  it("warns about a saved font that isn't on Google Fonts", () => {
    renderField("PP Eiko");
    expect(
      screen.getByText(/PP Eiko isn’t on Google Fonts/).textContent,
    ).toContain("pages use the template’s font");
  });
});
