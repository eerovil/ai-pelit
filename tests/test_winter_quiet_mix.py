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
    page.goto(site.url + "games/jaalautta/v9/")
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
    page.goto(site.url + "games/curling/v8/")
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


@pytest.mark.alone
def test_landing_quality_replaces_thumps_unless_unavailable(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + "games/makihyppy/v17/")
    assert page.evaluate("""() => {
      const heard = [];
      S.play = key => { heard.push(key); return true };
      for (const ready of [true, false]) {
        AiPelitTausta.effect = key => { if (ready) heard.push(key); return ready };
        for (const landing of ['tele', 'fall'])
          landSound({mine:true, longest:true, res:{landing}});
      }
      return heard;
    }""") == ["tele", "onnistui", "fall", "lumi", "tomahdys", "onnistui", "tomahdys"]


def test_eating_has_one_sound(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    page.goto(site.url + "games/vauvan-syotto/v6/")
    assert page.evaluate("""() => {
      newLevel();
      const heard = [];
      sfx.nam = () => heard.push('nam');
      AiPelitTausta.effect = key => heard.push(key);
      bite(true);
      return heard;
    }""") == ["nam"]


@pytest.mark.alone
def test_repeated_winter_cues_vary_without_random_draws(site, context):
    site.build(ROOT / "games")
    page = context.new_page()
    for game, action in [
        ("curling/v8", "clack(); clack()"),
        ("jaalautta/v9", "soundsOf(null); for (const i of [1,2,3]) soundsOf({seals:[],warn:[{p:0,i}]})"),
        ("pulkkamaki/v12", "onMyEvent('land'); onMyEvent('land')"),
        ("pilkki/v10", "phase='drill'; drill=0; turnAuger(3.15); turnAuger(3.15)"),
        ("hiihto/v20", "P.slipT=0; swish(); swish(); P.slipT=1; swish()"),
    ]:
        page.goto(site.url + "games/" + game + "/")
        rates = page.evaluate("""() => {
          const heard = [], random = Math.random;
          AiPelitTausta.effect = (key, opts) => { if (!key) heard.push(opts?.rate); return true };
          Math.random = () => { throw Error('game random draw') };
          try { """ + action + """ } finally { Math.random = random }
          return heard;
        }""")
        assert len(set(rates[:2])) == 2, (game, rates)
        if game.startswith("hiihto"):
            assert rates[2] < min(rates[:2])
