"""Products by hand (B15.4a, D166): a product entered by hand, its photos added, reordered and
removed, and the publish gate holding a page that still shows the template's product shot."""

import uuid
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import products
from app.db import transaction
from app.engines.images import template_product_shots
from app.providers import storage
from app.publish import gate
from tests.conftest import DbUser, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)
from tests.test_image_studio import PHOTOS, _png, change, pictured  # noqa: F401 (fixture)

ORG = "https://example.supabase.co/storage/v1/object/public/assets/org-1/"


# ── the engine and the gate ──────────────────────────────────────────────────


def test_product_slots_showing_anything_but_the_brands_pictures_are_counted() -> None:
    page = (
        f'<img data-lp-product src="{ORG}a.jpg">'  # stored for the workspace
        '<img data-lp-product src="https://store.example/front.jpg">'  # a photo by its address
        '<img data-lp-product src="assets/demo.jpg">'  # the template's demo product
        '<img data-lp-product src="data:image/svg+xml,%3Csvg%2F%3E">'  # an empty box
        '<img data-lp-scene src="assets/beach.jpg">'  # not a product slot
    )
    assert template_product_shots(page, [ORG], ["https://store.example/front.jpg"]) == 2
    assert template_product_shots(page, [ORG]) == 3
    assert template_product_shots("<p>No pictures</p>", [ORG]) == 0


def test_the_gate_holds_a_template_product_shot_unless_testing_allows_it() -> None:
    report = {"images": {"template_product_shots": 2}}
    found = gate.blockers(report, mock_images=False, origin="owned", allow_placeholders=False)
    assert [(b.code, b.overridable) for b in found] == [("template_product_shot", False)]
    assert "2 product pictures are not your product's" in found[0].message
    assert not gate.can_publish(found, override=True)
    testing = gate.blockers(report, mock_images=False, origin="owned", allow_placeholders=True)
    assert testing[0].overridable and gate.can_publish(testing, override=True)
    # Checked and clean, or not checked yet (pages from before B15.4a): nothing blocks.
    unblocked: list[dict[str, Any]] = [
        {"images": {"template_product_shots": 0}},
        {"images": {}},
        {},
    ]
    for clean in unblocked:
        assert (
            gate.blockers(clean, mock_images=False, origin="owned", allow_placeholders=False) == []
        )


def test_a_handle_comes_from_the_name() -> None:
    assert products.handle_for("Men's Runner 2") == "men-s-runner-2"
    assert products.handle_for("  ✨  ") == "product"


# ── the API ──────────────────────────────────────────────────────────────────


@pytest.fixture
def brand(user: DbUser) -> Iterator[uuid.UUID]:
    with transaction() as conn:
        row = conn.execute(
            "insert into brands (org_id, name, prefix) values (%(o)s, 'Lume', 'LUM') returning id",
            {"o": user.org_id},
        ).fetchone()
    assert row is not None
    yield row["id"]
    storage.remove_folder("assets", str(user.org_id))  # the photos uploaded here


def _create(client: TestClient, user: DbUser, brand_id: Any, **body: Any) -> Any:
    return client.post(
        f"/brands/{brand_id}/products",
        json={"org_id": str(user.org_id), **body},
        headers=bearer(user),
    )


@needs_db
def test_a_product_is_entered_by_hand(
    client: TestClient, user: DbUser, brand: uuid.UUID, other_org: uuid.UUID
) -> None:
    made = _create(
        client, user, brand, name="  Glow Serum ", price="49", sale_price="39.5",
        currency="USD", description="A serum.", url="https://lume.example/serum",
    )  # fmt: skip
    assert made.status_code == 201, made.text
    assert made.json()["handle"] == "glow-serum"
    with transaction() as conn:
        row = conn.execute(
            "select * from products where id = %(p)s", {"p": made.json()["id"]}
        ).fetchone()
    assert row is not None
    assert (row["name"], row["pull_source"], str(row["price"]), str(row["sale_price"])) == (
        "Glow Serum", "manual", "49.00", "39.50",
    )  # fmt: skip
    assert row["org_id"] == user.org_id and row["images"] == []

    # The same name again gets its own handle; only the name is needed.
    again = _create(client, user, brand, name="Glow serum")
    assert again.status_code == 201 and again.json()["handle"] == "glow-serum-2"

    for bad in (
        {"name": ""},
        {"name": "X", "price": "10", "sale_price": "10"},
        {"name": "X", "sale_price": "5"},
        {"name": "X", "currency": "usd"},
        {"name": "X", "url": "javascript:alert(1)"},
        {"name": "X", "price": "-1"},
    ):
        assert _create(client, user, brand, **bad).status_code == 422, bad
    # Another workspace's brand, or one the user isn't in.
    assert _create(client, user, uuid.uuid4(), name="X").status_code == 404
    elsewhere = client.post(
        f"/brands/{brand}/products",
        json={"org_id": str(other_org), "name": "X"},
        headers=bearer(user),
    )
    assert elsewhere.status_code == 403


@needs_db
def test_photos_are_added_reordered_and_removed(
    client: TestClient, user: DbUser, brand: uuid.UUID, monkeypatch: pytest.MonkeyPatch
) -> None:
    product = _create(client, user, brand, name="Serum").json()["id"]
    url = f"/products/{product}/photos"

    def add(data_url: str) -> Any:
        return client.post(
            url, json={"org_id": str(user.org_id), "data_url": data_url}, headers=bearer(user)
        )

    def order(photos: list[str]) -> Any:
        return client.put(
            url, json={"org_id": str(user.org_id), "photos": photos}, headers=bearer(user)
        )

    first = add(_png())
    assert first.status_code == 200, first.text
    picture = _png()
    second = add(picture).json()["photos"]
    assert len(second) == 2
    assert all(p["url"] and p["url"].startswith(storage.public_url("assets", "")) for p in second)
    assert add(picture).json()["photos"] == second  # the same picture isn't added twice

    a, b = (p["source_url"] for p in second)
    flipped = order([b, a])
    assert flipped.status_code == 200 and [p["source_url"] for p in flipped.json()["photos"]] == [
        b, a,
    ]  # fmt: skip
    assert order([a]).json()["photos"][0]["source_url"] == a  # b removed
    assert order([a, "https://elsewhere.example/x.jpg"]).status_code == 422
    assert order([a, a]).status_code == 422

    assert add("data:image/gif;base64,R0lGODlhAQABAAAAACw=").status_code == 422
    monkeypatch.setattr(products, "MAX_PHOTOS", 1)
    assert "up to 1 photos" in add(_png()).json()["detail"]
    # Not this workspace's product.
    assert (
        client.put(
            f"/products/{uuid.uuid4()}/photos",
            json={"org_id": str(user.org_id), "photos": []},
            headers=bearer(user),
        ).status_code
        == 404
    )


@needs_db
def test_a_page_change_counts_the_template_product_shots(
    client: TestClient,
    user: DbUser,
    pictured: dict[str, Any],  # noqa: F811
) -> None:
    def shots() -> Any:
        with transaction() as conn:
            row = conn.execute(
                "select report from builds where id = %(b)s", {"b": pictured["id"]}
            ).fetchone()
        assert row is not None
        return (row["report"].get("images") or {}).get("template_product_shots")

    assert shots() is None  # not checked yet
    # Any change checks the page: its product picture is still the template's.
    moved = change(client, user, pictured, 3, "adjust", ratio="1:1")
    assert moved.status_code == 200, moved.text
    assert shots() == 1
    # The product's own photo (by its store address) fixes it.
    fixed = change(client, user, pictured, 2, "replace", src=PHOTOS[0], source="product")
    assert fixed.status_code == 200, fixed.text
    assert shots() == 0
