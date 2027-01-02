// Taksikuski v2: the taxi's inside as its driver sees it, and its three mirrors. Each mirror is a small
// picture of the town drawn from the mirror's own place, looking back, and turned left to right as glass does.
// The car's own directions: x right, y up from the ground, -z forward.
'use strict';

const EYE = { x: -0.36, y: 1.2, z: 0.12 };
// at: where the glass is, size: its width and height, from: where its picture is drawn, out: how far it looks
// outward, wide: how much it shows, both in degrees.
const MIRRORS = [
  { at: [-0.93, 1.04, -0.6], size: [0.3, 0.19], from: [-1.02, 1.1, -0.6], out: -15, wide: 42 },
  { at: [0.03, 1.28, -0.46], size: [0.27, 0.085], from: [0, 1.35, 2.3], out: 0, wide: 46 },
  { at: [0.93, 1.04, -0.6], size: [0.36, 0.22], from: [1.02, 1.1, -0.6], out: 11, wide: 40 },
];

function buildCab() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.08, 8), car = new THREE.Group();
  const sun = new THREE.DirectionalLight(0xfff0d2, 1.6); scene.add(new THREE.HemisphereLight(0xffffff, 0x6a6257, 1.7), sun, sun.target, car);
  const mats = {}, mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c })), up = new THREE.Vector3(0, 1, 0);
  const add = (geo, m, x, y, z, to) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); (to || car).add(o); return o; };
  const box = (w, h, d, c, x, y, z, to) => add(new THREE.BoxGeometry(w, h, d), mat(c), x, y, z, to);
  // Lays a rod one metre long from a to b.
  const lay = (rod, a, b) => { const way = b.clone().sub(a); rod.scale.y = way.length(); rod.position.copy(a).add(b).multiplyScalar(0.5); rod.quaternion.setFromUnitVectors(up, way.normalize()); };
  const bar = (a, b, r, c) => lay(add(new THREE.CylinderGeometry(r, r, 1, 8), mat(c), 0, 0, 0), new THREE.Vector3(...a), new THREE.Vector3(...b));
  const DARK = 0x3d424a, GREY = 0x666c75, LIGHT = 0xa9a294, YELLOW = 0xffc400;
  // The floor, the wall before the feet, the bonnet, the dashboard with its hood over the dials, the roof.
  box(1.7, 0.04, 2.8, DARK, 0, 0.4, 0.3); box(1.7, 0.4, 0.04, DARK, 0, 0.55, -1.02);
  const hood = box(1.6, 0.05, 1.15, YELLOW, 0, 0.9, -1.62); hood.rotation.x = -0.07;
  box(1.66, 0.3, 0.42, DARK, 0, 0.77, -0.86); box(1.66, 0.03, 0.5, GREY, 0, 0.925, -0.87); box(0.46, 0.07, 0.2, DARK, EYE.x, 0.95, -0.74);
  box(0.34, 0.2, 0.05, GREY, 0.04, 0.78, -0.63); box(1.3, 0.04, 2.1, LIGHT, 0, 1.52, 0.55); box(1.36, 0.07, 0.05, DARK, 0, 1.5, -0.5);
  for (const s of [-1, 1]) {
    bar([s * 0.82, 0.92, -1.08], [s * 0.64, 1.5, -0.48], 0.03, GREY); bar([s * 0.82, 0.9, 0.42], [s * 0.64, 1.5, 0.42], 0.045, GREY); bar([s * 0.64, 1.49, -0.48], [s * 0.64, 1.49, 1.5], 0.035, GREY);
    box(0.06, 0.5, 2.6, DARK, s * 0.84, 0.66, 0.2); box(0.09, 0.03, 2.6, GREY, s * 0.83, 0.92, 0.2); box(0.08, 0.06, 0.5, LIGHT, s * 0.79, 0.78, -0.1);
    bar([s * 0.82, 0.92, 1.3], [s * 0.6, 1.5, 1.05], 0.06, GREY); bar([s * 0.82, 0.93, -0.72], [s * 0.95, 0.96, -0.7], 0.02, DARK);
  }
  box(0.5, 0.62, 0.14, GREY, 0.38, 0.75, 0.5); box(0.26, 0.17, 0.1, GREY, 0.38, 1.16, 0.52); box(1.4, 0.7, 0.16, GREY, 0, 0.7, 1.35);
  bar([0.03, 1.3, -0.49], [0.03, 1.5, -0.5], 0.012, DARK);   // the middle mirror's arm
  // The wheel, held by two hands.
  const post = new THREE.Group(), wheel = new THREE.Group(); post.position.set(EYE.x, 0.86, -0.46); post.rotation.x = -0.42; post.add(wheel); car.add(post);
  add(new THREE.TorusGeometry(0.18, 0.016, 10, 36), mat(0x17191c), 0, 0, 0, wheel); add(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18).rotateX(Math.PI / 2), mat(GREY), 0, 0, -0.01, wheel);
  for (const a of [0, Math.PI, -Math.PI / 2]) box(0.17, 0.03, 0.01, GREY, Math.cos(a) * 0.09, Math.sin(a) * 0.09, -0.01, wheel).rotation.z = a;
  const hands = [-1, 1].map(side => {
    const fist = add(new THREE.SphereGeometry(0.036, 12, 8), mat(0xe2b08c), side * 0.177, 0.03, 0.012, wheel); fist.scale.set(0.8, 1.2, 0.9);
    return { side, fist, arm: add(new THREE.CylinderGeometry(0.028, 0.05, 1, 10), mat(0x2f4f7a), 0, 0, 0) };
  });
  // The mirrors: the glass turned towards the driver in a dark frame.
  const eye = new THREE.Vector3(EYE.x, EYE.y, EYE.z);
  const mirrors = MIRRORS.map(def => {
    const [w, h] = def.size, px = def.out ? [320, 201] : [384, 121];
    const target = new THREE.WebGLRenderTarget(...px, { type: THREE.HalfFloatType, samples: 0 }), cam = new THREE.PerspectiveCamera(1, w / h, 0.3, 300);
    cam.fov = 2 * Math.atan(Math.tan(def.wide * Math.PI / 360) * h / w) * 180 / Math.PI; cam.updateProjectionMatrix();
    const glass = new THREE.MeshBasicMaterial({ map: target.texture }), face = new THREE.PlaneGeometry(w, h), uv = face.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    const holder = new THREE.Group(); holder.position.set(...def.at); car.add(holder); holder.lookAt(eye);
    box(w + 0.03, h + 0.03, 0.04, 0x17191c, 0, 0, -0.025, holder); add(face, glass, 0, 0, 0, holder);
    return { def, target, cam, holder };
  });
  V.cab = { scene, camera, car, sun, wheel, hands, lay, mirrors, turn: 0 };
}

// Draws one mirror's picture: they take turns, one in each frame. Shadows are those of the last whole picture.
function drawMirror(c, m) {
  const sin = Math.sin(c.h), cos = Math.cos(c.h), [x, y, z] = m.def.from, R = V.renderer, side = !!m.def.out;
  m.cam.position.set(c.x + cos * x - sin * z, y, c.z + sin * x + cos * z); m.cam.rotation.set(-0.035, Math.PI - c.h + m.def.out * Math.PI / 180, 0, 'YXZ');
  V.taxi.visible = side; R.shadowMap.autoUpdate = false; R.setRenderTarget(m.target); R.render(V.scene, m.cam); R.setRenderTarget(null); R.shadowMap.autoUpdate = true;
}
// Is any of the mirror in the picture? Its middle can be well outside while an edge still shows.
function seenIn(camera, m) { const p = m.holder.getWorldPosition(new THREE.Vector3()), q = p.clone().applyMatrix4(camera.matrixWorldInverse); p.project(camera); return q.z < 0 && Math.abs(p.x) < 1.7 && Math.abs(p.y) < 1.1; }

// How the picture is seen from the driver's seat. It turns only as the car and the driver's head do.
function drawInside(c) {
  const C = V.cab, cam = V.camera, sin = Math.sin(c.h), cos = Math.cos(c.h), look = clamp(view, -2.2, 2.2), down = -0.06 - 0.06 * Math.min(1, Math.abs(look));
  cam.position.set(c.x + cos * EYE.x - sin * EYE.z, EYE.y, c.z + sin * EYE.x + cos * EYE.z); cam.rotation.set(down, -c.h - look, 0, 'YXZ');
  C.camera.position.set(EYE.x, EYE.y, EYE.z); C.camera.rotation.set(down, -look, 0, 'YXZ'); C.camera.updateMatrixWorld(); C.car.updateMatrixWorld();
  const need = C.mirrors.filter(m => seenIn(C.camera, m)); V.tails.count -= 2;
  const every = V.slow < 3 ? 1 : 3;   // a slow phone draws one in every third frame
  if (need.length && C.turn++ % every === 0) drawMirror(c, need[Math.floor(C.turn / every) % need.length]);
  V.taxi.visible = false; V.renderer.render(V.scene, cam); V.taxi.visible = true;
  const s = V.sun.position, t = V.sun.target.position, dx = s.x - t.x, dz = s.z - t.z; C.sun.position.set(dx * cos + dz * sin, s.y, -dx * sin + dz * cos);
  C.wheel.rotation.z = -clamp(c.turn * 4, -1.5, 1.5); C.wheel.updateMatrixWorld();
  for (const h of C.hands) C.lay(h.arm, new THREE.Vector3(EYE.x + h.side * 0.3, 0.72, 0.05), h.fist.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(h.side * 0.01, -0.03, 0.03)));
  const R = V.renderer; R.autoClear = false; R.clearDepth(); R.render(C.scene, C.camera); R.autoClear = true;
}
