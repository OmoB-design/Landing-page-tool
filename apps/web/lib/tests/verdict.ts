import type {
  SplitLetter,
  SplitStatus,
  SplitVerdict,
} from "@/lib/validators/split-test";

/** A version's letter as people say it: "A". */
export const versionLetter = (letter: SplitLetter) => letter.toUpperCase();

const percent = (chance: number) => `${Math.round(chance * 100)}%`;

/**
 * The verdict as one line (D152), for the test's screen:
 * "B is ahead: 82% chance it's the better page."
 */
export function verdictLine(verdict: SplitVerdict): string {
  const leader = verdict.letter ? versionLetter(verdict.letter) : "";
  const chance = verdict.chance ?? 0;
  switch (verdict.kind) {
    case "too_early": {
      const needs: string[] = [];
      if (verdict.need_letter && verdict.need_visitors > 0)
        needs.push(
          `${versionLetter(verdict.need_letter)} needs ${verdict.need_visitors} more ${verdict.need_visitors === 1 ? "visitor" : "visitors"}`,
        );
      if (verdict.need_clicks > 0)
        needs.push(
          `${verdict.need_clicks} more store ${verdict.need_clicks === 1 ? "click" : "clicks"}`,
        );
      return needs.length
        ? `Too early to tell: ${needs.join(", plus ")}.`
        : "Too early to tell.";
    }
    case "too_close":
      return "Too close to call: the pages do about the same so far.";
    case "ahead":
      return `${leader} is ahead: ${percent(chance)} chance it’s the better page.`;
    case "winning":
      return `${leader} is winning: ${percent(chance)} chance it’s the better page. You can end the test.`;
  }
}

/** The verdict in a few words, for the Tests list: "B ahead · 82%". */
export function verdictShort(
  status: SplitStatus,
  verdict: SplitVerdict | null,
  winner: SplitLetter | null,
): string {
  if (status === "starting") return "Starting";
  if (status === "failed") return "Didn’t start";
  if (status === "ended")
    return winner ? `Winner: ${versionLetter(winner)}` : "Ended";
  if (status === "ending") return "Ending";
  if (!verdict || verdict.kind === "too_early") return "Too early";
  if (verdict.kind === "too_close") return "Too close";
  const leader = verdict.letter ? versionLetter(verdict.letter) : "";
  const chance = verdict.chance ?? 0;
  return `${leader} ${verdict.kind === "winning" ? "winning" : "ahead"} · ${percent(chance)}`;
}
