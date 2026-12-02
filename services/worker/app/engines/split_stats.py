"""Who's ahead in a split test (B8.1b, D152). Pure.

Each version's click rate is uncertain: with v visitors and c of them clicking through to the
store, it's Beta(1 + c, 1 + v - c) (a flat start). Drawing every version's rate many times and
counting how often each comes out on top gives its **chance to be best**. The draws use a fixed
seed, so the same numbers always give the same chances (the screen doesn't flicker on reload).

The verdict, in order:
- **too early** while any version has fewer than MIN_VISITORS visitors, or the test fewer than
  MIN_CLICKS store clicks in all (with fewer, the chances swing wildly);
- **winning** when the leader's chance reaches WIN;
- **ahead** from AHEAD;
- **too close** below that (the pages do about the same so far).

Looking every day is fine: this says how likely each page is to be better given what's been seen,
not a pass/fail that peeking would bend.
"""

import random
from dataclasses import dataclass
from typing import Literal

MIN_VISITORS = 100
MIN_CLICKS = 10
# From this many traced orders a test is judged on purchases instead of store clicks (B8.2, D153);
# the same rules then apply with orders as the successes.
MIN_ORDERS = 10
WIN = 0.95
AHEAD = 0.75
DRAWS = 20_000
SEED = 151

Kind = Literal["too_early", "too_close", "ahead", "winning"]


@dataclass(frozen=True)
class Count:
    letter: str
    visitors: int
    clickers: int


@dataclass(frozen=True)
class Verdict:
    kind: Kind
    # The leader and its chance to be best (None while too early).
    letter: str | None
    chance: float | None
    # While too early: the version furthest from MIN_VISITORS and how many it still needs, and
    # the store clicks the test still needs.
    need_letter: str | None
    need_visitors: int
    need_clicks: int


def chances(counts: list[Count], draws: int = DRAWS, seed: int = SEED) -> dict[str, float]:
    """Each version's chance to have the best click rate (they add up to 1). Ties go to the
    earlier letter, which only matters for versions with identical numbers."""
    if not counts:
        return {}
    if len(counts) == 1:
        return {counts[0].letter: 1.0}
    rng = random.Random(seed)
    wins = dict.fromkeys((c.letter for c in counts), 0)
    shapes = [
        (c.letter, 1 + max(0, c.clickers), 1 + max(0, c.visitors - c.clickers)) for c in counts
    ]
    for _ in range(draws):
        best, top = shapes[0][0], -1.0
        for letter, alpha, beta in shapes:
            rate = rng.betavariate(alpha, beta)
            if rate > top:
                best, top = letter, rate
        wins[best] += 1
    return {letter: n / draws for letter, n in wins.items()}


def _too_early(counts: list[Count]) -> Verdict | None:
    short = [c for c in counts if c.visitors < MIN_VISITORS]
    clicks = sum(c.clickers for c in counts)
    if len(counts) >= 2 and not short and clicks >= MIN_CLICKS:
        return None
    furthest = min(short, key=lambda c: c.visitors) if short else None
    return Verdict(
        kind="too_early",
        letter=None,
        chance=None,
        need_letter=furthest.letter if furthest else None,
        need_visitors=MIN_VISITORS - furthest.visitors if furthest else 0,
        need_clicks=max(0, MIN_CLICKS - clicks),
    )


def judge(counts: list[Count]) -> tuple[Verdict, dict[str, float]]:
    """The verdict by the rules above and, once past too early, each version's chance to be best
    (drawn once)."""
    early = _too_early(counts)
    if early is not None:
        return early, {}
    best = chances(counts)
    letter = max(best, key=lambda k: best[k])
    chance = best[letter]
    kind: Kind = "winning" if chance >= WIN else "ahead" if chance >= AHEAD else "too_close"
    return Verdict(kind, letter, chance, None, 0, 0), best


def verdict(counts: list[Count]) -> Verdict:
    return judge(counts)[0]
