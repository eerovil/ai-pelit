"""The crown (#875): the room moves the host's role to another phone, and public/rooms.js follows.

When the room does it is tested in tests/server/rooms.test.mjs; here `Relay.crown()` does it. The
test game does not carry its round over, as most games do not, except where a test turns it on."""
import pytest

from test_rooms_lib import join, make_room, phones, start, text  # noqa: F401

CUT = "Kierros keskeytyi, koska pelin pyörittäjä vaihtui."
# The test game goes on with the same round: the new host has the dots and the clock already.
CARRY = """() => { demo.took = []; demo.gave = 0;
  R.carry({ take: was => { demo.took.push(was); return []; }, give: () => { demo.gave++; } }); }"""


@pytest.fixture
def lead(phones):  # noqa: F811
    phones.relay.lead = True
    return phones


def host_of(*pages):
    return [p.evaluate("AiPelitRooms.isHost") for p in pages]


def settled(new, *others):
    new.wait_for_function("AiPelitRooms.isHost")
    for p in others:
        p.wait_for_function("!AiPelitRooms.isHost")


def test_the_host_leaves_the_room_and_the_next_one_can_start(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    host.evaluate("AiPelitRooms.leave()")
    settled(aino, iida)
    iida.wait_for_function("document.querySelector('#aipr-info').textContent.startsWith('Aino valitsee seuraavan pelin')")
    assert aino.locator("#aipr-members li").first.inner_text().startswith("👑 Aino")
    assert aino.locator("#aipr-crown").inner_text() == "👑 Peli pyörii nyt sinun puhelimellasi"
    assert iida.locator("#aipr-crown").inner_text() == "👑 Peliä pyörittää nyt Aino"
    start(aino, [iida])
    iida.evaluate("move(7, 7)")
    aino.wait_for_function("demo.dots[AiPelitRooms.members[1].id][0] === 7")
    aino.evaluate("end()")
    iida.wait_for_function("demo.results.length === 1")
    assert [p.errors for p in (host, aino, iida)] == [[], [], []]


def test_with_an_older_room_the_room_closes_when_its_host_leaves(phones):  # noqa: F811
    host, code = make_room(phones)
    aino = join(phones, "Aino", code)
    host.evaluate("AiPelitRooms.leave()")
    aino.wait_for_function("!AiPelitRooms.inRoom")
    assert "Huone suljettiin." in aino.locator("#aipr").inner_text()


def test_a_move_between_rounds_leaves_the_old_host_in_the_room_as_a_player(lead):
    host, code = make_room(lead)
    aino = join(lead, "Aino", code)
    lead.relay.crown(aino)
    settled(aino, host)
    assert host.locator("#aipr-start").is_hidden()
    start(aino, [host])
    host.evaluate("move(4, 4)")
    aino.wait_for_function("demo.dots[AiPelitRooms.members[0].id][0] === 4")
    # And back again.
    aino.evaluate("end()")
    host.wait_for_function("demo.results.length === 1")
    lead.relay.crown(host)
    settled(host, aino)
    start(host, [aino])
    assert host.errors == aino.errors == []


def test_a_round_the_game_cannot_carry_ends_and_a_new_one_starts_by_itself(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    start(host, [aino, iida])
    old = iida.evaluate("demo.round")
    host.evaluate("AiPelitRooms.leave()")
    settled(aino, iida)
    for p in (aino, iida):
        p.wait_for_function("demo.phase === 'room'")
        assert CUT in p.locator("#aipr").inner_text()
    for p in (aino, iida):
        p.wait_for_function("old => demo.phase === 'play' && demo.round !== old", arg=old, timeout=9000)
    assert aino.evaluate("demo.players.map(p => p.name)") == ["Aino", "Iida"]
    assert aino.errors == iida.errors == []


def test_the_last_one_left_waits_in_the_room_and_no_round_starts(lead):
    host, code = make_room(lead)
    aino = join(lead, "Aino", code)
    start(host, [aino])
    host.evaluate("AiPelitRooms.leave()")
    settled(aino)
    aino.wait_for_timeout(5000)
    assert aino.evaluate("[demo.phase, AiPelitRooms.inRoom]") == ["room", True]
    assert "Uusi kierros alkaa" not in aino.locator("#aipr").inner_text()
    assert CUT in aino.locator("#aipr").inner_text()
    iida = join(lead, "Iida", code)
    start(aino, [iida])


def test_a_game_that_carries_goes_on_with_the_same_round(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    for p in (host, aino, iida):
        p.evaluate(CARRY)
    start(host, [aino, iida])
    old, eero = host.evaluate("demo.round"), host.evaluate("AiPelitRooms.me")
    aino.wait_for_function("demo.clock > 3")
    # The old host is still here: its player goes to the computer and straight back.
    lead.relay.crown(aino)
    settled(aino, host)
    aino.wait_for_function("demo.log.some(l => l[0] === 'back')")
    assert aino.evaluate("demo.took") == [eero]
    assert aino.evaluate("demo.log.filter(l => l[0] !== 'start')") == [["continue", [eero]], ["back", eero]]
    assert host.evaluate("demo.gave") == 1
    clock = host.evaluate("demo.clock")
    for p in (host, iida):
        p.wait_for_function("c => demo.clock > c + 3", arg=clock)
    host.evaluate("move(9, 9)")
    aino.wait_for_function("id => demo.dots[id][0] === 9", arg=eero)
    # It leaves for good: the computer's now, and the round ends on everyone's phone.
    host.evaluate("AiPelitRooms.leave()")
    aino.wait_for_function("id => demo.bots.includes(id)", arg=eero)
    aino.evaluate("end()")
    iida.wait_for_function("demo.results.length === 1")
    assert iida.evaluate("demo.results") == [old]
    assert iida.evaluate("demo.log.filter(l => l[0] === 'start').length") == 1
    assert [p.errors for p in (host, aino, iida)] == [[], [], []]


def test_a_host_that_dropped_comes_back_as_a_player_of_the_same_round(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    for p in (host, aino, iida):
        p.evaluate(CARRY)
    start(host, [aino, iida])
    eero = host.evaluate("AiPelitRooms.me")
    lead.relay.drop(host)
    aino.wait_for_function("AiPelitRooms.paused")
    lead.relay.crown(aino)
    settled(aino)
    aino.wait_for_function("!AiPelitRooms.paused && demo.clock > 3")
    assert aino.evaluate("AiPelitRooms.isReleased(AiPelitRooms.members[0].id)")
    lead.relay.back(host)
    host.wait_for_function("!AiPelitRooms.isHost && !AiPelitRooms.paused", timeout=9000)
    aino.wait_for_function("id => !AiPelitRooms.isReleased(id)", arg=eero)
    host.evaluate("move(5, 6)")
    aino.wait_for_function("id => demo.dots[id][1] === 6", arg=eero)
    # Its page reloads and still asks for the room as its host.
    lead.relay.drop(host)
    lead.relay.back(host)
    host.reload()
    host.wait_for_function("AiPelitRooms.inRoom && demo.phase === 'play'")
    assert host_of(host, aino) == [False, True]
    assert host.errors == aino.errors == []


def test_the_result_is_not_lost_when_the_crown_moves_right_after_the_end(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    start(host, [aino, iida])
    host.evaluate("end()")
    for p in (aino, iida):
        p.wait_for_function("demo.results.length === 1")
    host.evaluate("AiPelitRooms.leave()")
    settled(aino, iida)
    aino.wait_for_timeout(500)
    assert "Kierros 1 valmis" in iida.locator("#aipr").inner_text()
    start(aino, [iida])
    aino.evaluate("end()")
    iida.wait_for_function("demo.results.length === 2")   # the new host's delivery is not taken for an old one


def test_the_round_waits_in_a_game_of_turns_and_no_new_one_starts_unasked(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    for p in (host, aino, iida):
        p.evaluate("R.turns(() => false)")
    start(host, [aino, iida])
    host.wait_for_timeout(300)
    host.evaluate("AiPelitRooms.leave()")
    settled(aino, iida)
    aino.wait_for_timeout(5000)
    assert aino.evaluate("demo.phase") == "room"
    assert text(aino, "start")
    start(aino, [iida])


def test_each_phone_tells_the_room_what_it_costs_and_what_a_move_would_do(lead):
    host, code = make_room(lead)
    aino = join(lead, "Aino", code)
    host.wait_for_timeout(300)
    assert lead.relay.fit(host)["r"] == 0 and "r" not in lead.relay.fit(aino)
    start(host, [aino])
    assert lead.relay.fit(host)["r"] == 1
    host.evaluate(CARRY)
    for p, hidden in ((host, 1), (host, 0)):
        p.evaluate("""h => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' });
          document.dispatchEvent(new Event('visibilitychange')); }""", hidden)
        p.wait_for_timeout(100)
        assert [lead.relay.fit(host)[k] for k in "hr"] == [hidden, 2]
    host.evaluate("end()")
    host.wait_for_timeout(300)
    assert lead.relay.fit(host)["r"] in (0, 5)


def test_an_old_room_hears_nothing_new_from_the_phones(phones):  # noqa: F811
    host, code = make_room(phones)
    aino = join(phones, "Aino", code)
    start(host, [aino])
    assert phones.relay.fit(host) is None and phones.relay.fit(aino) is None
    assert "Huone" not in aino.evaluate("document.querySelector('#aipr-crown')?.textContent || ''")


def test_an_end_screen_still_up_when_the_host_leaves_is_not_cut_short(lead):
    host, code = make_room(lead)
    aino, iida = join(lead, "Aino", code), join(lead, "Iida", code)
    for p in (aino, iida):
        p.evaluate("() => { finish = m => { R.once(m.round); demo.phase = 'end'; }; }")
    start(host, [aino, iida])
    host.evaluate("end()")
    for p in (aino, iida):
        p.wait_for_function("demo.phase === 'end'")
    host.evaluate("AiPelitRooms.leave()")
    settled(aino, iida)
    aino.wait_for_timeout(4500)
    for p in (aino, iida):
        assert p.evaluate("demo.phase") == "end"
        p.evaluate("R.backToRoom('Kierros valmis', 'win')")
        assert "Kierros valmis" in p.locator("#aipr").inner_text()
    start(aino, [iida])
