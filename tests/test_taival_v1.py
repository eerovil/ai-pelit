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


def test_stick_counts_steps_not_frames(browser):
    page = browser.new_page(has_touch=True)
    try:
        page.set_content('<button style="position:fixed;inset:0;width:100px;height:100px"></button>')
        page.add_script_tag(path=GAME / "walking.js")
        page.evaluate("""() => {
          const button = document.querySelector('button');
          window.stick = walkingStick(button, () => true, () => {});
          window.step = (x,y,free=true) => stick.direction({x,y,free});
        }""")
        page.mouse.move(75, 25)
        page.mouse.down()
        assert page.evaluate('[step(1,2),step(1,2),step(2,2),step(2,1)]') == [
            "right", "right", "up", "right"]
        assert page.evaluate('step(3,1,false)') is None
        assert page.evaluate('step(3,1)') is None
        page.mouse.up()
        page.mouse.move(20, 50)
        page.mouse.down()
        assert page.evaluate('step(3,1)') == "left"
        page.mouse.up()
        assert page.evaluate('step(3,1)') is None
    finally:
        page.close()


def test_one_frame_and_restore(browser):
    page = browser.new_page()

    def serve(route):
        name = route.request.url.split('/')[-1]
        if name == 'core.mjs' or name == 'core.wasm':
            route.fulfill(path=ROOT / 'public/lib/mgba-1' / name,
                          content_type='application/wasm' if name.endswith('wasm') else 'text/javascript')
        elif name == 'engine.js':
            route.fulfill(path=GAME / name, content_type='text/javascript')
        else:
            route.fulfill(body='<script src="engine.js"></script>', content_type='text/html')

    try:
        page.route('**/*', serve)
        page.goto('https://localhost/games/taival/v1/')
        assert page.evaluate("""async () => {
          const rom = new Uint8Array(0x1000000);
          rom.set([254,255,255,234]); // ARM branch to self
          rom[0xb2] = 0x96;
          const core = await startEngine(rom);
          const first = core.tick();
          const saved = core.freeze();
          const next = core.tick('right');
          const third = core.tick();
          core.restore(saved);
          for (const bad of [() => core.tick('diagonal'), () => core.restore(saved.slice(1))]) {
            try { bad(); return false; } catch (e) { if (!['key','size'].includes(e.message)) throw e; }
          }
          return [first, next, third, core.tick(), core.battery().length];
        }""") == [1, 2, 3, 2, 131072]
    finally:
        page.close()
