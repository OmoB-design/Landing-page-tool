"""Split tests (B8.1a, D151): the engine that puts a brand's tests on its Vercel site, the scripts
it writes (run in Node against a fake page), and the deployment that carries them."""

import hashlib
import json
import shutil
import subprocess
import uuid
from collections.abc import Iterator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from app import publishing, split_tests
from app.config import get_settings
from app.db import transaction
from app.engines import split
from app.jobs.kinds import publish_vercel
from app.providers import storage
from app.providers.vercel import VercelClient
from app.publish import site
from tests.conftest import DbUser, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)
from tests.test_desk import post
from tests.test_publish import FakeVercel, connect, publishing_state, run_publish

TEST_ID = "6f1c2c5e-1111-4222-8333-944455556666"
RUNNING = split.SiteTest(
    id=TEST_ID,
    path="bre-t1",
    mode="split",
    versions=(("a", "BRE-12"), ("b", "BRE-14")),
    store_hosts=("brez.com",),
)
PAGE = "<html><body><h1>Hi</h1><a href='https://brez.com/products/x'>Buy</a></body></html>"


def test_a_test_has_a_link_and_a_name_no_page_can_have() -> None:
    assert split.link_path("BRE", 1) == "bre-t1" and split.split_key("bre", 12) == "BRE-T12"
    assert split.store_hosts(
        ["https://www.brez.com/", "brez.com/products/x", None, "https://shop.brez.com/a"]
    ) == ("brez.com", "shop.brez.com")


def test_a_running_test_gets_its_link_a_chooser_and_counting_on_its_versions() -> None:
    pages = {"BRE-12": PAGE, "BRE-14": PAGE, "BRE-3": PAGE}
    out, choosers, rewrites = split.apply(pages, [RUNNING], "https://worker.example/")
    assert TEST_ID in out["BRE-12"] and TEST_ID in out["BRE-14"]
    assert out["BRE-3"] == PAGE  # not in the test: untouched
    assert out["BRE-12"].index("<script>") < out["BRE-12"].index("</body>")
    assert set(choosers) == {"_lp/bre-t1.html"}
    assert rewrites == [
        {
            "source": "/bre-t1",
            "has": [{"type": "cookie", "key": "lp_bre-t1", "value": "a"}],
            "destination": "/bre-12",
        },
        {
            "source": "/bre-t1",
            "has": [{"type": "cookie", "key": "lp_bre-t1", "value": "b"}],
            "destination": "/bre-14",
        },
        {"source": "/bre-t1", "destination": "/_lp/bre-t1"},  # no cookie yet: the chooser
        {"source": "/_lp/e", "destination": "https://worker.example/t"},
    ]


def test_an_ended_test_sends_its_link_to_the_winner_and_counts_nothing() -> None:
    ended = split.SiteTest(TEST_ID, "bre-t1", "winner", (("b", "BRE-14"),))
    out, choosers, rewrites = split.apply({"BRE-14": PAGE}, [ended], "https://worker.example")
    assert out == {"BRE-14": PAGE} and choosers == {}
    assert rewrites == [{"source": "/bre-t1", "destination": "/bre-14"}]


def test_versions_that_arent_live_are_left_out() -> None:
    _, choosers, rewrites = split.apply({"BRE-14": PAGE}, [RUNNING], None)
    assert [r.get("destination") for r in rewrites] == ["/bre-14", "/_lp/bre-t1"]
    assert '"a"' not in choosers["_lp/bre-t1.html"].split("L=")[1].split(",P=")[0]
    gone = split.SiteTest(TEST_ID, "bre-t1", "winner", (("a", "BRE-12"),))
    assert split.apply({"BRE-14": PAGE}, [gone], None) == ({"BRE-14": PAGE}, {}, [])


def test_the_site_carries_the_tests_in_its_files_and_config() -> None:
    files = site.files({"BRE-12": PAGE, "BRE-14": PAGE}, [RUNNING], "https://worker.example")
    assert set(files) == {"bre-12.html", "bre-14.html", "_lp/bre-t1.html", "vercel.json"}
    config = json.loads(files["vercel.json"])
    assert config["cleanUrls"] is True and len(config["rewrites"]) == 4
    assert json.loads(site.files({"BRE-12": PAGE})["vercel.json"]) == {"cleanUrls": True}


def test_no_value_can_close_the_script() -> None:
    sly = split.SiteTest("</script><b>", "bre-t1", "split", (("a", "BRE-12"),), ("x</script>",))
    assert "</script><b>" not in split.tracker_script(sly, "a")
    assert split.tracker_script(sly, "a").count("</script>") == 1


# ── the scripts, in Node against a fake page ────────────────────────────────────

NODE = shutil.which("node")
HARNESS = r"""
const page = JSON.parse(process.argv[1]);
let jar = Object.assign({}, page.cookies);
const sent = [], went = [], handlers = [];
const links = page.links.map((href) => ({ href, closest() { return this; } }));
global.document = {
  get cookie() { return Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '); },
  set cookie(text) {
    if (page.blockCookies) return;
    const [pair] = text.split(';'); const at = pair.indexOf('=');
    jar[pair.slice(0, at)] = pair.slice(at + 1);
  },
  querySelectorAll() { return links; },
  addEventListener(type, fn) { handlers.push(fn); },
};
const url = new URL(page.url);
global.location = {
  search: url.search, hash: url.hash, href: url.href, hostname: url.hostname,
  replace(to) { went.push(to); },
};
Object.defineProperty(global, 'navigator', {
  value: { sendBeacon(to, body) { sent.push([to, JSON.parse(body)]); return true; } },
});
new Function(page.script)();
for (const i of page.clicks) handlers.forEach((fn) => fn({ target: links[i] }));
console.log(JSON.stringify({ sent, went, cookies: jar, links: links.map((l) => l.href) }));
"""


def run_js(script: str, **page: Any) -> dict[str, Any]:
    assert NODE is not None
    page.setdefault("cookies", {})
    page.setdefault("links", [])
    page.setdefault("clicks", [])
    page.setdefault("url", "https://lp-bre.vercel.app/bre-t1")
    body = script.removeprefix("<script>").removesuffix("</script>")
    done = subprocess.run(
        [NODE, "-e", HARNESS, json.dumps({**page, "script": body})],
        capture_output=True,
        text=True,
        check=True,
        timeout=20,
    )
    result: dict[str, Any] = json.loads(done.stdout)
    return result


def chooser_script() -> str:
    html = split.chooser_html(RUNNING)
    return html.split("<script>")[1].split("</script>")[0]


needs_node = pytest.mark.skipif(NODE is None, reason="Node isn't installed")


@needs_node
def test_the_chooser_keeps_a_new_visitor_on_one_version_at_the_same_address() -> None:
    url = "https://lp-bre.vercel.app/bre-t1?utm_source=meta&fbclid=abc"
    seen = run_js(chooser_script(), url=url)
    letter = seen["cookies"]["lp_bre-t1"]
    assert letter in ("a", "b")
    assert seen["sent"] == [["/_lp/e", {"t": TEST_ID, "v": letter, "e": "visit"}]]
    assert seen["went"] == [url]  # reloads at the test's link: the rewrite now serves the version


@needs_node
def test_without_cookies_the_visitor_goes_to_a_version_uncounted() -> None:
    seen = run_js(
        chooser_script(), blockCookies=True, url="https://lp-bre.vercel.app/bre-t1?gclid=1"
    )
    assert seen["sent"] == []
    assert seen["went"][0] in ("/bre-12?gclid=1", "/bre-14?gclid=1")


@needs_node
def test_a_visitor_with_a_version_already_goes_straight_to_it() -> None:
    seen = run_js(chooser_script(), cookies={"lp_bre-t1": "b"})
    assert seen["went"] == ["/bre-14"] and seen["sent"] == []


@needs_node
def test_a_version_counts_its_own_visitors_and_tags_the_buy_links() -> None:
    script = split.tracker_script(RUNNING, "b")
    links = [
        "https://www.brez.com/products/x",
        "https://brez.com/discount/TEN?redirect=%2Fproducts%2Fx",
        "https://instagram.com/brez",
    ]
    url = "https://lp-bre.vercel.app/bre-t1?utm_source=meta&utm_content=ad7&fbclid=abc"
    seen = run_js(script, url=url, cookies={"lp_bre-t1": "b"}, links=links, clicks=[0, 1, 2])
    assert seen["sent"] == [
        ["/_lp/e", {"t": TEST_ID, "v": "b", "e": "view"}],
        ["/_lp/e", {"t": TEST_ID, "v": "b", "e": "click"}],  # once, however many clicks
    ]
    assert seen["cookies"]["lp_bre-t1_c"] == "1"
    product, discount, social = seen["links"]
    assert product == (
        "https://www.brez.com/products/x?utm_source=meta&utm_content=ad7&fbclid=abc"
        "&ref=bre-t1-b&lp_v=bre-t1-b"
    )
    assert discount.startswith("https://brez.com/discount/TEN?redirect=")
    assert "%2Fproducts%2Fx%3Futm_source%3Dmeta" in discount and "lp_v%3Dbre-t1-b" in discount
    assert social == "https://instagram.com/brez"  # not the store


@needs_node
def test_utm_content_names_the_version_only_when_the_ad_set_none() -> None:
    script = split.tracker_script(RUNNING, "a")
    seen = run_js(script, cookies={"lp_bre-t1": "a"}, links=["https://brez.com/p"])
    tagged = "https://brez.com/p?utm_content=bre-t1-a&ref=bre-t1-a&lp_v=bre-t1-a"
    assert seen["links"] == [tagged]


@needs_node
def test_a_version_opened_directly_counts_nothing() -> None:
    script = split.tracker_script(RUNNING, "a")
    direct = run_js(script, url="https://lp-bre.vercel.app/bre-12", links=["https://brez.com/p"])
    assert direct["sent"] == [] and direct["links"] == ["https://brez.com/p"]
    other = run_js(script, cookies={"lp_bre-t1": "b"}, clicks=[])
    assert other["sent"] == []  # the visitor's version is b


# ── through the API, the job and a fake Vercel ──────────────────────────────────


@pytest.fixture
def vercel(monkeypatch: pytest.MonkeyPatch) -> FakeVercel:
    """Vercel on a fake transport; every address answers as the job wants."""
    fake = FakeVercel()
    monkeypatch.setattr(
        publishing,
        "vercel_client",
        lambda token, team_id: VercelClient(token, team_id, transport=httpx.MockTransport(fake)),
    )
    monkeypatch.setattr(publish_vercel, "_answers", lambda url, want=200: want)
    return fake


def uploaded(fake: FakeVercel, deployment: dict[str, Any]) -> dict[str, bytes]:
    """A deployment's files with their contents (the fake keeps uploads by their SHA-1)."""
    blobs = {
        hashlib.sha1(r.content, usedforsecurity=False).hexdigest(): r.content
        for r in fake.requests
        if r.url.path == "/v2/files"
    }
    return {f["file"]: blobs[f["sha"]] for f in deployment["files"]}


@pytest.fixture
def two_live(
    client: TestClient, user: DbUser, finished: dict[str, Any], vercel: FakeVercel
) -> Iterator[dict[str, Any]]:
    """LUM-1 and its copy LUM-2, both live on the brand's (fake) Vercel site."""
    org = finished["org_id"]
    assert connect(client, user, org).status_code == 200
    with transaction() as conn:
        first = conn.execute(
            "update builds set status = 'approved' where id = %(b)s returning *",
            {"b": finished["id"]},
        ).fetchone()
        assert first is not None
        conn.execute(
            "update brands set url = 'https://www.lume.com' where id = %(b)s",
            {"b": first["brand_id"]},
        )
        second_id = uuid.uuid4()
        path = f"{org}/{second_id}/working.html"
        storage.upload(
            "builds", path, b"<html><body><a href='https://lume.com/p'>Buy</a></body></html>",
            "text/html",
        )  # fmt: skip
        conn.execute(
            """
            insert into builds (id, org_id, brand_id, product_id, template_id, template_version,
                                key, origin, status, title, wizard, working_html_path, report,
                                created_by, parent_build_id, copy_number)
            values (%(id)s, %(o)s, %(b)s, %(p)s, %(t)s, %(v)s, 'LUM-2', 'owned', 'approved',
                    'Copy 1', '{}', %(path)s, '{}', %(u)s, %(parent)s, 1)
            """,
            {
                "id": second_id, "o": org, "b": first["brand_id"], "p": first["product_id"],
                "t": first["template_id"], "v": first["template_version"], "path": path,
                "u": user.id, "parent": first["id"],
            },
        )  # fmt: skip
    second = {"id": str(second_id), "org_id": org}
    for build in (finished, second):
        state = publishing_state(client, user, build)
        started = post(client, user, build, "publish", base_version=state["page_version"],
                       destination="vercel")  # fmt: skip
        assert started.status_code == 200, started.text
        vercel.polls = 0
        assert run_publish()["status"] == "succeeded"
    yield {"org": org, "first": finished["id"], "second": str(second_id)}
    with transaction() as conn:
        rows = conn.execute(
            "select details from publications where org_id = %(o)s and status = 'succeeded'",
            {"o": org},
        ).fetchall()
    storage.remove("builds", [r["details"]["html_path"] for r in rows] + [path])


def beacon(
    client: TestClient, test_id: str, letter: str, event: str, agent: str = "Mozilla/5.0"
) -> Any:  # the test client's response
    return client.post(
        "/t",
        content=json.dumps({"t": test_id, "v": letter, "e": event}),
        headers={"content-type": "text/plain;charset=UTF-8", "user-agent": agent},
    )


@needs_db
def test_a_split_test_starts_counts_guards_its_pages_and_ends_on_the_winner(
    client: TestClient,
    user: DbUser,
    two_live: dict[str, Any],
    vercel: FakeVercel,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, first, second = two_live["org"], two_live["first"], two_live["second"]
    auth = bearer(user)

    # Without the worker's public address, nothing can start.
    monkeypatch.setattr(get_settings(), "lp_public_api_url", "")
    offered = client.get(f"/builds/{first}/split-candidates", params={"org_id": org},
                         headers=auth)  # fmt: skip
    assert offered.status_code == 200, offered.text
    assert offered.json()["reason"] == split_tests.NO_ADDRESS
    assert [p["key"] for p in offered.json()["others"]] == ["LUM-2"]
    assert offered.json()["others"][0]["family"] is True  # its copy

    monkeypatch.setattr(get_settings(), "lp_public_api_url", "https://worker.example")
    assert client.get(f"/builds/{first}/split-candidates", params={"org_id": org},
                      headers=auth).json()["reason"] is None  # fmt: skip
    one = client.post("/split-tests", json={"org_id": org, "build_ids": [first]}, headers=auth)
    assert one.status_code == 422  # a test needs two pages
    started = client.post(
        "/split-tests", json={"org_id": org, "build_ids": [first, second]}, headers=auth
    )
    assert started.status_code == 201, started.text
    test_id = started.json()["test_id"]
    again = client.post(
        "/split-tests", json={"org_id": org, "build_ids": [second, first]}, headers=auth
    )
    assert again.status_code == 422 and "is already in the split test LUM-T1" in again.text

    vercel.polls = 0
    assert run_publish("split_test_deploy")["status"] == "succeeded"
    files = uploaded(vercel, vercel.deployed[-1])
    assert set(files) == {"lum-1.html", "lum-2.html", "_lp/lum-t1.html", "vercel.json"}
    config = json.loads(files["vercel.json"])
    assert config["rewrites"][-1] == {"source": "/_lp/e", "destination": "https://worker.example/t"}
    assert test_id.encode() in files["lum-2.html"] and b'"lume.com"' in files["lum-2.html"]

    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["key"] == "LUM-T1" and state["name"] == "LUM-1 vs LUM-2"
    assert state["status"] == "running" and state["url"] == "https://lp-lum.vercel.app/lum-t1"
    assert [v["key"] for v in state["versions"]] == ["LUM-1", "LUM-2"]

    # Counts: visitors, views and clickers per version; bots and junk count nothing.
    for letter, event in [("a", "visit"), ("a", "view"), ("a", "view"), ("b", "visit"),
                          ("b", "view"), ("b", "click")]:  # fmt: skip
        assert beacon(client, test_id, letter, event).status_code == 204
    assert beacon(client, test_id, "a", "visit", agent="Googlebot/2.1").status_code == 204
    assert beacon(client, test_id, "e", "visit").status_code == 204
    assert beacon(client, str(uuid.uuid4()), "a", "visit").status_code == 204
    assert client.post("/t", content=b"nonsense").status_code == 204
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    counts = {v["letter"]: (v["visitors"], v["views"], v["clickers"]) for v in state["versions"]}
    assert counts == {"a": (1, 2, 0), "b": (1, 1, 1)}

    # A page in a running test can't be taken down; another org can't see the test.
    down = post(client, user, {"id": first, "org_id": org}, "unpublish", destination="vercel")
    assert down.status_code == 422 and "split test LUM-T1" in down.text

    # Publishing another page of the brand keeps the test on the site.
    vercel.polls = 0
    republish = post(client, user, {"id": second, "org_id": org}, "publish",
                     base_version=publishing_state(client, user, {"id": second, "org_id": org})[
                         "page_version"], destination="vercel")  # fmt: skip
    assert republish.status_code == 200, republish.text
    assert run_publish()["status"] == "succeeded"
    assert "_lp/lum-t1.html" in {f["file"] for f in vercel.deployed[-1]["files"]}

    # Ending: the link sends everyone to B; counting stops.
    ended = client.post(f"/split-tests/{test_id}/end", json={"org_id": org, "winner": "b"},
                        headers=auth)  # fmt: skip
    assert ended.status_code == 200 and ended.json()["status"] == "ending"
    vercel.polls = 0
    assert run_publish("split_test_deploy")["status"] == "succeeded"
    files = uploaded(vercel, vercel.deployed[-1])
    assert "_lp/lum-t1.html" not in files and test_id.encode() not in files["lum-2.html"]
    assert json.loads(files["vercel.json"])["rewrites"] == [
        {"source": "/lum-t1", "destination": "/lum-2"}
    ]
    assert beacon(client, test_id, "a", "visit").status_code == 204
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["status"] == "ended" and state["winner_letter"] == "b"
    assert state["versions"][0]["visitors"] == 1  # nothing counted after the end
    assert post(client, user, {"id": first, "org_id": org}, "unpublish",
                destination="vercel").status_code == 200  # fmt: skip


@needs_db
def test_a_test_that_cant_deploy_fails_and_can_be_deleted(
    client: TestClient,
    user: DbUser,
    two_live: dict[str, Any],
    vercel: FakeVercel,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    org = two_live["org"]
    auth = bearer(user)
    monkeypatch.setattr(get_settings(), "lp_public_api_url", "https://worker.example")
    started = client.post(
        "/split-tests",
        json={"org_id": org, "build_ids": [two_live["second"], two_live["first"]]},
        headers=auth,
    )
    test_id = started.json()["test_id"]
    monkeypatch.setattr(get_settings(), "lp_public_api_url", "")  # gone before the job runs
    assert run_publish("split_test_deploy")["status"] == "failed"
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["status"] == "failed" and state["error"] == split_tests.NO_ADDRESS
    gone = client.delete(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth)
    assert gone.status_code == 204
    missing = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth)
    assert missing.status_code == 404


@needs_db
def test_a_running_test_says_whos_ahead_and_shows_in_the_lists(
    client: TestClient,
    user: DbUser,
    two_live: dict[str, Any],
    vercel: FakeVercel,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    org, first, second = two_live["org"], two_live["first"], two_live["second"]
    auth = bearer(user)
    monkeypatch.setattr(get_settings(), "lp_public_api_url", "https://worker.example")
    test_id = client.post(
        "/split-tests", json={"org_id": org, "build_ids": [first, second]}, headers=auth
    ).json()["test_id"]
    vercel.polls = 0
    assert run_publish("split_test_deploy")["status"] == "succeeded"

    # Too early: nothing yet.
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["verdict"]["kind"] == "too_early" and state["verdict"]["need_visitors"] == 100
    assert all(v["chance_best"] is None for v in state["versions"])
    tagged = client.get("/page-tests", params={"org_id": org}, headers=auth).json()
    assert {(t["build_id"], t["key"]) for t in tagged} == {(first, "LUM-T1"), (second, "LUM-T1")}

    # Enough visitors and clicks: B (6%) is ahead of A (4%).
    with transaction() as conn:
        for letter, visitors, clickers in [("a", 500, 20), ("b", 500, 30)]:
            conn.execute(
                """
                insert into split_test_days (test_id, org_id, letter, day, visitors, views,
                                             clickers)
                values (%(t)s, %(o)s, %(l)s, current_date - 1, %(v)s, %(v)s, %(c)s)
                """,
                {"t": test_id, "o": org, "l": letter, "v": visitors, "c": clickers},
            )
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["verdict"]["kind"] in ("ahead", "winning") and state["verdict"]["letter"] == "b"
    chances = {v["letter"]: v["chance_best"] for v in state["versions"]}
    assert chances["b"] > 0.8 and abs(chances["a"] + chances["b"] - 1) < 1e-9

    listed = client.get("/split-tests", params={"org_id": org}, headers=auth).json()["tests"]
    assert len(listed) == 1 and listed[0]["key"] == "LUM-T1"
    assert listed[0]["pages"] == ["LUM-1", "LUM-2"] and listed[0]["visitors"] == 1000
    assert listed[0]["verdict"]["letter"] == "b"

    # Ended: off the pages' tags; the list keeps it, with its winner and no verdict.
    client.post(f"/split-tests/{test_id}/end", json={"org_id": org, "winner": "b"}, headers=auth)
    vercel.polls = 0
    assert run_publish("split_test_deploy")["status"] == "succeeded"
    assert client.get("/page-tests", params={"org_id": org}, headers=auth).json() == []
    ended = client.get("/split-tests", params={"org_id": org}, headers=auth).json()["tests"][0]
    assert ended["status"] == "ended" and ended["winner_letter"] == "b" and ended["verdict"] is None


# ── purchases (B8.2, D153) ────────────────────────────────────────────────────


class FakeOrders:
    """Enough of a Shopify store for the purchases check."""

    def __init__(self, orders: list[dict[str, Any]], development: bool = False) -> None:
        self.orders = orders
        self.development = development
        self.since: list[Any] = []

    def is_development_store(self) -> bool:
        return self.development

    def recent_orders(self, since: Any, max_pages: int = 20) -> tuple[list[dict[str, Any]], bool]:
        self.since.append(since)
        return self.orders, False

    def close(self) -> None:
        pass


def shop_order(
    n: int,
    amount: str,
    *,
    ref: str | None = None,
    landing: str | None = None,
    ready: bool = True,
    test: bool = False,
    cancelled: bool = False,
    visited: Any = None,
) -> dict[str, Any]:
    from datetime import UTC, datetime, timedelta

    at = visited or datetime.now(UTC) - timedelta(minutes=10)
    return {
        "id": f"gid://shopify/Order/{n}", "name": f"#{1000 + n}",
        "createdAt": (datetime.now(UTC) - timedelta(minutes=5)).isoformat(),
        "test": test, "cancelledAt": "2026-12-01T00:00:00Z" if cancelled else None,
        "totalPriceSet": {"shopMoney": {"amount": amount, "currencyCode": "USD"}},
        "customerJourneySummary": {
            "ready": ready,
            "firstVisit": None,
            "lastVisit": {
                "occurredAt": at.isoformat(), "landingPage": landing, "referralCode": ref,
                "utmParameters": None,
            },
        },
    }  # fmt: skip


@needs_db
def test_purchases_are_traced_to_versions_and_judge_the_test_from_ten_orders(
    client: TestClient,
    user: DbUser,
    finished: dict[str, Any],
    two_live: dict[str, Any],
    vercel: FakeVercel,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from datetime import UTC, datetime, timedelta

    from app.providers import shopify
    from app.providers.shopify import Token
    from tests.test_shopify import connect as connect_store

    org, first, second = two_live["org"], two_live["first"], two_live["second"]
    auth = bearer(user)
    monkeypatch.setattr(get_settings(), "lp_public_api_url", "https://worker.example")
    test_id = client.post(
        "/split-tests", json={"org_id": org, "build_ids": [first, second]}, headers=auth
    ).json()["test_id"]
    vercel.polls = 0
    assert run_publish("split_test_deploy")["status"] == "succeeded"
    with transaction() as conn:  # started an hour ago, so the orders below fall in its time
        conn.execute(
            "update split_tests set started_at = now() - interval '1 hour' where id = %(t)s",
            {"t": test_id},
        )

    def check() -> dict[str, Any]:
        started = client.post(f"/split-tests/{test_id}/orders", json={"org_id": org}, headers=auth)
        assert started.status_code == 202, started.text
        run_publish("split_test_orders")
        got: dict[str, Any] = client.get(
            f"/split-tests/{test_id}", params={"org_id": org}, headers=auth
        ).json()
        return got

    # No store connected: it says how to count purchases.
    state = check()
    assert state["purchases"]["counting"] is False
    assert "Connect the brand's Shopify store" in state["purchases"]["reason"]

    # A store whose app can't read orders.
    monkeypatch.setattr(
        publishing,
        "shopify_token",
        lambda shop, cid, secret: Token("t", "write_content,write_files"),
    )
    assert connect_store(client, user, finished).status_code == 200
    monkeypatch.setattr(shopify, "get_token", lambda shop, cid, secret: Token("t", "write_content"))
    state = check()
    assert state["purchases"]["counting"] is False and "read_orders" in state["purchases"]["reason"]

    # The app has read_orders but Shopify hasn't cleared it for protected customer data: the
    # screen says what to do, in plain steps.
    class NotCleared(FakeOrders):
        def recent_orders(
            self, since: Any, max_pages: int = 20
        ) -> tuple[list[dict[str, Any]], bool]:
            raise shopify.ShopifyError(
                "Shopify returned This app is not approved to access the Order object. "
                "See https://shopify.dev/docs/apps/launch/protected-customer-data for more details."
            )

    monkeypatch.setattr(shopify, "get_token", lambda shop, cid, secret: Token("t", "read_orders"))
    monkeypatch.setattr(shopify, "ShopifyClient", lambda shop, token: NotCleared([]))
    state = check()
    assert state["purchases"]["counting"] is False
    assert "Protected customer data" in state["purchases"]["reason"]

    # Orders: two traced (by ref, by lp_v in a discount link), one Shopify hasn't traced yet, and
    # ones that don't count (a test order on a real store, a cancelled one, no tag, another
    # test's tag, a visit before the test).
    before = datetime.now(UTC) - timedelta(days=2)
    orders = [
        shop_order(1, "40.00", ref="lum-t1-b"),
        shop_order(2, "25.50", landing="https://lume.com/discount/TEN?redirect=%2Fp%3Flp_v%3Dlum-t1-a"),
        shop_order(3, "30.00", ref="lum-t1-b", ready=False),
        shop_order(4, "30.00", ref="lum-t1-b", test=True),
        shop_order(5, "30.00", ref="lum-t1-a", cancelled=True),
        shop_order(6, "30.00", landing="https://lume.com/"),
        shop_order(7, "30.00", ref="lum-t9-a"),
        shop_order(8, "30.00", ref="lum-t1-a", visited=before),
    ]  # fmt: skip
    fake = FakeOrders(orders)
    monkeypatch.setattr(shopify, "get_token", lambda shop, cid, secret: Token("t", "read_orders"))
    monkeypatch.setattr(shopify, "ShopifyClient", lambda shop, token: fake)
    state = check()
    assert state["purchases"]["counting"] is True and state["purchases"]["reason"] is None
    assert state["purchases"]["pending"] == 1 and state["purchases"]["currency"] == "USD"
    sold = {v["letter"]: (v["orders"], v["revenue"]) for v in state["versions"]}
    assert sold == {"a": (1, 25.5), "b": (1, 40.0)}
    assert sum(d["orders"] for d in state["days"]) == 2
    assert state["verdict"]["basis"] == "clicks"  # fewer than 10 orders

    # A second check counts nothing twice; it reads from a little before the last check.
    state = check()
    assert {v["letter"]: v["orders"] for v in state["versions"]} == {"a": 1, "b": 1}
    assert fake.since[-1] < fake.since[0] + timedelta(days=1)

    # Ten orders and 100 visitors a version: judged on purchases, B ahead.
    with transaction() as conn:
        for letter, visitors in (("a", 300), ("b", 300)):
            conn.execute(
                """
                insert into split_test_days (test_id, org_id, letter, day, visitors, views,
                                             clickers)
                values (%(t)s, %(o)s, %(l)s, current_date, %(v)s, %(v)s, 0)
                on conflict (test_id, letter, day) do update set visitors = excluded.visitors
                """,
                {"t": test_id, "o": org, "l": letter, "v": visitors},
            )
        for n in range(20, 32):
            conn.execute(
                """
                insert into split_test_orders (test_id, org_id, letter, order_id, order_name,
                                               amount, currency, ordered_at, traced_by)
                values (%(t)s, %(o)s, 'b', %(id)s, '#x', 10, 'USD', now(), 'ref')
                """,
                {"t": test_id, "o": org, "id": f"gid://shopify/Order/{n}"},
            )
    state = client.get(f"/split-tests/{test_id}", params={"org_id": org}, headers=auth).json()
    assert state["verdict"]["basis"] == "purchases" and state["verdict"]["letter"] == "b"
    listed = client.get("/split-tests", params={"org_id": org}, headers=auth).json()["tests"][0]
    assert listed["orders"] == 14
