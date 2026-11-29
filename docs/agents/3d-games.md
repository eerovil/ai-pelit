# 3D games

Read for a game that uses three.js, or a change to `public/lib/three-r*/`.

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

## 3D games (three.js)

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
- A cheap phone is short of pixels, not of shapes: on a 2017 Huawei P8 lite, shadows and the pixel
  ratio decided the frame rate, a thousand instanced spruces hardly did. Measure the first seconds of
  play and step the pixel ratio down, then the shadows off (`tune()` in Hiihto v7).
- `tests/fixtures/three-demo.html` is a complete small example (a lit, spinning cube), and
  `tests/test_lib_three.py` shows how to check a 3D game draws (headless Chromium has WebGL).

## Nicer graphics (lib/grafiikka-1)

`public/lib/grafiikka-1/grafiikka.js` (#583) makes a 3D game look nicer at little cost. Eero
chose what it does: Neutral tone mapping, a gradient sky with a sun glow and drifting clouds, rim
light on edges, a slightly richer colour grade, a faint texture on surfaces that face up, glow
round bright lights, and softer shadows. He dropped the vignette (darker corners). Yöajo v20 and
Hiihto v15 were the first games to use it; each other 3D game takes it in its own next version.

```html
<script src="../../../lib/grafiikka-1/grafiikka.js"></script>
```

```js
// after making renderer and scene; the game keeps calling renderer.render(scene, camera)
V3.gfx = window.AiPelitGrafiikka ? AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#5e9ad8' }) : null;
```

- Options: `sky`, `zenith` (the colour overhead; null makes a deep blue from the fog colour, or
  keeps the night's hue), `clouds` (0–1), `bloom`, `ground` (0 off, else the texture's scale per
  metre), `softShadows`, `sun` (the direction of the sky's glow; by default toward the first
  directional light, so a game whose drawn sun is elsewhere passes it, as Hiihto does).
  `gfx.set({ zenith, clouds, sun })` changes the sky later (Hiihto's grey day).
- The sky is drawn only when `scene.background` is a `THREE.Color`; its horizon is the fog colour,
  so give the scene a fog and keep the background equal to it. A game that draws its own sky dome
  either hides it (Hiihto keeps its dome only for the sun disc) or adds `gfx.cloudDome(radius)`.
  Lentokone v3 does both: the shared sky by day, and at dusk its own sunset dome with a cloud dome
  in it and `scene.background = null` (the shared sky has no orange horizon).
- The light changes reach Lambert, Phong, Standard and Toon materials; Basic materials (lamps,
  signs) get no rim light or grade, but the tone mapping still softens their colours a little
  (set `toneMapped: false` to keep one exact). Something brighter than white, for example a
  `MeshBasicMaterial` with `color: new THREE.Color(3, 3, 3)`, glows.
- A phone without float render targets gets no glow: in an 8-bit buffer it would clip the picture
  at white before the tone mapping.
- The glow is the one part with a real cost: the scene is drawn into a full-size buffer, blurred at
  a quarter of the size, and drawn to the screen once more. In `tune()`, skip the first seconds
  (they build its shaders, Hiihto v15's `V3.warm`) and turn it off before stepping the pixel ratio down: `else if (V3.gfx && V3.gfx.bloom())
  V3.gfx.bloom(false);`. On this host's GPU both pilots kept about 60 fps with it on.
- `tests/fixtures/grafiikka-demo.html` and `tests/test_lib_grafiikka.py` show and check every part.
- `softShadows` widens a shadow map's `radius`, which only `PCFShadowMap` (three's default) uses; r187
  has no `PCFSoftShadowMap` (it warns and falls back), so a game that set it sets `PCFShadowMap` (Kaaosrata v12).
- `softShadows` only softens shadow maps. A game with blob shadows instead (a dark circle under
  each figure) gives the circle a soft edge itself: Seittisankari v7 uses a radial-gradient `alphaMap`.
- A big glowing surface in one strong colour (Lattia on laavaa's lava, an `emissive` of almost pure
  red at intensity 1.25) burns out to a pale pink haze under the tone mapping and the glow. Light
  it in its texture's own colours (`emissive: '#ffffff'` with the `emissiveMap`) and dimmer, so
  only its brightest spots pass white and glow (Lattia on laavaa v5, #590).
- three r187 has no `PCFSoftShadowMap` (it warns and uses `PCFShadowMap`); ask for `PCFShadowMap`,
  which the library softens.
- A game with indoor rooms keeps the sky out of sight there: `gfx.set({ zenith: <the background
  colour, darker>, clouds: 0 })` indoors, the real sky outside (Lattia on laavaa v5's `skyFor()`).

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
