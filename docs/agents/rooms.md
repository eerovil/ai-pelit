# Live rooms (multiplayer), voice and smooth movement

Read before you design, build or change a game played with friends, or touch `public/rooms.js`, `rooms/`, the room's voice or `public/lib/sulava-*/`.

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

- **Live rooms (multiplayer).** A version opts in with
  `<script src="../../../rooms.js" data-game="<slug>" data-min="2" data-max="5"></script>` before
  its own script (#34), and a "👥 Pelaa kavereiden kanssa" button that calls
  `AiPelitRooms.open()`. Do not copy Kirkkis v2's own room code; it predates the library.
  `rooms.js` draws the room screen (code, players, "Aloita kierros"), reconnects, rejoins
  after a reload, sends a typed code from another game or a newer version to the room's own (a room on an older one says so instead, #346), and pauses
  the round while a phone in it is away (with "Jatka ilman heitä" on the host). The game keeps the
  game: one phone (the host) runs the round and the others draw it. It is the room's maker at first;
  the room may move the role to another phone ("The crown" below).
  - For games that stream positions live, add `data-resume-stream` to the `rooms.js` tag. A guest
    whose greeting missed the offline host repeats it when the host returns. The host resends the
    pause list after reconnecting. Games without the attribute keep their existing behavior.
  - The room page (#388): making or joining a room moves the phone onto `public/huone/`, which
    keeps the room's WebSocket and the voice calls (`rooms.js` with `data-shell`) and plays the
    game in a frame under a slim room bar (code, players); the page draws the 🎤 chip over the frame, where it sits in the game alone, so a finger on it stays through a game switch (#394). The game's `rooms.js` talks through
    the page's connection, so a game switch reloads only the frame and the calls stay up; leaving
    the room sends the phone to the game's own page. A game needs nothing for it. A game inside
    another frame keeps the room in its own page, and so do the tests:
    `tests/conftest.py` sets `window.__aiPelitHuoneSivu = false` on every page
    (`ROOMS_IN_GAME`); `tests/test_huone_sivu.py` turns it on.
  - `on('start', s => …)` on every phone: `s.players` (`[{id, name}]`, the connected phones in
    room order), `s.round`, `s.host`, `s.over` (a finished round sent to a phone that missed it).
  - `send(msg, to)` (host: to all or one id; a guest: to the host) and `on('message', (msg, from) => …)`.
    A message's `t` must not start with `_`; `you`, `peers`, `hello`, `bye` are taken too. A phone
    that is not in the round watches it (below). A code typed for a room
    made by Kirkkis v2 (which names no game) is refused with "Huone on toisessa pelissä.".
  - Host: `on('hello', id => …)` sends a returning phone the round as it is. The id may also be a
    phone that is only watching, in no round: send it the same, and change nothing for any player.
    `deliver(msg)` sends the
    round's end to every phone in it; each phone confirms it, and one that has not (away, or its
    page reloading) gets it again when it is back; `endRound()`. `on('continue', ids)`
    and `on('back', id)`: the computer takes over, and gives back, a phone's player.
  - Every phone: `paused` (stop the clock while true), `once(round)` (save a result only when true),
    `backToRoom(text, 'win'|'lose')` after the game's own end screen, `note(text)`,
    `extra(node)` (the game's own controls under the player list, such as the host's choice of course),
    `on('lobby')` (the host lost or ended the round: stop it), `on('leave', why)` and `on('menu')` (show the
    game's menu again), `me`, `isHost`, `inRoom`.
  - The host can end a round still going (#392): "⏹ Lopeta kierros kaikilta" in the "‹ Pelit"
    chip's menu (`back.js`, asked twice) calls `stopRound()`, and every phone in the round,
    the host's too, hears `on('lobby')` and gets the room screen. A game needs nothing for it,
    as long as its `lobby` handler stops the round on the host as well.
  - One way in (#1024, Eero's choice): a game's friends button and the shelf's header link both read
    "👥 Liity kaverin peliin", grey while it is known that no friend plays. `rooms.js` writes the
    button's text itself (`paintDoors()`), over whatever the version's own page says; Hiihto v20
    draws its button on a canvas and keeps its old text. The screen lists the friends playing now
    and takes a typed code. There is no "Tee huone": to host, start the game normally. While a round
    of one's own runs, "Kaverit" in the "‹ Pelit" chip's menu opens the host panel: who is along,
    the code, and the public switch.
  - Public games (#50, #1024): off at each start from the menu, kept over "uusi kierros", a shared
    round and a closed panel. A public game is on the shelf's front page under "Avoimet huoneet"
    (#203, `GET /api/rooms`) for as long as it has space and its host is connected, rounds too:
    whoever joins in the middle watches until the next one. The list shows only the code and the
    count, not names. Palikkamaa and Last Signal have no switch in one's own world, which is the
    host's own save (`OWN_WORLD`); in their rooms the game is listed only between rounds. A game
    needs nothing for it.
  - A game played in turns (#297) calls `turns(id => …)`, true while the round needs that phone
    (its turn): the round then waits only for an away phone on turn, a phone that leaves keeps its
    player, the host's button is "Ohita vuoro" (`on('skip', ids)`), and the room screen offers
    "Palaa kierrokseen" to a phone that left the round.
  - Voice (#322): every room has push to talk, with nothing for a game to do. While a phone holds
    the 🎤 chip `rooms.js` draws, and for a second after the lift (#398), the others in the room hear it; the sound goes straight between
    the phones (WebRTC), the room passes on only the calls' setup (`_rtc`), and Cloudflare's TURN
    relay (`GET /api/voice/ice`, the `TURN_KEY_*` secrets) helps where phones cannot reach each
    other. Upright the chip sits on the right edge above the middle; on its side, in the top bar
    right of the middle. A new version whose controls are there moves it with
    `data-voice-corner="left|top-left|top-right|bottom-left|bottom-right"` on its `rooms.js` tag,
    or leaves voice out with `data-voice="off"`. A call that brings no sound while the other phone talks (it says it is up, but nothing
    arrives for 3 s) is made again by itself, at most once per 10 s per pair (#386). Each phone has "🎤 Puhe" on the room screen and a
    🔊/🔇 mute beside each name. In every room, public ones too, until a friends list exists
    (Eero's choice). The relay is free up to 1000 GB a month and Cloudflare has no cap, so the site
    hands out relay credentials only under 800 GB this month (Eero's choice), as the host's
    `ai-pelit-turn.timer` (`scripts/turn_usage.py`) last told it, within three days.
    It runs every 20 minutes and also reports account usage for Unohdetut. The world closes
    after one hour without a valid report and at UTC midnight until a new reading arrives.
  - The nickname is the phone's one name (`ai-pelit:_pelaaja:nimi`, as on the high-score lists).
  - The game must still play alone with no room. Tests: `tests/test_rooms_lib.py` has a `Relay`
    that plays the room in Playwright.
  - Rare network races are the agent's to fix (#284, Eero's choice): a problem that only shows if
    a phone drops, reconnects or reloads in the instant between two messages (Pilkkiminen #271: a
    landed fish lost before the host's reply arrived). When the fix is small (a few lines and a
    test), make it without asking Eero; a reviewer finding of this kind is settled the same way.
    Ask Eero only when the fix is not small (for example, it reworks how the game keeps score or
    turns): say what the fix would change, and offer leaving it as a known limit in the pull
    request body.
  - The room is `/api/rooms/<CODE>`, a WebSocket to one Durable Object per 4-letter code in the
    `ai-pelit-rooms` Worker (`rooms/`), bound to the Pages project as `ROOMS`. It only relays, and
    keeps the host's `game`, `v` and `max` (2–8). CI deploys `rooms/` before the site; a change to
    it must keep every published version's messages working.

- **Smooth movement (#480).** A room game draws the other players from
  `<script src="../../../lib/sulava-1/sulava.js"></script>` (the newest folder), loaded before its own
  script: one `AiPelitSulava.track({ keys, angles, jump })` per remote player, `push(stamp, spot)` on each
  message (the stamp is the sending phone's `AiPelitSulava.now()`, sent with the spot; a host forwards a
  friend's spot with the friend's stamp), `snap()` on a jump the game knows of, and `at()` each frame, which
  gives the spot a moment back (0.06–0.25 s, learnt from the messages' gaps) between two spots. The phone's
  own player never goes through it. Like `lib/yleisurheilu-*/` a folder never changes; a fix is
  `sulava-2/`. Last Signal v17 is the model; the other room games with moving players follow, most-played
  first (Eero's choice).

- **Watching a round (#869).** A phone can always join, up to 8 in a room. One that is not in the
  running round watches it until the next: the game itself runs there as one guest of the round
  (`R.me` is that guest's id, `R.watching` is true). The host's page calls `on('hello', id)` with the
  watcher's own id, and then copies to it whatever it sends to that guest. A game that sends nothing
  for an unknown id is asked again with the followed guest's id, which can disturb that player: so
  answer the unknown id. On the watcher touches do nothing, `send()` and saves under
  `ai-pelit:<slug>:` are dropped, `once()` is false, no score goes out, and the page loads anew when
  the watching ends. A game that reloads its own page while watching first sets
  `sessionStorage['ai-pelit:_jatkuu']` to `location.pathname`, or it counts as a new play. A game does nothing for it but that `hello`; what a phone keeps to itself and
  never hears back (its own camera, its own position) shows wrong on a watcher. The host sees who
  watches, with "Aloita uusi kierros" (also in the "‹ Pelit" menu: `R.restart()` while
  `R.canRestart`). It works in a round the host started alone too (#1024): the round together starts
  as soon as the room takes it, and a refusal leaves the own round going. Games with a saved world
  of their own (`OWN_WORLD`) do not have it. With more phones than `data-max`, the host always plays, and
  those who have sat out the longest get the seats first (`pickPlayers()`).
  Tests: `tests/test_katsoja.py`.
- **Switching games in one room (#354).** Between rounds the host can choose a new game from
  `catalog.json`, also one with fewer seats than phones (the extra ones watch). Every phone follows
  into the new game with the same room code and friend identity (no `bye` when switching), and a
  short sessionStorage handoff tells the next page that its phone is the host. A room is deleted
  immediately when its final member deliberately leaves (including with the "‹ Pelit" chip);
  dropped connections still have six hours to rejoin. On the shelf and friends page, invitations
  are shown with Liity/Ei, not duplicated by the invitation banner.

Before a room-game design, read `public/rooms.js` for a host reload (`_lobby` ends the round),
pause, hello and score caps. Give throws and taps a play number and say what the pause stops.
The host enforces limits from its own clock. Stamp live messages with the capped per-frame clock
that moves the figure, send the sender's running signed angle, and add a stall test. Commit a
counter only after the play is confirmed, and reset it per match.

In Taival a player stays visible during menus and battles. Only offer a challenge with the current
availability number from both walkers. Reserve both sockets together and retire both numbers on exit.

Before you merge a change to a shared world, connect a test player, and watch it for over five minutes
after the deploy.

Test a shared server with hand-made messages too: copied ids, fields out of range, and replies larger
than the server's own limits.

When you count the multiplayer games, include those with their own online system (Paperi's `net.js`,
Unohdetut's `online.js`), not only the users of `rooms.js`.

## Private solo rooms (Myrskysaari v10–11, Kameleontti v6–7 and Myyräjahti v2, #880, #905, #916)

Only for multiplayer games. After testing the view below, declare the exact
`slug/version` as `current` in `rooms/solo.json`. This feeds both workers and the
build, which checks the room script and supplies the shelf and offline scripts.
Use `disabled` to stop new offers without breaking rejoin. Leave the two
`legacy` entries for older phones. Deploy the room worker before Pages.
When several parts are built at the same time, give each its own place in the file, beside a
different game: lines added side by side conflict on merge.

For the Pelit menu see Kameleontti's `installGameFriends` callbacks. Pass the
current world, whether leaving loses a round and how to release held touches.
Send a complete view on every hello and bounded updates while streaming. Include
the camera, hide secret state, and send changed pictures after state. The watcher
borrows id `me`. Render each host pose without predicting motion or advancing the
simulation, writing saves or sending input. Test all three lists through the room
page, late join, reload, results, replay with and without a watcher, and offline
play. On `shareFailed` reconsider the connected players. Bound the wait and
detach before falling back to local play on timeout.

Call `beginSolo()` on each local start and `endSolo()` once at results. Keep simulating
and saving locally. Clear touches before `invite()` opens the host panel (the old name stays, as
published games call it). Opening the panel or receiving a matching friend's request opens the
private room.
Use `streaming` to send the local view to watchers and `detachSolo()` on menu exit.

At results, call `shareNext()`. If true, wait for the usual multiplayer start. The
worker accepts `_share` only from the current host with the current play and connected
roster, then records the round before announcing it. If false, start solo immediately.
With an outstanding invitation the confirmed room keeps its instance and code across
replay. The host sends `_replay` to change the play ID so old shelf joins cannot follow.

## The crown: another phone becomes the host (#875)

The room (`rooms/worker.js`) alone decides who the host is; pages follow `peers.host`. It moves the
crown 👑 when the host leaves, stays away or freezes, and to a clearly better phone between rounds
(in the middle of one too, when the game can carry it on).

- **Which phone.** Each page tells the room its cost with `_fit`: the way to the room and back
  (`_ping`, answered by Cloudflare without waking the room) plus three frames' time, and what a move
  would do right now (`R` in the worker). A guest that hears nothing asks with `_quiet`. The limits
  are constants at the top of the worker; they are guesses, not measured on phones.
- **Never moved:** turn games (`needs`) mid-match and the host's own worlds (Palikkamaa, Last Signal)
  while the host is only away; a better phone never takes over a public room, a
  running round of a game without `carry`, or a room with a page from before #875.
- **A game does nothing for it.** Without more, a round whose host is gone ends with a line that says
  why, and the next one starts by itself on the new host. So read `RM.isHost` when you need it, never
  once at the start, and draw the host's own controls again on `peers`.
- **Going on with the same round** (Myrskysaari v10, Kameleontti v5):
  `AiPelitRooms.carry({ take, give })`. `take(oldHostId)` runs on the new host: make the last
  snapshot the real state and return the ids the computer already plays, or `false` when it cannot go on.
  The library then fires `continue` with the old host, and `back` if that phone is still here. `give()`
  runs on an old host that is still here: it is a guest from then on and waits for a snapshot.
  For the two-second handover, send live snapshots as `{t: 's', round, seq, ph, ps: [{id, ...}]}`.
  Use the current round ID, a finite sequence number and a roster (`ps` or `ks`) that includes the
  receiving player's ID. Signal the end with `t: 'end'` or a snapshot with `ph: 'over'`.
  After a host disconnects or hides the page, an awake player with a live snapshot can take over
  after two seconds. Without one, the room keeps the ten-second fallback.
- What a `take` must get right, each found by a test: forget the order numbers and clocks of the old
  host's snapshots; raise every player's `own`; a phone that was the host starts its shot numbers again
  under a new page id; `give` keeps the present state as the last snapshot, as the round may come
  straight back; put in what the snapshot leaves out (items' times, paint, whose turn is next).
- Accepted: the last snapshot is the truth, so the host's last moment (about 0.1 s) may be lost, and
  a result no other phone got is gone. A host page that reloads mid-round ends the round as before.
- Tests: set `phones.relay.lead = True` before the room is made; `relay.crown(page)` moves the crown,
  `relay.fit(page)` is what the phone last told. `tests/test_rooms_kruunu.py`, `tests/server/rooms.test.mjs`.
