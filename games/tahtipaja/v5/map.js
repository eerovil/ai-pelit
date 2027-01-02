'use strict';
// Tähtipaja v5: the star map, the flight to another star and the change of system. The map is the system one is in, seen from
// far off, its star in the middle, and round it the real night sky, always as seen from home. map: null, or { to: null | { yaw, pitch } the eye (look,
// see ui.js) eases towards, back (how far one was), picked (star), con (constellation in the middle), fly: null | { look (a camera of its own: where it
// stands, where it looks, fov: how wide, home: is the home star drawn), from, yaw, pitch, fov, t } }. The world's time stands still meanwhile.
let CHART = null, SHAPES = null;
const facing = (x, y, z) => ({ yaw: Math.atan2(-x, -z), pitch: Math.asin(-y / (Math.hypot(x, y, z) || 1)) });
const nearTurn = (a, b) => b + Math.round((a - b) / TAU) * TAU;   // the turn b, by the shorter way from a
const charted = () => CHART ||= Array.from({ length: STARS }, (_, n) => starInfo(n));
function openMap(to) {   // to: how far off, when one came by pinching
  if (map || !G3D.ready) return; if (held) endMove(true); shutTool(); pick(0); save();
  charted();
  SHAPES ||= CONSTELLATIONS.map(([name, text]) => {
    const lines = text.split(',').map(l => l.split(' ').map(Number)), mid = { x: 0, y: 0, z: 0 };
    for (const n of new Set(lines.flat())) { const s = CHART[n], r = Math.hypot(s.x, s.y, s.z); for (const k in mid) mid[k] += s[k] / r; }
    const r = Math.hypot(mid.x, mid.y, mid.z) / 50; for (const k in mid) mid[k] /= r; return { name, lines, ...mid };
  });
  const edge = farthest(); map = { to: null, back: Math.min(look.to, edge * 0.9), con: 0, fly: null }; look.to = to || edge * 3; look.turn = null;
  document.body.className = 'kartalla'; $('tahtikortti').hidden = $('kuviot').hidden = false; choosestar(place); sfx('suhahdus', 0.2, 0.7);
}
function closeMap() { map = null; document.body.className = ''; $('tahtikortti').hidden = $('kuviot').hidden = true; awake = 2; }
function choosestar(n) {
  const s = CHART[n]; map.picked = n; $('tahti').textContent = n ? s.name + ' · ' + s.away : 'Tähtitaivas';
  $('tahdesta').textContent = n ? (n === place ? 'Olet täällä. ' : '') + (kept.includes(n) ? 'Olet muokannut tätä. ' : '') + s.about + (s.worlds ? '' : ' Planeettoja ei ole löydetty, mutta voit tehdä sille omia.') : 'Oikeat tähdet ja tähtikuviot. Napauta tähteä ja lennä sen luo. Renkaalla merkityillä on planeettoja.';
  $('lenna').hidden = n === place || !n; $('kotiin').hidden = !place;
}
function mapTurn(dx, dy) {   // the sky follows the finger
  if (map.fly) return; const k = (W > H ? 42 : 58) * TAU / 360 / H; map.to = null; map.going = 0;
  look.yaw += dx * k / Math.max(0.25, Math.cos(look.pitch)); look.pitch = clamp(look.pitch - dy * k, -1.5, 1.5);
}
function mapTap(x, y) {
  if (map.fly) return; let best = -1, top = 30;
  for (const s of CHART) { const p = s.n !== place && s.n && G3D.sky(s); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y) - (s.known ? 7 : clamp(7 - 2 * s.mag, 0, 7)); if (d < top) { top = d; best = s.n; } }
  const p = middle(); if (p && Math.hypot(p[0] - x, p[1] - y) < Math.min(top, 24)) best = place;
  if (best >= 0) { choosestar(best); sfx('valinta', 0.25); }
}
const middle = () => { const b = heaviest(world) || { x: 0, y: 0, z: 0 }; return G3D.project(b.x, b.y, b.z); };
function nextShape(by) { if (map.fly) return; const s = SHAPES[map.con = (map.con + by + SHAPES.length) % SHAPES.length]; map.to = facing(s.x, s.y, s.z); map.to.yaw = nearTurn(look.yaw, map.to.yaw); map.going = 1.2; sfx('valinta', 0.2); }
// The flight: the camera turns to the star and goes there, so the constellations come apart on the way; then from far off
// into the star's system. Home is flown to from the star one is at.
function fly(n) {
  if (map.fly || n === place) return; const s = CHART[n], l = { x: 0, y: 0, z: 0, dist: 1, yaw: look.yaw, pitch: look.pitch, fov: W > H ? 42 : 58, up: look.up, side: look.side, home: true }; choosestar(n); if (!n) for (const a of ['x', 'y', 'z']) l[a] = CHART[place][a];
  const f = facing(s.x - l.x, s.y - l.y, s.z - l.z); if (!n) Object.assign(l, f);
  map.fly = { look: l, from: { ...l }, yaw: nearTurn(l.yaw, f.yaw), pitch: f.pitch, fov: 70, t: 0 };
  $('lenna').hidden = $('kotiin').hidden = true; sfx('suhahdus', 0.35, 0.5);
}
function mapFrame(dt) {
  const ease = 1 - Math.exp(-dt * 6), f = map.fly, l = f?.look, s = CHART[map.picked], soft = k => k * k * (3 - 2 * k);
  if (f) {
    f.t += dt / 2.6; const k = clamp(f.t, 0, 1), a = soft(Math.min(1, k * 3)), b = soft(clamp((k - 0.25) / 0.75, 0, 1)) * 0.985;
    for (const x of ['yaw', 'pitch', 'fov']) l[x] = f.from[x] + (f[x] - f.from[x]) * a; for (const x of ['x', 'y', 'z']) l[x] = f.from[x] + (s[x] - f.from[x]) * b;
    if (k === 1) { arrive(map.picked); return; }
    G3D.drawMap(CHART, l, dt);
  } else {
    if (map.to) for (const x of ['yaw', 'pitch']) look[x] += (map.to[x] - look[x]) * ease;
    moveCamera(dt); G3D.draw(world, look, dt, clock, null);
  }
  mapOverlay(dt);
}
function arrive(n) {
  place = n; world = openPlace(n); undo.length = 0; $('kumoa').disabled = true; followed = -1; for (const k of ['x', 'y', 'z']) off[k] = 0;
  look.yaw = map.fly.look.yaw; look.pitch = map.fly.look.pitch; look.to = world.view; look.dist = Math.max(1500, world.view * 4); closeMap(); if (!speed) setSpeed(1); store('paikka', place);
  tell(n ? 'Perillä: ' + CHART[n].name : 'Kotona taas'); sfx('nousu', 0.2);
}
function mapOverlay(dt) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); const used = [], low = W > H ? H : $('tahtikortti').offsetTop, l = map.fly?.look || look;
  const at = CHART.map(s => map.fly ? G3D.project(s.x, s.y, s.z) : s.n ? G3D.sky(s) : null), lines = [...at];
  if (!map.fly) at[place] = middle();   // the star one is at
  const c = Math.cos(l.pitch), v = [-Math.sin(l.yaw) * c, -Math.sin(l.pitch), -Math.cos(l.yaw) * c];
  if (map.going > 0) map.going -= dt; else if (!map.fly) { let top = -2; SHAPES.forEach((s, i) => { const d = s.x * v[0] + s.y * v[1] + s.z * v[2]; if (d > top) { top = d; map.con = i; } }); }
  const now = SHAPES[map.con]; if ($('kuvio').textContent !== now.name) $('kuvio').textContent = now.name;
  for (const s of SHAPES) {
    cx.strokeStyle = s === now ? 'rgba(150,185,255,.6)' : 'rgba(130,160,225,.28)'; cx.lineWidth = s === now ? 1.6 : 1; cx.beginPath();
    for (const line of s.lines) line.forEach((n, i) => { const a = i && lines[line[i - 1]], b = lines[n]; if (a && b) { cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); } }); cx.stroke();
  }
  cx.strokeStyle = 'rgba(255,212,94,.85)'; cx.lineWidth = 1.5;   // a ring round the stars that have planets
  if (!map.fly) for (const s of CHART) { const p = s.worlds && at[s.n]; if (p) { cx.beginPath(); cx.ellipse(p[0], p[1], 10, 3.5, -0.4, 0, TAU); cx.stroke(); } }
  const label = (name, p, size, ink, down) => { const w = name.length * size * 0.29 + 4, x = clamp(p[0], w, W - w), y = p[1] + down; if (p[0] < 0 || p[0] > W || y < 62 || y > low || used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 16)) return; used.push([x, y, w]); text(name, x, y, size, ink); };
  const rank = s => s.n === map.picked ? -9 : s.n === place ? -8 : kept.includes(s.n) ? -7 : s.known ? s.mag / 9 - 4 : s.mag, most = 2.6;
  for (const s of CHART.filter(s => at[s.n] && rank(s) < most).sort((a, b) => rank(a) - rank(b))) {
    const p = at[s.n], me = s.n === map.picked; if (me) { cx.strokeStyle = '#ffd45e'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], 14, 0, TAU); cx.stroke(); }
    label(s.n === place && !map.fly ? (s.n ? s.name : heaviest(world)?.name || 'Koti') + ' (olet täällä)' : s.name, p, 13, me ? '#ffd45e' : 'rgba(214,226,250,.85)', me ? 29 : 22);
  }
  if (!map.fly) for (const s of SHAPES) { const p = s !== now && G3D.sky(s); if (p) label(s.name.toUpperCase(), p, 12, 'rgba(140,170,235,.7)', 4); }
}
$('kartta').onclick = () => openMap(); $('takaisin').onclick = () => { if (!map.fly) look.to = map.back; closeMap(); }; $('edellinen').onclick = () => nextShape(-1); $('seuraava').onclick = () => nextShape(1);
$('lenna').onclick = () => fly(map.picked); $('kotiin').onclick = () => fly(0);
