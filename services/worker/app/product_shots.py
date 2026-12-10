"""The template's product shots left on a page (B15.4a, D166).

A product slot whose picture isn't one of the workspace's own stored pictures (the product's
photos, uploads, generated pictures) or one of the product's photos by its store address is the
template's demo product shot or an empty placeholder. The count is kept in the build's report
(`report["images"]["template_product_shots"]`) whenever the page is written, so the publish gate
reads it without opening the page.
"""

from typing import Any
from uuid import UUID

from app.engines import images
from app.providers import storage


def own_urls(conn: Any, org_id: UUID, product_id: UUID | None) -> list[str]:
    """The product's photos by their store address (used when a photo couldn't be stored)."""
    if product_id is None:
        return []
    row = conn.execute(
        "select images from products where id = %(p)s and org_id = %(o)s",
        {"p": product_id, "o": org_id},
    ).fetchone()
    return [
        str(image["source_url"])
        for image in (row["images"] if row else None) or []
        if isinstance(image, dict) and image.get("source_url")
    ]


def count(conn: Any, org_id: UUID, product_id: UUID | None, html: str) -> int:
    """How many product slots on `html` still show the template's picture."""
    prefix = storage.public_url("assets", f"{org_id}/")
    return images.template_product_shots(html, [prefix], own_urls(conn, org_id, product_id))


def with_count(report: dict[str, Any], shots: int) -> dict[str, Any]:
    """`report` with the count written into its images section."""
    return {**report, "images": {**(report.get("images") or {}), "template_product_shots": shots}}
