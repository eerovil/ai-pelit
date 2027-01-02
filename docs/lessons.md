# Lessons from polishing games

What polishing one game taught, kept so the other games can be checked against it later (#1044,
Eero's wish). General advice lives in [game-design.md](game-design.md) and
[making-games.md](making-games.md); this list remembers **which other games may need the same**.

## Keeping the guides up to date

Before every pull request is ready, ask what this work taught that the next agent should know,
and write it where that agent will look, in the same pull request:

| What you learned | Where it goes |
|---|---|
| Other games may need the same change | a row below |
| What makes a game fun, clear or fair | [game-design.md](game-design.md) |
| Controls, saves, layout, testing | [making-games.md](making-games.md) |
| Only a real phone showed it | "Phone gotchas" in making-games.md |
| 3D, sound, rooms, scores, pull requests | that subject's file in [agents/](agents/) |

- **Correct before you add.** A line that proved wrong or out of date is changed or removed. A line
  that already says it gets your game's name, not a twin.
- **When Eero had to say something a guide already says,** the line was missed or unclear: make it
  clearer or move it up, rather than adding another.
- **Nothing new is a fine answer.** Say so in the `Guides:` line with the reason; do not invent a
  lesson. Keep each one to a sentence or two.

## Adding a row

Add one when Eero asked for a change, in the issue or while trying a
draft, and another game could have the same fault or gain from the same idea. Not for a bug only
that game can have. If a row already says it, add your game to that row instead.

- **Lesson:** one sentence a person who has never seen the game understands, with what to do.
- **From:** the game, its version and the date (YYYY-MM-DD).
- **Look in:** the kind of game it concerns, such as "games with a running character". Do not go
  through the others now: the polish you were asked for comes first.
- **Checked:** `not yet`, or the date, the games looked at and what came of it.

Newest first. Eero's own words stay in `game.json`; never put a player's name or feedback here.

## Checking the other games

Only when Eero asks for it; adding a row starts nothing. Take the rows marked `not yet` (or the ones
he names), look at the newest version of each game they concern, by playing it and not only by
reading the code, and give him one list: the game, what is wrong, how much it matters, rough size.
He picks. Each pick becomes a normal "<Peli> v<N>" request, with several lessons for one game
together in one version. Then fill in **Checked**, also for the games that were fine as they are.

## The list

The first rows were picked from old requests when this page was made; no other game has been
checked for them.

| Lesson | From | Look in | Checked |
|---|---|---|---|
| On a map larger than the screen one finger moves the map. Anything else a finger may draw there (a circle round troops) starts with holding still for a moment, and has a button that does the common case. | Lumisota v1 (draft), 2027-01-02 | games with a map one moves about on | not yet |
| Everything one can buy or build says what it does, in the list where it is picked, and what a second one is good for. | Lumisota v1 (draft), 2027-01-02 | games with a shop or buildings | not yet |
| What the player collects shows large and in the world too (a heap that grows), not only as a small number. | Lumisota v1 (draft), 2027-01-02 | games where one gathers something | not yet |
| A big new machine gets places of its own and a softer finish: time a planned test driver from start to end, and if the last few per cent take longer than all the rest, lower the bar for done instead of making the player hunt crumbs. | Lumikola v7, 2027-01-02 | games where one clears or collects everything | not yet |
| One round must not show everything. If the last level has room for every part, tool or power, the second round is the first again: offer a few at random, let the player keep one, and draw the places too. Count over simulated rounds how much one of them shows. | Alkulima v2, 2027-01-02 | games where one collects parts, tools or powers | not yet |
| In an editor the thing itself is pulled, not small handles on it, and a tap does the common job (put on, pick). No tabs when one screen holds it all. Eero found dots of 20 px on a small creature awkward. | Alkulima v2 (preview), 2027-01-02 | games with an editor or a drawing board | not yet |
| Something the player is led to must never lie where they cannot go: when a solid obstacle pushes food out, let it push the goal out too. About 1.5 % of shells under the ice lay inside a block. | Alkulima v2, 2027-01-02 | games with solid obstacles placed at random | not yet |
| The last action of a job gets the biggest movement: the pieces fly, bounce and come to rest in the picture, the camera draws back to show it, and the figure cheers. Things that change place move there instead of jumping. | Halkosavotta v1 (its draft), 2026-12-29 | games where the player works on a thing until it is done | not yet |
| A note on a line is read by its round head: in tune means the head is on the line. A font's ♪ centred on the line puts its stem there and the head below, so draw the note by hand. | Kanttori v1 (draft), 2026-12-29 | games that show notes on lines | not yet |
| What the player pushes out of the way does not vanish from the game: a heap, a pile or a queue that grows too big comes back, with a moment's warning one can see, and one clear way to stop it. | Lumikola v4, 2026-12-28 | games where one clears, sorts or moves things aside | not yet |
| When the player has bought everything and finished the last level, there is still something ahead: a dearer tool, a new place with a trick of its own, a collection to fill. Drive the biggest new machine through every level: a gap that suited the first tool may stop it. | Lumikola v3, 2026-12-28 | games with a shop or a row of levels | not yet |
| A computer that searches acts like someone searching: it takes the places in turn, goes closer to what looks odd and gives up when it looks right. Making its eyes sharper instead also finds those who hid well. Measure over rounds how many it finds, how often nobody, and that good hiding still beats bad. | Kameleontti v13, 2026-12-27 | games where the computer seeks or guards | not yet |
| Whoever or whatever carries a mark answers right there: the big button does the thing or says in a line what is still missing. A task that opens only from a menu leaves the player before a mark that does nothing. | Unohdetut v69, 2026-12-27 | games with people, tasks or marks in the world | not yet |
| A way out looks like one from both sides: nothing is drawn across cells one can walk, and a way still shut has something real in it that breaks in sight. Test with rays across every way at knee and breast height, not by eye alone. | Unohdetut v69, 2026-12-27 | 3D games with rooms, caves or areas | not yet |
| A wall, a tree or the camera itself never hides the player's own figure: fade what is between. | Myrskysaari v13, 2026-12-26 | 3D games with the camera behind a figure | not yet |
| A hit shows which side it came from, and a danger zone shows the way out. | Myrskysaari v13, 2026-12-26 | games where others shoot or a zone closes in | not yet |
| Start hints stay away after the first try, also after a knockout, and for a guest in a room. | Myrskysaari v13, 2026-12-26 | games where one comes back mid-round | not yet |
| A close-up view zooms out until the whole place shows, also with a wall right behind the camera: move the eye back as far as the walls let it, then widen the lens. With no room beside the body, lift the eye above it: no lens brings back what lies behind the eye. Test that every point of the body is on the screen, in every pose and all four directions: its height, or its first and last row, looks right also when the head is cut off (#1047). A touch starts where the picture does, or a wall behind the eye swallows it. | Kameleontti v11, 2026-12-26 | 3D games with a close-up or pinch zoom | not yet |
| No part of a figure floats, in any pose, and it gets right up against walls and things: fit its box to the drawn trunk and let a hand or foot sink in a little rather than leave a gap; round things collide round. Test the contact with walks past a thing at every offset that then turn in, for everyone who walks, and give a room's host the same limits. After every step, nudges off a round thing included, check the body against everything at once: one thing's push must not send it into the wall behind. | Kameleontti v10, 2026-12-26 | 3D games with a figure that poses, lies down or stands by walls | not yet |
| The end screen says why this player lost, not only that they did. | Kameleontti v9, 2026-12-26 | every game with an end screen, room games most | not yet |
| Give the player the main tool at once and start the first real action within half a minute. (Eero asked for a better first 30 seconds; this way of doing it was assumed.) | Unohdetut v67, 2026-12-26 | story and adventure games | not yet |
| Guidance still helps after a mistake: it says how to get back, not "wait". | Raketti v5, 2026-11-23 | games with missions or step-by-step hints | not yet |
| A jump that falls slightly short grabs the edge and climbs up. | Lattia on laavaa v2, 2026-11-21 | games with jumping between platforms | not yet |
| The weakest and the strongest push of a control both work, whatever the aim shows. | Minigolf v3, 2026-11-08 | games with a pull or a power meter | not yet |
