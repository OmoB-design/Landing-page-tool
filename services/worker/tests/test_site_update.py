"""A brand's tracking codes on its live pages (B15.6b, D172): every Vercel deployment carries them,
Update live pages deploys the site again with them, and exports carry them too (no real Vercel)."""

import uuid
from typing import Any

import httpx
from fastapi.testclient import TestClient

from app.config import get_settings
from app.db import transaction
from app.jobs import queue
from app.jobs.registry import KINDS
from app.jobs.runner import Runner
from app.providers import storage
from tests.conftest import DbUser, job_row, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)
from tests.test_desk import post
from tests.test_publish import (  # noqa: F401 (fake_vercel: a fixture)
    FakeVercel,
    connect,
    fake_vercel,
    publishing_state,
    run_publish,
)

PIXEL = "fbq('init','1234567890')"


def uploaded(fake: FakeVercel, since: int = 0) -> list[str]:
    """The files uploaded to the fake Vercel (after the first `since` requests)."""
    return [
        r.content.decode("utf-8", "replace")
        for r in fake.requests[since:]
        if r.url.path == "/v2/files"
    ]


def site(client: TestClient, user: DbUser, brand: str, org: str, start: bool = False) -> Any:
    if start:
        return client.post(f"/brands/{brand}/site", json={"org_id": org}, headers=bearer(user))
    return client.get(f"/brands/{brand}/site", params={"org_id": org}, headers=bearer(user))


@needs_db
def test_update_live_pages_puts_the_brands_codes_on_every_live_page(
    client: TestClient,
    user: DbUser,
    finished: dict[str, Any],
    fake_vercel: FakeVercel,  # noqa: F811 (the fixture imported above)
) -> None:
    org = finished["org_id"]
    with transaction() as conn:
        row = conn.execute(
            "select brand_id from builds where id = %(b)s", {"b": finished["id"]}
        ).fetchone()
        assert row is not None
        brand = str(row["brand_id"])
        conn.execute(
            "update builds set status = 'approved' where id = %(b)s", {"b": finished["id"]}
        )
    empty = site(client, user, brand, org)
    assert empty.status_code == 200, empty.text
    assert empty.json()["vercel_connected"] is False and empty.json()["live"] == []
    assert site(client, user, brand, org, start=True).status_code == 422  # no Vercel yet
    assert connect(client, user, org).status_code == 200
    nothing = site(client, user, brand, org, start=True)
    assert nothing.status_code == 422 and "live" in nothing.json()["detail"]

    # Published before the brand had codes: the page goes out without them.
    state = publishing_state(client, user, finished)
    started = post(client, user, finished, "publish", base_version=state["page_version"],
                   destination="vercel")  # fmt: skip
    assert started.status_code == 200, started.text
    assert run_publish()["status"] == "succeeded"
    assert not any(PIXEL in body for body in uploaded(fake_vercel))

    # The brand gets a Meta Pixel; Update live pages deploys the site again with it.
    with transaction() as conn:
        conn.execute(
            "insert into brand_tracking (brand_id, org_id, meta_pixel_id) "
            "values (%(b)s, %(o)s, '1234567890')",
            {"b": brand, "o": org},
        )
    before = len(fake_vercel.requests)
    fake_vercel.polls = 0
    updating = site(client, user, brand, org, start=True)
    assert updating.status_code == 200, updating.text
    assert updating.json()["job_id"] is not None
    job = run_publish("site_update")
    assert job["status"] == "succeeded", job["error"]
    assert job["result"]["pages"] == 1 and job["result"]["codes"] == ["Meta Pixel"]
    page = next(body for body in uploaded(fake_vercel, before) if "<html" in body.lower())
    assert PIXEL in page and "lp:tracking" in page
    after = site(client, user, brand, org).json()
    assert after["job_id"] is None
    assert [p["key"] for p in after["live"]] == ["LUM-1"]
    assert after["live"][0]["url"] == "https://lp-lum.vercel.app/lum-1"
    assert after["last_update"]["status"] == "succeeded"
    assert after["deployed_at"] == after["last_update"]["finished_at"]

    # The page's own publish carries the codes from now on too, and so does its export.
    with transaction() as conn:
        conn.execute(
            "update builds set status = 'approved' where id = %(b)s", {"b": finished["id"]}
        )
    state = publishing_state(client, user, finished)
    before = len(fake_vercel.requests)
    fake_vercel.polls = 0
    again = post(client, user, finished, "publish", base_version=state["page_version"],
                 destination="vercel")  # fmt: skip
    assert again.status_code == 200, again.text
    assert run_publish()["status"] == "succeeded"
    assert any(PIXEL in body for body in uploaded(fake_vercel, before))

    export, _ = queue.enqueue(
        org_id=uuid.UUID(org), kind="export", payload={"build_id": finished["id"]},
        created_by=user.id,
    )  # fmt: skip
    runner = Runner(get_settings(), kinds=KINDS, worker_id=f"test-{uuid.uuid4().hex[:6]}")
    claimed = queue.claim(runner.worker_id, 5, ["export"])
    assert claimed is not None and claimed.id == export.id
    runner.execute(claimed)
    done = job_row(export.id)
    assert done["status"] == "succeeded", done["error"]
    exported = storage.download("builds", done["result"]["path"]).decode("utf-8")
    assert PIXEL in exported

    with transaction() as conn:
        paths = [
            r["details"]["html_path"]
            for r in conn.execute(
                "select details from publications where build_id = %(b)s and status = 'succeeded'",
                {"b": finished["id"]},
            ).fetchall()
        ]
    storage.remove("builds", [*paths, done["result"]["path"]])


@needs_db
def test_another_workspace_cannot_see_or_update_the_brands_site(
    client: TestClient, user: DbUser, finished: dict[str, Any]
) -> None:
    with transaction() as conn:
        row = conn.execute(
            "select brand_id from builds where id = %(b)s", {"b": finished["id"]}
        ).fetchone()
        assert row is not None
    brand, elsewhere = str(row["brand_id"]), str(uuid.uuid4())  # a workspace she isn't in
    assert site(client, user, brand, elsewhere).status_code == 403
    assert site(client, user, brand, elsewhere, start=True).status_code == 403
    missing = site(client, user, str(uuid.uuid4()), finished["org_id"])
    assert missing.status_code == 404


def test_the_fake_vercel_records_uploads() -> None:
    fake = FakeVercel()
    request = httpx.Request("POST", "https://api.vercel.com/v2/files", content=b"<html>x</html>")
    fake(request)
    assert uploaded(fake) == ["<html>x</html>"]
