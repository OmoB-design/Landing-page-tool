"""Who's ahead in a split test (B8.1b, D152): chances to be best and the verdict."""

import time

from app.engines.split_stats import Count, chances, verdict


def test_chances_add_up_and_follow_the_click_rates() -> None:
    best = chances([Count("a", 1000, 50), Count("b", 1000, 80)])
    assert abs(sum(best.values()) - 1) < 1e-9
    assert best["b"] > 0.99  # 8% against 5% on 1,000 visitors each
    even = chances([Count("a", 500, 40), Count("b", 500, 40)])
    assert 0.45 < even["a"] < 0.55


def test_the_same_numbers_always_give_the_same_chances() -> None:
    counts = [Count("a", 300, 20), Count("b", 310, 26), Count("c", 290, 18)]
    assert chances(counts) == chances(counts)


def test_too_early_says_what_is_still_needed() -> None:
    early = verdict([Count("a", 140, 9), Count("b", 63, 4)])
    assert early.kind == "too_early" and early.letter is None
    assert (early.need_letter, early.need_visitors) == ("b", 37)
    few_clicks = verdict([Count("a", 150, 3), Count("b", 160, 4)])
    assert few_clicks.kind == "too_early" and few_clicks.need_clicks == 3
    assert few_clicks.need_letter is None and few_clicks.need_visitors == 0


def test_the_verdict_names_the_leader_and_how_sure() -> None:
    winning = verdict([Count("a", 1000, 50), Count("b", 1000, 80)])
    assert (winning.kind, winning.letter) == ("winning", "b") and winning.chance is not None
    ahead = verdict([Count("a", 400, 20), Count("b", 400, 27)])
    assert (ahead.kind, ahead.letter) == ("ahead", "b")
    assert ahead.chance is not None and 0.75 <= ahead.chance < 0.95
    close = verdict([Count("a", 400, 22), Count("b", 400, 23)])
    assert close.kind == "too_close"


def test_four_versions_are_quick_enough_for_a_list() -> None:
    started = time.monotonic()
    chances([Count(x, 5000, 200 + i * 5) for i, x in enumerate("abcd")])
    assert time.monotonic() - started < 1.0
