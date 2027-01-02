'use strict';
// Tähtipaja v12: standing on a planet. land: null, or { id (the body), dir (the spot, in the body's own directions, so it
// turns with the day), yaw, pitch, fov (where one looks), pace (the speed to go back to),
// x, z (metres walked east and south), alt (how high the feet are), air, up (in a jump, and how fast up),
// k (the flight: 0 in space, 0.5 the picture changes, 1 on the ground), to (where k is going) }. The world goes on meanwhile,
// but not during the flight, or one would not face the Sun when down.
const landable = b => !!b && (b.kind === 'rock' || b.kind === 'gas');
const DEG = Math.PI / 180, FLIGHT = 3.2;
// How large a body is in the sky of the ground: as it is. In a heavy world (see PULL) the moons are far out, and are drawn larger.
const skyR = b => world.heavy ? plump(b) / 20 : b.r;
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dotted = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function outward(b, l) {   // from a body's own directions to the world's: toLocal the other way round
  const a = turned(b), ca = Math.cos(a), sa = Math.sin(a), c = Math.cos(b.tilt), s = Math.sin(b.tilt), x = l.x * ca + l.z * sa, z = l.z * ca - l.x * sa;
  return [x * c - l.y * s, x * s + l.y * c, z];
}
function landOn(b) {
  if (picked !== b.id) pick(b.id);
  const to = o => { const d = gap(o, b); return [(o.x - b.x) / d, (o.y - b.y) / d, (o.z - b.z) / d]; }, s = brightest(world, b), o = s === b ? heaviest(world) : s, sun = o === b ? [1, 0, 0] : to(o);
  const ax = [-Math.sin(b.tilt), Math.cos(b.tilt), 0], p = hostOf(world, b), host = p ? to(p) : null; let n, facing = host || sun;
  if (mark?.id === b.id) { n = outward(b, mark.dir); if (host && dotted(n, host) < 0.05) facing = sun; } else if (host) {
    // A moon: its planet stands 28 degrees up, and of the places where it does, the one with the most daylight.
    const u = crossed(host, Math.abs(host[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]), l = Math.hypot(...u), e = u.map(v => v / l), f = crossed(host, e); let best = -9;
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, m = host.map((v, k) => v * Math.sin(28 * DEG) + (e[k] * Math.cos(a) + f[k] * Math.sin(a)) * Math.cos(28 * DEG)), day = Math.min(dotted(m, sun), 0.5) - Math.abs(dotted(m, ax)) * 0.01; if (day > best) { best = day; n = m; } }
  } else {
    // In the morning, the brightest star 25 degrees up, and one faces it.
    const e = crossed(ax, sun), l = Math.hypot(...e) || 1; n = sun.map((v, i) => v * Math.sin(25 * DEG) - e[i] / l * Math.cos(25 * DEG));
    if (b.ring) { const s = dotted(ax, sun) < 0 ? -1 : 1; n = n.map((v, i) => v * Math.cos(28 * DEG) + ax[i] * s * Math.sin(28 * DEG)); facing = sun.map((v, i) => v - ax[i] * s * 0.9); }   // off the equator, where the ring is an arch and not a line
  }
  const east = crossed(ax, n), south = crossed(east, n);
  unwatch(); land = { id: b.id, kind: b.kind, there: 0, storm: 0, boom: 0, shake: 0, bolt: [0, 0, 0], star: null, fly: 0, dir: toLocal(world, b, ...n), yaw: Math.atan2(-dotted(facing, east), -dotted(facing, south)) + 0.12, pitch: 0.16, fov: W > H ? 50 : 72, pace: mark?.pace && pace === mark.slow ? mark.pace : pace, k: 1, to: 1, x: 0, z: 0, alt: null, up: 0, went: 0 };
  G3D.draw(world, look, 0, clock, land); land.k = 0; mark = null;   // the ground is made now, before anything moves
  setPush(false); document.body.className = b.kind === 'gas' ? 'maassa pilvissa' : 'maassa'; $('kavele').textContent = b.kind === 'gas' ? 'Lennä' : 'Kävele'; gesture = null; pace = Math.min(land.pace, 4, calmest(b, 20)); setSpeed(speed ? pace : 0); sfx('suhahdus', 0.25, 0.7); awake = 2;
}
// ---- The landing spot, chosen with a tap on the globe; it goes round with it ----
// mark: null, or { id, dir, pace, slow }: dir in the body's own directions, pace the speed to go back to. Time is slowed while a spot
// is marked, as the Earth goes round many times a second else, and one would come down by night where it was day.
function markSpot(b, x, y) {
  const at = G3D.project(...(b ? [b.x, b.y, b.z] : [0, 0, 0])), d = b && b.id === picked && landable(b) && at && at[2] * b.r > 45 && G3D.touch(b, x, y); if (!d) return false;
  const l = toLocal(world, b, ...d); if (Math.abs(l.y) > 0.9995) l.x += 0.03;   // at the very pole there would be no east
  unwatch(); const was = mark ? mark.pace : pace; pace = Math.min(pace, calmest(b, 60)); mark = { id: b.id, dir: l, pace: was, slow: pace }; setSpeed(speed ? pace : 0); sfx('valinta', 0.25); card(); awake = 2; return true;
}
function dropMark() { const m = mark; mark = null; if (m.pace && pace === m.slow) { pace = m.pace; setSpeed(speed ? pace : 0); } }
function drawMark() {
  const b = mark && !land && byId(world, mark.id); if (!b) return; const [x, y, z] = outward(b, mark.dir); if (!G3D.faces(b, { x, y, z })) return;
  const p = G3D.project(b.x + x * b.r, b.y + y * b.r, b.z + z * b.r); if (!p) return;
  for (const [w, col] of [[5, 'rgba(0,0,0,.55)'], [2.5, '#ffd45e']]) { cx.strokeStyle = col; cx.lineWidth = w; cx.beginPath(); cx.arc(p[0], p[1], 11, 0, TAU); cx.moveTo(p[0] + 2, p[1]); cx.arc(p[0], p[1], 2, 0, TAU); cx.stroke(); }
}
// ---- Walking and jumping, in metres and true seconds, whatever the pace of the sky ----
const WALK = 4.5, EYES = 1.8, ROAM = 215, LEAP = 3.13, FLY = 70;   // LEAP lifts one half a metre on the Earth
let going = false, edgeTold = false;
function walk(dt) {
  const b = land && byId(world, land.id); if (!b || land.k < 1 || land.alt === null) return;
  if (b.kind === 'gas') {   // nothing to walk on: one flies where one looks, and floats when not
    land.fly += ((going ? FLY : 0) - land.fly) * Math.min(1, dt * 1.6); const climb = Math.abs(land.pitch) > 0.25 ? Math.sin(land.pitch) : 0; land.x -= Math.sin(land.yaw) * land.fly * dt; land.z -= Math.cos(land.yaw) * land.fly * dt;
    land.high = clamp((land.high || 0) + climb * land.fly * dt, 0, 500); land.alt = land.high + Math.sin(clock * 0.5) * 1.5; if (going) awake = 2; return;
  }
  const g = G3D.soil, sea = g.sea(), ice = warmAt(b, land.dir) < -13, floor = (x, z) => Math.max(g.floor(x, z), ice ? sea : -Infinity);
  const ok = (x, z) => { const was = Math.hypot(land.x, land.z), r = Math.hypot(x, z); if (r > ROAM && r > was) { if (!edgeTold) tell('Tämän kauemmas ei voi kävellä'); edgeTold = true; return false; } return (ice || g.floor(x, z) > sea - 0.35 || g.floor(x, z) > g.floor(land.x, land.z)) && !g.blocks(x, z, land.alt); };
  if (going) {
    const x = -Math.sin(land.yaw) * WALK * dt, z = -Math.cos(land.yaw) * WALK * dt, stuck = g.blocks(land.x, land.z, land.alt), o = g.blocks(land.x + x, land.z + z, land.alt), ways = [[x, z]];
    if (o) { const a = land.x + x - o.x, c = land.z + z - o.y, l = Math.hypot(a, c) || 1, r = (o.r + 0.36) / l, side = x * c - z * a > 0 ? -1 : 1, k = WALK * dt * 0.7 / l; for (const s of [side, -side]) ways.push([o.x + a * r - c * k * s - land.x, o.y + c * r + a * k * s - land.z]); }   // round a stone
    for (const [u, v] of [...ways, [x * 0.5 - z * 0.8, z * 0.5 + x * 0.8], [x * 0.5 + z * 0.8, z * 0.5 - x * 0.8]]) if (stuck || ok(land.x + u, land.z + v)) { land.x += u; land.z += v; land.went += Math.hypot(u, v); break; }
    if (!land.air && land.went > 1.9) { land.went = 0; sfx('askel', 0.18, 0.9 + Math.random() * 0.2); } awake = 2;
  }
  const low = floor(land.x, land.z); if (!land.air) { land.alt = low; return; }
  const pull = gravityOf(b); land.alt += land.up * dt - pull * dt * dt / 2; land.up -= pull * dt; awake = 2;
  if (land.alt <= low && land.up < 0) { land.alt = low; land.air = false; sfx('askel', 0.3, 0.7); }
}
function leap() { if (!land || land.k < 1 || land.air || land.kind === 'gas') return; land.air = true; land.up = LEAP; sfx('hyppy', 0.2, 0.8); awake = 2; }
function takeOff() {
  const b = byId(world, land.id); if (!b) { leaveGround(); return; } if (!land.to) return;
  if (land.k >= 0.5) { closeUp(b); look.dist = look.to; } land.to = 0; sfx('suhahdus', 0.25, 0.9); awake = 2;
}
// One picture's worth of the flight. At the middle the last picture of the one side is kept, and fades over the other.
const before = document.createElement('canvas'); let fade = 0;
function flyLand(dt) {
  fade = Math.max(0, fade - dt / 0.45); if (fade) awake = 2; if (!land || land.k === 1 && land.to) return;
  const was = land.k, k = clamp(was + (land.to ? dt : -dt) / FLIGHT, 0, 1); awake = 2;
  if (was < 0.5 !== k < 0.5) { land.k = k < 0.5 ? 0.5 : 0.4999; G3D.draw(world, look, 0, clock, land); before.width = c.width; before.height = c.height; before.getContext('2d').drawImage($('g'), 0, 0, c.width, c.height); fade = 1; }
  land.k = k; if (!k) leaveGround();
}
function leaveGround() {
  const b = byId(world, land.id), was = land.pace; land = null; going = false; $('kavele').className = ''; pace = was; document.body.className = ''; gesture = null; setSpeed(speed ? was : 0); if (b) { pick(b.id); closeUp(b); look.dist = look.to; } else pick(0); awake = 2;
}
// The eyes turn the way the finger goes (the owner's wish).
function landTurn(dx, dy) { if (land.k < 1) return; const k = land.fov * DEG / H; land.yaw -= dx * k; land.pitch = clamp(land.pitch - dy * k, -0.5, 1.5); }
function landZoom(f) { if (land.k < 1) return; land.fov = clamp(land.fov * f, 20, 85); }
$('laskeudu').onclick = () => { const b = byId(world, picked); if (landable(b)) landOn(b); };
$('nouse').onclick = takeOff;
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) $('kavele').addEventListener(type, e => { going = type === 'pointerdown'; $('kavele').className = going ? 'valittu' : ''; if (going) { edgeTold = false; try { $('kavele').setPointerCapture(e.pointerId); } catch (_) { /* a made-up finger of a test */ } } awake = 2; });
$('hyppaa').addEventListener('pointerdown', leap); window.addEventListener('blur', () => { going = false; $('kavele').className = ''; });
