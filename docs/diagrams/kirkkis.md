# Kirkkis: one round of kirkonrotta, piilosta or hippa

How one round of Kirkkis plays (v4, #67). The player either hides or seeks; the other four are
computer players, or friends' phones. Everyone, the computer players too, sees only their own
field of view, and walls, trees and bushes block it. A seen hider is named only when the seeker
reaches the base first and calls "Ainon nimet!"; a hider who reaches the base first calls "Omat
nimet!" and is saved, and once someone has been named that frees everyone: "Kaikki pelastettu!".
Versions 1–3 called these "Kirkkis Aino!" and "Kirkkis minä!", had no "Kaikki pelastettu!", and
seeking took 100 s. v6 (#109) adds three more maps to pick from (the yard of v1–v5 is the first),
and running is heard: steps 👣 show through walls, and the computer seeker goes to look. v7 (#137)
adds two more games, plain hide and seek (Piilosta) and tag (Hippa), a sprint, two-thumb steering
(left walks, right looks), sight with no length (only walls stop it; a seeker names someone from
10 m), a wider view and blurry side vision. v8 (#219) plays recorded sounds from the shared library
`lib/aanet-2/` instead of beeps; the play is v7's.

v9 (#337) loads `aanet-4`, which plays the loudest sounds (the winning tune) quieter; nothing else changed.

v10 (#370) takes up to eight phones in a room (five before): `hostStart()` casts every phone in the
round (`MOST`), each with its own colour (`COLORS`, eight), and computer players still fill a round up
to five (`FILL`). The HUD's row of players fits eight, and on a phone on its side in a room the HUD
sits beside the back chip, clear of the 🎤 chip `rooms.js` puts right of the middle.

v11 (#355) loads `aanet-5`, where the sounds Eero still found too loud are swapped for softer ones he picked by ear, or play quieter (the winning and losing tunes); nothing else changed.

v12 (#480) draws the other phones' players gliding, a moment back, between the spots their messages brought (`lib/sulava-1`, `sulava-liike.md`): `kme`, `kr` and `ks` carry the sender's clock (`s`), the host forwards a friend's spot with the friend's own stamp (the seventh of each `stateOf()` row), and each person has a track (`tr`). The host's rules still use the newest spot; only its screen draws the smoothed one (`frame()`). v11 drew a friend on the host at each new spot as it came, and chased the newest spot on a guest. When the round itself moves or stops someone ("Kaikki pelastettu!" sends the seeker to the base; Hippa freezes the one tagged), every phone starts that person's track again from the spot the round gives (`restart()` in `show()`), so they are drawn there from the next frame.

v15 (#973) shows the same round in 3D, from behind one's own player, with the shared three.js and
graphics (`lib/three-r187`, `lib/grafiikka-3`). The rules, the computer players, the maps, the room
messages and the saves are v14's and stay in `index.html`; `draw3d.js` (`G3D`) only draws what they say.
The left thumb walks relative to the view and the right thumb turns it. Everyone is drawn where they
stand and only the yard hides them, so the camera may show someone round a corner (Eero's choice); just
someone deep in a bush is left out. A name shows for those the player's eyes or the camera find
(`cameraSees()`). Spotting, naming and the computer players still go by `canSee()`.
The soft shape for someone moving at the side of the eye is no longer drawn, as in 3D it looked like a stray
light; the computer players still notice such movement (`glimpses()`). What each person
in sight sees is a fan on the ground (the seeker's is red). The camera comes closer in front of a wall, and bushes and the base post go see-through
between it and the player. While the 3D loads the phone says so and nobody walks; if it cannot start or is
lost, a round alone pauses, and a tap goes back to the menu.

v17 (#1175): a 3D picture that fails to start loads the page anew once by itself (`restart3d()`), then shows the reason and a button.

v16 (#988) lets friends watch a solo round and play from the next one (`watch.js`). The player's phone sends
what its screen shows, not the round: a hider behind a wall, outside the picture or deep in a bush has no place
in the message (`pictured()`), nor has anyone while the player counts with eyes shut, and steps heard outside
the picture send only their direction. The watcher's phone runs no rules; it draws those figures with the same
`draw()` and the camera as far back as the player's. The private room beside a solo round is no round with
friends: ask `inRound()` and `hosting()`, never `R.inRoom` or `R.isHost`, before room messages or room rules.

```mermaid
flowchart TD
  L0[Valitse leikki: Kirkkis, Piilosta tai Hippa] --> K0
  K0[Valitse kenttä: Piha, Koulu, Metsä tai Kirkko] --> A
  A[Valitse: Piiloudu tai Etsi] --> B[Etsijä laskee pesällä silmät kiinni, muut piiloutuvat]
  B --> C[Etsintä alkaa: jokainen näkee vain oman näkökenttänsä]
  C --> D{Näkeekö etsijä piiloutujan?}
  D -- Ei --> E[Etsijä kiertää piilopaikkoja ja katsoo ympärilleen]
  E --> D
  C --> V[Ohjaus kahdella peukalolla: vasen kävelee, oikea katsoo; pitkä työntö spurttaa ⚡]
  C --> W{Liikkuuko joku sivunäössä tai kaukana?}
  W -- Kyllä --> X[Tietokone-etsijä menee katsomaan]
  X --> D
  C --> S{Juokseeko joku lähellä näkymättömissä?}
  S -- Kyllä --> T[Askeleet 👣 kuuluvat; tietokone-etsijä menee katsomaan]
  T --> D
  D -- Kyllä --> F[Nähty! Kilpajuoksu pesään]
  F --> G{Kumpi ehtii pesään ensin?}
  G -- Etsijä --> H[Ainon nimet! Piiloutuja nimetty]
  G -- Piiloutuja --> P{Onko joku jo nimetty?}
  P -- Ei --> I[Omat nimet! Pelastui]
  P -- Kyllä --> Q[Kaikki pelastettu! Kaikki piiloutuvat uudestaan, etsintäkello jatkuu]
  Q --> B
  C --> J[Piiloutuja kurkistaa ja hiipii pesää kohti]
  J --> K{Vahtiiko etsijä pesää?}
  K -- Kyllä --> L[Takaisin piiloon]
  K -- Ei --> P
  L --> C
  H --> M{Onko kaikki nimetty tai pelastunut, tai aika loppu?}
  I --> M
  M -- Ei --> C
  M -- Kyllä --> N[Tulos ja tilasto puhelimeen; ensimmäinen nimetty etsii seuraavaksi]
  N --> A
  B -. Piilosta .-> PA{Näkeekö etsijä piiloutujan alle 6 m:n päästä?}
  PA -- Kyllä --> PB[Löysin Ainon! Ei pesää eikä kilpajuoksua]
  PA -- Ei --> PC[Piiloutuja hiipii hiljaa uuteen piiloon]
  PB --> PD[120 s: piilossa pysyneet selvisivät; ensimmäinen löydetty etsii]
  PD --> N
  B -. Hippa .-> HA[Hippa laskee 3 s, muut pakenevat]
  HA --> HB{Koskeeko hippa jotakuta?}
  HB -- Kyllä --> HC[Tämä on hippa, laskee 1,5 s; ei takaisinhippaa 3 s]
  HC --> HB
  HB -- Aika loppui, 90 s --> HD[Joka on hippa, hävisi ja on hippa seuraavaksi]
  HD --> N
  class L0,K0,A,N blue
  class D,G,K,M,P,S,W,PA,HB amber
  class B,C,E,V,HA violet
  class F,J,L,T,X,PC,HC teal
  class I,Q,PD green
  class H,PB,HD rose
```

## Colours

- **blue**: the menu, where a round starts and ends
- **amber**: a check that decides the path
- **violet**: counting and searching, with each player's own field of view
- **teal**: a hider on the move: racing, peeking or going back
- **green**: a hider saved, or everyone freed
- **rose**: a hider named (caught)

## Boxes

- **Valitse leikki: Kirkkis, Piilosta tai Hippa**: `games/kirkkis/v17/index.html` `MODES` (v7, #137): each game's count, time, button words and help; `mode` is the game in play. Alone the menu's buttons pick it (`pickMode()`, saved in `ai-pelit:kirkkis:moodi`); with friends the host picks it under the player list (`roomControls()`), and `kr`/`kfin` carry it (`mode`). Picking another game clears the last round's result and who goes next (`pickMode()`). Each game keeps its own tally: `tilasto` (Kirkkis, as in v1–v6), `tilasto-piilosta`, `tilasto-hippa`. Only Kirkkis has a base to reach: its ring and the arrow to it are drawn only there (`baseGame()`); the post stands in every game.
- **Ohjaus kahdella peukalolla: vasen kävelee, oikea katsoo; pitkä työntö spurttaa ⚡**: v7 `movePlayer()` and the pointer handlers: a finger on the left half is the walking stick (`joy`), on the right half the eyes (`eye`); with no eye finger one looks the way one walks. Pushing past `PUSH` (84 px, the dashed ring) sprints: `SPRINT` 1.5× for `BREATH` 3 s, back in `REST` 5 s (`breathe()`, a bar under the player). Computer players sprint when racing, chasing or fleeing (`steer(…, fast)`). Picked by Eero from three tried in a prototype. The camera shows 17 × 27 m and leads the eyes by nearly half the screen (`draw()`).
- **Liikkuuko joku sivunäössä tai kaukana?**: `glimpses()` (v7): within `WIDE` 200° but outside the sharp 110° view, in the open and moving faster than `STIR` 1 m/s. Sight has no length since v7 (`RANGE` 60 m, was 10): only walls and things stop it, but the seeker tells who someone is only from `KNOW` 10 m in Kirkkis (`FIND` 6 m in Piilosta); a seeking player sees ❔ over a hider farther off (`unknown()`). The fog is half clear in the side vision, and the sharp view fades to half clear beyond `KNOW` (a radial gradient in `draw()`). The camera glides at a frame-rate-independent pace and jumps only on a new round, map or screen size (`camSnap`).
- **Tietokone-etsijä menee katsomaan**: v7–v14 also drew a soft grey shape with no colour or name, gone in v15 (#973); `seekerBot()` goes to look when it is someone running within `KNOW` (as it does for steps it hears; someone sneaking goes unnoticed), and a Hippa runner flees it (`runnerBot()`).
- **Näkeekö etsijä piiloutujan alle 6 m:n päästä?**: `rulesHide()`: `canSee()` within `FIND` (6 m); farther off it is only a shape. The computer seeker walks up to someone it sees farther off (`seekerBot()`): someone moving at once, someone keeping still only within `KNOW` and after `NOTICE` (1.5 s) in its sight.
- **Löysin Ainon! Ei pesää eikä kilpajuoksua**: the `found` event in `show()`; the found one waits by the base.
- **Piiloutuja hiipii hiljaa uuteen piiloon**: `hideBot()`: a computer hider that sees the seeker within 12 m goes to a place farther away that the seeker cannot see: dashing if the seeker looks its way, else creeping slower than the eye notices from afar.
- **120 s: piilossa pysyneet selvisivät; ensimmäinen löydetty etsii**: `timeUp()` and `end()`.
- **Hippa laskee 3 s, muut pakenevat**: `MODES.hippa.count`; `runnerBot()` wanders between hiding places and runs from "it" when it sees, hears or glimpses it close.
- **Koskeeko hippa jotakuta?**: `rulesTag()`: closer than `TAG` (two bodies and 0.2 m); `itBot()` chases the nearest one it sees.
- **Tämä on hippa, laskee 1,5 s; ei takaisinhippaa 3 s**: `setIt()`, the `tag` event (`FREEZE`, `NO_BACK`); `ks` carries who is it (`sk`) to the other phones.
- **Joka on hippa, hävisi ja on hippa seuraavaksi**: `end()` with `mode === 'hippa'`.
- **Valitse kenttä: Piha, Koulu, Metsä tai Kirkko**: `games/kirkkis/v17/index.html` `MAPS` (size, base, solid things, bushes and the drawing under them per map) and `loadMap()`, which rebuilds the walking grid (`blocked`) and the hiding places (`SPOTS`). Alone the menu's tiles pick it (`pickSolo()`, saved in `ai-pelit:kirkkis:kentta`, the yard when nothing is saved); with friends the host picks it under the room's player list (`roomControls()`), and the round's `kr` and `kfin` carry it (`map`), so every phone loads the same one in `castFrom()`.
- **Valitse: Piiloudu tai Etsi**: `newRound()` (v4 onwards); the button for the role the rules give next is outlined.
- **Etsijä laskee pesällä silmät kiinni, muut piiloutuvat**: `setupRound()`; `COUNT` is 10 s; the counting seeker sees nothing (`seesPoint()`), and a seeking player sees a dark screen. Computer hiders walk to their own place in `SPOTS`: spots out of sight of the base, or inside a bush.
- **Etsintä alkaa: jokainen näkee vain oman näkökenttänsä**: starts with the `ready` event, "Valmis tai ei, täältä tullaan!" (sound `valinta` since v8); `canSee()`: 110° wide, cut by solid things (`castRay()`); 10 m long in v1–v6, with no length of its own since v7 (`RANGE` 60 m), where 10 m is instead how close a Kirkkis seeker must be to tell who it is (`KNOW`), anyone within 1.3 m whatever way one looks, and someone in a bush only from 2.4 m. The player's own view is cut out of the fog (`viewPoly()`); the seeker's view is drawn red when the player can see the seeker.
- **Etsijä kiertää piilopaikkoja ja katsoo ympärilleen**: `seekerBot()` walks A* paths (`findPath()`) to hiding places it has not looked at in 30 s, nearer ones first, and turns a full circle at each. A bush counts as looked at only from 2.4 m (`spotChecked()`), as close as someone in it is seen.
- **Juokseeko joku lähellä näkymättömissä?**: `hears()` (v6): faster than `LOUD` (2.6 m/s, a long drag or a computer player running) within `HEAR` (7 m), when it cannot be seen, walls or not. The seeker hears the hiders still out; a hider still out hears the seeker. Sneaking with a short drag is quiet.
- **Askeleet 👣 kuuluvat; tietokone-etsijä menee katsomaan**: `listen()` drops a footprint every 0.3 s where this phone's player hears someone (`prints`, drawn over the fog, fading in a second, with a step on grass: `sfx.step()` plays `ruoho` since v8, a beep before); on a guest phone it works from the positions and speeds the host sends. `seekerBot()` sets its goal to where it heard a hider and looks around there.
- **Nähty! Kilpajuoksu pesään**: `spot()` (sound `onnistui` since v8, as `found` in Piilosta); a seen computer hider runs for the base, and a computer seeker runs back to it.
- **Kumpi ehtii pesään ensin?**: `rules()`: within 1.4 m of the base. A hider counts only after first going 5 m away from it.
- **Ainon nimet! Piiloutuja nimetty**: the `kirk` event in `show()` (sound `tappio` since v8, as a Hippa tag): the seeker calls every hider seen, "Ainon nimet, Eetun nimet!" (the genitive from `gen()`); on the named player's phone "Sinut nimettiin!", and the HUD says "Nimetty".
- **Onko joku jo nimetty?**: `rules()`: a hider at the base when any hider is `caught` calls `allSaved()` instead of being saved.
- **Omat nimet! Pelastui**: the `save` event in `show()` (sound `onnistui`, a little higher, since v8).
- **Kaikki pelastettu! Kaikki piiloutuvat uudestaan, etsintäkello jatkuu**: `allSaved()` (sound `voitto` since v8, `sfx.all()`): every hider, the saved and the named too, is hiding again and must again go 5 m from the base; the seeker is put back at the base to count `COUNT` again; the computer hiders pick new places (`pickSpots()`) and the seeker forgets where it looked. The seek clock is kept in `seekLeft`, keeps running through the count (shown in the HUD), and `startSeek()` goes on from it; if it runs out during the count, `timeUp()` saves everyone out. The first one named is forgotten. With friends the host sends the `all` event and `sl`; each phone shows it from its own side, and a seeker's phone moves its own player to the base.
- **Piiloutuja kurkistaa ja hiipii pesää kohti**: `hiderBot()`: runs when it sees the seeker far from the base and looking away, or saw it go far in the last 6 s; when brave enough it creeps toward the base, and runs once the base is in sight and the seeker is not.
- **Vahtiiko etsijä pesää?**: a computer hider that sees the seeker within 6 m of the base goes back to its place and waits, so guarding the base does not win.
- **Onko kaikki nimetty tai pelastunut, tai aika loppu?**: `SEEK_TIME` is 200 s (100 s before v4); whoever is still out when it ends is saved (`timeUp()`).
- **Tulos ja tilasto puhelimeen; ensimmäinen nimetty etsii seuraavaksi**: `end()` saves rounds, times saved, times named and hiders named in `ai-pelit:kirkkis:tilasto` (the keys keep v1's words: `kirkattiin`, `kirkkasit`, shown as "nimesit"); `nextSeeker` is the first one caught, or the same seeker when nobody was.
