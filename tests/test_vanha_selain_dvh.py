"""Old browsers without dvh (#686): on a Redmi Note 5 (Chrome 101, which drops `height:100dvh` as
unknown) Moukarinheitto's canvas fell back to a 2:1 box in the top quarter of the screen, and about
twenty other games use the same rule. public/back.js rewrites dvh/svh/lvh lengths in the page's own
<style> elements to shares of --ai-pelit-vh (innerHeight / 100, the height the page sees, not vh,
which counts the URL bar too) on such a browser, tells the game once more when it changes, and fires a resize so the game sizes itself again.

Playwright's Chromium knows dvh, so the old browser is played by making CSS.supports say no."""

from conftest import game_page, make_game, turn

VAR = "calc({} * var(--ai-pelit-vh, 1vh))"
BODY = (
    "<style>html,body{margin:0;overflow:hidden} canvas{display:block;width:100vw;height:100dvh}"
    " .kortti{max-height:calc(100dvh - 16px)} .a{height:50SVH} .b{height:12.5lvh} .box2dvh{color:red}</style>"
    "<canvas id=c></canvas>"
)
# The game's own resize handler, added before back.js runs, as in every game.
SCRIPT = "window.koot = []; window.parit = []; addEventListener('resize', () => { const h = c.getBoundingClientRect().height; koot.push(h); parit.push([h, innerHeight]); });"
OLD = """(() => {
  const real = CSS.supports.bind(CSS);
  CSS.supports = (a, b) => (/[dsl]vh/i.test(String(a) + String(b)) ? false : real(a, b));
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


def test_an_old_browser_gets_the_seen_height_and_a_resize(site, context):
    page = open_game(site, context, old=True)
    text = css(page)
    assert f"height:{VAR.format(100)}" in text
    assert f"calc({VAR.format(100)} - 16px)" in text
    assert f"height:{VAR.format(50)}" in text  # upper case is CSS too
    assert f"height:{VAR.format(12.5)}" in text
    assert ".box2dvh{" in text  # part of a name, not a length: left alone
    h = page.evaluate("[c.getBoundingClientRect().height, innerHeight, koot]")
    assert h[0] == h[1]
    assert h[2] == [h[1]]  # one resize, and the game saw the full height in it


def test_the_height_follows_the_screen_before_the_games_handler(site, context):
    """The URL bar showing or the phone turning: the game's own resize handler already reads the new
    height."""
    page = open_game(site, context, old=True)
    tall = page.evaluate("innerHeight")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function(f"innerHeight < {tall} && koot.length >= 2")
    pairs = page.evaluate("parit")
    assert pairs[-1][0] == pairs[-1][1] < tall, pairs  # the game's last look saw the new height
    assert page.evaluate("c.getBoundingClientRect().height == innerHeight")


def test_a_browser_that_knows_dvh_is_left_alone(site, context):
    page = open_game(site, context, old=False)
    assert "height:100dvh" in css(page) and "12.5lvh" in css(page) and "var(" not in css(page)
    assert page.evaluate("Math.abs(c.getBoundingClientRect().height - innerHeight)") < 2
    assert page.evaluate("koot") == []
