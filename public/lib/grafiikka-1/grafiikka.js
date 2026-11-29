// Nicer graphics for the 3D games (#583), shared by every 3D game that opts in. Eero picked these
// eight in a prototype, as cheap on the phone as they could be:
//   tone mapping   - a filmic curve (three.js "Neutral"), so bright parts do not burn out
//   sky            - a gradient from the fog colour at the horizon to a deeper colour overhead,
//                    with a glow where the sun light comes from (only when scene.background is a Color)
//   clouds         - slow clouds drawn into that sky (or a cloud dome a game puts in its own sky)
//   rim light      - the edges of shapes catch the sky light
//   colour grade   - a little more saturation and contrast
//   ground         - soft noise on upward-facing surfaces, so the ground is not flat
//   glow (bloom)   - bright spots glow: the scene is drawn into a buffer, its bright parts blurred
//                    at quarter size and added back; the only one with a real cost, so a slow phone
//                    turns it off first (gfx.bloom(false) in the game's own tune())
//   soft shadows   - wider shadow edges, with the same number of shadow samples
// The rim light, colour grade and ground run inside the game's own Lambert, Phong, Standard and
// Toon materials (no extra pass): the library adds them to every such material on the page when the
// material's shader is built. A material with its own onBeforeCompile keeps it and gets none.
//
//   <script src="../../../lib/grafiikka-1/grafiikka.js"></script>
//   const gfx = AiPelitGrafiikka.setup(THREE, renderer, scene, { zenith: '#5e9ad8' });
//
// Options (all optional): sky (true), zenith (a colour overhead; by default the horizon's hue made
// deeper blue), clouds (0..1, 1), bloom (true), ground (1, its size in world units per metre),
// softShadows (true), sun (a direction to the sun for the sky's glow; by default toward the first
// directional light). The glow needs a float render target: without one it stays off. gfx.bloom(on) switches the glow, gfx.bloom() tells whether it is on,
// gfx.set({ zenith, clouds, sun }) changes the sky, gfx.cloudDome(radius) gives a cloud layer for a game
// that draws its own sky. A published folder never changes: a fix is lib/grafiikka-2/.
(function () {
  'use strict';
  if (window.AiPelitGrafiikka) return;

  const GLSL_NOISE = `
    // The cell is wrapped first: far from the origin (Yöajo's legs run 5 km) sin() of a big number
    // loses its precision on a phone and the texture turns blocky.
    float gfxHash(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float gfxNoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(gfxHash(i), gfxHash(i + vec2(1.0, 0.0)), f.x), mix(gfxHash(i + vec2(0.0, 1.0)), gfxHash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float gfxFbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * gfxNoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  `;

  function setup(THREE, renderer, scene, opts) {
    opts = Object.assign({ sky: true, zenith: null, clouds: 1, bloom: true, ground: 1, softShadows: true, sun: null }, opts || {});
    let zenith = opts.zenith != null ? new THREE.Color(opts.zenith) : null;
    let clouds = opts.clouds, sunDir = opts.sun ? new THREE.Vector3().copy(opts.sun).normalize() : null;
    // Without a float target the glow would clip the picture at white before the tone mapping.
    const float = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    let bloomOn = !!opts.bloom && float;
    const time = { value: 0 };

    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;

    // ---- rim light, colour grade and ground, inside the game's materials ----
    const U = {
      gfxRim: { value: 0.35 }, gfxRimColor: { value: new THREE.Color(1, 0.96, 0.88) },
      gfxSat: { value: 1.08 }, gfxCon: { value: 1.06 },
      gfxGround: { value: opts.ground ? 1 : 0 }, gfxGroundScale: { value: opts.ground || 1 },
    };
    function upgrade(shader) {
      if (shader.fragmentShader.indexOf('#include <opaque_fragment>') < 0) return;
      Object.assign(shader.uniforms, U);
      shader.vertexShader = 'varying vec3 vGfxWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 gfxW = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            gfxW = instanceMatrix * gfxW;
          #endif
          vGfxWorld = (modelMatrix * gfxW).xyz;
        }`);
      shader.fragmentShader = `uniform float gfxRim; uniform vec3 gfxRimColor; uniform float gfxSat; uniform float gfxCon;
        uniform float gfxGround; uniform float gfxGroundScale; varying vec3 vGfxWorld;
        ${GLSL_NOISE}
      ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
        {
          // Ground: brighter and darker patches on surfaces facing up, finer ones up close.
          float gfxDist = length(vViewPosition);
          float gfxUp = inverseTransformDirection(normal, viewMatrix).y;
          // Only surfaces facing up pay for the noise (up is 0 below 0.75).
          if (gfxGround > 0.0 && gfxUp > 0.75) {
            float up = smoothstep(0.75, 0.95, gfxUp);
            vec2 gp = vGfxWorld.xz * gfxGroundScale;
            float g = gfxNoise(gp * 0.9) * 0.55 + gfxNoise(gp * 0.13) * 0.45;
            float fine = gfxDist < 18.0 ? (gfxNoise(gp * 4.0) - 0.5) * (1.0 - smoothstep(4.0, 18.0, gfxDist)) : 0.0;
            outgoingLight *= 1.0 + ((g - 0.5) * 0.22 + fine * 0.10) * up * gfxGround;
          }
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
    for (const M of [THREE.MeshLambertMaterial, THREE.MeshPhongMaterial, THREE.MeshStandardMaterial, THREE.MeshToonMaterial]) {
      M.prototype.onBeforeCompile = upgrade;
    }

    // ---- sky and clouds ----
    const vert = `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    const cloudGlsl = `
      uniform float uClouds; uniform float uTime; uniform vec3 uCloudCol;
      float gfxCloud(vec3 d) {
        if (uClouds <= 0.0 || d.y <= 0.0) return 0.0;
        vec2 uv = d.xz / (d.y + 0.25) * 2.2 + vec2(uTime * 0.012, uTime * 0.004);
        return smoothstep(0.45, 0.75, gfxFbm(uv)) * smoothstep(0.0, 0.05, d.y) * 0.85 * uClouds;
      }`;
    const cloudUniforms = () => ({ uClouds: { value: clouds }, uTime: time, uCloudCol: { value: new THREE.Color(1, 1, 1) } });
    const skyMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uHor: { value: new THREE.Color() }, uZen: { value: new THREE.Color() },
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0, 0, 0) },
      }, cloudUniforms()),
      vertexShader: vert,
      fragmentShader: `uniform vec3 uHor; uniform vec3 uZen; uniform vec3 uSun; uniform vec3 uSunCol; varying vec3 vDir;
        ${GLSL_NOISE} ${cloudGlsl}
        void main() {
          vec3 d = normalize(vDir); float h = d.y;
          vec3 c = h > 0.0 ? mix(uHor, uZen, pow(smoothstep(0.0, 1.0, h), 0.55)) : uHor * (1.0 + h * 0.25);
          float s = max(dot(d, uSun), 0.0);
          c += uSunCol * (pow(s, 600.0) * 3.0 + pow(s, 24.0) * 0.35 + pow(s, 4.0) * 0.08);
          float cl = gfxCloud(d);
          if (cl > 0.0) c = mix(c, uCloudCol * (0.85 + 0.25 * gfxFbm(d.xz / (h + 0.25) * 2.2 + 0.35)), cl);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
    sky.name = 'grafiikka-sky'; sky.frustumCulled = false; sky.renderOrder = -1e9;
    sky.raycast = () => {};
    const domes = [];

    // A cloud layer for a game with a sky of its own: put it inside that sky, before the hills.
    function cloudDome(radius) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), new THREE.ShaderMaterial({
        uniforms: cloudUniforms(), vertexShader: vert,
        fragmentShader: `varying vec3 vDir; ${GLSL_NOISE} ${cloudGlsl}
          void main() {
            vec3 d = normalize(vDir); float cl = gfxCloud(d);
            if (cl <= 0.0) discard;   // clear sky: no second noise
            gl_FragColor = vec4(uCloudCol * (0.85 + 0.25 * gfxFbm(d.xz / (d.y + 0.25) * 2.2 + 0.35)), cl);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      }));
      m.name = 'grafiikka-clouds'; m.renderOrder = -1.5; m.frustumCulled = false; m.raycast = () => {};
      domes.push(m);
      return m;
    }

    const hsl = {}, white = new THREE.Color(1, 1, 1), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
    function cloudColour(u, horizon) {
      horizon.getHSL(hsl);
      u.uClouds.value = clouds;
      u.uCloudCol.value.copy(horizon).lerp(white, hsl.l < 0.15 ? 0.04 : 0.6);
    }
    function frame(sc, camera) {
      time.value = performance.now() / 1000;
      let sun = null;
      sc.traverseVisible(o => {
        if (!sun && o.isDirectionalLight) sun = o;
        if (o.isLight && o.shadow) {
          if (o.userData.gfxRadius === undefined) o.userData.gfxRadius = o.shadow.radius;
          o.shadow.radius = opts.softShadows ? Math.max(o.userData.gfxRadius, 3) : o.userData.gfxRadius;
        }
      });
      const bg = sc.background, horizon = sc.fog ? sc.fog.color : bg && bg.isColor ? bg : null;
      for (const d of domes) { d.material.uniforms.uClouds.value = clouds; if (horizon) cloudColour(d.material.uniforms, horizon); }
      if (!opts.sky || !(bg && bg.isColor) || !camera.isPerspectiveCamera) { if (sky.parent) sky.parent.remove(sky); return; }
      if (sky.parent !== sc) sc.add(sky);
      const u = skyMat.uniforms;
      u.uHor.value.copy(horizon);
      cloudColour(u, horizon);
      if (zenith) u.uZen.value.copy(zenith);
      else u.uZen.value.setHSL(hsl.l < 0.15 ? hsl.h : 0.6, hsl.l < 0.15 ? hsl.s : Math.max(hsl.s, 0.6), hsl.l * 0.45);
      if (sun) {
        if (sunDir) u.uSun.value.copy(sunDir);
        else {
          tmpA.setFromMatrixPosition(sun.matrixWorld); tmpB.setFromMatrixPosition(sun.target.matrixWorld);
          u.uSun.value.subVectors(tmpA, tmpB).normalize();
        }
        u.uSunCol.value.copy(sun.color).multiplyScalar(hsl.l < 0.15 ? 0.15 : 1);
      } else u.uSunCol.value.setRGB(0, 0, 0);
      sky.position.copy(camera.getWorldPosition(tmpA));
      sky.scale.setScalar(camera.far * 0.9);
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

    // ---- glow ----
    const orig = renderer.render;
    const msaa = (renderer.getContext().getContextAttributes() || {}).antialias ? 4 : 0;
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
    let rtMain = null, rtA = null, rtB = null, busy = false;
    const size = new THREE.Vector2();
    const type = float ? THREE.HalfFloatType : THREE.UnsignedByteType;
    function targets() {
      renderer.getDrawingBufferSize(size);
      if (rtMain && rtMain.width === size.x && rtMain.height === size.y) return;
      if (rtMain) { rtMain.dispose(); rtA.dispose(); rtB.dispose(); }
      rtMain = new THREE.WebGLRenderTarget(size.x, size.y, { type, samples: msaa });
      const w = Math.max(1, size.x >> 2), h = Math.max(1, size.y >> 2);
      rtA = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
      rtB = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
    }
    function draw(material, target) { quad.material = material; renderer.setRenderTarget(target); orig.call(renderer, quadScene, quadCam); }
    // Only a game scene drawn to the screen, clearing it, glows; anything drawn after it on top
    // (a HUD scene with autoClear off) is drawn straight to the screen as before.
    renderer.render = function (sc, camera) {
      if (!bloomOn || busy || !scenes.has(sc) || this.getRenderTarget() !== null || !this.autoClear || this.xr.isPresenting)
        return orig.call(this, sc, camera);
      busy = true;
      try {
        targets();
        this.setRenderTarget(rtMain); orig.call(this, sc, camera);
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

    return {
      add,
      cloudDome,
      sky,
      bloom(on) {
        if (on === undefined) return bloomOn;
        bloomOn = !!on && float;
        if (!bloomOn && rtMain) { rtMain.dispose(); rtA.dispose(); rtB.dispose(); rtMain = rtA = rtB = null; }
        return bloomOn;
      },
      set(o) {
        if (o.zenith !== undefined) zenith = o.zenith == null ? null : new THREE.Color(o.zenith);
        if (o.clouds !== undefined) clouds = o.clouds;
        if (o.sun !== undefined) sunDir = o.sun ? new THREE.Vector3().copy(o.sun).normalize() : null;
      },
    };
  }

  window.AiPelitGrafiikka = { setup, version: 1 };
})();
