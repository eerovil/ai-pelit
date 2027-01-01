'use strict';
// Tähtipaja v2: the star map, the flight to another star and the change of system. map: null, or
// { look (a camera of its own), picked (star), fly: null | { from, t } }. The world's time stands still meanwhile.
let CHART = null;
function openMap() {
  if (map || !G3D.ready) return; if (held) endMove(true); shutTool(); pick(0); save(); CHART = CHART || Array.from({ length: STARS }, (_, n) => starInfo(n));
  const s = CHART[place]; map = { look: { x: s.x, y: s.y, z: s.z, yaw: look.yaw, pitch: 0.7, dist: 8, up: H * 0.1, side: 0 }, to: 80, picked: 0, fly: null }; gesture = null;
  document.body.className = 'kartalla'; $('tahtikortti').hidden = false; choosestar(place); sfx('suhahdus', 0.2, 0.7);
}
function closeMap() { map = null; gesture = null; document.body.className = ''; $('tahtikortti').hidden = true; awake = 2; }
function choosestar(n) {
  const s = CHART[n]; map.picked = n; $('tahti').textContent = s.name + (s.away ? ' · ' + s.away : '');
  $('tahdesta').textContent = n === place ? 'Olet täällä. Napauta toista tähteä.' : kept.includes(n) ? s.about.replace('Kukaan ei ole vielä käynyt katsomassa, mitä siellä on.', 'Sinun muokkaamasi.') : s.about;
  $('lenna').hidden = n === place; awake = 2;
}
function mapZoom(f) { if (map.fly) return; map.to = clamp(map.to * f, 5, 260); if (map.to <= 5 && f < 1) closeMap(); awake = 2; }
function mapTap(x, y) {
  if (map.fly) return; let best = -1, top = 30;
  for (const s of CHART) { const p = G3D.project(s.x, s.y, s.z); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y) - (s.away || !s.n ? 8 : 0); if (d < top) { top = d; best = s.n; } }
  if (best >= 0) { choosestar(best); sfx('valinta', 0.25); }
}
// The flight: over the map to the star, and then from far off into its system.
function mapFrame(dt) {
  const l = map.look, ease = 1 - Math.exp(-dt * 6), f = map.fly;
  if (f) {
    f.t += dt / 1.8; const k = clamp(f.t, 0, 1), e = k * k * (3 - 2 * k), s = CHART[map.picked]; for (const a of ['x', 'y', 'z']) l[a] = f.from[a] + (s[a] - f.from[a]) * e; l.dist = f.from.dist * (1.2 / f.from.dist) ** (k * k);
    if (k === 1) { arrive(map.picked); return; }
  } else l.dist *= (map.to / l.dist) ** ease;
  const wide = W > H; l.side = wide ? $('tahtikortti').offsetWidth / 2 : 0; l.up = wide ? 0 : $('tahtikortti').offsetHeight / 2;
  G3D.drawMap(CHART, l, dt); mapOverlay();
}
function arrive(n) {
  place = n; world = openPlace(n); undo.length = 0; $('kumoa').disabled = true; followed = -1; for (const k of ['x', 'y', 'z']) off[k] = 0;
  look.yaw = map.look.yaw; look.to = world.view; look.dist = 1500; closeMap(); if (!speed) setSpeed(1); store('paikka', place);
  const s = starInfo(n); tell(n ? 'Perillä: ' + s.name : 'Kotona taas'); sfx('nousu', 0.2);
}
function mapOverlay() {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); const used = [], floor = W > H ? H : $('tahtikortti').offsetTop;
  const rank = s => s.n === map.picked ? 0 : s.n === place ? 1 : !s.n ? 2 : s.away ? 3 : kept.includes(s.n) ? 4 : 5;
  for (const s of CHART.filter(s => rank(s) < 5).sort((a, b) => rank(a) - rank(b))) {
    const p = G3D.project(s.x, s.y, s.z); if (!p || p[0] < 0 || p[0] > W || p[1] < 60 || p[1] > floor) continue; const me = s.n === map.picked;
    if (me) { cx.strokeStyle = '#ffd45e'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], 14, 0, TAU); cx.stroke(); }
    const name = s.n === place && !me ? s.name + ' (olet täällä)' : s.name, w = name.length * 3.8 + 4, x = clamp(p[0], w, W - w), y = p[1] + 29; if (used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 16)) continue;
    used.push([x, y, w]); text(name, x, y, 13, me ? '#ffd45e' : 'rgba(214,226,250,.85)');
  }
}
$('kartta').onclick = openMap; $('takaisin').onclick = closeMap;
$('lenna').onclick = () => { if (map.fly || map.picked === place) return; map.fly = { from: { ...map.look }, t: 0 }; $('lenna').hidden = true; sfx('suhahdus', 0.35, 0.5); };
