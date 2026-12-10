"""Workspace limits before outside users (B15.0, D161): hourly caps on Buddy and on page-wide
rewrites, room for a whole batch checked up front, the waitlist lock, and the daily AI ceiling."""

from collections.abc import Iterator
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from psycopg.types.json import Jsonb

from app.config import Settings, get_settings
from app.db import transaction
from app.jobs import queue
from app.providers import ledger
from tests.conftest import DbUser, needs_db
from tests.test_api import bearer, cancel_jobs, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)


@pytest.fixture
def capped(monkeypatch: pytest.MonkeyPatch) -> Iterator[Settings]:
    settings = get_settings()
    monkeypatch.setattr(settings, "lp_limit_agent_per_hour", 1)
    monkeypatch.setattr(settings, "lp_limit_page_fixes_per_hour", 3)
    monkeypatch.setattr(settings, "lp_limit_publishes_per_hour", 1)
    yield settings


def start(user: DbUser, kind: str) -> None:
    queue.enqueue(org_id=user.org_id, kind=kind, payload={}, created_by=user.id)


@needs_db
def test_buddy_phone_fixes_offer_changes_and_editable_publishes_have_caps(
    user: DbUser, capped: Settings
) -> None:
    try:
        start(user, "agent_turn")
        with pytest.raises(queue.RateLimitedError, match="1 Buddy requests"):
            start(user, "agent_turn")
        for kind in ("mobile_optimize", "offer_apply", "mobile_optimize"):  # one shared cap
            start(user, kind)
        with pytest.raises(queue.RateLimitedError, match="phone fixes and offer changes"):
            start(user, "offer_apply")
        start(user, "publish_vercel")
        with pytest.raises(queue.RateLimitedError, match="publishes"):
            start(user, "publish_shopify_editable")
        start(user, "qa")  # automatic checks stay uncapped
    finally:
        cancel_jobs(user.org_id)


@needs_db
def test_a_batch_is_checked_for_room_before_any_of_it_starts(
    user: DbUser, capped: Settings
) -> None:
    try:
        start(user, "offer_apply")
        with transaction() as conn:
            queue.check_limit(conn, user.org_id, "offer_apply", count=2)  # 1 + 2 fit in 3
            with pytest.raises(queue.RateLimitedError, match="in the last hour"):
                queue.check_limit(conn, user.org_id, "offer_apply", count=3)
            with pytest.raises(queue.RateLimitedError, match="at most 3"):
                queue.check_limit(conn, user.org_id, "offer_apply", count=4)
    finally:
        cancel_jobs(user.org_id)


def waitlist(user: DbUser, waiting: bool) -> None:
    with transaction() as conn:
        conn.execute(
            "update orgs set waitlisted_at = case when %(w)s then now() end where id = %(o)s",
            {"w": waiting, "o": user.org_id},
        )


@needs_db
def test_a_waitlisted_workspace_starts_no_work_until_its_let_in(
    client: TestClient, user: DbUser
) -> None:
    body = {"org_id": str(user.org_id), "kind": "brand_autofetch", "payload": {"url": "a.test"}}
    try:
        waitlist(user, True)
        with pytest.raises(queue.WaitlistedError):
            start(user, "export")
        refused = client.post("/jobs", json=body, headers=bearer(user))
        assert refused.status_code == 403
        assert refused.json()["detail"] == queue.WaitlistedError.message
        waitlist(user, False)
        assert client.post("/jobs", json=body, headers=bearer(user)).status_code == 201
    finally:
        cancel_jobs(user.org_id)


def spend(user: DbUser, amount: str) -> None:
    with ledger.cost_context(user.org_id, node="test"):
        ledger.record(kind="copy", provider="anthropic", model="test", cost_usd=Decimal(amount))


def check(user: DbUser) -> None:
    with ledger.cost_context(user.org_id, node="test"):
        ledger.check_budget()


def own_ceiling(user: DbUser, value: str | None) -> None:
    with transaction() as conn:
        conn.execute(
            "update orgs set settings = case when %(v)s::text is null "
            "then settings - 'daily_ai_limit_usd' "
            "else settings || jsonb_build_object('daily_ai_limit_usd', %(v)s::text) end "
            "where id = %(o)s",
            {"v": value, "o": user.org_id},
        )


def daily_notices(user: DbUser) -> int:
    with transaction() as conn:
        row = conn.execute(
            "select count(*) as n from notifications "
            "where user_id = %(u)s and kind = 'budget_daily'",
            {"u": user.id},
        ).fetchone()
    assert row is not None
    return int(row["n"])


@needs_db
def test_the_daily_ceiling_stops_paid_calls_and_tells_the_owner_once(user: DbUser) -> None:
    own_ceiling(user, "1")
    spend(user, "0.60")
    check(user)  # under the ceiling: the call goes ahead
    assert daily_notices(user) == 0
    spend(user, "0.50")  # past it
    with pytest.raises(ledger.BudgetExceededError, match="today's AI limit") as refused:
        check(user)
    assert "$" not in str(refused.value)  # no amounts for customers (D160)
    spend(user, "0.05")
    assert daily_notices(user) == 1  # once a day
    own_ceiling(user, "0")  # 0: no ceiling for this workspace
    check(user)
    own_ceiling(user, "5")  # raised: paid steps go on
    check(user)


@needs_db
def test_without_its_own_ceiling_a_workspace_has_the_default(
    user: DbUser, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "lp_daily_ai_limit_usd", 0.5)
    own_ceiling(user, None)
    spend(user, "0.40")
    check(user)
    spend(user, "0.20")
    with pytest.raises(ledger.BudgetExceededError):
        check(user)
    with transaction() as conn:  # a setting that isn't a number falls back to the default
        conn.execute(
            "update orgs set settings = settings || %(s)s where id = %(o)s",
            {"s": Jsonb({"daily_ai_limit_usd": "lots"}), "o": user.org_id},
        )
    with pytest.raises(ledger.BudgetExceededError):
        check(user)
