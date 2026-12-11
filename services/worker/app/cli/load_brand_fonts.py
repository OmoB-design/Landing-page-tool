"""Load the brand fonts into pages built before B15.4b (D168).

    uv run python -m app.cli.load_brand_fonts           # the dry run: nothing saved
    uv run python -m app.cli.load_brand_fonts --write   # save each change

A page built before B15.4b named its brand fonts but never loaded them, so visitors saw the
template's fallback. For each page this adds the Google Fonts link for the brand fonts Google Fonts
has, and takes out the ones it doesn't (the template's own font shows, as it already did). Each
change is an undo step, "Loaded the brand's fonts"; an approved or published page stays so (its
live copy changes only when it is published again). Pages that are building, failed, or have a
page job running are left for a later run. Every workspace; nothing in Trash.
"""

import argparse
import sys
from typing import Any, cast
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from app import desk
from app.db import transaction
from app.engines import recolor
from app.providers.storage import StorageError

REASON = "Loaded the brand's fonts"


def _builds() -> list[dict[str, Any]]:
    with transaction() as conn:
        return [
            dict(r)
            for r in conn.execute(
                """
                select b.id, b.org_id, b.status, b.created_at, br.name as brand,
                       o.name as org_name
                from builds b
                left join brands br on br.id = b.brand_id and br.org_id = b.org_id
                left join orgs o on o.id = b.org_id
                where b.deleted_at is null and b.working_html_path is not null
                order by o.name, b.created_at
                """
            ).fetchall()
        ]


def _families(link: str | None) -> list[str]:
    """The family names in a Google Fonts css2 link."""
    if not link:
        return []
    return [spec.split(":")[0] for spec in parse_qs(urlsplit(link).query).get("family", [])]


def _one(org_id: UUID, build_id: UUID, *, write: bool) -> tuple[str, dict[str, Any]]:
    """("changed" | "unchanged" | "skipped", details) for one page; saves it with `write`."""
    stale: list[str] = []
    with transaction() as conn:
        try:
            build = desk._load(conn, org_id, build_id, lock=write)
        except desk.DeskNotFoundError:
            return "skipped", {"why": "no page"}
        if build["status"] not in desk.EDITABLE:
            return "skipped", {"why": build["status"]}
        if build["busy_job"] is not None:
            return "skipped", {"why": "a page job is running"}
        html = desk._page(build)
        new_html, stats = recolor.load_fonts(html)
        if not stats["changed"]:
            return "unchanged", stats
        if write:
            stale = desk._change(
                conn, build, reason=REASON, user_id=None, html=new_html, keep_approval=True
            )
    if stale:
        desk._remove(stale)
    return "changed", stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0] if __doc__ else None)
    parser.add_argument("--write", action="store_true", help="save each change (an undo step)")
    args = parser.parse_args(argv)
    counts = {"changed": 0, "unchanged": 0, "skipped": 0, "failed": 0}
    for row in _builds():
        name = f"{row['org_name'] or '?'} · {row['brand'] or 'no brand'} · {row['id']}"
        try:
            outcome, stats = _one(row["org_id"], row["id"], write=args.write)
        except StorageError as error:
            counts["failed"] += 1
            print(f"  failed     {name}: {error}")
            continue
        counts[outcome] += 1
        if outcome == "changed":
            loads = _families(cast(str | None, stats["link"]))
            drops = cast(list[str], stats["fonts_skipped"])
            what = []
            if loads:
                what.append("loads " + " + ".join(loads))
            if drops:
                what.append(f"drops {', '.join(drops)} (not on Google Fonts)")
            verb = "changed" if args.write else "would change"
            print(f"  {verb:<12} {name}: {'; '.join(what) or 'link removed'}")
        elif outcome == "skipped":
            print(f"  skipped      {name}: {stats['why']}")
    done = "changed" if args.write else "would change"
    print(
        f"\n{counts['changed']} {done}, {counts['unchanged']} already right, "
        f"{counts['skipped']} skipped, {counts['failed']} failed."
    )
    if not args.write and counts["changed"]:
        print("Nothing saved. Run again with --write to save.")
    return 1 if counts["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
