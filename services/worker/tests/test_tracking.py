"""Tracking codes on a brand's pages (B15.6b, D172)."""

from app.engines import tracking
from app.engines.tracking import Tracking
from app.publish import site

PAGE = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Velo</title></head>'
    '<body class="lp"><header>Velo</header><main>Ride</main></body></html>'
)
ALL = Tracking.checked(
    meta_pixel_id="1234567890123456",
    ga4_id="G-ABC123XYZ",
    gtm_id="GTM-K9X2PQ",
    tiktok_pixel_id="C4ABCDEFGHIJKLMNOPQR",
    head_code='<script src="https://consent.example/cmp.js"></script>',
)


def test_checked_keeps_only_codes_in_the_right_format() -> None:
    codes = Tracking.checked(
        meta_pixel_id=" 1234567890 ",
        ga4_id="UA-1234-1",
        gtm_id="gtm-abc123",
        tiktok_pixel_id="C4ABCDEFGHIJKLMNOPQR",
        head_code="   ",
    )
    assert codes == Tracking(meta_pixel_id="1234567890", tiktok_pixel_id="C4ABCDEFGHIJKLMNOPQR")
    assert codes.names() == ["Meta Pixel", "TikTok Pixel"]
    assert Tracking.checked(head_code="x" * (tracking.HEAD_CODE_MAX + 1)).empty()


def test_no_codes_leaves_the_page_as_it_is() -> None:
    assert tracking.apply(PAGE, None) == PAGE
    assert tracking.apply(PAGE, Tracking()) == PAGE


def test_custom_code_comes_first_after_the_charset_then_the_pixels() -> None:
    out = tracking.apply(PAGE, ALL)
    head = out[out.index("<head>") : out.index("</head>")]
    assert head.index('<meta charset="utf-8">') < head.index(tracking.HEAD_START)
    order = [
        head.index("consent.example/cmp.js"),
        head.index("fbq('init','1234567890123456')"),
        head.index("gtag/js?id=G-ABC123XYZ"),
        head.index("'dataLayer','GTM-K9X2PQ')"),
        head.index("ttq.load('C4ABCDEFGHIJKLMNOPQR')"),
    ]
    assert order == sorted(order)
    assert "<title>Velo</title>" in head  # the rest of the head is untouched


def test_the_codes_follow_the_charset_wherever_it_sits_in_the_head() -> None:
    page = (
        "<!DOCTYPE html><html><head>\n<!-- made in Figma --><title>Velo</title>"
        '<meta charset="utf-8"/></head><body><p>Hi</p><meta charset="x"></body></html>'
    )
    out = tracking.apply(page, ALL)
    assert '<meta charset="utf-8"/>' + tracking.HEAD_START in out
    # a page whose head has no charset: the codes open the head
    bare = page.replace('<meta charset="utf-8"/>', "")
    assert "<head>" + tracking.HEAD_START in tracking.apply(bare, ALL)


def test_noscript_fallbacks_go_just_inside_the_body() -> None:
    out = tracking.apply(PAGE, ALL)
    body = out[out.index('<body class="lp">') + len('<body class="lp">') :]
    assert body.startswith(tracking.BODY_START + "<noscript><iframe")
    assert "ns.html?id=GTM-K9X2PQ" in body
    assert "facebook.com/tr?id=1234567890123456&amp;ev=PageView" in body
    assert "<header>Velo</header>" in body  # <header> is not mistaken for <head>


def test_adding_the_codes_again_replaces_them() -> None:
    once = tracking.apply(PAGE, ALL)
    assert tracking.apply(once, ALL) == once
    changed = tracking.apply(once, Tracking.checked(ga4_id="G-NEW12345"))
    assert "G-NEW12345" in changed
    assert "fbq(" not in changed and "GTM-K9X2PQ" not in changed
    assert tracking.apply(once, None) == PAGE  # removed codes come off again


def test_a_page_without_a_head_gets_one() -> None:
    bare = "<!doctype html><body><p>Hi</p></body>"
    out = tracking.apply(bare, Tracking.checked(ga4_id="G-AB12CD"))
    assert out.startswith("<!doctype html><head>" + tracking.HEAD_START)
    assert out.endswith("<body><p>Hi</p></body>")


def test_custom_code_is_kept_exactly_as_written() -> None:
    code = "<script>window.x = {a: 1};</script>\n<meta name='verify' content=\"a&b\">"
    out = tracking.apply(PAGE, Tracking.checked(head_code=code))
    assert code in out
    assert tracking.BODY_START not in out  # no pixels, no fallbacks


def test_the_site_carries_the_codes_on_every_page_but_not_the_test_choosers() -> None:
    from app.engines import split

    test = split.SiteTest("t1", "vel-t1", "split", (("a", "VEL-1"), ("b", "VEL-2")), ())
    files = site.files(
        {"VEL-1": PAGE, "VEL-2": PAGE, "VEL-3": PAGE},
        [test],
        "https://api.example",
        Tracking.checked(meta_pixel_id="1234567890"),
    )
    for name in ("vel-1.html", "vel-2.html", "vel-3.html"):
        assert b"fbq('init','1234567890')" in files[name]
    chooser = next(data for path, data in files.items() if "vel-t1" in path)
    assert b"fbq(" not in chooser
    without = site.files({"VEL-1": PAGE})
    assert b"lp:tracking" not in without["vel-1.html"]
