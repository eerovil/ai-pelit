"""What a chat app shows of a shared link (#1073): each game its own title, sentence and picture."""

import html
import io
import re
import urllib.request

import pytest
from PIL import Image

import build
from conftest import ROOT, game_page, make_game


def tags(url):
    """The tags as a chat app reads them: the page's own HTML, no scripts run."""
    with urllib.request.urlopen(url) as r:
        page = r.read().decode()
    found = re.findall(r'<meta (?:name|property)="([^"]+)" content="([^"]*)">', page)
    return {k: html.unescape(v) for k, v in found} | {"title": html.unescape(re.search(r"<title>(.*?)</title>", page)[1])}


def test_a_link_to_a_game_tells_of_that_game(site):
    make_game(site.games, "pomppu", [game_page("v1"), game_page("v2")], title='Pomppu & "kaverit"')
    make_game(site.games, "orava", [game_page("v1")])
    site.build()
    for path in ("pomppu", "games/pomppu/v2/"):  # its page and the game itself
        got = tags(site.url + path)
        assert got["og:title"] == 'Pomppu & "kaverit"'
        assert got["og:description"] == got["description"] == "Peli pomppu"
        assert got["og:url"] == "https://pelit.vilpponen.fi/pomppu"
        assert got["twitter:card"] == "summary_large_image"
        picture = got["og:image"].removeprefix("https://pelit.vilpponen.fi/")
        with urllib.request.urlopen(site.url + picture) as r:
            img = Image.open(io.BytesIO(r.read()))
        assert (img.format, img.size) == ("JPEG", (1200, 630))
    assert tags(site.url + "orava")["og:title"] == "Orava"
    # The game's own file is not touched (rule 1).
    assert "og:" not in (site.games / "pomppu/v2/index.html").read_text()


def test_the_site_does_not_present_itself_as_ai_made(site, context):
    make_game(site.games, "pomppu", [game_page("v1")])
    site.build()
    for path in ("", "pomppu", "huone/"):
        got = tags(site.url + path)
        assert got["og:site_name"] == "Pelit" and got["og:image"]
        assert not re.search(r"\bAI\b|tekoäly", " ".join(got.values()), re.I)
    for name in ("index.html", "404.html", "manifest.webmanifest", "huone/index.html", "yllapito/index.html", "app.js"):
        assert not re.search(r"AI-pelit|tekoäly", (ROOT / "public" / name).read_text(), re.I if name == "manifest.webmanifest" else 0), name
    page = context.new_page()
    page.goto(site.url)
    page.wait_for_selector(".shelf-row")
    assert page.title() == "Pelit" and page.locator("a.brand").inner_text() == "Pelit"


def test_a_games_address_opens_its_page_and_leads_to_the_shelf(site, context):
    make_game(site.games, "pomppu", [game_page("v1")])
    site.build()
    page = context.new_page()
    page.goto(site.url + "pomppu")
    page.wait_for_selector(".version")
    assert page.title() == "Pomppu · Pelit" and page.url == site.url + "pomppu"
    page.click("a.friends-link")
    page.wait_for_url(site.url + "#/kaverit")
    page.go_back()
    page.wait_for_selector(".version")
    page.click("a.back")
    page.wait_for_selector('.shelf-row[data-slug="pomppu"]')
    assert page.url == site.url + "#/"
    page.go_back()
    assert page.url == "about:blank"


def test_an_old_address_turns_into_the_shareable_one(site, context):
    make_game(site.games, "pomppu", [game_page("v1")])
    site.build()
    page = context.new_page()
    page.goto(site.url + "#/pomppu")
    page.wait_for_url(site.url + "pomppu")
    page.wait_for_selector(".version")
    page.reload()
    page.wait_for_selector(".version")


def test_a_games_address_opens_offline(site, context):
    make_game(site.games, "pomppu", [game_page("v1")])
    site.build()
    page = context.new_page()
    page.goto(site.url)
    page.evaluate("navigator.serviceWorker.ready")
    page.wait_for_function("navigator.serviceWorker.controller")
    context.set_offline(True)
    page.goto(site.url + "pomppu")
    page.wait_for_selector(".version")
    assert page.locator("h1").inner_text() == "Pomppu"


@pytest.mark.parametrize("slug", ["huone", "lib", "api", "jako", "kaverit"])
def test_a_game_cannot_take_an_address_of_the_sites_own(tmp_path, slug):
    make_game(tmp_path, slug, [game_page("a")])
    with pytest.raises(build.GameError, match="address of the site's own"):
        build.build_catalog(tmp_path)


def test_every_real_game_gets_its_tags(tmp_path):
    catalog = build.build(ROOT / "games", ROOT / "public", tmp_path / "out", with_lib=False)
    for g in catalog["games"]:
        assert not re.search(r"\bAI\b|tekoäly", g["title"] + " " + g["description"], re.I), g["slug"]
        for path in (f"{g['slug']}.html", f"games/{g['slug']}/v{g['versions'][-1]['n']}/index.html"):
            page = (tmp_path / "out" / path).read_text()
            assert page.count('property="og:image"') == 1 and f'og:url" content="https://pelit.vilpponen.fi/{g["slug"]}"' in page, path
