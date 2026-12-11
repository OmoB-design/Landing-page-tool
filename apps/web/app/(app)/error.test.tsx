// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import GlobalError from "../global-error";
import TemplateEditorError from "../(editor)/error";
import FocusError from "../(focus)/error";
import StudioError from "../(studio)/error";
import AppError from "./error";

vi.mock("next/navigation", () => ({
  useParams: () => ({ buildId: "b1" }),
}));

afterEach(cleanup);

function boom() {
  vi.spyOn(console, "error").mockImplementation(() => {});
  return Object.assign(new Error("boom"), { digest: "abc123" });
}

describe("error screens (B1.6c, B15.7)", () => {
  it("says something went wrong, offers Try again and Go home, and shows the reference", () => {
    const retry = vi.fn();
    render(<AppError error={boom()} retry={retry} />);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("Reference: abc123")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Go home" }).getAttribute("href"),
    ).toBe("/home");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("gives every full-screen area a way out", () => {
    const retry = () => {};
    render(<StudioError error={boom()} retry={retry} />);
    expect(
      screen
        .getByRole("link", { name: "Back to the page" })
        .getAttribute("href"),
    ).toBe("/pages/b1");
    cleanup();
    render(<TemplateEditorError error={boom()} retry={retry} />);
    expect(
      screen
        .getByRole("link", { name: "Back to Templates" })
        .getAttribute("href"),
    ).toBe("/templates");
    cleanup();
    render(<FocusError error={boom()} retry={retry} />);
    expect(
      screen.getByRole("link", { name: "Back to Pages" }).getAttribute("href"),
    ).toBe("/pages");
  });

  it("copes with a thrown value that isn't an Error", () => {
    render(<AppError error="nope" retry={() => {}} />);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.queryByText(/Reference:/)).toBeNull();
  });
});

describe("the root error page (B15.7)", () => {
  it("offers Go home as a plain link, since the app's router is down", () => {
    // It renders its own <html>; React warns about that inside a test's <div>.
    vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    render(<GlobalError error={boom()} retry={retry} />);
    expect(
      screen.getByRole("link", { name: "Go home" }).getAttribute("href"),
    ).toBe("/home");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
