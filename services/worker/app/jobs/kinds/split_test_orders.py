"""`split_test_orders` (B8.2, D153): reads a brand's recent Shopify orders and counts each one for
the split test version it came from.

The brand's tests that are running, ending, or ended in the last week (purchases after a test
ended still count when the visit was during it) share one check of the store: orders created since
the earliest of them started (or since a little before their last check: Shopify can take up to
two days to trace an order's visits), at most Shopify's 60 days. Each order Shopify has traced is
followed to its version (`app.engines.split_orders`) and recorded once; the ones Shopify hasn't
traced yet are counted as waiting. Orders from other sources, or from visitors who declined
tracking, aren't counted anywhere (this check reads only recent days, so a count of them would
drift). Test orders count only on development stores; cancelled orders never do.

Started every ten minutes by the job loop (`split_tests.sweep_orders`), when a test's screen is
opened and its last check is older than that, and by Check now.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app import split_tests, vault
from app.db import transaction
from app.engines import split
from app.engines.split_orders import Visit, trace
from app.jobs.context import JobContext
from app.jobs.errors import JobInterrupted, UserFacingError
from app.providers import shopify

LOOKBACK = timedelta(days=3)
AFTER_END = timedelta(days=7)
SHOPIFY_WINDOW = timedelta(days=60)
# Shopify's answer when the app has read_orders but isn't cleared for protected customer data
# (orders are such data even without names or addresses).
NOT_APPROVED = "not approved to access the Order object"
NO_ORDER_ACCESS = (
    "Shopify hasn't cleared the store's app to read orders yet. In Shopify's Dev Dashboard, open "
    "the app → Settings → Access requests → Protected customer data → Manage, choose Customer "
    "data (no name, email, phone or address fields), give the reason (analytics of your own "
    "store's orders), save, then Check now."
)
NO_SCOPE = (
    "The store's app can't read orders yet. In Shopify's Dev Dashboard, open the app → Versions, "
    "add the read_orders scope and release, then Check now."
)


class SplitTestOrdersPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brand_id: UUID


def dedupe_key(payload: SplitTestOrdersPayload) -> str:
    return f"orders:{payload.brand_id}"


def run(ctx: JobContext) -> dict[str, Any]:
    payload = SplitTestOrdersPayload.model_validate(ctx.job.payload)
    org_id = ctx.job.org_id
    tests = _tests(org_id, payload.brand_id)
    if not tests:
        return {"brand_id": str(payload.brand_id), "tests": 0}
    ids = [t["id"] for t in tests]
    try:
        return _check(ctx, org_id, payload.brand_id, tests)
    except shopify.ShopifyError as exc:
        message = NO_ORDER_ACCESS if NOT_APPROVED in exc.message else exc.message
        _note(org_id, ids, message)
        raise UserFacingError(message, code="shopify") from exc
    except UserFacingError as exc:
        _note(org_id, ids, exc.message)
        raise
    except JobInterrupted:
        raise
    except Exception:
        _note(org_id, ids, "Something went wrong while reading the store's orders.")
        raise


def _tests(org_id: UUID, brand_id: UUID) -> list[dict[str, Any]]:
    with transaction() as conn:
        rows = conn.execute(
            """
            select t.id, t.number, t.status, t.started_at, t.ended_at, t.orders_checked_at,
                   br.prefix
            from split_tests t join brands br on br.id = t.brand_id
            where t.org_id = %(o)s and t.brand_id = %(b)s and t.started_at is not null
              and (t.status in ('running', 'ending')
                   or (t.status = 'ended' and t.ended_at > now() - %(after)s))
            """,
            {"o": org_id, "b": brand_id, "after": AFTER_END},
        ).fetchall()
    return [dict(r) for r in rows]


def _note(org_id: UUID, test_ids: list[UUID], message: str) -> None:
    """Why the check couldn't run, shown on the tests (their counts so far stay)."""
    with transaction() as conn:
        conn.execute(
            "update split_tests set orders_error = %(m)s, orders_checked_at = now() "
            "where id = any(%(t)s) and org_id = %(o)s",
            {"m": message, "t": test_ids, "o": org_id},
        )


def _visit(value: dict[str, Any] | None) -> Visit | None:
    if not value:
        return None
    occurred = value.get("occurredAt")
    return Visit(
        occurred_at=datetime.fromisoformat(occurred) if occurred else None,
        landing_page=value.get("landingPage"),
        referral_code=value.get("referralCode"),
        utm_content=(value.get("utmParameters") or {}).get("content"),
    )


def _check(
    ctx: JobContext, org_id: UUID, brand_id: UUID, tests: list[dict[str, Any]]
) -> dict[str, Any]:
    with transaction() as conn:
        store = conn.execute(
            """
            select shop_domain, client_id, vault_secret_id from store_connections
            where brand_id = %(b)s and org_id = %(o)s and status = 'connected'
            """,
            {"b": brand_id, "o": org_id},
        ).fetchone()
        secret = vault.read(conn, store["vault_secret_id"]) if store else None
    if store is None or not secret:
        raise UserFacingError(split_tests.NO_STORE, code="no_store")
    token = shopify.get_token(store["shop_domain"], store["client_id"], secret)
    with transaction() as conn:  # the scopes as granted now (Settings shows whether it counts)
        conn.execute(
            "update store_connections set scopes = %(s)s where brand_id = %(b)s and org_id = %(o)s",
            {"s": token.scope, "b": brand_id, "o": org_id},
        )
    if not shopify.can_read_orders(token.scope):
        raise UserFacingError(NO_SCOPE, code="scope")
    ctx.progress("Connected to the store", data={"step": 1, "total": 3})

    now = datetime.now(UTC)
    starts = [
        (t["orders_checked_at"] - LOOKBACK) if t["orders_checked_at"] else t["started_at"]
        for t in tests
    ]
    since = max(min(starts), now - SHOPIFY_WINDOW)
    client = shopify.ShopifyClient(store["shop_domain"], token.access_token)
    try:
        development = client.is_development_store()
        orders, cut_short = client.recent_orders(since)
    finally:
        client.close()
    ctx.progress(f"Read {len(orders)} orders", data={"step": 2, "total": 3})

    by_path = {split.link_path(t["prefix"], t["number"]): t for t in tests}

    def window(test: dict[str, Any]) -> tuple[datetime, datetime]:
        return test["started_at"], (test["ended_at"] or now)

    found: list[dict[str, Any]] = []
    pending = 0
    earliest = min(t["started_at"] for t in tests)
    for order in orders:
        if order.get("cancelledAt") or (order.get("test") and not development):
            continue
        created = datetime.fromisoformat(order["createdAt"])
        if created < earliest:
            continue
        journey = order.get("customerJourneySummary") or {}
        if not journey.get("ready"):
            pending += 1
            continue
        traced = trace(_visit(journey.get("lastVisit")), _visit(journey.get("firstVisit")))
        test = by_path.get(traced.path) if traced else None
        if traced is None or test is None:
            continue
        start, end = window(test)
        visited = traced.occurred_at or created
        if not (start <= visited <= end) or created > end + AFTER_END:
            continue
        money = (order.get("totalPriceSet") or {}).get("shopMoney") or {}
        found.append({
            "t": test["id"], "o": org_id, "l": traced.letter, "id": order["id"],
            "name": order.get("name") or order["id"], "amount": money.get("amount") or "0",
            "currency": money.get("currencyCode") or "USD", "at": created, "how": traced.how,
        })  # fmt: skip

    with transaction() as conn:
        for row in found:
            conn.execute(
                """
                insert into split_test_orders (test_id, org_id, letter, order_id, order_name,
                                               amount, currency, ordered_at, traced_by)
                values (%(t)s, %(o)s, %(l)s, %(id)s, %(name)s, %(amount)s, %(currency)s,
                        %(at)s, %(how)s)
                on conflict (test_id, order_id) do nothing
                """,
                row,
            )
        note = (
            f"{split_tests.BUSY_STORE} than one check reads; the newest may be missed."
            if cut_short
            else None
        )
        conn.execute(
            """
            update split_tests set orders_checked_at = now(), orders_error = %(note)s,
                   orders_pending = %(pending)s
            where id = any(%(t)s) and org_id = %(o)s
            """,
            {"note": note, "pending": pending,
             "t": [t["id"] for t in tests], "o": org_id},
        )  # fmt: skip
    ctx.progress(f"Counted {len(found)} orders", data={"step": 3, "total": 3}, check_stop=False)
    return {"brand_id": str(brand_id), "orders": len(orders), "counted": len(found),
            "pending": pending}  # fmt: skip
