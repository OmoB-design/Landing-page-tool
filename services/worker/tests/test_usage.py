"""Usage (B15.2, D164): pages made this month and Buddy requests left this hour, which customers
see instead of what the AI cost."""

import uuid
from typing import Any

from fastapi.testclient import TestClient

from app.db import transaction
from tests.conftest import DbUser, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)


@needs_db
def test_usage_counts_the_months_pages_trashed_ones_too_and_buddys_hour(
    client: TestClient, user: DbUser, finished: dict[str, Any]
) -> None:
    def usage() -> Any:
        response = client.get("/usage", params={"org_id": str(user.org_id)}, headers=bearer(user))
        assert response.status_code == 200, response.text
        return response.json()

    first = usage()
    assert first["pages_this_month"] == 1
    cap = first["buddy_requests_per_hour"]
    assert cap and first["buddy_requests_left"] == cap

    with transaction() as conn:
        conn.execute(
            "update builds set deleted_at = now() where id = %(b)s",
            {"b": uuid.UUID(finished["id"])},
        )
        conn.execute(  # last month's page doesn't count
            "insert into builds (org_id, brand_id, product_id, template_id, template_version, key, "
            "origin, title, wizard, created_at) "
            "select org_id, brand_id, product_id, template_id, template_version, key || '-old', "
            "origin, title, wizard, date_trunc('month', now()) - interval '1 day' "
            "from builds where id = %(b)s",
            {"b": uuid.UUID(finished["id"])},
        )
        conn.execute(  # two Buddy requests in the last hour (done, so no job loop takes them)
            "insert into jobs (org_id, kind, status, queue) values "
            "(%(o)s, 'agent_turn', 'cancelled', 'test'), "
            "(%(o)s, 'agent_turn', 'cancelled', 'test')",
            {"o": user.org_id},
        )
    after = usage()
    assert after["pages_this_month"] == 1  # the trashed page still counts; last month's doesn't
    assert after["buddy_requests_left"] == cap - 2


@needs_db
def test_usage_stays_in_its_workspace(
    client: TestClient, user: DbUser, other_org: uuid.UUID
) -> None:
    response = client.get("/usage", params={"org_id": str(other_org)}, headers=bearer(user))
    assert response.status_code in (403, 404)
