// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LibraryCardMenu } from "./template-card-menu";
import { TemplatesStart } from "./templates-start";
import { UseTemplateButton } from "./use-template-button";

const push = vi.fn();
const addTemplate = vi.fn();
const success = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/templates/actions", () => ({
  addTemplate: (id: string) => addTemplate(id),
}));
vi.mock("@/components/features/trash/move-to-trash-dialog", () => ({
  MoveToTrashDialog: () => null,
}));
vi.mock("@/components/app/toaster", () => ({
  toast: { success: (m: string) => success(m), error: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("TemplatesStart", () => {
  it("offers our templates or the workspace's own", () => {
    render(<TemplatesStart libraryCount={4} />);
    expect(screen.getByRole("heading").textContent).toBe(
      "Start with a template",
    );
    expect(
      screen
        .getByRole("link", { name: "Use our templates" })
        .getAttribute("href"),
    ).toBe("/templates?view=library");
    expect(
      screen.getByRole("link", { name: "Add your own" }).getAttribute("href"),
    ).toBe("/templates/clone");
  });

  it("offers only cloning when the library is empty", () => {
    render(<TemplatesStart libraryCount={0} />);
    expect(
      screen.queryByRole("link", { name: "Use our templates" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Add your own" })).toBeTruthy();
  });
});

describe("library cards", () => {
  it("Use Template opens the wizard with the template chosen", () => {
    render(<UseTemplateButton templateId="t-1" name="Top 5 ranking" />);
    expect(
      screen
        .getByRole("link", { name: /^Use Template ?Top 5 ranking$/ })
        .getAttribute("href"),
    ).toBe("/pages/new?template=t-1");
  });

  it("Add to my templates opens the copy the workspace already has", async () => {
    addTemplate.mockResolvedValue({ ok: true, id: "copy-1", existing: true });
    render(<LibraryCardMenu templateId="t-1" name="Top 5 ranking" />);
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "More actions for Top 5 ranking" }),
      { button: 0, ctrlKey: false },
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Add to my templates" }),
    );
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/templates?view=yours"),
    );
    expect(addTemplate).toHaveBeenCalledWith("t-1");
    expect(success).toHaveBeenCalledWith(
      "Top 5 ranking is already in your templates",
    );
  });
});
