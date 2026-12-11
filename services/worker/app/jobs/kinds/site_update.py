"""`site_update` (B15.6b, D172): the brand's site on Vercel deployed again as it is, so a change to
its tracking codes reaches every live page now (Update live pages, on the brand's Tracking tab).

The deployment carries what any publish carries (D87, D151): every live page of the brand from
its stored copy, its split tests, and its tracking codes as they are now. No page changes.
"""

from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict

from app import brand_tracking, publishing, split_tests, vault
from app.db import transaction
from app.jobs.context import JobContext
from app.jobs.errors import UserFacingError
from app.jobs.kinds import publish_vercel
from app.pipeline.runtime import BUCKET
from app.providers import storage
from app.providers.vercel import VercelError, production_host
from app.publish import site

TOTAL = 3
NOTHING_LIVE = "None of this brand's pages is live on Vercel, so there's nothing to update."


class SiteUpdatePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brand_id: UUID


def dedupe_key(payload: SiteUpdatePayload) -> str:
    return f"site:{payload.brand_id}"


def run(ctx: JobContext) -> dict[str, Any]:
    payload = SiteUpdatePayload.model_validate(ctx.job.payload)
    try:
        return _deploy(ctx, ctx.job.org_id, payload.brand_id)
    except storage.StorageError as exc:
        raise UserFacingError(publish_vercel.STORAGE_FAILED, code="storage") from exc
    except VercelError as exc:
        raise UserFacingError(exc.message, code="vercel") from exc


def _deploy(ctx: JobContext, org_id: UUID, brand_id: UUID) -> dict[str, Any]:
    with transaction() as conn:
        brand = conn.execute(
            "select id, prefix from brands "
            "where id = %(b)s and org_id = %(o)s and deleted_at is null",
            {"b": brand_id, "o": org_id},
        ).fetchone()
        if brand is None:
            raise UserFacingError("That brand isn't there any more.", code="brand_missing")
        integration = conn.execute(
            "select vault_secret_id, meta from integrations "
            "where org_id = %(o)s and kind = 'vercel'",
            {"o": org_id},
        ).fetchone()
        token = vault.read(conn, integration["vault_secret_id"]) if integration else None
        live = publish_vercel._brand_pages(conn, org_id, brand_id, [])
    if integration is None or not token:
        raise UserFacingError("Vercel isn't connected any more. Connect it in Settings.")
    if not live:
        raise UserFacingError(NOTHING_LIVE, code="nothing_live")
    pages = {key: storage.download(BUCKET, path).decode("utf-8") for key, path in live.items()}
    packed = "Packed the live page" if len(pages) == 1 else f"Packed {len(pages)} live pages"
    ctx.progress(packed, data={"step": 1, "total": TOTAL})

    meta = dict(integration["meta"] or {})
    client = publishing.vercel_client(token, meta.get("team_id"))
    try:
        project = publish_vercel._project(client, meta, brand_id, brand["prefix"])
        with transaction() as conn:
            conn.execute(
                "update integrations set meta = %(m)s where org_id = %(o)s and kind = 'vercel'",
                {"m": Jsonb(meta), "o": org_id},
            )
            tests = split_tests.site_tests(conn, org_id, brand_id)
            codes = brand_tracking.load(conn, org_id, brand_id)
        files = site.files(pages, tests, split_tests.events_url(), codes)
        uploads = [client.upload(path, data) for path, data in files.items()]
        deployment = client.deploy(project, uploads)
        ctx.progress("Deploying the brand's site on Vercel", data={"step": 2, "total": TOTAL})
        ready = client.wait_ready(str(deployment["id"]))
    finally:
        client.close()
    host = production_host(ready, project)
    url = f"https://{host}/{site.page_path(sorted(pages)[0])}"
    status = publish_vercel._answers(url)
    if status != 200:
        raise UserFacingError(
            f"Vercel deployed the site, but {url} answered {status or 'nothing'}. Try again in "
            "a minute."
        )
    done = "The live page is updated" if len(pages) == 1 else f"{len(pages)} live pages updated"
    ctx.progress(done, data={"step": 3, "total": TOTAL}, check_stop=False)
    return {
        "brand_id": str(brand_id),
        "pages": len(pages),
        "project": project,
        "host": host,
        "codes": codes.names() if codes else [],
    }
