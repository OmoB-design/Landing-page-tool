"""Analytics (B1.6b, BUILD_SPEC §14): the workspace's AI spend over 30 days, 90 days or 12 months
(by day, week or month), split by brand, template and kind of call, with the pages built in the
period by status and their average cost. Spend comes from the ledger (trashed pages' spend still
counts: it was spent); pages exclude the trashed ones.

D159 adds, from the same tables: each bucket's pages and spend by kind (the chart's other tabs),
the period before as long as this one (the change chips), and the last 53 weeks day by day (the
activity grid: pages built, edits, approvals, publishes and spend).

D164 (B15.2): only Lander staff are sent the amounts (`costs`). Everyone gets counts: pages built,
edits, pages approved and published, per bucket, for the period and the one before; customers'
brand and template shares count the period's pages instead of spend, and the ledger isn't read.
"""

from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Any
from uuid import UUID

from app.db import transaction
from app.models.analytics import (
    ActivityDay,
    AnalyticsRange,
    AnalyticsState,
    PeriodTotals,
    Share,
    SpendPoint,
    StatusCount,
)

RANGES: dict[str, tuple[str, str]] = {
    # range: (how far back, bucket)
    "30d": ("30 days", "day"),
    "90d": ("90 days", "week"),
    "12m": ("12 months", "month"),
}
KIND_LABELS = {
    "copy": "Copy",
    "vision": "Vision",
    "analysis": "Analysis",
    "image": "Images",
    "edit": "Edits",
    "agent": "Agent",
    "other": "Other",
}


def _shares(rows: list[Any]) -> list[Share]:
    return [
        Share(key=str(r["key"]), label=r["label"], spend_usd=Decimal(r["spend"]), count=int(r["n"]))
        for r in rows
        if r["spend"]
    ]


def _average(cost: Any, costed: Any) -> Decimal | None:
    return (Decimal(cost) / int(costed)).quantize(Decimal("0.0001")) if costed else None


def _activity(conn: Any, org_id: UUID, costs: bool) -> list[ActivityDay]:
    """The last 53 weeks, from a Monday to today (UTC), one row a day; spend for staff only."""
    rows = conn.execute(
        """
        with bounds as (
          select (date_trunc('week', now() at time zone 'utc') - interval '52 weeks')::date as a
        ),
        days as (
          select d::date as day
          from bounds, generate_series(bounds.a::timestamp,
                                       date_trunc('day', now() at time zone 'utc'),
                                       interval '1 day') as d
        ),
        built as (
          select (created_at at time zone 'utc')::date as day, count(*) as n
          from builds, bounds
          where org_id = %(o)s and deleted_at is null
            and created_at >= bounds.a::timestamp at time zone 'utc'
          group by 1
        ),
        approved as (
          select (approved_at at time zone 'utc')::date as day, count(*) as n
          from builds, bounds
          where org_id = %(o)s and deleted_at is null
            and approved_at >= bounds.a::timestamp at time zone 'utc'
          group by 1
        ),
        edited as (
          select (s.created_at at time zone 'utc')::date as day, count(*) as n
          from build_snapshots s join builds b on b.id = s.build_id, bounds
          where b.org_id = %(o)s and not s.redo
            and s.created_at >= bounds.a::timestamp at time zone 'utc'
          group by 1
        ),
        published as (
          select (created_at at time zone 'utc')::date as day, count(*) as n
          from publications, bounds
          where org_id = %(o)s and status = 'succeeded' and destination <> 'export'
            and created_at >= bounds.a::timestamp at time zone 'utc'
          group by 1
        ),
        spent as (
          select (created_at at time zone 'utc')::date as day, sum(cost_usd) as usd
          from ledger_entries, bounds
          where %(costs)s and org_id = %(o)s
            and created_at >= bounds.a::timestamp at time zone 'utc'
          group by 1
        )
        select days.day,
               coalesce(built.n, 0) as built, coalesce(edited.n, 0) as edited,
               coalesce(approved.n, 0) as approved, coalesce(published.n, 0) as published,
               coalesce(spent.usd, 0) as spend
        from days
        left join built using (day)
        left join edited using (day)
        left join approved using (day)
        left join published using (day)
        left join spent using (day)
        order by days.day
        """,
        {"o": org_id, "costs": costs},
    ).fetchall()
    return [
        ActivityDay(
            day=r["day"],
            built=int(r["built"]),
            edited=int(r["edited"]),
            approved=int(r["approved"]),
            published=int(r["published"]),
            spend_usd=Decimal(r["spend"]) if costs else None,
        )
        for r in rows
    ]


def _page_shares(conn: Any, params: dict[str, Any]) -> tuple[list[Share], list[Share]]:
    """Customers' shares (D164): the period's pages (not trashed) by brand and by template."""
    in_period = (
        "b.org_id = %(o)s and b.deleted_at is null"
        " and b.created_at >= %(since)s::timestamp at time zone 'utc'"
    )
    by_brand = conn.execute(
        f"""
        select coalesce(b.brand_id::text, 'none') as key,
               coalesce(br.name, case when b.brand_id is null then 'No brand'
                                      else 'Deleted brand' end) as label,
               count(*) as n
        from builds b left join brands br on br.id = b.brand_id
        where {in_period}
        group by 1, 2 order by n desc, label
        """,
        params,
    ).fetchall()
    by_template = conn.execute(
        f"""
        select coalesce(t.id::text, 'none') as key, coalesce(t.name, 'No template') as label,
               count(*) as n
        from builds b left join templates t on t.id = b.template_id
        where {in_period}
        group by 1, 2 order by n desc, label
        """,
        params,
    ).fetchall()

    def shares(rows: list[Any]) -> list[Share]:
        return [Share(key=str(r["key"]), label=r["label"], count=int(r["n"])) for r in rows]

    return shares(by_brand), shares(by_template)


def analytics(org_id: UUID, range_: AnalyticsRange, costs: bool = False) -> AnalyticsState:
    """The period's figures. `costs` (Lander staff, D164) adds the amounts from the ledger."""
    back, bucket = RANGES[range_]
    with transaction() as conn:
        row = conn.execute(
            "select date_trunc(%(bucket)s, (now() at time zone 'utc') - %(back)s::interval)::date"
            " as since",
            {"bucket": bucket, "back": back},
        ).fetchone()
        assert row is not None
        since: date = row["since"]
        params = {"o": org_id, "since": since, "bucket": bucket, "costs": costs}
        # The buckets, with their spend (staff) or none.
        spend_rows = conn.execute(
            """
            select s.start::date as start, coalesce(sum(l.cost_usd), 0) as spend
            from generate_series(%(since)s::timestamp,
                                 date_trunc(%(bucket)s, now() at time zone 'utc'),
                                 ('1 ' || %(bucket)s)::interval) as s(start)
            left join ledger_entries l
              on %(costs)s and l.org_id = %(o)s
             and date_trunc(%(bucket)s, l.created_at at time zone 'utc') = s.start
            group by s.start order by s.start
            """,
            params,
        ).fetchall()
        in_period = "l.org_id = %(o)s and l.created_at >= %(since)s::timestamp at time zone 'utc'"
        kind_rows = (
            conn.execute(
                f"""
                select date_trunc(%(bucket)s, l.created_at at time zone 'utc')::date as start,
                       l.kind::text as kind, sum(l.cost_usd) as spend
                from ledger_entries l where {in_period}
                group by 1, 2
                """,
                params,
            ).fetchall()
            if costs
            else []
        )
        page_rows = conn.execute(
            """
            select date_trunc(%(bucket)s, created_at at time zone 'utc')::date as start,
                   count(*) as n, count(*) filter (where status = 'published') as published,
                   count(*) filter (where approved_at is not null) as approved,
                   sum(cost_usd) filter (where cost_usd > 0) as cost,
                   count(*) filter (where cost_usd > 0) as costed
            from builds
            where org_id = %(o)s and deleted_at is null
              and created_at >= %(since)s::timestamp at time zone 'utc'
            group by 1
            """,
            params,
        ).fetchall()
        edit_rows = conn.execute(
            """
            select date_trunc(%(bucket)s, s.created_at at time zone 'utc')::date as start,
                   count(*) as n
            from build_snapshots s join builds b on b.id = s.build_id
            where b.org_id = %(o)s and not s.redo
              and s.created_at >= %(since)s::timestamp at time zone 'utc'
            group by 1
            """,
            params,
        ).fetchall()
        if costs:
            by_brand = _shares(
                conn.execute(
                    f"""
                    select coalesce(l.brand_id::text, 'none') as key,
                           coalesce(b.name, case when l.brand_id is null then 'No brand'
                                                 else 'Deleted brand' end) as label,
                           sum(l.cost_usd) as spend, count(distinct l.build_id) as n
                    from ledger_entries l left join brands b on b.id = l.brand_id
                    where {in_period}
                    group by 1, 2 order by spend desc nulls last
                    """,
                    params,
                ).fetchall()
            )
            by_template = _shares(
                conn.execute(
                    f"""
                    select coalesce(t.id::text, 'none') as key,
                           coalesce(t.name, 'No page') as label, sum(l.cost_usd) as spend,
                           count(distinct l.build_id) as n
                    from ledger_entries l
                    left join builds bu on bu.id = l.build_id
                    left join templates t on t.id = bu.template_id
                    where {in_period}
                    group by 1, 2 order by spend desc nulls last
                    """,
                    params,
                ).fetchall()
            )
            by_kind = [
                s.model_copy(update={"label": KIND_LABELS.get(s.key, s.label)})
                for s in _shares(
                    conn.execute(
                        f"""
                        select l.kind::text as key, l.kind::text as label,
                               sum(l.cost_usd) as spend, count(*) as n
                        from ledger_entries l where {in_period}
                        group by 1, 2 order by spend desc nulls last
                        """,
                        params,
                    ).fetchall()
                )
            ]
        else:
            by_brand, by_template = _page_shares(conn, params)
            by_kind = []
        pages = conn.execute(
            """
            select status::text as status, count(*) as n,
                   sum(cost_usd) filter (where cost_usd > 0) as cost,
                   count(*) filter (where cost_usd > 0) as costed
            from builds
            where org_id = %(o)s and deleted_at is null
              and created_at >= %(since)s::timestamp at time zone 'utc'
            group by status
            """,
            params,
        ).fetchall()
        # The period before, as long as this one: [since - (now - since), since).
        before = conn.execute(
            """
            with w as (
              select %(since)s::timestamp at time zone 'utc' as b,
                     %(since)s::timestamp at time zone 'utc'
                       - (now() - %(since)s::timestamp at time zone 'utc') as a
            )
            select
              (select coalesce(sum(cost_usd), 0) from ledger_entries, w
                where %(costs)s and org_id = %(o)s
                  and created_at >= w.a and created_at < w.b) as spend,
              (select count(*) from builds, w
                where org_id = %(o)s and deleted_at is null
                  and created_at >= w.a and created_at < w.b) as built,
              (select count(*) from builds, w
                where org_id = %(o)s and deleted_at is null and status = 'published'
                  and created_at >= w.a and created_at < w.b) as published,
              (select count(*) from builds, w
                where org_id = %(o)s and deleted_at is null and approved_at is not null
                  and created_at >= w.a and created_at < w.b) as approved,
              (select count(*) from build_snapshots s join builds b on b.id = s.build_id, w
                where b.org_id = %(o)s and not s.redo
                  and s.created_at >= w.a and s.created_at < w.b) as edits,
              (select sum(cost_usd) from builds, w
                where org_id = %(o)s and deleted_at is null and cost_usd > 0
                  and created_at >= w.a and created_at < w.b) as cost,
              (select count(*) from builds, w
                where org_id = %(o)s and deleted_at is null and cost_usd > 0
                  and created_at >= w.a and created_at < w.b) as costed
            """,
            params,
        ).fetchone()
        assert before is not None
        activity = _activity(conn, org_id, costs)
        org = conn.execute(
            "select (created_at at time zone 'utc')::date as started from orgs where id = %(o)s",
            {"o": org_id},
        ).fetchone()

    built = sum(int(p["n"]) for p in pages)
    costed = sum(int(p["costed"]) for p in pages)
    cost = sum((Decimal(p["cost"]) for p in pages if p["cost"] is not None), Decimal(0))
    order = ["needs_review", "approved", "published", "building", "queued", "failed"]
    statuses = sorted(pages, key=lambda p: order.index(p["status"]) if p["status"] in order else 9)

    kinds: dict[date, dict[str, Decimal]] = defaultdict(dict)
    for r in kind_rows:
        if r["spend"]:
            kinds[r["start"]][r["kind"]] = Decimal(r["spend"])
    built_in = {r["start"]: r for r in page_rows}
    edits_in = {r["start"]: int(r["n"]) for r in edit_rows}

    def point(r: Any) -> SpendPoint:
        p = built_in.get(r["start"])
        return SpendPoint(
            start=r["start"],
            spend_usd=Decimal(r["spend"]) if costs else None,
            pages_built=int(p["n"]) if p else 0,
            pages_published=int(p["published"]) if p else 0,
            pages_approved=int(p["approved"]) if p else 0,
            edits=edits_in.get(r["start"], 0),
            average_page_cost_usd=_average(p["cost"], p["costed"]) if p and costs else None,
            by_kind=kinds.get(r["start"], {}),
        )

    return AnalyticsState(
        range=range_,
        since=since,
        bucket=bucket,  # type: ignore[arg-type]  # one of RANGES' buckets
        costs=costs,
        spend_usd=sum((Decimal(r["spend"]) for r in spend_rows), Decimal(0)) if costs else None,
        pages_built=built,
        average_page_cost_usd=(
            (cost / costed).quantize(Decimal("0.0001")) if costs and costed else None
        ),
        pages_published=next((int(p["n"]) for p in pages if p["status"] == "published"), 0),
        pages_approved=sum(int(r["approved"]) for r in page_rows),
        edits=sum(edits_in.values()),
        spend_over_time=[point(r) for r in spend_rows],
        by_brand=by_brand,
        by_template=by_template,
        by_kind=by_kind,
        pages_by_status=[StatusCount(status=p["status"], count=int(p["n"])) for p in statuses],
        previous=PeriodTotals(
            spend_usd=Decimal(before["spend"]) if costs else None,
            pages_built=int(before["built"]),
            average_page_cost_usd=_average(before["cost"], before["costed"]) if costs else None,
            pages_published=int(before["published"]),
            pages_approved=int(before["approved"]),
            edits=int(before["edits"]),
        ),
        activity=activity,
        started=org["started"] if org else None,
    )
