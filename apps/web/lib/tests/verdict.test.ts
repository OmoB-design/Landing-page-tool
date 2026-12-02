import { describe, expect, it } from "vitest";

import { verdictLine, verdictShort } from "./verdict";

const verdict = (over: Record<string, unknown> = {}) => ({
  kind: "too_early" as const,
  letter: null,
  chance: null,
  need_letter: null,
  need_visitors: 0,
  need_clicks: 0,
  basis: "clicks" as const,
  ...over,
});

describe("the verdict, in words (D152)", () => {
  it("says what a test still needs while it's too early", () => {
    expect(
      verdictLine(
        verdict({ need_letter: "b", need_visitors: 37, need_clicks: 4 }),
      ),
    ).toBe(
      "Too early to tell: B needs 37 more visitors, plus 4 more store clicks.",
    );
    expect(verdictLine(verdict({ need_clicks: 1 }))).toBe(
      "Too early to tell: 1 more store click.",
    );
  });

  it("names the leader and how sure", () => {
    expect(
      verdictLine(verdict({ kind: "ahead", letter: "b", chance: 0.823 })),
    ).toBe("B is ahead: 82% chance it’s the better page.");
    expect(
      verdictLine(verdict({ kind: "winning", letter: "a", chance: 0.961 })),
    ).toBe(
      "A is winning: 96% chance it’s the better page. You can end the test.",
    );
    expect(verdictLine(verdict({ kind: "too_close" }))).toMatch(
      /^Too close to call/,
    );
  });

  it("is a few words in the Tests list", () => {
    expect(
      verdictShort(
        "running",
        verdict({ kind: "ahead", letter: "b", chance: 0.82 }),
        null,
      ),
    ).toBe("B ahead · 82%");
    expect(verdictShort("running", verdict(), null)).toBe("Too early");
    expect(verdictShort("ended", null, "b")).toBe("Winner: B");
    expect(verdictShort("failed", null, null)).toBe("Didn’t start");
  });
});
