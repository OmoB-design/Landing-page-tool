"""The admin page (B10.2a, D165): Lander staff see every workspace and manage sign-ups, the
waitlist, daily AI limits and the staff list, which until now took SQL.

Who may do what:
  * staff (either role) see every workspace with its owner, members, pages this month and AI spend
    today, let a waiting workspace in and set a workspace's daily AI limit;
  * admins also add and remove staff, change their roles, and open or close sign-up;
  * nobody changes their own role or removes themself, and an admin is never the last one removed
    or demoted (the admin rows are locked, so two admins can't demote each other at once).

Staff are added only from existing Lander accounts (there is no email to invite them yet, B10.3).
Everything here runs with the service role across workspaces: main.py lets only staff in.
"""

from decimal import Decimal
from typing import Any
from uuid import UUID

from app.config import get_settings
from app.db import read, transaction
from app.models.admin import (
    AdminTotals,
    AdminWorkspace,
    SignupState,
    StaffMember,
    StaffRole,
    StaffState,
    WorkspaceFilter,
    WorkspacesState,
)
from app.providers.ledger import DAY_START, MONTH_START

# The list shows this many workspaces at most; search finds the rest.
LIST_LIMIT = 100

ADMINS_ONLY = "Only Lander admins can do that."
NOT_YOURSELF = "You can't change your own role or remove yourself. Ask another admin."
LAST_ADMIN = "Lander needs at least one admin. Make someone else an admin first."
NO_ACCOUNT = "No Lander account uses that email. Ask them to sign up first."


class AdminForbiddenError(Exception):
    """Staff, but not allowed this (admins only)."""


class AdminRefusedError(Exception):
    """Allowed in general, but not like this (the message says why)."""


class AdminNotFoundError(Exception):
    """No such workspace or staff member."""


def staff_role(conn: Any, user_id: UUID, *, lock: bool = False) -> StaffRole | None:
    lock_clause = "for update" if lock else ""
    row = conn.execute(
        f"select role::text as role from staff where user_id = %(u)s {lock_clause}",
        {"u": user_id},
    ).fetchone()
    return row["role"] if row else None


def _admin(conn: Any, user_id: UUID) -> None:
    if staff_role(conn, user_id) != "admin":
        raise AdminForbiddenError(ADMINS_ONLY)


# ── Workspaces ───────────────────────────────────────────────────────────────

_WORKSPACE_COLUMNS = f"""
    o.id, o.name, o.created_at, o.waitlisted_at,
    o.settings->>'daily_ai_limit_usd' as own_limit,
    owner.name as owner_name, owner.email as owner_email,
    (select count(*) from org_members m where m.org_id = o.id) as members,
    (select count(*) from builds b
     where b.org_id = o.id and b.created_at >= {MONTH_START}) as pages_this_month,
    (select coalesce(sum(l.cost_usd), 0) from ledger_entries l
     where l.org_id = o.id and l.created_at >= {DAY_START}) as spend_today
"""

_OWNER_JOIN = """
    left join lateral (
      select u.email, coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)) as name
      from org_members m
      join auth.users u on u.id = m.user_id
      left join profiles p on p.user_id = m.user_id
      where m.org_id = o.id and m.role = 'owner'
      order by m.created_at
      limit 1
    ) owner on true
"""


def _limit(value: str | None) -> Decimal | None:
    if value is None:
        return None
    try:
        return Decimal(value)
    except ArithmeticError:  # not a number: the default applies (as the ledger reads it)
        return None


def _workspace(row: dict[str, Any]) -> AdminWorkspace:
    return AdminWorkspace(
        id=row["id"],
        name=row["name"],
        owner_name=row["owner_name"],
        owner_email=row["owner_email"],
        created_at=row["created_at"],
        members=int(row["members"]),
        pages_this_month=int(row["pages_this_month"]),
        spend_today_usd=Decimal(row["spend_today"]),
        daily_ai_limit_usd=_limit(row["own_limit"]),
        waitlisted_at=row["waitlisted_at"],
    )


def _one_workspace(conn: Any, org_id: UUID) -> AdminWorkspace:
    row = conn.execute(
        f"select {_WORKSPACE_COLUMNS} from orgs o {_OWNER_JOIN} where o.id = %(o)s",
        {"o": org_id},
    ).fetchone()
    if row is None:
        raise AdminNotFoundError("No such workspace.")
    return _workspace(row)


def workspaces(user_id: UUID, status: WorkspaceFilter, search: str) -> WorkspacesState:
    """Every workspace (waiting ones first, then the newest), searched by its name or its owner's
    name or email, with Lander's totals and the sign-up switch."""
    q = search.strip()
    where = ["true"]
    params: dict[str, Any] = {"limit": LIST_LIMIT}
    if status == "waiting":
        where.append("o.waitlisted_at is not null")
    if q:
        where.append("(o.name ilike %(q)s or owner.email ilike %(q)s or owner.name ilike %(q)s)")
        # Searched as typed: % and _ match themselves.
        params["q"] = "%" + q.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%"
    filters = " and ".join(where)
    with read() as conn:
        role = staff_role(conn, user_id)
        if role is None:
            raise AdminForbiddenError(ADMINS_ONLY)
        rows = conn.execute(
            f"""
            select {_WORKSPACE_COLUMNS}, count(*) over () as matching
            from orgs o {_OWNER_JOIN}
            where {filters}
            order by o.waitlisted_at is null, o.waitlisted_at, o.created_at desc
            limit %(limit)s
            """,
            params,
        ).fetchall()
        totals = conn.execute(
            f"""
            select
              (select coalesce(sum(cost_usd), 0) from ledger_entries
               where created_at >= {DAY_START}) as spend_today,
              (select count(*) from orgs) as workspaces,
              (select count(*) from orgs where waitlisted_at is not null) as waiting,
              (select count(*) from builds where created_at >= {MONTH_START}) as pages,
              (select signup_open()) as signup_open
            """
        ).fetchone()
    assert totals is not None
    return WorkspacesState(
        your_role=role,
        signup_open=bool(totals["signup_open"]),
        default_daily_ai_limit_usd=Decimal(str(get_settings().lp_daily_ai_limit_usd)),
        totals=AdminTotals(
            spend_today_usd=Decimal(totals["spend_today"]),
            workspaces=int(totals["workspaces"]),
            waiting=int(totals["waiting"]),
            pages_this_month=int(totals["pages"]),
        ),
        workspaces=[_workspace(row) for row in rows],
        matching=int(rows[0]["matching"]) if rows else 0,
    )


def let_in(user_id: UUID, org_id: UUID) -> AdminWorkspace:
    """Lets a waiting workspace in (D161): it can start work at once. Already in: no change."""
    with transaction() as conn:
        if staff_role(conn, user_id) is None:
            raise AdminForbiddenError(ADMINS_ONLY)
        conn.execute(
            "update orgs set waitlisted_at = null where id = %(o)s and waitlisted_at is not null",
            {"o": org_id},
        )
        return _one_workspace(conn, org_id)


def set_daily_limit(user_id: UUID, org_id: UUID, limit: Decimal | None) -> AdminWorkspace:
    """A workspace's own daily AI ceiling (D161), or None for the default. 0 means no ceiling."""
    with transaction() as conn:
        if staff_role(conn, user_id) is None:
            raise AdminForbiddenError(ADMINS_ONLY)
        if limit is None:
            conn.execute(
                "update orgs set settings = settings - 'daily_ai_limit_usd' where id = %(o)s",
                {"o": org_id},
            )
        else:
            # Kept as text, as the SQL editor wrote it ('{"daily_ai_limit_usd": "50"}').
            conn.execute(
                """
                update orgs
                set settings = settings || jsonb_build_object('daily_ai_limit_usd', %(v)s::text)
                where id = %(o)s
                """,
                {"o": org_id, "v": format(limit.normalize(), "f")},
            )
        return _one_workspace(conn, org_id)


def _write_signup(conn: Any, open_: bool) -> None:
    conn.execute("update platform_settings set signup_open = %(v)s where id", {"v": open_})


def set_signup(user_id: UUID, open_: bool) -> SignupState:
    """Opens sign-up, or puts new workspaces on the waitlist (admins only, D161)."""
    with transaction() as conn:
        _admin(conn, user_id)
        _write_signup(conn, open_)
        row = conn.execute("select signup_open() as open").fetchone()
    return SignupState(signup_open=bool(row and row["open"]))


# ── Staff ────────────────────────────────────────────────────────────────────


def _staff_state(conn: Any, user_id: UUID) -> StaffState:
    role = staff_role(conn, user_id)
    if role is None:
        raise AdminForbiddenError(ADMINS_ONLY)
    rows = conn.execute(
        """
        select s.user_id, s.role::text as role, s.created_at, u.email, p.avatar_url,
               coalesce(nullif(p.display_name, ''), split_part(u.email, '@', 1)) as name,
               coalesce(nullif(ap.display_name, ''), split_part(au.email, '@', 1)) as added_by
        from staff s
        join auth.users u on u.id = s.user_id
        left join profiles p on p.user_id = s.user_id
        left join auth.users au on au.id = s.added_by
        left join profiles ap on ap.user_id = s.added_by
        order by s.role, s.created_at
        """
    ).fetchall()
    return StaffState(
        your_role=role,
        staff=[
            StaffMember(
                user_id=r["user_id"],
                name=r["name"] or "",
                email=r["email"] or "",
                avatar_url=r["avatar_url"],
                role=r["role"],
                added_at=r["created_at"],
                added_by=r["added_by"],
                you=r["user_id"] == user_id,
            )
            for r in rows
        ],
    )


def staff_state(user_id: UUID) -> StaffState:
    with read() as conn:
        return _staff_state(conn, user_id)


def add_staff(user_id: UUID, email: str, role: StaffRole) -> StaffState:
    """Adds an existing Lander account to staff with a role (admins only)."""
    with transaction() as conn:
        _admin(conn, user_id)
        found = conn.execute(
            "select id from auth.users where lower(email) = lower(%(e)s)", {"e": email.strip()}
        ).fetchone()
        if found is None:
            raise AdminRefusedError(NO_ACCOUNT)
        if staff_role(conn, found["id"]) is not None:
            raise AdminRefusedError(f"{email.strip()} is already Lander staff.")
        conn.execute(
            "insert into staff (user_id, role, added_by) values (%(t)s, %(r)s, %(u)s)",
            {"t": found["id"], "r": role, "u": user_id},
        )
        return _staff_state(conn, user_id)


def _admins_left_without(conn: Any, target_id: UUID) -> int:
    # Locks every admin row, so two admins can't both remove or demote the other at once.
    rows = conn.execute(
        "select user_id from staff where role = 'admin' order by user_id for update"
    ).fetchall()
    return sum(1 for r in rows if r["user_id"] != target_id)


def _target(conn: Any, user_id: UUID, target_id: UUID) -> StaffRole:
    _admin(conn, user_id)
    if target_id == user_id:
        raise AdminRefusedError(NOT_YOURSELF)
    role = staff_role(conn, target_id, lock=True)
    if role is None:
        raise AdminNotFoundError("They aren't Lander staff.")
    return role


def set_staff_role(user_id: UUID, target_id: UUID, role: StaffRole) -> StaffState:
    """Makes someone else an admin or staff (admins only)."""
    with transaction() as conn:
        current = _target(conn, user_id, target_id)
        if current == "admin" and role != "admin" and _admins_left_without(conn, target_id) < 1:
            raise AdminRefusedError(LAST_ADMIN)
        conn.execute(
            "update staff set role = %(r)s where user_id = %(t)s", {"r": role, "t": target_id}
        )
        return _staff_state(conn, user_id)


def remove_staff(user_id: UUID, target_id: UUID) -> StaffState:
    """Takes someone else off staff (admins only): they stop seeing costs and /admin at once."""
    with transaction() as conn:
        current = _target(conn, user_id, target_id)
        if current == "admin" and _admins_left_without(conn, target_id) < 1:
            raise AdminRefusedError(LAST_ADMIN)
        conn.execute("delete from staff where user_id = %(t)s", {"t": target_id})
        return _staff_state(conn, user_id)
