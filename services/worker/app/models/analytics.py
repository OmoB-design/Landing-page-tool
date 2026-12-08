"""Analytics (B1.6b, BUILD_SPEC §14): what the workspace spent and built over a period."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel

AnalyticsRange = Literal["30d", "90d", "12m"]


class SpendPoint(BaseModel):
    # The day, week (its Monday) or month (its 1st) the spend falls in.
    start: date
    spend_usd: Decimal
    # D159: the rest of the bucket, for the chart's other tabs. Pages are those built in the bucket
    # (not trashed); published counts the ones of them that are published now, as the figure does.
    pages_built: int = 0
    pages_published: int = 0
    average_page_cost_usd: Decimal | None = None
    # Spend by kind of call (copy, image, ...), only the kinds that spent.
    by_kind: dict[str, Decimal] = {}


class Share(BaseModel):
    """One slice of the spend (a brand, a template, a kind of call)."""

    key: str
    label: str
    spend_usd: Decimal
    # D159: pages that spent in the period (brands, templates) or calls made (kinds of call).
    count: int = 0


class StatusCount(BaseModel):
    status: str
    count: int


class PeriodTotals(BaseModel):
    """The four figures for the period just before this one, as long, for the change chips."""

    spend_usd: Decimal
    pages_built: int
    average_page_cost_usd: Decimal | None
    pages_published: int


class ActivityDay(BaseModel):
    """What the workspace did on one day (UTC), for the activity grid (D159)."""

    day: date
    built: int
    edited: int
    approved: int
    published: int
    spend_usd: Decimal


class AnalyticsState(BaseModel):
    range: AnalyticsRange
    since: date
    bucket: Literal["day", "week", "month"]
    spend_usd: Decimal
    pages_built: int
    # Over the pages built in the period that cost anything; None when none did.
    average_page_cost_usd: Decimal | None
    pages_published: int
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
