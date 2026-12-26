"""Myrskysaari v6 (eerovil/eeron-omat-taskit#534): hats earned by winning, and the winner's dance.
H, D, F and U are the cases of the acceptance comment on the issue."""
import json

import pytest

from test_myrskysaari_v13 import KEY, TOUCH, open_game
from test_myrskysaari_v13_rooms import phones, room  # noqa: F401

WIN = "() => { brains = brains.map(() => null); if (MODES[world.m].back || MODES[world.m].teams) finish(world, MODES[world.m].teams ? me.tm : -1); else world.ps.slice(1).forEach(k => { k.chute = false; hurt(world, k, 1e9, null); }); }"


def saved(page, **saves):
    page.evaluate("s => Object.entries(s).forEach(([k, v]) => localStorage.setItem('" + KEY + "' + k, JSON.stringify(v)))", {k.replace("_", "-"): v for k, v in saves.items()})
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu' && !!G3D.project")


def start(page, m=0):
    page.tap(f"#modes [data-m='{m}']")
    page.tap("#go")
    page.evaluate("() => { world.rt = -0.02; }")
    page.wait_for_function("world.ph === 'play'")
    page.evaluate("() => { world.ps.forEach(k => { k.chute = false; }); if (world.crown) me.ct = 9; }")


@pytest.mark.parametrize("m", [0, 1, 2, 3, 4])
def test_a_win_in_any_way_earns_a_hat_and_the_winner_dances_before_the_list(site, context, m):   # H1, D1
    page = open_game(site, context)
    start(page, m)
    page.evaluate(WIN)
    page.wait_for_function("result && starOf(world) === me")
    page.wait_for_timeout(600)
    assert page.evaluate("[mode, $('end').hidden, winsAll(), world.ps.filter(k => dances(world, k)).length]") == ["play", True, 1, 4 if m in (1, 2, 4) else 1]
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert "Juhlahattu" in page.locator("#endHat").inner_text()
    page.click("#again")
    assert page.evaluate("[me.hat, $('endHat').textContent !== '' && newHat]") == [1, 0], "on at once"
    assert page.errors == []


def test_a_loss_earns_nothing_and_shows_the_list_without_a_dance(site, context):   # H1, D2
    page = open_game(site, context)
    start(page)
    page.evaluate("hurt(world, me, 1e9, null)")
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert page.evaluate("[winsAll(), starOf(world), $('endHat').textContent]") == [0, None, ""]


def test_old_wins_open_hats_and_a_locked_one_cannot_be_picked(site, context):   # H2
    page = open_game(site, context)
    saved(page, voitot=2, voitot_1=1, voitot_3=1, voitot_kaverit=1)
    assert page.evaluate("[winsAll(), hat]") == [5, 3], "the best one is on until one picks"
    page.click("#toCloset")
    assert page.locator("#hats button:not(:disabled)").count() == 4
    assert "6 voittoa" in page.locator("#hats [data-h='4']").inner_text()
    page.locator("#hats [data-h='4']").click(force=True)
    assert page.evaluate("[hat, closet.ps[0].hat]") == [3, 3]
    saved(page, hattu=7)
    assert page.evaluate("hat") == 0, "a saved hat that is not earned is not worn"


def test_a_pick_is_remembered_and_no_hat_stays_when_a_new_one_is_earned(site, context):   # H3
    page = open_game(site, context)
    saved(page, voitot=1)
    page.click("#toCloset")
    page.click("#dances [data-d='2']")
    page.click("#hats [data-h='0']")
    page.click("#closetDone")
    page.reload()
    page.wait_for_function("typeof mode !== 'undefined' && mode === 'menu'")
    assert page.evaluate("[hat, dance]") == [0, 2]
    start(page)
    page.evaluate(WIN)
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert "Lippis" in page.locator("#endHat").inner_text()
    page.click("#again")
    assert page.evaluate("[me.hat, me.dance]") == [0, 2]


def test_every_hat_on_every_outfit_and_every_dance_draws(site, context):   # H4
    page = open_game(site, context)
    saved(page, voitot=20)
    page.click("#toCloset")
    ids = page.evaluate("AiPelitOutfits.kolmiD.map(o => o.id).concat(['kurpitsa', 'noita', 'haamu', 'luuranko', 'vampyyri', 'muumio', 'joulupukki', 'tonttu', 'poro', 'lumiukko', 'harry'])")
    page.evaluate("""async ids => { for (let i = 0; i < ids.length * 2; i++) { Object.assign(closet.ps[0], { o: ids[i % ids.length], hat: 1 + i % 8, dance: i % 4 });
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); } }""", ids)
    # A costume's own hat, antlers or beanie is off under a hat, and only those.
    r = page.evaluate("""() => { const heads = ['witch', 'pukki', 'tonttu', 'poro', 'lumiukko'].map(head => underHat({ head }).head), p = { head: 'pumpkin' };
      return [heads, underHat(p) === p, underHat({ head: null, pipo: '#fff' }).pipo]; }""")
    assert r == [[None] * 5, True, None]
    assert page.errors == []


def test_every_dance_keeps_its_joints_finite_and_running_is_as_before_after_one(site, context):   # D1
    page = open_game(site, context)
    r = page.evaluate("""() => { const j = () => ({ rotation: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, position: { y: 0 } }), J = {};
      for (const n of ['armL', 'armR', 'elbL', 'elbR', 'legL', 'legR', 'kneeL', 'kneeR', 'body', 'head']) J[n] = j();
      return DANCES.map((d, n) => { const seen = new Set(); let ok = true; for (let t = 0; t < 4; t += 0.05) { const [y, turn] = dancePose(J, n, t); ok = ok && [y, turn].concat(Object.values(J).flatMap(q => [q.rotation.x, q.rotation.y, q.rotation.z])).every(Number.isFinite) && y > -0.2 && y < 1; seen.add(JSON.stringify(J)); } return [ok, seen.size > 5]; }); }""")
    assert r == [[True, True]] * 4


# What is really drawn, frame by frame: how far the dancer's front is from the camera (radians), the
# crown's height over the dancer's feet, and whether the crown's beam shows.
DRAWN = """async () => {
  const T = await window.THREE_LIB, P = T.Object3D.prototype, up = P.updateMatrixWorld;
  let scene = null, cam = null;
  P.updateMatrixWorld = function (f) { if (this.isScene && this.children.length > 9) scene = this; if (this.isPerspectiveCamera && this.far === 220) cam = this; return up.call(this, f); };
  const frame = () => new Promise(r => requestAnimationFrame(() => r()));
  while (!scene || !cam) await frame();
  P.updateMatrixWorld = up;
  const beam = o => o.isGroup && o.children.some(m => m.geometry && m.geometry.parameters && m.geometry.parameters.height === 40), out = [];
  for (let i = 0; i < 40; i++) {
    await frame();
    const crown = scene.children.find(beam), p = starOf(world), at = o => Math.hypot(o.position.x - p.dx, o.position.z - p.dz);
    const g = scene.children.filter(o => o.isGroup && o !== crown && o.children.length > 1 && at(o) < 0.001)[0];
    const d = Math.atan2(g.position.x - cam.position.x, g.position.z - cam.position.z) - (g.rotation.y - Math.PI);
    out.push({ off: Math.abs(Math.atan2(Math.sin(d), Math.cos(d))), feet: g.position.y, crown: crown.position.y - g.position.y,
      beam: crown.visible && crown.children.some(m => m.visible && m.geometry.parameters && m.geometry.parameters.height === 40) });
  }
  return out;
}"""


def test_the_crown_goes_up_and_down_with_its_dancing_holder(site, context):   # H4, D1
    page = open_game(site, context)
    start(page, 3)
    page.evaluate("() => { brains = brains.map(() => null); world.crown.by = me.id; finish(world, -1); }")
    page.wait_for_function("result && starOf(world) === me && world.crown.by === me.id")
    seen = page.evaluate(DRAWN)
    assert max(s["feet"] for s in seen) - min(s["feet"] for s in seen) > 0.2, "the dance jumps"
    assert all(abs(s["crown"] - 1.95) < 0.01 for s in seen), seen
    assert not any(s["beam"] for s in seen)


@pytest.mark.parametrize("why", ["a finger looks around", "something stands in front"])
def test_the_dancer_faces_the_camera(site, context, why):   # D1
    page = open_game(site, context)
    start(page)
    if why == "something stands in front":
        page.evaluate("() => { const hit = rayHit; rayHit = (...a) => Math.cos(Math.atan2(a[0] - a[3], a[2] - a[5]) - me.dyaw) > 0.9 ? 0.1 : hit(...a); }")
    page.evaluate(WIN)
    page.wait_for_function("result && starOf(world) === me")
    page.wait_for_timeout(200)
    if why == "a finger looks around":
        was = page.evaluate("me.yaw")
        for t, x in (("pointerdown", 330), ("pointermove", 240), ("pointermove", 150)):
            page.evaluate(TOUCH, [t, 5, x, 300])
            page.wait_for_timeout(50)
        assert abs(page.evaluate("me.yaw") - was) > 0.5
    assert max(s["off"] for s in page.evaluate(DRAWN)) < 0.35


def test_out_before_anyone_won_the_list_comes_without_a_dance(site, context):   # D2
    page = open_game(site, context)
    start(page)
    page.evaluate("() => { brains = brains.map(() => null); world.ps.slice(3).forEach(k => hurt(world, k, 1e9, null)); hurt(world, me, 1e9, null); }")
    page.wait_for_function("result")
    page.evaluate("hurt(world, world.ps[1], 1e9, null)")
    page.wait_for_function("world.ph === 'over'")
    assert page.evaluate("[mode, me.place, starOf(world)]") == ["play", 3, None]
    page.wait_for_function("mode === 'end'", timeout=6000)
    assert page.evaluate("endT") < 3
    assert page.locator("#endTitle").inner_text() == "Sijoitus 3."


@pytest.mark.parametrize("size", [(320, 568), (360, 640), (740, 360)])
def test_the_page_fits_and_leaves_the_figure_in_sight(site, context, size):   # U1
    page = open_game(site, context, *size)
    boxes = page.evaluate("[...document.querySelectorAll('#menu button')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })")
    page.click("#toCloset")
    boxes += page.evaluate("[...document.querySelectorAll('#closet button')].map(b => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })")
    assert len(boxes) == 9 + 14
    assert all(l >= 0 and t >= 0 and r <= size[0] and b <= size[1] for l, t, r, b in boxes), boxes


# ---- With friends ----
def wear(p, h, d, o):
    p.evaluate("([h, d, o]) => { localStorage.setItem('" + KEY + "voitot', '20'); wins = 20; hat = h; dance = d; AiPelitOutfits.current = () => AiPelitOutfits.get(o); outfit = AiPelitOutfits.get(o); }", [h, d, o])


def test_everyone_sees_each_others_hat_dance_and_outfit_through_a_reload(phones):  # noqa: F811   # F1, F2
    made = []

    def dressed(name):
        p = phones(name)
        wear(p, *[(2, 1, "punainen"), (5, 3, "vihrea")][len(made)])
        made.append(p)
        return p
    dressed.relay = phones.relay
    host, guest = room(dressed)
    look = "world.ps.filter(k => k.kind !== 'cpu').map(k => [k.o, k.hat, k.dance])"
    want = [["punainen", 2, 1], ["vihrea", 5, 3]]
    for p in (host, guest):
        p.wait_for_function(f"JSON.stringify({look}) === {json.dumps(json.dumps(want, separators=(',', ':')))}", timeout=8000)
    # Nonsense from a phone is no hat and the first dance.
    assert host.evaluate("() => [[99, -1], ['5', 2.5], 'x', null, [{}, []]].map(e => { const k = {}; setLooks(k, { e, o: 7 }); return [k.o, k.hat, k.dance]; })") == [["", 0, 0]] * 5
    guest.reload()
    guest.wait_for_function("typeof mode !== 'undefined' && mode === 'netplay' && world && me", timeout=20000)
    assert guest.evaluate("[world.ps[0].o, world.ps[0].hat, world.ps[0].dance]") == want[0]
    assert guest.evaluate("[me.o, me.hat, me.dance]") == guest.evaluate("[outfitId(), hat, dance]")


def test_a_win_with_friends_counts_once_and_all_watch_the_dance(phones):  # noqa: F811   # D1, F2
    host, guest = room(phones)
    gid = guest.evaluate("RM.me")
    host.evaluate("id => { brains = brains.map(() => null); world.ps.forEach(k => { k.chute = false; }); for (const k of world.ps) if (k.id !== id) hurt(world, k, 1e9, null); }", gid)
    for p in (host, guest):
        p.wait_for_function("result && starOf(world)", timeout=8000)
        assert p.evaluate("[mode, starOf(world).id]") == ["netplay", gid]
    for p in (host, guest):
        p.wait_for_function("mode === 'end'", timeout=8000)
    assert [p.evaluate("winsAll()") for p in (host, guest)] == [0, 1]
    assert "Juhlahattu" in guest.locator("#endHat").inner_text()
    guest.reload()
    guest.wait_for_function("typeof mode !== 'undefined' && AiPelitRooms.inRoom", timeout=20000)
    guest.wait_for_timeout(1500)
    assert guest.evaluate("winsAll()") == 1
    assert host.errors == guest.errors == []


def test_the_page_of_hats_opens_over_the_room_and_a_round_closes_it(phones):  # noqa: F811   # F3, U1
    host = phones("Testi1")
    host.click("#friends")
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    guest = phones("Testi2")
    guest.click("#friends")
    guest.fill("#aipr-codeIn", host.evaluate("AiPelitRooms.code"))
    guest.click("#aipr-joinBtn")
    guest.wait_for_function("AiPelitRooms.inRoom")
    host.wait_for_function("AiPelitRooms.members.filter(p => p.on).length === 2")
    host.click("#roomCloset")
    assert host.locator("#aipr").is_hidden()
    host.click("#dances [data-d='1']")
    host.click("#closetDone")
    assert host.locator("#aipr-start").is_visible() and host.evaluate("$('menu').hidden")
    guest.click("#roomCloset")
    host.click("#aipr-start")
    guest.wait_for_function("mode === 'netplay' && me", timeout=20000)
    assert guest.evaluate("[$('closet').hidden, closet, document.body.classList.contains('closet')]") == [True, None, False]
    assert host.evaluate("me.dance") == 1
    # The host goes away in the middle of the dance: back out, with nothing left on top.
    host.wait_for_function("world.ph === 'play'", timeout=8000)
    host.evaluate("() => { world.ps.forEach(k => { k.chute = false; }); world.ps.slice(1).forEach(k => hurt(world, k, 1e9, null)); }")
    guest.wait_for_function("result && starOf(world)", timeout=8000)
    guest.evaluate("AiPelitRooms.leave ? AiPelitRooms.leave() : toSolo()")
    guest.wait_for_timeout(4500)
    assert guest.evaluate("[$('end').hidden, net, result]") == [True, None, None]
    assert host.errors == guest.errors == []


def test_the_host_closing_the_room_closes_the_guests_page_of_hats(phones):  # noqa: F811   # F3
    host = phones("Testi1")
    host.click("#friends")
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    guest = phones("Testi2")
    guest.click("#friends")
    guest.fill("#aipr-codeIn", host.evaluate("AiPelitRooms.code"))
    guest.click("#aipr-joinBtn")
    guest.wait_for_function("AiPelitRooms.inRoom")
    host.wait_for_function("AiPelitRooms.members.filter(p => p.on).length === 2")
    guest.click("#roomCloset")
    assert guest.locator("#aipr").is_hidden()
    host.click("#aipr-back")
    guest.wait_for_function("!AiPelitRooms.inRoom", timeout=15000)
    guest.wait_for_function("$('closet').hidden && !closet")
    assert "Huone suljettiin" in guest.locator("#aipr").inner_text() and guest.locator("#aipr").is_visible()
    assert host.errors == guest.errors == []
