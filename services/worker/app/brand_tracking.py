"""A brand's tracking codes, as the worker reads them (B15.6b, D172). The app writes them through
Supabase (owners and admins only, `brand_tracking`'s policies); the engine that adds them to pages
is `app.engines.tracking`."""

from typing import Any
from uuid import UUID

from app.engines.tracking import Tracking


def load(conn: Any, org_id: UUID, brand_id: UUID) -> Tracking | None:
    """The brand's codes, each checked again; None when it has none."""
    row = conn.execute(
        """
        select meta_pixel_id, ga4_id, gtm_id, tiktok_pixel_id, head_code
        from brand_tracking where brand_id = %(b)s and org_id = %(o)s
        """,
        {"b": brand_id, "o": org_id},
    ).fetchone()
    if row is None:
        return None
    codes = Tracking.checked(**dict(row))
    return None if codes.empty() else codes
