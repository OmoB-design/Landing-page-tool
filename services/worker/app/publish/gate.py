"""The publish gate (BUILD_SPEC §12.1, D4, D87). Pure.

Before every publish: copy the build couldn't write, high-risk claims, an offer price the store
won't charge (B7.2b), placeholder images, the template's product shot (B15.4a) and, for clones,
a residue score under the threshold or any mention of the source brand (B2.3) block it. The user
may publish anyway after confirming the reasons (recorded on the publication), except placeholder
images and the template's product shot, which can be published only while the org's testing
switch is on.
"""

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Blocker:
    code: str
    message: str
    # Whether "Publish anyway" may pass it.
    overridable: bool


def blockers(
    report: dict[str, Any],
    *,
    mock_images: bool,
    origin: str,
    allow_placeholders: bool,
    residue_min: int = 85,
) -> list[Blocker]:
    found: list[Blocker] = []
    copy_error = (report.get("copy") or {}).get("error")
    if copy_error:
        found.append(Blocker("copy_error", "Some copy is still in the template's words.", True))
    high = int((report.get("compliance") or {}).get("high_risk_count") or 0)
    if high:
        claims = "1 claim is" if high == 1 else f"{high} claims are"
        found.append(Blocker("claims", f"{claims} marked Fix in the claim check.", True))
    # B7.2b (D146): the page shows its offer's price, but nothing makes the store charge it.
    checkout = (((report.get("finalize") or {}).get("offer")) or {}).get("checkout_warning")
    if checkout:
        found.append(Blocker("offer_checkout", str(checkout), True))
    if mock_images:
        found.append(
            Blocker(
                "placeholder_images",
                "The page still has placeholder images."
                + (" Your testing switch allows publishing it." if allow_placeholders else ""),
                allow_placeholders,
            )
        )
    # B15.4a (D166): a product slot still showing the template's picture (its demo product or an
    # empty box). Like placeholders, only the testing switch lets it through. Pages checked before
    # B15.4a have no count until their next change, and aren't blocked.
    shots = int((report.get("images") or {}).get("template_product_shots") or 0)
    if shots:
        where = "1 product picture is" if shots == 1 else f"{shots} product pictures are"
        found.append(
            Blocker(
                "template_product_shot",
                f"The product shot is still the template's ({where} not your product's)."
                + (" Your testing switch allows publishing it." if allow_placeholders else ""),
                allow_placeholders,
            )
        )
    if origin == "cloned":
        score = (report.get("residue") or {}).get("score")
        if score is None:
            # D4, D96: a clone isn't published until its source leaks have been scored.
            found.append(
                Blocker(
                    "residue_unscored",
                    "The source brand hasn't been checked for on this page yet.",
                    False,
                )
            )
        else:
            counts = (report.get("residue") or {}).get("counts") or {}
            mentions = int(counts.get("brand") or 0)
            if mentions:
                # §12.1: any mention of the source brand on the page blocks, whatever the score.
                said = "once" if mentions == 1 else f"{mentions} times"
                found.append(
                    Blocker(
                        "source_brand",
                        f"The source brand's name is still on the page ({said}).",
                        True,
                    )
                )
            if float(score) < residue_min:
                found.append(
                    Blocker(
                        "residue",
                        f"Too much of the source page is left (leak score {score}, "
                        f"{residue_min} needed).",
                        True,
                    )
                )
    return found


def can_publish(found: list[Blocker], *, override: bool) -> bool:
    """Nothing blocks, or every blocker may be passed and the user chose to."""
    return all(b.overridable for b in found) and (override or not found)
