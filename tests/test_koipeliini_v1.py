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
    page.locator("#blue:enabled").wait_for()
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
    p.press_pad("blue")
    p.clock.run_for(380)
    assert p.evaluate("runner.swing < 0 && pose(runner).foot.ky > pose(runner).foot.y")
    p.cancel_pad()
    assert p.locator(".held").count() == 0
    assert p.evaluate("runner.lifted")
    p.clock.run_for(240)
    assert p.evaluate("runner.bend < .4 && pose(runner).height > .65")
    assert p.evaluate("runner.stance === -1 && !runner.lifted")
    p.press_pad("red")
    p.clock.run_for(300)
    assert p.evaluate("runner.swing > 0 && runner.mode === 'run'")
    p.press_pad()
    p.set_viewport_size({"width": 740, "height": 360})
    p.clock.run_for(40)
    elapsed = p.evaluate("advance(performance.now()); runner.time")
    assert elapsed > .9
    p.reload()
    p.locator("#blue:enabled").wait_for()
    p.clock.run_for(500)
    assert p.evaluate("paused && runner.time") == elapsed
    p.press_pad("red")
    p.clock.run_for(80)
    assert p.evaluate("runner.time") > elapsed


def race(p, ms):
    for i in range(32):
        p.press_pad("red" if i % 2 else "blue")
        p.clock.fast_forward(ms)
        p.press_pad()
        p.clock.fast_forward(ms)
        if p.evaluate("runner.mode !== 'run'"):
            assert p.locator("h2").inner_text() == "Maalissa!"
            assert p.evaluate("runner.x") == 20
            return p.evaluate("runner.time")
    pytest.fail("No finish after 32 steps")


def test_two_thumb_finish_retry_records(phone):
    p = phone
    first = race(p, 400)
    assert 10 < first < 17
    p.locator("#retry").tap()
    assert p.evaluate("runner.time === 0 && runner.x === 0")
    assert race(p, 500) > first
    p.reload()
    p.locator("#blue:enabled").wait_for()
    assert p.evaluate("[record,fastest]") == [20, first]
    assert "20,00 m" in p.locator("#records").inner_text()
    faster = race(p, 300)
    assert faster < first
    assert p.evaluate("[record,fastest]") == [20, faster]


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
      for (let h of [-1,0,1]) {
        const s=startPose(); s.mode='run';
        for(let i=0;i<600;i++) step(s,h);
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


def test_near_miss_and_corrupt_save(phone):
    p = phone
    p.locator("#blue:enabled").wait_for()
    p.evaluate("""() => {
      runner.mode='run'; runner.x=19.999; runner.best=19.999;
      runner.lean=1.89; runner.spin=2.3; runner.time=18;
      advance(last+500);
      render();
    }""")
    assert p.locator("h2").inner_text() == "Kupsis!"
    assert "19,99" in p.locator("#hint").inner_text()
    assert p.evaluate("!fastest && record < 20")
    p.evaluate("localStorage.setItem(stateKey,'bad')")
    p.reload()
    p.locator("#warning").wait_for()
    p.press_pad("blue")
    p.clock.fast_forward(5000)
    p.press_pad()
    assert p.evaluate("runner.mode==='fell' && localStorage.getItem(stateKey)==='bad'")


def test_save_owner_and_interrupted_run(phone):
    p = phone
    p.locator("#blue:enabled").wait_for()
    p.press_pad("blue")
    p.clock.run_for(100)
    p.evaluate("dispatchEvent(new Event('blur'))")
    t = p.evaluate("runner.time")
    p.clock.run_for(500)
    assert p.evaluate("paused && !fingers.size && runner.time") == t
    p.press_pad()
    peer = p.context.new_page()
    peer.goto(p.url)
    peer.locator("#warning").wait_for()
    assert peer.evaluate("access === 'memory'")
    peer.close()
    p.evaluate("dispatchEvent(new Event('pagehide'))")
    winner = p.context.new_page()
    winner.goto(p.url)
    winner.locator("#blue:enabled").wait_for()
    winner.evaluate("""() => {
      runner.mode='run'; runner.time=12; runner.x=19.999; runner.swing=0;
      fingers.set(1,'blue'); paused=false;
      advance(last+100);
    }""")
    assert winner.evaluate("fastest > 0 && record === 20")
    winner.close()
    p.evaluate("dispatchEvent(new Event('pageshow'))")
    p.wait_for_function("access === 'active'",polling=50,timeout=2000)
    p.locator("#blue:enabled").wait_for()
    assert p.evaluate("fastest > 0 && runner.mode==='ready' && record===20")
    p.press_pad("blue")
    p.clock.fast_forward(5000)
    p.press_pad()
    assert p.evaluate("runner.mode==='fell' && JSON.parse(localStorage.getItem(stateKey)).round===null")
    p.reload()
    p.locator("#blue:enabled").wait_for()
    assert p.evaluate("runner.mode==='ready' && fastest > 0")
    p.evaluate("""() => {
      const data=JSON.parse(localStorage.getItem(stateKey));
      data.round={...startPose(),mode:'run',lean:64};
      localStorage.setItem(stateKey,JSON.stringify(data));
    }""")
    p.reload()
    p.locator("#blue:enabled").wait_for()
    assert p.evaluate("runner.mode==='ready' && fastest > 0 && record===20")
