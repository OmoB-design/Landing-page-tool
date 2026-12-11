"""`split_test_deploy` (B8.1a, D151): deploys a brand's Vercel site again with its split tests,
to start one (its link, chooser and counting go up) or end one (its link sends everyone to the
winner).

1. The brand's live pages are packed as they were published (their kept exports).
2. The site is deployed with every one of the brand's tests (`split_tests.site_tests`).
3. The test's link is opened once, to be sure it answers.
4. A starting test is running from then on (its link recorded); an ending one has ended.

If it fails, a starting test is marked failed with the reason (Try again or delete it), and an
ending one goes on running without a winner.
"""

from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict

from app import brand_tracking, publishing, split_tests, vault
from app.db import transaction
from app.engines import split
from app.jobs.context import JobContext
from app.jobs.errors import JobInterrupted, UserFacingError
from app.jobs.kinds import publish_vercel
from app.pipeline.runtime import BUCKET
from app.providers import storage
from app.providers.vercel import VercelError, production_host
from app.publish import site

TOTAL = 4
FAILED = "Something went wrong while updating the brand's site."


class SplitTestDeployPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    test_id: UUID


def run(ctx: JobContext) -> dict[str, Any]:
    payload = SplitTestDeployPayload.model_validate(ctx.job.payload)
    org_id = ctx.job.org_id
    try:
        return _deploy(ctx, org_id, payload.test_id)
    except storage.StorageError as exc:
        _failed(org_id, payload.test_id, publish_vercel.STORAGE_FAILED)
        raise UserFacingError(publish_vercel.STORAGE_FAILED, code="storage") from exc
    except VercelError as exc:
        _failed(org_id, payload.test_id, exc.message)
        raise UserFacingError(exc.message, code="vercel") from exc
    except UserFacingError as exc:
        _failed(org_id, payload.test_id, exc.message)
        raise
    except JobInterrupted:
        raise  # the worker is stopping: the job goes back to the queue and resumes
    except Exception:
        _failed(org_id, payload.test_id, FAILED)
        raise


def _failed(org_id: UUID, test_id: UUID, message: str) -> None:
    """A test that was starting didn't start; one that was ending goes on running."""
    with transaction() as conn:
        conn.execute(
            """
            update split_tests set
              status = case status when 'starting' then 'failed'
                                   when 'ending' then 'running' else status end,
              winner_letter = case when status = 'ending' then null else winner_letter end,
              winner_build_id = case when status = 'ending' then null else winner_build_id end,
              error = %(m)s
            where id = %(t)s and org_id = %(o)s
            """,
            {"m": message, "t": test_id, "o": org_id},
        )


def _deploy(ctx: JobContext, org_id: UUID, test_id: UUID) -> dict[str, Any]:
    with transaction() as conn:
        test = conn.execute(
            """
            select t.id, t.status, t.number, t.brand_id, t.winner_letter, br.prefix
            from split_tests t join brands br on br.id = t.brand_id
            where t.id = %(t)s and t.org_id = %(o)s
            """,
            {"t": test_id, "o": org_id},
        ).fetchone()
        if test is None:
            raise UserFacingError("That test isn't there any more.", code="test_missing")
        if test["status"] not in ("starting", "ending"):
            return {"test_id": str(test_id), "skipped": test["status"]}
        integration = conn.execute(
            "select vault_secret_id, meta from integrations "
            "where org_id = %(o)s and kind = 'vercel'",
            {"o": org_id},
        ).fetchone()
        token = vault.read(conn, integration["vault_secret_id"]) if integration else None
        live = publish_vercel._brand_pages(conn, org_id, test["brand_id"], [])
    if integration is None or not token:
        raise UserFacingError("Vercel isn't connected any more. Connect it in Settings.")
    events = split_tests.events_url()
    if test["status"] == "starting" and events is None:
        raise UserFacingError(split_tests.NO_ADDRESS)
    pages = {key: storage.download(BUCKET, path).decode("utf-8") for key, path in live.items()}
    ctx.progress("Packed the brand's pages", data={"step": 1, "total": TOTAL})

    meta = dict(integration["meta"] or {})
    client = publishing.vercel_client(token, meta.get("team_id"))
    try:
        project = publish_vercel._project(client, meta, test["brand_id"], test["prefix"])
        with transaction() as conn:
            conn.execute(
                "update integrations set meta = %(m)s where org_id = %(o)s and kind = 'vercel'",
                {"m": Jsonb(meta), "o": org_id},
            )
            tests = split_tests.site_tests(conn, org_id, test["brand_id"])
            codes = brand_tracking.load(conn, org_id, test["brand_id"])
        files = site.files(pages, tests, events, codes)
        uploads = [client.upload(path, data) for path, data in files.items()]
        deployment = client.deploy(project, uploads)
        ctx.progress("Deploying the brand's site on Vercel", data={"step": 2, "total": TOTAL})
        ready = client.wait_ready(str(deployment["id"]))
    finally:
        client.close()
    host = production_host(ready, project)
    link = f"https://{host}/{split.link_path(test['prefix'], test['number'])}"
    ctx.progress("Vercel finished the deployment", data={"step": 3, "total": TOTAL},
                 check_stop=False)  # fmt: skip

    status = publish_vercel._answers(link)
    if status != 200:
        raise UserFacingError(
            f"Vercel deployed the site, but {link} answered {status or 'nothing'}. Try again in "
            "a minute."
        )
    starting = test["status"] == "starting"
    with transaction() as conn:
        if starting:
            conn.execute(
                """
                update split_tests set status = 'running', started_at = now(), url = %(u)s,
                       error = null
                where id = %(t)s and org_id = %(o)s and status = 'starting'
                """,
                {"u": link, "t": test_id, "o": org_id},
            )
        else:
            conn.execute(
                """
                update split_tests set status = 'ended', ended_at = now(), url = %(u)s,
                       error = null
                where id = %(t)s and org_id = %(o)s and status = 'ending'
                """,
                {"u": link, "t": test_id, "o": org_id},
            )
    done = (
        "The test is live"
        if starting
        else f"Everyone now sees version {str(test['winner_letter']).upper()}"
    )
    ctx.progress(done, data={"step": 4, "total": TOTAL}, check_stop=False)
    return {"test_id": str(test_id), "url": link, "project": project}
