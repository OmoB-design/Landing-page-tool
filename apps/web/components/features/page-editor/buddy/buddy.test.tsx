// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

import { BuddyMotionProvider } from "../buddy-motion";
import { ChangeCard } from "./change-card";
import { ChangeStack, groupChanges } from "./change-stack";
import { FloatingComposer } from "./floating-composer";
import { BuddyComposer } from "./buddy-composer";
import { BuddyRecents } from "./buddy-recents";
import { BuddyThread } from "./buddy-thread";
import { StreamText, formatted, plainText } from "./stream-text";
import { ReplyActions } from "./reply-actions";
import type { TurnView } from "./use-buddy";

function wrap(ui: ReactNode) {
  return render(
    <TooltipProvider>
      <BuddyMotionProvider onReplay={() => {}}>{ui}</BuddyMotionProvider>
    </TooltipProvider>,
  );
}

afterEach(cleanup);

const HERO = { key: "hero", label: "Hero" };
const lines = [
  { number: 1, before: "Glow in 7 days", after: "Glow in a week" },
  { number: 3, before: "Only $29 today", after: "Yours for $29" },
];
const done: TurnView = {
  turn: {
    id: "t1",
    request: "Shorter and warmer, then move the FAQ up",
    target: HERO,
    startedAt: 0,
    jobId: "j1",
    refused: null,
    saved: null,
    images: [],
    feedback: null,
    messageId: "m1",
    restorable: true,
  },
  state: "done",
  queued: false,
  plan: "I'll tighten the hero and move the questions up.",
  steps: [
    { label: "Read 2 lines in Hero", ok: true },
    { label: "Rewrote 2 lines in Hero", ok: true },
    { label: "Moved Questions up", ok: true },
    { label: "Saved the page and checked the claims", ok: true },
  ],
  changes: [
    {
      kind: "lines",
      label: "Rewrote 2 lines in Hero",
      section: "hero",
      section_label: "Hero",
      lines,
    },
    {
      kind: "section",
      label: "Moved Questions up",
      action: "move",
      key: "faq",
    },
  ],
  closing: "Done. I tightened the hero and moved the questions up.",
  error: null,
  reason: "Buddy: rewrote 2 lines in Hero and 1 more change",
  versionAfter: 5,
  took: 6,
  feedback: null,
  doing: null,
  more: false,
};

describe("Buddy (B3.1b, B3.1c)", () => {
  it("sends from the floating bar, or opens the panel", () => {
    const onSend = vi.fn();
    const onOpen = vi.fn();
    wrap(<FloatingComposer working={false} onSend={onSend} onOpen={onOpen} />);
    const field = screen.getByLabelText("Work with Buddy");
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onOpen).toHaveBeenCalledTimes(1); // nothing typed: just opens Buddy
    fireEvent.change(field, { target: { value: "Make the hero punchier" } });
    expect(screen.getByRole("button", { name: "Send to Buddy" })).toBeTruthy();
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onSend).toHaveBeenCalledWith("Make the hero punchier");
    fireEvent.click(screen.getByRole("button", { name: "Open Buddy" }));
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("keeps the floating bar's words while Buddy is busy (B5.4)", () => {
    const onSend = vi.fn();
    const view = wrap(
      <FloatingComposer working onSend={onSend} onOpen={vi.fn()} />,
    );
    const field = screen.getByLabelText("Work with Buddy") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Warmer headline" } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onSend).not.toHaveBeenCalled();
    expect(field.value).toBe("Warmer headline");
    // Buddy is free again: the same words go.
    view.rerender(
      <TooltipProvider>
        <BuddyMotionProvider onReplay={() => {}}>
          <FloatingComposer working={false} onSend={onSend} onOpen={vi.fn()} />
        </BuddyMotionProvider>
      </TooltipProvider>,
    );
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onSend).toHaveBeenCalledWith("Warmer headline");
    expect(field.value).toBe("");
  });

  it("says how many Buddy requests are left once ten or fewer are (B15.2)", () => {
    const composer = (requestsLeft: number | null) => (
      <BuddyComposer
        target={HERO}
        working={false}
        hasThread={false}
        stopping={false}
        onStop={vi.fn()}
        focusSignal={0}
        onClearTarget={vi.fn()}
        onSend={vi.fn()}
        requestsLeft={requestsLeft}
      />
    );
    // rerender takes the whole tree, providers included.
    const tree = (requestsLeft: number | null) => (
      <TooltipProvider>
        <BuddyMotionProvider onReplay={() => {}}>
          {composer(requestsLeft)}
        </BuddyMotionProvider>
      </TooltipProvider>
    );
    const view = render(tree(11));
    expect(screen.queryByText(/left this hour/)).toBeNull();
    view.rerender(tree(1));
    expect(screen.getByText("1 Buddy request left this hour")).toBeTruthy();
    view.rerender(tree(0));
    expect(screen.getByText("No Buddy requests left this hour")).toBeTruthy();
    view.rerender(tree(null));
    expect(screen.queryByText(/left this hour/)).toBeNull();
  });

  it("sends from the panel's composer and can widen the request to the page", () => {
    const onSend = vi.fn();
    const onClear = vi.fn();
    wrap(
      <BuddyComposer
        target={HERO}
        working={false}
        hasThread={false}
        stopping={false}
        onStop={vi.fn()}
        focusSignal={0}
        onClearTarget={onClear}
        onSend={onSend}
      />,
    );
    const box = screen.getByLabelText("Ask Buddy");
    expect(box.getAttribute("placeholder")).toBe(
      "Ask Buddy to change the page",
    );
    fireEvent.change(box, { target: { value: "Warmer" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("Warmer", []);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Ask about the whole page instead of Hero",
      }),
    );
    expect(onClear).toHaveBeenCalled();
  });

  it("offers starting points when the thread is empty", () => {
    const onSuggestion = vi.fn();
    wrap(
      <BuddyThread
        views={[]}
        suggestions={[
          {
            id: "page",
            text: "Rewrite the page for a first-time buyer",
            target: null,
            icon: "page",
          },
        ]}
        undoFor={() => "none"}
        onSuggestion={onSuggestion}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onShow={vi.fn()}
        onRefine={vi.fn()}
        onRetry={vi.fn()}
        onRate={vi.fn()}
        composer={<form aria-label="Composer" />}
      />,
    );
    expect(screen.getByText("What should we change?")).toBeTruthy();
    fireEvent.click(
      screen.getByText("Rewrite the page for a first-time buyer"),
    );
    expect(onSuggestion).toHaveBeenCalled();
  });

  it("tells a finished request: its plan, a card per change, one Undo and the closing line", async () => {
    const onUndo = vi.fn();
    const onShow = vi.fn();
    const onRestore = vi.fn();
    wrap(
      <BuddyThread
        views={[done]}
        suggestions={[]}
        undoFor={() => "can-undo"}
        onSuggestion={vi.fn()}
        onUndo={onUndo}
        onRedo={vi.fn()}
        onShow={onShow}
        onRefine={vi.fn()}
        onRetry={vi.fn()}
        onRate={vi.fn()}
        onRestore={onRestore}
        composer={<form aria-label="Composer" />}
      />,
    );
    expect(screen.getByText(done.turn.request)).toBeTruthy();
    // Restore page to here: the page as it was when the request was sent.
    fireEvent.click(
      screen.getByRole("button", { name: "Restore page to here" }),
    );
    expect(onRestore).toHaveBeenCalledWith("m1");
    expect(screen.getByText("Completed 4 steps · 6s")).toBeTruthy();
    // Steps, then cards, then the closing line, in order (owner, 2026-11-05).
    expect(screen.queryByText("2 changes, one undo step")).toBeNull();
    expect(await screen.findByText("2 changes, one undo step")).toBeTruthy();
    expect(screen.getByText("Glow in 7 days")).toBeTruthy();
    expect(screen.getByText("Glow in a week")).toBeTruthy();
    expect(screen.getAllByText("Moved Questions up").length).toBe(1); // its card; steps folded
    expect(screen.getByText("2 changes, one undo step")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Show on page" }));
    expect(onShow).toHaveBeenCalledWith([1, 3], "hero");
    // The steps fold away once it's done; the status line unfolds them.
    expect(screen.queryByText("Read 2 lines in Hero")).toBeNull();
    fireEvent.click(screen.getByText("Completed 4 steps · 6s"));
    expect(screen.getByText("Read 2 lines in Hero")).toBeTruthy();
  });

  it("shows the steps as they happen, and Stop while Buddy works", async () => {
    const working: TurnView = {
      ...done,
      state: "working",
      plan: null,
      steps: [{ label: "Read 2 lines in Hero", ok: true }],
      changes: [],
      closing: null,
      took: null,
    };
    wrap(
      <BuddyThread
        views={[working]}
        suggestions={[]}
        undoFor={() => "none"}
        onSuggestion={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onShow={vi.fn()}
        onRefine={vi.fn()}
        onRetry={vi.fn()}
        onRate={vi.fn()}
        composer={null}
      />,
    );
    expect(await screen.findByText("Read 2 lines in Hero")).toBeTruthy();
    expect(screen.getByText("Thinking…")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    cleanup();
    const onStop = vi.fn();
    wrap(
      <BuddyComposer
        target={HERO}
        working
        hasThread
        stopping={false}
        onStop={onStop}
        focusSignal={0}
        onClearTarget={vi.fn()}
        onSend={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Stop Buddy" }));
    expect(onStop).toHaveBeenCalled();
  });

  it("offers Redo once the request is undone", async () => {
    wrap(
      <BuddyThread
        views={[done]}
        suggestions={[]}
        undoFor={() => "undone"}
        onSuggestion={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onShow={vi.fn()}
        onRefine={vi.fn()}
        onRetry={vi.fn()}
        onRate={vi.fn()}
        composer={null}
      />,
    );
    expect(await screen.findByRole("button", { name: "Redo" })).toBeTruthy();
    expect(screen.getByText(/one undo step · undone/)).toBeTruthy();
  });

  it("refines a change from its card", () => {
    const onRefine = vi.fn();
    wrap(
      <ChangeCard
        title="Hero"
        lines={lines}
        onShow={vi.fn()}
        onRefine={onRefine}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Ask Buddy to edit/ }));
    const field = screen.getByLabelText("What should change in Hero?");
    fireEvent.change(field, { target: { value: "Even shorter" } });
    fireEvent.submit(field.closest("form") as HTMLFormElement);
    expect(onRefine).toHaveBeenCalledWith("Even shorter");
  });

  it("rates a reply: thumbs up, thumbs down with reasons and a note, and takes it back", () => {
    const onRate = vi.fn();
    const { rerender } = wrap(
      <ReplyActions text="Done." feedback={null} onRate={onRate} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Good reply" }));
    expect(onRate).toHaveBeenLastCalledWith({ rating: "up", reasons: [] });
    rerender(
      <TooltipProvider>
        <BuddyMotionProvider onReplay={() => {}}>
          <ReplyActions
            text="Done."
            feedback={{ rating: "up", reasons: [] }}
            onRate={onRate}
          />
        </BuddyMotionProvider>
      </TooltipProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Take back the thumbs up" }),
    );
    expect(onRate).toHaveBeenLastCalledWith(null);
    fireEvent.click(screen.getByRole("button", { name: "Bad reply" }));
    expect(onRate).toHaveBeenLastCalledWith({ rating: "down", reasons: [] });
    fireEvent.click(screen.getByRole("button", { name: "Changed too much" }));
    fireEvent.change(screen.getByLabelText("Anything else?"), {
      target: { value: "Too much at once" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send feedback" }));
    expect(onRate).toHaveBeenLastCalledWith({
      rating: "down",
      reasons: ["changed_too_much"],
      note: "Too much at once",
    });
    expect(screen.getByText("Thanks, that helps")).toBeTruthy();
  });

  it("lists the page's conversations in Recents and opens one", async () => {
    const onOpen = vi.fn();
    const onList = vi.fn().mockResolvedValue([
      {
        thread_id: "t2",
        title: "Rewrite the FAQ",
        requests: 1,
        started_at: new Date().toISOString(),
        last_at: new Date().toISOString(),
      },
      {
        thread_id: "t1",
        title: "Warmer hero",
        requests: 2,
        started_at: new Date().toISOString(),
        last_at: new Date().toISOString(),
      },
    ]);
    wrap(
      <BuddyRecents
        current="t2"
        disabled={false}
        onList={onList}
        onOpen={onOpen}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Recents" }));
    const other = await screen.findByText("Warmer hero");
    expect(screen.getByText(/2 requests/)).toBeTruthy();
    expect(
      screen
        .getByText("Rewrite the FAQ")
        .closest("button")
        ?.getAttribute("aria-current"),
    ).toBe("true");
    fireEvent.click(other);
    expect(onOpen).toHaveBeenCalledWith("t1");
  });
});

describe("Buddy's text (owner, 2026-11-05)", () => {
  it("keeps paragraphs and line breaks, and marks bold, code and bullets", () => {
    const paragraphs = formatted(
      "I fitted the **byline frame**.\n\nThe pill is an `img`:\n- cropped\n- rounded",
    );
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]?.[0]?.pieces).toEqual([
      { text: "I fitted the ", mark: "plain" },
      { text: "byline frame", mark: "bold" },
      { text: ".", mark: "plain" },
    ]);
    expect(paragraphs[1]).toHaveLength(3);
    expect(paragraphs[1]?.[0]?.pieces[1]).toEqual({
      text: "img",
      mark: "code",
    });
    expect(paragraphs[1]?.[1]).toEqual({
      kind: "bullet",
      pieces: [{ text: "cropped", mark: "plain" }],
    });
    expect(plainText("Done **now**.\n\nNext `x`.")).toBe(
      "Done now.\n\nNext x.",
    );
    wrap(<StreamText text={"One.\n\nTwo **bold**."} />);
    expect(screen.getAllByText("bold").length).toBeGreaterThan(0);
    expect(document.querySelectorAll("p[aria-hidden]").length).toBe(2);
  });

  it("numbers the points Buddy lists, so they can be picked by number", () => {
    const text =
      "Three things I'd flag:\n1. **Contrast:** the body text is pale.\n2. **Images:** too much space.\n3) **Indent:** a stray space.";
    const [lines] = formatted(text);
    expect(lines?.map((line) => [line.kind, line.number])).toEqual([
      ["text", undefined],
      ["number", "1"],
      ["number", "2"],
      ["number", "3"],
    ]);
    expect(lines?.[1]?.pieces[0]).toEqual({ text: "Contrast:", mark: "bold" });
    expect(plainText(text)).toBe(
      "Three things I'd flag:\n1. Contrast: the body text is pale.\n2. Images: too much space.\n3. Indent: a stray space.",
    );
    // A year or a price at the start of a sentence isn't a numbered point.
    expect(formatted("2026. A good year.")[0]?.[0]?.kind).toBe("text");
    wrap(<StreamText text={text} />);
    for (const n of ["1", "2", "3"]) expect(screen.getByText(n)).toBeTruthy();
    expect(screen.getAllByText("Contrast:").length).toBeGreaterThan(0);
  });
});

describe("Buddy's change stack (owner, 2026-11-05)", () => {
  it("stacks four or more one-line cards in a row, leaving line cards alone", () => {
    expect(
      groupChanges(["style", "style", "style", "style", "lines", "style"]),
    ).toEqual([
      { kind: "stack", indices: [0, 1, 2, 3] },
      { kind: "single", index: 4 },
      { kind: "single", index: 5 },
    ]);
    expect(groupChanges(["style", "style", "style"])).toEqual([
      { kind: "single", index: 0 },
      { kind: "single", index: 1 },
      { kind: "single", index: 2 },
    ]);
  });

  it("keeps the first card on top with the count, and fans them all out", () => {
    const cards = [1, 2, 3, 4, 5].map((n) => ({
      key: String(n),
      node: <p>Darkened item {n} number</p>,
    }));
    wrap(<ChangeStack cards={cards} />);
    const hidden = (n: number) =>
      screen
        .getByText(`Darkened item ${n} number`)
        .closest("[aria-hidden='true']") !== null;
    // Stacked: the first card shows; the others are tucked under it, hidden and inert.
    expect(hidden(1)).toBe(false);
    for (const n of [2, 3, 4, 5]) expect(hidden(n)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Show all 5 changes" }));
    for (const n of [1, 2, 3, 4, 5]) expect(hidden(n)).toBe(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Stack the 5 changes" }),
    );
    expect(hidden(3)).toBe(true);
    expect(
      screen.getByRole("button", { name: "Show all 5 changes" }),
    ).toBeTruthy();
  });
});

describe("Buddy's budget (B3.1f)", () => {
  it("offers Keep going under the newest reply that ran out of budget", async () => {
    const onKeepGoing = vi.fn();
    const ranOut: TurnView = {
      ...done,
      closing:
        "I ran out of this request's budget (30 rounds) before finishing. Press Keep going and I'll carry on from here.",
      more: true,
    };
    wrap(
      <BuddyThread
        views={[ranOut]}
        suggestions={[]}
        undoFor={() => "can-undo"}
        onSuggestion={vi.fn()}
        onUndo={vi.fn()}
        onRedo={vi.fn()}
        onShow={vi.fn()}
        onRefine={vi.fn()}
        onRetry={vi.fn()}
        onKeepGoing={onKeepGoing}
        onRate={vi.fn()}
        composer={<form aria-label="Composer" />}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Keep going" }));
    expect(onKeepGoing).toHaveBeenCalledWith(ranOut);
  });
});
