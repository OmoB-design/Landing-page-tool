"""Analytics (B1.6b, BUILD_SPEC §14): what the workspace spent and built over a period.

D164 (B15.2): the amounts (spend, average cost, spend by kind) are filled for Lander staff only;
everyone else gets None for them and counts instead (pages built, edits, approvals, publishes)."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

AnalyticsRange = Literal["30d", "90d", "12m"]


class SpendPoint(BaseModel):
    # The day, week (its Monday) or month (its 1st) the spend falls in.
    start: date
    spend_usd: Decimal | None = None  # staff only (D164)
    # D159: the rest of the bucket, for the chart's other tabs. Pages are those built in the bucket
    # (not trashed); published counts the ones of them that are published now, as the figure does.
    pages_built: int = 0
    pages_published: int = 0
    # D164: of the bucket's pages, the ones approved (approved or published now); and the edits
    # made in the bucket, on any page.
    pages_approved: int = 0
    edits: int = 0
    average_page_cost_usd: Decimal | None = None
    # Spend by kind of call (copy, image, ...), only the kinds that spent.
    by_kind: dict[str, Decimal] = {}


class Share(BaseModel):
    """One slice of the spend (a brand, a template, a kind of call); for customers (D164), of the
    pages built in the period (a brand, a template), with no spend."""

    key: str
    label: str
    spend_usd: Decimal | None = None
    # D159: pages that spent in the period (brands, templates) or calls made (kinds of call).
    # D164, customers: pages built in the period.
    count: int = 0


class StatusCount(BaseModel):
    status: str
    count: int


class PeriodTotals(BaseModel):
    """The figures for the period just before this one, as long, for the change chips."""

    spend_usd: Decimal | None = None  # staff only (D164)
    pages_built: int
    average_page_cost_usd: Decimal | None = None
    pages_published: int
    pages_approved: int = 0
    edits: int = 0


class ActivityDay(BaseModel):
    """What the workspace did on one day (UTC), for the activity grid (D159)."""

    day: date
    built: int
    edited: int
    approved: int
    published: int
    spend_usd: Decimal | None = None  # staff only (D164)


class AnalyticsState(BaseModel):
    range: AnalyticsRange
    since: date
    bucket: Literal["day", "week", "month"]
    # D164: whether the amounts are filled in (Lander staff); without them, the counts view.
    costs: bool = False
    spend_usd: Decimal | None = None
    pages_built: int
    # Over the pages built in the period that cost anything; None when none did (or not staff).
    average_page_cost_usd: Decimal | None = None
    pages_published: int
    pages_approved: int = 0
    edits: int = 0
    spend_over_time: list[SpendPoint]
    by_brand: list[Share]
    by_template: list[Share]
    by_kind: list[Share]
    pages_by_status: list[StatusCount]
    # D159. The period before, as long as this one.
    previous: PeriodTotals | None = None
    # The last 53 weeks, Monday first, to today: the activity grid doesn't follow the period.
    activity: list[ActivityDay] = []
    # The day the workspace was made (days before it show faded).
    started: date | None = None
