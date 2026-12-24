"""What actually gets painted on the pads and scoreboard (#852)."""

import pytest

from conftest import ROOT
from test_hiljaiset_aanet import real  # noqa: F401


def game(real, context, slug):
    page = context.new_page()
    version = next((ROOT / "games" / slug).glob("v*")).name
    page.goto(f"{real.url}games/{slug}/{version}/")
    page.click("#go")
    page.evaluate("""() => {
      window.labels = () => {
        const out = [];
        x.fillText = s => out.push([s, x.fillStyle]);
        try { drawHud(); if (typeof drawControls === 'function') drawControls(); }
        finally { delete x.fillText; }
        return out;
      };
    }""")
    return page


@pytest.mark.games("keihas", "pituushyppy")
def test_hold_and_release(real, context):
    for slug in ("keihas", "pituushyppy"):
        page = game(real, context, slug)
        frames = page.evaluate("""() => {
          newTurn(K.mine(), true, 999);
          th.phase = 'aim';
          return (typeof LEVEL_KEYS === 'undefined' ? [null] : LEVEL_KEYS).map(level => {
            th.lv = level;
            const [lo, hi] = level ? lv().green : GREEN;
            return [lo-1, level ? lo-0.5 : lo, hi, hi+1].map(angle => {
              th.ang = angle;
              return labels().map(([s]) => s.replace(/^[^PI]*?(?=Pidä|Irti|Päästä)/, ''))
                .filter(s => /^(Pidä|Irti|Päästä)/.test(s));
            });
          });
        }""")
        for before, start, end, late in frames:
            assert before == ["Pidä…", "Pidä…"]
            assert start == end == ["Päästä irti nyt!", "Irti nyt!"]
            assert late == ["Päästä irti!", "Päästä irti!"]


@pytest.mark.games("eukonkanto", "aitajuoksu")
def test_pressed_feet(real, context):
    for slug in ("eukonkanto", "aitajuoksu"):
        page = game(real, context, slug)
        assert page.evaluate("""() => {
          race.phase = 'run';
          press(1); press(2);
          const colors = () => labels().filter(([s]) => ['Vasen','Oikea'].includes(s)).map(a => a[1]);
          const pressed = colors();
          tick(.1);
          return [pressed, colors()];
        }""") == [["#2a1a05"] * 2, ["#ffffff"] * 2]


@pytest.mark.games("eukonkanto")
def test_drop(real, context):
    page = game(real, context, "eukonkanto")
    frames = page.evaluate("""() => {
      race.phase = 'run'; race.clock = 3;
      return [1,2].map(() => {
        texts.push({s:'Kompastus!', t:0});
        drop(me);
        const frame = () => [pads().some(b => padOn(b.k)), labels().map(a => a[0])];
        const start = frame();
        tick(1.79);
        const last = frame();
        tick(.02);
        return [start, last, frame()];
      });
    }""")
    for n, (first, last, recovered) in enumerate(frames, 1):
        for enabled, labels in (first, last):
            assert not enabled
            assert "Putoamisriski" in labels
            assert [s for s in labels if "+" in s] == ["Automaattinen nosto · +15 s"]
            assert "Kompastus!" not in labels
        assert recovered[0] and f"+{15*n} s" in recovered[1]


@pytest.mark.games("uimahyppy")
def test_pending_total(real, context):
    page = game(real, context, "uimahyppy")
    headers = page.evaluate("""() => {
      const header = () => labels().find(([s]) => /^(Yht.|Ei hyppyä)/.test(s))[0];
      const out = [header()];
      for (const pts of [55, 12.25, 0]) {
        newTurn(K.mine(), true, 999);
        enter(th, {...judge(0,0,0,1), pts});
        out.push(header());
        th.mine = false;
        out.push(header());
        th.mine = true;
        K.mine().marks[K.comp.round-1] = pts;
        out.push(header());
        K.comp.round++;
      }
      soloComp();
      return [...out, header()];
    }""")
    empty = "Ei hyppyä vielä"
    assert [s.split(" · ")[0] for s in headers] == [
        empty, "Yht. 55,00 p", empty, "Yht. 55,00 p",
        "Yht. 67,25 p", "Yht. 55,00 p", "Yht. 67,25 p",
        "Yht. 67,25 p", "Yht. 67,25 p", "Yht. 67,25 p", empty,
    ]
