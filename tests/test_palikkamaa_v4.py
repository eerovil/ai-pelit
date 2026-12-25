"""Palikkamaa v2 (#764), including the original solo rules (#755): a block world to dig, build and survive in.

The acceptance list on the issue (A1-A13) is pinned here, one or more tests each. Fingers are real
touches sent through the browser; the rules run on worlds built in the page (blocks.js, world.js and
play.js are plain functions). The game loads lib/three, so these tests are `alone`."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/palikkamaa/v4/"
KEY = "ai-pelit:palikkamaa:"
# A flat grass field on stone at height 20, me in the middle looking along it (-z), nobody else about.
FIELD = """() => { window.lurk = window.herd = () => {}; G.mobs = []; const w = G.w;
  for (let y = 1; y < WY; y++) for (let z = 50; z < 110; z++) for (let x = 50; x < 110; x++) w.b[at(x, y, z)] = y < 20 ? B.STONE : y === 20 ? B.GRASS : 0;
  lightAll(w); if (V3.ready) V3.reset(); Object.assign(G.p, { x: 80.5, y: 21, z: 80.5, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, fell: 0 }); }"""
# Steps the rules by hand, without the page's own loop.
RUN = "s => { for (let i = 0; i < s * 60 && !G.dead; i++) step(1 / 60); }"


def open_page(site, context, width=360, height=740):
    if not (site.games / "palikkamaa").exists():
        shutil.copytree(ROOT / "games" / "palikkamaa", site.games / "palikkamaa")
        site.build()
    page = context.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.goto(site.url + URL)
    page.wait_for_function("window.V3 && V3.ready")
    page.cdp = context.new_cdp_session(page)
    return page


def begin(page, button="#goSurvive", field=True):
    page.click(button)
    page.wait_for_function("screenNow === 'play'")
    if field:
        page.evaluate(FIELD)


def touch(page, kind, *points):
    page.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, x, y in points]})


def tap(page, x, y):
    touch(page, "touchStart", (1, x, y))
    touch(page, "touchEnd")


def rules(page, mode="selviytyminen", seed=5):
    """A world for the rules alone: the page's loop stays off, and what the game says is kept."""
    page.evaluate("([m, s]) => { newGame(m, s); window.heardAll = []; G.on = (k, d) => heardAll.push([k, d]); }", [mode, seed])
    page.evaluate(FIELD)


def test_two_thumbs_walk_and_look_and_a_block_is_climbed(site, context):  # A1
    page = open_page(site, context)
    begin(page)
    page.evaluate("for (let x = 70; x < 90; x++) for (let z = 60; z < 78; z++) setBlock(G.w, x, 21, z, B.STONE)")
    touch(page, "touchStart", (1, 84, 560))
    touch(page, "touchMove", (1, 84, 505))
    page.wait_for_function("G.p.z < 76.5 && G.p.y > 21.9")  # walked forward and up the step, no jump button
    yaw = page.evaluate("G.p.yaw")
    touch(page, "touchStart", (1, 84, 505), (2, 260, 300))
    z = page.evaluate("G.p.z")
    for x in range(250, 180, -10):
        touch(page, "touchMove", (1, 84, 505), (2, x, 300))
    page.wait_for_function("z => G.p.z < z - 0.5", arg=z)
    assert page.evaluate("G.p.yaw") > yaw + 0.3
    touch(page, "touchEnd")
    page.wait_for_function("input.mx === 0 && input.my === 0")
    assert page.errors == []


def test_hold_digs_and_letting_go_early_leaves_the_block(site, context):  # A2
    page = open_page(site, context)
    begin(page)
    page.evaluate("setBlock(G.w, 80, 22, 78, B.LOG)")
    touch(page, "touchStart", (1, 180, 370))
    page.wait_for_function("G.dig && G.dig.t > 0.3")
    assert page.evaluate("[G.dig.x, G.dig.y, G.dig.z]") == [80, 22, 78]
    touch(page, "touchEnd")
    page.wait_for_function("!G.dig")
    assert page.evaluate("[blockAt(G.w, 80, 22, 78), count(B.LOG)]") == page.evaluate("[B.LOG, 0]")
    touch(page, "touchStart", (1, 180, 370))
    page.wait_for_function("blockAt(G.w, 80, 22, 78) === 0")
    touch(page, "touchEnd")
    assert page.evaluate("count(B.LOG)") == 1
    assert page.errors == []


def test_tap_places_the_chosen_block_never_inside_me(site, context):  # A3
    page = open_page(site, context)
    begin(page)
    page.evaluate("give(B.PLANK, 5); setBlock(G.w, 80, 22, 77, B.STONE)")
    tap(page, 180, 370)
    page.wait_for_function("blockAt(G.w, 80, 22, 78) === B.PLANK")
    assert page.evaluate("count(B.PLANK)") == 4
    page.evaluate("G.p.pitch = -1.5")  # straight down: the place is where I stand
    page.wait_for_timeout(100)
    tap(page, 180, 370)
    page.wait_for_timeout(200)
    assert page.evaluate("[count(B.PLANK), blockAt(G.w, 80, 21, 80)]") == [4, 0]


def test_a_drag_only_looks(site, context):  # A4
    page = open_page(site, context)
    begin(page)
    page.evaluate("give(B.PLANK, 5); setBlock(G.w, 80, 22, 78, B.LEAF)")
    touch(page, "touchStart", (1, 180, 370))
    for x in [*range(180, 300, 10), *range(300, 175, -10)]:  # back to where it began, for long
        touch(page, "touchMove", (1, x, 370))
        page.wait_for_timeout(25)
    page.wait_for_timeout(300)
    assert page.evaluate("G.dig") is None
    touch(page, "touchEnd")
    page.wait_for_timeout(100)
    assert page.evaluate("[count(B.PLANK), blockAt(G.w, 80, 22, 78)]") == page.evaluate("[5, B.LEAF]")


def test_from_nothing_to_a_diamond_pickaxe_on_many_islands(site, context):  # A5
    page = open_page(site, context)
    out = page.evaluate("""() => [1, 22, 333, 4444, 55555, 666666, 7777777, 88888888].map(seed => {
      newGame('selviytyminen', seed); const w = G.w, s = w.spawn;
      // Dig the nearest ones of a kind by the game's own rules, then craft by them.
      const dig = (ids, n, item, or) => { const has = () => count(item) + (or ? count(or) : 0); const all = []; w.b.forEach((id, i) => { if (ids.includes(id)) { const x = i % WX, y = Math.floor(i / LAYER), z = Math.floor(i / WX) % WZ; all.push([dist2(x - s.x, z - s.z), x, y, z]); } });
        all.sort((a, b) => a[0] - b[0]); let far = 0; for (const [d, x, y, z] of all) { if (has() >= n) break; breakBlock(x, y, z); far = d; } return has() >= n ? Math.round(far) : -1; };
      const make = out => { const rc = RECIPES.find(r => r.out === out && !lacks(r)); return !!rc && craft(rc); }, ok = [], far = [];
      const put = id => { const x = Math.floor(s.x), y = Math.floor(s.y), z = Math.floor(s.z) + 2; for (let Y = y; Y < y + 3; Y++) if (!blockAt(w, x + (id === B.OVEN), Y, z)) { setBlock(w, x + (id === B.OVEN), Y, z, id); take(id, 1); return true; } return false; };
      far.push(dig([B.LOG, B.BIRCH], 8, B.LOG, B.BIRCH)); for (let i = 0; i < 8; i++) ok.push(make(B.PLANK));
      ok.push(make(I.STICK), make(I.STICK), make(I.STICK), make(B.TABLE), put(B.TABLE), make(toolId('hakku', 1)));
      far.push(dig([B.STONE], 11, B.COBBLE)); ok.push(make(toolId('hakku', 2))); far.push(dig([B.COAL_ORE], 4, I.COAL)); far.push(dig([B.IRON_ORE], 4, B.IRON_ORE)); ok.push(make(B.OVEN), put(B.OVEN), make(I.IRON), make(I.IRON), make(toolId('hakku', 3)));
      far.push(dig([B.DIAMOND_ORE], 3, I.DIAMOND)); ok.push(make(toolId('hakku', 4))); return { ok: ok.every(Boolean), far, sheep: G.mobs.filter(m => m.kind === 'lammas').length };
    })""")
    for island in out:
        assert island["ok"], out
        assert island["far"][0] <= 25 and 0 <= min(island["far"]) and max(island["far"]) <= 60, out
        assert island["sheep"] >= 3, out


def test_the_wrong_tool_breaks_it_for_nothing_and_names_the_right_one(site, context):  # A6
    page = open_page(site, context)
    rules(page)
    out = page.evaluate("""() => { setBlock(G.w, 80, 21, 70, B.STONE); breakBlock(80, 21, 70); give(toolId('hakku', 1), 1); G.bag[G.bag.findIndex(Boolean)].left = 9;
      setBlock(G.w, 80, 21, 70, B.IRON_ORE); breakBlock(80, 21, 70); setBlock(G.w, 80, 21, 70, B.STONE); breakBlock(80, 21, 70);
      return [heardAll.filter(h => h[0] === 'msg').map(h => h[1]), count(B.COBBLE), count(B.IRON_ORE), blockAt(G.w, 80, 21, 70)]; }""")
    assert out == [["Tähän tarvitaan hakku", "Tähän tarvitaan kivihakku"], 1, 0, 0]


def test_monsters_come_in_the_dark_not_by_torches_and_burn_by_day(site, context):  # A7
    page = open_page(site, context)
    page.evaluate("() => { window.realLurk = lurk; }")
    rules(page)
    out = page.evaluate("""() => { const tries = () => { G.mobs = []; for (let i = 0; i < 400; i++) realLurk(); return G.mobs.length; };
      G.time = 0.3; const day = tries(); G.time = 0.8; const dark = tries();
      for (let x = 50; x < 110; x += 6) for (let z = 50; z < 110; z += 6) setBlock(G.w, x, 21, z, B.TORCH);
      tries(); const lit = G.mobs.filter(m => m.x < 110 && m.z < 110).length;   // a monster may stand just outside the field, where no torch is
      G.time = 0.3; G.mobs = []; addMob('morko', 80.5, 21, 65.5); for (let i = 0; i < 240; i++) step(1 / 60);
      return { day, dark, lit, burnt: G.mobs.length }; }""")
    assert out["day"] == 0 and out["dark"] >= 3 and out["lit"] == 0 and out["burnt"] == 0
    # A roofed cave is dark by day.
    assert page.evaluate("""() => { newGame('selviytyminen', 5); G.time = 0.3; const w = G.w; for (let y = 1; y < WY; y++) for (let z = 40; z < 120; z++) for (let x = 40; x < 120; x++) w.b[at(x, y, z)] = y > 9 && y < 13 ? 0 : y < 30 ? B.STONE : 0;
      lightAll(w); Object.assign(G.p, { x: 80.5, y: 10, z: 80.5 }); G.mobs = []; for (let i = 0; i < 400; i++) realLurk(); return G.mobs.length; }""") >= 3


def test_a_monster_hurts_but_stepping_back_saves(site, context):  # A7
    page = open_page(site, context)
    rules(page)
    assert page.evaluate("G.time = 0.8; addMob('morko', 80.5, 21, 77.5); (" + RUN + ")(6); G.p.hp") < 20
    # It has raised its arms: out of its reach before the blow, no harm.
    assert page.evaluate("""() => { G.p.hp = 20; G.mobs = []; const m = addMob('morko', 80.5, 21, 79.2); m.act = 0; let n = 0; while (!(m.wind > 0) && n++ < 200) step(1 / 60);
      G.p.z = 84.5; for (let i = 0; i < 30; i++) step(1 / 60); return [n < 200, G.p.hp]; }""") == [True, 20]


def test_bed(site, context):  # A8
    page = open_page(site, context)
    rules(page)
    out = page.evaluate("""() => { const o = []; setBlock(G.w, 82, 21, 80, B.BED); const h = { x: 82, y: 21, z: 80, id: B.BED }, last = () => heardAll[heardAll.length - 1];
      G.time = 0.3; useBlock(h); o.push(G.time, G.day, last()[1]); G.time = 0.8; addMob('morko', 85.5, 21, 80.5); useBlock(h); o.push(G.time, G.day, last()[1]);
      G.mobs = []; useBlock(h); o.push(G.time, G.day, last()[0], G.bed.join()); return o; }""")
    assert out[0:2] == [0.3, 1] and "heräät" in out[2]
    assert out[3:5] == [0.8, 1] and "liian lähellä" in out[5]
    assert out[6:] == [0.02, 2, "morning", "82,21,80"]


def test_death_leaves_the_goods_and_keeps_the_tools(site, context):  # A9
    page = open_page(site, context)
    begin(page)
    page.evaluate("""() => { setBlock(G.w, 90, 21, 90, B.BED); G.bed = [90, 21, 90]; give(B.PLANK, 7); give(I.COAL, 3); give(toolId('hakku', 2), 1); hurt(20, 'Testi'); }""")
    page.wait_for_selector("#stop:not([hidden])")
    assert "Testi" in page.inner_text("#stopNote")
    page.click("#resume")
    page.wait_for_function("screenNow === 'play' && !G.dead && G.p.hp === 20")
    assert page.evaluate("[Math.floor(G.p.x), Math.floor(G.p.z), count(B.PLANK), count(I.COAL), count(toolId('hakku', 2)), G.graves.length]") == [90, 90, 0, 0, 1, 1]
    page.evaluate("Object.assign(G.p, { x: 80.5, y: 21, z: 80.5 })")
    page.wait_for_function("!G.graves.length")
    assert page.evaluate("[count(B.PLANK), count(I.COAL)]") == [7, 3]
    # Without a bed: the start.
    assert page.evaluate("G.bed = null; hurt(20, 'Testi'); wakeUp(); dist2(G.p.x - G.w.spawn.x, G.p.z - G.w.spawn.z)") < 0.1


def test_waking_under_a_low_ceiling_stays_indoors(site, context):  # A9
    page = open_page(site, context)
    rules(page)
    # A hut two blocks high, 3 x 3 inside, the bed in one corner; then one three blocks high.
    hut = """h => { for (let y = 21; y <= 21 + h; y++) for (let z = 78; z <= 82; z++) for (let x = 78; x <= 82; x++) {
        const wall = y === 21 + h || x === 78 || x === 82 || z === 78 || z === 82; setBlock(G.w, x, y, z, wall ? B.PLANK : 0); }
      setBlock(G.w, 79, 21, 79, B.BED); G.bed = [79, 21, 79]; Object.assign(G.p, { x: 95.5, y: 21, z: 95.5 }); hurt(20, 'Testi'); wakeUp();
      return [Math.floor(G.p.x), Math.round(G.p.y * 100) / 100, Math.floor(G.p.z), bumps(G.w, G.p.x, G.p.y, G.p.z, G.p.hw, G.p.h)]; }"""
    assert page.evaluate(hut, 2) == [80, 21, 79, False]
    assert page.evaluate(hut, 3) == [79, 21.56, 79, False]


def test_a_second_world_waits_until_it_is_made(site, context):
    page = open_page(site, context)
    begin(page, field=False)
    page.click("#pause")
    page.click("#toMenu")
    page.evaluate("""() => { window.oldWorld = G.w; window.seen = [];
      const was = show; show = n => { seen.push([n, !!G && G.w !== oldWorld, G ? V3.pending() : -1]); was(n); }; }""")
    page.click("#goFree")
    page.wait_for_function("screenNow === 'play'")
    seen = page.evaluate("seen")
    assert [s[0] for s in seen] == ["wait", "play"]
    assert seen[1][1:] == [True, 0], "the new world is made and drawn before play"
    assert page.evaluate("JSON.parse(localStorage.getItem('ai-pelit:palikkamaa:vapaa')).seed === G.w.seed"), "saved at its start"


def test_reload_and_turning_keep_the_world(site, context):  # A10
    page = open_page(site, context)
    begin(page, field=False)
    look = """() => JSON.stringify([G.w.seed, G.day, blockAt(G.w, 80, 45, 80), blockAt(G.w, 81, 45, 80), G.bag.filter(Boolean), G.sel, Math.round(G.time * 50), Math.round(G.p.x), Math.round(G.p.z)])"""
    page.evaluate("window.lurk = window.herd = () => {}; G.mobs = []; setBlock(G.w, 80, 45, 80, B.WOOL_RED); setBlock(G.w, 81, 45, 80, B.TORCH); give(B.GLASS, 12); give(toolId('kirves', 3), 1); G.sel = 2; G.time = 0.31; G.day = 4")
    turn(page, {"width": 740, "height": 360})
    page.wait_for_function("document.body.classList.contains('land') && cam.w === 740")
    before = page.evaluate(look)
    page.click("#pause")
    page.reload()
    page.wait_for_function("window.V3 && V3.ready")
    assert "päivä 4" in page.inner_text("#goSurvive")
    page.click("#goSurvive")
    page.wait_for_function("screenNow === 'play'")
    assert page.evaluate(look) == before
    # The island is the same one down to its light, and a saved one matches the changed one.
    assert page.evaluate("""() => { const w = G.w, v = makeWorld(w.seed); unpackEdits(v, packEdits(w)); return v.b.every((x, i) => x === w.b[i]) && v.light.every((x, i) => x === w.light[i]); }""")


def test_light_after_changes_equals_light_made_afresh(site, context):
    page = open_page(site, context)
    assert page.evaluate("""() => { const w = makeWorld(9), r = rng(4), s = w.spawn, ids = [0, 0, 0, B.STONE, B.TORCH, B.GLASS, B.LEAF, B.WATER];
      for (let i = 0; i < 160; i++) setBlock(w, Math.floor(s.x - 8 + r() * 16), Math.floor(s.y - 9 + r() * 14), Math.floor(s.z - 8 + r() * 16), ids[Math.floor(r() * ids.length)]);
      const was = w.light.slice(); lightAll(w); let bad = 0; w.light.forEach((v, i) => { if (v !== was[i]) bad++; }); return bad; }""") == 0


def test_free_building(site, context):  # A11
    page = open_page(site, context)
    begin(page, "#goFree")
    page.click("#openBag")
    assert page.is_hidden("#tabCraft")
    assert page.evaluate("PALETTE.length") == page.locator("#slots .slot").count() - 6 >= 30
    page.click("#slots .slot[aria-label='Lasi']")
    page.click("#closeBag")
    assert page.evaluate("held().id === B.GLASS")
    page.evaluate("setBlock(G.w, 80, 22, 77, B.STONE)")
    tap(page, 180, 370)
    page.wait_for_function("blockAt(G.w, 80, 22, 78) === B.GLASS")
    assert page.evaluate("held().id === B.GLASS && held().n") == 1  # never runs out
    up_before = page.locator("#up").bounding_box()
    page.click("#fly")
    page.wait_for_selector("#downB")
    box = page.locator("#up").bounding_box()
    assert box == up_before
    touch(page, "touchStart", (1, box["x"] + 30, box["y"] + 30))
    page.wait_for_function("G.p.y > 25")
    touch(page, "touchEnd")
    page.wait_for_function("Math.abs(G.p.vy) < 0.05")
    assert page.evaluate("hurt(20, 'x'); G.time = 0.8; for (let i = 0; i < 600; i++) step(1 / 60); [G.p.hp, G.mobs.length, G.p.y > 25]") == [20, 0, True]
    page.click("#pause")
    page.click("#toMenu")
    assert page.evaluate(f"[!!localStorage['{KEY}vapaa'], !!localStorage['{KEY}selviytyminen']]") == [True, False]


def test_a_broken_save_is_told_and_kept_until_the_player_says_so(site, context):  # A12
    page = open_page(site, context)
    for bad in ("{oops", '{"v":1,"gen":1,"seed":5,"p":{"x":null},"edits":"","bag":[]}'):
        page.evaluate("([k, v]) => localStorage.setItem(k, v)", [KEY + "selviytyminen", bad])
        page.reload()
        page.wait_for_function("window.V3 && V3.ready")
        page.click("#goSurvive")
        page.wait_for_function("screenNow === 'menu' && document.getElementById('sub').textContent.includes('ei voitu lukea')")
        assert page.evaluate(f"localStorage['{KEY}selviytyminen']") == bad
    page.click("#newSurvive")  # asks once more first
    assert "Varmasti" in page.inner_text("#newSurvive")
    assert page.evaluate(f"localStorage['{KEY}selviytyminen']") == bad
    page.click("#newSurvive")
    page.wait_for_function("screenNow === 'play'")
    assert page.evaluate("saved('selviytyminen').seed === G.w.seed")


def test_a_full_phone_is_told_and_the_old_save_stays(site, context):  # A12
    page = open_page(site, context)
    begin(page)
    page.click("#pause")
    old = page.evaluate(f"localStorage['{KEY}selviytyminen']")
    page.evaluate("() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; }")
    page.click("#resume")
    page.click("#pause")
    assert "täynnä" in page.inner_text("#stopNote")
    assert page.evaluate(f"localStorage['{KEY}selviytyminen']") == old


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_everything_fits(site, context, size):  # A13
    page = open_page(site, context, *size)
    fits = """ids => ids.filter(id => { const r = document.querySelector(id).getBoundingClientRect(); if (!r.width) return true;
      const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), e = document.querySelector(id);
      return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || !(e.contains(t)); })"""
    # Both saves there: the fullest menu.
    begin(page, "#goFree")
    up = page.locator("#up").bounding_box()
    page.click("#fly")
    page.wait_for_selector("#downB:not([hidden])")
    assert page.locator("#up").bounding_box() == up
    assert page.evaluate(fits, ["#pause", "#fly", "#up", "#downB", "#openBag"]) == []
    page.click("#pause")
    page.click("#toMenu")
    begin(page)
    assert page.evaluate(fits, ["#pause", "#up", "#openBag"]) == []
    page.click("#openBag")
    assert page.evaluate(fits, ["#tabBag", "#tabCraft", "#closeBag", "#slots .slot:last-child"]) == []
    page.click("#tabCraft")
    assert page.evaluate(fits, ["#recipes .rc"]) == []
    page.click("#closeBag")
    page.click("#pause")
    assert page.evaluate(fits, ["#resume", "#toMenu"]) == []
    page.click("#toMenu")
    assert page.evaluate(fits, ["#goSurvive", "#newSurvive", "#goFree", "#newFree", "#multi", "#wear"]) == []
    # The way back to the shelf is not under anything.
    assert page.evaluate("""() => { const h = document.querySelector('#menu h1').getBoundingClientRect(); return h.top >= 40 && h.bottom < innerHeight; }""")
    assert page.errors == []


def test_crafting_with_the_bag_open(site, context):
    page = open_page(site, context)
    begin(page)
    page.evaluate("give(B.LOG, 3); G.sel = 0")
    page.click("#openBag")
    t = page.evaluate("G.time")
    page.click("#tabCraft")
    page.click(f"#recipes .rc.yes")
    assert page.evaluate("[count(B.LOG), count(B.PLANK)]") == [2, 4]
    page.click("#tabBag")
    page.wait_for_timeout(200)
    assert page.evaluate("G.time") == t  # the world stands still
    n = page.evaluate("G.bag.findIndex(s => s && s.id === B.PLANK)")
    page.click("#slots .slot[aria-label='Lankku']")
    page.locator("#slots .slot").nth(3).click()
    assert page.evaluate("G.bag[9].id === B.PLANK") and n != 9


def test_solo_can_continue_offline_in_both_modes(site, context):
    page = open_page(site, context)
    context.set_offline(True)
    for button in ("#goSurvive", "#goFree"):
        begin(page, button, field=False)
        seed = page.evaluate("G.w.seed")
        page.click("#pause")
        page.click("#toMenu")
        begin(page, button, field=False)
        assert page.evaluate("!party && G.w.seed") == seed
        page.click("#pause")
        page.click("#toMenu")
    assert not page.errors


def test_guest_frames_between_messages(site, context):
    page = open_page(site, context)
    begin(page)
    # Read the actual three.js camera on a controlled clock, with no network jitter.
    frames, target, retries = page.evaluate("""async () => {
      const T = await THREE_LIB, proto = T.PerspectiveCamera.prototype, update = proto.updateMatrixWorld;
      let now = performance.now(), x;
      proto.updateMatrixWorld = function(...args) { x=this.position.x; return update.apply(this,args); };
      performance.now = () => now;
      party = {gen:1,received:1,ready:true,actions:[],moves:0,seq:0};
      const mob = addMob('morko',83,21,80);
      const send = (pos,stamp,warp=1) => receiveIsland({gen:1,seq:party.received+1,i:0,count:1,
        chunk:JSON.stringify({stamp,events:[],players:[],delta:[],time:G.time,day:1,graves:[],
          self:{p:{...G.p,x:pos},warp},mobs:[{...mob,x:pos+3}],shots:[{serial:9,x:pos+2,y:22,z:80}]})});
      const frames = [];
      function draw(ms) {
        now+=ms; V3.draw(now);
        const view = party.view || G;
        frames.push([x, view.mobs[0].x-3, view.shots[0].x-2]);
      }
      try {
        setBlock(G.w,80,22,78,B.STONE);
        send(80.7,1); draw(0); now+=70; send(81.2,1.07);
        draw(65); draw(14);
        requestAction('tap',{x:0,y:0,z:-1});
        const tap = party.actions[0], target = tap.y;
        if (targetOf(tapDirection(tap.x,tap.point)).key !== target) throw Error('wrong face');
        draw(14); draw(10000);
        send(82,1.14,2); draw(1);
        const retries = [], seq = party.received+1;
        party.retry=2;
        for (let i=0;i<2;i++) {
          party.retry-=1.9;
          receiveIsland({gen:1,seq,i,count:3,chunk:i ? ' ' : '{'});
          retries.push(party.retry);
        }
        return [frames,target,retries];
      } finally { party=null; delete performance.now; proto.updateMatrixWorld=update; }
    }""")
    for start, first, second, third, stalled, warp in zip(*frames):
        assert start == pytest.approx(80.7)
        assert start < first < second < third < 81.2
        assert stalled == pytest.approx(81.2)
    assert frames[-1][0] == 82
    assert target.startswith("80,22,78,")
    assert retries == [3, 3]


def test_shared_island(site, browser):
    from test_rooms_lib import Relay, make_room, join
    shutil.copytree(ROOT / "games" / "palikkamaa", site.games / "palikkamaa", dirs_exist_ok=True)
    site.build()
    class IslandRelay(Relay):
        lost = False
        largest = 0

        def message(self, room, me, text):
            m = json.loads(text)
            if m.get("t") == "island":
                self.largest = max(self.largest, len(text))
                if m["i"] == 1 and not self.lost:
                    self.lost = True
                    return
            super().message(room, me, text)

    relay = IslandRelay()
    pages = []

    def phone(name, path):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        ctx.add_init_script(f"""localStorage.setItem('ai-pelit:_pelaaja:nimi', '"{name}"')""")
        p = ctx.new_page()
        pages.append(p)
        p.errors = []
        p.on("pageerror", lambda e: p.errors.append(e.stack or str(e)))
        relay.attach(p)
        p.goto(site.url + URL)
        assert p.locator("#multi").count()
        return p

    host, code = make_room(phone)
    guest = join(phone, "Sini", code)
    host.evaluate("for(const mode of ['vapaa','selviytyminen']) localStorage[KEY+mode]='solo'")
    host.click("#aipr-start")
    for page in pages:
        page.wait_for_function("screenNow==='play' && friends.size === 1")
    assert host.evaluate("G.mode") == guest.evaluate("G.mode") == "selviytyminen"
    # Two players, one host clock. A friend in the line of sight is never an attack target.
    host.evaluate(FIELD)
    assert host.evaluate("""() => {
      const a = living().find(v => v !== G);
      G.time=.68; step(1/60);
      const warned = a.events.some(([k])=>k==='night');
      setBlock(G.w,81,21,79,B.BED);
      Object.assign(a.p,{x:81.5,y:21,z:80.5});
      a.bed=[81,21,79]; a.rest=true; a.last=party.time-.6;
      a.controls.mx=1; moveParty(1/60);
      const waiting = a.rest && !a.controls.mx;
      a.rest=false;
      return [warned,waiting];
    }""") == [True, True]
    guest.wait_for_function("document.querySelector('#toast').textContent.includes('Yö tulee')")
    assert host.evaluate("""() => {
      const a = living().find(v => v !== G);
      Object.assign(a.p,{x:80.5,y:21,z:78.5});
      const d = {x:0,y:-.25,z:-.96824584};
      tapAt(d);
      const m = addMob('morko',80.5,21,78.5);
      G.time = .8; tapAt(d); const damage = m.hp < MOBS.morko.hp;
      m.act = 0; m.turn = 0; m.wind = .01;
      step(1/60);
      const hit = a.p.hp;
      G.mobs = [];
      const bed = x => ({x,y:21,z:79,id:B.BED});
      setBlock(G.w,79,21,79,B.BED); setBlock(G.w,81,21,79,B.BED);
      useBlock(bed(79));
      const waited = night() && G.rest && G.day === 1;
      setBlock(G.w,79,21,79,0); checkSleep();
      const cancelled = !G.rest;
      setBlock(G.w,79,21,79,B.BED); useBlock(bed(79));
      asPlayer(a,()=>useBlock(bed(81)));
      return [damage,hit,G.p.hp,waited,cancelled,G.day,a.p.food,G.p.food,night()];
    }""") == [True, 17, 20, True, True, 2, 17, 17, False]
    guest.wait_for_function("G.day === 2 && G.p.food === 17")
    # Do not close a door around the other player.
    assert host.evaluate("""() => {
      const door = {x:80,y:21,z:78,id:B.OPEN};
      setBlock(G.w,80,21,78,B.OPEN); setBlock(G.w,80,22,78,B.OPEN_UP);
      useBlock(door);
      const safe = blockAt(G.w,80,21,78)===B.OPEN;
      setBlock(G.w,80,21,78,0); setBlock(G.w,80,22,78,0);
      return safe;
    }""")
    host.click("#openBag")
    before = host.evaluate("G.time")
    host.wait_for_function(f"G.time > {before}")
    host.click("#closeBag")
    # Competing digs on the same tick, plus a replay of a confirmed craft.
    assert host.evaluate("""() => {
      const a = living().find(v => v !== G);
      Object.assign(a.p,{x:80.5,y:21,z:80.5});
      setBlock(G.w,80,22,78,B.LOG);
      for (const v of [G,a]) {
        v.controls.aim = {x:0,y:0,z:-1}; v.p.wait=0;
        asPlayer(v,()=>digStep(.01)); v.dig.t=v.dig.need;
      }
      step(1/60);
      neutral(G); neutral(a);
      const logs = count(B.LOG) + asPlayer(a,()=>count(B.LOG));
      asPlayer(a,()=>give(B.LOG,2));
      const action = {op:'craft',x:RECIPES.findIndex(r=>r.out===B.PLANK),n:1};
      const msg = {t:'controls',gen:a.gen,seq:a.lastSeq+1,yaw:0,pitch:0,input,actions:[action]};
      receiveControls(msg,a); msg.seq++; receiveControls(msg,a);
      return [logs,asPlayer(a,()=>count(B.PLANK))];
    }""") == [1, 4]
    relay.drop(guest)
    host.wait_for_function("rooms.paused")
    assert host.evaluate("() => {let t=G.time; partyStep(.1); return G.time===t}")
    host.click("#aipr-goOn")
    host.wait_for_function("!rooms.paused && living().length===1")
    assert host.evaluate("""() => {
      G.time=.8; useBlock({x:79,y:21,z:79,id:B.BED});
      return !night() && G.day===3;
    }""")
    relay.back(guest)
    guest.wait_for_function("!rooms.paused && screenNow==='play' && count(B.PLANK)===4")
    host.wait_for_function("living().length===2")
    # A burst of requests must trigger only one fresh world.
    assert host.evaluate("""() => {
      const a = living().find(v=>v!==G), gen=a.gen;
      for(let i=0;i<5;i++) receiveControls({t:'refresh'},a);
      partyStep(1/60); partyStep(1/60);
      return a.gen-gen;
    }""") == 1
    host.wait_for_function("living().length===2")
    # Over the relay limit even before adding the players. Reload with Up still held.
    guest.locator("#up").dispatch_event("pointerdown")
    host.wait_for_function("living().some(a=>a!==G && a.controls.jump)")
    host.evaluate("""() => { for(let i=0;i<30000;i++) G.w.touched.add(i);
      setBlock(G.w,81,45,80,B.GLASS); save(); }""")
    guest.reload()
    guest.wait_for_function("screenNow==='play' && G.w.touched.size>=30000 && blockAt(G.w,81,45,80)===B.GLASS")
    assert relay.lost and relay.largest < 64000
    assert guest.evaluate("Object.keys(localStorage).filter(k=>k.startsWith(KEY))") == []
    host.wait_for_function("living().length===2")
    assert host.evaluate("living().every(a=>!a.controls.jump)")
    assert guest.evaluate("!input.jump")
    assert host.evaluate("() => {const t=party.time; spare=0; before=performance.now()-10000; const raf=window.requestAnimationFrame; window.requestAnimationFrame=()=>{}; try { loop(performance.now()); return party.time-t <= .101 && [...friends.values()][0].track.at()!==null; } finally {window.requestAnimationFrame=raf;} }")
    assert host.evaluate("""() => {
      const a = living().find(v=>v!==G);
      asPlayer(a,()=>{ give(toolId('hakku',1),1,7); die('test'); });
      return a.dead && !G.dead && a.bag.filter(Boolean).length===1;
    }""")
    guest.wait_for_function("screenNow==='dead'")
    guest.click("#resume")
    guest.wait_for_function("screenNow==='play' && G.bag.some(s=>s?.left===7)")
    relay.drop(host)
    guest.wait_for_function("rooms.paused")
    relay.back(host)
    host.wait_for_function("!rooms.paused && living().length===2")
    guest.wait_for_function("!rooms.paused && screenNow==='play' && G.bag.some(s=>s?.left===7)")
    host.evaluate("save(); save()")
    seed = host.evaluate("G.w.seed")
    host.evaluate("rooms.stopRound()")
    guest.wait_for_function("!party")
    # Simulate the checkpoint having been written under a previous room code.
    host.evaluate("""() => {
      const prefix = KEY+'huone:selviytyminen:';
      const other = rooms.code==='ABCD' ? 'EFGH' : 'ABCD';
      localStorage[prefix+other] = localStorage[prefix+rooms.code];
      localStorage.removeItem(prefix+rooms.code);
    }""")
    host.click("#aipr-start")
    host.wait_for_function("screenNow==='play' && living().length===2")
    assert host.evaluate("G.w.seed") == seed
    assert host.evaluate("blockAt(G.w,81,45,80)===B.GLASS")
    assert host.evaluate("G.bag.filter(s=>s?.left===7).length + G.graves.flatMap(g=>g.items).filter(s=>s.left===7).length") == 1
    host.reload()
    guest.wait_for_function("!party && screenNow==='menu'")
    host.wait_for_function("rooms.isHost && rooms.members.length===2")
    for name in ("Kari", "Aino", "Saku"):
        join(phone, name, code)
    host.wait_for_function("rooms.members.length===5")
    host.select_option("#islandMode", "vapaa")
    host.click("#aipr-start")
    for page in pages:
        page.wait_for_function("screenNow==='play' && free() && friends.size===4")
    # A guest places on a known face, and all four peers see the new block.
    host.evaluate("""() => {
      const a = living().find(v=>v!==G);
      Object.assign(a.p,{x:40.5,y:42,z:40.5,vy:0});
      for(let y=41;y<46;y++) for(let z=37;z<=40;z++) setBlock(G.w,40,y,z,0);
      setBlock(G.w,40,41,40,B.BRICK); setBlock(G.w,40,43,37,B.GLASS);
    }""")
    guest.wait_for_function("party.view?.p.x===40.5 && blockAt(G.w,40,43,37)===B.GLASS")
    guest.evaluate("requestAction('tap',{x:0,y:0,z:-1})")
    for page in pages:
        page.wait_for_function("blockAt(G.w,40,43,38)===B.PLANK")
    guest.click("#fly")
    guest.wait_for_selector("#downB")
    guest.locator("#up").dispatch_event("pointerdown")
    host.wait_for_function("living().some(a=>a !== G && a.p.vy>1)")
    guest.locator("#up").dispatch_event("pointerup")
    assert host.evaluate("""() => {
      const k = KEY+party.key, prev = localStorage[k], original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key===k) throw Error('full');
        original.call(this,key,value);
      };
      try {
        save(); const warned = !$('saveError').hidden;
        rooms.stopRound();
        return warned && localStorage[k]===prev;
      } finally { Storage.prototype.setItem = original; }
    }""")
    assert host.evaluate("Object.keys(localStorage).filter(k=>k.startsWith(KEY+'huone:')).length") == 2
    assert host.evaluate("['vapaa','selviytyminen'].every(mode=>localStorage[KEY+mode]==='solo')")
    host.wait_for_function("document.body.innerText.includes('Tallennus epäonnistui')")
    # An existing writer in this origin must keep exclusive ownership.
    host.evaluate("""() => new Promise(resolve => {
      navigator.locks.request(KEY+'huone:vapaa:',()=>new Promise(release=>{
        window.releaseTestLock=release; resolve();
      }));
    })""")
    host.click("#aipr-start")
    host.wait_for_function("!party && document.body.innerText.includes('ei voitu avata')")
    host.evaluate("releaseTestLock(); rooms.note(''); localStorage[KEY+'huone:vapaa:'+rooms.code]='broken'")
    host.click("#aipr-start")
    host.wait_for_function("!party && document.body.innerText.includes('ei voitu avata')")
    assert host.evaluate("localStorage[KEY+'huone:vapaa:'+rooms.code]") == "broken"
    for page in pages:
        page.context.close()
        assert not page.errors


def test_a_phone_that_comes_to_watch_leaves_the_player_alone(site, browser):
    """#869: it gets the island as it is and then what the followed player gets; the player's stream goes on."""
    from test_rooms_lib import Relay, close, make_room, join
    shutil.copytree(ROOT / "games" / "palikkamaa", site.games / "palikkamaa", dirs_exist_ok=True)
    site.build()
    relay = Relay()
    pages = []

    def phone(name, path):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        ctx.add_init_script(f"""localStorage.setItem('ai-pelit:_pelaaja:nimi', '"{name}"')""")
        p = ctx.new_page()
        pages.append(p)
        p.errors = []
        p.on("pageerror", lambda e: p.errors.append(e.stack or str(e)))
        relay.attach(p)
        p.goto(site.url + URL)
        return p

    host, code = make_room(phone)
    guest = join(phone, "Sini", code)
    host.click("#aipr-start")
    for page in pages:
        page.wait_for_function("screenNow==='play' && friends.size === 1")
    host.evaluate("setBlock(G.w, 70, 30, 70, 1)")
    gen = guest.evaluate("party.gen")
    guest.evaluate("window.__shown = []; { const real = show; show = s => { __shown.push(s); real(s); }; } 0")
    late = join(phone, "Onni", code)
    late.wait_for_function("rooms.watching && screenNow === 'play' && party.ready")
    assert guest.evaluate("[party.gen, __shown]") == [gen, []]
    same = "[...G.w.b].reduce((h, v, i) => (h * 31 + v * (i + 1)) % 1000003, 7)"
    assert late.evaluate("party.me") == guest.evaluate("party.me")
    assert late.evaluate(same) == host.evaluate(same)
    # Later: a block, the player's walk and where the player looks.
    host.evaluate("setBlock(G.w, 71, 30, 70, 1)")
    late.wait_for_function("G.w.b[71 + 70 * WX + 30 * LAYER] === 1")
    guest.evaluate("G.p.yaw = 1.25")
    late.wait_for_function("Math.abs(G.p.yaw - 1.25) < .01")
    # A pause sends the island afresh to the player; the watcher goes on with it.
    late.evaluate("window.__same = 1")
    relay.drop(guest)
    host.wait_for_function("rooms.paused")
    relay.back(guest)
    guest.wait_for_function(f"!rooms.paused && party.gen > {gen} && party.ready", timeout=15000)
    late.wait_for_function(f"!rooms.paused && party.gen > {gen} && party.ready", timeout=15000)
    host.evaluate("setBlock(G.w, 72, 30, 70, 1)")
    late.wait_for_function("G.w.b[72 + 70 * WX + 30 * LAYER] === 1")
    assert late.evaluate("window.__same") == 1
    # The watcher's own connection drops: its page starts over and watches on, and that is no new play.
    plays = []
    late.on("request", lambda r: plays.append(r.url) if "/api/plays" in r.url else None)
    mine = host.evaluate("rooms.members.find(m => m.name === 'Onni').id")  # rooms.me there is the followed player's
    relay.blocked.add(mine)
    for r in relay.rooms.values():
        close(r["socks"][mine], 1001, "")
    late.wait_for_function("!rooms.connected")
    host.evaluate("setBlock(G.w, 73, 30, 70, 1)")
    host.wait_for_timeout(300)
    assert not host.evaluate("rooms.paused")
    relay.blocked.discard(mine)
    late.wait_for_function("!window.__same && window.AiPelitRooms?.watching && screenNow === 'play' && party?.ready"
                           " && G.w.b[73 + 70 * WX + 30 * LAYER] === 1", timeout=20000)
    late.wait_for_timeout(300)
    assert plays == []
    assert host.errors == guest.errors == late.errors == []
