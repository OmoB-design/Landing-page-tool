"""Which split test version an order came from (B8.2, D153). Pure.

The version pages tag every link to the store with the version (`bre-t1-b`): as `ref` (Shopify keeps
it on the visit as its referral code), as `lp_v` (in the landing page's address, inside a discount
link's `redirect` too) and as `utm_content` when the ad set none. Shopify records the visit that
led to an order and the customer's first visit; the order is traced to a version from the first
of those that carries a tag, the last visit before the first, and on each visit the referral code
before the landing page before the UTM content.
"""

import re
from dataclasses import dataclass
from datetime import datetime
from typing import Literal
from urllib.parse import parse_qs, urlparse

TAG = re.compile(r"^(?P<path>[a-z0-9][a-z0-9-]*-t\d+)-(?P<letter>[a-d])$")
How = Literal["ref", "landing", "utm"]


@dataclass(frozen=True)
class Visit:
    occurred_at: datetime | None
    landing_page: str | None
    referral_code: str | None
    utm_content: str | None


@dataclass(frozen=True)
class Traced:
    path: str  # the test's link, `bre-t1`
    letter: str
    how: How
    occurred_at: datetime | None


def _tag(value: str | None) -> tuple[str, str] | None:
    match = TAG.match((value or "").strip().lower())
    return (match["path"], match["letter"]) if match else None


def _from_landing(url: str | None, depth: int = 0) -> tuple[str, str] | None:
    """`lp_v` in the address's query, or in a `redirect` address inside it (Shopify discount
    links: `/discount/TEN?redirect=%2Fproducts%2Fx%3Flp_v%3Dbre-t1-b`)."""
    if not url or depth > 2:
        return None
    query = parse_qs(urlparse(url).query)
    for value in query.get("lp_v", []):
        found = _tag(value)
        if found:
            return found
    for redirect in query.get("redirect", []):
        found = _from_landing(redirect, depth + 1)
        if found:
            return found
    return None


def visit_tag(visit: Visit) -> tuple[str, str, How] | None:
    """The version a visit carries and how it was found, or None."""
    checks: list[tuple[How, tuple[str, str] | None]] = [
        ("ref", _tag(visit.referral_code)),
        ("landing", _from_landing(visit.landing_page)),
        ("utm", _tag(visit.utm_content)),
    ]
    for how, found in checks:
        if found:
            return found[0], found[1], how
    return None


def trace(last: Visit | None, first: Visit | None) -> Traced | None:
    """The order's version: from the visit that led to it, else the customer's first visit."""
    for visit in (last, first):
        if visit is None:
            continue
        found = visit_tag(visit)
        if found:
            return Traced(found[0], found[1], found[2], visit.occurred_at)
    return None
