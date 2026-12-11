/**
 * The page editor's typing saves, in order (B15.7, D173). Each save goes after the ones before it
 * (it carries the version the last one returned). A save that doesn't get through (offline,
 * Lander unreachable) is sent again after 2 s, then twice as long each time up to 30 s, for as long
 * as the tab is open, and the saves after it wait; one that's refused says why (the caller shows
 * it) and the queue moves on. Formatting and other in-order work can join the queue too.
 */

/** How a typing save went: saved; refused, with the reason shown; or not through, to send again. */
export type TypingSave = "saved" | "refused" | "retry";

/** Typing's saves, for the top bar: all saved, one on its way, or one being sent again. */
export type SaveStatus = "saved" | "saving" | "retrying";

export const RETRY_FIRST_MS = 2000;
export const RETRY_MAX_MS = 30000;

export type TypingQueue = {
  /** Queues a save; `refused` runs if it's refused (not when it's discarded). */
  add: (send: () => Promise<TypingSave>, refused?: () => void) => void;
  /** Queues other work that must keep its place in line (formatting). */
  after: (work: () => Promise<void>) => void;
  /** Resolves once everything queued so far is done (however long that takes). */
  settled: () => Promise<void>;
  /** Saves are queued, on their way or being sent again. */
  busy: () => boolean;
  /** Resolves true once every save queued so far is through, or false as soon as one isn't
   * (it's being sent again) or was refused. */
  through: () => Promise<boolean>;
  /** Sends a save that's waiting to try again now (the browser came back online). */
  wake: () => void;
  /** Drops every save not through yet and stops trying (leaving without saving). */
  discard: () => void;
  /** Tells `listener` how the saves stand, now and on every change; returns the way to stop. */
  listen: (listener: (status: SaveStatus) => void) => () => void;
};

export function createTypingQueue(): TypingQueue {
  let onStatus: ((status: SaveStatus) => void) | null = null;
  let chain: Promise<void> = Promise.resolve();
  let pending = 0;
  let retrying = false;
  let refusals = 0;
  let generation = 0;
  let wakeUp: (() => void) | null = null;
  const stuck = new Set<() => void>();
  const report = () =>
    onStatus?.(retrying ? "retrying" : pending > 0 ? "saving" : "saved");

  return {
    add(send, refused) {
      pending += 1;
      report();
      const queued = generation;
      chain = chain.then(async () => {
        let wait = RETRY_FIRST_MS;
        for (;;) {
          if (queued !== generation) return;
          const result = await send();
          if (queued !== generation) return;
          if (result === "refused") {
            refusals += 1;
            refused?.();
          }
          if (result !== "retry") break;
          if (!retrying) {
            retrying = true;
            report();
            for (const tell of stuck) tell();
          }
          await new Promise<void>((resolve) => {
            const later = setTimeout(resolve, wait);
            wakeUp = () => {
              clearTimeout(later);
              resolve();
            };
          });
          wakeUp = null;
          wait = Math.min(wait * 2, RETRY_MAX_MS);
        }
        retrying = false;
        pending -= 1;
        report();
      });
    },
    after(work) {
      const queued = generation;
      chain = chain.then(async () => {
        if (queued === generation) await work();
      });
    },
    settled: () => chain,
    busy: () => pending > 0 || retrying,
    async through() {
      if (retrying) return false;
      const before = refusals;
      let tell = () => {};
      const done = await Promise.race([
        chain.then(() => true),
        new Promise<boolean>((resolve) => {
          tell = () => resolve(false);
          stuck.add(tell);
        }),
      ]);
      stuck.delete(tell);
      return done && refusals === before;
    },
    wake: () => wakeUp?.(),
    discard() {
      generation += 1;
      pending = 0;
      retrying = false;
      wakeUp?.();
      chain = Promise.resolve();
      report();
    },
    listen(listener) {
      onStatus = listener;
      report();
      return () => {
        if (onStatus === listener) onStatus = null;
      };
    },
  };
}
