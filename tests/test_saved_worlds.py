"""Private solo viewing and explicit handoff of the host's world (#987)."""
import shutil

import pytest

from conftest import ROOT

GAMES = {'palikkamaa': 5, 'last-signal': 21}
pytestmark = [pytest.mark.games(*GAMES), pytest.mark.alone]


def build_world(site, game):
    shutil.copytree(ROOT / 'games' / game, site.games / game)
    site.build()
    return f'games/{game}/v{GAMES[game]}/'


def begin(page, game):
    if game == 'palikkamaa':
        page.wait_for_function('window.V3 && V3.ready')
        page.tap('#goSurvive')
        page.wait_for_function("screenNow==='play'")
    else:
        page.wait_for_function('window.drawn')
        page.tap('#uusi')
        page.tap("#card button:has-text('Aloita')")


@pytest.mark.parametrize('game', GAMES)
def test_private_start(site, context, game):
    page = context.new_page()
    page.goto(site.url + build_world(site, game))
    begin(page, game)
    assert page.evaluate('!!AiPelitRooms.soloSession && !AiPelitRooms.inRoom')
