"""Split tests (B8.1a, D151): start a test of two to four live pages of a brand, count its
visitors, end it by sending everyone to the winner.

A test lives on the brand's Vercel site (`app.engines.split` writes it there). Starting and ending
each queue a `split_test_deploy` job that deploys the site again; every other deployment of the
brand (a publish, an unpublish) carries the brand's tests too (`site_tests`), so they're never
lost. The counts arrive through `POST /t` (`count`), one row of totals per version and day.

While a test is starting, running or ending, its pages can't be unpublished (`active_test_for`).
"""

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from psycopg import errors
from pydantic import BaseModel

from app.config import get_settings
from app.db import read, transaction
from app.engines import split, split_stats
from app.jobs import queue

MAX_VERSIONS = len(split.LETTERS)
ACTIVE = ("starting", "running", "ending")
Event = Literal["visit", "view", "click"]
NO_STORE = "Connect the brand's Shopify store in Settings → Connections to count purchases."
# The start of the note a check leaves when a busy store had more orders than it reads.
BUSY_STORE = "The store has more orders"
# A brand's orders are checked again once its last check is this old (the job loop looks every
# ten minutes; opening a test's screen asks too, B8.2).
ORDERS_EVERY = "9 minutes"
NO_ADDRESS = (
    "Split tests aren't set up on the worker yet: it needs LP_PUBLIC_API_URL (its public "
    "address) to count visits."
)


class SplitTestError(RuntimeError):
    """Something the user asked for that can't be done (the message says why)."""


class SplitTestNotFoundError(SplitTestError):
    pass


# ── what the screens read ─────────────────────────────────────────────────────


class LivePage(BaseModel):
    id: UUID
    key: str
    title: str
    url: str
    # A copy of the page, or the page it was copied from, or another copy of that page (B7.1).
    family: bool = False
    # The test it's in now (starting, running or ending), which keeps it out of a new one.
    in_test: str | None = None


class ActiveTest(BaseModel):
    id: UUID
    key: str
    name: str
    status: str


class SplitCandidates(BaseModel):
    """What Start a split test offers for a page: the brand's other live pages, or why the page
    can't start one."""

    page: LivePage | None
    reason: str | None
    others: list[LivePage]
    active: ActiveTest | None


class VersionState(BaseModel):
    letter: str
    build_id: UUID | None
    key: str
    title: str | None
    url: str | None
    live: bool
    # Published again on Vercel since the test started: its numbers mix the two.
    changed: bool
    visitors: int
    views: int
    clickers: int
    # Its chance to have the best click rate (B8.1b, D152), or the best purchase rate once the
    # test judges on purchases (B8.2, D153); None while it's too early to tell.
    chance_best: float | None = None
    # Orders traced to it in the brand's Shopify store, and their total (B8.2).
    orders: int = 0
    revenue: float = 0.0


class VerdictState(BaseModel):
    """Who's ahead and how sure (D152): too early (and what's still needed), too close, ahead
    or winning (the leader and its chance to be best)."""

    kind: str
    letter: str | None
    chance: float | None
    need_letter: str | None
    need_visitors: int
    need_clicks: int
    # What it judges: store clicks, or purchases once the test has MIN_ORDERS traced orders.
    basis: str = "clicks"


class DayCount(BaseModel):
    day: date
    letter: str
    visitors: int
    views: int
    clickers: int
    orders: int = 0


class PurchasesState(BaseModel):
    """Purchases from the brand's Shopify store (B8.2, D153): counted or why not, when last
    checked, the orders Shopify hasn't traced yet, and the store's currency."""

    counting: bool
    reason: str | None
    checked_at: datetime | None
    pending: int
    currency: str | None


class SplitTestState(BaseModel):
    id: UUID
    key: str
    name: str
    brand_id: UUID
    brand: str
    status: str
    url: str | None
    error: str | None
    winner_letter: str | None
    job_id: UUID | None
    created_at: datetime
    started_at: datetime | None
    ended_at: datetime | None
    versions: list[VersionState]
    days: list[DayCount]
    verdict: VerdictState
    purchases: PurchasesState


class TestRow(BaseModel):
    """A test in the Tests list (B8.1b)."""

    id: UUID
    key: str
    name: str
    brand_id: UUID
    brand: str
    status: str
    winner_letter: str | None
    pages: list[str]
    visitors: int
    orders: int = 0
    created_at: datetime
    started_at: datetime | None
    ended_at: datetime | None
    verdict: VerdictState | None


class TestList(BaseModel):
    tests: list[TestRow]


class PageTest(BaseModel):
    """The test a page is in now (starting, running or ending): its tag in the Pages lists."""

    build_id: UUID
    test_id: UUID
    key: str
    status: str


# ── shared reads ───────────────────────────────────────────────────────────────

LIVE_VERCEL = """
    select * from (
      select distinct on (p.build_id) p.build_id, p.status, p.url, p.created_at as published_at,
             b.key, b.title, b.parent_build_id
      from publications p join builds b on b.id = p.build_id
      where p.org_id = %(o)s and b.brand_id = %(brand)s and b.deleted_at is null
        and p.destination = 'vercel' and p.status in ('succeeded', 'unpublished')
      order by p.build_id, p.created_at desc
    ) latest where status = 'succeeded'
"""


def _live(conn: Any, org_id: UUID, brand_id: UUID) -> dict[UUID, dict[str, Any]]:
    """The brand's pages live on Vercel now (their newest finished Vercel publication puts them
    live), by build id, with their address."""
    rows = conn.execute(LIVE_VERCEL, {"o": org_id, "brand": brand_id}).fetchall()
    return {r["build_id"]: dict(r) for r in rows}


def _active_for(conn: Any, org_id: UUID, build_ids: list[UUID]) -> list[dict[str, Any]]:
    return [
        dict(r)
        for r in conn.execute(
            """
            select distinct t.id, t.number, t.name, t.status, br.prefix, v.page_key
            from split_tests t
            join split_test_versions v on v.test_id = t.id
            join brands br on br.id = t.brand_id
            where t.org_id = %(o)s and t.status = any(%(active)s) and v.build_id = any(%(b)s)
            order by v.page_key
            """,
            {"o": org_id, "active": list(ACTIVE), "b": build_ids},
        ).fetchall()
    ]


def active_test_for(conn: Any, org_id: UUID, build_id: UUID) -> str | None:
    """Why the page can't be taken down now, when it's in a test that's starting, running or
    ending (D151); None otherwise."""
    found = _active_for(conn, org_id, [build_id])
    if not found:
        return None
    test = found[0]
    key = split.split_key(test["prefix"], test["number"])
    return (
        f"{test['page_key']} is in the split test {key}. End the test first, choosing which page "
        "everyone sees, then unpublish it."
    )


def site_tests(conn: Any, org_id: UUID, brand_id: UUID) -> list[split.SiteTest]:
    """The brand's tests as its site carries them: starting or running ones split, ending or
    ended ones send their link to the winner. Read just before each deployment of the brand."""
    tests = conn.execute(
        """
        select t.id, t.number, t.status, t.winner_letter, br.prefix, br.url as brand_url,
               coalesce(json_agg(json_build_object('letter', v.letter, 'key', b.key,
                                                   'product_url', p.url)
                                 order by v.letter) filter (where b.id is not null), '[]') as pages
        from split_tests t
        join brands br on br.id = t.brand_id
        left join split_test_versions v on v.test_id = t.id
        left join builds b on b.id = v.build_id and b.deleted_at is null
        left join products p on p.id = b.product_id
        where t.org_id = %(o)s and t.brand_id = %(brand)s and t.status <> 'failed'
        group by t.id, br.prefix, br.url
        order by t.number
        """,
        {"o": org_id, "brand": brand_id},
    ).fetchall()
    out: list[split.SiteTest] = []
    for t in tests:
        pages = t["pages"]
        hosts = split.store_hosts([t["brand_url"], *[p["product_url"] for p in pages]])
        path = split.link_path(t["prefix"], t["number"])
        if t["status"] in ("starting", "running"):
            versions = tuple((p["letter"], p["key"]) for p in pages)
            out.append(split.SiteTest(str(t["id"]), path, "split", versions, hosts))
        else:
            winner = tuple(
                (p["letter"], p["key"]) for p in pages if p["letter"] == t["winner_letter"]
            )
            out.append(split.SiteTest(str(t["id"]), path, "winner", winner, hosts))
    return out


def events_url() -> str | None:
    return get_settings().lp_public_api_url.strip() or None


# ── starting ───────────────────────────────────────────────────────────────────


def candidates(org_id: UUID, build_id: UUID) -> SplitCandidates:
    with read() as conn:
        build = conn.execute(
            "select id, key, title, brand_id, parent_build_id from builds "
            "where id = %(b)s and org_id = %(o)s and deleted_at is null",
            {"b": build_id, "o": org_id},
        ).fetchone()
        if build is None:
            raise SplitTestNotFoundError("That page isn't available.")
        live = _live(conn, org_id, build["brand_id"])
        connected = conn.execute(
            "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
        ).fetchone()
        active = _active_for(conn, org_id, [build_id])
        busy = {
            t["page_key"]: split.split_key(t["prefix"], t["number"])
            for t in _active_for(conn, org_id, list(live))
        }
    root = build["parent_build_id"] or build["id"]

    def page(row: dict[str, Any]) -> LivePage:
        family = row["build_id"] == root or row["parent_build_id"] == root
        return LivePage(
            id=row["build_id"], key=row["key"], title=row["title"] or row["key"],
            url=row["url"] or "", family=family, in_test=busy.get(row["key"]),
        )  # fmt: skip

    others = sorted(
        (page(r) for bid, r in live.items() if bid != build_id),
        key=lambda p: (p.in_test is not None, not p.family, _number(p.key)),
    )
    own = live.get(build_id)
    reason = None
    if connected is None:
        reason = "Connect Vercel in Settings first: tests run on the brand's Vercel site."
    elif own is None:
        reason = f"{build['key']} isn't live on Vercel. Publish it first."
    elif events_url() is None:
        reason = NO_ADDRESS
    test = active[0] if active else None
    return SplitCandidates(
        page=page(own) if own else None,
        reason=reason,
        others=others,
        active=ActiveTest(
            id=test["id"], key=split.split_key(test["prefix"], test["number"]),
            name=test["name"], status=test["status"],
        ) if test else None,
    )  # fmt: skip


def _number(key: str) -> int:
    tail = key.rsplit("-", 1)[-1]
    return int(tail) if tail.isdigit() else 0


def start(org_id: UUID, user_id: UUID, build_ids: list[UUID], name: str | None) -> UUID:
    """Starts a test of the pages (the first is A): all live on Vercel, of one brand, none in
    another test. Queues the deployment that puts its link on the brand's site."""
    if len(set(build_ids)) != len(build_ids):
        raise SplitTestError("Choose each page once.")
    if not 2 <= len(build_ids) <= MAX_VERSIONS:
        raise SplitTestError(f"A test needs 2 to {MAX_VERSIONS} pages.")
    if events_url() is None:
        raise SplitTestError(NO_ADDRESS)
    with transaction() as conn:
        builds = {
            r["id"]: dict(r)
            for r in conn.execute(
                "select id, key, title, brand_id from builds "
                "where id = any(%(b)s) and org_id = %(o)s and deleted_at is null",
                {"b": build_ids, "o": org_id},
            ).fetchall()
        }
        if len(builds) != len(build_ids):
            raise SplitTestNotFoundError("One of those pages isn't available.")
        brands = {b["brand_id"] for b in builds.values()}
        if len(brands) != 1:
            raise SplitTestError("A test's pages must be of one brand: they share its site.")
        brand_id = brands.pop()
        brand = conn.execute(
            "select prefix from brands where id = %(b)s and org_id = %(o)s for update",
            {"b": brand_id, "o": org_id},
        ).fetchone()  # one test number at a time per brand
        assert brand is not None
        if (
            conn.execute(
                "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
            ).fetchone()
            is None
        ):
            raise SplitTestError("Connect Vercel in Settings first: tests run on the brand's site.")
        live = _live(conn, org_id, brand_id)
        down = [builds[b]["key"] for b in build_ids if b not in live]
        if down:
            raise SplitTestError(
                f"{', '.join(down)} {"isn't" if len(down) == 1 else "aren't"} live on Vercel. "
                "Publish first, then start the test."
            )
        busy = _active_for(conn, org_id, build_ids)
        if busy:
            test = busy[0]
            raise SplitTestError(
                f"{test['page_key']} is already in the split test "
                f"{split.split_key(test['prefix'], test['number'])}. A page can be in one test "
                "at a time."
            )
        row = conn.execute(
            "select coalesce(max(number), 0) + 1 as n from split_tests where brand_id = %(b)s",
            {"b": brand_id},
        ).fetchone()
        assert row is not None
        number = int(row["n"])
        keys = [builds[b]["key"] for b in build_ids]
        title = (name or "").strip() or " vs ".join(keys)
        created = conn.execute(
            """
            insert into split_tests (org_id, brand_id, number, name, created_by)
            values (%(o)s, %(b)s, %(n)s, %(name)s, %(u)s) returning id
            """,
            {"o": org_id, "b": brand_id, "n": number, "name": title[:80], "u": user_id},
        ).fetchone()
        assert created is not None
        for letter, build_id in zip(split.LETTERS, build_ids, strict=False):
            conn.execute(
                """
                insert into split_test_versions (test_id, org_id, letter, build_id, page_key)
                values (%(t)s, %(o)s, %(l)s, %(b)s, %(k)s)
                """,
                {"t": created["id"], "o": org_id, "l": letter, "b": build_id,
                 "k": builds[build_id]["key"]},
            )  # fmt: skip
        _deploy(conn, org_id, created["id"], user_id)
    return UUID(str(created["id"]))


def _deploy(conn: Any, org_id: UUID, test_id: UUID, user_id: UUID | None) -> None:
    try:
        job, _ = queue.enqueue(
            org_id=org_id,
            kind="split_test_deploy",
            payload={"test_id": str(test_id)},
            created_by=user_id,
            dedupe_key=f"split:{test_id}",
            max_attempts=1,
            conn=conn,
        )
    except errors.UniqueViolation as exc:
        raise SplitTestError("The test's site is being updated already.") from exc
    conn.execute(
        "update split_tests set job_id = %(j)s, error = null where id = %(t)s",
        {"j": job.id, "t": test_id},
    )


def retry(org_id: UUID, test_id: UUID, user_id: UUID) -> None:
    """Tries a test that failed to start again (its pages must still be live)."""
    with transaction() as conn:
        test = _locked(conn, org_id, test_id)
        if test["status"] != "failed":
            raise SplitTestError("Only a test that didn't start can be tried again.")
        ids = [
            r["build_id"]
            for r in conn.execute(
                "select build_id from split_test_versions where test_id = %(t)s order by letter",
                {"t": test_id},
            ).fetchall()
        ]
        live = _live(conn, org_id, test["brand_id"])
        if any(b not in live for b in ids):
            raise SplitTestError("A page of this test isn't live on Vercel any more.")
        busy = [t for t in _active_for(conn, org_id, ids) if t["id"] != test_id]
        if busy:
            raise SplitTestError(f"{busy[0]['page_key']} is in another test now.")
        conn.execute("update split_tests set status = 'starting' where id = %(t)s", {"t": test_id})
        _deploy(conn, org_id, test_id, user_id)


def end(org_id: UUID, test_id: UUID, user_id: UUID, winner_letter: str) -> None:
    """Ends a running test: its link sends everyone to the winner from then on."""
    with transaction() as conn:
        test = _locked(conn, org_id, test_id)
        if test["status"] != "running":
            raise SplitTestError("Only a running test can be ended.")
        version = conn.execute(
            "select build_id from split_test_versions where test_id = %(t)s and letter = %(l)s",
            {"t": test_id, "l": winner_letter},
        ).fetchone()
        if version is None or version["build_id"] is None:
            raise SplitTestError("That version isn't part of the test.")
        if version["build_id"] not in _live(conn, org_id, test["brand_id"]):
            raise SplitTestError("That page isn't live on Vercel any more: choose another.")
        conn.execute(
            """
            update split_tests set status = 'ending', winner_letter = %(l)s,
                   winner_build_id = %(b)s
            where id = %(t)s
            """,
            {"l": winner_letter, "b": version["build_id"], "t": test_id},
        )
        _deploy(conn, org_id, test_id, user_id)


def delete(org_id: UUID, test_id: UUID) -> None:
    """Removes a test that never started (nothing of it is on the site)."""
    with transaction() as conn:
        test = _locked(conn, org_id, test_id)
        if test["status"] != "failed":
            raise SplitTestError("Only a test that didn't start can be deleted.")
        conn.execute("delete from split_tests where id = %(t)s", {"t": test_id})


def _locked(conn: Any, org_id: UUID, test_id: UUID) -> dict[str, Any]:
    test = conn.execute(
        "select * from split_tests where id = %(t)s and org_id = %(o)s for update",
        {"t": test_id, "o": org_id},
    ).fetchone()
    if test is None:
        raise SplitTestNotFoundError("That test isn't available.")
    return dict(test)


# ── counting ───────────────────────────────────────────────────────────────────

COLUMN = {"visit": "visitors", "view": "views", "click": "clickers"}


def count(test_id: UUID, letter: str, event: Event) -> bool:
    """Adds one to a running test's version for today (UTC). False when there's no such running
    test or version (a stale page, a made-up request): nothing is counted."""
    column = COLUMN[event]
    with transaction() as conn:
        row = conn.execute(
            f"""
            insert into split_test_days (test_id, org_id, letter, day, {column})
            select t.id, t.org_id, v.letter, (now() at time zone 'utc')::date, 1
            from split_tests t
            join split_test_versions v on v.test_id = t.id and v.letter = %(l)s
            where t.id = %(t)s and t.status = 'running'
            on conflict (test_id, letter, day)
              do update set {column} = split_test_days.{column} + 1
            returning 1
            """,  # the column comes from COLUMN, never from the request
            {"t": test_id, "l": letter},
        ).fetchone()
    return row is not None


# ── the test's screen ──────────────────────────────────────────────────────────


def state(org_id: UUID, test_id: UUID) -> SplitTestState:
    with read() as conn:
        test = conn.execute(
            """
            select t.*, br.prefix, br.name as brand
            from split_tests t join brands br on br.id = t.brand_id
            where t.id = %(t)s and t.org_id = %(o)s
            """,
            {"t": test_id, "o": org_id},
        ).fetchone()
        if test is None:
            raise SplitTestNotFoundError("That test isn't available.")
        versions = conn.execute(
            """
            select v.letter, v.build_id, v.page_key, b.title,
                   coalesce(sum(d.visitors), 0)::int as visitors,
                   coalesce(sum(d.views), 0)::int as views,
                   coalesce(sum(d.clickers), 0)::int as clickers
            from split_test_versions v
            left join builds b on b.id = v.build_id and b.deleted_at is null
            left join split_test_days d on d.test_id = v.test_id and d.letter = v.letter
            where v.test_id = %(t)s
            group by v.letter, v.build_id, v.page_key, b.title
            order by v.letter
            """,
            {"t": test_id},
        ).fetchall()
        days = conn.execute(
            """
            select coalesce(d.day, o.day) as day, coalesce(d.letter, o.letter) as letter,
                   coalesce(d.visitors, 0) as visitors, coalesce(d.views, 0) as views,
                   coalesce(d.clickers, 0) as clickers, coalesce(o.orders, 0)::int as orders
            from (select * from split_test_days where test_id = %(t)s) d
            full join (
              select (ordered_at at time zone 'utc')::date as day, letter, count(*) as orders
              from split_test_orders where test_id = %(t)s group by 1, 2
            ) o on o.day = d.day and o.letter = d.letter
            order by 1, 2
            """,
            {"t": test_id},
        ).fetchall()
        sold = {
            r["letter"]: r
            for r in conn.execute(
                """
                select letter, count(*)::int as orders, coalesce(sum(amount), 0) as revenue,
                       min(currency) as currency
                from split_test_orders where test_id = %(t)s group by letter
                """,
                {"t": test_id},
            ).fetchall()
        }
        store = conn.execute(
            "select 1 from store_connections where brand_id = %(b)s and org_id = %(o)s "
            "and status = 'connected'",
            {"b": test["brand_id"], "o": org_id},
        ).fetchone()
        live = _live(conn, org_id, test["brand_id"])
    started = test["started_at"]
    orders = {letter: int(r["orders"]) for letter, r in sold.items()}
    judged = _judge(
        [(v["letter"], v["visitors"], v["clickers"], orders.get(v["letter"], 0)) for v in versions]
    )
    return SplitTestState(
        id=test["id"],
        key=split.split_key(test["prefix"], test["number"]),
        name=test["name"],
        brand_id=test["brand_id"],
        brand=test["brand"],
        status=test["status"],
        url=test["url"],
        error=test["error"],
        winner_letter=test["winner_letter"],
        job_id=test["job_id"],
        created_at=test["created_at"],
        started_at=started,
        ended_at=test["ended_at"],
        versions=[
            VersionState(
                letter=v["letter"],
                build_id=v["build_id"],
                key=v["page_key"],
                title=v["title"],
                url=(live.get(v["build_id"]) or {}).get("url"),
                live=v["build_id"] in live,
                changed=bool(
                    started
                    and v["build_id"] in live
                    and live[v["build_id"]]["published_at"] > started
                ),
                visitors=v["visitors"],
                views=v["views"],
                clickers=v["clickers"],
                chance_best=judged[1].get(v["letter"]),
                orders=orders.get(v["letter"], 0),
                revenue=float((sold.get(v["letter"]) or {}).get("revenue") or 0),
            )
            for v in versions
        ],
        days=[DayCount.model_validate(dict(d)) for d in days],
        verdict=judged[0],
        purchases=PurchasesState(
            counting=store is not None and not _blocking(test["orders_error"]),
            reason=NO_STORE if store is None else test["orders_error"],
            checked_at=test["orders_checked_at"],
            pending=test["orders_pending"],
            currency=next((r["currency"] for r in sold.values()), None),
        ),
    )


def _blocking(error: str | None) -> bool:
    """An error that stops counting (no store, no read_orders, Shopify refusing), as opposed to
    the note that a busy store's newest orders may be missed."""
    return bool(error) and not (error or "").startswith(BUSY_STORE)


def _judge(
    counts: list[tuple[str, int, int, int]],
) -> tuple[VerdictState, dict[str, float]]:
    """The verdict and, once it's past too early, each version's chance to be best: on store
    clicks, or on purchases once the test has MIN_ORDERS traced orders (D153). Each count is
    (letter, visitors, clickers, orders)."""
    on_orders = sum(c[3] for c in counts) >= split_stats.MIN_ORDERS
    rows = [
        split_stats.Count(letter, visitors, bought if on_orders else clicked)
        for letter, visitors, clicked, bought in counts
    ]
    found, best = split_stats.judge(rows)
    return (
        VerdictState(
            kind=found.kind, letter=found.letter, chance=found.chance,
            need_letter=found.need_letter, need_visitors=found.need_visitors,
            need_clicks=found.need_clicks, basis="purchases" if on_orders else "clicks",
        ),
        best,
    )  # fmt: skip


def list_tests(org_id: UUID) -> TestList:
    """The workspace's tests, newest first, each with its pages, visitors and verdict (running
    ones only: an ended test has its winner, one that didn't start has nothing to judge)."""
    with read() as conn:
        rows = conn.execute(
            """
            select t.id, t.number, t.name, t.brand_id, t.status, t.winner_letter, t.created_at,
                   t.started_at, t.ended_at, br.prefix, br.name as brand,
                   coalesce((select json_agg(json_build_object(
                       'letter', v.letter, 'key', v.page_key,
                       'visitors', coalesce((select sum(d.visitors) from split_test_days d
                                             where d.test_id = t.id and d.letter = v.letter), 0),
                       'clickers', coalesce((select sum(d.clickers) from split_test_days d
                                             where d.test_id = t.id and d.letter = v.letter), 0),
                       'orders', (select count(*) from split_test_orders o
                                  where o.test_id = t.id and o.letter = v.letter)
                     ) order by v.letter)
                     from split_test_versions v where v.test_id = t.id), '[]') as versions
            from split_tests t join brands br on br.id = t.brand_id
            where t.org_id = %(o)s and br.deleted_at is null
            order by t.created_at desc
            """,
            {"o": org_id},
        ).fetchall()
    tests = []
    for t in rows:
        versions = t["versions"]
        running = t["status"] in ("running", "ending")
        verdict = (
            _judge(
                [
                    (v["letter"], int(v["visitors"]), int(v["clickers"]), int(v["orders"]))
                    for v in versions
                ]
            )[0]
            if running
            else None
        )
        tests.append(
            TestRow(
                id=t["id"],
                key=split.split_key(t["prefix"], t["number"]),
                name=t["name"],
                brand_id=t["brand_id"],
                brand=t["brand"],
                status=t["status"],
                winner_letter=t["winner_letter"],
                pages=[v["key"] for v in versions],
                visitors=sum(int(v["visitors"]) for v in versions),
                orders=sum(int(v["orders"]) for v in versions),
                created_at=t["created_at"],
                started_at=t["started_at"],
                ended_at=t["ended_at"],
                verdict=verdict,
            )
        )
    return TestList(tests=tests)


def page_tests(org_id: UUID) -> list[PageTest]:
    """Every page in a test that's starting, running or ending, with that test (the Pages lists'
    Testing tag and a page's Open split test)."""
    with read() as conn:
        rows = conn.execute(
            """
            select v.build_id, t.id as test_id, t.number, t.status, br.prefix
            from split_test_versions v
            join split_tests t on t.id = v.test_id
            join brands br on br.id = t.brand_id
            where t.org_id = %(o)s and t.status = any(%(active)s) and v.build_id is not null
            """,
            {"o": org_id, "active": list(ACTIVE)},
        ).fetchall()
    return [
        PageTest(
            build_id=r["build_id"],
            test_id=r["test_id"],
            key=split.split_key(r["prefix"], r["number"]),
            status=r["status"],
        )
        for r in rows
    ]


# ── purchases (B8.2, D153) ─────────────────────────────────────────────────────


def check_orders(org_id: UUID, test_id: UUID, user_id: UUID | None) -> UUID:
    """Queues reading the test's brand's orders now (Check now); one check per brand at a time,
    so a second press while one runs returns that one."""
    with read() as conn:
        test = conn.execute(
            "select brand_id from split_tests where id = %(t)s and org_id = %(o)s",
            {"t": test_id, "o": org_id},
        ).fetchone()
    if test is None:
        raise SplitTestNotFoundError("That test isn't available.")
    job, _ = queue.enqueue(
        org_id=org_id,
        kind="split_test_orders",
        payload={"brand_id": str(test["brand_id"])},
        created_by=user_id,
        dedupe_key=f"orders:{test['brand_id']}",
        max_attempts=1,
    )
    return job.id


def sweep_orders() -> int:
    """Queues a check of the orders of every brand with a running test (or one ended in the last
    week) and a connected store, not checked in the last ORDERS_EVERY. The job loop calls it
    every ten minutes; returns how many it queued."""
    with read() as conn:
        brands = conn.execute(
            f"""
            select distinct t.org_id, t.brand_id
            from split_tests t
            join store_connections sc on sc.brand_id = t.brand_id and sc.org_id = t.org_id
                                     and sc.status = 'connected'
            where t.started_at is not null
              and (t.status in ('running', 'ending')
                   or (t.status = 'ended' and t.ended_at > now() - interval '7 days'))
              and (t.orders_checked_at is null
                   or t.orders_checked_at < now() - interval '{ORDERS_EVERY}')
            """
        ).fetchall()
    queued = 0
    for row in brands:
        _, created = queue.enqueue(
            org_id=row["org_id"],
            kind="split_test_orders",
            payload={"brand_id": str(row["brand_id"])},
            created_by=None,
            dedupe_key=f"orders:{row['brand_id']}",
            max_attempts=1,
        )
        queued += int(created)
    return queued
