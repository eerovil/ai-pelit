"""Möhkäle v6 with friends (#688): a live room digs one rock together.

The owner's choices, pinned: co-op on one shared rock that everyone digs at once and sees each
other on; each player's own money and upgrades, the ship's guns shared and paid toward by anyone;
the days together (a day ends when every miner is home or out of air, the next starts once
everyone pressed "Laskeudu"). The design review's notes: a reload mid-dive loses that day's bag,
the guests stand still while the host's page sleeps, and a reloaded guest goes on with the host's
dig numbers. The code review's: a slowed host's page holds the guests to its day clock, and
a dig sent late by a page from before a reload is dropped."""
import json
import shutil

import pytest

from conftest import ROOT
from test_rooms_lib import Relay

pytestmark = pytest.mark.games("mohkale")

URL = "games/mohkale/v10/"
DIVING = "NET && NET.view === 'dive' && G && G.dive && !G.dive.done"
# On a guest: cuts n ore voxels the way the pick does, the bag filled by the same rule.
DIG_ORE = """n => {
  const got = [];
  for (let j = 0; j < grid.length && got.length < n; j++) {
    const x = j % NX, y = (j - x) / NX;
    if (!isOre(grid[j]) || !grid[j - NX] || !grid[j + NX] || !grid[j - 1] || !grid[j + 1]) continue;
    const t = removeCell(x, y, 'dig');
    if (cargoCount(G.dive) < bagCap()) G.dive.cargo[t]++;
    got.push(j);
  }
  return got;
}"""
BAG = "id => H.pl[id].bag.reduce((a, v, i) => a + (isOre(i) ? v : 0), 0)"


@pytest.fixture
def phones(site, browser):
    shutil.copytree(ROOT / "games" / "mohkale", site.games / "mohkale")
    site.build()
    relay = Relay()
    contexts = []

    def phone(name):
        ctx = browser.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True)
        contexts.append(ctx)
        ctx.add_init_script("localStorage.setItem('ai-pelit:_pelaaja:nimi'," + json.dumps(json.dumps(name)) + ")")
        p = ctx.new_page()
        p.errors = []
        p.on("pageerror", lambda e: p.errors.append(str(e)))
        relay.attach(p)
        p.goto(site.url + URL)
        p.wait_for_function("typeof G !== 'undefined' && !document.getElementById('menu').hidden")
        return p

    phone.relay = relay
    yield phone
    for c in contexts:
        c.close()


def room(phone, n=2):
    host = phone("Testi1")
    host.click("#multi")
    host.evaluate("AiPelitRooms.create()")
    host.wait_for_function("AiPelitRooms.isHost && AiPelitRooms.members.length === 1")
    code = host.evaluate("AiPelitRooms.code")
    pages = [host]
    for i in range(1, n):
        p = phone("Testi" + str(i + 1))
        p.click("#multi")
        p.fill("#aipr-codeIn", code)
        p.click("#aipr-joinBtn")
        p.wait_for_function("AiPelitRooms.inRoom")
        pages.append(p)
    host.wait_for_function(f"AiPelitRooms.members.filter(p => p.on).length === {n}")
    host.click("#aipr-start")
    for p in pages:
        p.wait_for_function(DIVING, timeout=15000)
    return pages


def to_hatch(page):
    page.evaluate("() => { ship.x = STATIONS.find(s => s.id === 'hatch').x; ship.vx = 0; }")
    page.wait_for_function("!document.getElementById('card').hidden && shownAt && shownAt.id === 'hatch'")


def home(page):
    """The miner's day ends at home, as 🚀 Lähde does in a room."""
    page.evaluate("() => { const d = G.dive; standInLander(d); minerDone('home'); }")


def test_two_phones_dig_one_rock_and_share_the_days(phones):
    host, guest = room(phones)
    gid = guest.evaluate("AiPelitRooms.me")
    hid = host.evaluate("AiPelitRooms.me")
    # One rock: the same seed and the same rock on both phones; nothing saved for solo play.
    assert host.evaluate("G.seed") == guest.evaluate("G.seed")
    assert host.evaluate("G.mass") == guest.evaluate("G.mass")
    # Each sees the other's miner.
    host.wait_for_function(f"NET.others[{json.dumps(gid)}].p !== null")
    guest.wait_for_function(f"NET.others[{json.dumps(hid)}].p !== null")

    # The guest digs: the cells leave the host's rock and the ore goes into the guest's bag there.
    cut = guest.evaluate(DIG_ORE, 12)
    assert len(cut) == 12
    host.wait_for_function(f"cells => cells.every(j => !grid[j]) && ({BAG})({json.dumps(gid)}) === 12", arg=cut)
    guest.wait_for_function("NET.pend.length === 0")
    assert guest.evaluate("cargoCount(G.dive)") * 16 == 12
    # The host digs: the guest's copy loses the same cells.
    cut2 = host.evaluate(DIG_ORE, 5)
    guest.wait_for_function("cells => cells.every(j => !grid[j])", arg=cut2)

    # The full bag: the host counts no more ore than the bag holds, whatever a phone says it cut.
    cap = host.evaluate("UP.bag.cap[0]") * 16
    host.evaluate(f"""id => {{ const pl = H.pl[id], cells = [];
      for (let j = 0; j < grid.length && cells.length < {cap}; j++) if (isOre(grid[j])) cells.push(j);
      hostMsg({{ t: 'dig', r: NET.round, day: H.day, n: pl.lastDig + 1, c: packCells(cells), pg: pl.page }}, id); }}""", gid)
    assert host.evaluate(BAG, gid) == cap
    # A dig message heard twice is counted once.
    n = host.evaluate(f"H.pl[{json.dumps(gid)}].lastDig")
    mass = host.evaluate("G.mass")
    host.evaluate(f"""id => {{ let j = 0; while (!grid[j] || grid[j] === PAD) j++;
      hostMsg({{ t: 'dig', r: NET.round, day: H.day, n: {n}, c: packCells([j]), pg: H.pl[id].page }}, id); }}""", gid)
    assert host.evaluate("G.mass") == mass

    # The day goes on while anyone is out: the host home first watches and waits for the guest.
    home(host)
    host.wait_for_timeout(300)
    assert host.evaluate("[H.phase, NET.view, NET.wait]") == ["dive", "watch", [gid]]
    host.wait_for_function("document.getElementById('hint').textContent === 'Odotetaan: Testi2'", timeout=5000)
    # The guest's day ends at home: the night, and both fly up to the ship.
    home(guest)
    for p in (host, guest):
        p.wait_for_function("NET.view === 'ship' && NET.st.phase === 'shop' && !flight", timeout=10000)
    # Each player's own money: the guest sold its full bag; the host dug only five voxels.
    price = host.evaluate("priceOf(1)")
    g_money = guest.evaluate("G.money")
    h_money = host.evaluate("G.money")
    assert g_money > 0 and g_money == host.evaluate(f"H.pl[{json.dumps(gid)}].money")
    assert h_money < g_money
    assert price > 0

    # The guns are shared: the guest pays what it has toward them, the host the rest.
    gun = host.evaluate("UP.guns.price[1]")
    host.evaluate(f"id => {{ H.pl[id].money = {gun // 2}; H.pl[AiPelitRooms.me].money = {gun}; stAll(); }}", gid)
    guest.wait_for_function(f"G.money === {gun // 2}")
    guest.evaluate("roomBuy('guns')")
    host.wait_for_function(f"H.pot === {gun // 2}")
    guest.wait_for_function(f"NET.st.pot === {gun // 2} && G.money === 0 && !NET.buying")
    # The same buy heard again (its answer was lost) is paid once.
    q = host.evaluate(f"H.pl[{json.dumps(gid)}].lastReq")
    host.evaluate(f"id => hostMsg({{ t: 'buy', r: NET.round, day: H.day, q: {q}, id: 'guns', lvl: 0, pg: H.pl[id].page }}, id)", gid)
    assert host.evaluate("H.pot") == gun // 2
    host.evaluate("roomBuy('guns')")
    assert host.evaluate("[H.guns, H.pot, G.money]") == [1, 0, gun // 2]
    guest.wait_for_function("G.up.guns === 1 && NET.st.guns === 1")

    # The next day starts only once everyone pressed Laskeudu.
    to_hatch(guest)
    guest.click("#go")
    host.wait_for_function(f"H.pl[{json.dumps(gid)}].ready")
    host.wait_for_timeout(300)
    assert host.evaluate("H.phase") == "shop"
    assert guest.locator("#go").inner_text().startswith("Valmis")
    to_hatch(host)
    host.click("#go")
    for p in (host, guest):
        p.wait_for_function(DIVING + " && G.day === 2", timeout=10000)

    # The host's page sleeps: the guest's day stands still (its air too).
    host.evaluate("() => { window.run0 = run; stop(); window.run = () => {}; }")
    guest.wait_for_timeout(2600)
    t = guest.evaluate("G.dive.t")
    guest.wait_for_timeout(600)
    assert guest.evaluate("G.dive.t") == t
    assert "Odotetaan huoneen tekijää" in guest.locator("#hint").inner_text()
    host.evaluate("() => { window.run = run0; run(); }")
    guest.wait_for_function(f"G.dive.t > {t}")

    # A reload mid-dive: the guest's day is lost with its bag, not a free way home, and it goes on
    # with the host's dig numbers.
    guest.evaluate(DIG_ORE, 4)
    host.wait_for_function(f"({BAG})({json.dumps(gid)}) === 4")
    dug = host.evaluate(f"H.pl[{json.dumps(gid)}].lastDig")
    old_page = guest.evaluate("NET.page")
    guest.errors.clear()
    guest.reload()
    guest.wait_for_function("NET && NET.st && NET.st.day === 2 && NET.view === 'watch'", timeout=15000)
    assert host.evaluate(f"H.pl[{json.dumps(gid)}].done") == "out"
    assert host.evaluate(BAG, gid) == 0
    assert guest.evaluate("NET.digN") == dug
    # A dig the old page sent, arriving after the new page's join, leaves the rock as it was.
    left = host.evaluate(f"""([id, pg]) => {{ const pl = H.pl[id], cells = [];
      for (let j = 0; j < grid.length && cells.length < 6; j++) if (isOre(grid[j])) cells.push(j);
      hostMsg({{ t: 'dig', r: NET.round, day: H.day, n: pl.lastDig + 1, c: packCells(cells), pg }}, id);
      return cells.filter(j => grid[j]).length; }}""", [gid, old_page])
    assert left == 6

    # The rock breaks while the guest is offline: back, it is shown the same end as the host.
    # One end on both phones, the room's own button, the solo save untouched.
    phones.relay.drop(guest)
    host.evaluate("() => { window.sent = []; if (window.AiPelitScores) AiPelitScores.submit = s => sent.push(s); }")
    # (The room holds the round for the offline phone: the step that would see the break is called.)
    host.evaluate("() => { G.mass = Math.floor(G.massStart * 0.1); hostNight(true); }")
    host.wait_for_function("NET && NET.view === 'end'", timeout=10000)
    phones.relay.back(guest)
    guest.evaluate("() => { window.sent = []; }")
    guest.reload()
    guest.evaluate("() => { window.sent = []; if (window.AiPelitScores) AiPelitScores.submit = s => sent.push(s); }")
    for p in (host, guest):
        p.wait_for_function("NET && NET.view === 'end' && !document.getElementById('end').hidden", timeout=10000)
        assert p.locator("#end-menu").inner_text() == "Takaisin huoneeseen"
        assert p.locator("#again").is_hidden()
        assert p.evaluate("sent") == []
        assert p.evaluate("localStorage.getItem('ai-pelit:mohkale:peli3')") is None
        assert p.locator("#end-title").inner_text().startswith("Möhkäle hajosi")
        assert p.locator("#end-text").inner_text().startswith("Tuhositte sen päivänä 2/30")
    for p in (host, guest):
        assert p.errors == []


def test_a_quiet_miner_is_brought_home_and_the_host_can_start_the_day_for_all(phones):
    host, guest = room(phones)
    gid = json.dumps(guest.evaluate("AiPelitRooms.me"))
    # The guest's page goes quiet (its connection lost) while in the lander, after being out on the
    # rock (v7) and with air left: its day ends at home.
    guest.evaluate("() => { G.dive.wasOut = true; }")
    host.wait_for_function(f"H.pl[{gid}].wasOut", timeout=5000)
    guest.evaluate("() => { window.run0 = run; stop(); window.run = () => {}; }")
    host.evaluate(f"H.pl[{gid}].heard = H.t - SILENT - 1")
    host.wait_for_function(f"H.pl[{gid}].done === 'home'", timeout=5000)
    # Its last cuts, heard after that, still leave the rock, but no ore is counted for them.
    left = host.evaluate(f"""id => {{ const pl = H.pl[id], cells = [];
      for (let j = 0; j < grid.length && cells.length < 6; j++) if (isOre(grid[j])) cells.push(j);
      hostMsg({{ t: 'dig', r: NET.round, day: H.day, n: pl.lastDig + 1, c: packCells(cells), pg: pl.page }}, id);
      return [cells.filter(j => grid[j]).length, ({BAG})(id)]; }}""", json.loads(gid))
    assert left == [0, 0]
    home(host)
    host.wait_for_function("H.phase === 'shop'", timeout=5000)
    guest.evaluate("() => { window.run = run0; run(); }")
    for p in (host, guest):
        p.wait_for_function("NET.view === 'ship' && !flight", timeout=10000)
    # Ready alone, the host may start the day without the guest; the guest comes along.
    to_hatch(host)
    assert host.locator("#force").is_hidden()
    host.click("#go")
    host.wait_for_function("!document.getElementById('force').hidden")
    assert host.evaluate("H.phase") == "shop"
    host.click("#force")
    for p in (host, guest):
        p.wait_for_function(DIVING + " && G.day === 2", timeout=10000)
    assert guest.locator("#force").is_hidden()
    assert host.errors == [] and guest.errors == []


def test_a_slowed_host_holds_the_guests_to_its_day_clock(phones):
    host, guest = room(phones)
    gid = guest.evaluate("AiPelitRooms.me")
    # The host's phone in a pocket: one frame a second, so its day clock crawls but it still talks.
    host.evaluate("""() => { window.run0 = run; stop(); window.run = () => {};
      window.slow = setInterval(() => { frame(performance.now()); cancelAnimationFrame(frameId); frameId = 0; }, 1000); }""")
    guest.wait_for_timeout(4000)
    t0 = guest.evaluate("G.dive.t")
    guest.wait_for_timeout(3000)
    ahead = guest.evaluate("G.dive.t - NET.hostDayT")
    assert ahead <= 1.1, ahead
    # (The host's clock gains 0.1 s a frame, its longest step: three frames, under a second.)
    assert guest.evaluate("G.dive.t") - t0 < 1.0
    guest.wait_for_function("document.getElementById('hint').textContent.includes('Odotetaan huoneen tekijää')")
    # Its digs still reach the host meanwhile.
    guest.evaluate(DIG_ORE, 3)
    host.wait_for_function(f"({BAG})({json.dumps(gid)}) === 3", timeout=10000)
    # The host's phone wakes: the guest goes on.
    host.evaluate("() => { clearInterval(slow); window.run = run0; frameId = 0; lastTs = 0; frameId = requestAnimationFrame(frame); }")
    t = guest.evaluate("G.dive.t")
    guest.wait_for_function(f"G.dive.t > {t} + 1", timeout=10000)
    assert host.errors == [] and guest.errors == []


def test_v7_a_quiet_miner_gets_home_only_after_going_out_and_with_air_left(phones):
    """The design review (v7): one rule for a quiet, late or let-go miner. Home with the bag only
    from inside the lander, after being out on the rock this day, with air left by the clock."""
    host, guest = room(phones)
    gid = guest.evaluate("AiPelitRooms.me")
    res = host.evaluate("""id => {
      const pl = H.pl[id], out = [];
      for (const [inL, wasOut, air] of [[true, true, 30], [true, false, 30], [false, true, 30], [true, true, 10]]) {
        // On a copy: the real player is not made quiet.
        out.push(endedAs(Object.assign({}, pl, { inL, wasOut, lastAir: air, heard: H.t - 15 })));
      }
      return out;
    }""", gid)
    assert res == ["home", "out", "out", "out"]
    # The guest's own pack says whether it went out, and its scanner level (its lamp on others' phones;
    # the level is the host's to keep, as with every upgrade).
    host.evaluate("id => { H.pl[id].up.scan = 2; stAll(); }", gid)
    guest.wait_for_function("G.up.scan === 2", timeout=5000)
    guest.evaluate("() => { G.dive.wasOut = true; }")
    host.wait_for_function("id => H.pl[id].wasOut && H.pl[id].p[14] === 2", arg=gid, timeout=5000)
    assert host.errors == [] and guest.errors == []


def test_v7_a_reloaded_guest_keeps_what_it_had_seen(phones):
    host, guest = room(phones)
    lit = guest.evaluate("""() => { reveal(ROCK_CX, ROCK_CY, 3, 1); saveRoomFog();
      return seen[Math.floor(ROCK_CY * RES) * NX + Math.floor(ROCK_CX * RES)]; }""")
    assert lit == 1
    guest.reload()
    # Back in the round (a reload mid-day sits the day out and watches), the rock from the host.
    guest.wait_for_function("NET && G && G.dive && NET.v >= 0 && seen.length === NX * NY && NET.view !== 'wait'", timeout=15000)
    assert guest.evaluate("seen[Math.floor(ROCK_CY * RES) * NX + Math.floor(ROCK_CX * RES)]") == 1
    # The saved dark belongs to its room: the same round and rock in another room starts dark.
    other = guest.evaluate("""() => {
      const k = 'ai-pelit:mohkale:huone-nakyma', o = JSON.parse(localStorage.getItem(k)), i = Math.floor(ROCK_CY * RES) * NX + Math.floor(ROCK_CX * RES);
      const mine = o.room === AiPelitRooms.code;
      localStorage.setItem(k, JSON.stringify(Object.assign({}, o, { room: 'MUU' + o.room })));
      roomFog(G.seed, null);
      const a = seen[i];
      localStorage.setItem(k, JSON.stringify(o));
      roomFog(G.seed, null);
      return [mine, a, seen[i]];
    }""")
    assert other == [True, 0, 1]
    # Rooms play Möhkäle, and never touch the run's own save.
    assert guest.evaluate("[G.lvl, DAYS, localStorage.getItem('ai-pelit:mohkale:peli3')]") == [0, 30, None]
    assert host.errors == [] and guest.errors == []
