# Making a good game — best practices

AGENTS.md says what a game must do (the rules, the folders, the shared scripts). This guide says
how to make one that plays well, from what Eero asked to change after playing. Each point names
the version that taught it, so you can read the code that fixed it. What makes a game fun in the
first place is in [game-design.md](game-design.md); read that before you choose what to build.

## Before you write code

- **Read the request as a player would.** A short request ("Kirkkis peli", "Lentopallo. Sivusta
  kuvattu 1v1") names the heart of the game; build that well before adding extras. When it names
  a real sport, game or tradition, get its words and rules right from a real source: Kirkkis v4
  had to replace made-up calls ("Kirkkis Aino!") with the real ones ("Ainon nimet!").
- **Know what a round is.** Decide how a round starts, what the player does every second, how it
  ends, and what makes them want another: the five lines in [game-design.md](game-design.md).
- **Look at a game that is close.** Copy what works: the menu and end screen of a recent game,
  the room handling of one that uses `rooms.js`, the 3D setup of Pallorata or Hiihto v7.

## Controls that feel right

- **Start with the simplest controls, and let Eero try them first.** Before you build a control
  scheme, propose the simplest one that could work and give a small playable preview on the phone.
- **Every control answers at once, and visibly.** Trampoliini v2: pressing bends the knees and
  holding keeps them bent, letting go is the jump; v1's plain jump button "was not satisfying".
  Show the press in the character, not only in the button.
- **Be generous with timing.** A tap a little late still counts (Sormiskeitti v4: a tap just past
  the ramp's edge is still a perfect ollie). A hit window is the same length in time for every
  note or obstacle, never smaller when things move fast (Piano v4). One press takes one target,
  the oldest one in reach (Piano v5).
- **Help the player's aim a little.** Voimistelu v4–v5: in the air the arms turn towards a bar
  that is near, so a near miss is caught. The player should lose to their own mistake, not to a
  few pixels.
- **Show what the player needs to judge.** If a rhythm, speed or zone matters, draw it: Hiihto v4
  added a speed reading at the top and a rhythm bar, Piano v4 lit the hit zone on every lane.
- **A tap lands where the finger is.** Size the drawing from the canvas's own box
  (`getBoundingClientRect()`) and read every touch against that same box. Hiihto v5 drew for
  `innerWidth × innerHeight` but stretched the canvas to `100dvh`; on phones where the two differ
  every menu tap landed below the button (fixed in v6).
- **Keep buttons apart, and act on the finger lifting.** Hiihto v5: picking a wax sometimes
  opened the friends game, because the buttons were close and acted on touch-down. Put a button
  that leaves the screen away from the ones used every round, and fire it on `pointerup` inside
  the button.
- **Never swap one game frame for another in the same page.** Ottelu v1–v2 (#168) ran each
  event in an `<iframe>` and, between events, removed it and added a new one. On Eero's phone the
  second frame then took no taps at all, every time (the first frame, and the same event after a
  reload, played fine). The test phone and headless Chromium did not show it, and adb taps
  reached the game, so neither proves a fix. Load the page afresh for each new frame (Ottelu v3
  reloads between events), and let Eero try a preview (`wrangler pages deploy … --branch`) on his
  own phone before calling a touch bug fixed. In the #388 prototype both a frame given a new
  address and a frame replaced by a new one kept their taps on his phone, so the cause is not
  known; the room page (`public/huone/`) changes its frame's address, and the next change of the
  kind needs his phone again.
- **A frame gets no safe areas.** Inside an `<iframe>`, `env(safe-area-inset-*)` is 0; the page
  around it must hand them in (Ottelu v2 sets the frame's `#safe` padding).
- **A frame's window outlives its page.** After the frame loads a new page, `contentWindow` is the
  same window with a new document, so anything watching the old one is dead (`w.win.document !==
  w.doc` in `rooms.js`). Test several loads in a row, and that nothing piles up.
- **A wiping finger jumps.** Two touches of a fast swipe can be 100 px apart, so an eraser that looks only
  under each touch passes over lines. Wipe every few px of the way between them. The same goes for
  anything else looked up under the finger, such as what a drawn line crosses (Yhteinen paperi v1).
- **A drawn line comes under the finger.** Yhteinen paperi v3 offered a brush that drew at its tip, 64 px
  above the finger; Eero had it removed the same day ("Ei ole hyvä", v4). Do not offer it again unasked.
- **What is painted on a part that moves must move with it.** In Meikkaus v1 eye shadow goes on a closed lid, and would have vanished
  behind the open eye: the lid folds up and takes its paint along (`fold()` in `faces.js`).
- **Something soft to squeeze needs no physics.** Dumplingjahti v1 passes every drawn point (outline, face, pattern) through one
  `warp()`: each finger is a spring that drags the points near it and pushes the rest aside, so several fingers work at once.
- **A pull-back fits on the screen.** A control the finger drags away from (a sling, a throw
  pulled back) needs its whole range between the start point and the screen's edge, plus the
  finger. Curling v1 put the stone 74 px above the bottom for a 190 px pull, so upright only the
  weakest throws were possible; v2 places it `pull + 30` px above the edge (#293). Test it with a
  drag that stays on the screen, as a finger must: a mouse can run past the edge and hide the fault.
- **A second finger sends no click.** In Luontokuvaaja v1 (#1138) the camera button did nothing while the other thumb
  walked: a button used mid-play listens to `pointerdown`. `page.tap` is one finger and cannot see it; test with CDP
  `Input.dispatchTouchEvent`, where `touchEnd` names the finger that lifts.
- **Driving in a town: one thumb drives, the other looks (#1166).** In Taksikuski's trial Eero turned down both a wheel with
  pedals and a stick that keeps the speed by itself: the left thumb drives on one stick (up gas, let go and the car stops), the
  right one turns the camera, which comes back behind the car by itself.
- **A game with rules needs a judge's test for each rule, kept and broken.** In Taksikuski v1 (#1166) a careful test driver went
  fine-free through every shift while the judge never once fined a failure to give way; only breaking each rule on purpose showed it.
  Test the untidy but right way too: a driver who stopped just over the line and let the car go was fined, as the tests always
  stopped before it.
- **A tap, not a mouse click, in a phone test of a game with mouse look.** Playwright's `page.click` is a mouse: it takes the
  pointer lock, and every later touch lands where the click was. Use `page.tap`.
- **Two thumbs, two corners.** Put the buttons a round uses most where thumbs rest: the lower
  corners in landscape, the lower edge in portrait. Leave the top-left for the "‹ Pelit" chip.
- **Sound follows the game, not the finger.** Piano v5 plays each note when the song reaches it;
  a tap does not play it. Short sounds, only after the first tap (Web Audio rule in AGENTS.md).
- **Real sounds over beeps.** A thud or a footstep from the shared library
  (`lib/aanet-5/`, [agents/sound.md](agents/sound.md)) tells the player what happened better than a
  tone. Pituushyppy v7: the sand. Each sound stands alone: a file that fails to load must not
  silence another event or its beep, so test the partly loaded cases too.
- **No crowd noise, no loud sounds (#337, Eero's choice).** No applause, shouting crowd, crowd's
  "ooh" or cheer: a good moment gets a quiet short blip (`onnistui` at about 0.3), a near miss or a
  fall nothing more than its own thud. Keep every sound about as loud as the rest; `aanet-5`
  has the softer files Eero picked by ear (#355) and plays its loudest quieter. A cheer or other
  sound that every phone in a room plays at each friend's tap is quieter still (0.08, #355).

- A choice a player repeats turn after turn gets one step for all of them: Korkeushyppy v13 and Seiväshyppy v14 (#399) pick the next height from a panel, not pass ten heights one at a time.
- **Judge a tap at its own moment** (#404). A game moves only when a frame is drawn, so a tap
  between frames reads a moving value up to 17 ms old, and in a game about timing that is real
  points. When a tap is scored by where something moving is, run the game on to `e.timeStamp` in
  the input handler first: `catchUp(e)` in Moukarinheitto v12 (`docs/diagrams/reilu-ajoitus.md`).
  With fixed physics steps, run the whole steps and add the rest when judging (Trampoliini v11).
  Run the whole gap, in bounded steps, before the clock moves on, and test a gap near the bound.

### Keys on a computer (#752)

`public/nappaimet.js`, loaded by `back.js`, plays the touch controls with a keyboard: WASD or the
arrows push the game's stick, Space and a few more keys press its buttons. A mouse click on the
play area does what Space does (Eero's choice), such as hit or jump; on a drawn button it presses
that button, and where Space has no button of its own the mouse is one more finger. The games write no key handling of their own. In a 3D game where the right thumb looks
around (`look` in its line), a click gives the game the mouse and moving it turns the camera; the
pointer comes back for every menu, and after Esc (Eero's choice).

- The build refuses a game whose computer controls nobody has settled (#1138: Luontokuvaaja v1 went out with
  dead keys, and Eero found it). Settle them one of three ways:
  - A game with a stick, or with two things done at once: a line in `GAMES` there and a case in
    `tests/test_nappaimet.py`. Before Ready, play it once at 1280 × 720 with the keys and the mouse.
  - A game that reads the keyboard itself: a line in `OWN` there.
  - A game played with one finger: a mark in `MOUSE_IS_ENOUGH` in `scripts/build.py` that says what the mouse
    does. Give it only after playing a whole round with a mouse at 1280 × 720, and write on the pull
    request how the round went. A mouse has one finger and cannot pinch.
- A key pushes the stick all the way: where a gentle push matters (sneaking), give Shift a short push
  with `fast`.
- A page slider (`<input type="range">`) takes no made-up finger: give its keys `range`, and with
  `look` name it in `wheel`.
- A new version that moves, renames or adds a control: keep its line right, and run
  `python3 -m pytest -q tests/test_nappaimet.py -k <slug>`.
- The line reads the game's own layout (`buttons()`, `jumpBtn()`), so keep those at the top level of
  a classic script; nothing inside a `type="module"` script can be reached. An on-page button is
  named by its selector.
- **Every drawn button shows its key on a computer** (#1079, Eero's wish). The labels come from the same line
  as the keys: a selector or a function that returns a button gets one, a spot given as numbers does not. If the
  game hides its canvas buttons at times (watching a friend, a results screen), say so in `when`, copied from the line that draws them,
  not guessed from `playing()`; a single button that comes and goes returns null when it is away. List the labels
  in `LABELS` in the test, and look at them: a button without a key is one the player has to find with the mouse.
- A game that reads the keyboard itself has its labels in `OWN` there; its test presses the key and the button.
- With `look`, `on` must be false whenever the player needs the pointer, also for buttons drawn on the
  canvas (Kameleontti's paint box); a visible page menu over the game is noticed by itself.

## Difficulty

- **Every level can be beaten.** Sormiskeitti v2: level 8 could not be passed. Write a test that
  plays or checks each level's layout, as Orava's test checks every cone can be reached.
- **The computer must not be too strong or too weak.** Areena v2 had to be made easier (slower,
  weaker opponent); Lentopallo v3 harder, because standing still and sending every ball back won
  half the points. Try the laziest way to play and the most reckless; neither should win easily.
  A computer player gets a small, random error and a reaction time, not perfect play.
- **The field stays playable for a whole game.** Mölkky v1: pins knocked over slid and rolled so far that late in a game every one stood past the longest throw, or off the screen to the sides. Play a whole game of computer throws in a test and check the targets stay within reach and in view (Mölkky v2).
- **Doing nothing must not score.** Tikanheitto v1–v6: the sight stayed on the 10 and the hand hardly swayed, so tapping alone gave a perfect 300, and the top of the list was full of them. v7's hand shakes, settles and tires, and the sight leaves the target after each dart. Measure a whole game played the laziest way, and read the live high-score list: a list topped by the highest possible score says the game is too easy.
  Luontokuvaaja v1 (#1138): standing still and photographing whatever came by earned nearly as much as
  sneaking. Three scripted players over eight rounds each (careful, hurried, standing still) showed it in
  seconds, because the rules are plain functions without the drawing.
- **Harder rules start a new list.** When points no longer compare with the old ones (Mäkihyppy v9, Tikanheitto v7), give the new game its own list and its own saved best and keep the old list beside it: a phone that holds a best it can no longer beat would never send a score again.
- **A script's hit is not a person's.** Kiekkoammunta v1: a scripted drag hit skeet's crossing discs, but only inside about 0.02 s, and Eero found it too hard. For a moving target, work out how much timing a hit forgives and test that a person's 60 ms still hits (v2).
- **A thing with weight falls as its weight says.** Huojuva torni's first draft added sway points for a crooked floor, and
  a staircase of floors stayed up in the air; Eero sent its picture: "Tehää realistisempi". Work out the middle of the
  weight against the edge that carries it, show it (a spirit level), and the skill of putting a lean right comes with it.
- **Tune a timing game with a bot whose finger errs.** Huojuva torni v1 (#1088): give the bot's best moment a random
  error of 40, 60, 80, 110 and 150 ms and read the middle score of 40 rounds or more for each. At first 150 ms lost in
  12 s while 40 ms never lost; a slower start and a tighter window late closed both ends.
- **Start easy and grow.** The first round teaches the game. New things arrive in later levels
  (Orava: the marten from level 2, the hawk from level 3; Hiihto: a road crossing on levels 3, 5, 7).

## Progress and saves

- **Taival v1 has an owner-approved exception to rule 5** (#1096). Its file, encryption key and snapshots stay outside the linked-phone transfer in IndexedDB. Only an encrypted backup goes to the save service. Use invented data for public evidence. Check peer poses independently of the local animation, including the mirrored right-facing pose.
- **Taival v19 trades** (#1130) share the offered record only after both confirm. Resolve an interrupted trade before loading any save. Replay the committed scene from its start or a later checkpoint. Keep the trade boundary on drafts and backups too, and retire both old in-game save slots before sealing the scene.
- **Fast-forward and pressing are two separate flags** (Taival v2, #1098). Speed up only while the wrapped game's own text
  printer is running, never because a message is on screen, and give no time credit to what follows. Play the optional
  branches privately too: in v1, naming the partner and leaving the bag or team in battle reached screens nobody had
  listed, and the game stopped for good. A timed pause inside a text is not printing: leave it alone, except in battle.
  v3 (#1100) also hurries battle waits, fades, doors and the listed screen changes, never a scene where the player
  walks or characters walk by themselves. Measure real play first: count steps by screen and running task, so the slow
  parts are named and not guessed. Keep what one should see at a pace one can see (v15, #1126: 1.5 times throughout, including the original controls).
  Time glides by completed steps so a slow phone does not stop halfway through each stride. Sample tiles by elapsed
  time even when idle, leave music and network time alone, and discard missed steps on a slow phone.
- **A wrapped game needs a way through screens nobody listed** (Taival v4, #1104). An unlisted or unreadable screen,
  or a listed one that waits with no button of ours, shows the original picture with a pad instead of an error. Set
  how long to wait before showing it from runs on the real file (screens in passing 27 steps, quiet scenes 422). Prove
  a new emulator build by running it beside the old one from the same saves and comparing the whole state; sound
  leftovers from an earlier save differ even between two copies of the same build.
- **Read a wrapped game's menus instead of listing them** (Taival v10, #1105). Its questions, bag and shop all use the same
  few records, so one reader for each kind covers the whole game. Words that exist only as dots are matched with the
  game's own letters; anything that does not match goes to the original picture, never to a guessed button. Reach the
  whole story with prepared private saves, and open every map once by a script: that found what nobody had listed (a
  bicycle on a slope never stands still, so no button worked; "continue" replays old events that look like walking).
- **Draw only what is in view of a large map** (Taival v10, #1105). Drawing a whole map at its edge stopped the Huawei for
  about 0.65 s, the squares in view and three around them about 0.26 s.
  Taival v12: compare the dots of each distinct visible tile once per sample. Water changes without a new tile number,
  and a glow can change only the display palette.
  Taival v17 (#1133): one picture a little larger than the screen, whose squares wrap around, instead of one as large as
  the map. A change of map then only moves the origin and paints nothing: the Huawei's pause at a crossing fell from
  about 0.25 s to 0.05 s and walking rose from 39 to 49 steps a second. A small screen's game keeps only a strip of the
  next map in memory, so read the neighbours from the file. Check by comparing each frame with the one before while
  walking over every join, and the kept picture with one drawn fresh: that found a frame at a wrong place no one had seen.
- **Friends on every map of a wrapped game** (Taival v14, #1106). Send the map's group and number with the place, and send
  friends back tagged with the map they are on: at a map edge the number is one step ahead of the square, so skip that
  step, however many times a fast screen draws it. Free walking changes the place on every frame: send 5 times a second with a friend on the map and once in 2 s
  alone, measured 4.3 and 0.5. A "tell the others" button came from
  an agent's plan and not from Eero, who had it taken out: check who a wish came from before building it.
  Names above them (his choice) are page text over the canvas, as letters on the canvas's 184 dots are unreadable.
- **A character drawn ahead of a wrapped game walks a list of squares** (Taival v6, #1108). The phone moves the drawn
  character and notes each square it enters; the wrapped game walks the same list by key presses and alone decides
  events. Anything that does not match the list sends the character back to the real square. At a map edge the map's
  number may change one step before the coordinates: take the shift from the coordinates, never from the number. The
  Huawei runs about 53 of its steps a second, so a way of walking that needs more steps is slower there.
  In v13 (#1123) the thumb stays down through a change of map but sends no direction until walking is allowed.
  Try holding straight through both ends of a crossing. Sideways stairs turn the player away from the return trip.
  Check both directions and use the final facing, as the first frame can still face down. Grass belongs to its map square even between steps.
- **A wrapped game's own picture can sit inside our screen** (Taival v9, #1115, Eero's choice: its real animations, none of
  its menus). Cut its text box off the bottom of the picture. Hide its other boxes in the drawing list it makes anew
  on every step, never in its own records, and draw ours only while its own are up. Stop copying the picture while it draws a list or
  a question. Watch at 1.5 times its pace what moves without text, and hurry the rest. Let our health number follow its
  bar: its stored number changes only after the bar has stopped. The Huawei draws about 48 steps a second, so measure
  a whole turn there (10-13 s).
  To raise such a picture, make the card under it taller (Taival v16, Eero's choice): its own creature is cut flat at the
  bottom edge, and raised alone it floats over an empty strip. Take the height only from what is free on that screen.
- **A press for a wrapped game counts only once the game has seen the last key come up** (Taival v5, #1103). A game that
  spends a step drawing misses a release, and the next press looks like one long hold. Read the game's own key register
  before the next key; "Peruuta" in one menu took three taps until then.

- **Save the moment it is earned.** Save the level reached and the best score as soon as they
  happen, not only at the end of a perfect run: Sormiskeitti v3 ("Ei tallennu progress"),
  Piano v2 (save after every song, even without a fail).
- **Continue where the player was.** Start at the highest level reached and let them pick an
  earlier one (Piano v3). A new level gives fresh lives.
- **A saved round in a new shape gets a new key.** Lasting saves (level, records) are shared by
  every version, but a version that saves an unfinished round in a different shape keeps it under
  its own key (Pilkkiminen v2 `kisa2`, v3 `kisa3`): a phone that still has an older version
  cached (only the newest is kept since #346, but a phone may open its old copy until the next
  update) must never find a save that version cannot read.
- **Closing in the middle of an editor must not save a half-made thing.** In Alkulima v1 a creature with its mouth just
  dragged off was saved, the load refused it, and all progress was gone. Save on opening the editor, and skip the save
  while what is being built could not be loaded.
- **Round a saved round to the nearest, never up.** Kotipuuhat v1 saved each square of dirt rounded up, and after a
  reload the bar showed less than nothing done. Test that the share done is the same before and after a reload.
- **The last piece can end the round inside the finger's own handler.** Read what the handler needs before it acts:
  Kotipuuhat's last dish closed the close-up, and the next line read a scene that was gone.
- **A reload is not a lost round.** If the page reloads or the phone turns mid-round, the round
  goes on or comes back (Jään alla saves the submarine's place on each dive; rule 4 in AGENTS.md
  for turning).
- **Pictures in a save stay tiny.** A joined phone gets the whole save in one piece of at most 200 KB (`siirto.js`), so
  Luontokuvaaja v1 (#1138) lowers each photo's JPEG quality until it fits 7000 characters, and keeps one photo per animal.

## Screens and layout

- **Design for portrait and landscape from the first version.** Every game needed a new version
  for landscape (#95). Menus and end screens fit without scrolling in both (two columns sideways),
  and turning the phone keeps the round.
- **Buttons keep their places while text arrives** (Taival v5, #1103, Eero's wish). Make the buttons once in a card of a
  fixed size; one that cannot be used is an empty place, not a missing button. Between two screens keep the last view
  with nothing to press. A tap counts only if the button meant the same thing when the finger came down. Test it by
  comparing each part's box from the first letter to the last. Never store your own data in `button.command`: the
  browser owns that name and turns an object into an empty text.
- **One frame for every button and window** (Taival v11, #1117, Eero's choice). Rounded cards with soft shadows looked
  "as if an AI made it". One `border-image` with its picture in a CSS variable dresses every screen: a small picture of
  our own first, the wrapped game's own frame, read from the player's file, once that is open. Set `border` before
  `border-image` (it resets it), size it to whole phone dots, and scope the rule to the game: `back.js` has buttons too.
- **Check the small phone too.** Play at 360 × 640 (rule 4's smallest), 360 × 740 and 390 px wide,
  and sideways at 740 × 360, each size and state the request names. Long Finnish words and many
  player names must still fit (Hiihto v6's waiting line). Check full screens, not only empty ones,
  and the fastest state of the game. Open a new page per orientation; resize a live page only to
  test turning mid-round, and a turn after a view has fitted itself to the screen (Tähtipaja v6, #1143).
- **The end screen says what happened and offers the next step.** The result, the record, and one
  big button to play again; the round's high-score list if the game has one.
- **Names on a small map need sides of their own.** Kaupungit kartalle v1 (#1137): each city says which side its name
  stands on, so none covers another city's dot sideways on a phone; test every pair of names and dots at every size.
  Its `kartta.js` is a ready map of Finland with lakes, rivers and neighbours (Natural Earth, public domain), 1 unit = 1 km.
  v2 has every country by continent, with Finnish names and flags, drawn by `scripts/make_maat.py`. A third of the
  countries are smaller than a fingertip on a continent's map, so it shows one area at a time. Take Natural Earth's
  `_swe` file: the plain one draws Crimea in Russia. A wide continent in an equal-area projection leans at its edges
  (Turkey by 35 degrees): use Mercator there. Place the big countries' names first, and let the small ones make way.
- **Tell players apart.** The player's own character must stand out from the computer's
  (Kaahari: the yellow driver was too like the player's own kart).
- **One message at a time.** Before adding an on-screen message, check which others fire at the same
  moment: in games with one message line (`tell()`) the later text replaces the earlier, which nobody
  gets to read.

## Playing with friends

- **Use `rooms.js`, and test with three or more phones.** Hiihto v6 had to make sure races of more
  than two work. Test a phone reloading mid-round and a phone that leaves, through real browser
  actions: every promised player count, a rejoin that cleans up what the phone held, two phones
  acting at once, several turns with no input, and a new round after a finished one. Keep players
  under a stable id, not a place in a list, and reset their positions on start.
- **The host decides.** One phone runs the round (who scored, a false start, the course) and the
  others draw what it sends; each phone may check its own collisions (Kaahari v2) when that feels
  fairer, but the result comes from the host.
- **Draw the others from `lib/sulava-1`** (#480): push each spot a message brings to a
  `AiPelitSulava.track()` with the sending phone's own clock, and draw from `at()` each frame. Putting
  a remote player straight at the newest spot, or chasing it fast, shows every uneven gap between
  messages as a jerk (Last Signal v16: the friend's person stepped backwards on a jittery network).
- **Count what happened, and send the count** (hits, shots, jumps). A guest that guesses an event from
  a changed number gets it wrong after a gap: one snapshot then carries all of the storm's damage,
  which looked like a hit from the last shooter (Myrskysaari v13).
- **The game still plays alone.** Computer players fill the empty places.

## 3D

- Use the shared three.js and [agents/3d-games.md](agents/3d-games.md). Keep the game's rules in plain
  numbers and draw them with three.js, so tests can drive the game without WebGL.
- A slow phone runs short of pixels, not shapes: step down the pixel ratio, then the shadows.
- **Planets that pull on each other need a check run, not real figures** (Tähtipaja v1, #1143). Shrunken
  distances bring bodies too close: run a start scene for 200 years in Node before drawing it. A moon stayed
  within about 0.4 of its planet's Hill radius, and a second one only when both were light. Nudge the start by a
  millionth as well: a system that holds in Node can break in the browser when its planets are too close (v2).
- **A faster clock needs lighter sums, not only a button** (Tähtipaja v2): number arrays for the pull, one pull a
  step and longer steps took the Huawei from under ten game years a minute to one or more a second.
- Noise worked out for each pixel is dear on a phone: bake it once into a cube texture and bake it
  again on `webglcontextrestored`, which empties it (Tähtipaja v1). Two noises for the city lights alone took its
  close-up from 59 to 39 frames a second; baked, they cost one look-up (v3).
- **To stand on a tiny planet, draw twice** (Tähtipaja v3): first the world itself from the planet's surface, as the
  sky, then `clearDepth()` and a ground in metres with a camera that looks the same way. An additive sky dome goes
  behind the ground by depth, not by `renderOrder`: see-through things are drawn after the solid ones.
- **A flight between two pictures** (Tähtipaja v4): keep the last picture of the one side (`drawImage` of the WebGL
  canvas in the same task as its draw) and fade it over the other; end and begin looking straight down, so they match.
  Make the next side's shaders before the flight starts, and stop the world's time meanwhile.
- **A straight seam across a noise picture** (Tähtipaja v4): the card rounds `hash(i + 1)` in one cell otherwise than
  `hash(i)` in the next. `floor(p + 0.5)` first in the hash mends it and keeps the pattern.
- **Looking around from where one stands** (Tähtipaja v4): the eyes turn the way the finger goes. Eero called the other
  way, pulling the scenery along, inverted.
- **A space game in true sizes** (Tähtipaja v4; Eero wanted real figures over ones easy to hit):
  - Positions far from zero shake on the card: let three.js multiply `modelViewMatrix` on the processor and use that
    in the shader for the place and the way to the eye, never `modelMatrix` and then `viewMatrix`.
  - A body smaller than a pixel needs a dot and a finger area of their own, and the camera a way to each by name.
  - A path kept as past points turns to noise when a moon goes round many times between two of them: draw its ellipse.
    When the body a path is drawn around changes, shift the old points, or the line gets a kink.
  - A true day is a blur at high speed: cap the turning per frame, or it flickers and seems to go backwards.
  - Two heavy bodies that touch only at their true size come so near that one step of time flings them apart. Let them
    meet from further off, and test with the steps the game takes at each speed, not one fixed step.
  - Changed masses slip under old limits (`m < PLANET`): look up every use of the limit, sliders and tasks too.
  - Old saved worlds keep the rules they were built under (a mark in the save); only untouched ones get the new figures.
- **A map reached by zooming out** (Tähtipaja v4) keeps the same view and the same middle; a separate picture that
  jumped in felt like a mistake.
- **Distances from a garden to the edge of the universe** (Tähtipaja v5): the card's numbers cannot hold them. Keep the
  places in light years, subtract the eye in the shader and draw everything on one shell round the camera, its
  brightness worked out from the true distance. Flights and zooms go by even powers of ten, and a flight that hands
  over to another camera carries its speed on: compare the distance frame by frame in a test, as the eye sees the jump.
- **Comparing two sizes** (Tähtipaja v6): beside Betelgeuse the Sun is under a pixel. Begin close to the small one and draw
  back by even powers of ten until both fit, ring and name what is then too small to see, and say the difference in words.
  Show it in a world of its own with only the two, so that the player's world cannot change meanwhile.
- **A big free world needs somewhere to go** (Tähtipaja v6): a list of the best places that takes one there, and one line
  on arrival on what to do. Eero asked for it once there were 8,854 stars.
- **A black hole that bends light** (Tähtipaja v7): draw what is behind it to a picture first, then a round glass at the
  hole that looks each dot up where the bent ray goes. Work the rays out once into a table. On the old Huawei the
  glass's own sums cost most, not the sky: paint noise into a flat picture once (39 to 51 frames a second), and do
  not draw the sky again behind a glass that fills the screen. Test with more holes than there are pictures: the fourth crashed.
  Light beside the screen counts too: let the companion go a whole round while watching, as its image was cut off in steps
  until a small, very wide picture (without the starry sky, which cost the most) gave what the screen's own lacks.
- **Light that takes years** (Tähtipaja v8): keep each change's age in years, not the date it happened on. It is seen from
  d light years away once the age is over d, which also holds in flight, for every observer, and when a world starts again
  from year 1. A far star needs help to be noticed: turn the view to it, ring it, say how long is left.
- **A galaxy of stars that nobody wrote down** (Tähtipaja v9): cut space into cells and seed each cell's stars from the
  galaxy and the cell's place; a star's number is its cell, so a save needs one short text. Keep a class of stars for each
  cell size (dwarfs in small cells, giants in large ones): a few thousand near ones then give a whole sky in a few
  milliseconds. Tell the card's numbers from the star one is at, not from the Sun. Say what is real and what is made up, keep
  made-up stars out of where the real ones are all known, and draw planets from how often they have really been found.
- **A camera's near limit hides what is close (#1143).** Tähtipaja stood on the Moon with `near` at 0.15, and the Earth,
  0.10 away, was never drawn from version 3 to 10, though its name was. Set `near` from the nearest thing that must be seen, and
  test by reading the picture where the thing should be, not only its place on the screen.
- **Real sizes that differ a million times in one world** (Tähtipaja v10, a galaxy's black hole): give the world its own
  edge (`edgeOf(w)`) and take every limit from it: how far bodies may go, the camera's near and far, the shortest step. Put
  the sky at the far plane in the shader (`p.z = p.w * 0.9999999`, but `1e-7` under `USE_REVERSED_DEPTH_BUFFER`: the wrong one draws the stars in front of
  everything, and only a test that reads the dark pixels sees it), not at a fixed distance, or a large body ends up
  behind the stars. Check the pull against a measured orbit (S2: 16 years, 120 au).
- **Thousands of things to tap on a map**: what is small and faint must not win a tap over what one is beside, and only
  what is large in sight gets a name. A button in a card keeps its room when it has nothing to do: a card that changes
  its height moves the picture under the finger.
- **A wish said with "maybe"** is tried first: Eero asked for "maybe free flying" in Tähtipaja v5, tried it in the
  prototype and found it needless. The flights to a chosen star were enough.
- **A test that starts from a random world** fails once in a while by chance: seed `Math.random` in it.
- **A first-person view moves only when the player turns it.** Labyrintti's draft (#709) had a step bob, a sway on a hit and a walking thumb that turned the view, and Eero felt sick. No bob, sway or turning the player did not ask for.

## Build it so it can be tested

- **Keep the game's state where a test can reach it.** Top-level variables and a `step(dt)`
  function let a test set up a scene and run the game frame by frame (see `run()` and `step(1 / 60)` in `tests/test_orava_v4.py`).
  A test that waits on real time is slow and flaky on CI.
- **Test what a player would complain about**: a level that cannot be passed, a tap that misses,
  a save that is lost, a second round after a finished one, a 390 px phone, a timeout, running out
  of what a round spends, a finish tapped twice, a reload at each change of mode, an old result left
  showing after a mode switch. Test the whole change of state, not only the helper or the win.
- **Test with positions and saves the game itself makes**, at every place where something can come to
  rest, and check movement at the uneven frame rates of a real phone.
- **Set up by state, play by real controls.** A test may place the scene, but proves a game can be
  played only through the taps a player makes, and it asserts the game's own decision, never a
  state it forced.
- **A countdown or an end dance runs in game time.** A frame counts for at most 0.1 s, so on a loaded
  machine 3 s took over 8 s (Myrskysaari v12). Leave Playwright's 30 s limit on such a wait. Do not
  slow a 3D game's browser on purpose (`setCPUThrottlingRate`): its memory grows by gigabytes.
- **A flaky test wants a signal, not a longer wait.** Wait on observable state with a predicate that
  returns a boolean (an async helper's Promise is always truthy), such as the guest's first snapshot
  before the host acts. Run a tightly timed change in one `page.evaluate`, seed randomness, and
  assert stable state, never animated pixels. Never weaken an assertion, and treat a browser error
  in a passing test as a failure.
- **A test's own helpers need names the game does not use.** `window.walk = …` replaces the game's `function walk`, and
  the game then calls the test (Unohdetut v69): end them with the version, `walk69`.
- **A test's spy must have heard something.** `window.pill = …` does not replace a top-level
  `const pill`, so the list stayed empty and `all(…)` over it passed (Myrskysaari v13). Assert the
  list is not empty, or listen on the canvas (`cx.roundRect`).
- **Split a big version into files** once it passes about 2000 lines (#161): `index.html` plus a
  few plain `.js` files in the same folder, each one part of the game (world, screens, sound),
  loaded with classic `<script src>` tags. A file you can read whole is one you can change safely.
- **Traps when a playing bot measures a rule** (Lumikola v4). A bot spreads its work, so also script the one thing a
  person repeats, the same push at the same place 15 times: there the new rule never fired. And one round is luck, its
  time moving by a third: compare tools or levels over four or more seeds.
  Check the extremes after every step too, not at the end of the round: heaps of 10 m came and went unseen.
- **Follow the game's own arrow in a test** (Halkosavotta v1, #1087): walk straight along it from a grid of starting
  spots to each place. A straight arrow led into the rack and the sawhorse, where the player stayed stuck; the tests that put the player beside each job never saw it.
- **Play it yourself before you hand it over**, a whole round and a second one, in both
  orientations. Fix what feels wrong even if no test says so.

### Having Astra watch a film of the game

GPT-6.3 Astra can watch and hear a recording and find faults we have stopped seeing. One command films any game's newest version with its sound and asks (it spends the owner's Codex quota):

    python3 scripts/playtest.py film <slug>          # film it, then look at the .jpg it names: did the script really play?
    python3 scripts/playtest.py film <slug> --ask    # film it and ask; report.md has the answers
    python3 scripts/playtest.py ask phone.mp4 --game <slug>   # a film you already have, such as a phone recording of a real player

Queue a run that asks with `agentdeck job submit`: a background command dies with the chat's session, and Astra's answers with it (#1036).

Without a play script it presses start and wanders about, which shows looks but hardly the game. Write `scripts/plays/<slug>.py` for a real round, a function for each scene (Kameleontti's is the example); the script's docstring lists what it can do. Nobody on such a film plays like a person: for ease of use and excitement, a recording of a real player tells more.

When the owner attaches a recording of their own play to the chat (the deck takes 100 MB a file):

1. Copy it at once to `/var/mnt/ssd/tmp/playtest/<slug>/` with a name that ends in `.mp4`: the deck deletes the attachment after a day.
2. Look through it yourself first. Cut out messages, notifications and players' names, and the time before and after the game (`ffmpeg -ss <from> -to <to> -i in.mp4 out.mp4`): the film goes to OpenAI. Something to cut in the middle: save the parts before and after it as films of their own, with different names, and give them all to one `ask`. Do not join them: Astra would take the jump for the game's fault. A minute is plenty: each 15 s is a run of its own on the owner's quota.
3. `ask` it, with the owner's own questions as `--question` and the version they played in `--facts`. Without a `.txt` beside the film Astra is told that a person plays.
4. Answer in the chat with what you checked against the film and the code, not with the whole report.

The owner need not record anything by hand: every game served with `scripts/serve_prototype.py` records itself, with sound, from the first tap (3 minutes at most) or from its button, and the film lands in `/var/mnt/ssd/tmp/playtest/<slug>/`. When the owner asks for it, go on from step 2: words on the page are in the film, players' names in a room too. Its menus and words are redrawn, without shadows or CSS animations, so take no finding about those from it; what the game draws on a canvas is the real picture.

Astra answers in runs that do not see each other: everything odd in each 15 s, its own ideas with no topics given, and a stand on each area (looks, level design, ease of use, clarity, smoothness, feel, excitement, sound). Add your own with `--question`, and what it cannot see (who plays, what is settled) with `--facts`. If you write a prompt of your own:

- **Ask an open question first, in a run of its own:** "Step through every frame in order and tell me everything that looks odd, wrong, distracting or pointless, scenery and screen edges included. No limit on the number of findings." No list of topics, no word limit, no "top five", no hint of what you suspect.
- **Give it short clips at full rate (10 to 20 s), ordinary walking included.** At one frame a second it cannot see things pop, flatten or flicker.
- **Ask about design, ranking or a comparison of versions in another run**, with the facts it cannot see (who plays, what is settled, what the player script does). Argue back once; its first list is not the plan.
- **Say what the film cannot show**: that a script plays, where your own cuts are, what is off without a network. Kameleontti's first run (#1036) blamed the game for a cut, and for a missing sound only the script had skipped; told so, the next run did not. A play script presses the game's own buttons, or their sound and effect are not on the film.
- Check its claims against the code and the film before you file them (sounds most of all: it named five of six test sounds right), and send no names, accounts or player feedback.

Unohdetut has a film script of its own, with its scenes and a whole chapter: `python3 scripts/unohdetut_film.py <version> [walk elk wolves ice talk …]` films to `/var/mnt/ssd/tmp/unohdetut-film/`, `whole` plays the first chapter, `--stills 5.9,6` saves single pictures. Give its films to `playtest.py ask`.

Why: for Unohdetut v39 to v43 every prompt named its topics and limited the answer, and walking was seen at one frame a second in the last one. Trees that flattened and branches that popped up at the screen edges went unmentioned until the owner saw them. The open question found both at once.

## Phone gotchas

What only showed on a real phone, never in the headless tests. When you hit a new one, add a line
here in the same pull request (AGENTS.md says so), naming the version that taught it.

- An `AudioWorkletProcessor` whose `process` is not a method of the class is refused by Chrome 130, with the error swallowed:
  Taival v8 (#1112) was silent on the Huawei and fine on this host. More in [sound.md](agents/sound.md).
- A page in a frame that loads the next page fires `visibilitychange` hidden on its way out, and anything held there goes with it, so what a finger holds through a change belongs on the page around the frame. With the first finger on that page, Chromium sends the frame pointer events but no touch events, so read pointers (room page, #394).
- Full screen asked for inside a frame fills the screen with that frame alone, over everything on the page around it: Ottelu v7's events in a room hid the room bar and the 🎤, so `back.js` passes such a request on to the room page (#394).
- **Not `100dvh`.** Yöajo v1 (#181), seen on Eero's Android phone: in the installed app, which
  opens full screen, the bottom of the game was under the screen's edge until the system bars were
  swiped in and out. The likely cause, not proven (a test phone did not show it), is `100dvh`
  keeping the height from before full screen. Fill the screen with a fixed box (`position:fixed;
  top:0; bottom:0`) and compare its `getBoundingClientRect()` with the size you drew for every
  frame (`fitCheck()` in Yöajo v2's `ui.js`); listen to `fullscreenchange` too.
- **Old phones do not know `dvh`** (#686, Moukarinheitto v16 on a Redmi Note 5 with Chrome 101):
  Chrome before 108 drops `height:100dvh` as unknown, and the canvas shrank to a 2:1 box in the top
  quarter of the screen. `back.js` now rewrites `dvh`, `svh` and `lvh` lengths in the page's own
  `<style>` elements on such a browser to shares of `innerHeight` (plain `vh` there counts the URL
  bar too) and fires a `resize`; a unit set from a script or a `.css` file is not covered, so a new
  game still fills the screen with a fixed box.
- **A prototype the phone never updates.** Yöajo v4's prototype (#181): `sw.js` served the played
  version folder from its cache, so Eero saw no edit and could not clear it on the phone. Serve a
  prototype with `scripts/serve_prototype.py` ([agents/local.md](agents/local.md)).
- **The iPhone's silent switch mutes Web Audio** (#381, reported by Eero; the same as stemmanauhat-cf#100): Safari treats a page's Web Audio as ringer sound. `back.js` sets `navigator.audioSession.type = 'playback'` (iOS 17 and later) for every game, so a game needs nothing; one that records sets `'play-and-record'` first, as `rooms.js` does. The phone also stops the sound on a lock, a call or another app, in a state (`interrupted`) a check for `'suspended'` misses; `back.js` resumes it on the next tap and when the page is back (Piano v10).
- **A held button selects text on an iPhone** (#457, Raketti v2's thrusters): Safari reads only `-webkit-user-select`, so `user-select:none` alone left the page's text selectable on a long press. `back.js` now turns selection and the copy callout off in every game (text fields keep it), so a game needs nothing, and a game's own `user-select:text` cannot turn it back on.
- **A still game must not draw every frame.** Pasianssi v1 (#382) heated the phone: redrawing the whole table 60 times a second with nothing moving took 45–48 % of the test phone's processor, against 29 % on its home screen, and no test or screenshot showed it. A game that waits for the player draws only when something changes (`ask()` in Pasianssi v2), and watches the canvas's size with a `ResizeObserver` instead of a check every frame. An easing that only ever gets nearer (a camera, Puhelinkoppi v9) must land on its target, or it never rests.
- **Something that moves forever keeps a still game awake.** Marjakori's idle hint wobbles for as long as nobody plays, so drawing only on a change would still have drawn 60 times a second. As a page element with a CSS animation (`#hint` in Marjakori v2) it needs no canvas redraw, but the phone still shows a new frame each time: an untouched level took 25 % of the test phone's processor with the hint, 16 % without it (home screen 17 %, canvas hint 41 %).
- **A full-screen gradient is the dearest thing to fill every frame.** Skuutti v4 (#414) stayed at 30 frames a second on the test phone, its graphics process busy, until the sky stopped being filled each frame. Turning parts off, one at a time, on the phone found it (the fence, ramp and rider made no difference). Put what never moves on a canvas of its own under the game's and clear the top one each frame (60 frames a second): copying a finished picture over the whole screen each frame reached only 42. Text is the dearest thing for the processor: write a score strip only when it changes.
- **In three.js every light costs every pixel, however far away it is, and the standard material costs most.** Jään alla v9 (#622) drew 11 frames a second in the sea on the Redmi Note 5 with five far-off lamps (point lights): hiding them gave 27. Keep the lamps on a layer the camera does not see (`layers.set(1)`) and let a fixed number of slot lights copy the nearest lamps in view each frame (a fixed number, so no shader is built again; `lightSlots()` in that version), and draw matte surfaces (rough, not metal) with `MeshLambertMaterial`, which looks the same there: the sea went to 38, the ruins from 15 to 25. Turn parts off one at a time with `scripts/phone_perf.py --after` to find the cost.
- **The screen can change size under a finger.** Meikkaus v1 set its scale to 0 until the next frame, and a move that came first divided
  by it and looped for ever. Ignore touches while there is no scale, and test a change of size in mid-stroke.
- **Draw each pose of a figure once, then copy it.** Lumisota v1 (#1183) draws 56 children on the Huawei at about 46 frames a second
  from small ready pictures, one for each pose (`stamp` in its `kuva2d.js`). The ground and the fog are canvases of their own, moved with CSS.
- **Clip once per picture, not once per dab.** Meikkaus v1 (#1139) cut every dab of a brush to the face's outline and painted at 6
  frames a second on the Huawei; painting freely on its own canvas and cutting that canvas once when it is drawn gave 24. For undo, keep a
  finished copy up to the latest dozen strokes and paint only those again (`Paint.base`).
- **A canvas on the graphics card can vanish while the game is open** (`contextlost`), and what the player drew with it. Meikkaus v1's
  own test lost the make-up in 8 of 8 tries on this host. Keep a canvas that holds the player's work in plain memory
  (`getContext('2d', { willReadFrequently: true })`, as fast on the Huawei) and redraw the visible one on `contextrestored`.
- **Safari makes an `<svg>` with `height: 100%` that is itself a grid item as tall as the whole grid**, not its row
  (Kartalle! v1, #1144): the map ran on under the name panel, and Chromium showed nothing wrong. Put it in a `<div>` that is
  the grid item, with the svg `position: absolute` inside. This host runs Safari's engine only in a container:
  `podman run --network host mcr.microsoft.com/playwright/python:v<X>-noble`, then `pip install playwright==<X>` and `p.webkit`.
- **An iPhone probably saves `toDataURL('image/webp')` as a PNG** ten times the size (not tried on one): save pictures as JPEG.
- **Any picture moving 60 times a second costs a fixed price.** On the test phone Skuutti v5 (#414) cost 30–32 % of the processor at 60 frames a second even with one small canvas and a rectangle, and 19–20 % with nothing changing, whatever the size: drawing less stops helping there, and only fewer frames lower it. Steady 30 cost 28 %.
- **Per-pixel effects at full sharpness sink a mid-range 3D phone.** `lib/grafiikka-1` (#583) took most 3D games on the Redmi Note 5 to 12–24 frames a second (Kaaosrata v12: 17, 60 without it), while this host's GPU and the headless tests kept 60 (#617). The glow cost most, then noise computed per pixel (sky, ground) and even the tone mapping. Measure a 3D change on the phone with `scripts/phone_perf.py` before calling it cheap; `lib/grafiikka-2` steps itself down.
- **Far surfaces flicker through each other (z-fighting) on a phone's 24-bit depth.** Eero saw it in many 3D games (#655): roads and tracks a few centimetres above the ground, with the camera's near distance at 0.05–0.1 m. Use `lib/grafiikka-3`'s reversed depth, a near distance of at least 0.3 m where the camera allows, and `gfx.layer` for anything lying on a surface ([3d-games.md](agents/3d-games.md)).
- **A save started while the page is being left must finish in that one step** (Taival v7, #1111). Compressing,
  encrypting or any other `await` in `pagehide` never came back: v6 lost everything since its last save each time.
  `localStorage` is safe. For IndexedDB write the raw bytes at once, in pieces under 64 kB (Chromium puts a bigger value in a
  file, which a closing page does not finish), all in one transaction, and call `tx.commit()`. Do the slow work after
  that, and on the next opening if the page died first. Number the saves, so an older raw copy never replaces a newer one.
- **One tap opens either full screen or a file picker** (Taival v7, #1111): the first uses up the tap, and `back.js` asks
  for full screen first. While the picker's button shows, set `document.documentElement.requestFullscreen = null`; `delete` it after.
- **A tap lands where the finger is** (Hiihto v5, see "Controls that feel right"): draw for the
  canvas's own box, not `innerWidth × innerHeight`.

## When a change is about feel

When Eero is unsure how something should feel ("prototyyppi:" in the request, as in Trampoliini v3
and Voimistelu v4), build the change in the new version, let him play it on his phone, and tune
it from what he says before marking it ready. Remove any testing buttons first (Voimistelu v5).

A room game message exceeding `MSG_MAX` in `rooms/worker.js` (64 000 characters; 16 000 until #375) is silently discarded by the Worker, and the phone it was for waits for good (Last Signal v15, #375). Send large multiplayer state per recipient, split it into smaller packets, and apply only a complete snapshot. Measure `JSON.stringify` with all fields, including the recipient `to` (Pilkkiminen v5, #345).
