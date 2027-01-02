# 3D games

Read for a game that uses three.js, or a change to `public/lib/three-r*/`.

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

## 3D games (three.js)

- To see how a 3D game plays, film it and have Astra watch: `python3 scripts/playtest.py film <slug> --ask` ([making-games.md](../making-games.md#having-astra-watch-a-film-of-the-game)).
- While the view turns by itself, keep the runner's heading until the thumb moves. Otherwise a held thumb steers the game and makes it too easy.
- Guard every division by a distance moved, and test starting a talk in the middle of a walk: one thrown
  frame freezes the game.
- Test camera and movement with real simultaneous touches (stick held plus jump held). A jump thumb counted as looking froze the camera unnoticed.
- A camera behind a car looks where the car is going, not where its nose points, so a slide shows; cap how fast
  it turns (Ralli v2 `followCar()`, 2.2 rad/s), or a handbrake spin whips the whole picture round. Play a whole
  stage in a test with a pull on the handbrake now and then: that found it, ordinary driving did not. What the
  dashboard told (speed, gear, damage) goes on the screen in that view.
- Metal that bends where it is hit (Ralli v3, `hajoaa.js`): cut the body's big faces into small triangles once (`fine()`), keep
  their first places, and move each corner by a rule of its place alone, so neighbours stay joined. Keep what is broken in the
  physics and only draw it here. A part that flies off is the same group moved to the scene (`scene.attach`): everything that
  poses it each frame must then leave it alone, or a lost wheel goes on spinning on the ground. Loose parts cost pieces to draw:
  40 instead of about 23 took the Huawei from 51 to 46 frames a second, while 35 instanced spectators cost nothing one could measure.
- In a third-person game, stand with your back to a wall, in a corner and under a tree: a camera that only
  comes closer ends up inside the figure or the leaves. Myrskysaari v13 keeps it at least 2.8 m back and
  fades what is between (`see()` in `island.js`: parts of the fused meshes, so nothing extra is drawn
  otherwise). Draw the faded part without lighting (`MeshBasicMaterial`): it can cover the whole screen. Judge the aim from the old spot, so the look does not change what a shot hits.

A game that wants real 3D (a camera, lights, solid shapes) uses three.js from the site's shared
folder (#99), not hand-made projection maths:

```html
<canvas id="c"></canvas>
<script type="module">
import * as THREE from '../../../lib/three-r187/three.module.js';
const c = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
// scene, PerspectiveCamera, lights, meshes; on resize: renderer.setSize(innerWidth, innerHeight, false),
// camera.aspect = innerWidth / innerHeight, camera.updateProjectionMatrix().
renderer.setAnimationLoop(() => renderer.render(scene, camera));
</script>
```

- Use the newest `public/lib/three-r*/` folder. A published library folder never changes
  (`scripts/check_immutable.py` fails a pull request that edits one): a newer three.js goes in a
  new `three-r<N>/` folder, copied unchanged from the npm package's `build/` with its `LICENSE`
  and a `SOURCE` line, in its own pull request. Old games keep the release they were made with.
- Core three.js only. An add-on (a model loader, camera controls) is copied into the game's own
  folder as one file, with its import of `three` changed to the relative path above.
- The canvas fills the screen as a fixed box (rule 4, not `100dvh`) with `touch-action: none`; size
  the renderer from the canvas's own size (`clientWidth`, `clientHeight`). Wrap `new THREE.WebGLRenderer` in `try` and show a Finnish message when the phone
  cannot draw 3D.
- The phone downloads the library (about 420 KB compressed) the first time it opens a 3D game,
  and `sw.js` keeps it for offline play. `scripts/build.py` refuses a version that loads a
  `lib/` file that is not there.
- Turning an existing 2D game into 3D (Hiihto v7, #103): keep its classic `<script>`, so its
  functions stay global for its tests and for the inline scripts after it, and load three.js with
  `import('../../../lib/three-r187/three.module.js').then(m => …)`. Put the WebGL canvas under the
  game's own canvas (`pointer-events:none` on it) and keep drawing the menus and HUD on the 2D one,
  cleared each frame. Vertex colours are linear: fill them from `new THREE.Color('#hex')`.
- A surface made of noise (clouds, hills): work out its height and its slope in the vertex shader, not per pixel. Tähtipaja v12's
  clouds of Jupiter went from 39 to 52 frames a second on the Huawei, and looked softer (#1143).
- A world with real momentum drifts: one star of a pair taken away sends the rest off for good. Decide what is too far to draw from
  what the camera looks at, never from (0, 0, 0), and move the whole world back to the middle now and then. Tähtipaja v12 drew
  nothing but names and sky after some hundred years (#1143).
- A cheap phone is short of pixels, not of shapes: on a 2017 Huawei P8 lite, shadows and the pixel
  ratio decided the frame rate, a thousand instanced spruces hardly did. Measure the first seconds of
  play and step the pixel ratio down, then the shadows off (`tune()` in Hiihto v7).
  Shapes count too once a forest is made of round leaves: in Halkosavotta v1 (#1087), leaving out the
  instanced trees outside the picture (an `InstancedMesh` with `frustumCulled = false` draws them all) and
  8 × 5 balls for leaves took 280,000 triangles to 112,000 and the Huawei PRA-LX1 from about 20 to 29 frames a second.
- A slow phone should not sit through every step: Ralli v1's `tune()` went down one step per 90 frames, so the Huawei drove
  its first 12 seconds at 22 frames a second before the shadows went off (59 without). Ralli v2 judges after two seconds and
  goes straight to "no shadows" when it is far behind, with a soft dark patch under the car instead.
- A camera that comes down beside the work ends up inside leaves. Look at that view for a couple of dozen trees of every
  kind and direction, not one: in Halkosavotta v1 a neighbour's crown filled the picture, and every spruce's
  own low branches hid the sawing.
- Where the player walks with the eye, a spruce is solid out to its branches, not only its trunk: in Luontokuvaaja v1 (#1138)
  walking into one filled the picture with green for seconds.
- A phone or a busy card can take the WebGL picture away mid-game; three.js brings it back by itself. Until then
  `renderer.getContext().isContextLost()` is true: stop the clock and keep no picture drawn meanwhile, as it is black
  (Luontokuvaaja v1, #1138). `WEBGL_lose_context` tries it in a test.
- One failed start of the 3D picture is not a phone that cannot draw (Kirkkis v17, #1175: an iPhone that had just opened other 3D
  games). Load the page anew once by itself, as a browser remembers a module that failed to load and a second `import()` fails
  too; then show the reason in words, so a player's screenshot tells it, and a button (`restart3d()`, `fail()`).
- `gfx.layer()` changes the material it is given. Road markings need a material of their own: in Taksikuski v1 (#1166) the
  markings shared one with the traffic lights, and every lamp disappeared into its box.
- `tests/fixtures/three-demo.html` is a complete small example (a lit, spinning cube), and
  `tests/test_lib_three.py` shows how to check a 3D game draws (headless Chromium has WebGL).
- Rooms joined by doors that do not fit in one space (an endless corridor, a box bigger inside): Mahdoton talo v1 (#1165)
  gives each room its own coordinates and draws what is behind a door through the stencil buffer
  (`draw3d.js`, `world.js`'s `through`). Skip doors lying on the plane one looks in through, or it recurses for ever. Cut
  what stands before the door with `discard` only in the rooms behind doors: in every material it took the Huawei from
  44 to 33 frames a second at pixel ratio 2. Such a game leaves `lib/grafiikka-3` out, as its passes would run per room.
  Test it by stepping through every door and comparing the picture just before and after: that found a shut hatch.
- Upright at 360 wide one sees only about 45 degrees across: a sign or door on a side wall is not seen from the way in. Put
  what the player must read over the far door, and look from each room's first step at 360 × 640 (Mahdoton talo v1).
- Thin flat blades (grass, feathers) go grey when seen from behind: give every blade both faces and normals that point
  up, so they take the ground's light. A figure put together from parts is looked at in every pose, one picture per pose on
  one sheet: legs came loose from a dancing bird and antlers floated in Luontokuvaaja v1 (#1138), and only the sheet showed it.

## Nicer graphics and sharp depth (lib/grafiikka-3)

`public/lib/grafiikka-3/grafiikka.js` (#655) is `grafiikka-2` (#617) plus sharp depth (below). It makes a 3D game look nicer without costing frames. Eero
chose the look for `grafiikka-1` (#583): Neutral tone mapping, a gradient sky with a sun glow and
drifting clouds, rim light on edges, a slightly richer colour grade, a faint texture on surfaces that
face up, glow round bright lights, and softer shadows; no vignette. On a Redmi Note 5 `grafiikka-1`
took most 3D games to 12–24 frames a second, so Eero had it taken out of every game and redone so the
frame rate does not suffer: each game on `grafiikka-1` moves to `grafiikka-2` in its next version
(only the script path changes). A new 3D game or version uses `grafiikka-3`, and each game on
`grafiikka-2` moves to it in its next version, with the depth steps below.

```html
<script src="../../../lib/grafiikka-3/grafiikka.js"></script>
```

```js
// the renderer asks for reversed depth: new THREE.WebGLRenderer({ canvas, antialias: true, reversedDepthBuffer: true })
// after making renderer and scene; the game keeps calling renderer.render(scene, camera)
V3.gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#5e9ad8' }) : null;
```

- **Quality steps.** The library measures its own scene's frames and steps itself down: 0 everything,
  1 no glow, 2 also no clouds, ground texture or soft shadows, 3 nothing added at all (no sky, the
  game's own tone mapping, three.js's own material shaders). It skips the first second, then judges
  each second: under 27 frames a second goes straight to 3, 27–55 one step down, but a phone held
  at 30 (nine frames in ten 30–37 ms apart, battery saving) keeps its step. It never steps up in a
  session and saves nothing. `gfx.tier()` tells the step, `gfx.tier(n)` sets it, `auto: false`
  turns the stepping off, and a test replaces `gfx.now` (the clock it measures with).
- A game's own `tune()` (pixel ratio, shadows) stays; both only lower the cost. `gfx.bloom(false)`
  still turns the glow off for good.
- Options: `sky`, `zenith` (the colour overhead; null makes a deep blue from the fog colour, or
  keeps the night's hue), `clouds` (0–1), `bloom`, `ground` (0 off, else the texture's scale per
  metre), `softShadows`, `sun` (the direction of the sky's glow; by default toward the first
  directional light), `auto`. `gfx.set({ zenith, clouds, sun })` changes the sky later.
- The sky is drawn only when `scene.background` is a `THREE.Color`; its horizon is the fog colour,
  so give the scene a fog and keep the background equal to it. It is drawn after the solid shapes at
  the far end of the depth range, so it covers only what nothing else does. A game that draws its
  own sky dome either hides it or adds `gfx.cloudDome(radius)`.
- The light changes reach Lambert, Phong, Standard and Toon materials, compiled per step (a material
  with its own `onBeforeCompile` keeps it); Basic materials get no rim light or grade (set
  `toneMapped: false` to keep one exact). Something brighter than white, for example a
  `MeshBasicMaterial` with `color: new THREE.Color(3, 3, 3)`, glows. A phone without float render
  targets gets no glow.
- `softShadows` only softens shadow maps. A game with blob shadows gives the circle a soft edge
  itself: Seittisankari v7 uses a radial-gradient `alphaMap`.
- **Sharp depth (#655).** Eero saw a lot of z-fighting: a road, track or line on the ground flickering
  through it far away. A phone's screen depth buffer is 24-bit, and the smallest gap it tells apart
  grows with the distance squared over the camera's near distance (on this host's GPU a 2 mm gap 200 m
  away fought at near 0.1 m; a phone's may be worse). So every 3D game:
  - makes its renderer with `reversedDepthBuffer: true`. Where the phone has `EXT_clip_control`,
    three.js turns reversed depth on and the library draws the scene into a picture with a 32-bit float
    depth buffer at every step, step 3 too, then copies it to the screen. Without it (the Redmi Note 5's Chrome 101 has none) the game draws as before. A HUD scene
    drawn after with `autoClear` off lands over everything, not depth-tested against the game scene. `gfx.depthInfo()` tells `{ reversed, float, near, far }`.
  - sets `camera.near` to at least 0.3 m, or as near as the camera needs and never under 0.15 m (the
    library warns once in the console below that), with the reason in a comment. Leave `far` alone:
    it hardly matters, and sun discs, hills and stars drawn without fog sit past the fog's end.
  - puts every mesh lying on another surface (road, track, line, blob shadow) through
    `gfx.layer(mesh, rank)` instead of its own `polygonOffset`: drawn after its base, offset toward the
    camera. The library gives the offset in normal-depth form; three.js flips it for reversed depth, so
    never flip it yourself. A colour that could be in the ground's own vertex colours goes there instead:
    no second surface, nothing to fight.
  - Never `gfx.layer` a surface that something thin lies on: rank 3 is pulled about 5 cm toward the camera,
    so Lumikola's paving stones hid 2 cm of snow (#1056, v6). Set such surfaces 1 cm apart instead.
  - Anything placed at the far end by hand (`gl_Position.z = w`) needs both depth modes: with reversed
    depth the far end is 0 (`#ifdef USE_REVERSED_DEPTH_BUFFER`); the library's sky does this.
- `tests/fixtures/grafiikka-3-demo.html` and `tests/test_lib_grafiikka_3.py` show and check every part
  and step, and the depth in both modes (`?rev=0`, `?zf=`). Kaaosrata v13 was the first game on
  `grafiikka-2`.

## Measuring on the phone

Headless tests and this host's GPU keep 60 frames a second where a mid-range phone draws 12. For a
3D change, measure on the Huawei PRA-LX1 (USB, adb; a mid-range phone, Mali-T830) before calling it cheap:

    uv run --script scripts/phone_perf.py -s 8NH7N17715002647 https://pelit.vilpponen.fi/games/<slug>/v<N>/

`adb devices` lists what is plugged in. The figures in these docs marked Redmi Note 5 (`49c5e473`)
come from the earlier test phone, which was not connected on 2026-12-24: do not compare a Huawei
figure with them. Measure from a plain `python3 -m http.server`: the prototype server's own
screen recorder took Tähtipaja v1 from 59 to 16 frames a second on this phone. On the same phone, run the same scene in both versions. Pass the URLs in
one command in old, new, new, old order to try both orders without queuing twice.
The exit code is 0 only when every URL was measured.

Measure as soon as the drawing works, not at the end, in both orders and with enough rounds to see past
the variation. Never quote a load time from a desktop that was slowed down on purpose.

After about ten runs in half an hour the phone caps its own processor and every game measures a third of its
real rate (Kotipuuhat v2: 30, then 11; #1087). Put a known game in the same command, and let the phone rest when that one is slow too.

It opens the game in a new Chrome tab (the owner's tabs stay), taps the middle twice, and prints
the median and worst frames per second, the share of frames over 50 ms, the pixel sizes, and the
library's glow and step. `--gfx '{"bloom":false}'` forces library options (`{"off":true}` hides the
library: the game's own cost), `--after "<js>"` runs code first, `--swap
lib/grafiikka-1/grafiikka.js=public/lib/grafiikka-2/grafiikka.js` tries an unpublished file on the live
game, and a local build is reached with `adb reverse tcp:8000 tcp:8000` (again before each run: it was gone after one). Many games draw their scene
behind the menu, so a menu measurement is a drawing cost, not a round. Runs of the same setting vary by
about ±5 frames a second.

Mirrors that work (Taksikuski v2, #1166): a camera at the mirror's place looks back and draws the town into a small
picture (320 × 201), its `uv` turned left to right; `shadowMap.autoUpdate` is off meanwhile. Draw one mirror a frame, only
those in sight, and one in every third frame on a slow phone: the Huawei went from about 30 to 45 frames a second.
From a seat, look down and up too: a cab with no floor and roofs with no underside let the street and sky show through.
On an upright phone the view is about 40 degrees wide, so test that each mirror can be seen whole and clear of the meters.

A crowd of dolls drawn with `InstancedMesh` still costs every triangle of every doll, in the shadow,
in a mirror and off screen too. Kanttori (#1089) went from 18 to 46 frames a second on the Huawei
by giving eyes, noses and hands 6 × 4 balls, drawing its mirror every third frame there, and setting
`count` down when only the first doll is in sight.

Runs queue per phone (#632): a second run prints `waiting for phone <serial>` and starts once the
phone is free, not in arrival order (`--wait`, default 30 min). Each run has a time limit
(`--timeout`, by default its waits plus a minute per URL) and every DevTools call one too, so a
stuck run ends and frees the phone; the next run closes any tab and forward it left. Screenshots
are named `<path>-<serial>-<time>.png`.

## Outfits in a 3D game

Every 3D game shares one outfit choice and one set (#568, Eero's choice); the newest
`public/lib/asut3d-<N>/asut3d.js` builds the outfit's 3D pieces. To dress a player:

1. Load `<script src="../../../outfits.js" data-game="<slug>" data-share="3d"></script>` and
   `<script src="../../../lib/asut3d-1/asut3d.js"></script>` before the game's own scripts.
2. `let outfit = AiPelitAsut3d.setup({ default: '<id>', button: '<menu button or its box>',
   change(o) { outfit = o; /* rebuild the player */ } })`. It returns the worn outfit, puts the
   default first, and wires (or, given a box, makes) the "👕 Asu" button. The cards show the
   shared front figure, the same in every 3D game. `change` also runs when the page comes back
   into view wearing another outfit (picked in another 3D game meanwhile).
3. A game with no body of its own takes `AiPelitAsut3d.figure(THREE, outfit)`: a 1.8-tall person,
   feet at y 0, facing +z, with the joints in `userData.joints`. A game with its own body takes
   `head(THREE, o)` (radius 1, facing +z: every costume's head, the hero mask, a face with hair or
   a beanie), `cape(THREE, o, { w, h })` and `torso(THREE, o, { w, h, d, round })` (ribs, a stripe);
   each of the last two is null when the outfit has none.
4. Rebuild the player when `outfit.id` changes. In a room, send the id with the player and build
   friends from `AiPelitOutfits.get(id)`; their name colours stay the game's own.

`tests/fixtures/asut3d-demo.html` is the smallest whole use, Seittisankari v6 the model with its
own body joints (`figure()`), Pulkkamäki v8 the model with its own body (`head()`, `cape()`), Vuoristorata v9 a seated rider (`figure()` with bent legs) and
first-person sleeves in the outfit's colours,
Hiihto v14 a rig posed each frame and pooled between skiers (`head()`, `cape()`, `torso()`, the
outfit id sent with each skier in a room).
A fix to the library is the next folder (rule 1).

A test whose game loads `lib/three` is marked `alone` even when its phones draw 2D, unless the
file sets a `games` marker (`tests/conftest.py`); check the marking before the first queued run.
