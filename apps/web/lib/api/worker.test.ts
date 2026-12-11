import { afterEach, describe, expect, it, vi } from "vitest";

import { detailMessage } from "./worker";

afterEach(() => vi.restoreAllMocks());

describe("detailMessage (B15.7)", () => {
  it("passes the worker's own words on", () => {
    expect(detailMessage({ detail: "This page was changed elsewhere." })).toBe(
      "This page was changed elsewhere.",
    );
    expect(
      detailMessage({
        detail: [
          { msg: "Value error, The sale price must be lower than the price." },
        ],
      }),
    ).toBe("The sale price must be lower than the price.");
    expect(
      detailMessage({
        detail: [{ msg: "Value error, the terms can only be accepted" }],
      }),
    ).toBe("The terms can only be accepted");
  });

  it("keeps pydantic's own wording out of sight (the caller's plain failure shows)", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      detailMessage({
        detail: [{ msg: "Field required", loc: ["body", "x"] }],
      }),
    ).toBeUndefined();
    expect(log).toHaveBeenCalled();
    expect(detailMessage(null)).toBeUndefined();
    expect(detailMessage({})).toBeUndefined();
  });
});
