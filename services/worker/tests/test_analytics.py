"""Analytics (B1.6b): spend over time and by brand, template and kind, and the pages built, for one
workspace and a period, through the API. The amounts are Lander staff's only (D164)."""

from datetime import date
from decimal import Decimal
from typing import Any

from fastapi.testclient import TestClient

from app.db import transaction
from app.providers import ledger
from tests.conftest import DbUser, make_staff, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)


@needs_db
def test_analytics_sums_the_ledger_and_counts_the_pages(
    client: TestClient, user: DbUser, finished: dict[str, Any]
) -> None:
    import uuid

    make_staff(user)

    with ledger.cost_context(user.org_id, build_id=uuid.UUID(finished["id"]), node="copy"):
        ledger.record(kind="copy", provider="anthropic", model="t", cost_usd=Decimal("0.30"))
        ledger.record(kind="image", provider="fal", model="t", cost_usd=Decimal("0.10"))
    with transaction() as conn:
        conn.execute(  # an old entry, outside 30 days
            "insert into ledger_entries (org_id, kind, provider, model, cost_usd, created_at) "
            "values (%(o)s, 'copy', 'anthropic', 't', 5, now() - interval '60 days')",
            {"o": user.org_id},
        )
    response = client.get(
        "/analytics", params={"org_id": str(user.org_id), "range": "30d"}, headers=bearer(user)
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["bucket"] == "day" and len(body["spend_over_time"]) in (31, 32)
    assert Decimal(body["spend_usd"]) == Decimal("0.40")
    assert Decimal(body["spend_over_time"][-1]["spend_usd"]) == Decimal("0.40")
    assert [s["label"] for s in body["by_brand"]] == ["Lume"]
    assert {s["label"]: Decimal(s["spend_usd"]) for s in body["by_kind"]} == {
        "Copy": Decimal("0.30"),
        "Images": Decimal("0.10"),
    }
    assert body["pages_built"] == 1 and body["pages_published"] == 0
    assert Decimal(body["average_page_cost_usd"]) == Decimal("0.40")
    assert body["pages_by_status"] == [{"status": "needs_review", "count": 1}]

    year = client.get(
        "/analytics", params={"org_id": str(user.org_id), "range": "12m"}, headers=bearer(user)
    ).json()
    assert year["bucket"] == "month" and Decimal(year["spend_usd"]) == Decimal("5.40")
    assert [s["label"] for s in year["by_brand"]] == ["No brand", "Lume"]


@needs_db
def test_analytics_adds_buckets_the_period_before_and_the_activity_grid(
    client: TestClient, user: DbUser, finished: dict[str, Any]
) -> None:
    """D159: each bucket's pages and spend by kind, the period before, and the last 53 weeks."""
    import uuid

    make_staff(user)
    build_id = uuid.UUID(finished["id"])
    with ledger.cost_context(user.org_id, build_id=build_id, node="copy"):
        ledger.record(kind="copy", provider="anthropic", model="t", cost_usd=Decimal("0.30"))
        ledger.record(kind="image", provider="fal", model="t", cost_usd=Decimal("0.10"))
    with transaction() as conn:
        conn.execute(  # the period before (30 days, then 30 more)
            "insert into ledger_entries (org_id, kind, provider, model, cost_usd, created_at) "
            "values (%(o)s, 'copy', 'anthropic', 't', 5, now() - interval '45 days')",
            {"o": user.org_id},
        )
        conn.execute(
            "insert into build_snapshots (build_id, seq, html_path, reason) "
            "values (%(b)s, 1, 'x/edit.html', 'agent_edit'), "
            "(%(b)s, 2, 'x/redo.html', 'agent_edit')",
            {"b": build_id},
        )
        conn.execute(
            "update build_snapshots set redo = true where build_id = %(b)s and seq = 2",
            {"b": build_id},
        )
        conn.execute(
            "insert into publications (org_id, build_id, destination, status) values "
            "(%(o)s, %(b)s, 'vercel', 'succeeded'), (%(o)s, %(b)s, 'export', 'succeeded'), "
            "(%(o)s, %(b)s, 'vercel', 'failed')",
            {"o": user.org_id, "b": build_id},
        )
    body = client.get(
        "/analytics", params={"org_id": str(user.org_id), "range": "30d"}, headers=bearer(user)
    ).json()

    today = body["spend_over_time"][-1]
    assert {k: Decimal(v) for k, v in today["by_kind"].items()} == {
        "copy": Decimal("0.30"),
        "image": Decimal("0.10"),
    }
    assert today["pages_built"] == 1 and today["pages_published"] == 0
    assert Decimal(today["average_page_cost_usd"]) == Decimal("0.40")
    assert (
        body["spend_over_time"][0]["by_kind"] == {}
        and body["spend_over_time"][0]["pages_built"] == 0
    )
    assert [(s["label"], s["count"]) for s in body["by_brand"]] == [("Lume", 1)]
    assert {s["label"]: s["count"] for s in body["by_kind"]} == {"Copy": 1, "Images": 1}

    assert Decimal(body["previous"]["spend_usd"]) == Decimal("5")
    assert (
        body["previous"]["pages_built"] == 0 and body["previous"]["average_page_cost_usd"] is None
    )

    days = body["activity"]
    assert 365 <= len(days) <= 371
    assert date.fromisoformat(days[0]["day"]).weekday() == 0  # a Monday
    last = days[-1]
    assert (last["built"], last["edited"], last["approved"], last["published"]) == (1, 1, 0, 1)
    assert Decimal(last["spend_usd"]) == Decimal("0.40")
    assert body["started"] == last["day"]


@needs_db
def test_customers_get_counts_and_never_amounts(
    client: TestClient, user: DbUser, finished: dict[str, Any]
) -> None:
    """D164: anyone who isn't Lander staff gets no amounts, no kinds of call, and brands and
    templates counted in pages; edits and approvals come instead."""
    import uuid

    build_id = uuid.UUID(finished["id"])
    with ledger.cost_context(user.org_id, build_id=build_id, node="copy"):
        ledger.record(kind="copy", provider="anthropic", model="t", cost_usd=Decimal("0.30"))
    with transaction() as conn:
        conn.execute(
            "insert into build_snapshots (build_id, seq, html_path, reason) "
            "values (%(b)s, 1, 'x/edit.html', 'agent_edit')",
            {"b": build_id},
        )
        conn.execute("update builds set approved_at = now() where id = %(b)s", {"b": build_id})
    response = client.get(
        "/analytics", params={"org_id": str(user.org_id), "range": "30d"}, headers=bearer(user)
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["costs"] is False
    assert body["spend_usd"] is None and body["average_page_cost_usd"] is None
    assert body["by_kind"] == []
    assert all(p["spend_usd"] is None and p["by_kind"] == {} for p in body["spend_over_time"])
    assert all(d["spend_usd"] is None for d in body["activity"])
    assert [(s["label"], s["count"], s["spend_usd"]) for s in body["by_brand"]] == [
        ("Lume", 1, None)
    ]
    assert [s["count"] for s in body["by_template"]] == [1]
    assert (body["pages_built"], body["edits"], body["pages_approved"]) == (1, 1, 1)
    today = body["spend_over_time"][-1]
    assert (today["pages_built"], today["edits"], today["pages_approved"]) == (1, 1, 1)
    assert body["previous"]["spend_usd"] is None
    assert "0.3" not in response.text  # not a cent of it, anywhere
