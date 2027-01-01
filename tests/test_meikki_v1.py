"""Meikkaus v1 (#1139): free make-up with a finger, for one player, and the pictures kept in the gallery."""
import json
import shutil

import pytest

from conftest import ROOT, turn

URL = "games/meikki/v1/"
KEY = "ai-pelit:meikki:"
# The colour a pixel of a make-up canvas has at a spot of the face, [r, g, b, a].
INK = "([layer, x, y]) => [...Paint[layer].getImageData(x * LAYER, y * LAYER, 1, 1).data]"


@pytest.fixture
def page(site, context):
    shutil.copytree(ROOT / "games" / "meikki", site.games / "meikki")
    site.build()
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.set_viewport_size({"width": 360, "height": 740})
    page.add_init_script("Element.prototype.requestFullscreen = null")
    page.goto(site.url + URL)
    yield page
    assert page.errors == []


# Chromium smooths a few edge pixels differently when the same strokes are painted again.
KEEP = "window.before = Paint.skin.getImageData(0, 0, FACE_W * LAYER, FACE_H * LAYER).data.slice()"
CHANGED = """() => { const now = Paint.skin.getImageData(0, 0, FACE_W * LAYER, FACE_H * LAYER).data; let n = 0, inked = 0;
  for (let i = 3; i < now.length; i += 4) { if (now[i]) inked++; if (Math.abs(now[i] - window.before[i]) > 8) n++; } return n / inked; }"""


def rest(page):
    """Waits until the camera and the eyes have stopped."""
    page.wait_for_function("!asked && cam.s > 0 && Math.abs(cam.s - camTarget().s) < 0.01")


def start(page, face="aino"):
    page.click(f"[data-face={face}]")
    rest(page)


def pick(page, tool, color=None):
    page.click(f"[data-tool={tool}]")
    if color:
        page.click(f"[data-color='{color}']")
    rest(page)


def drag(page, *points):
    spots = page.evaluate("""pts => { const r = canvas.getBoundingClientRect();
      return pts.map(([x, y]) => [(x - cam.x) * cam.s + r.left + r.width / 2, (y - cam.y) * cam.s + r.top + r.height / 2]); }""", list(points))
    page.mouse.move(*spots[0])
    page.mouse.down()
    for x, y in spots[1:]:
        page.mouse.move(x, y, steps=6)
    page.mouse.up()


def ink(page, x, y, layer="skin"):
    return page.evaluate(INK, [layer, x, y])


def seen(page, x, y):
    """The colour on the screen at a spot of the face."""
    return page.evaluate("""([x, y]) => { const d = canvas.width / canvas.clientWidth;
      return [...ctx.getImageData(((x - cam.x) * cam.s + canvas.clientWidth / 2) * d, ((y - cam.y) * cam.s + canvas.clientHeight / 2) * d, 1, 1).data]; }""", [x, y])


def saved(page, name):
    return json.loads(page.evaluate("k => localStorage.getItem(k)", KEY + name) or "null")


def shown(page):
    return page.evaluate("document.body.dataset.screen")


@pytest.mark.parametrize("tool, x, y", [("pohja", 120, 300), ("puna", 110, 320), ("luomi", 130, 240), ("rajaus", 130, 275), ("maali", 150, 190)])
def test_each_brush_leaves_its_colour_on_both_sides(page, tool, x, y):
    start(page)
    pick(page, tool)
    drag(page, (x - 8, y), (x + 8, y), (x - 8, y), (x + 8, y))
    here, there = ink(page, x, y), ink(page, 400 - x, y)
    assert here[3] > 30 and there[3] > 30
    want = page.evaluate("[1, 3, 5].map(i => parseInt(picked[tool.id].slice(i, i + 2), 16))")
    assert all(abs(a - b) < 20 for a, b in zip(here, want))


def test_one_side_only_when_asked(page):
    start(page)
    page.click("#sides")
    pick(page, "maali")
    drag(page, (140, 190), (160, 190))
    assert ink(page, 150, 190)[3] > 200 and ink(page, 250, 190)[3] == 0


def test_lipstick_stays_on_the_lips_and_paint_on_the_skin(page):
    start(page)
    pick(page, "huuli")
    drag(page, (200, 385), (200, 420))
    assert ink(page, 200, 385, "lips")[3] > 100
    assert ink(page, 200, 410)[3] == 0
    bare = seen(page, 200, 410)
    page.click("[data-tool=kumoa]")
    rest(page)
    assert seen(page, 200, 410) == bare
    pick(page, "maali")
    beside = seen(page, 20, 130)
    drag(page, (150, 190), (20, 130))
    rest(page)
    assert min(seen(page, 145, 188)) > 200 and seen(page, 20, 130) == beside


def test_mascara_grows_the_lashes_and_wiping_takes_it_off(page):
    start(page)
    pick(page, "ripsi")
    lengths = "Paint.lashes.map(eye => eye.reduce((sum, l) => sum + l.g, 0))"
    assert page.evaluate(lengths) == [0, 0]
    drag(page, (100, 250), (168, 262), (100, 250), (168, 262))
    grown = page.evaluate(lengths)
    assert min(grown) > 3
    pick(page, "pyyhi")
    drag(page, (100, 250), (168, 262), (100, 250), (168, 262))
    assert max(page.evaluate(lengths)) < 0.5


def test_glitter_is_the_same_after_undoing_a_later_stroke(page):
    start(page)
    pick(page, "kimalle")
    drag(page, (100, 300), (125, 310))
    page.evaluate(f"void ({KEEP})")
    assert page.evaluate("Paint.glitter.length") > 0
    drag(page, (150, 200), (160, 200))
    page.click("[data-tool=kumoa]")
    assert page.evaluate(CHANGED) < 0.02


def test_undo_goes_all_the_way_back_past_the_kept_strokes(page):
    start(page)
    pick(page, "maali")
    page.evaluate("""() => { for (let i = 0; i < 30; i++) { const s = { t: 'maali', c: '#ffffff', m: false, z: 1, p: [280, 340 + i * 12] };
      Paint.stroke(s); add(s); } }""")
    drawn = "Array.from({ length: 30 }, (_, i) => Paint.skin.getImageData(140 * LAYER, (170 + i * 6) * LAYER, 1, 1).data[3] > 200 ? 1 : 0)"
    for left in range(30, 0, -1):
        assert sum(page.evaluate(drawn)) == left
        page.evaluate("undoButton.click()")
    assert sum(page.evaluate(drawn)) == 0 and page.is_disabled("[data-tool=kumoa]")


def test_shadow_and_liner_on_the_closed_lid_show_when_the_eye_opens(page):
    start(page)
    pick(page, "luomi", "#3b6fd4")
    assert page.evaluate("open") == [0, 0]
    drag(page, (115, 262), (150, 262), (115, 258), (150, 258), (115, 264), (150, 264))
    page.click("#whole")
    rest(page)
    assert min(page.evaluate("open")) > 0.9
    # The strip between the crease and the open eye holds blue, and a bare eye's does not.
    blue = """() => { const at = along(upperLid(1), 0.5), d = canvas.width / canvas.clientWidth;
      const p = ctx.getImageData(((MID - EYE_X - at[0] - cam.x) * cam.s + canvas.clientWidth / 2) * d, ((EYE_Y + at[1] - 7 - cam.y) * cam.s + canvas.clientHeight / 2) * d, 1, 1).data; return p[2] - p[0]; }"""
    assert page.evaluate(blue) > 0
    page.evaluate("Paint.clear(); ask()")
    rest(page)
    assert page.evaluate(blue) < -20


def test_wash_clears_everything_and_undo_brings_it_back(page):
    start(page)
    pick(page, "maali")
    drag(page, (140, 190), (160, 190))
    pick(page, "pyyhi")
    page.click("text=Pese koko naama")
    assert ink(page, 150, 190)[3] == 0
    page.click("[data-tool=kumoa]")
    assert ink(page, 150, 190)[3] > 200


def test_a_reload_keeps_the_unfinished_face_exactly(page):
    start(page, "samira")
    for tool, a, b in [("puna", (105, 320), (135, 310)), ("maali", (140, 190), (160, 170)), ("rajaus", (100, 268), (165, 272))]:
        pick(page, tool)
        drag(page, a, b)
    before = page.evaluate("Paint.skin.canvas.toDataURL()")
    page.reload()
    assert page.inner_text("[data-face=samira] b") == "Jatka"
    start(page, "samira")
    page.evaluate("""async url => { const img = new Image(); img.src = url; await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', IN_MEMORY);
      c.drawImage(img, 0, 0); window.before = c.getImageData(0, 0, img.width, img.height).data; }""", before)
    assert page.evaluate(CHANGED) < 0.02


def test_points_survive_packing_also_after_a_fast_swipe(page):
    start(page)
    page.evaluate("""() => { stroke = { t: 'maali', c: '#ffffff', m: false, z: 1, p: [20, 20] }; finger = {};
      move(...[350, 400]); window.fast = stroke.p; stroke = finger = null; }""")
    assert page.evaluate("fast.length") > 10
    assert page.evaluate("JSON.stringify(unpackPoints(JSON.parse(JSON.stringify(packPoints(fast))))) === JSON.stringify(fast)")


def test_another_face_asks_before_an_unpictured_one_is_left(page):
    start(page)
    drag(page, (110, 320), (130, 320))
    page.click("#done")
    page.click("#other")
    page.click("[data-face=onni]")
    assert "Aino on vielä kesken" in page.inner_text("#ask p")
    page.click("#no")
    assert shown(page) == "menu" and saved(page, "kesken")["f"] == "aino"
    page.click("[data-face=onni]")
    page.click("#yes")
    assert shown(page) == "paint" and page.evaluate("face.id") == "onni"


def test_the_picture_goes_to_the_gallery_and_can_be_removed(page):
    start(page)
    drag(page, (110, 320), (130, 320))
    page.click("#done")
    page.click("#photo")
    assert len(saved(page, "kuvat")) == 1
    assert page.inner_text("#photo") == "Katso galleriaa"  # a second tap does not take the same picture again
    page.click("#other")
    page.click("[data-face=onni]")  # a pictured face is left without asking
    assert shown(page) == "paint"
    page.click("#done")
    page.click("#other")
    page.click("#openGallery")
    page.click("#photos button")
    page.click("#drop")
    page.click("#no")
    assert len(saved(page, "kuvat")) == 1
    page.click("#drop")
    page.click("#yes")
    assert saved(page, "kuvat") == [] and "ei ole vielä kuvia" in page.inner_text("#count")
    page.click("#closeGallery")
    page.click("[data-face=onni]")  # its picture is gone, so now it asks
    assert "Aino on vielä kesken" in page.inner_text("#ask p")
    page.click("#no")
    start(page)
    page.click("#done")
    assert page.inner_text("#photo") == "Ota kuva"


def test_a_new_stroke_allows_a_new_picture(page):
    start(page)
    page.click("#done")
    page.click("#photo")
    page.click("#more")
    rest(page)
    drag(page, (110, 320), (130, 320))
    page.click("#done")
    assert page.inner_text("#photo") == "Ota kuva"


def test_a_full_gallery_says_so_and_loses_nothing(page):
    page.evaluate("localStorage.setItem('ai-pelit:meikki:kuvat', JSON.stringify(Array(MAX_PHOTOS).fill('data:,x')))")
    start(page)
    page.click("#done")
    page.click("#photo")
    assert "täynnä" in page.inner_text("#ask p") and len(saved(page, "kuvat")) == 12
    page.click("#yes")
    assert shown(page) == "gallery"


def test_a_full_phone_says_the_picture_did_not_fit(page):
    start(page)
    page.evaluate("void (Storage.prototype.setItem = () => { throw new Error('full') })")
    page.click("#done")
    page.click("#photo")
    assert "ei mahtunut" in page.inner_text("#ask p") and not page.evaluate("photographed")


def test_a_full_phone_keeps_the_unfinished_face_while_the_game_is_open(page):
    page.evaluate("void (Storage.prototype.setItem = () => { throw new Error('full') })")
    start(page)
    drag(page, (110, 320), (130, 320))
    page.click("#done")
    page.click("#other")
    page.click("[data-face=onni]")
    assert "Aino on vielä kesken" in page.inner_text("#ask p")
    page.click("#no")
    start(page)
    assert ink(page, 120, 320)[3] > 30


def test_twelve_pictures_and_a_face_stay_under_the_save_limit(page):
    """Every phone can write JPEG; an iPhone turns WebP into a PNG ten times the size."""
    start(page, "samira")
    page.evaluate("""() => { for (let round = 0; round < 3; round++) for (const t of TOOLS.slice(0, 8)) {
      const s = { t: t.id, c: t.colors[(round * 3 + 1) % 8], m: true, z: 1, p: [200, 300 + round * 60] };
      for (let k = 1; k < 80; k++) s.p.push(200 + k * 3 % 200, 300 + round * 60 + Math.round(Math.sin(k / 4) * 30) + k * 3);
      Paint.stroke(s); add(s); } }""")
    page.click("#done")
    page.click("#photo")
    [picture] = saved(page, "kuvat")
    face = page.evaluate("new Blob([localStorage.getItem('ai-pelit:meikki:kesken')]).size")
    print(len(picture), face)
    assert picture.startswith("data:image/jpeg") and len(picture) * 12 + face < 200_000


def test_undo_waits_for_a_stroke_to_end(page):
    start(page)
    drag(page, (110, 320), (130, 320))
    box = page.locator("#view").bounding_box()
    page.mouse.move(box["x"] + 150, box["y"] + 150)
    page.mouse.down()
    page.evaluate("undoButton.click()")
    assert page.evaluate("Paint.strokes.length") == 1
    page.mouse.up()
    assert page.evaluate("Paint.strokes.length") == 2


def test_turning_the_phone_keeps_the_make_up(page):
    start(page)
    pick(page, "maali")
    drag(page, (140, 190), (160, 190))
    turn(page, {"width": 740, "height": 360})
    rest(page)
    assert ink(page, 150, 190)[3] > 200
    drag(page, (140, 210), (160, 210))  # the finger still hits where it points
    assert ink(page, 150, 210)[3] > 200


def test_a_stroke_survives_the_screen_changing_size_under_the_finger(page):
    start(page)
    pick(page, "maali")
    box = page.locator("#view").bounding_box()
    page.mouse.move(box["x"] + 150, box["y"] + 200)
    page.mouse.down()
    # A move and a new touch before the next frame, when the picture has no scale yet.
    assert page.evaluate("""() => { const n = stroke.p.length; cam.s = 0; move(200, 210);
      const same = stroke.p.length === n; ask(); return same; }""")
    for height in [700, 740, 700]:
        page.set_viewport_size({"width": 360, "height": height})
        page.mouse.move(box["x"] + 150 + height % 37, box["y"] + 205)
    page.mouse.up()
    assert page.evaluate("""() => { const e = { bubbles: true, clientX: 150, clientY: 200, pointerId: 1 };
      cam.s = 0; canvas.dispatchEvent(new PointerEvent('pointerdown', e)); ask(); return finger; }""") is None
    assert page.evaluate("Paint.strokes.length === 1 && Paint.strokes[0].p.every(Number.isFinite) && Paint.strokes[0].p.length < 200")


@pytest.mark.parametrize("width, height", [(360, 640), (360, 740), (740, 360)])
def test_every_button_fits_the_screen(page, width, height):
    page.set_viewport_size({"width": width, "height": height})
    fits = """() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).filter(b => {
      const r = b.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || b.scrollWidth > b.clientWidth + 1; }).map(b => b.textContent)"""
    assert page.evaluate(fits) == []
    start(page)
    for tool in ["luomi", "pyyhi"]:
        pick(page, tool)
        assert page.evaluate(fits) == []
    drag(page, (200, 300), (200, 320))
    page.click("#done")
    assert page.evaluate(fits) == []
    page.click("#other")
    page.click("[data-face=mohko]")  # the longest name in the question
    assert page.is_visible("#yes") and page.evaluate(fits) == []
    page.click("#no")
    start(page)
    page.click("#done")
    page.click("#photo")
    page.click("#photo")
    assert shown(page) == "gallery" and page.evaluate(fits) == []
    page.click("#photos button")
    assert page.is_visible("#drop") and page.evaluate(fits) == []


def test_nothing_is_drawn_while_nothing_moves(page):
    start(page)
    page.evaluate("window.frames = 0; const f = drawFace; drawFace = (...a) => { frames++; f(...a); }; blinkAt = -1e9; for (let i = 1; i < 99; i++) clearInterval(i)")
    rest(page)
    page.evaluate("frames = 0")
    page.wait_for_timeout(600)
    assert page.evaluate("frames") == 0
