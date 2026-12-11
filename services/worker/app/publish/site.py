"""A brand's site on Vercel (D87). Pure.

One Vercel project per brand; each published page is `<key>.html` (e.g. `bre-12.html`), served at
`/<key>` with clean URLs, so every deployment carries all of the brand's live pages and publishing
one never takes another down. The site's root has no page.

Every page also carries the brand's tracking codes (B15.6b, D172, `app.engines.tracking`), added
at each deployment so a code changed in the app reaches every live page the next time the site goes
out. The tests' chooser pages don't carry them (a visit would count twice).

Every deployment also carries the brand's split tests (B8.1a, D151, `app.engines.split`): their
links, their chooser pages and the counting script on their versions, so publishing or taking down
one page never breaks a running test.
"""

import json
import re

from app.engines import split, tracking


def page_path(build_key: str) -> str:
    """`BRE-12` → `bre-12`."""
    return re.sub(r"[^a-z0-9-]+", "-", build_key.lower()).strip("-")


def project_name(brand_prefix: str) -> str:
    """`BRE` → `lp-bre` (Vercel project names: lowercase letters, digits and dashes)."""
    return f"lp-{page_path(brand_prefix)}"


def files(
    pages: dict[str, str],
    tests: list[split.SiteTest] | None = None,
    events_url: str | None = None,
    codes: tracking.Tracking | None = None,
) -> dict[str, bytes]:
    """The deployment's files: each page by its key (with the brand's tracking codes), the tests'
    chooser pages, and the config that serves `/<key>` and the tests' links."""
    pages, choosers, rewrites = split.apply(pages, tests or [], events_url)
    out = {
        f"{page_path(key)}.html": tracking.apply(html, codes).encode("utf-8")
        for key, html in pages.items()
    }
    out.update({path: html.encode("utf-8") for path, html in choosers.items()})
    config: dict[str, object] = {"cleanUrls": True}
    if rewrites:
        config["rewrites"] = rewrites
    out["vercel.json"] = json.dumps(config).encode("utf-8")
    return out
