'use strict';
// Tähtipaja v3: standing on a planet. land: null, or { id (the body), dir (the spot, in the body's own directions, so it
// turns with the day), yaw, pitch, fov (where one looks), pace (the speed to go back to) }. The world goes on meanwhile.
const DEG = Math.PI / 180;
function landOn(b) {
  // In the morning, the brightest star 25 degrees up, and one faces it.
  const s = brightest(world, b), o = s === b ? heaviest(world) : s, d = o === b ? 1 : gap(o, b), sun = o === b ? [1, 0, 0] : [(o.x - b.x) / d, (o.y - b.y) / d, (o.z - b.z) / d];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ax = [-Math.sin(b.tilt), Math.cos(b.tilt), 0], e = cross(ax, sun), l = Math.hypot(...e) || 1;
  const n = sun.map((v, i) => v * Math.sin(25 * DEG) - e[i] / l * Math.cos(25 * DEG)), east = cross(ax, n), south = cross(east, n);
  land = { id: b.id, dir: toLocal(world, b, ...n), yaw: Math.atan2(-dot(sun, east), -dot(sun, south)) + 0.12, pitch: 0.16, fov: W > H ? 50 : 72, pace };
  setPush(false); document.body.className = 'maassa'; gesture = null; pace = Math.min(pace, 0.25); setSpeed(speed ? pace : 0); sfx('suhahdus', 0.25, 0.7); awake = 2;
}
function leaveGround() {
  const b = byId(world, land.id), was = land.pace; land = null; pace = was; document.body.className = ''; gesture = null; setSpeed(speed ? was : 0); if (b) { pick(b.id); closeUp(b); look.dist = look.to; } else pick(0); awake = 2;
}
function landTurn(dx, dy) { const k = land.fov * DEG / H; land.yaw += dx * k; land.pitch = clamp(land.pitch + dy * k, -0.5, 1.5); }
function landZoom(f) { land.fov = clamp(land.fov * f, 20, 85); }
$('laskeudu').onclick = () => { const b = byId(world, picked); if (b && b.kind === 'rock') landOn(b); };
$('nouse').onclick = leaveGround;
