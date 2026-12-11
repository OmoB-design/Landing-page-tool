"""Refresh the list of Google Fonts that brand fonts are picked from and loaded with (B15.4b, D168).

    uv run python -m app.cli.google_fonts           # fetch the list, say what changed
    uv run python -m app.cli.google_fonts --write   # also save it to engines/data/google_fonts.json

The list comes from Google Fonts' public metadata (no key, free). Each family keeps its name, its
category, the upright weights it has, the italic weights it has, and its popularity rank (the
picker shows popular fonts first). Icon fonts are left out: they aren't type for a page.
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import httpx

from app.engines.fonts import CATALOG_PATH

SOURCE = "https://fonts.google.com/metadata/fonts"
# Families that draw icons, not letters.
ICON_FAMILIES = ("Material Icons", "Material Symbols")


def _weights(fonts: dict[str, Any], italic: bool) -> list[int]:
    out = []
    for key in fonts:
        if key.endswith("i") != italic:
            continue
        try:
            out.append(int(key.rstrip("i")))
        except ValueError:
            continue
    return sorted(out)


def fetch() -> list[dict[str, Any]]:
    """The families, most popular first."""
    response = httpx.get(SOURCE, timeout=60, follow_redirects=True)
    response.raise_for_status()
    text = response.text
    data = json.loads(text[text.index("{") :])  # the body starts with a guard: )]}'
    families = []
    for item in data["familyMetadataList"]:
        name = item["family"]
        if name.startswith(ICON_FAMILIES):
            continue
        weights = _weights(item.get("fonts") or {}, italic=False)
        if not weights:
            continue
        families.append(
            {
                "family": name,
                "category": item.get("category") or "",
                "weights": weights,
                "italic": _weights(item.get("fonts") or {}, italic=True),
                "popularity": int(item.get("popularity") or 0),
            }
        )
    families.sort(key=lambda f: (f["popularity"] or 10**6, f["family"]))
    return families


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--write", action="store_true", help="save the list")
    args = parser.parse_args(argv)
    families = fetch()
    path = Path(CATALOG_PATH)
    old = {f["family"] for f in json.loads(path.read_text())} if path.exists() else set()
    new = {f["family"] for f in families}
    print(f"{len(families)} families ({len(new - old)} new, {len(old - new)} gone)")
    for name in sorted(new - old)[:20]:
        print(f"  + {name}")
    for name in sorted(old - new)[:20]:
        print(f"  - {name}")
    if args.write:
        path.write_text(json.dumps(families, separators=(",", ":")) + "\n")
        print(f"Saved {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
