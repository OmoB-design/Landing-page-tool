"""Usage (B15.2, D164): pages made this month and Buddy requests left this hour, for Settings,
the create wizard and Buddy's composer. Customers see these instead of what the AI cost."""

from uuid import UUID

from app.config import get_settings
from app.db import read
from app.jobs.queue import remaining
from app.models.usage import Usage


def usage(org_id: UUID) -> Usage:
    with read() as conn:
        row = conn.execute(
            """
            select count(*) as n from builds
            where org_id = %(o)s
              and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
            """,
            {"o": org_id},
        ).fetchone()
        left = remaining(conn, org_id, "agent_turn")
    cap = int(get_settings().lp_limit_agent_per_hour)
    return Usage(
        pages_this_month=int(row["n"]) if row else 0,
        buddy_requests_left=left,
        buddy_requests_per_hour=cap if cap > 0 else None,
    )
