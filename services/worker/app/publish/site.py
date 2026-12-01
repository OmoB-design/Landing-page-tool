"""A brand's site on Vercel (D87). Pure.

One Vercel project per brand; each published page is `<key>.html` (e.g. `bre-12.html`), served at
`/<key>` with clean URLs, so every deployment carries all of the brand's live pages and publishing
one never takes another down. The site's root has no page.

Every deployment also carries the brand's split tests (B8.1a, D151, `app.engines.split`): their
links, their chooser pages and the counting script on their versions, so publishing or taking down
one page never breaks a running test.
"""

import json
import re

from app.engines import split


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
) -> dict[str, bytes]:
    """The deployment's files: each page by its key, the tests' chooser pages, and the config
    that serves `/<key>` and the tests' links."""
    pages, choosers, rewrites = split.apply(pages, tests or [], events_url)
    out = {f"{page_path(key)}.html": html.encode("utf-8") for key, html in pages.items()}
    out.update({path: html.encode("utf-8") for path, html in choosers.items()})
    config: dict[str, object] = {"cleanUrls": True}
    if rewrites:
        config["rewrites"] = rewrites
    out["vercel.json"] = json.dumps(config).encode("utf-8")
    return out
