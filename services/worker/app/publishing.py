"""Publishing on the review desk (BUILD_SPEC §12, D87): the org's Vercel connection and testing
switch, a build's gate and publish history, and starting a publish (a job, `publish_vercel`).

A page is published from Approved (or again once Published). The gate's reasons are checked when
the publish starts; passing them ("Publish anyway") is recorded on the publication with who did it.
Publications are written here and by the job only (members can't write them).
"""

from typing import Any
from uuid import UUID

from psycopg import errors
from psycopg.types.json import Jsonb

from app import split_tests, vault
from app.config import get_settings
from app.db import read, transaction
from app.jobs import queue
from app.models.publishing import (
    GateBlocker,
    IntegrationsState,
    LivePage,
    Publication,
    PublishingState,
    ShopifyStore,
    SiteState,
    SiteUpdate,
    VercelConnection,
    VercelProject,
)
from app.providers import shopify, shopify_cli
from app.providers.vercel import VercelClient, VercelError
from app.publish import gate

PUBLISHABLE = {"approved", "published"}
# A publish job starting on a page that changed after Publish was pressed (B5.1, D125).
EDITED_SINCE = "The page was edited after you pressed Publish. Approve it again, then publish."


def approved_as_pressed(build: dict[str, Any], page_version: int) -> bool:
    """At a publish job's start: the page is still the version that was approved when Publish
    was pressed, so exactly that goes out (an edit since withdrew the approval)."""
    return build["page_version"] == page_version and build["status"] in PUBLISHABLE


class PublishNotFoundError(Exception):
    pass


class PublishConflictError(Exception):
    """The page changed since it was shown (another tab)."""


class PublishError(Exception):
    """A publish the build doesn't allow now; the message is shown to the user."""


def vercel_client(token: str, team_id: str | None) -> VercelClient:
    """The Vercel client (tests replace it with one on a fake transport)."""
    return VercelClient(token, team_id)


# ── the org's settings ────────────────────────────────────────────────────────


def _role(conn: Any, org_id: UUID, user_id: UUID) -> str:
    row = conn.execute(
        "select role from org_members where org_id = %(o)s and user_id = %(u)s",
        {"o": org_id, "u": user_id},
    ).fetchone()
    return str(row["role"]) if row else "member"


def integrations_state(org_id: UUID, user_id: UUID) -> IntegrationsState:
    # Reads only: no transaction, so no BEGIN and COMMIT round trips (B6.6).
    with read() as conn:
        row = conn.execute(
            """
            select i.token_last4, i.meta, i.created_at, o.allow_placeholder_publish,
                   coalesce(p.display_name, u.email) as connected_by
            from orgs o
            left join integrations i on i.org_id = o.id and i.kind = 'vercel'
            left join auth.users u on u.id = i.created_by
            left join profiles p on p.user_id = i.created_by
            where o.id = %(o)s
            """,
            {"o": org_id},
        ).fetchone()
        role = _role(conn, org_id, user_id)
        stores = conn.execute(
            """
            select s.brand_id, b.name as brand_name, s.shop_domain, s.connected_at, s.scopes,
                   s.theme_secret_id, s.theme_last4
            from store_connections s join brands b on b.id = s.brand_id
            where s.org_id = %(o)s and s.status = 'connected' order by b.name
            """,
            {"o": org_id},
        ).fetchall()
    vercel = None
    if row and row["created_at"]:
        meta = row["meta"] or {}
        vercel = VercelConnection(
            account=str(meta.get("account") or ""),
            team_id=meta.get("team_id"),
            token_last4=row["token_last4"],
            connected_at=row["created_at"],
            connected_by=row["connected_by"],
            projects=[
                VercelProject(brand_id=brand_id, name=str(project.get("name") or ""))
                for brand_id, project in (meta.get("projects") or {}).items()
            ],
        )
    return IntegrationsState(
        vercel=vercel,
        shopify=[
            ShopifyStore(
                brand_id=r["brand_id"],
                brand_name=r["brand_name"],
                shop_domain=r["shop_domain"],
                connected_at=r["connected_at"],
                missing_scopes=shopify.missing_scopes(r["scopes"] or ""),
                counts_purchases=shopify.can_read_orders(r["scopes"] or ""),
                theme_access=r["theme_secret_id"] is not None,
                theme_last4=r["theme_last4"],
            )
            for r in stores
        ],
        allow_placeholder_publish=bool(row and row["allow_placeholder_publish"]),
        role=role,  # type: ignore[arg-type]
    )


def connect_vercel(org_id: UUID, user_id: UUID, token: str, team_id: str | None) -> None:
    """Checks the token with Vercel, then stores it in Vault (replacing any earlier one)."""
    client = vercel_client(token.strip(), team_id or None)
    try:
        account, team_id = client.account()
    except VercelError as exc:
        raise PublishError(exc.message) from exc
    finally:
        client.close()
    with transaction() as conn:
        old = conn.execute(
            "select vault_secret_id, meta from integrations "
            "where org_id = %(o)s and kind = 'vercel'",
            {"o": org_id},
        ).fetchone()
        secret_id = vault.store(conn, token.strip(), label=f"vercel:{org_id}")
        # Brand projects are kept when the account stays the same.
        projects = (
            (old["meta"] or {}).get("projects", {})
            if old and (old["meta"] or {}).get("account") == account
            else {}
        )
        meta = {"account": account, "team_id": team_id or None, "projects": projects}
        conn.execute(
            """
            insert into integrations (org_id, kind, vault_secret_id, token_last4, meta, created_by)
            values (%(o)s, 'vercel', %(s)s, %(l)s, %(m)s, %(u)s)
            on conflict (org_id, kind) do update set
              vault_secret_id = excluded.vault_secret_id, token_last4 = excluded.token_last4,
              meta = excluded.meta, created_by = excluded.created_by, created_at = now()
            """,
            {
                "o": org_id, "s": secret_id, "l": vault.last4(token.strip()), "m": Jsonb(meta),
                "u": user_id,
            },
        )  # fmt: skip
        if old:
            vault.remove(conn, old["vault_secret_id"])


def disconnect_vercel(org_id: UUID) -> None:
    with transaction() as conn:
        row = conn.execute(
            "delete from integrations where org_id = %(o)s and kind = 'vercel' "
            "returning vault_secret_id",
            {"o": org_id},
        ).fetchone()
        if row:
            vault.remove(conn, row["vault_secret_id"])


def shopify_client(shop: str, token: str) -> shopify.ShopifyClient:
    """The Shopify client (tests replace it, and `shopify_token`, with fakes)."""
    return shopify.ShopifyClient(shop, token)


def shopify_token(shop: str, client_id: str, client_secret: str) -> shopify.Token:
    return shopify.get_token(shop, client_id, client_secret)


def connect_shopify(
    org_id: UUID,
    user_id: UUID,
    brand_id: UUID,
    domain: str,
    client_id: str,
    client_secret: str,
) -> None:
    """Checks the store owner's app with Shopify (a token, and the scopes it was granted), then
    keeps its client id and, in Vault, its secret (D90). One store per brand."""
    try:
        shop = shopify.shop_domain(domain)
        token = shopify_token(shop, client_id.strip(), client_secret.strip())
    except shopify.ShopifyError as exc:
        raise PublishError(exc.message) from exc
    lacking = [s for s in shopify.missing_scopes(token.scope) if s != "write_themes"]
    if lacking:
        raise PublishError(
            "The app is missing "
            + ", ".join(lacking)
            + ". Add it in the Dev Dashboard (the app → Versions → Scopes), release, and try again."
        )
    with transaction() as conn:
        brand = conn.execute(
            "select 1 from brands where id = %(b)s and org_id = %(o)s and deleted_at is null",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        if brand is None:
            raise PublishNotFoundError
        old = conn.execute(
            "select vault_secret_id from store_connections "
            "where brand_id = %(b)s and org_id = %(o)s",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        secret_id = vault.store(conn, client_secret.strip(), label=f"shopify:{brand_id}")
        conn.execute(
            """
            insert into store_connections (org_id, brand_id, shop_domain, client_id,
                                           vault_secret_id, token_last4, scopes, status,
                                           connected_at)
            values (%(o)s, %(b)s, %(shop)s, %(cid)s, %(s)s, %(l)s, %(scopes)s, 'connected', now())
            on conflict (brand_id) do update set
              shop_domain = excluded.shop_domain, client_id = excluded.client_id,
              vault_secret_id = excluded.vault_secret_id, token_last4 = excluded.token_last4,
              scopes = excluded.scopes, status = 'connected', connected_at = now()
            """,
            {
                "o": org_id, "b": brand_id, "shop": shop, "cid": client_id.strip(),
                "s": secret_id, "l": vault.last4(client_id.strip()), "scopes": token.scope,
            },
        )  # fmt: skip
        if old:
            vault.remove(conn, old["vault_secret_id"])


def disconnect_shopify(org_id: UUID, brand_id: UUID) -> None:
    with transaction() as conn:
        row = conn.execute(
            "delete from store_connections where brand_id = %(b)s and org_id = %(o)s "
            "returning vault_secret_id, theme_secret_id",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        if row:
            vault.remove(conn, row["vault_secret_id"])
            if row["theme_secret_id"]:
                vault.remove(conn, row["theme_secret_id"])


def theme_live(shop: str, password: str) -> dict[str, Any]:
    """The store's live theme through its Theme Access password (tests replace it)."""
    return shopify_cli.live_theme(shop, password)


def set_theme_access(org_id: UUID, brand_id: UUID, password: str) -> None:
    """Checks a store's Theme Access password with Shopify (it must list the store's themes), then
    keeps it in Vault (B4.2, D121): with it, pages can go to Shopify as editable sections."""
    with transaction() as conn:
        store = conn.execute(
            "select shop_domain, theme_secret_id from store_connections "
            "where brand_id = %(b)s and org_id = %(o)s and status = 'connected'",
            {"b": brand_id, "o": org_id},
        ).fetchone()
    if store is None:
        raise PublishNotFoundError
    clean = password.strip()
    if not clean.startswith("shptka_"):
        raise PublishError(
            "That isn't a Theme Access password: they start with shptka_. Copy it from the email "
            "the Theme Access app sent."
        )
    try:
        theme_live(store["shop_domain"], clean)
    except shopify_cli.ThemeAccessError as exc:
        raise PublishError(exc.message) from exc
    with transaction() as conn:
        secret_id = vault.store(conn, clean, label=f"shopify-theme:{brand_id}")
        conn.execute(
            "update store_connections set theme_secret_id = %(s)s, theme_last4 = %(l)s "
            "where brand_id = %(b)s and org_id = %(o)s",
            {"s": secret_id, "l": vault.last4(clean), "b": brand_id, "o": org_id},
        )
        if store["theme_secret_id"]:
            vault.remove(conn, store["theme_secret_id"])


def remove_theme_access(org_id: UUID, brand_id: UUID) -> None:
    with transaction() as conn:
        row = conn.execute(
            "select theme_secret_id from store_connections "
            "where brand_id = %(b)s and org_id = %(o)s",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        if row is None:
            raise PublishNotFoundError
        conn.execute(
            "update store_connections set theme_secret_id = null, theme_last4 = null "
            "where brand_id = %(b)s and org_id = %(o)s",
            {"b": brand_id, "o": org_id},
        )
        if row["theme_secret_id"]:
            vault.remove(conn, row["theme_secret_id"])


def set_testing_switch(org_id: UUID, allow: bool) -> None:
    with transaction() as conn:
        conn.execute(
            "update orgs set allow_placeholder_publish = %(a)s where id = %(o)s",
            {"a": allow, "o": org_id},
        )


def role_of(org_id: UUID, user_id: UUID) -> str:
    with read() as conn:
        return _role(conn, org_id, user_id)


# ── a build's publishing ──────────────────────────────────────────────────────


def _load(conn: Any, org_id: UUID, build_id: UUID, *, lock: bool = False) -> dict[str, Any]:
    build = conn.execute(
        f"""
        select b.id, b.org_id, b.brand_id, b.key, b.status, b.page_version, b.report, b.origin,
               b.mock_images, b.working_html_path, o.allow_placeholder_publish
        from builds b join orgs o on o.id = b.org_id
        where b.id = %(b)s and b.org_id = %(o)s and b.deleted_at is null
        {"for update of b" if lock else ""}
        """,
        {"b": build_id, "o": org_id},
    ).fetchone()
    if build is None or not build["working_html_path"]:
        raise PublishNotFoundError
    return dict(build)


def _blockers(build: dict[str, Any]) -> list[gate.Blocker]:
    return gate.blockers(
        build["report"] or {},
        mock_images=bool(build["mock_images"]),
        origin=build["origin"],
        allow_placeholders=bool(build["allow_placeholder_publish"]),
        residue_min=get_settings().lp_residue_min_score,
    )


def _publication(row: dict[str, Any]) -> Publication:
    details = row["details"] or {}
    return Publication(
        id=row["id"],
        destination=row["destination"],
        action="unpublish" if details.get("action") == "unpublish" else "publish",
        status=row["status"],
        url=row["url"],
        created_at=row["created_at"],
        created_by=row["created_by"],
        gate_overridden=row["gate_overridden"],
        override_reasons=list(row["override_reasons"] or []),
        error=details.get("error"),
        page_version=details.get("page_version"),
        project=details.get("project"),
        seconds=details.get("seconds"),
        admin_url=row.get("admin_url"),
        full_width=_full_width(row["destination"], details),
        version=row.get("version"),
        editor_url=row.get("editor_url"),
    )


def _full_width(destination: str, details: dict[str, Any]) -> bool | None:
    """Shopify drafts: whether the full-width template was used (drafts made before
    `full_width` was recorded tell by their template)."""
    if destination != "shopify_page":
        return None
    if "full_width" in details:
        return bool(details["full_width"])
    return details["template"] is not None if "template" in details else None


def publishing_state(org_id: UUID, build_id: UUID) -> PublishingState:
    with transaction() as conn:
        build = _load(conn, org_id, build_id)
        rows = [
            dict(r)
            for r in conn.execute(
                """
                select id, destination, status, url, admin_url, editor_url, version, created_at,
                       created_by, gate_overridden, override_reasons, details, job_id
                from publications where build_id = %(b)s and org_id = %(o)s
                order by created_at desc limit 50
                """,
                {"b": build_id, "o": org_id},
            ).fetchall()
        ]
        connected = conn.execute(
            "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
        ).fetchone()
        store = conn.execute(
            "select shop_domain, theme_secret_id from store_connections "
            "where brand_id = %(b)s and org_id = %(o)s and status = 'connected'",
            {"b": build["brand_id"], "o": org_id},
        ).fetchone()
    running = next((r for r in rows if r["status"] == "pending"), None)
    # The newest editable draft, unless the drafts were removed since (B5.1).
    editable_finished = next(
        (
            r
            for r in rows
            if r["destination"] == "shopify_editable"
            and r["status"] in ("succeeded", "unpublished")
        ),
        None,
    )
    editable = (
        editable_finished
        if editable_finished and editable_finished["status"] == "succeeded"
        else None
    )
    # Live on Vercel: the newest Vercel publication that finished is a publish, not an unpublish.
    finished = next(
        (
            r
            for r in rows
            if r["destination"] == "vercel" and r["status"] in ("succeeded", "unpublished")
        ),
        None,
    )
    live = finished if finished and finished["status"] == "succeeded" else None
    # A Shopify draft: the same, for the store (a removed draft is an unpublish).
    shopify_finished = next(
        (
            r
            for r in rows
            if r["destination"] == "shopify_page" and r["status"] in ("succeeded", "unpublished")
        ),
        None,
    )
    draft = (
        shopify_finished if shopify_finished and shopify_finished["status"] == "succeeded" else None
    )
    return PublishingState(
        build_id=build["id"],
        status=build["status"],
        page_version=build["page_version"],
        gate=[
            GateBlocker(code=b.code, message=b.message, overridable=b.overridable)
            for b in _blockers(build)
        ],
        vercel_connected=connected is not None,
        live=_publication(live) if live else None,
        running=_publication(running) if running else None,
        job_id=running["job_id"] if running else None,
        publications=[_publication(r) for r in rows],
        shopify_domain=store["shop_domain"] if store else None,
        shopify_draft=_publication(draft) if draft else None,
        shopify_theme_access=bool(store and store["theme_secret_id"]),
        shopify_editable=_publication(editable) if editable else None,
    )


PUBLISH_KINDS = {
    "vercel": "publish_vercel",
    "shopify_page": "publish_shopify_page",
    "shopify_editable": "publish_shopify_editable",
}


def start_publish(
    org_id: UUID,
    build_id: UUID,
    user_id: UUID | None,
    base_version: int,
    override: bool,
    destination: str = "vercel",
) -> PublishingState:
    """Checks the page and the gate, records the publication (pending, with any override) and
    queues the job, in one transaction."""
    with transaction() as conn:
        build = _load(conn, org_id, build_id, lock=True)
        if build["page_version"] != base_version:
            raise PublishConflictError
        if build["status"] not in PUBLISHABLE:
            raise PublishError("Approve the page before publishing it.")
        if destination in ("shopify_page", "shopify_editable"):
            store = conn.execute(
                "select theme_secret_id from store_connections where brand_id = %(b)s "
                "and org_id = %(o)s and status = 'connected'",
                {"b": build["brand_id"], "o": org_id},
            ).fetchone()
            if store is None:
                raise PublishError("Connect this brand's Shopify store first.")
            if destination == "shopify_editable" and not store["theme_secret_id"]:
                raise PublishError(
                    "Add the store's Theme Access password in Settings → Connections first."
                )
        elif not conn.execute(
            "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
        ).fetchone():
            raise PublishError("Connect Vercel in Settings first.")
        found = _blockers(build)
        if not gate.can_publish(found, override=override):
            stuck = [b.message for b in found if not b.overridable] or [b.message for b in found]
            raise PublishError("Publishing is blocked: " + " ".join(stuck))
        row = conn.execute(
            """
            insert into publications (org_id, build_id, destination, status, gate_overridden,
                                      override_reasons, details, created_by)
            values (%(o)s, %(b)s, %(dest)s, 'pending', %(over)s, %(reasons)s, %(details)s, %(u)s)
            returning id
            """,
            {
                "o": org_id, "b": build_id, "dest": destination, "over": bool(found),
                "reasons": Jsonb([b.code for b in found]) if found else None,
                "details": Jsonb({"page_version": build["page_version"]}), "u": user_id,
            },
        ).fetchone()  # fmt: skip
        assert row is not None
        try:
            job, _ = queue.enqueue(
                org_id=org_id,
                kind=PUBLISH_KINDS[destination],
                payload={
                    "build_id": str(build_id),
                    "publication_id": str(row["id"]),
                    "page_version": build["page_version"],
                },
                created_by=user_id,
                dedupe_key=f"publish:{build_id}",
                build_id=build_id,
                max_attempts=1,
                conn=conn,
            )
        except errors.UniqueViolation as exc:
            raise PublishError("This page is being published already.") from exc
        conn.execute(
            "update publications set job_id = %(j)s where id = %(p)s", {"j": job.id, "p": row["id"]}
        )
    return publishing_state(org_id, build_id)


def start_vercel_many(
    org_id: UUID,
    pages: list[tuple[UUID, int]],
    user_id: UUID | None,
    override: bool,
) -> UUID:
    """Several approved pages of one brand to Vercel in one deployment (B7.3b): a publication per
    page (with any override), one job. Each page is checked as start_publish checks one; the
    caller has done so already, so a refusal here stops them all."""
    with transaction() as conn:
        publications: list[tuple[UUID, UUID, int]] = []
        brands: set[UUID] = set()
        for build_id, version in pages:
            build = _load(conn, org_id, build_id, lock=True)
            if build["page_version"] != version:
                raise PublishConflictError
            if build["status"] not in PUBLISHABLE:
                raise PublishError(f"{build['key']} isn't approved.")
            pending = conn.execute(
                "select 1 from publications where build_id = %(b)s and status = 'pending'",
                {"b": build_id},
            ).fetchone()
            if pending:
                raise PublishError(f"{build['key']} is being published already.")
            found = _blockers(build)
            if not gate.can_publish(found, override=override):
                raise PublishError(f"{build['key']} can't be published: " + found[0].message)
            brands.add(build["brand_id"])
            row = conn.execute(
                """
                insert into publications (org_id, build_id, destination, status, gate_overridden,
                                          override_reasons, details, created_by)
                values (%(o)s, %(b)s, 'vercel', 'pending', %(over)s, %(reasons)s, %(details)s,
                        %(u)s)
                returning id
                """,
                {
                    "o": org_id, "b": build_id, "over": bool(found),
                    "reasons": Jsonb([b.code for b in found]) if found else None,
                    "details": Jsonb({"page_version": version}), "u": user_id,
                },
            ).fetchone()  # fmt: skip
            assert row is not None
            publications.append((build_id, row["id"], version))
        if len(brands) != 1:
            raise PublishError("One deployment carries one brand's pages.")
        if not conn.execute(
            "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
        ).fetchone():
            raise PublishError("Connect Vercel in Settings first.")
        first, *rest = publications
        try:
            job, _ = queue.enqueue(
                org_id=org_id,
                kind=PUBLISH_KINDS["vercel"],
                payload={
                    "build_id": str(first[0]),
                    "publication_id": str(first[1]),
                    "page_version": first[2],
                    "also": [
                        {"build_id": str(b), "publication_id": str(pub), "page_version": v}
                        for b, pub, v in rest
                    ],
                },
                created_by=user_id,
                dedupe_key=f"publish:{first[0]}",
                build_id=first[0],
                max_attempts=1,
                conn=conn,
            )
        except errors.UniqueViolation as exc:
            raise PublishError("These pages are being published already.") from exc
        conn.execute(
            "update publications set job_id = %(j)s where id = any(%(p)s)",
            {"j": job.id, "p": [pub for _, pub, _ in publications]},
        )
    return job.id


def start_unpublish(
    org_id: UUID, build_id: UUID, user_id: UUID | None, destination: str = "vercel"
) -> PublishingState:
    """Queues taking the page down from Vercel (the brand's other pages stay up; D89), or removing
    its draft page from the brand's Shopify store (editable: every editable draft of it, B5.1);
    recorded as a publication of its own."""
    shopify_draft = destination in ("shopify_page", "shopify_editable")
    with transaction() as conn:
        _load(conn, org_id, build_id, lock=True)
        in_test = None if shopify_draft else split_tests.active_test_for(conn, org_id, build_id)
        if in_test:
            raise PublishError(in_test)
        latest = conn.execute(
            """
            select status from publications
            where build_id = %(b)s and org_id = %(o)s and destination = %(d)s
              and status in ('succeeded', 'unpublished', 'pending')
            order by created_at desc limit 1
            """,
            {"b": build_id, "o": org_id, "d": destination},
        ).fetchone()
        if latest is None or latest["status"] == "unpublished":
            raise PublishError(
                "This page has no Shopify draft to remove."
                if shopify_draft
                else "This page isn't live, so there's nothing to unpublish."
            )
        if latest["status"] == "pending":
            raise PublishError("This page is being published already.")
        row = conn.execute(
            """
            insert into publications (org_id, build_id, destination, status, details, created_by)
            values (%(o)s, %(b)s, %(d)s, 'pending', %(details)s, %(u)s)
            returning id
            """,
            {
                "o": org_id, "b": build_id, "d": destination,
                "details": Jsonb({"action": "unpublish"}), "u": user_id,
            },
        ).fetchone()  # fmt: skip
        assert row is not None
        try:
            job, _ = queue.enqueue(
                org_id=org_id,
                kind="unpublish_shopify_page" if shopify_draft else "unpublish_vercel",
                payload={
                    "build_id": str(build_id),
                    "publication_id": str(row["id"]),
                    **({"destination": destination} if destination == "shopify_editable" else {}),
                },
                created_by=user_id,
                dedupe_key=f"publish:{build_id}",
                build_id=build_id,
                max_attempts=1,
                conn=conn,
            )
        except errors.UniqueViolation as exc:
            raise PublishError("This page is being published already.") from exc
        conn.execute(
            "update publications set job_id = %(j)s where id = %(p)s", {"j": job.id, "p": row["id"]}
        )
    return publishing_state(org_id, build_id)


# ── A brand's site (B15.6b, D172) ─────────────────────────────────────────────


class SiteNotFoundError(Exception):
    """No such brand in the org."""


def site_state(org_id: UUID, brand_id: UUID) -> SiteState:
    """The brand's pages live on Vercel, an Update live pages running, and the last one that
    finished (for the brand's Tracking tab)."""
    with read() as conn:
        brand = conn.execute(
            "select 1 from brands where id = %(b)s and org_id = %(o)s and deleted_at is null",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        if brand is None:
            raise SiteNotFoundError
        connected = conn.execute(
            "select 1 from integrations where org_id = %(o)s and kind = 'vercel'", {"o": org_id}
        ).fetchone()
        live = conn.execute(
            """
            select * from (
              select distinct on (p.build_id) p.build_id, b.key, p.status, p.url
              from publications p join builds b on b.id = p.build_id
              where p.org_id = %(o)s and b.brand_id = %(b)s and b.deleted_at is null
                and p.destination = 'vercel' and p.status in ('succeeded', 'unpublished')
              order by p.build_id, p.created_at desc
            ) latest where status = 'succeeded' and url is not null order by key
            """,
            {"o": org_id, "b": brand_id},
        ).fetchall()
        published = conn.execute(
            """
            select max(p.created_at) as at from publications p join builds b on b.id = p.build_id
            where p.org_id = %(o)s and b.brand_id = %(b)s and p.destination = 'vercel'
              and p.status in ('succeeded', 'unpublished')
            """,
            {"o": org_id, "b": brand_id},
        ).fetchone()
        jobs = conn.execute(
            """
            select id, status, error, finished_at from jobs
            where org_id = %(o)s and kind = 'site_update' and payload->>'brand_id' = %(b)s
            order by created_at desc limit 5
            """,
            {"o": org_id, "b": str(brand_id)},
        ).fetchall()
    running = next((j for j in jobs if j["status"] in ("queued", "running")), None)
    finished = next((j for j in jobs if j["status"] in ("succeeded", "failed", "cancelled")), None)
    last = None
    if finished and finished["finished_at"]:
        error = (finished["error"] or {}).get("message") if finished["status"] == "failed" else None
        last = SiteUpdate(
            status=finished["status"], finished_at=finished["finished_at"], error=error
        )
    updated = next((j["finished_at"] for j in jobs if j["status"] == "succeeded"), None)
    times = [t for t in (published["at"] if published else None, updated) if t is not None]
    return SiteState(
        brand_id=brand_id,
        vercel_connected=connected is not None,
        live=[LivePage(build_id=r["build_id"], key=r["key"], url=r["url"]) for r in live],
        job_id=running["id"] if running else None,
        last_update=last,
        deployed_at=max(times) if times else None,
    )


def start_site_update(org_id: UUID, brand_id: UUID, user_id: UUID | None) -> SiteState:
    """Queues Update live pages: the brand's site deployed again with its codes as they are now."""
    state = site_state(org_id, brand_id)
    if not state.vercel_connected:
        raise PublishError("Connect Vercel in Settings first.")
    if not state.live:
        raise PublishError("None of this brand's pages is live on Vercel yet.")
    queue.enqueue(
        org_id=org_id,
        kind="site_update",
        payload={"brand_id": str(brand_id)},
        created_by=user_id,
        dedupe_key=f"site:{brand_id}",
        max_attempts=1,
    )
    return site_state(org_id, brand_id)
