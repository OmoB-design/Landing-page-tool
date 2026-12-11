"""Brand fonts that a page can load: the Google Fonts list and the link that loads them (B15.4b,
D168). Pure: the list is a file in the package (`data/google_fonts.json`, refreshed with
`python -m app.cli.google_fonts --write`).

A brand font is used on a page only when it's on Google Fonts, so every visitor sees it. The page
gets one `<link id="lp-brand-fonts">` to Google Fonts' css2 API for those families, asking only
for styles the family has: its upright weights from 300 to 800 (all of them if it has none in that
range) and one italic, the one nearest 400.
"""

import json
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from urllib.parse import quote_plus

from bs4 import BeautifulSoup, Tag

from app.engines.html import ensure_head

CATALOG_PATH = Path(__file__).parent / "data" / "google_fonts.json"
LINK_ID = "lp-brand-fonts"
CSS2 = "https://fonts.googleapis.com/css2"
WEIGHTS = range(300, 801)


@dataclass(frozen=True)
class Family:
    family: str
    category: str
    weights: tuple[int, ...]
    italic: tuple[int, ...]
    popularity: int


@cache
def catalog() -> dict[str, Family]:
    """Every family by its name in lower case."""
    rows = json.loads(CATALOG_PATH.read_text())
    return {
        row["family"].lower(): Family(
            family=row["family"],
            category=row["category"],
            weights=tuple(row["weights"]),
            italic=tuple(row["italic"]),
            popularity=row["popularity"],
        )
        for row in rows
    }


def clean(name: str | None) -> str:
    """A font name as typed or detected: no quotes, single spaces."""
    return " ".join((name or "").replace('"', "").replace("'", "").split())


def find(name: str | None) -> Family | None:
    """The Google Fonts family with this name (any case), or None."""
    return catalog().get(clean(name).lower())


def styles(family: Family) -> tuple[list[int], int | None]:
    """The upright weights and the italic weight a page asks for."""
    upright = [w for w in family.weights if w in WEIGHTS] or list(family.weights)
    italic = min(family.italic, key=lambda w: (abs(w - 400), w)) if family.italic else None
    return upright, italic


def _spec(family: Family) -> str:
    name = quote_plus(family.family)
    upright, italic = styles(family)
    if italic is not None:
        tuples = [f"0,{w}" for w in upright] + [f"1,{italic}"]
        return f"{name}:ital,wght@{';'.join(tuples)}"
    if upright == [400]:
        return name
    return f"{name}:wght@{';'.join(str(w) for w in upright)}"


def css2_url(families: list[Family]) -> str:
    """One css2 request for the families (each once, in order)."""
    seen: list[Family] = []
    for family in families:
        if family not in seen:
            seen.append(family)
    query = "&".join(f"family={_spec(f)}" for f in seen)
    return f"{CSS2}?{query}&display=swap"


def set_link(soup: BeautifulSoup, families: list[Family]) -> str | None:
    """Puts the brand fonts' link in the page's head (replacing an earlier one), or takes it away
    when there are none. Returns the link's address."""
    existing = soup.find("link", id=LINK_ID)
    if not families:
        if isinstance(existing, Tag):
            existing.decompose()
        return None
    href = css2_url(families)
    if isinstance(existing, Tag):
        existing["href"] = href
        return href
    link = soup.new_tag("link", id=LINK_ID, rel="stylesheet", href=href)
    ensure_head(soup).append(link)
    return href


def link_href(soup: BeautifulSoup) -> str | None:
    existing = soup.find("link", id=LINK_ID)
    return str(existing["href"]) if isinstance(existing, Tag) else None
