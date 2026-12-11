import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ApiError, canRetry } from "./client";

describe("canRetry (B15.7)", () => {
  it("tries again when the request didn't get through", () => {
    expect(canRetry(new TypeError("Failed to fetch"))).toBe(true);
    expect(canRetry(new ApiError("Lander isn't reachable", 503))).toBe(true);
    expect(canRetry(new ApiError("Something went wrong.", 500))).toBe(true);
    expect(canRetry(new ApiError("Too many requests", 429))).toBe(true);
  });

  it("doesn't send a refusal again", () => {
    expect(canRetry(new ApiError("Changed elsewhere", 409))).toBe(false);
    expect(canRetry(new ApiError("Not valid", 422))).toBe(false);
    expect(canRetry(new ApiError("Not allowed", 403))).toBe(false);
    expect(canRetry(new ApiError("Not found", 404))).toBe(false);
  });

  it("doesn't send again when the answer came back but wasn't understood", () => {
    const parsed = z.object({ a: z.string() }).safeParse({});
    expect(canRetry(parsed.error)).toBe(false);
    expect(canRetry(new Error("boom"))).toBe(false);
  });
});
