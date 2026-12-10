"""The admin page (B10.2a, D165): what Lander staff see and change at /admin."""

from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

StaffRole = Literal["admin", "staff"]
WorkspaceFilter = Literal["all", "waiting"]


class AdminTotals(BaseModel):
    """All of Lander, whatever the list's search and filter."""

    spend_today_usd: Decimal
    workspaces: int
    waiting: int
    pages_this_month: int


class AdminWorkspace(BaseModel):
    id: UUID
    name: str
    # Its first owner (the person who made it), if it still has one.
    owner_name: str | None
    owner_email: str | None
    created_at: datetime
    members: int
    pages_this_month: int
    spend_today_usd: Decimal
    # Its own daily AI ceiling (orgs.settings.daily_ai_limit_usd; 0 = none); None: the default.
    daily_ai_limit_usd: Decimal | None
    # Set while it waits to be let in (D161).
    waitlisted_at: datetime | None


class WorkspacesState(BaseModel):
    your_role: StaffRole
    signup_open: bool
    # LP_DAILY_AI_LIMIT_USD: the ceiling of a workspace without its own (0 = none).
    default_daily_ai_limit_usd: Decimal
    totals: AdminTotals
    workspaces: list[AdminWorkspace]
    # How many match the search and filter; the list stops at LIST_LIMIT.
    matching: int


class StaffMember(BaseModel):
    user_id: UUID
    name: str
    email: str
    avatar_url: str | None
    role: StaffRole
    added_at: datetime
    added_by: str | None
    you: bool


class StaffState(BaseModel):
    your_role: StaffRole
    staff: list[StaffMember]


class SignupState(BaseModel):
    signup_open: bool


class SignupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    signup_open: bool


class DailyLimitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # None: back to the default; 0: no ceiling.
    daily_ai_limit_usd: Decimal | None = Field(ge=0, le=10_000, max_digits=7, decimal_places=2)


class AddStaffRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=320, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    role: StaffRole = "staff"


class StaffRoleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: StaffRole
