"""The admin page (B10.2a, D165): staff see every workspace, let waiting ones in and set daily AI
limits; admins also manage staff and sign-ups; everyone else finds nothing at /admin."""

import re
import uuid
from collections.abc import Iterator
from decimal import Decimal
from typing import Any

import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app import admin
from app.db import get_pool, transaction
from app.main import app
from tests.conftest import DbUser, make_staff, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)


def _make_admin(user: DbUser) -> None:
    with transaction() as conn:
        conn.execute("insert into staff (user_id, role) values (%(u)s, 'admin')", {"u": user.id})


@pytest.fixture
def second() -> Iterator[DbUser]:
    """Another Lander account, with its own workspace."""
    user_id = uuid.uuid4()
    email = f"worker-test-{user_id.hex[:10]}@example.test"
    with transaction() as conn:
        conn.execute(
            """
            insert into auth.users (id, email, aud, role, raw_user_meta_data)
            values (%(id)s, %(email)s, 'authenticated', 'authenticated',
                    '{"full_name": "Second Test"}')
            """,
            {"id": user_id, "email": email},
        )
        row = conn.execute(
            "select org_id from org_members where user_id = %(id)s", {"id": user_id}
        ).fetchone()
    assert row is not None
    yield DbUser(id=user_id, email=email, org_id=row["org_id"])
    with transaction() as conn:
        conn.execute("delete from orgs where id = %(id)s", {"id": row["org_id"]})
        conn.execute("delete from auth.users where id = %(id)s", {"id": user_id})


def _admin_routes() -> list[tuple[str, str]]:
    found = []
    for route in app.routes:
        if isinstance(route, APIRoute) and route.path.startswith("/admin"):
            path = re.sub(r"\{[^}]+\}", str(uuid.uuid4()), route.path)
            found += [(method, path) for method in sorted(route.methods or ())]
    return found


@needs_db
def test_every_admin_route_is_hidden_from_customers(client: TestClient, user: DbUser) -> None:
    routes = _admin_routes()
    assert len(routes) >= 8
    for method, path in routes:
        assert client.request(method, path, json={}).status_code == 401, (method, path)
        response = client.request(method, path, json={}, headers=bearer(user))
        assert response.status_code == 404, (method, path, response.text)


@needs_db
def test_staff_see_every_workspace_let_one_in_and_set_its_limit(
    client: TestClient, user: DbUser, other_org: uuid.UUID
) -> None:
    make_staff(user)
    name = f"Admin test {uuid.uuid4().hex[:8]}"
    with transaction() as conn:
        conn.execute(
            "update orgs set name = %(n)s, waitlisted_at = now() where id = %(o)s",
            {"n": name, "o": other_org},
        )
        conn.execute(
            "insert into ledger_entries (org_id, kind, provider, model, cost_usd) "
            "values (%(o)s, 'copy', 'anthropic', 'claude-test', 0.25)",
            {"o": user.org_id},
        )

    def listed(**params: str) -> Any:
        response = client.get("/admin/workspaces", params=params, headers=bearer(user))
        assert response.status_code == 200, response.text
        return response.json()

    state = listed(q=user.email)
    assert state["your_role"] == "staff"
    assert state["totals"]["workspaces"] >= 2 and state["totals"]["waiting"] >= 1
    assert Decimal(state["totals"]["spend_today_usd"]) >= Decimal("0.25")
    [mine] = state["workspaces"]
    assert mine["id"] == str(user.org_id) and mine["owner_email"] == user.email
    assert mine["members"] == 1 and mine["pages_this_month"] == 0
    assert Decimal(mine["spend_today_usd"]) == Decimal("0.25")
    assert mine["daily_ai_limit_usd"] is None and mine["waitlisted_at"] is None

    waiting = listed(status="waiting", q=name)
    assert [w["id"] for w in waiting["workspaces"]] == [str(other_org)]
    assert waiting["matching"] == 1
    assert listed(status="waiting", q=user.email)["workspaces"] == []

    response = client.post(f"/admin/workspaces/{other_org}/let-in", headers=bearer(user))
    assert response.status_code == 200, response.text
    assert response.json()["waitlisted_at"] is None
    assert listed(status="waiting", q=name)["workspaces"] == []

    def limit(value: Any) -> Any:
        return client.patch(
            f"/admin/workspaces/{other_org}",
            json={"daily_ai_limit_usd": value},
            headers=bearer(user),
        )

    def stored() -> Any:
        with transaction() as conn:
            row = conn.execute(
                "select settings->>'daily_ai_limit_usd' as v from orgs where id = %(o)s",
                {"o": other_org},
            ).fetchone()
        return row["v"] if row else None

    assert Decimal(limit("50.00").json()["daily_ai_limit_usd"]) == 50
    assert stored() == "50"
    assert Decimal(limit(0).json()["daily_ai_limit_usd"]) == 0
    assert stored() == "0"
    assert limit(None).json()["daily_ai_limit_usd"] is None
    assert stored() is None
    assert limit(-1).status_code == 422
    missing = client.patch(
        f"/admin/workspaces/{uuid.uuid4()}",
        json={"daily_ai_limit_usd": 5},
        headers=bearer(user),
    )
    assert missing.status_code == 404

    # Staff, not admin: they read the staff list but change neither it nor sign-up.
    response = client.get("/admin/staff", headers=bearer(user))
    assert response.status_code == 200 and response.json()["your_role"] == "staff"
    for method, path, body in (
        ("PATCH", "/admin/signup", {"signup_open": True}),
        ("POST", "/admin/staff", {"email": user.email}),
    ):
        refused = client.request(method, path, json=body, headers=bearer(user))
        assert refused.status_code == 403, refused.text
        assert refused.json()["detail"] == admin.ADMINS_ONLY


@needs_db
def test_admins_manage_staff_but_never_themselves(
    client: TestClient, user: DbUser, second: DbUser
) -> None:
    _make_admin(user)

    def theirs(state: dict[str, Any]) -> dict[str, Any] | None:
        return next((s for s in state["staff"] if s["user_id"] == str(second.id)), None)

    added = client.post("/admin/staff", json={"email": second.email.upper()}, headers=bearer(user))
    assert added.status_code == 200, added.text
    entry = theirs(added.json())
    assert entry and entry["role"] == "staff" and entry["added_by"] == "Worker Test"
    me = next(s for s in added.json()["staff"] if s["you"])
    assert me["user_id"] == str(user.id) and me["role"] == "admin"

    again = client.post("/admin/staff", json={"email": second.email}, headers=bearer(user))
    assert again.status_code == 422 and "already" in again.json()["detail"]
    nobody = client.post(
        "/admin/staff", json={"email": "nobody-here@example.test"}, headers=bearer(user)
    )
    assert nobody.status_code == 422 and nobody.json()["detail"] == admin.NO_ACCOUNT

    promoted = client.patch(
        f"/admin/staff/{second.id}", json={"role": "admin"}, headers=bearer(user)
    )
    assert promoted.status_code == 200, promoted.text
    assert (theirs(promoted.json()) or {})["role"] == "admin"

    for method, body in (("PATCH", {"role": "staff"}), ("DELETE", None)):
        self_change = client.request(
            method, f"/admin/staff/{user.id}", json=body, headers=bearer(user)
        )
        assert self_change.status_code == 422, self_change.text
        assert self_change.json()["detail"] == admin.NOT_YOURSELF

    removed = client.delete(f"/admin/staff/{second.id}", headers=bearer(user))
    assert removed.status_code == 200, removed.text
    assert theirs(removed.json()) is None
    assert client.delete(f"/admin/staff/{second.id}", headers=bearer(user)).status_code == 404
    # Off staff, /admin is gone for them.
    gone = client.get("/admin/workspaces", headers=bearer(second))
    assert gone.status_code == 404


@needs_db
def test_the_sign_up_switch_is_for_admins_and_never_closed_by_tests(
    client: TestClient, user: DbUser
) -> None:
    _make_admin(user)
    with transaction() as conn:
        row = conn.execute("select signup_open() as open").fetchone()
    assert row is not None
    now_open = bool(row["open"])
    # Sent as it already is: the shared database's sign-up stays as the owner left it.
    response = client.patch("/admin/signup", json={"signup_open": now_open}, headers=bearer(user))
    assert response.status_code == 200, response.text
    assert response.json() == {"signup_open": now_open}
    # Closing, inside a transaction that is never committed.
    with get_pool().connection() as conn, conn.transaction(force_rollback=True):
        admin._write_signup(conn, not now_open)
        flipped = conn.execute("select signup_open() as open").fetchone()
        assert flipped is not None and flipped["open"] is (not now_open)
    with transaction() as conn:
        after = conn.execute("select signup_open() as open").fetchone()
    assert after is not None and after["open"] is now_open
