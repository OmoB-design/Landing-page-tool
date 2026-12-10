"""Products by hand and their photos (B15.4a, D166).

A brand whose store can't be read still gets its product: entered by hand (`pull_source` =
"manual"), with photos uploaded from the user's computer. Members can't write a product's photos
or create one through the database (their grants cover the product form's columns only), so the
worker does it, checking the workspace on every query.
"""

import re
from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb

from app.db import transaction
from app.images import PictureError, read_picture
from app.models.product import (
    MAX_PHOTOS,
    ManualProductCreated,
    ManualProductRequest,
    ProductPhoto,
    ProductPhotoOrder,
    ProductPhotos,
    ProductPhotoUpload,
)
from app.providers import storage

PHOTOS_CHANGED = "The photos changed in another tab. Reload the page and try again."


class ProductNotFoundError(LookupError):
    """No such brand or product in the workspace (or it's in Trash)."""


class ProductEditError(ValueError):
    """The change can't be made; the message says why."""


def handle_for(name: str) -> str:
    """A product's address-style name from its name: "Men's Runner 2" → "men-s-runner-2"."""
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:80].strip("-")
    return slug or "product"


def _free_handle(conn: Any, brand_id: UUID, base: str) -> str:
    """`base`, or `base-2`, `base-3`… if the brand already has it (Trash included: the handle is
    unique per brand whether or not the product is in Trash)."""
    taken = {
        r["handle"]
        for r in conn.execute(
            "select handle from products where brand_id = %(b)s"
            " and (handle = %(h)s or handle like %(like)s)",
            {"b": brand_id, "h": base, "like": base.replace("_", r"\_") + "-%"},
        ).fetchall()
    }
    if base not in taken:
        return base
    n = 2
    while f"{base}-{n}" in taken:
        n += 1
    return f"{base}-{n}"


def create_manual(brand_id: UUID, request: ManualProductRequest) -> ManualProductCreated:
    """Saves a product entered by hand on one of the workspace's brands."""
    with transaction() as conn:
        brand = conn.execute(
            "select id from brands where id = %(b)s and org_id = %(o)s and deleted_at is null",
            {"b": brand_id, "o": request.org_id},
        ).fetchone()
        if brand is None:
            raise ProductNotFoundError
        handle = _free_handle(conn, brand_id, handle_for(request.name))
        row = conn.execute(
            """
            insert into products (org_id, brand_id, handle, name, url, currency, price,
                                  sale_price, description, pulled_at, pull_source)
            values (%(o)s, %(b)s, %(handle)s, %(name)s, %(url)s, %(currency)s, %(price)s,
                    %(sale)s, %(description)s, now(), 'manual')
            returning id, handle
            """,
            {
                "o": request.org_id,
                "b": brand_id,
                "handle": handle,
                "name": request.name.strip(),
                "url": request.url,
                "currency": request.currency,
                "price": request.price,
                "sale": request.sale_price,
                "description": (request.description or "").strip() or None,
            },
        ).fetchone()
    assert row is not None
    return ManualProductCreated(id=row["id"], handle=row["handle"])


def _locked(conn: Any, org_id: UUID, product_id: UUID) -> list[dict[str, Any]]:
    """The product's photos, its row locked until the transaction ends (two tabs adding photos
    at once each keep the other's)."""
    row = conn.execute(
        "select images from products where id = %(p)s and org_id = %(o)s"
        " and deleted_at is null for update",
        {"p": product_id, "o": org_id},
    ).fetchone()
    if row is None:
        raise ProductNotFoundError
    return [image for image in row["images"] or [] if isinstance(image, dict)]


def _photos(conn: Any, org_id: UUID, images: list[dict[str, Any]]) -> ProductPhotos:
    ids = [str(i["asset_id"]) for i in images if i.get("asset_id")]
    urls: dict[str, str] = {}
    if ids:
        for r in conn.execute(
            "select id, bucket, path from assets"
            " where org_id = %(o)s and id = any(%(ids)s::uuid[])",
            {"o": org_id, "ids": ids},
        ).fetchall():
            urls[str(r["id"])] = storage.public_url(r["bucket"], r["path"])
    return ProductPhotos(
        photos=[
            ProductPhoto(
                source_url=str(i["source_url"]),
                asset_id=i.get("asset_id"),
                alt=i.get("alt"),
                url=urls.get(str(i.get("asset_id"))),
            )
            for i in images
            if i.get("source_url")
        ]
    )


def _save(conn: Any, org_id: UUID, product_id: UUID, images: list[dict[str, Any]]) -> None:
    conn.execute(
        "update products set images = %(images)s where id = %(p)s and org_id = %(o)s",
        {"images": Jsonb(images), "p": product_id, "o": org_id},
    )


def add_photo(product_id: UUID, request: ProductPhotoUpload) -> ProductPhotos:
    """A photo from the user's computer, stored as one of the workspace's pictures and added at
    the end of the product's photos (a picture already among them isn't added twice)."""
    try:
        data, mime = read_picture(request.data_url)
    except PictureError as exc:
        raise ProductEditError(str(exc)) from exc
    with transaction() as conn:
        if len(_locked(conn, request.org_id, product_id)) >= MAX_PHOTOS:
            raise ProductEditError(f"A product can have up to {MAX_PHOTOS} photos.")
    # Stored outside the lock: an upload takes a moment, and the asset is the workspace's anyway.
    asset = storage.store_asset(request.org_id, data, mime)
    with transaction() as conn:
        images = _locked(conn, request.org_id, product_id)
        if not any(str(i.get("asset_id")) == str(asset.id) for i in images):
            if len(images) >= MAX_PHOTOS:
                raise ProductEditError(f"A product can have up to {MAX_PHOTOS} photos.")
            images.append({"source_url": asset.url, "alt": None, "asset_id": str(asset.id)})
            _save(conn, request.org_id, product_id, images)
        return _photos(conn, request.org_id, images)


def set_photos(product_id: UUID, request: ProductPhotoOrder) -> ProductPhotos:
    """The product's photos in a new order; any left out are removed (their pictures stay in the
    workspace, since pages may show them). The first is the main product shot."""
    with transaction() as conn:
        images = _locked(conn, request.org_id, product_id)
        by_url = {str(i.get("source_url")): i for i in images}
        if len(set(request.photos)) != len(request.photos) or any(
            url not in by_url for url in request.photos
        ):
            raise ProductEditError(PHOTOS_CHANGED)
        ordered = [by_url[url] for url in request.photos]
        if ordered != images:
            _save(conn, request.org_id, product_id, ordered)
        return _photos(conn, request.org_id, ordered)
