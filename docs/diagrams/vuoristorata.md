# Vuoristorata: speed-limit driving

Vuoristorata v6 restores the manual speed-management game from versions 1–4. The player holds
Vauhti or Jarru, reads minimum and maximum speed signs, and tries to finish quickly without
derailing. Version 5 remains history with its automatic hands-up scoring and saved point results.
Version 7 (#480) draws the friends' trains gliding between the spots their phones send, from `lib/sulava-1`
(see [sulava-liike.md](sulava-liike.md)); the game itself is as in v6.

```mermaid
flowchart TD
  A[Valikko: taso, paras aika, Aja!] --> B[Siemenestä rakennetaan rata, nopeusrajat ja energiat]
  B --> C[Lähtölaskenta 3, 2, 1]
  C --> D[Pelaaja pitää Vauhtia tai Jarrua]
  D --> E[HUD näyttää nopeuden ja seuraavan minimi- tai maksimirajan]
  E --> F{Pysyykö juna voimarajojen sisällä?}
  F -- Kyllä --> G{Maalissa?}
  G -- Ei --> D
  F -- Ei --> H[Juna suistuu ja kello käy]
  H --> I[Paluu viimeiseen turvalliseen kohtaan]
  I --> D
  G -- Kyllä --> J[Aika, tähdet ja ennätys]
  J --> K[Tallennus, seuraava taso ja nopeimman ajan tuloslista]
  K --> L[Uudestaan, Seuraava taso tai Valikkoon]
  D --> M[Hiljaiset äänet, vauhdin FOV ja varoitustärinä]
  A --> N[Pelaa kavereiden kanssa: isäntä valitsee tason]
  N --> O[Jokainen ajaa samaa rataa omilla ohjaimillaan]
  O --> P[HUD näyttää kilpailijoiden järjestyksen]
  P --> Q{Kaikki maalissa tai 40 s ensimmäisestä?}
  Q -- Ei --> O
  Q -- Kyllä --> R[Nopein aika voittaa]
  R --> S[Takaisin huoneeseen]
  O --> T[Poissa olevan junaa ajaa tietokone]
  T --> O
  class A,C,D,E,L,M blue
  class F,G,Q amber
  class B,I teal
  class H rose
  class J,K green
  class N,O,P,R,S,T violet
```

## Colours

- **blue**: what the player sees, hears and does
- **amber**: checks that decide safety, finishing or room progress
- **teal**: how the generated track and recovery work
- **rose**: a derailment that costs time but does not end the round
- **green**: results, saved progress and records
- **violet**: the race with friends

## Boxes

- **Valikko: taso, paras aika, Aja!**: `games/vuoristorata/v10/index.html` and `menuText()` in `ride.js` show the selected unlocked level, its fastest saved time and stars. Existing `taso`, `valittu`, `ajat` and `tahdet` saves remain compatible.
- **Siemenestä rakennetaan rata, nopeusrajat ja energiat**: `levelPlan()`, `buildTrack()`, `zones()` and `makeLevel()` restore the v4 course calculation, signs, boost-energy pickups and computer benchmark while retaining the same seeded tracks.
- **Pelaaja pitää Vauhtia tai Jarrua**: two large hold controls feed `readInput()` and `rideStep()`. Pointer-up, pointer-cancel and lost capture always release their control; simultaneous touches remain supported.
- **HUD näyttää nopeuden ja seuraavan minimi- tai maksimirajan**: `hud()` shows km/h, the next sign and its distance. The speed turns red when it is wrong near the warned section.
- **Pysyykö juna voimarajojen sisällä?**: `rideStep()` compares the track's speed-dependent vertical and sideways forces with `LIFT_OFF` and `SIDE_MAX`, allowing the existing grace time before derailment.
- **Juna suistuu ja kello käy**: `crash()` identifies too much speed at a crest or curve, or too little speed in a loop. The crash animation and quiet collision feedback return, and the race clock continues during recovery.
- **Paluu viimeiseen turvalliseen kohtaan**: `rideStep()` records `car.check` outside danger zones and `respawn()` returns there after 1.6 seconds with rolling speed and at least half boost energy.
- **Aika, tähdet ja ennätys**: `finishRide()` compares elapsed time with the computer benchmark, awards one to three stars, and shows the fastest saved time. Finishing unlocks the next level.
- **Tallennus, seuraava taso ja nopeimman ajan tuloslista**: v6 to v8 record `ajat`, reuse `tahdet`, and submit seconds to low-is-better `taso-N` boards. Version 5 `pisteet` and `elamys-N` results remain stored as history and are never reinterpreted as times.
- **Hiljaiset äänet, vauhdin FOV ja varoitustärinä**: the current quiet `aanet-5` integration keeps rolling, chain, drop, brake, pickup, collision, start and finish feedback. Speed still controls camera field of view; warning shake returns near a force limit.
- **Pelaa kavereiden kanssa: isäntä valitsee tason**: `public/rooms.js` remains the room entry and the host still chooses the level.
- **Jokainen ajaa samaa rataa omilla ohjaimillaan**: `netStart()`, `netTick()` and room snapshots restore v4-style position, speed and finish-time synchronization while each connected phone drives locally. From v7 the rules keep each other train's newest spot heard (no longer carried on at its speed between messages), and the 3D loop in `index.html` draws it at `drawnS()`, a moment back on its `lib/sulava-1` track; `p` and `s` carry the sender's clock as `st` (`stamp()`: in a long frame ridden in 50 ms steps, the moment of the step that sent it), and the host sends a friend's row on with the friend's own stamp as its [12]. The clock (`netClock()`) stands still while the room is paused (`RM.paused`), as the race does, so a train is drawn standing in a pause; spots heard during it wait in `k.held` and go on when it ends (`heldOn()`), each no sooner than its stamp plus the lag before the pause (`k.lag`). From v8 the clock goes on 1 ms past where it stood when a pause ends, so the track (which eases in spots only once its clock has moved on) glides to the spots heard in the pause rather than drawing them at once.
- **HUD näyttää kilpailijoiden järjestyksen**: unfinished racers are ordered by distance and finished racers by time, using the compact room HUD.
- **Poissa olevan junaa ajaa tietokone**: while connected, each phone owns and advances its own crash clock; the host records it for takeover but does not echo it back into live play. After continue-without, `botStep()` safely drives that member from the accepted position. The room snapshot carries an active derailment and its remaining 1.6-second penalty, applied once on reload or hand-back, so recovery cannot be skipped or restarted; returning still creates no second result.
- **Nopein aika voittaa**: room results sort by finish time; unfinished racers show no time. The round ends when everyone finishes or 40 seconds after the first finish.
