# Online extras: scores, play counts, outfits, feedback, friends, the API

Read when a game or change uses the site's `/api/`, a shared script under `public/`, the database or `npm test`. Rooms are in [rooms.md](rooms.md), athletics meets in [athletics.md](athletics.md).

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

## Online extras

For Myrskysaari v10–11, `POST /api/friends/watch` requests, cancels or resolves a friend's join by play ID, ticket and revision. Presence can finish a pending request at results, but only active play accepts a new one (see [rooms.md](rooms.md)).

The site runs on Cloudflare Pages, so `/api/` on the same address is Pages Functions
(`functions/api/[[path]].js` → `server/api.js`) over a D1 database (`migrations/`). First use:
high-score lists (#25), then play counts (#26).

- **High scores.** A version opts in with
  `<script src="../../../scores.js" data-game="<slug>" data-order="high|low" data-corner="bottom-right"></script>`
  and calls `AiPelitScores.submit(score)` when a round ends; `AiPelitScores.board(id, label)`
  picks a per-course list. Everything else about a game's list lives outside the game, so a
  change to it needs no new version: `GAMES` in `public/scores.js` (how a score reads, and
  where the game saves its level, which is sent with each score and shown beside it) and
  `GAMES` in `server/api.js` (which way is better, which lists). Lists not named `taso-N` need
  `boardPrefix` and `boardLast` in `scores.js`, or the shelf's page asks for a wrong list (#756). Scores wait on the phone while
  offline, and a round that beats neither the score nor the level is not sent. A game's page in the
  shelf shows its top 10 (`data-shelf`); the shelf's rows show no score (#523). Nicknames are one
  per phone, and show on lists only once approved at `/yllapito/`. A live check on the real site
  names its phones "Testi", "Testi1", "Testi A"... ("Testi" and up to 8 more letters, digits or
  spaces, #380): the server keeps such names off `/yllapito/` and out of the spam limits, and
  deletes them, with their scores and friends, a day after they were made (`isTestName()` in
  `server/api.js`).
- **The admin's phone** is one that has saved the key on `/yllapito/`; only there the shelf's header shows
  the ⚙️ link to that page (`showAdminLink()` in `public/app.js`, #1073).
- **Several phones, one player (#757).** On `/yllapito/` the admin joins two players ("Yhdistä",
  then "Tähän"): both phones then have one nickname and the better score of the two on every list.
  A joined phone keeps its own id; the `devices` table says which player it means, and
  `server/api.js` reads every id a phone sends through it (`mainPlayer()`, `mainPid()`), so a new
  route that takes a player id must too, and a new table that holds one must be moved in
  `adminJoin()`. What a game saves (levels, progress) follows too: "Saves on several phones" below.
- **Play counts.** `back.js` sends `POST /api/plays` once each time a version opens, and the
  shelf shows each game's all-time total from `GET /api/plays` (#26), whose `recent`, the last seven
  days, goes into the default order with the latest updates (#1058). The counts hold
  only game, version, day and a number, and no public route says more. A game needs nothing to be counted.
- **Who plays (#1065, Eero's choice).** For the admin only: `/yllapito/` shows who plays now and who
  played in the last 30 days (`GET /api/admin/playing`), by nickname or, without one, by a lasting tag
  ("Nimetön a3f2"), with the phone type and rough town. `back.js` sends the phone's secret player id
  with each play and "still here" (making one when the phone has none); `phones` and `phone_plays`
  keep it as the phone sent it, and the read looks up the player through `devices`, so `adminJoin()`
  has nothing to move. The IP address is never stored. Never put any of this on a public route, an
  issue or a pull request. Test names and headless browsers are left out: a live check that must see
  itself there needs an ordinary user agent and no "Testi" name.
- **Crawlers (#1163, Eero's choice to block them).** Meta's AI crawlers run the games' scripts, so each
  page looked like a new nameless player in a US town. `public/robots.txt` asks them to stay out and
  `handle()` answers them 403. The domain's DNS is not on Cloudflare, so there is no firewall to
  block with. To name a new one, read the live log (the Pages project's `tails` API): it has the
  network and the full user agent, which the database does not keep.

- **Outfits (#158).** A version whose player has a figure to dress opts in with
  `<script src="../../../outfits.js" data-game="<slug>"></script>` before its own script, calls
  `AiPelitOutfits.setup({ outfits, draw, change })` with its own everyday outfits (the first is the
  default) and a "👕 Asu" menu button that calls `AiPelitOutfits.open()`. The six Halloween
  costumes are added by the library, always available, first in the picker around Halloween;
  `AiPelitOutfits.head()` draws their heads. The five Christmas costumes (#473) are in the picker
  only in November and December, first from 3 November, and not in Orava (Eero's choice); a saved
  one waits out the rest of the year while the game's default is worn. An outfit is a palette (`skin`, `hair`, `top`,
  `bottom`, `cape`, `head`) the game's own drawing reads. The choice is saved per game
  (`ai-pelit:_asut:<slug>`); in a room, send `current().id` with the player and draw others with
  `get(id)`. Trampoliini v6 is the model. An athletics event adds
  `data-share="yleisurheilu"` and passes `outfits: AiPelitOutfits.yleisurheilu` (#311): one
  choice and one set of kits for every event; Pituushyppy v10 is the model. From #469 such a
  game's picker shows the shared front-facing figure (`AiPelitOutfits.figure()`) and a moving
  preview; other games' pickers show their own `draw`. `AiPelitOutfits.headPose(state, t)`
  gives an event's side-view head its tilt for `run`, `takeoff`, `air`, `land`, `cheer` and `idle`,
  and `sideHead()` draws it (Pituushyppy v18 is the model).
  A 3D game adds `data-share="3d"` and dresses its player through `lib/asut3d-1` (#568): one
  choice for every 3D game (`ai-pelit:_asut:3d`, taking over a Pulkkamäki rider's pick) and one
  set, `AiPelitOutfits.kolmiD` (Pulkkamäki's winter wear and Seittisankari's two hero suits, with
  the costumes); see "Outfits in a 3D game" in [3d-games.md](3d-games.md).

- **Feedback (#184).** Each game's page in the shelf has "💬 Anna palautetta": a player whose
  nickname the admin approved writes what to fix, and `POST /api/feedback` keeps it (private,
  shown on `/yllapito/`, never on GitHub). A game needs nothing for it. Once a day at 17.00 the host's
  `ai-pelit-palautteet.timer` (`scripts/systemd/`) runs `scripts/feedback_issue.py` from
  `origin/main`, which files the new ones as one "Palautteet" issue (see "What a request means").
- **Friends (#324).** Two phones become friends in a game room: `rooms.js` shows "➕ Kaveriksi"
  beside each other player who has a nickname, and the other phone accepts. `public/kaverit.js`
  (loaded by `back.js` in every game, and by the shelf) tells the server what a phone with
  friends plays every 30 s while a page is on screen (every 5 s during joinable solo play without a room code), and shows requests as a
  banner. Nobody sends invites any more (#1024); one sent by a phone with older pages still shows
  ("Liity"). The shelf has the friends page "Liity kaverin peliin" at `#/kaverit`, with a field for a
  friend's code (`GET /api/rooms/<code>` tells the room's game first); pending invites and friend requests are on the shelf's
  front page, and friends' game activity appears only on the friends page (#354). A friend who is
  in a room has "Liity" there (#869): the phone tells its room's code with what it plays, and the
  server gives it to accepted friends only, for as long as the friend is playing. A game needs
  nothing for it. Phones know each other only by a friend id, a hash of the secret player id
  (`pidOf()` in `server/api.js`), which a phone with a nickname sends to the room as `fid`.
  An invite also comes as a phone notification (#367) on a phone that switched them on; the switch
  itself is gone (#1024):
  the server sends an empty web push (`push_subs`, signed with the `VAPID_PRIVATE_KEY` secret,
  whose public half is in `server/api.js` and `kaverit.js`; the pair is kept on this host in
  `~/.local/share/ai-pelit/vapid.env`), and `public/sw.js` asks `GET /api/push/pending` what it was.

- **Saves on several phones (#758).** On phones joined into one player (#757), `public/siirto.js`
  copies each game's `ai-pelit:<slug>:*` keys through `POST /api/saves` (the `saves` table, one
  row per player and game). A game page only sends, when it is hidden or left; the shelf brings the
  other phone's save, at most 1.5 s before a game opens, and never while the game is open in
  another tab (`back.js` holds a Web Lock). When both phones have played on, the shelf asks the
  player which save goes on; the other is gone. A phone that is not joined sends nothing. A game
  needs nothing for it, but:
  - A key that belongs to a room must end in the room's code (`…:ABCD`): those stay on the phone.
    No other key may end in a colon and four capital letters.
  - Keep a game's whole save under 200 KB: a bigger one stays on its phone, and the game's page
    says so. One over 60 KB goes up only from the shelf, not as the game closes.
  - A save must work on another phone: keep nothing in it that fits only one screen or device.
- **What belongs to the phone, not the player (#1017).** `AiPelitLaite.get(name)` and `.set(name, value)`
  from `back.js` keep a small value on this phone only, such as how heavy a picture it manages. It never
  moves to a joined phone, unlike a game's own `ai-pelit:<slug>:` keys.
- **The one sheet of Yhteinen paperi (#1063).** Everybody draws on the same sheet, for good (Eero's
  choice): every version of the game opens the object named `paperi`, nothing clears it, and a change to
  its tables must carry the old strokes along. The game is always online (Eero's choice, an exception to
  rule 2). `rooms/paperi.js` keeps it in the rooms Worker and imports the newest version's `geo.js`, so a
  new version changes that path too. It has its own daily share of the free Cloudflare plan (`LIMITS`):
  a stroke costs a little over one of 100,000 written rows, an opening of the whole sheet one read row per stroke
  in sight. Nothing skips strokes hidden under others yet: past about 10,000 in sight a phone draws slowly
  and the share of reads runs out, so count them (`SELECT count(*)`) before building more on it.
  Each phone also tells where its screen is (`eye`, v2), which is passed on and never stored; it is told
  only when it moves or somebody comes, so a still sheet can still sleep.
  To try it whole, run `wrangler dev` in the `node:22` container with a small Worker that exports `Room`,
  sends `/api/` to `handle()` and serves `_site`; wipe its `.wrangler/` after a change to the tables.
- `public/scores.js`, `public/rooms.js`, `public/kaverit.js`, `public/siirto.js` and `public/outfits.js` are shared by every version that uses them: change them
  only in ways every one of them keeps working with.
- A schema change is a new `migrations/<NNNN>_<what>.sql`. Apply it with
  `python3 scripts/cloudflare_setup.py` (needs `CLOUDFLARE_API_TOKEN` and
  `CLOUDFLARE_ACCOUNT_ID`; on this host they are in `~/.local/share/ruokalista/cloudflare.env`)
  yourself: nothing in CI does, and the deck merges and deploys by itself once review passes, so new
  code can go live before its tables (#1065).
  - One that only adds what the live code ignores (a new table, an index on a new table, a new
    nullable column) goes in before you report Ready, once `npm test` passes on it and, on a
    draft-only Work, Eero has said go ahead (his choice, #1065). Check the tables in production and
    preview, check that the live site still answers, and say in the pull request that it is applied.
    From then on the file never changes: a fix after review is the next migration.
  - Any other (it changes, renames, fills or deletes something that exists, or adds a rule or index
    to an existing table) is never applied before review. Before you report Ready, ask Eero how to time it with
    the merge.

  The code still live must keep working on the changed schema either way. The script also binds `DB` and `ADMIN_KEY` on the Pages project; the
  admin key is kept in `~/.local/share/ai-pelit/admin-key`.
- `npm test` (Node 22) runs `server/api.js` on SQLite with the migrations. To try the real thing,
  deploy a preview: `npx wrangler pages deploy _site --project-name ai-pelit --branch <branch>`
  serves `https://<branch>.ai-pelit.pages.dev` on the `ai-pelit-preview` database. There is no
  Node on this host; run it in `podman run … docker.io/library/node:22`.

### Immediate solo joins (#889)

In production the presence and watch responses can include a private read address for
this round and direction. The two sides of the shared join flow use EventSource through
`/api/join/<address>`, streamed from pelipalvelin.vilpponen.fi (eerovil/vps-config). Opening a stream or receiving a hint
prompts the ordinary presence update or friends read. Only the API can approve a
ticket. No push permission, stored subscription, room code or player identity on
the relay. Its publisher must supply the preimage of that round's read address.
Only Pages calculates the publishing key from the canonical host id, direction and
round. The relay has no directory of rounds and stores only connected listeners.

Offline, in previews, or with the relay stopped, the existing polling remains.
To roll back the fast path, omit the hint fields and signal jobs, or stop the
VPS unit. Check both Kaverit and the in-game Pelit menu with a fresh solo round
and an accepted friend. Time Liity to the spectator overlay. Watch for a presence
update, a room report, a fresh friends read and final ticket resolution.

While Kaverit, the Pelit friends menu or room setup shows playing friends, one
additional stream listens on the viewer's own opaque discovery address (#906).
Each committed solo change sends one prompt per accepted friend, even if they
are not listening. A presence batch reads one extra row to skip unchanged
heartbeats. Four sends run at a time. Opening or reconnecting checks once,
then messages prompt a fresh friends read without moving the ten-second poll.
No history or delivery guarantee. Remove the discovery address and sends in
the friends response path to disable this independently of ticket alerts.
