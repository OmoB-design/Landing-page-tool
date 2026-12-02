"""Split tests on a brand's Vercel site (B8.1a, D151). Pure: tests in, files and routing out.

A test has a link of its own on the brand's site (`/bre-t1`) and two to four versions, each a live
page of the brand (`/bre-12`, `/bre-14`). The site carries, for every test:

- **While it runs** (`split`): a small chooser page at `/_lp/bre-t1` that picks a version at
  random, keeps it in a cookie (`lp_bre-t1=a`, 90 days) and reloads; rewrites that serve the
  visitor's version at the test's own link when the cookie is there (Vercel checks files before
  rewrites, so the link itself has no file); and, on each version page, a script that counts a
  view and the visitor's first click to the store, and tags the store links with the version
  (`lp_v`, `utm_content` when the ad set none) and the visitor's own ad codes.
- **Once it has ended** (`winner`): one rewrite that serves the winner at the test's link, so ads
  pointing at it keep working. No chooser, no counting.

Counts go to `/_lp/e` on the brand's own site, which Vercel forwards to the worker's `POST /t`, so
the browser sends them to the page's own address (fewer are dropped by blockers). Only visitors who
came through the test's link are counted: the script counts nothing when the visitor's cookie for
the test isn't its own version (someone who opened `/bre-12` directly).
"""

import json
import re
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import urlparse

LETTERS = ("a", "b", "c", "d")
COOKIE_DAYS = 90
EVENTS_PATH = "/_lp/e"
CHOOSER_DIR = "_lp"

# The visitor's own ad codes, carried onto the store links so the store's reports (Shopify, Triple
# Whale) can tell versions apart before LP reads orders itself (B8.2).
AD_CODES = (
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "utm_id",
    "fbclid",
    "gclid",
    "gbraid",
    "wbraid",
    "ttclid",
    "msclkid",
)


@dataclass(frozen=True)
class SiteTest:
    """A test as the brand's site carries it."""

    id: str
    path: str  # `bre-t1`
    mode: Literal["split", "winner"]
    # (letter, page key) in letter order; for `winner`, the winner's alone.
    versions: tuple[tuple[str, str], ...]
    store_hosts: tuple[str, ...] = field(default=())

    @property
    def cookie(self) -> str:
        return f"lp_{self.path}"


def link_path(prefix: str, number: int) -> str:
    """`BRE`, 1 → `bre-t1`; never a page's path (those end in a number after the dash)."""
    return f"{re.sub(r'[^a-z0-9-]+', '-', prefix.lower()).strip('-')}-t{number}"


def split_key(prefix: str, number: int) -> str:
    """`BRE`, 1 → `BRE-T1`, the test's name in the app."""
    return f"{prefix.upper()}-T{number}"


def store_hosts(urls: list[str | None]) -> tuple[str, ...]:
    """The hosts that count as the store (the brand's site, its products' pages), without
    `www.`; links to them are the buy links."""
    hosts: list[str] = []
    for url in urls:
        if not url:
            continue
        host = (urlparse(url if "//" in url else f"https://{url}").hostname or "").lower()
        host = host.removeprefix("www.")
        if host and host not in hosts:
            hosts.append(host)
    return tuple(hosts)


def _js(value: object) -> str:
    """A value for an inline script: JSON, with `<`, `>` and `&` escaped so no string can close
    the script tag."""
    return (
        json.dumps(value, separators=(",", ":"))
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
    )


_COOKIE_GET = (
    "function get(n){var m=document.cookie.match(new RegExp('(?:^|; )'+"
    "n.replace(/[-.]/g,'\\\\$&')+'=([^;]*)'));return m?m[1]:null}"
)
_SEND = (
    "function send(e,v){var b=JSON.stringify({t:T,v:v,e:e});try{if(navigator.sendBeacon&&"
    "navigator.sendBeacon(E,b))return}catch(_){}try{fetch(E,{method:'POST',body:b,"
    "keepalive:true,credentials:'omit'})}catch(_){}}"
)


def chooser_html(test: SiteTest) -> str:
    """The page at `/_lp/<path>`, served at the test's link to a visitor without a version yet:
    picks one at random (an even split), keeps it in a cookie, counts the visitor and reloads, so
    the rewrite serves the version at the same address (its query, e.g. utm and gclid, kept). If
    the cookie doesn't stick (blocked), the visitor goes to the version's own address and isn't
    counted; if the visitor already has one (the rewrite didn't apply), straight there."""
    letters = [letter for letter, _ in test.versions]
    paths = {letter: f"/{page_path(key)}" for letter, key in test.versions}
    first = paths[letters[0]]
    script = (
        "(function(){"
        f"var T={_js(test.id)},K={_js(test.cookie)},L={_js(letters)},P={_js(paths)},"
        f"E={_js(EVENTS_PATH)},D={COOKIE_DAYS * 86400};"
        f"{_COOKIE_GET}{_SEND}"
        "var s=location.search+location.hash,had=get(K);"
        "if(had&&P[had]){location.replace(P[had]+s);return}"
        "var v=L[Math.floor(Math.random()*L.length)];"
        "document.cookie=K+'='+v+'; path=/; max-age='+D+'; SameSite=Lax';"
        "if(get(K)===v){send('visit',v);location.replace(location.href)}"
        "else location.replace(P[v]+s);"
        "})();"
    )
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="robots" content="noindex"><title></title>'
        f"<script>{script}</script>"
        f'<noscript><meta http-equiv="refresh" content="0;url={first}"></noscript>'
        "</head><body></body></html>"
    )


def tracker_script(test: SiteTest, letter: str) -> str:
    """The script on a version page while its test runs: counts a view, and the visitor's first
    click to the store; tags the store links (Shopify discount links inside their `redirect`).
    Silent for visitors who didn't come through the test's link."""
    tag = f"{test.path}-{letter}"
    return (
        "<script>(function(){"
        f"var T={_js(test.id)},K={_js(test.cookie)},V={_js(letter)},G={_js(tag)},"
        f"H={_js(list(test.store_hosts))},A={_js(list(AD_CODES))},E={_js(EVENTS_PATH)},"
        f"D={COOKIE_DAYS * 86400};"
        f"{_COOKIE_GET}{_SEND}"
        "if(get(K)!==V)return;"
        "send('view',V);"
        "var q=new URLSearchParams(location.search),"
        "me=location.hostname.replace(/^www\\./,'');"
        "function store(u){var h=u.hostname.replace(/^www\\./,'');"
        "return H.length?H.indexOf(h)>-1:(h!==me&&/^https?:$/.test(u.protocol))}"
        "function mark(t){A.forEach(function(k){var x=q.get(k);"
        "if(x&&!t.searchParams.has(k))t.searchParams.set(k,x)});"
        "if(!t.searchParams.has('utm_content'))t.searchParams.set('utm_content',G);"
        "if(!t.searchParams.has('ref'))t.searchParams.set('ref',G);"
        "t.searchParams.set('lp_v',G)}"
        "function tag(a){var u;try{u=new URL(a.href)}catch(_){return}"
        "if(!store(u))return;"
        "var r=u.pathname.indexOf('/discount/')===0?u.searchParams.get('redirect'):null;"
        "if(r){var t;try{t=new URL(r,u.origin)}catch(_){return}mark(t);"
        "u.searchParams.set('redirect',t.origin===u.origin?t.pathname+t.search+t.hash:t.href)}"
        "else mark(u);"
        "a.href=u.href}"
        "var links=document.querySelectorAll('a[href]');"
        "for(var i=0;i<links.length;i++)tag(links[i]);"
        "document.addEventListener('click',function(ev){"
        "var a=ev.target&&ev.target.closest?ev.target.closest('a[href]'):null;if(!a)return;"
        "var u;try{u=new URL(a.href)}catch(_){return}"
        "if(!store(u)||get(K+'_c'))return;"
        "document.cookie=K+'_c=1; path=/; max-age='+D+'; SameSite=Lax';send('click',V)},true);"
        "})();</script>"
    )


def with_tracker(html: str, test: SiteTest, letter: str) -> str:
    """The page with the version's script, just before `</body>` (at the end if it has none)."""
    script = tracker_script(test, letter)
    at = html.lower().rfind("</body>")
    return html + script if at < 0 else html[:at] + script + html[at:]


def page_path(build_key: str) -> str:
    """`BRE-12` → `bre-12` (as `app.publish.site`, kept here so the engine stands alone)."""
    return re.sub(r"[^a-z0-9-]+", "-", build_key.lower()).strip("-")


def apply(
    pages: dict[str, str], tests: list[SiteTest], events_url: str | None
) -> tuple[dict[str, str], dict[str, str], list[dict[str, object]]]:
    """The site's tests applied to its pages (by build key): the pages with their trackers, the
    chooser pages to add (by file path), and the rewrites. A version that isn't live is left out
    of its test; a test with none live, or whose winner isn't live, gets no link."""
    out = dict(pages)
    choosers: dict[str, str] = {}
    rewrites: list[dict[str, object]] = []
    counting = False
    for test in tests:
        live = tuple((letter, key) for letter, key in test.versions if key in pages)
        if not live:
            continue
        source = f"/{test.path}"
        if test.mode == "winner":
            rewrites.append({"source": source, "destination": f"/{page_path(live[0][1])}"})
            continue
        running = SiteTest(test.id, test.path, "split", live, test.store_hosts)
        for letter, key in live:
            out[key] = with_tracker(out[key], running, letter)
            rewrites.append({
                "source": source,
                "has": [{"type": "cookie", "key": running.cookie, "value": letter}],
                "destination": f"/{page_path(key)}",
            })  # fmt: skip
        choosers[f"{CHOOSER_DIR}/{test.path}.html"] = chooser_html(running)
        rewrites.append({"source": source, "destination": f"/{CHOOSER_DIR}/{test.path}"})
        counting = True
    if counting and events_url:
        rewrites.append({"source": EVENTS_PATH, "destination": f"{events_url.rstrip('/')}/t"})
    return out, choosers, rewrites
