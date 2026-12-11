import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RETRY_FIRST_MS,
  RETRY_MAX_MS,
  type SaveStatus,
  type TypingSave,
  createTypingQueue,
} from "./typing-queue";

/** A save that answers with each of `answers` in turn (the last one again after that). */
function sender(...answers: TypingSave[]) {
  let call = 0;
  return vi.fn(async () => answers[Math.min(call++, answers.length - 1)]!);
}

function queue() {
  const typing = createTypingQueue();
  const statuses: SaveStatus[] = [];
  typing.listen((status) => statuses.push(status));
  return { typing, statuses, last: () => statuses.at(-1) };
}

describe("the typing queue (B15.7)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("saves in order and reports saving, then saved", async () => {
    const { typing, last } = queue();
    const order: string[] = [];
    typing.add(async () => {
      order.push("first");
      return "saved";
    });
    typing.add(async () => {
      order.push("second");
      return "saved";
    });
    expect(last()).toBe("saving");
    await typing.settled();
    expect(order).toEqual(["first", "second"]);
    expect(last()).toBe("saved");
    expect(typing.busy()).toBe(false);
  });

  it("sends a save that didn't get through again, waiting longer each time, and the next waits", async () => {
    const { typing, last } = queue();
    const first = sender("retry", "retry", "saved");
    const second = sender("saved");
    typing.add(first);
    typing.add(second);
    await vi.advanceTimersByTimeAsync(0);
    expect(first).toHaveBeenCalledTimes(1);
    expect(last()).toBe("retrying");

    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS - 1);
    expect(first).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).not.toHaveBeenCalled();

    // Twice as long the second time.
    await vi.advanceTimersByTimeAsync(RETRY_FIRST_MS * 2 - 1);
    expect(first).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(first).toHaveBeenCalledTimes(3);
    expect(second).toHaveBeenCalledTimes(1);
    expect(last()).toBe("saved");
  });

  it("never waits longer than 30 seconds between tries", async () => {
    const { typing } = queue();
    const send = sender("retry");
    typing.add(send);
    await vi.advanceTimersByTimeAsync(0);
    // 2, 4, 8, 16, then 30, 30, ...
    await vi.advanceTimersByTimeAsync(2000 + 4000 + 8000 + 16000);
    expect(send).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(RETRY_MAX_MS - 1);
    expect(send).toHaveBeenCalledTimes(5);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(6);
    await vi.advanceTimersByTimeAsync(RETRY_MAX_MS);
    expect(send).toHaveBeenCalledTimes(7);
    typing.discard();
  });

  it("tries again at once when woken (back online)", async () => {
    const { typing, last } = queue();
    const send = sender("retry", "saved");
    typing.add(send);
    await vi.advanceTimersByTimeAsync(0);
    expect(last()).toBe("retrying");
    typing.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(send).toHaveBeenCalledTimes(2);
    expect(last()).toBe("saved");
  });

  it("moves on from a refused save and tells the caller", async () => {
    const { typing, last } = queue();
    const refused = vi.fn();
    const next = sender("saved");
    typing.add(sender("refused"), refused);
    typing.add(next);
    await typing.settled();
    expect(refused).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(last()).toBe("saved");
  });

  it("through(): true once everything is saved", async () => {
    const { typing } = queue();
    typing.add(sender("saved"));
    await expect(typing.through()).resolves.toBe(true);
  });

  it("through(): false as soon as a save doesn't get through, without waiting for it", async () => {
    const { typing } = queue();
    typing.add(sender("retry"));
    const through = typing.through();
    await vi.advanceTimersByTimeAsync(0);
    await expect(through).resolves.toBe(false);
    // Already retrying: answers at once.
    await expect(typing.through()).resolves.toBe(false);
    typing.discard();
  });

  it("through(): false when a save was refused", async () => {
    const { typing } = queue();
    typing.add(sender("refused"));
    await expect(typing.through()).resolves.toBe(false);
  });

  it("discard() stops trying, drops what's queued and says saved", async () => {
    const { typing, last } = queue();
    const first = sender("retry");
    const second = sender("saved");
    typing.add(first);
    typing.add(second);
    await vi.advanceTimersByTimeAsync(0);
    typing.discard();
    expect(last()).toBe("saved");
    expect(typing.busy()).toBe(false);
    await vi.advanceTimersByTimeAsync(RETRY_MAX_MS * 2);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("keeps other work (formatting) in line behind typing", async () => {
    const { typing } = queue();
    const order: string[] = [];
    typing.add(async () => {
      order.push("typing");
      return "saved";
    });
    typing.after(async () => {
      order.push("format");
    });
    await typing.settled();
    expect(order).toEqual(["typing", "format"]);
  });
});
