"""Taival — public fixtures contain only invented bytes."""

from conftest import ROOT

GAME = ROOT / "games/taival/v1"


def test_local_translation(browser):
    page = browser.new_page()
    try:
        page.add_script_tag(path=GAME / "cartridge.js")
        assert page.evaluate("""() => {
          const source = Uint8Array.of(10,20,30,40);
          const patch = (...actions) => Uint8Array.of(66,80,83,49,132,132,128,
            ...actions.map(x => x + 128), ...new Array(12).fill(0));
          const valid = patch(0, 6, 4, 2, 7);
          const output = Cartridge.translate(source, valid);
          for (const bad of [patch(16), patch(0), patch(13), patch(15), patch(14,2),
                             patch(14,3), valid.slice(0,-1), new Uint8Array(24)]) {
            try { Cartridge.translate(source, bad); return false; }
            catch (e) { if (e.message !== 'patch') throw e; }
          }
          return [[...source], [...output]];
        }""") == [[10, 20, 30, 40], [10, 30, 40, 20]]
    finally:
        page.close()
