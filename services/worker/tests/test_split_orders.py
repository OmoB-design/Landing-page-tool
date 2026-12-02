"""Tracing an order to a split test version (B8.2, D153)."""

from datetime import UTC, datetime

from app.engines.split_orders import Visit, trace, visit_tag

AT = datetime(2026, 12, 1, 12, tzinfo=UTC)


def visit(landing: str | None = None, ref: str | None = None, utm: str | None = None) -> Visit:
    return Visit(occurred_at=AT, landing_page=landing, referral_code=ref, utm_content=utm)


def test_the_referral_code_comes_first() -> None:
    assert visit_tag(visit(ref="bre-t1-b", landing="https://brez.com/p?lp_v=bre-t2-a")) == (
        "bre-t1",
        "b",
        "ref",
    )


def test_the_landing_page_and_a_discount_links_redirect_carry_the_version() -> None:
    assert visit_tag(visit(landing="https://brez.com/products/x?utm_source=meta&lp_v=bre-t1-a"))[
        :2
    ] == ("bre-t1", "a")  # type: ignore[index]
    discount = (
        "https://brez.com/discount/TEN?redirect=%2Fproducts%2Fx%3Futm_source%3Dmeta"
        "%26lp_v%3Dbre-t12-c"
    )
    assert visit_tag(visit(landing=discount)) == ("bre-t12", "c", "landing")


def test_utm_content_is_the_last_resort_and_other_values_are_ignored() -> None:
    assert visit_tag(visit(utm="BRE-T3-D")) == ("bre-t3", "d", "utm")
    assert (
        visit_tag(visit(ref="influencer22", utm="ad7", landing="https://brez.com/?lp_v=x")) is None
    )


def test_the_visit_that_led_to_the_order_comes_before_the_first_visit() -> None:
    first = visit(ref="bre-t1-a")
    last = visit(landing="https://brez.com/p?lp_v=bre-t1-b")
    traced = trace(last, first)
    assert traced is not None and (traced.path, traced.letter, traced.how) == (
        "bre-t1",
        "b",
        "landing",
    )
    direct = visit(landing="https://brez.com/")
    came_back = trace(direct, first)
    assert came_back is not None and came_back.letter == "a"  # came back directly later
    assert trace(direct, None) is None and trace(None, None) is None
