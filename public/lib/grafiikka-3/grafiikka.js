// Nicer graphics for the 3D games, version 3 (#655): grafiikka-2 (#617) plus sharper depth, so two
// surfaces close together (a road or a track on the ground) no longer flicker through each other.
//   depth          - a game that makes its renderer with { reversedDepthBuffer: true } gets reversed
//                    depth where the phone has EXT_clip_control; the scene is then drawn into a picture
//                    with a 32-bit float depth buffer (the screen's own is 24-bit integers, which reversed
//                    depth hardly helps) and copied to the screen. A phone without it draws as before.
//   gfx.layer(m)   - a mesh lying on another surface is drawn after it and pulled toward the camera.
// The rest is grafiikka-2 unchanged:
// grafiikka-2 is the look Eero picked for lib/grafiikka-1 (#583),
// at a price a mid-range phone can pay. On a Redmi Note 5 grafiikka-1 took most 3D games to 12-24
// frames a second; every part cost (the glow most, then the sky and the noise added to every material).
//   tone mapping   - a filmic curve (three.js "Neutral"), so bright parts do not burn out
//   sky            - a gradient from the fog colour at the horizon to a deeper colour overhead,
//                    with a glow where the sun light comes from (only when scene.background is a Color)
//   clouds         - slow clouds drawn into that sky (or a cloud dome a game puts in its own sky)
//   rim light      - the edges of shapes catch the sky light
//   colour grade   - a little more saturation and contrast
//   ground         - soft patches on upward-facing surfaces, so the ground is not flat
//   glow (bloom)   - bright spots glow: the scene is drawn into a buffer, its bright parts blurred
//                    at quarter size and added back
//   soft shadows   - wider shadow edges, with the same number of shadow samples
// What changed from grafiikka-1, each for the frame rate:
//   - the ground and the clouds read two small noise pictures made once at the start, instead of
//     computing noise for every pixel of every frame;
//   - the sky is drawn after the solid shapes, at the far end of the depth range, so only the pixels
//     where sky is seen pay for it (grafiikka-1 drew it first over the whole screen);
//   - the glow is drawn only at step 0, which only a phone with time to spare keeps (its buffer
//     keeps the game's smooth edges, 4 samples when the game asked for antialias);
//   - the lights are looked up every 30 frames, not by walking the whole scene each frame;
//   - quality steps, chosen by the library from the frames it draws (below).
// Steps: 0 everything; 1 no glow; 2 also no clouds, ground or soft shadows; 3 nothing at all: no
// sky, no tone mapping (the float depth picture stays: depth is the fix, not an extra), and the materials compile to three.js's own shaders (on the Redmi even the
// tone mapping and a plain gradient sky still cost Pallorata 7 of its 50 frames a second). The library measures the time between frames of its scene: after the first second (it
// builds the shaders) it judges each further second (at least 4 frames, so a phone at 6 frames a
// second is judged too). A median frame over 37 ms (under 27 a second) goes straight to step 3; one
// of 18-37 ms (27-55 a second) goes one step down, except when nine frames in ten are 30-37 ms
// apart: a phone held at 30 a second for battery saving draws even 33 ms frames however light the
// picture is (Hiihto v9's rule), while a phone that is short of time mixes 17, 33 and 50 ms frames.
// It never steps back up in a session, so the picture does not flicker, and nothing is saved: each
// launch starts at step 0 and finds its step again within about 2 s.
//
//   <script src="../../../lib/grafiikka-3/grafiikka.js"></script>
//   const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, reversedDepthBuffer: true });
//   const gfx = AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#5e9ad8' });
//   gfx.layer(roadMesh);           // anything lying on the ground: a road, a track, a line, a blob shadow
//   gfx.layer(markingMesh, 2);     // a layer on that layer
//
// Options (all optional): sky (true), zenith (a colour overhead; by default a deeper blue, or at
// night the horizon's own hue darker), clouds (0..1, 1), bloom (true), ground (1, its size in world units per metre),
// softShadows (true), sun (a direction to the sun for the sky's glow; by default toward the first
// directional light), auto (true: the quality steps above). The glow needs a float render target:
// without one it stays off. gfx.bloom(on) switches the glow, gfx.bloom() tells whether it is on,
// gfx.tier() tells the step and gfx.tier(n) sets it, gfx.set({ zenith, clouds, sun }) changes the
// sky, gfx.cloudDome(radius) gives a cloud layer for a game that draws its own sky. gfx.now is the
// clock the steps use (a test may replace it). gfx.layer(mesh, rank) marks a layer (above), and
// gfx.depthInfo() tells { reversed, float, near, far } of the last frame drawn. A camera nearer
// than 0.15 m gets one console warning: on a phone without reversed depth the near distance alone
// sets how close two surfaces may be far away. A published folder never changes: a fix is
// lib/grafiikka-4/.
(function () {
  'use strict';
  if (window.AiPelitGrafiikka) return;

  // Small seeded random numbers, so the noise pictures are the same on every phone.
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // One 128 x 128 picture that tiles: red is value noise with 16 cells across (the ground's patches,
  // its mean exactly one half, so the far ground keeps its brightness), green four octaves of it from
  // 8 cells across (the clouds), blue another 16-cell noise (the ground's fine grain).
  const N = 128;
  function noisePicture() {
    const rand = rng(617);
    const lattice = (P) => { const a = new Float32Array(P * P); for (let i = 0; i < a.length; i++) a[i] = rand(); return a; };
    const smooth = (f) => f * f * (3 - 2 * f);
    function value(L, P, x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), sx = smooth(x - xi), sy = smooth(y - yi);
      const g = (i, j) => L[(((j % P) + P) % P) * P + (((i % P) + P) % P)];
      const a = g(xi, yi) + (g(xi + 1, yi) - g(xi, yi)) * sx;
      const b = g(xi, yi + 1) + (g(xi + 1, yi + 1) - g(xi, yi + 1)) * sx;
      return a + (b - a) * sy;
    }
    const r = new Float32Array(N * N), gr = new Float32Array(N * N), bl = new Float32Array(N * N);
    const L16 = lattice(16), Lf = lattice(16), oct = [8, 16, 32, 64].map(lattice);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      r[i] = value(L16, 16, x * 16 / N, y * 16 / N);
      bl[i] = value(Lf, 16, x * 16 / N, y * 16 / N);
      let v = 0, a = 0.5;
      for (let k = 0; k < 4; k++) { const P = 8 << k; v += a * value(oct[k], P, x * P / N, y * P / N); a *= 0.5; }
      gr[i] = v;
    }
    const mean = (arr) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const mr = mean(r), mb = mean(bl);
    const data = new Uint8Array(N * N * 4);
    const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
    for (let i = 0; i < N * N; i++) {
      data[i * 4] = byte(r[i] - mr + 0.5); data[i * 4 + 1] = byte(gr[i]); data[i * 4 + 2] = byte(bl[i] - mb + 0.5); data[i * 4 + 3] = 255;
    }
    return data;
  }

  function setup(THREE, renderer, scene, opts) {
    opts = Object.assign({ sky: true, zenith: null, clouds: 1, bloom: true, ground: 1, softShadows: true, sun: null, auto: true }, opts || {});
    let zenith = opts.zenith != null ? new THREE.Color(opts.zenith) : null;
    let clouds = opts.clouds, sunDir = opts.sun ? new THREE.Vector3().copy(opts.sun).normalize() : null;
    // Without a float target the glow would clip the picture at white before the tone mapping.
    const float = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    let bloomWanted = !!opts.bloom, bloomOn = bloomWanted && float;
    let tier = 0;
    const time = { value: 0 };

    const ownToneMapping = renderer.toneMapping, ownExposure = renderer.toneMappingExposure;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;

    const noiseTex = new THREE.DataTexture(noisePicture(), N, N, THREE.RGBAFormat);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
    noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
    noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;

    // ---- rim light, colour grade and ground, inside the game's materials ----
    const U = {
      gfxRim: { value: 0.35 }, gfxRimColor: { value: new THREE.Color(1, 0.96, 0.88) },
      gfxSat: { value: 1.08 }, gfxCon: { value: 1.06 },
      gfxGround: { value: opts.ground ? 1 : 0 }, gfxGroundScale: { value: opts.ground || 1 }, gfxNoise: { value: noiseTex },
    };
    // Each step compiles its own shader: what a step leaves out is not in the shader at all.
    function upgrade(shader) {
      if (tier >= 3 || shader.fragmentShader.indexOf('#include <opaque_fragment>') < 0) return;
      const ground = tier < 2 && !!opts.ground;
      Object.assign(shader.uniforms, U);
      if (ground) {
        shader.vertexShader = 'varying vec3 vGfxWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 gfxW = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              gfxW = instanceMatrix * gfxW;
            #endif
            vGfxWorld = (modelMatrix * gfxW).xyz;
          }`);
      }
      shader.fragmentShader = `uniform float gfxRim; uniform vec3 gfxRimColor; uniform float gfxSat; uniform float gfxCon;
        ${ground ? 'uniform float gfxGround; uniform float gfxGroundScale; uniform sampler2D gfxNoise; varying vec3 vGfxWorld;' : ''}
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        {
          float gfxUp = inverseTransformDirection(normal, viewMatrix).y;
          ${ground ? `
          // Ground: brighter and darker patches on surfaces facing up, finer ones up close.
          if (gfxGround > 0.0 && gfxUp > 0.75) {
            float gfxDist = length(vViewPosition);
            float up = smoothstep(0.75, 0.95, gfxUp);
            vec2 gp = vGfxWorld.xz * gfxGroundScale / 16.0;
            float g = texture2D(gfxNoise, gp * 0.9).r * 0.55 + texture2D(gfxNoise, gp * 0.13).r * 0.45;
            float fine = gfxDist < 18.0 ? (texture2D(gfxNoise, gp * 4.0).b - 0.5) * (1.0 - smoothstep(4.0, 18.0, gfxDist)) : 0.0;
            outgoingLight *= 1.0 + ((g - 0.5) * 0.22 + fine * 0.10) * up * gfxGround;
          }` : ''}
          // Rim light: edges seen side-on catch the sky; not the ground seen at a low angle.
          float facing = saturate(dot(normal, normalize(vViewPosition)));
          float rim = pow(1.0 - facing, 3.0) * (1.0 - smoothstep(0.55, 0.95, gfxUp));
          outgoingLight += gfxRimColor * rim * gfxRim * (0.35 + diffuseColor.rgb);
          // Colour grade.
          float lum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          outgoingLight = mix(vec3(lum), outgoingLight, gfxSat);
          outgoingLight = max((outgoingLight - 0.18) * gfxCon + 0.18, 0.0);
        }
        #include <opaque_fragment>`);
    }
    // A material with its own onBeforeCompile keeps it and its own cache key.
    function cacheKey() { return this.onBeforeCompile === upgrade ? 'grafiikka-3:' + tier : this.onBeforeCompile.toString(); }
    for (const M of [THREE.MeshLambertMaterial, THREE.MeshPhongMaterial, THREE.MeshStandardMaterial, THREE.MeshToonMaterial]) {
      M.prototype.onBeforeCompile = upgrade;
      M.prototype.customProgramCacheKey = cacheKey;
    }

    // ---- sky and clouds ----
    // The sky sits at the far end of the depth range: drawn after the solid shapes, it fills only the
    // pixels nothing else covers. With reversed depth the far end is 0, not 1 (#655).
    const skyVert = `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); 
      #ifdef USE_REVERSED_DEPTH_BUFFER
        gl_Position.z = gl_Position.w * 0.00001;
      #else
        gl_Position.z = gl_Position.w * 0.99999;
      #endif
    }`;
    const domeVert = `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    const cloudGlsl = `
      uniform float uClouds; uniform float uTime; uniform vec3 uCloudCol; uniform sampler2D uNoise;
      vec2 gfxCloudUv(vec3 d) { return (d.xz / (d.y + 0.25) * 2.2 + vec2(uTime * 0.012, uTime * 0.004)) / 8.0; }
      float gfxCloud(vec3 d) {
        if (uClouds <= 0.0 || d.y <= 0.0) return 0.0;
        return smoothstep(0.45, 0.75, texture2D(uNoise, gfxCloudUv(d)).g) * smoothstep(0.0, 0.05, d.y) * 0.85 * uClouds;
      }
      float gfxCloudShade(vec3 d) { return texture2D(uNoise, gfxCloudUv(d) + 0.044).g; }`;
    const cloudUniforms = () => ({ uClouds: { value: clouds }, uTime: time, uCloudCol: { value: new THREE.Color(1, 1, 1) }, uNoise: { value: noiseTex } });
    const skyMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() },
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) },
      }, cloudUniforms()),
      defines: {},
      vertexShader: skyVert,
      fragmentShader: `uniform vec3 uHor; uniform vec3 uZen; uniform vec3 uSun; uniform vec3 uSunCol; varying vec3 vDir;
        ${cloudGlsl}
        void main() {
          vec3 d = normalize(vDir); float h = d.y;
          vec3 c = h > 0.0 ? mix(uHor, uZen, pow(smoothstep(0.0, 1.0, h), 0.55)) : uHor * (1.0 + h * 0.25);
          float s = max(dot(d, uSun), 0.0);
          c += uSunCol * (pow(s, 600.0) * 3.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
          #ifndef GFX_NO_CLOUDS
            float cl = gfxCloud(d);
            if (cl > 0.0) c = mix(c, uCloudCol * (0.85 + 0.25 * gfxCloudShade(d)), cl);
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
    sky.name = 'grafiikka-sky'; sky.frustumCulled = false; sky.renderOrder = 1e9;
    sky.raycast = () => {};
    const domes = [];

    // A cloud layer for a game with a sky of its own: put it inside that sky, before the hills.
    function cloudDome(radius) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.ShaderMaterial({
        uniforms: cloudUniforms(), vertexShader: domeVert, defines: {},
        fragmentShader: `varying vec3 vDir; ${cloudGlsl}
          void main() {
            #ifdef GFX_NO_CLOUDS
              discard;
            #else
              vec3 d = normalize(vDir); float cl = gfxCloud(d);
              if (cl <= 0.0) discard;   // clear sky: no second lookup
              gl_FragColor = vec4(uCloudCol * (0.85 + 0.25 * gfxCloudShade(d)), cl);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            #endif
          }`,
        side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      }));
      m.name = 'grafiikka-clouds'; m.renderOrder = -1.5; m.frustumCulled = false; m.raycast = () => {};
      m.visible = tier < 2;
      domes.push(m);
      return m;
    }

    const hsl = {}, white = new THREE.Color(1, 1, 1), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    function cloudColour(u, horizon) {
      horizon.getHSL(hsl);
      u.uClouds.value = clouds;
      u.uCloudCol.value.copy(horizon).lerp(white, hsl.l < 0.15 ? 0.04 : 0.6);
    }
    // Lights, looked up every 30 frames per scene (a game adds its sun once; walking the scene each
    // frame cost the CPU on a phone).
    const lights = new WeakMap();
    function findLights(sc) {
      let l = lights.get(sc);
      if (l && l.age++ < 30) return l;
      l = { age: 0, sun: null, shadowed: [] };
      sc.traverseVisible(o => {
        if (!l.sun && o.isDirectionalLight) l.sun = o;
        if (o.isLight && o.shadow) l.shadowed.push(o);
      });
      lights.set(sc, l);
      return l;
    }
    function frame(sc, camera) {
      time.value = performance.now() / 1000;
      const l = findLights(sc), sun = l.sun;
      const soft = opts.softShadows && tier < 2;
      for (const o of l.shadowed) {
        if (o.userData.gfxRadius === undefined) o.userData.gfxRadius = o.shadow.radius;
        o.shadow.radius = soft ? Math.max(o.userData.gfxRadius, 3) : o.userData.gfxRadius;
      }
      const bg = sc.background, horizon = sc.fog ? sc.fog.color : bg && bg.isColor ? bg : null;
      for (const d of domes) { d.material.uniforms.uClouds.value = clouds; if (horizon) cloudColour(d.material.uniforms, horizon); }
      if (!opts.sky || tier >= 3 || !(bg && bg.isColor) || !camera.isPerspectiveCamera) { if (sky.parent) sky.parent.remove(sky); return; }
      if (sky.parent !== sc) sc.add(sky);
      const u = skyMat.uniforms;
      u.uHor.value.copy(horizon);
      cloudColour(u, horizon);
      if (zenith) u.uZen.value.copy(zenith);
      else u.uZen.value.setHSL(hsl.l < 0.15 ? hsl.h : 0.6, hsl.l < 0.15 ? hsl.s : Math.max(hsl.s, 0.6), hsl.l * 0.45);
      if (sun || sunDir) {
        if (sunDir) u.uSun.value.copy(sunDir);
        else {
          tmpA.setFromMatrixPosition(sun.matrixWorld); tmpB.setFromMatrixPosition(sun.target.matrixWorld);
          u.uSun.value.subVectors(tmpA, tmpB).normalize();
        }
        // A drawn sun with no directional light glows white.
        if (sun) u.uSunCol.value.copy(sun.color); else u.uSunCol.value.setRGB(1, 1, 1);
        u.uSunCol.value.multiplyScalar(hsl.l < 0.15 ? 0.15 : 1);
      } else u.uSunCol.value.setRGB(0, 0, 0);
      sky.position.copy(camera.getWorldPosition(tmpA));
      // Anywhere between the near and the far plane: its depth is set to the far end in the shader.
      sky.scale.setScalar((camera.near + camera.far) * 0.5);
      sky.updateMatrixWorld();
    }
    const scenes = new Set();
    function add(sc) {
      if (scenes.has(sc)) return;
      scenes.add(sc);
      const own = sc.onBeforeRender;
      sc.onBeforeRender = function (r, s, camera) {
        own.apply(this, arguments);
        if (r === renderer && camera) frame(this, camera);
      };
    }
    add(scene);

    // ---- quality steps ----
    function setTier(n) {
      n = Math.max(0, Math.min(3, n | 0));
      if (n === tier) return tier;
      tier = n;
      bloomOn = tier === 0 && bloomWanted && float;
      if (!bloomOn && !deep()) freeTargets();
      const def = (m, name, on) => { if ((name in m.defines) !== on) { if (on) m.defines[name] = ''; else delete m.defines[name]; m.needsUpdate = true; } };
      def(skyMat, 'GFX_NO_CLOUDS', tier >= 2);
      // three.js builds the materials again itself when the tone mapping changes.
      renderer.toneMapping = tier >= 3 ? ownToneMapping : THREE.NeutralToneMapping;
      renderer.toneMappingExposure = tier >= 3 ? ownExposure : 1;
      for (const d of domes) { def(d.material, 'GFX_NO_CLOUDS', tier >= 2); d.visible = tier < 2; }
      // The materials in the scenes compile again, once, to this step's shader.
      for (const sc of scenes) sc.traverse(o => {
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) if (m.onBeforeCompile === upgrade) m.needsUpdate = true;
      });
      return tier;
    }
    let last = 0, first = 0, winStart = 0, win = [], longs = 0;
    function judge() {
      if (!opts.auto || tier >= 3) return;
      const t = api.now(), dt = last ? t - last : 0;
      last = t;
      // A clock that went back (a test or a game swapped gfx.now) starts the judging again.
      if (dt < 0) { first = winStart = longs = 0; win = []; return; }
      if (!(dt > 0)) return;   // the first frame
      // One gap over half a second is a hidden page or a paused game; four in a row are a phone
      // drawing under two frames a second.
      if (dt > 500) { if (++longs >= 4) setTier(3); return; }
      longs = 0;
      if (!first) first = t;
      if (t - first < 1000) return;   // the shaders are being built
      if (!winStart) winStart = t;
      win.push(dt);
      if (t - winStart < 1000 || win.length < 4) return;
      const m = win.slice().sort((a, b) => a - b)[win.length >> 1];
      const held = win.filter(d => d >= 30 && d <= 37).length >= win.length * 0.9;
      win = []; winStart = 0;
      if (m > 37) setTier(3);
      else if (m > 18 && !(m > 30 && held)) setTier(tier + 1);
    }

    // ---- glow ----
    const orig = renderer.render;
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    quad.frustumCulled = false; quadScene.add(quad);
    const qv = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const pass = (frag, uniforms, toneMapped) => new THREE.ShaderMaterial({ uniforms, vertexShader: qv, fragmentShader: frag, toneMapped: !!toneMapped, depthTest: false, depthWrite: false });
    // Bright parts, four taps each, into a quarter-size buffer.
    const bright = pass(`uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
      vec3 b(vec2 o) { vec3 c = texture2D(tex, vUv + o * px).rgb; return c * smoothstep(0.82, 1.25, max(c.r, max(c.g, c.b))); }
      void main() { gl_FragColor = vec4((b(vec2(-1.0, -1.0)) + b(vec2(1.0, -1.0)) + b(vec2(-1.0, 1.0)) + b(vec2(1.0, 1.0))) * 0.25, 1.0); }`,
      { tex: { value: null }, px: { value: new THREE.Vector2() } });
    const blur = pass(`uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tex, vUv).rgb * 0.227;
        c += (texture2D(tex, vUv + dir * 1.385).rgb + texture2D(tex, vUv - dir * 1.385).rgb) * 0.316;
        c += (texture2D(tex, vUv + dir * 3.231).rgb + texture2D(tex, vUv - dir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0);
      }`, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
    const comp = pass(`uniform sampler2D tex; uniform sampler2D glow; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(tex, vUv).rgb + texture2D(glow, vUv).rgb * 0.9, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { tex: { value: null }, glow: { value: null } }, true);
    // A plain copy for the float-depth path when the glow is off: the same tone mapping as comp.
    const copy = pass(`uniform sampler2D tex; varying vec2 vUv;
      void main() {
        gl_FragColor = vec4(texture2D(tex, vUv).rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { tex: { value: null } }, true);
    // Reversed depth is on when the game asked for it and the phone has EXT_clip_control (three.js
    // decides, and the sky and gfx.layer follow it). It pays off only with a float depth buffer, which
    // only a render target has, so it is kept at every step, step 3 too (#655 D9: a phone that steps
    // down must not get its flicker back). A phone without a float colour target (the picture would
    // band) draws straight to the screen with reversed depth in its 24-bit buffer: about as sharp as
    // normal depth there, no worse.
    const reversed = !!renderer.capabilities.reversedDepthBuffer;
    let deepOk = reversed && float, deepNow = false;
    const deep = () => deepOk;
    let rtMain = null, rtA = null, rtB = null, busy = false, deepTarget = false;
    // The game's own smooth edges, kept in the glow's picture; only a phone fast enough for step 0 draws it.
    const msaa = (renderer.getContext().getContextAttributes() || {}).antialias ? 4 : 0;
    const size = new THREE.Vector2();
    const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
    function freeTargets() { if (rtMain) { rtMain.dispose(); rtA.dispose(); rtB.dispose(); rtMain = rtA = rtB = null; } }
    function targets() {
      renderer.getDrawingBufferSize(size);
      if (rtMain && rtMain.width === size.x && rtMain.height === size.y && deepTarget === deep()) return;
      freeTargets();
      deepTarget = deep();
      checked = false;
      // The depth texture only names the depth buffer's format: with resolveDepthBuffer off three.js
      // makes a 32-bit float depth renderbuffer and never reads it back.
      rtMain = new THREE.WebGLRenderTarget(size.x, size.y, deepTarget
        ? { type, samples: msaa, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.FloatType), resolveDepthBuffer: false }
        : { type, samples: msaa });
      const w = Math.max(1, size.x >> 2), h = Math.max(1, size.y >> 2);
      rtA = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
      rtB = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
    }
    const depth = { near: 0, far: 0 };
    function draw(material, target) { quad.material = material; renderer.setRenderTarget(target); orig.call(renderer, quadScene, quadCam); }
    // Only a game scene drawn to the screen, clearing it, goes through the picture; anything drawn
    // after it on top (a HUD scene with autoClear off) is drawn straight to the screen. When the
    // picture is used, the screen has none of the game scene's depth, so such an overlay is drawn
    // over everything, as a HUD should be; a game that needs a second pass depth-tested against the
    // first draws both into one scene instead.
    let checked = false;
    // Whether the float depth target works on this phone: checked each time a new one is made, the
    // first time it is bound; a failure turns the float path off for the session.
    function deepWorks() {
      if (checked || !deepTarget) return true;
      checked = true;
      const gl = renderer.getContext();
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return true;
      deepOk = false;
      return false;
    }
    let warned = false;
    renderer.render = function (sc, camera) {
      if (sc === scene && !busy && this.getRenderTarget() === null) judge();
      const ours = !busy && scenes.has(sc) && this.getRenderTarget() === null && this.autoClear && !this.xr.isPresenting;
      if (ours && camera) {
        depth.near = camera.near; depth.far = camera.far;
        if (!warned && camera.isPerspectiveCamera && camera.near < 0.15) {
          warned = true;
          console.warn('grafiikka-3: camera.near ' + camera.near + ' < 0.15: far surfaces may flicker on phones without reversed depth');
        }
      }
      if (ours) this.getDrawingBufferSize(size);
      // A hidden canvas (zero size) cannot be checked or drawn into: straight to the screen.
      if (!ours || !(bloomOn || deep()) || !size.x || !size.y) { if (ours) deepNow = false; return orig.call(this, sc, camera); }
      busy = true;
      try {
        targets();
        this.setRenderTarget(rtMain);
        if (!deepWorks()) { this.setRenderTarget(null); freeTargets(); deepNow = false; busy = false; return this.render(sc, camera); }
        deepNow = deepTarget;
        orig.call(this, sc, camera);
        if (!bloomOn) { copy.uniforms.tex.value = rtMain.texture; draw(copy, null); return; }
        bright.uniforms.tex.value = rtMain.texture; bright.uniforms.px.value.set(1.5 / size.x, 1.5 / size.y);
        draw(bright, rtA);
        for (let i = 1; i <= 2; i++) {
          blur.uniforms.tex.value = rtA.texture; blur.uniforms.dir.value.set(i / rtA.width, 0); draw(blur, rtB);
          blur.uniforms.tex.value = rtB.texture; blur.uniforms.dir.value.set(0, i / rtA.height); draw(blur, rtA);
        }
        comp.uniforms.tex.value = rtMain.texture; comp.uniforms.glow.value = rtA.texture;
        draw(comp, null);
      } finally {
        busy = false;
        this.setRenderTarget(null);
      }
    };

    const api = {
      add,
      cloudDome,
      sky,
      now: () => performance.now(),
      tier(n) { return n === undefined ? tier : setTier(n); },
      bloom(on) {
        if (on === undefined) return bloomOn;
        bloomWanted = !!on;
        bloomOn = bloomWanted && float && tier === 0;
        if (!bloomOn && !deep()) freeTargets();
        return bloomOn;
      },
      // A mesh (or every object in a group) lying on another surface: drawn after it (renderOrder at
      // least rank) and pulled toward the camera by a depth offset growing with rank. The offset is
      // always given in normal-depth form, negative: three.js flips its sign itself when depth is
      // reversed (three-r187 WebGLState.setPolygonOffset). WebGL offsets only triangles, so a
      // THREE.Line or Points gets only the draw order: paint a line as a thin mesh. The material is
      // changed in place, so the game keeps its own handle to it (a colour it sets later still
      // shows): give a layer a material of its own, never the ground's. One already marked with
      // another rank is copied first.
      layer(obj, rank) {
        rank = rank === undefined ? 1 : rank;
        obj.traverse(o => {
          if (!o.material) return;
          o.renderOrder = Math.max(o.renderOrder, rank);
          const one = (m) => {
            if (m.userData.gfxLayer !== undefined && m.userData.gfxLayer !== rank) m = m.clone();
            m.userData.gfxLayer = rank;
            m.polygonOffset = true; m.polygonOffsetFactor = -rank; m.polygonOffsetUnits = -4 * rank;
            return m;
          };
          o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
        });
        return obj;
      },
      depthInfo() { return { reversed, float: deepNow, near: depth.near, far: depth.far }; },
      set(o) {
        if (o.zenith !== undefined) zenith = o.zenith == null ? null : new THREE.Color(o.zenith);
        if (o.clouds !== undefined) clouds = o.clouds;
        if (o.sun !== undefined) sunDir = o.sun ? new THREE.Vector3().copy(o.sun).normalize() : null;
      },
    };
    return api;
  }

  window.AiPelitGrafiikka = { setup, version: 3 };
})();
