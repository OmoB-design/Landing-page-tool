// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  Dialog,
  DialogBody,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogField,
  DialogFooter,
  DialogHeader,
  DialogNote,
  DialogTitle,
} from "@/components/ui/dialog";
import { ModalStack, useModalStack } from "@/components/ui/modal-stack";

vi.mock("motion/react", async (original) => {
  const motion = await original<typeof import("motion/react")>();
  motion.MotionGlobalConfig.skipAnimations = true;
  return motion;
});

function Sample({
  onOpenChange = () => {},
  showClose = true,
  error,
}: {
  onOpenChange?: (open: boolean) => void;
  showClose?: boolean;
  error?: string;
}) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader showClose={showClose}>
          <DialogTitle>Invite someone</DialogTitle>
          <DialogDescription>You get a link to send them.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <DialogField
            htmlFor="email"
            label="Email"
            hint="Their work address."
            error={error}
          >
            <input id="email" />
          </DialogField>
          {error ? <DialogNote>Couldn’t invite them.</DialogNote> : null}
          <DialogNote tone="warning">Placeholder wording.</DialogNote>
        </DialogBody>
        <DialogFooter>
          <DialogCancel />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

describe("Lander's modal (D167)", () => {
  it("names the dialog by its title and help line, with the × in the header", () => {
    const onOpenChange = vi.fn();
    render(<Sample onOpenChange={onOpenChange} />);
    const dialog = screen.getByRole("dialog", { name: "Invite someone" });
    const described = dialog.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(described)?.textContent).toBe(
      "You get a link to send them.",
    );
    // The frame the header, card and footer sit on.
    expect(dialog.querySelector("[data-slot=dialog-frame]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("leaves the × out for a question answered in the footer", () => {
    render(<Sample showClose={false} />);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("shows a field's hint, or its error in its place; a danger note is an alert", () => {
    const { rerender } = render(<Sample />);
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByText("Their work address.")).toBeTruthy();
    // A warning note is a note, not an alert.
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
    rerender(<Sample error="Enter an email." />);
    expect(screen.queryByText("Their work address.")).toBeNull();
    const alerts = screen.getAllByRole("alert").map((el) => el.textContent);
    expect(alerts).toEqual(["Enter an email.", "Couldn’t invite them."]);
  });
});

function Deeper() {
  const stack = useModalStack();
  return (
    <>
      <DialogHeader>
        <DialogTitle>Your page is live</DialogTitle>
      </DialogHeader>
      <DialogBody>
        <button
          type="button"
          onClick={() =>
            stack?.push({
              key: "connect",
              label: "Connect Shopify",
              render: () => (
                <DialogBody>
                  <DialogTitle>Connect a Shopify store</DialogTitle>
                  <button type="button" onClick={() => stack.pop()}>
                    Back
                  </button>
                </DialogBody>
              ),
            })
          }
        >
          Connect Shopify
        </button>
      </DialogBody>
    </>
  );
}

function Stacked() {
  const [open, setOpen] = useState(true);
  return (
    <ModalStack open={open} onOpenChange={setOpen} label="Your page is live">
      <Deeper />
    </ModalStack>
  );
}

describe("A stacked modal on the shell (D167)", () => {
  it("is named by the front card; the card behind keeps a plain heading", async () => {
    render(<Stacked />);
    expect(
      screen.getByRole("dialog", { name: "Your page is live" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Connect Shopify" }));
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "Connect a Shopify store" }),
      ).toBeTruthy(),
    );
    // The first card's title is a plain heading behind the front card now.
    expect(
      screen.getByRole("heading", { name: "Your page is live", hidden: true })
        .tagName,
    ).toBe("H2");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() =>
      expect(
        screen.getByRole("dialog", { name: "Your page is live" }),
      ).toBeTruthy(),
    );
  });
});
