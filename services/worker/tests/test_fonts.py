"""Brand fonts from Google Fonts (B15.4b, D168): the list and the link that loads them."""

from typing import Any
from uuid import UUID

from fastapi.testclient import TestClient

from app.cli import load_brand_fonts
from app.db import transaction
from app.engines import fonts
from app.engines.html import parse, serialize
from app.providers import storage
from tests.conftest import DbUser, needs_db
from tests.test_api import bearer, fake_jwks  # noqa: F401 (fake_jwks: autouse fixture)


def test_find_any_case_and_quotes() -> None:
    family = fonts.find(' "playfair  display" ')
    assert family is not None and family.family == "Playfair Display"
    assert family.category == "Serif"
    assert fonts.find("PP Eiko") is None and fonts.find("") is None and fonts.find(None) is None


def test_the_list_leaves_out_icon_fonts() -> None:
    assert fonts.find("Material Icons") is None
    assert fonts.find("Material Symbols Outlined") is None
    assert len(fonts.catalog()) > 1500


def test_styles_ask_only_for_what_the_family_has() -> None:
    serif = fonts.Family("Instrument Serif", "Serif", (400,), (400,), 1)
    assert fonts.styles(serif) == ([400], 400)
    thin = fonts.Family("Hairline", "Display", (100, 200), (200,), 1)
    assert fonts.styles(thin) == ([100, 200], 200)  # none from 300 to 800: all it has
    wide = fonts.Family("Wide", "Sans Serif", (100, 300, 500, 900), (300, 500), 1)
    assert fonts.styles(wide) == ([300, 500], 300)  # the italic nearest 400, lighter on a tie


def test_css2_url() -> None:
    serif = fonts.Family("Instrument Serif", "Serif", (400,), (400,), 1)
    plain = fonts.Family("Abel", "Sans Serif", (400,), (), 1)
    sans = fonts.Family("DM Sans", "Sans Serif", (100, 300, 400, 700, 900), (), 1)
    url = fonts.css2_url([serif, plain, sans, serif])
    assert url == (
        "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital,wght@0,400;1,400"
        "&family=Abel&family=DM+Sans:wght@300;400;700&display=swap"
    )


def test_set_link_adds_replaces_and_removes() -> None:
    soup = parse("<html><head><title>x</title></head><body></body></html>")
    inter = fonts.find("Inter")
    lora = fonts.find("Lora")
    assert inter is not None and lora is not None
    fonts.set_link(soup, [inter])
    fonts.set_link(soup, [lora])
    links = soup.find_all("link", id=fonts.LINK_ID)
    assert len(links) == 1 and "family=Lora" in str(links[0]["href"])
    fonts.set_link(soup, [])
    assert fonts.link_href(soup) is None and "<link" not in serialize(soup)


@needs_db
def test_the_font_list_for_the_picker(client: TestClient, user: DbUser) -> None:
    assert client.get("/fonts").status_code == 401
    response = client.get("/fonts", headers=bearer(user))
    assert response.status_code == 200, response.text
    assert "max-age" in response.headers["cache-control"]
    families = response.json()
    assert len(families) > 1500
    assert families[0]["family"] == "Roboto"  # the most popular first
    assert {"family": "Fraunces", "category": "Serif"} in families


OLD_PAGE = (
    "<html><head><style>:root { --lp-heading-font: Georgia, serif; }</style>"
    '<style id="lp-brand-tokens">:root { --lp-heading-font: "Fraunces", Georgia, serif; }</style>'
    '</head><body><section data-lp-section="hero"><h1>Glow</h1></section></body></html>'
)


@needs_db
def test_the_backfill_loads_the_fonts_as_an_undo_step_and_keeps_the_approval(
    user: DbUser, finished: dict[str, Any]
) -> None:
    org, build = UUID(finished["org_id"]), UUID(finished["id"])
    with transaction() as conn:
        row = conn.execute(
            """
            update builds set status = 'approved', approved_at = now(), approved_by = %(u)s
            where id = %(b)s returning working_html_path, page_version
            """,
            {"u": user.id, "b": build},
        ).fetchone()
        assert row is not None
    storage.upload("builds", row["working_html_path"], OLD_PAGE.encode(), "text/html", upsert=True)

    outcome, _ = load_brand_fonts._one(org, build, write=False)
    assert outcome == "changed"  # the dry run saves nothing
    with transaction() as conn:
        same = conn.execute(
            "select page_version from builds where id = %(b)s", {"b": build}
        ).fetchone()
    assert same is not None and same["page_version"] == row["page_version"]

    outcome, stats = load_brand_fonts._one(org, build, write=True)
    assert outcome == "changed" and "family=Fraunces:" in str(stats["link"])
    with transaction() as conn:
        after = conn.execute(
            """
            select b.status, b.approved_at, b.page_version, b.working_html_path,
                   (select reason from build_snapshots s where s.build_id = b.id
                    order by seq desc limit 1) as reason
            from builds b where b.id = %(b)s
            """,
            {"b": build},
        ).fetchone()
    assert after is not None
    assert after["status"] == "approved" and after["approved_at"] is not None
    assert after["page_version"] == row["page_version"] + 1
    assert after["reason"] == "Loaded the brand's fonts"
    page = storage.download("builds", after["working_html_path"]).decode()
    assert 'id="lp-brand-fonts"' in page and "family=Fraunces:" in page

    assert load_brand_fonts._one(org, build, write=True)[0] == "unchanged"  # once is enough
