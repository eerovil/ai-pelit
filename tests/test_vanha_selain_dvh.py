"""Old browsers without dvh (#686): on a Redmi Note 5 (Chrome 101, which drops `height:100dvh` as
unknown) Moukarinheitto's canvas fell back to a 2:1 box in the top quarter of the screen, and about
twenty other games use the same rule. public/back.js rewrites dvh/svh/lvh to vh in the page's own
<style> elements on such a browser and fires a resize so the game sizes itself again.

Playwright's Chromium knows dvh, so the old browser is played by making CSS.supports say no."""

from conftest import game_page, make_game

BODY = (
    "<style>html,body{margin:0;overflow:hidden} canvas{display:block;width:100vw;height:100dvh}"
    " .kortti{max-height:calc(100dvh - 16px)} .a{height:50svh} .b{height:12.5lvh} .c{width:3dvhx}</style>"
    "<canvas id=c></canvas>"
)
SCRIPT = "window.koot = 0; addEventListener('resize', () => window.koot++);"
OLD = """(() => {
  const real = CSS.supports.bind(CSS);
  CSS.supports = (a, b) => (/[dsl]vh/.test(String(a) + String(b)) ? false : real(a, b));
})();"""


def open_game(site, context, old):
    make_game(site.games, "pomppu", [game_page("v1", body=BODY, script=SCRIPT)])
    site.build()
    page = context.new_page()
    if old:
        page.add_init_script(OLD)
    page.set_viewport_size({"width": 360, "height": 740})
    page.goto(f"{site.url}games/pomppu/v1/")
    page.wait_for_selector("#ai-pelit-back")
    return page


def css(page):
    return page.evaluate("document.querySelector('body > style').textContent")


def test_an_old_browser_gets_vh_and_a_resize(site, context):
    page = open_game(site, context, old=True)
    text = css(page)
    assert "dvh" not in text.replace("3dvhx", "") and "svh" not in text and "lvh" not in text
    assert "height:100vh" in text and "calc(100vh - 16px)" in text
    assert "height:50vh" in text and "height:12.5vh" in text
    assert "3dvhx" in text  # not a unit: left alone
    assert page.evaluate("c.getBoundingClientRect().height") > 500  # not the 150 px default box
    assert page.evaluate("window.koot") == 1


def test_a_browser_that_knows_dvh_is_left_alone(site, context):
    page = open_game(site, context, old=False)
    assert "height:100dvh" in css(page) and "12.5lvh" in css(page)
    assert page.evaluate("c.getBoundingClientRect().height") > 500  # not the 150 px default box
    assert page.evaluate("window.koot") == 0
