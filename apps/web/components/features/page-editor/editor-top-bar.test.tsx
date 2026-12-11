// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import type { SaveStatus } from "@/lib/pages/typing-queue";

import { EditorTopBar } from "./editor-top-bar";

afterEach(cleanup);

function bar(save: SaveStatus, onBack?: () => void) {
  return render(
    <TooltipProvider>
      <EditorTopBar
        build={{ id: "b1", key: "LP-1", title: "Spring offer" }}
        save={save}
        onBack={onBack}
        updating={false}
        zoom={1}
        rewriting={false}
        sectionsOpen={false}
        onToggleSections={() => {}}
        viewport="desktop"
        onViewport={() => {}}
        canUndo={false}
        canRedo={false}
        onUndo={() => {}}
        onRedo={() => {}}
      />
    </TooltipProvider>,
  );
}

describe("the editor's top bar (B15.7)", () => {
  it("says the typing isn't saved while it's being sent again", () => {
    bar("retrying");
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Not saved · retrying");
    // Shown on every width, unlike the other states.
    expect(status.className).not.toContain("hidden");
  });

  it("says Saved and Saving… as before", () => {
    bar("saved");
    expect(screen.getByRole("status").textContent).toContain("Saved");
    cleanup();
    bar("saving");
    expect(screen.getByRole("status").textContent).toContain("Saving…");
  });

  it("goes back through the editor, which saves first", () => {
    const onBack = vi.fn();
    bar("saved", onBack);
    const back = screen.getByRole("link", { name: "Back to the page" });
    expect(back.getAttribute("href")).toBe("/pages/b1");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(back, click);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(click.defaultPrevented).toBe(true);
  });

  it("leaves a click that opens a new tab alone", () => {
    const onBack = vi.fn();
    bar("saved", onBack);
    fireEvent.click(screen.getByRole("link", { name: "Back to the page" }), {
      metaKey: true,
    });
    expect(onBack).not.toHaveBeenCalled();
  });
});
