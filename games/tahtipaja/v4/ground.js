'use strict';
// Tähtipaja v4: standing on a planet. land: null, or { id (the body), dir (the spot, in the body's own directions, so it
// turns with the day), yaw, pitch, fov (where one looks), pace (the speed to go back to),
// k (the flight: 0 in space, 0.5 the picture changes, 1 on the ground), to (where k is going) }. The world goes on meanwhile,
// but not during the flight, or one would not face the Sun when down.
const DEG = Math.PI / 180, FLIGHT = 3.2;
// Bodies are drawn far too large for their distances, to be seen from space: from the Earth the Sun and the Moon would be 20
// times as wide as they are. From the ground they are drawn this much smaller, which makes them as in the real sky.
const SEEN = 1 / 20 / SMALL;
function landOn(b) {
  if (picked !== b.id) pick(b.id);
  // In the morning, the brightest star 25 degrees up, and one faces it.
  const s = brightest(world, b), o = s === b ? heaviest(world) : s, d = o === b ? 1 : gap(o, b), sun = o === b ? [1, 0, 0] : [(o.x - b.x) / d, (o.y - b.y) / d, (o.z - b.z) / d];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ax = [-Math.sin(b.tilt), Math.cos(b.tilt), 0], e = cross(ax, sun), l = Math.hypot(...e) || 1;
  const n = sun.map((v, i) => v * Math.sin(25 * DEG) - e[i] / l * Math.cos(25 * DEG)), east = cross(ax, n), south = cross(east, n);
  land = { id: b.id, dir: toLocal(world, b, ...n), yaw: Math.atan2(-dot(sun, east), -dot(sun, south)) + 0.12, pitch: 0.16, fov: W > H ? 50 : 72, pace, k: 1, to: 1 };
  G3D.draw(world, look, 0, clock, land); land.k = 0;   // the ground is made now, before anything moves
  setPush(false); document.body.className = 'maassa'; gesture = null; pace = Math.min(pace, 0.25); setSpeed(speed ? pace : 0); sfx('suhahdus', 0.25, 0.7); awake = 2;
}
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
  const b = byId(world, land.id), was = land.pace; land = null; pace = was; document.body.className = ''; gesture = null; setSpeed(speed ? was : 0); if (b) { pick(b.id); closeUp(b); look.dist = look.to; } else pick(0); awake = 2;
}
// The eyes turn the way the finger goes (the owner's wish).
function landTurn(dx, dy) { if (land.k < 1) return; const k = land.fov * DEG / H; land.yaw -= dx * k; land.pitch = clamp(land.pitch - dy * k, -0.5, 1.5); }
function landZoom(f) { if (land.k < 1) return; land.fov = clamp(land.fov * f, 20, 85); }
$('laskeudu').onclick = () => { const b = byId(world, picked); if (b && b.kind === 'rock') landOn(b); };
$('nouse').onclick = takeOff;
