"""Adventure and building mixes (#799)."""
import json

import pytest

from conftest import ROOT
from test_tausta import opened

# Exercise action handlers with real decoded buffers, independently of the music switch.
ACTIONS = {
    "raketti": ("ship = freshFlight(); stick.power = 1; step(); step(); stick.power = 0; step()", "default"),
    "mohkale": ("lastSound = {}; events.push({kind:'dug', tool:'hakku'}); handleEvents()", "hakku"),
    "palikkamaa": ("sound('puu', .45, 1.1, true)", "puu"),
    "areena": ("sfx.shot()", "shot"),
    "jaan-alla": ("sfx('bump')", "bump"),
    "last-signal": ("clang()", "clang"),
    "myrskysaari": ("paintContact()", "paint"),
    "raksa": ("jobSound('naulaus','isku')", "default"),
}
pytestmark = [pytest.mark.games(*ACTIONS), pytest.mark.alone]


@pytest.mark.parametrize('slug', ACTIONS)
def test_action_variants_and_mix(site, context, slug):
    n = json.loads((ROOT / 'games' / slug / 'game.json').read_text())['versions'][-1]['n']
    page = opened(site, context, f'{slug}/v{n}')
    event, family = ACTIONS[slug]
    page.tap('#ai-pelit-back')
    page.wait_for_function('window.song = clips.find(c => c.loop && c.buffer.duration > 20)')
    assert page.evaluate("""() => {
      const samples = song.buffer.getChannelData(0);
      return 10*Math.log10(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)
        + 20*Math.log10(song.next.gain.value * song.next.next.gain.value);
    }""") == pytest.approx(-36, abs=0.5)
    page.tap('#ai-pelit-musiikki')
    assert page.evaluate('song.next.gain.value') == 0
    # Wait for two variants, without counting early loads or capped requests as playback.
    page.wait_for_function("""family => {
      const i = clips.length;
      AiPelitTausta.effect(family, {vol:0, family:'probe'});
      AiPelitTausta.effect(family, {vol:0, family:'probe'});
      return clips.length === i+2 && clips[i].buffer !== clips[i+1].buffer;
    }""", arg=family, polling=150)
    assert page.evaluate(f"""() => {{
      clips.length = 0;
      for (let i=0; i<2; i++) {{ {event}; }}
      const hits = clips.filter(c => !c.loop && c.context === song.context);
      return hits.length === 2 && hits[0].buffer !== hits[1].buffer &&
        hits.every(c => c.next.gain.value > 0);
    }}""")
    page.tap('#ai-pelit-aani-mykista')
    assert page.evaluate('song.next.next.gain.value') == 0
    page.reload()
    assert not page.evaluate('AiPelitTausta.enabled')


def test_pillar_intercepts_only_live_arrows(site, context):
    page = opened(site, context, 'areena/v11')
    page.tap('#go')
    assert page.evaluate("""() => {
      const cues = [];
      AiPelitTausta.effect = name => cues.push(name);
      state = 'fight';
      arrows = [0, 1].map(life => ({...PILLARS[0], vx:0, vy:0, life, from:me}));
      step(0.01);
      step(0.01);
      return [arrows.length, cues.filter(name => name === 'block').length];
    }""") == [0, 1]


def test_rocket_contacts_and_first_build_only(site, context):
    page = opened(site, context, 'raketti/v10')
    assert page.evaluate("""() => {
      const cues = [];
      AiPelitTausta.effect = name => cues.push(name);
      ship = Object.assign(freshFlight('asema'), stationAt(0));
      contact(ship);
      contact(ship);
      ship.vx += 50;
      contact(ship);
      for (const id of ['paneeli', 'paneeli', 'asunto', 'asunto']) {
        ship = freshFlight(id);
        endFlight('OK', true);
      }
      return cues;
    }""") == ['dock', 'crash', 'part', 'clear', 'clear', 'part', 'clear', 'clear']
