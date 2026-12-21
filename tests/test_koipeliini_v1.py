"""Koipeliini — two thumbs, a forest trail and a 20 m finish (#693)."""
import shutil

import pytest

from conftest import ROOT

URL = "games/koipeliini/v1/"


@pytest.fixture
def phone(site, browser):
    shutil.copytree(ROOT / "games/koipeliini", site.games / "koipeliini")
    site.build()
    ctx = browser.new_context(viewport={"width": 360, "height": 740},
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2026-01-01T00:00:00Z")
    page.clock.pause_at("2026-01-01T00:00:01Z")
    # Keep Chromium's native window resizable, as in an installed PWA.
    page.add_init_script("Element.prototype.requestFullscreen = undefined")
    page.goto(site.url + URL)
    cdp = ctx.new_cdp_session(page)

    def press(*buttons):
        points = []
        for i, button in enumerate(buttons):
            r = page.locator("#" + button).bounding_box()
            points.append(dict(x=r["x"]+20, y=r["y"]+20, id=i+1))
        cdp.send("Input.dispatchTouchEvent", dict(
            type="touchStart" if points else "touchEnd", touchPoints=points))

    page.press_pad = press
    page.cancel_pad = lambda: cdp.send("Input.dispatchTouchEvent", {"type": "touchCancel", "touchPoints": []})
    yield page
    ctx.close()
    assert not errors


def test_controls_knee_and_rotation(phone):
    p = phone
    p.clock.run_for(1000)
    assert p.evaluate("[runner.x,runner.time]") == [0, 0]
    p.press_pad("blue", "bend")
    p.clock.run_for(380)
    assert p.evaluate("runner.swing < 0 && pose(runner).foot.ky > pose(runner).foot.y")
    p.cancel_pad()
    assert p.locator(".held").count() == 0
    p.press_pad("blue", "extend")
    p.clock.run_for(240)
    assert p.evaluate("runner.bend < .4 && pose(runner).height > .65")
    # Lift the knee thumb only, using the active pointer's own ID.
    p.evaluate("""() => {
        const [id] = [...fingers].find(([,name])=>name==='extend');
        el('extend').dispatchEvent(new PointerEvent('pointerup',{pointerId:id}));
    }""")
    assert p.evaluate("held('blue') && !held('extend')")
    p.press_pad()
    p.press_pad("red")
    p.clock.run_for(300)
    assert p.evaluate("runner.swing > 0 && runner.mode === 'run'")
    p.press_pad()
    p.set_viewport_size({"width": 740, "height": 360})
    p.clock.run_for(40)
    elapsed = p.evaluate("runner.time")
    assert elapsed > .9
    p.reload()
    p.clock.run_for(500)
    assert p.evaluate("paused && runner.time") == elapsed
    p.press_pad("red")
    p.clock.run_for(80)
    assert p.evaluate("runner.time") > elapsed


def race(p, ms):
    for i in range(24):
        for knee in ("bend", "extend"):
            p.press_pad("red" if i % 2 else "blue", knee)
            p.clock.fast_forward(ms)
            p.press_pad()
            if p.evaluate("runner.mode !== 'run'"):
                assert p.locator("h2").inner_text() == "Maalissa!"
                assert p.evaluate("runner.x") == 20
                return p.evaluate("runner.time")
    pytest.fail("No finish after 24 steps")


def test_two_thumb_finish_retry_records(phone):
    p = phone
    first = race(p, 300)
    assert 8 < first < 14
    p.locator("#retry").tap()
    assert p.evaluate("runner.time === 0 && runner.x === 0")
    assert race(p, 400) > first
    p.reload()
    assert p.evaluate("[record,fastest]") == [20, first]
    assert "20,00 m" in p.locator("#records").inner_text()


def test_fall_without_storage_and_fixed_holds(phone):
    p = phone
    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
    p.reload()
    for width, height in [(360, 640), (390, 844), (740, 360)]:
        p.set_viewport_size(dict(width=width, height=height))
        p.clock.run_for(50)
        assert p.evaluate("""[...document.querySelectorAll('section button')].every(b=>{
          const r=b.getBoundingClientRect();
          return r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth &&
                 document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b;
        })""")
        p.press_pad("blue")
        p.clock.fast_forward(5000)
        p.press_pad()
        assert p.locator("h2").inner_text() == "Kupsis!"
        assert p.evaluate("record > 0 && !fastest")
        p.locator("#retry").tap()
        assert p.evaluate("record > 0 && runner.mode === 'ready'")
    assert p.evaluate("""() => {
      for (let h of [-1,0,1]) for (let k of [-1,0,1]) {
        const s=startPose(); s.mode='run';
        for(let i=0;i<600;i++) step(s,h,k);
        if(s.mode!=='fell' || s.best>=1) return false;
      }
      return true;
    }""")


def test_finish_fall_order(phone):
    assert phone.evaluate("""() => {
      return [[.8,.2],[.2,.8],[.5,.5],[1,1]].map(([finish,fall])=>{
        const s=startPose(); s.mode='run'; s.x=21-finish;
        judge(s,20-finish,fall,fall-1);
        return [s.mode,Math.round(s.time/dt*10)];
      });
    }""") == [["fell", 2], ["won", 2], ["won", 5], ["won", 10]]
