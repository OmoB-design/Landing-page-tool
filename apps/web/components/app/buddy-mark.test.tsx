// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BuddyMark } from "./buddy-mark";

afterEach(cleanup);

/** Each Buddy's right eye's tilt, in degrees: −28.7 with his face on his right (as drawn), +26.7
 * mirrored on his left. */
function rightEyeTilts() {
  return [...document.querySelectorAll("[data-buddy]")].map((buddy) => {
    const eyes = buddy.querySelectorAll<HTMLElement>(".bg-buddy-eye");
    const match = /rotate\((-?[\d.]+)deg\)/.exec(
      eyes[1]?.style.transform ?? "",
    );
    return match ? Number(match[1]) : NaN;
  });
}

/** Each Buddy's right eye's offset from where it's drawn, in px. */
function rightEyeShifts() {
  return [...document.querySelectorAll("[data-buddy]")].map((buddy) => {
    const eyes = buddy.querySelectorAll<HTMLElement>(".bg-buddy-eye");
    const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
      eyes[1]?.style.transform ?? "",
    );
    return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
  });
}

describe("Buddy's face roams freely (owner, 2026-12-10)", () => {
  it("follows the pointer anywhere on the page, and goes home when it leaves the window", async () => {
    const { getByTestId } = render(
      <div>
        <BuddyMark size="lg" />
        <span data-testid="anywhere" />
      </div>,
    );
    // jsdom puts him at 0, 0: far to his left, his face crosses to his left.
    fireEvent.pointerMove(getByTestId("anywhere"), {
      clientX: -2000,
      clientY: 0,
    });
    await waitFor(() => expect(rightEyeTilts()[0]).toBeGreaterThan(26), {
      timeout: 3000,
    });
    // Far to his right: back on his right.
    fireEvent.pointerMove(getByTestId("anywhere"), {
      clientX: 2000,
      clientY: 0,
    });
    await waitFor(() => expect(rightEyeTilts()[0]).toBeLessThan(-28), {
      timeout: 3000,
    });
    // Straight below him: the face drops and the eyes stand upright.
    fireEvent.pointerMove(getByTestId("anywhere"), {
      clientX: 0,
      clientY: 2000,
    });
    await waitFor(
      () => {
        expect(Math.abs(rightEyeTilts()[0]!)).toBeLessThan(3);
        expect(rightEyeShifts()[0]!.y).toBeGreaterThan(6);
      },
      { timeout: 3000 },
    );
    // Left, then the pointer leaves the window: his face settles home.
    fireEvent.pointerMove(getByTestId("anywhere"), {
      clientX: -2000,
      clientY: 0,
    });
    await waitFor(() => expect(rightEyeTilts()[0]).toBeGreaterThan(26), {
      timeout: 3000,
    });
    fireEvent.mouseOut(document, { relatedTarget: null });
    await waitFor(() => expect(rightEyeTilts()[0]).toBeLessThan(-28), {
      timeout: 3000,
    });
  });

  it("moves every Buddy, small ones too", async () => {
    const { getByTestId } = render(
      <div>
        <BuddyMark size="lg" />
        <BuddyMark size="xs" />
        <span data-testid="anywhere" />
      </div>,
    );
    fireEvent.pointerMove(getByTestId("anywhere"), {
      clientX: -2000,
      clientY: 0,
    });
    await waitFor(
      () => {
        expect(rightEyeTilts()[0]).toBeGreaterThan(26);
        expect(rightEyeTilts()[1]).toBeGreaterThan(26);
      },
      { timeout: 3000 },
    );
  });
});
