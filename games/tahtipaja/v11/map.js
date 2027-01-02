'use strict';
// Tähtipaja v11: the star map, which is the system one is in seen from farther and farther off: first the night sky round its star, then
// the stars at their true distances, the Milky Way and the other galaxies (cosmos.js). Also the flight to another star or galaxy.
// map: null, or { to: null | { yaw, pitch } the eye (look, see ui.js) eases towards, back (how far one was), picked (a star's number),
// galaxy: null | the galaxy picked, con (constellation in the middle), fly: null | the flight, at: null | the galaxy one has flown to }.
// On a flight and at a galaxy look.eye is where one is (light years). The world's time stands still.
let CHART = null, SHAPES = null;
const facing = (x, y, z) => ({ yaw: Math.atan2(-x, -z), pitch: Math.asin(-y / (Math.hypot(x, y, z) || 1)) });
const nearTurn = (a, b) => b + Math.round((a - b) / TAU) * TAU;   // the turn b, by the shorter way from a
const charted = () => CHART ||= Array.from({ length: STARS }, (_, n) => starInfo(n));
const KNOWN = 1 + SKY.length;   // the stars that the game has words or lines for come first
let SEEN = null; const seenFrom = () => SEEN ||= Float64Array.from(charted().flatMap(s => [s.x, s.y, s.z, 32.616 ** 2 * 10 ** (-0.4 * s.abs)]));   // light: how far (squared) it is as bright as magnitude 0
const magnitude = (n, e = G3D.eye) => { if (typeof n === 'string') { const s = starAt(n); return (s.now || s).abs + 5 * Math.log10(apart(s, e) / 32.616 + 1e-9) - exposure(outside(e)); } const A = seenFrom(), i = n * 4; return 2.5 * Math.log10(((A[i] - e.x) ** 2 + (A[i + 1] - e.y) ** 2 + (A[i + 2] - e.z) ** 2) / A[i + 3] + 1e-12) - exposure(outside(e)); };   // as drawn
function openMap(to) {   // to: how far off, when one came by pinching
  if (map || !G3D.ready) return; if (held) endMove(true); shutTool(); pick(0); save();
  charted();
  SHAPES ||= CONSTELLATIONS.map(([name, text]) => {
    const lines = text.split(',').map(l => l.split(' ').map(Number)), mid = { x: 0, y: 0, z: 0 };
    for (const n of new Set(lines.flat())) { const s = CHART[n], r = Math.hypot(s.x, s.y, s.z); for (const k in mid) mid[k] += s[k] / r; }
    const r = Math.hypot(mid.x, mid.y, mid.z) / 50; for (const k in mid) mid[k] /= r; return { name, lines, ...mid };
  });
  const edge = farthest(); guide = ''; map = { to: null, back: Math.min(look.to, edge * 0.9), con: 0, galaxy: null, fly: null, at: null }; look.to = to || edge * 3; look.turn = null;
  document.body.className = 'kartalla'; $('tahtikortti').hidden = $('kuviot').hidden = false; controls(); choosestar(place); sfx('suhahdus', 0.2, 0.7);
}
function closeMap() { map = null; look.eye = look.goal = null; document.body.className = ''; $('tahtikortti').hidden = $('kuviot').hidden = true; awake = 2; }
function card2(name, about, go, home = !!place) { $('tahti').textContent = name; $('tahdesta').textContent = about; $('lenna').hidden = !go; $('kotiin').hidden = !home; }
function choosestar(n) {
  const s = starAt(n); map.picked = n; map.galaxy = null; map.scale = null; if (!n) { scaleCard(); return; }
  card2(s.name + ' · ' + (s.made ? s.galaxy.name : s.away), (n === place && !map.at ? 'Olet täällä. ' : '') + (kept.includes(n) ? 'Olet muokannut tätä. ' : '') + oldLight(n) + s.about + (s.worlds || s.made ? '' : ' Planeettoja ei ole löydetty, mutta voit tehdä sille omia.'), n !== place);
}
function choosegalaxy(g) { if (g === GALAXIES[0] && hostNow() === g && !map.at) { choosestar(0); return; } map.picked = 0; map.galaxy = g; map.scale = null; card2(g.name + ' · ' + distance(long(g)), (g === map.at ? 'Olet täällä. Napauta galaksia mistä tahansa: siellä on tähti, jonne voit lentää. ' : '') + g.about + (centreOf(g) ? '' : HOLES[g.name] === 0 || !g.listed ? ' Mustaa aukkoa ei ole löydetty.' : ' Peli ei tiedä, onko siinä mustaa aukkoa.'), g !== map.at); }
// Nothing picked: the card tells what one sees at this scale.
function scaleCard() {
  if (map.picked || map.galaxy || map.fly) return; const far = outside(), home = !starAt(place).made, g = hostNow(), s = (home || far > 4e5 ? SCALES : g.scales ||= [[2e4, g.name, 'Näiden tähtien paikat ja planeetat on arvottu oikean näköisesti. Napauta mitä tahansa tähteä ja lennä sen luo.'], [4e5, g.name, 'Napauta mitä kohtaa tahansa: siellä on tähti, jonne voit lentää.']]).find(s => far < s[0]); if (map.scale === s) return; map.scale = s; card2(s[1], s[2], false);
}
function mapTurn(dx, dy) {   // the sky follows the finger
  if (map.fly) return; const k = (W > H ? 42 : 58) * TAU / 360 / H; map.to = null; map.going = 0;
  look.yaw += dx * k / Math.max(0.25, Math.cos(look.pitch)); look.pitch = clamp(look.pitch - dy * k, -1.5, 1.5);
}
function mapTap(x, y) {
  if (map.fly) return; let best = null, top = 30; const far = outside(), host = hostNow(), low = W > H ? H : $('tahtikortti').offsetTop, try_ = (p, bonus, what) => { const d = p && p[1] < low ? Math.hypot(p[0] - x, p[1] - y) - bonus : 99; if (d < top) { top = d; best = what; } };
  if (far < 2e4 && long(G3D.eye) < 3e4) for (const s of CHART) if (s.n !== place && (s.n || place)) { const p = G3D.sky(s); if (p && Math.abs(p[0] - x) < 40 && Math.abs(p[1] - y) < 40) try_(p, s.known ? 7 : clamp(7 - 2 * magnitude(s.n), 0, 7), () => choosestar(s.n)); }
  if (far < 2e4) for (const s of G3D.madeStars()) { const p = s.id !== place && G3D.sky(s), m = p && Math.hypot(p[0] - x, p[1] - y) < 37 ? magnitude(s.id) : 99; if (m < 7) try_(p, clamp(7 - 2 * m, 0, 7), () => choosestar(s.id)); }
  if (far > 2e4) for (const g of GALAXIES) if (shown(g, far) && g !== host && (!g.listed || apart(host, G3D.eye) > host.wide * 4 || front.includes(g))) try_(G3D.sky(g), apart(host, G3D.eye) < host.wide * 4 ? -14 : 0, () => choosegalaxy(g));
  const k = centreOf(host); if (k && k.n !== place && apart(k, G3D.eye) < host.wide * 3) try_(G3D.sky(k), far > 2e3 ? -16 : 7, () => choosestar(k.n));
  const p = !look.eye && middle(); if (p && Math.hypot(p[0] - x, p[1] - y) < Math.min(top, 24)) best = () => choosestar(place);
  if (!best && far > 2e3 && y < low && apart(host, G3D.eye) < host.wide * 40) { let n = null; const m = G3D.sky(host) || [x, y], off = Math.hypot(m[0] - x, m[1] - y) || 1; for (const near of [0, 9, 18, 27]) n ||= starUnder(host, x + (m[0] - x) * Math.min(1, near / off), y + (m[1] - y) * Math.min(1, near / off)); if (n) best = () => choosestar(n); }
  if (best) { best(); sfx('valinta', 0.25); }
}
const shown = (g, far) => long(g) * 9 > far || g === GALAXIES[0] || g === hostNow();   // the near galaxies are one with ours when one sees much farther
// The galaxies that may get a label: those with a name of their own, then the largest as seen from here. Looked up now and then: there are thousands.
let front = [], frontAge = 0, centreNow = null;
function foremost(far) {
  if (--frontAge < 0) { frontAge = 15; const e = G3D.eye, host = hostNow(); front = GALAXIES.map((g, i) => [g, i < NAMED ? 9 : g.wide / apart(g, e)]).filter(g => g[0] === host || g[0] === GALAXIES[0] || g[1] > 0.002 && long(g[0]) * 9 > far && (!g[0].listed || far > 1e6)).sort((a, b) => b[1] - a[1]).slice(0, 150).map(g => g[0]); }
  return map.galaxy && !front.includes(map.galaxy) ? [map.galaxy, ...front] : front;
}
// The button to the black hole stays as long as one looks at a galaxy, so that the card keeps its height and the picture stands still.
function centreRow(far, k) {
  centreNow = map.fly ? null : starAt(map.picked)?.hole ? starAt(map.picked) : map.galaxy ? centreOf(map.galaxy) : map.at || far > 2e3 && far < 4e5 ? k : null; const e = $('keskusta'), on = !!centreNow, there = on && map.picked === centreNow.n;
  if (e.hidden === on) e.hidden = !on; if ($('aukkoon').disabled !== there) $('aukkoon').disabled = there;
}
const middle = () => { const b = heaviest(world) || { x: 0, y: 0, z: 0 }; return G3D.project(b.x, b.y, b.z); };
function nextShape(by) { if (map.fly || map.at) return; if (look.to > LY) look.to = farthest() * 3; const s = SHAPES[map.con = (map.con + by + SHAPES.length) % SHAPES.length]; map.to = facing(s.x, s.y, s.z); map.to.yaw = nearTurn(look.yaw, map.to.yaw); map.going = 1.2; sfx('valinta', 0.2); }
// The flight to a star (its number) or a galaxy: the eye turns to it and goes straight there, ever slower in light years but by even powers of ten, so that
// one sees both the stars pass and the system open. No picture is changed on the way.
const ARRIVE = 0.1;   // light years: here the star's system takes over
function fly(what) {
  const s = what.axis ? what : starAt(what); if (map.fly || what === (map.at || place)) return;
  const from = { ...G3D.eye }, way = { x: s.x - from.x, y: s.y - from.y, z: s.z - from.z }, d = Math.max(long(way), 1e-9), f = facing(way.x, way.y, way.z);
  if (s.axis) choosegalaxy(s); else choosestar(what); map.at = null; look.goal = null; if (!what) card2('Matkalla kotiin', CHART[0].about, false);
  map.fly = { s, way, d, end: Math.min(d, s.axis ? s.wide * (W > H ? 1.45 : H / W) : s.hole ? Math.max(ARRIVE, holeR(s.hole) * 110 / LY) : ARRIVE), from: { yaw: look.yaw, pitch: look.pitch }, yaw: nearTurn(look.yaw, f.yaw), pitch: clamp(f.pitch, -1.5, 1.5), long: 3 + Math.log10(1 + d) * 0.25, t: 0 };
  $('lenna').hidden = $('kotiin').hidden = true; controls(); sfx('suhahdus', 0.35, 0.5);
}
function flyOn(dt) {
  const f = map.fly, { s, way } = f, soft = k => k * k * (3 - 2 * k); f.t += dt / f.long; const k = clamp(f.t, 0, 1), a = soft(Math.min(1, k * 3)), c = clamp((k - 0.2) / 0.8, 0, 1), b = s.axis ? soft(c) : c * c, d = f.d * (f.end / f.d) ** b / f.d;
  for (const x of ['yaw', 'pitch']) look[x] = f.from[x] + (f[x] - f.from[x]) * a;
  look.eye = { x: s.x - way.x * d, y: s.y - way.y * d, z: s.z - way.z * d }; if (s.axis || s.n !== place) look.goal = s.axis ? null : { n: s.n, x: way.x * d, y: way.y * d, z: way.z * d };
  if (k < 1) return; map.fly = null; if (s.axis) { map.at = s; choosegalaxy(s); controls(); } else { arrive(s.n, f.end); look.calm = Math.max(4, 2.5 * Math.log(f.d / f.end) / f.long); }   // the same speed on into the system
}
function arrive(n, off) {
  const fresh = n !== place; if (fresh) enter(n); pick(0); followed = -1; for (const k of ['x', 'y', 'z']) off2(k);
  look.dist = Math.max(off * LY, 1); look.to = world.view; closeMap(); guideTo(n); look.low = 0.1; if (!n) lookFor(); if (!speed) setSpeed(1);
  tell(n ? 'Perillä: ' + starAt(n).name : 'Kotona taas'); sfx('nousu', 0.2);
}
const off2 = k => { off[k] = 0; };
function enter(n) { noteLight(); if (world.touched) save(); place = n; world = openPlace(n); undo.length = 0; $('kumoa').disabled = true; store('paikka', place); }
// The slider: how far off one looks from.
let sliding = false; const span = () => [farthest() * 1.12, EDGE_LY * LY];
function controls() { $('matka').hidden = !!(map.fly || map.at); $('takaisin').hidden = !!map.fly; $('kuviot').style.visibility = map.fly || map.at ? 'hidden' : ''; }
$('kauko').oninput = () => { if (!map || look.eye) return; sliding = true; const v = +$('kauko').value / 1000, [a, z] = span(); look.to = a * (z / a) ** v; };
for (const e of ['change', 'pointerup', 'pointercancel']) $('kauko').addEventListener(e, () => { sliding = false; });
function mapFrame(dt) {
  const ease = 1 - Math.exp(-dt * 6);
  if (map.fly) flyOn(dt); if (!map) return;   // arrived
  if (!look.eye) {
    if (map.to) for (const x of ['yaw', 'pitch']) look[x] += (map.to[x] - look[x]) * ease;
    moveCamera(dt); const [a, z] = span(); if (!sliding) $('kauko').value = 1000 * Math.log(look.to / a) / Math.log(z / a);
  } else aside(ease);
  G3D.draw(world, look, dt, clock, null); scaleCard(); mapOverlay(dt);
}
function mapOverlay(dt) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); const used = [], low = W > H ? H : $('tahtikortti').offsetTop, far = outside(), lines = 1 - ramp(long(G3D.eye) + 1, 6, 150), host = hostNow(), stars = far < 2e4;
  const wide = look.eye ? 0 : 2 * look.dist / LY * Math.tan((W > H ? 42 : 58) * TAU / 720) * W / H, told = wide ? 'Kuvan leveys ' + distance(wide) : ''; if ($('vuosi').textContent !== told) $('vuosi').textContent = told;
  const at = []; for (let n = 0; n < KNOWN; n++) at.push(G3D.sky(CHART[n])); if (!look.eye) at[place] = middle(); else if (map.fly && map.fly.s.n === undefined) at[place] = null; else if (starAt(place).made) at[place] = G3D.sky(starAt(place));   // the star one is at
  const c = Math.cos(look.pitch), v = [-Math.sin(look.yaw) * c, -Math.sin(look.pitch), -Math.cos(look.yaw) * c];
  if (map.going > 0) map.going -= dt; else if (!map.fly) { let top = -2; SHAPES.forEach((s, i) => { const d = s.x * v[0] + s.y * v[1] + s.z * v[2]; if (d > top) { top = d; map.con = i; } }); }
  const now = SHAPES[map.con]; if ($('kuvio').textContent !== now.name) $('kuvio').textContent = now.name; if (!map.fly && !map.at) $('kuviot').style.visibility = lines > 0.05 ? '' : 'hidden';
  cx.globalAlpha = lines; if (lines) for (const s of SHAPES) {
    cx.strokeStyle = s === now ? 'rgba(150,185,255,.6)' : 'rgba(130,160,225,.28)'; cx.lineWidth = s === now ? 1.6 : 1; cx.beginPath();
    for (const line of s.lines) line.forEach((n, i) => { const a = i && at[line[i - 1]], b = at[n]; if (a && b) { cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); } }); cx.stroke();
  }
  cx.strokeStyle = 'rgba(255,212,94,.85)'; cx.lineWidth = 1.5; cx.globalAlpha = 1 - ramp(long(G3D.eye) + 1, 100, 1500);   // a ring round the stars that have planets
  if (!map.fly && cx.globalAlpha) for (let n = 1; n < KNOWN; n++) { const p = CHART[n].worlds && at[n]; if (p) { cx.beginPath(); cx.ellipse(p[0], p[1], 10, 3.5, -0.4, 0, TAU); cx.stroke(); } }
  cx.globalAlpha = 1; const label = (name, p, size, ink, down) => { const w = name.length * size * 0.29 + 4, x = clamp(p[0], w, W - w), y = p[1] + down; if (p[0] < 0 || p[0] > W || y < 84 || y > low || discs.some(([b, q]) => q[2] * b.r > 30 && Math.hypot(q[0] - p[0], q[1] - p[1]) < q[2] * b.r && p !== q) || used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 16)) return; used.push([x, y, w]); text(name, x, y, size, ink); };
  const discs = world.bodies.map(b => [b, far < 2e4 && G3D.project(b.x, b.y, b.z)]).filter(b => b[1]);
  const ring = p => { cx.strokeStyle = '#ffd45e'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], 14, 0, TAU); cx.stroke(); }, home = heaviest(world)?.name || 'Koti';
  // the names: what is picked, where one is, then the brightest as seen from here
  const list = [], add = (n, p, rank) => { if (p) list.push([starAt(n), p, rank]); }, A = seenFrom(), e = G3D.eye, most = 10 ** (0.4 * (2.6 + exposure(far)));
  if (look.eye) for (const [b, q] of discs) if (!little(b) && b !== heaviest(world) && q[2] > 1e-3) label(b.name, q, 12, 'rgba(214,226,250,.72)', 16 + Math.min(q[2] * b.r, 60));   // the planets, when one flies among them
  if (place === 0 || stars) { if (at[place] && !(look.eye && !stars)) add(place, at[place], -8); } else if (!look.eye) add(place, at[place], -8);
  if (stars) for (let n = 0; n < STARS; n++) {
    if (n === place) continue; const i = n * 4, near = (A[i] - e.x) ** 2 + (A[i + 1] - e.y) ** 2 + (A[i + 2] - e.z) ** 2 < A[i + 3] * most, me = n === map.picked && (n || map.fly);
    if (me || near && !/^H[RID]/.test(CHART[n].name) || kept.includes(n) && host === GALAXIES[0] || n < KNOWN && CHART[n].known && far < 300 && long(e) < 3e4) add(n, n < KNOWN ? at[n] : G3D.sky(CHART[n]), me ? -9 : kept.includes(n) ? -7 : CHART[n].known && far < 300 ? CHART[n].mag / 9 - 4 : magnitude(n));
  }
  if (map.picked && map.picked !== place || stars) for (const n of new Set([map.picked, map.fly?.s.n, ...stars ? kept : []])) if (typeof n === 'string' && n !== place && apart(starAt(n), e) < 3e5) add(n, G3D.sky(starAt(n)), n === map.picked ? -9 : -7);
  const k = centreOf(host); if (k && k.n !== place && k.n !== map.picked && !map.fly && apart(k, e) < host.wide * 3) add(k.n, G3D.sky(k), -6);   // the black hole in the galaxy's middle
  centreRow(far, k);
  for (const [s, p] of list.sort((a, b) => a[2] - b[2]).slice(0, 60)) {
    const here = s.n === place && !look.eye, me = s.n === map.picked && (s.n || here) || map.fly && s === map.fly.s; if (me) ring(p);
    label(here ? (!stars ? host.name : s.n ? s.name : home) + ' (olet täällä)' : s.n ? s.name : 'Aurinko', p, 13, me ? '#ffd45e' : 'rgba(214,226,250,.85)', me ? 29 : 22);
  }
  if (far > 2e4) for (const g of foremost(far).map(g => [g, G3D.sky(g)]).filter(g => g[1] && (g[0] !== host || look.eye)).sort((a, b) => (b[0] === map.galaxy) - (a[0] === map.galaxy) || b[0].wide / b[1][2] - a[0].wide / a[1][2])) {
    const me = g[0] === map.galaxy, r = clamp(g[0].wide / g[1][2] * H * 0.45, 0, 60); if (me && r < 14) ring(g[1]); label(g[0].name, g[1], 13, me ? '#ffd45e' : 'rgba(214,226,250,.85)', (me ? 29 : 18) + r * 0.5);
  }
  if (!map.fly && lines > 0.5) for (const s of SHAPES) { const p = s !== now && toSky(s); if (p) label(s.name.toUpperCase(), p, 12, 'rgba(140,170,235,.7)', 4); }
}
const toSky = s => G3D.sky({ x: G3D.eye.x + s.x, y: G3D.eye.y + s.y, z: G3D.eye.z + s.z });   // a direction
$('kartta').onclick = () => openMap(); $('takaisin').onclick = () => { if (map.fly) return; if (look.eye) fly(place); else { look.to = map.back; closeMap(); } }; $('edellinen').onclick = () => nextShape(-1); $('seuraava').onclick = () => nextShape(1);
$('aukkoon').onclick = () => { if (centreNow) { choosestar(centreNow.n); sfx('valinta', 0.25); } };
$('lenna').onclick = () => fly(map.galaxy || map.picked); $('kotiin').onclick = () => fly(0);
