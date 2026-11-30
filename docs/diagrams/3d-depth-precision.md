# 3D depth precision (z-fighting fix)

How a 3D game decides which of two close surfaces is in front, after the fix planned in
eerovil/ai-pelit#655. The shared library `lib/grafiikka-3` draws the scene into an offscreen picture
with a float depth buffer and reversed depth when the phone can, and falls back to the normal
screen depth buffer otherwise. Each game sets a sane near distance and marks the surfaces laid on
another one as layers.

```mermaid
flowchart TD
  A[Game makes renderer with reversedDepthBuffer: true] --> B{Phone has EXT_clip_control?}
  B -- Yes --> C[gfx draws scene into offscreen picture with float depth]
  B -- No --> D[Normal 24-bit depth on the screen]
  C --> E{Graphics step 3?}
  E -- Yes --> D
  E -- No --> F[Near-perfect depth at every distance]
  D --> G[Precision from near distance: game's near at least 0.3 m]
  G --> H[Layered surfaces drawn with gfx.layer order and offset]
  F --> H
  H --> I[Picture copied to screen with glow and colour grade]
  subgraph Rollout
    R1[PR 1: lib/grafiikka-3 plus its pixel test] --> R2[Hiihto and Yoajo next versions in this Work]
    R2 --> R3[13 other 3D games: one Work each, next version takes grafiikka-3]
  end
  class A,G,H amber
  class B,E violet
  class C,F,I teal
  class D rose
  class R1,R2,R3 blue
```

## Colours

- **amber**: what each game sets itself
- **violet**: a check the library makes on the phone
- **teal**: the library's float-depth path
- **rose**: the fallback, today's depth buffer
- **blue**: the order of the rollout

## Boxes

- **Game makes renderer with reversedDepthBuffer: true**: a three.js r187 renderer option; it can only be set when the renderer is created, so each game's next version adds it.
- **Phone has EXT_clip_control?**: three.js turns reversed depth on only when the browser has this WebGL extension; otherwise it quietly keeps normal depth.
- **gfx draws scene into offscreen picture with float depth**: grafiikka-3 already draws into an offscreen picture for the glow at step 0; it gives that picture a 32-bit float depth buffer and uses it at steps 0–2. Reversed depth only helps with a float depth buffer, which the screen itself never has.
- **Graphics step 3?**: the slowest step drops the offscreen picture and draws straight to the screen, so a slow phone does not pay for the full-screen copy (`setTier` in `public/lib/grafiikka-3/grafiikka.js`).
- **Precision from near distance: game's near at least 0.3 m**: on a normal depth buffer the smallest gap it can tell apart grows with distance squared over the near distance; 0.05 m to 0.3 m is six times better.
- **Layered surfaces drawn with gfx.layer order and offset**: a new helper; a road, track, line or blob shadow lying on the ground is drawn after it with a depth offset by its layer rank, instead of each game's own hand-tuned offsets.
