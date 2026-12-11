"""A brand's tracking codes on its pages (B15.6b, D172). Pure: HTML in, HTML out.

The brand's Meta Pixel, Google Analytics 4, Google Tag Manager and TikTok Pixel go in as each
vendor's own standard snippet (a page view on load), and its custom code as written. They are added
each time the brand's Vercel site is deployed (every live page, so a changed code reaches them all)
and to exports; never to previews or Shopify pages (the store's own apps track those, D90).

In `<head>`, just after the charset: the custom code first, so a consent tool pasted there can hold
the pixels back, then the pixels. The `<noscript>` fallbacks go just inside `<body>`. Each block is
marked, and adding the codes again replaces it, so a page never carries them twice.
"""

import re
from dataclasses import dataclass

META_PIXEL = re.compile(r"^[0-9]{6,20}$")
GA4 = re.compile(r"^G-[A-Z0-9]{4,20}$")
GTM = re.compile(r"^GTM-[A-Z0-9]{4,12}$")
TIKTOK_PIXEL = re.compile(r"^[A-Z0-9]{10,30}$")
HEAD_CODE_MAX = 20_000

HEAD_START, HEAD_END = "<!-- lp:tracking -->", "<!-- /lp:tracking -->"
BODY_START, BODY_END = "<!-- lp:tracking-noscript -->", "<!-- /lp:tracking-noscript -->"


@dataclass(frozen=True)
class Tracking:
    """A brand's codes, each checked (one in the wrong format is left out, never added)."""

    meta_pixel_id: str | None = None
    ga4_id: str | None = None
    gtm_id: str | None = None
    tiktok_pixel_id: str | None = None
    head_code: str | None = None

    @classmethod
    def checked(
        cls,
        meta_pixel_id: str | None = None,
        ga4_id: str | None = None,
        gtm_id: str | None = None,
        tiktok_pixel_id: str | None = None,
        head_code: str | None = None,
    ) -> "Tracking":
        def ok(value: str | None, pattern: re.Pattern[str]) -> str | None:
            value = (value or "").strip()
            return value if pattern.fullmatch(value) else None

        code = (head_code or "").strip()
        return cls(
            meta_pixel_id=ok(meta_pixel_id, META_PIXEL),
            ga4_id=ok(ga4_id, GA4),
            gtm_id=ok(gtm_id, GTM),
            tiktok_pixel_id=ok(tiktok_pixel_id, TIKTOK_PIXEL),
            head_code=code if code and len(code) <= HEAD_CODE_MAX else None,
        )

    def empty(self) -> bool:
        return not (
            self.meta_pixel_id
            or self.ga4_id
            or self.gtm_id
            or self.tiktok_pixel_id
            or self.head_code
        )

    def names(self) -> list[str]:
        """What the page carries, in plain words (for progress lines and reports)."""
        named = [
            ("Meta Pixel", self.meta_pixel_id),
            ("Google Analytics", self.ga4_id),
            ("Google Tag Manager", self.gtm_id),
            ("TikTok Pixel", self.tiktok_pixel_id),
            ("custom code", self.head_code),
        ]
        return [name for name, value in named if value]


# Each vendor's standard snippet (as their setup pages give it), with the id put in. The ids are
# checked against the patterns above, so they are safe inside the scripts and addresses.


def _meta(pixel: str) -> str:
    return (
        "<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?"
        "n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;"
        "n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;"
        "t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,"
        "document,'script','https://connect.facebook.net/en_US/fbevents.js');"
        f"fbq('init','{pixel}');fbq('track','PageView');</script>"
    )


def _meta_noscript(pixel: str) -> str:
    return (
        '<noscript><img height="1" width="1" style="display:none" alt="" '
        f'src="https://www.facebook.com/tr?id={pixel}&amp;ev=PageView&amp;noscript=1"></noscript>'
    )


def _ga4(measurement: str) -> str:
    return (
        f'<script async src="https://www.googletagmanager.com/gtag/js?id={measurement}"></script>'
        "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
        f"gtag('js',new Date());gtag('config','{measurement}');</script>"
    )


def _gtm(container: str) -> str:
    return (
        "<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),"
        "event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),"
        "dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js"
        f"?id='+i+dl;f.parentNode.insertBefore(j,f);}})(window,document,'script','dataLayer',"
        f"'{container}');</script>"
    )


def _gtm_noscript(container: str) -> str:
    return (
        f'<noscript><iframe src="https://www.googletagmanager.com/ns.html?id={container}" '
        'height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>'
    )


def _tiktok(pixel: str) -> str:
    return (
        "<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];"
        'ttq.methods=["page","track","identify","instances","debug","on","off","once","ready",'
        '"alias","group","enableCookie","disableCookie","holdConsent","revokeConsent",'
        '"grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat('
        "Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)"
        "ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],"
        "n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},"
        'ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",'
        "o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},"
        "ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("
        '"script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;'
        'e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};'
        f"ttq.load('{pixel}');ttq.page();}}(window,document,'ttq');</script>"
    )


def head_html(tracking: Tracking) -> str:
    """What goes in `<head>`: the custom code, then the pixels; empty when there are none."""
    parts = [
        tracking.head_code or "",
        _meta(tracking.meta_pixel_id) if tracking.meta_pixel_id else "",
        _ga4(tracking.ga4_id) if tracking.ga4_id else "",
        _gtm(tracking.gtm_id) if tracking.gtm_id else "",
        _tiktok(tracking.tiktok_pixel_id) if tracking.tiktok_pixel_id else "",
    ]
    inner = "\n".join(part for part in parts if part)
    return f"{HEAD_START}\n{inner}\n{HEAD_END}" if inner else ""


def body_html(tracking: Tracking) -> str:
    """The `<noscript>` fallbacks that go just inside `<body>`; empty when there are none."""
    parts = [
        _gtm_noscript(tracking.gtm_id) if tracking.gtm_id else "",
        _meta_noscript(tracking.meta_pixel_id) if tracking.meta_pixel_id else "",
    ]
    inner = "".join(part for part in parts if part)
    return f"{BODY_START}{inner}{BODY_END}" if inner else ""


_HEAD_OPEN = re.compile(r"<head(?:\s[^>]*)?>", re.IGNORECASE)
_BODY_OPEN = re.compile(r"<body(?:\s[^>]*)?>", re.IGNORECASE)
_HEAD_CLOSE = re.compile(r"</head\s*>|<body[\s>]", re.IGNORECASE)
_CHARSET = re.compile(r"<meta\s[^>]*charset[^>]*>", re.IGNORECASE)


def _strip(html: str, start: str, end: str) -> str:
    """The page without an earlier block between these markers."""
    at = html.find(start)
    if at < 0:
        return html
    stop = html.find(end, at)
    return html if stop < 0 else html[:at] + html[stop + len(end) :]


def strip(html: str) -> str:
    """The page without the codes added before."""
    return _strip(_strip(html, HEAD_START, HEAD_END), BODY_START, BODY_END)


def apply(html: str, tracking: Tracking | None) -> str:
    """The page with the brand's codes (replacing any added before); the page without them when
    the brand has none."""
    html = strip(html)
    if tracking is None or tracking.empty():
        return html
    head, body = head_html(tracking), body_html(tracking)
    opened = _HEAD_OPEN.search(html)
    if opened:
        at = opened.end()
        closed = _HEAD_CLOSE.search(html, at)
        # Keep the charset ahead of the codes wherever it sits in the head: browsers look for it
        # in the first 1024 bytes, and custom code can be long.
        charset = _CHARSET.search(html, at, closed.start() if closed else len(html))
        if charset:
            at = charset.end()
        html = html[:at] + head + html[at:]
    else:  # no <head>: before <body>, else at the very start (after the doctype)
        body_open = _BODY_OPEN.search(html)
        doctype = re.match(r"\s*<!doctype[^>]*>", html, re.IGNORECASE)
        at = body_open.start() if body_open else (doctype.end() if doctype else 0)
        html = html[:at] + f"<head>{head}</head>" + html[at:]
    if body:
        body_open = _BODY_OPEN.search(html)
        if body_open:
            html = html[: body_open.end()] + body + html[body_open.end() :]
    return html
