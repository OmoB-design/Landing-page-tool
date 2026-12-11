"""Job kinds the worker knows how to run."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel

from app.jobs.context import JobContext
from app.jobs.kinds import (
    agent_turn,
    brand_assets,
    brand_autofetch,
    build,
    export,
    image_ai,
    mobile_optimize,
    noop_demo,
    offer_apply,
    product_briefing,
    product_fidelity,
    product_pull,
    publish_shopify,
    publish_shopify_editable,
    publish_vercel,
    qa,
    redraft,
    shopify_layout_check,
    site_update,
    split_test_deploy,
    split_test_orders,
    template_analyze,
    template_clone,
)

Handler = Callable[[JobContext], dict[str, Any] | None]


@dataclass(frozen=True)
class JobKind:
    name: str
    title: str
    handler: Handler
    payload_model: type[BaseModel]
    # Whether users may start it through POST /jobs (others are started by the worker itself).
    user_startable: bool = False
    max_attempts: int = 2
    # Paid jobs: a second identical request while one is queued or running returns that job.
    dedupe: Callable[[Any], str] | None = None


KINDS: dict[str, JobKind] = {
    kind.name: kind
    for kind in [
        JobKind(
            name="noop_demo",
            title="Demo job",
            handler=noop_demo.run,
            payload_model=noop_demo.NoopDemoPayload,
            user_startable=True,
        ),
        JobKind(
            name="brand_autofetch",
            title="Brand details",
            handler=brand_autofetch.run,
            payload_model=brand_autofetch.BrandAutofetchPayload,
            user_startable=True,
        ),
        JobKind(
            name="brand_assets",
            title="Brand logo",
            handler=brand_assets.run,
            payload_model=brand_assets.BrandAssetsPayload,
            user_startable=True,
        ),
        JobKind(
            name="product_pull",
            title="Product details",
            handler=product_pull.run,
            payload_model=product_pull.ProductPullPayload,
            user_startable=True,
            dedupe=product_pull.dedupe_key,
        ),
        JobKind(
            name="product_briefing",
            title="Product briefing",
            handler=product_briefing.run,
            payload_model=product_briefing.ProductBriefingPayload,
            user_startable=True,
            dedupe=product_briefing.dedupe_key,
        ),
        JobKind(
            name="export",
            title="Page download",
            handler=export.run,
            payload_model=export.ExportPayload,
            user_startable=True,
            dedupe=export.dedupe_key,
        ),
        # Created with its build by POST /builds. Retries resume from the last checkpoint.
        JobKind(
            name="build",
            title="Page build",
            handler=build.run,
            payload_model=build.BuildPayload,
            max_attempts=3,
        ),
        # Started by the review desk (POST /builds/{id}/redraft), which checks the page first.
        # One attempt: a lost worker means trying again from the desk, not paying twice.
        JobKind(
            name="redraft",
            title="Redraft",
            handler=redraft.run,
            payload_model=redraft.RedraftPayload,
            max_attempts=1,
            dedupe=redraft.dedupe_key,
        ),
        # Started by POST /builds/{id}/offer, a batch's offer change or variants (B7.3a, D147):
        # shares the redraft's one-at-a-time key. One attempt: a lost worker means asking again.
        JobKind(
            name="offer_apply",
            title="Change the offer",
            handler=offer_apply.run,
            payload_model=offer_apply.OfferApplyPayload,
            max_attempts=1,
            dedupe=offer_apply.dedupe_key,
        ),
        # Started by POST /builds/{id}/agent (B3.1c, D106): a request to Buddy; shares the
        # redraft's one-at-a-time key, so a page never has both running.
        JobKind(
            name="agent_turn",
            title="Buddy",
            handler=agent_turn.run,
            payload_model=agent_turn.AgentPayload,
            max_attempts=1,
            dedupe=agent_turn.dedupe_key,
        ),
        # The image studio's AI pictures (B3.2b, D110): one at a time per image; the page stays
        # editable while they're made.
        JobKind(
            name="image_generate",
            title="New picture",
            handler=image_ai.run_generate,
            payload_model=image_ai.ImagePayload,
            max_attempts=1,
            dedupe=image_ai.dedupe_key,
        ),
        JobKind(
            name="image_edit",
            title="Picture edit",
            handler=image_ai.run_edit,
            payload_model=image_ai.ImagePayload,
            max_attempts=1,
            dedupe=image_ai.dedupe_key,
        ),
        # Match product everywhere (B3.2c, D116): the product check, and with `fix` the match.
        JobKind(
            name="product_fidelity",
            title="Match product",
            handler=product_fidelity.run,
            payload_model=product_fidelity.FidelityPayload,
            max_attempts=1,
            dedupe=product_fidelity.dedupe_key,
        ),
        # Fix for phone (B3.3b, D112): Claude's phone-only CSS; one at a time per page.
        JobKind(
            name="mobile_optimize",
            title="Fix for phone",
            handler=mobile_optimize.run,
            payload_model=mobile_optimize.PhonePayload,
            max_attempts=1,
            dedupe=mobile_optimize.dedupe_key,
        ),
        # The preview check (B3.3a, D111): queued when a build finishes and from Refresh.
        JobKind(
            name="qa",
            title="Preview check",
            handler=qa.run,
            payload_model=qa.QaPayload,
            max_attempts=2,
            dedupe=qa.dedupe_key,
        ),
        # Started by POST /builds/{id}/publish, which checks the gate and records the publication.
        JobKind(
            name="publish_vercel",
            title="Publish to Vercel",
            handler=publish_vercel.run,
            payload_model=publish_vercel.PublishVercelPayload,
            max_attempts=1,
            dedupe=publish_vercel.dedupe_key,
        ),
        JobKind(
            name="publish_shopify_page",
            title="Publish to Shopify",
            handler=publish_shopify.run,
            payload_model=publish_shopify.PublishShopifyPayload,
            max_attempts=1,
        ),
        JobKind(
            name="shopify_layout_check",
            title="Check the Shopify layout",
            handler=shopify_layout_check.run,
            payload_model=shopify_layout_check.ShopifyLayoutCheckPayload,
            max_attempts=1,
        ),
        JobKind(
            name="publish_shopify_editable",
            title="Publish editable sections to Shopify",
            handler=publish_shopify_editable.run,
            payload_model=publish_shopify_editable.PublishEditablePayload,
            max_attempts=1,
        ),
        JobKind(
            name="unpublish_vercel",
            title="Unpublish from Vercel",
            handler=publish_vercel.run_unpublish,
            payload_model=publish_vercel.UnpublishVercelPayload,
            max_attempts=1,
        ),
        # Started by POST /split-tests (start), …/end and …/retry (B8.1a, D151). Free.
        # Started every ten minutes by the job loop, on opening a test, and by Check now (B8.2).
        # Free.
        JobKind(
            name="split_test_orders",
            title="Split test purchases",
            handler=split_test_orders.run,
            payload_model=split_test_orders.SplitTestOrdersPayload,
            max_attempts=1,
            dedupe=split_test_orders.dedupe_key,
        ),
        # Started by POST /brands/{id}/site (B15.6b, D172): Update live pages.
        JobKind(
            name="site_update",
            title="Update live pages",
            handler=site_update.run,
            payload_model=site_update.SiteUpdatePayload,
            max_attempts=1,
            dedupe=site_update.dedupe_key,
        ),
        JobKind(
            name="split_test_deploy",
            title="Split test link",
            handler=split_test_deploy.run,
            payload_model=split_test_deploy.SplitTestDeployPayload,
            max_attempts=1,
        ),
        # Started by POST /builds/{id}/unpublish with destination shopify_page.
        # Started by POST /templates/clone, which checks the clone terms and flag first. Free,
        # but one attempt: the user can clone again from the screen.
        JobKind(
            name="template_clone",
            title="Page clone",
            handler=template_clone.run,
            payload_model=template_clone.TemplateClonePayload,
            max_attempts=1,
        ),
        # Queued by template_clone, and by POST /templates/{id}/analyse. One paid Claude call;
        # one attempt, so a lost worker never pays twice.
        JobKind(
            name="template_analyze",
            title="Page analysis",
            handler=template_analyze.run,
            payload_model=template_analyze.TemplateAnalyzePayload,
            max_attempts=1,
            dedupe=template_analyze.dedupe_key,
        ),
        JobKind(
            name="unpublish_shopify_page",
            title="Remove the Shopify draft",
            handler=publish_shopify.run_unpublish,
            payload_model=publish_shopify.UnpublishShopifyPayload,
            max_attempts=1,
        ),
    ]
}
