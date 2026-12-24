# Sound effects

Read when a game plays recorded sounds, or for a change to `public/lib/aanet-*/`.

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

## Sound effects

Recorded sounds (#205) are a shared library like three.js: the newest `public/lib/aanet-<N>/`
(now `aanet-5/`, 68 sounds), short mono MP3s with `aanet.js` beside them. A version loads it with
a classic `<script src="../../../lib/aanet-5/aanet.js"></script>` before its own script, names the sounds
it uses once (`AiPelitAanet.load(['askel', 'hiekka'])`, so the phone downloads only those) and
plays them by name: `AiPelitAanet.play('hiekka', { vol, rate, delay })`. The names and what each
sound is are listed at the top of `aanet.js`. Sound starts only after the first tap, and `play()`
returns false when nothing played (not loaded yet, offline on the very first open, muted), so a
game may fall back to its own Web Audio beep: `S.play('hiekka') || tone(…)`. Pituushyppy v7 is the
model. A sound that goes on (an engine, wind, wheels rolling; marked LOOP in the list) is
`const m = AiPelitAanet.loop('moottori', { vol })`, then `m.set({ rate, vol })` each frame to
follow the speed, and `m.stop()` when the round ends; it starts by itself once sound is on. Sound
sleeps while the page is hidden.
No crowd noise and no loud sounds (#337, Eero's choice): `aanet-4` has no applause, crowd or cheer,
and plays its loudest files (a whistle, tyres, the winning tune...) quieter by itself (`LOUD` in
`aanet.js`). A field event passes `cheerSound` to `AiPelitKisa.meet`, so "📣 Kannusta" is a quiet
blip and not `kisa.js`'s "jee!" (Pituushyppy v12). Eero then picked by ear (#355) softer files for
the 17 sounds he still found too loud (the select blip, the success chime, the whoosh, the whistles,
the horn...), which `aanet-5` has under the same names, and halved the win and losing tunes; the
cheer plays the chime at 0.08 (Pituushyppy v14). A new sound is about as soft as these.

- Only CC0 downloads (no credit owed, the repository is public), each named with its source in the
  folder's `SOURCE`; Kenney.nl's packs and CC0-only pages on OpenGameArt.org have most of what a
  game needs. Keep a file under about 60 KB (`tests/test_lib_aanet.py` checks it).
- The folder never changes once published (`scripts/check_immutable.py`): a new or better sound
  goes in the next `aanet-<N+1>/`, a copy of the folder with the new files, used by the next
  versions. A game's own tunes (Piano's notes) stay its own.
- `sw.js` keeps the files after their first use, so the game sounds the same offline.
- The player's game volume (#336) is in the menu `back.js`'s "‹ Pelit" chip opens, one setting for every
  game: it puts a gain between each audio context and the speaker by patching `AudioNode`'s
  `connect`. So connect nothing to `ctx.destination` before `back.js` has run (make the context
  and its nodes on the first tap, as every game does); a game needs no volume control of its own.
  The friends' voice in a room is not touched.

## Generated effects and instrumental themes (#736)

The [owner's rollout decision](https://github.com/eerovil/ai-pelit/issues/736#issuecomment-8022270467)
allows up to three groups at a time. Before pushing assets, the agent for each group
listens to each effect and a full decoded music loop, checks the loop seam and
volume, and records file sizes. Check available quota before and after generation.
Do not ask the owner to listen or approve each release. Run the required tests and
submit the pull request for review. The Work Controller handles the merge.

Use Sound for original effects and instrumental tracks. Record the source, generation date
and edits in each folder's `SOURCE`. These files have no automatic CC0 grant. Keep them
separate from downloaded effects. No crowd or loud sounds. Level the final MP3s.
Keep effects under 60 kB. A shared theme
may be larger (the 30-second mono winter track is 241 kB at 64 kb/s).

Pilkkiminen v8 loads `lib/musiikki-1/soitin.js` before `back.js`, with `data-theme="talvi"`
and `data-effect="kaira"`. This player loads only those two files after a gesture and
adds a persistent music switch to the master volume menu. Call
`window.AiPelitTausta?.effect()` at the event and keep the existing sound as fallback
when it returns false or the script is missing. New audio needs new versioned folders.
Reuse the existing theme URL across games so the phone caches the recording once.

### Check the mix at the speaker gain (#786)

Measure decoded RMS after applying the player's track gain at default master volume.
In Unohdetut v14 the adventure track at 0.22 reached −46.8 dBFS against a normal
hit at −30.6. The owner could barely hear music. In v16 the same recording at
0.76 reaches −36.0, and the three new tracks at 0.30 reach −35.9. Compare each
loop with the game's frequent effects on a phone. A fixed multiplier gives very
different results for different recordings. Keep ambience below the music and
check the music switch during a transition.

### Adding a chapter to Unohdetut (#794)

Give each Land region a quiet local accent in soundscape.js and each new foe a call
and pitch. Check idle, wake, windup, attack, impact and fall against the actual foe
states, including projectiles and bosses. Keep existing terrain beds and theme gains.
Register short local recordings in music.js, musical marks under the music switch.
Use confirmed personal progress for rewards and seed silently on reconnect. Check
the new routes by ear, including overlapping attacks, with music on and off.
Measure the additional cold download and keep provenance and sizes in SOURCE.
