"""What a workspace has used (B15.2, D164), shown in place of what it cost."""

from pydantic import BaseModel


class Usage(BaseModel):
    # Pages started this calendar month (UTC), trashed ones included: what plans will meter.
    pages_this_month: int
    # Buddy requests the workspace can still start in the coming hour, and its hourly cap (D161);
    # None when Buddy has no cap.
    buddy_requests_left: int | None
    buddy_requests_per_hour: int | None
