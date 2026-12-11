// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EmptyState } from "@/components/app/empty-state";

describe("EmptyState", () => {
  it("shows the art, the title, the body and the actions", () => {
    const { container } = render(
      <EmptyState
        art="pages"
        title="No pages yet"
        action={<button>New page</button>}
      >
        Pages you build appear here.
      </EmptyState>,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "No pages yet" }),
    ).toBeTruthy();
    expect(screen.getByText("Pages you build appear here.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New page" })).toBeTruthy();
    const art = container.querySelector("[data-dot-art]");
    expect(art?.getAttribute("data-dot-art")).toBe("pages");
    // The art is decoration: screen readers hear the words only.
    expect(art?.getAttribute("aria-hidden")).toBe("true");
    expect(
      container
        .querySelector("[data-empty-state]")
        ?.getAttribute("data-empty-state"),
    ).toBe("page");
  });

  it("goes without art, body or actions, at the inline size and another heading level", () => {
    const { container } = render(
      <EmptyState size="inline" heading="h1" title="Nothing archived" />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Nothing archived" }),
    ).toBeTruthy();
    expect(container.querySelector("[data-dot-art]")).toBeNull();
    expect(
      container
        .querySelector("[data-empty-state]")
        ?.getAttribute("data-empty-state"),
    ).toBe("inline");
  });
});
