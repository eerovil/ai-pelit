"""The approved mix is measured after track gain, with the master at 100%."""
import math
import re
import pytest
from conftest import ROOT

GAMES = "pukin-reki curling hiihto jaalautta makihyppy pilkki pulkkamaki pasianssi shakki vauvan-syotto piano".split()
pytestmark = pytest.mark.games(*GAMES)


def test_all_mixes():
    for slug in GAMES:
        html = next((ROOT / "games" / slug).glob("v*/index.html")).read_text()
        assert html.count("/tausta-1/soitin.js") == html.count("AiPelitTausta?.select(") == 1, slug
        assert html.index("/tausta-1/soitin.js") < html.index("AiPelitTausta?.select(") < html.index("/back.js")
        theme, rms = ("talvi", -31.8) if slug in GAMES[:7] else ("rauha", -33.4)
        gain = re.search(rf"/{theme}', ([.\d]+)\]", html)[1]
        assert abs(rms + 20 * math.log10(float(gain)) + 36) < .2
        paths = re.findall(r"'\.\./(tehosteet-[^']+)'", html)
        assert paths and all((ROOT / "public/lib" / (p + ".mp3")).exists() for p in paths)


@pytest.mark.alone
def test_same_number_of_ice_warnings_can_include_a_new_edge(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + "games/jaalautta/v8/")
    assert page.evaluate("""() => {
      const heard = [];
      AiPelitTausta.effect = (key = 'crack') => { heard.push(key); return true };
      soundsOf(null);
      for (const [era,p,i] of [[0,0,1],[0,0,2],[0,0,2],[0,1,2],[1,1,3]])
        soundsOf({era, seals: [], warn: [{p,i}]});
      return heard;
    }""") == ["crack", "crack"]


def test_curling_guest_hears_only_new_events(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + "games/curling/v7/")
    assert page.evaluate("""() => {
      const cues = [];
      AiPelitTausta.effect = (key = 'hit') => { cues.push(key); return true };
      const send = (ck, ph, n, h) => applySnapshot({
        round:1, ck, ph, n, h, pt:0, e:1, sc:[0,0], en:[], hm:0,
        th:'host', st:[], a:[0,.5,1,1], sw:0, tx:[]
      });
      send(1,'aim',0,0);
      send(2,'slide',0,0);
      send(3,'slide',0,1);
      send(3,'slide',0,1);
      send(2,'slide',0,0);
      send(4,'aim',1,1);
      heardThrow = null;
      send(6,'slide',1,2);
      send(7,'slide',1,2);
      return cues;
    }""") == ["release", "hit", "settle"]
