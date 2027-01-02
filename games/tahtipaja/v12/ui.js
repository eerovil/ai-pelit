'use strict';
// Tähtipaja v12: fingers, buttons, messages, sounds, saving and the main loop.
const $ = id => document.getElementById(id), c = $('c'), cx = c.getContext('2d'), KEY = 'ai-pelit:tahtipaja:';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch (e) { return d; } };
const store = (k, text) => { try { localStorage.setItem(KEY + k, text); } catch (e) { /* full or private: the game goes on unsaved */ } };
const fi = n => Math.round(n).toLocaleString('fi-FI').replace('-', '−');
const PACE = YEAR / 320;   // a year in 320 seconds at 1×: the owner found the 16 times faster start too fast

// Where the player was: 0 is home and has version 1's save; the other stars have one each (see map.js).
const placeKey = n => n ? 'tahti:' + n : 'maailma';
const placeOf = p => typeof p === 'string' && isStar(p) ? p : clamp(Math.floor(+p) || 0, 0, STARS - 1);
let place = placeOf(load('paikka', 0)), world = openPlace(place), done = load('tehtavat', []), learned = load('opittu', 0), speed = 1;
if (!Array.isArray(done)) done = [];
// A world of versions 1-3 keeps its distances and pulls if the player has built there; an untouched one starts again with the true ones.
function openPlace(n) { const w = unpack(rawText(placeKey(n))); return w && (w.touched || !w.heavy || newWorld(w.scene).heavy) ? w : n ? startStar(n) : startScene(w?.scene || 'aurinko'); }
function rawText(k) { try { return localStorage.getItem(KEY + k); } catch (e) { return null; } }
let W = 0, H = 0, DPR = 1, tool = null, toolM = 1, picked = 0, mark = null, aim = null, held = null, awake = 2, clock = 0;
const undo = [];
const remember = () => { world.fx = []; undo.push(structuredClone(world)); if (undo.length > 12) undo.shift(); $('kumoa').disabled = false; };
const takeBack = () => { world = undo.pop(); $('kumoa').disabled = !undo.length; };
let kept = load('tahdet', []); kept = Array.isArray(kept) ? kept.filter(isStar) : [];
// A star's system is saved once the player has changed something there: untouched ones come back from their number.
function keep() {
  if (!place || kept.at(-1) === place) return;
  kept = [...kept.filter(n => n !== place), place];
  while (kept.length > 40) try { { const n = kept.shift(); delete lights[n]; localStorage.removeItem(KEY + placeKey(n)); } } catch (e) { /* private */ }
  store('tahdet', JSON.stringify(kept));
}
function save() {
  if (aim || held) return; store('paikka', JSON.stringify(place)); noteLight(); saveLights(); if (world.touched) keep(); if (place && !kept.includes(place)) return;
  store(placeKey(place), pack(world));
}

// ---- Sound ----
const S = window.AiPelitAanet; S?.load(['tomahdys', 'rajahdys', 'suhahdus', 'valinta', 'naksu', 'onnistui', 'nousu', 'sade', 'tuuli']);
const last = {}; const sfx = (n, vol, rate = 1) => { if (clock - (last[n] ?? -9) < 0.12) return; last[n] = clock; S?.play(n, { vol, rate }); };

// ---- One message at a time; a finished task waits for its turn and is never written over ----
const news = []; let newsT = 0;
function tell(text, task) { if (task) news.push(text); else if (newsT <= 0 || !$('viesti').classList.contains('tehty')) show(text); }
function show(text, task) { $('viesti').textContent = text; $('viesti').className = 'nakyy' + (task ? ' tehty' : ''); newsT = task ? 3.5 : 2.6; }
function tickNews(dt) { newsT -= dt; if (newsT <= 0) { if (news.length) show(news.shift(), true); else $('viesti').classList.remove('nakyy'); } }
// The first minute teaches one thing at a time.
const LESSONS = ['Vedä: käännä · Nipistä: lähennä', 'Napauta planeettaa', 'Lisää oma planeetta ＋ Lisää ‑napista'];
function learn(n) { if (learned === n) { learned++; store('opittu', learned); } }

// ---- The camera ----
const look = { x: 0, y: 0, z: 0, yaw: 0.5, pitch: 0.62, dist: 190, to: 190, up: 0, side: 0 }, off = { x: 0, y: 0, z: 0 }; let followed = -1;
// anchor: the body the add panel was opened beside; the eye stays with it, so that it can be given a moon.
let anchor = 0, map = null; const followee = () => byId(world, picked) || byId(world, anchor) || heaviest(world);
const nearest = () => { const b = followee(); return b ? b.r * 2.7 : 8; };
// The outermost planet fits in, and a little past that the star map begins: the same view goes on (the owner's wish), with the stars
// of the sky named and to be tapped, as far as outermost(), the edge of what there is to see.
const farthest = () => { const all = heaviest(world), f = followee(), top = f && gap(f, all) > edgeOf(world) ? f : all; return clamp(3.5 * world.bodies.reduce((d, b) => little(b) || gap(b, top) > edgeOf(world) ? d : Math.max(d, gap(b, top)), 0), Math.max(900, world.view), edgeOf(world)); };
const outermost = () => EDGE_LY * LY;
function moveCamera(dt) {
  if (!byId(world, anchor)) anchor = 0;
  const b = followee() || { id: 0, x: 0, y: 0, z: 0 }, ease = 1 - Math.exp(-dt * 7);
  if (b.id !== followed) { if (!picked && !anchor) look.to = Math.max(look.to, world.view * 0.6); if (followed >= 0) for (const k of ['x', 'y', 'z']) off[k] = look[k] - b[k]; followed = b.id; }
  for (const k of ['x', 'y', 'z']) { off[k] *= (1 - ease) ** 1.7; if (Math.abs(off[k]) < look.dist * 1e-4) off[k] = 0; if (!held) look[k] = b[k] + off[k]; }
  if (look.turn != null) { look.yaw += (look.turn - look.yaw) * ease; if (Math.abs(look.turn - look.yaw) < 0.01) look.turn = null; }
  if (look.tilt != null) { look.pitch += (look.tilt - look.pitch) * ease; if (Math.abs(look.tilt - look.pitch) < 0.01) look.tilt = null; }
  look.to = clamp(look.to, nearest(), map ? outermost() : farthest() * 1.25); look.here = place; look.sky = (look.sky || 0.5) + ((map ? 1 : 0.5) - (look.sky || 0.5)) * ease;
  if (!map && look.pitch < (look.low ?? 0.1) - 1e-3) look.pitch += (0.3 - look.pitch) * ease;   // the map looks up as well
  let by = Math.log(look.to / look.dist) * ease;
  if (look.calm) { const most = look.calm * dt; if (Math.abs(by) > most) by = Math.sign(by) * most; else look.calm = 0; }   // after a flight: no faster than it was
  look.dist *= Math.exp(by);
  aside(ease);
}
function aside(ease) {   // the middle of the picture is the middle of what the panels leave free
  const panel = W > H ? 0 : map ? $('tahtikortti').offsetHeight : [$('lisays'), $('kortti')].reduce((s, e) => s + e.offsetHeight, 0) + 60, side = W > H ? $(map ? 'tahtikortti' : 'ala').offsetWidth : 0;
  look.up += (panel / 2 - look.up) * ease; look.side += (side / 2 - look.side) * ease;
}
// Close to a body, on the side the light falls on.
function closeUp(b) {
  look.to = b.r * (b.kind === 'hole' ? 11 : b.kind === 'neutron' ? 16 : b.ring ? 7 : 5); look.turn = look.tilt = null; look.low = 0.1; const s = brightest(world, b);
  if (s !== b) { const to = Math.atan2(s.x - b.x, s.z - b.z) + 0.75; look.turn = look.yaw + Math.atan2(Math.sin(to - look.yaw), Math.cos(to - look.yaw)); }
}
function zoom(f) {
  if (beside) { beside.t = null; look.to = clamp(look.to * f, beside.small.r * 2.7, bothFit() * 3); return; }
  if (look.eye) return; if (map) f **= look.to > 2e4 && look.to < LY / 2 ? 3 : 1.8;   // out to the stars there is nothing to see for long
  const to = look.to * f; look.to = clamp(to, nearest(), map ? outermost() : farthest() * 1.25);
  if (map && f < 1 && to < farthest() * 1.1) closeMap(); else if (!map && f > 1 && to > farthest() * 1.25 && !tool) openMap(to);
}

// ---- Words about a body ----
const ICE = -18, BOIL = 100;
function state(b, T = b.T) {
  if (b.kind === 'star') return 'Tähti, pinta ' + fi(T) + ' °C';
  if (b.kind === 'neutron') return 'Neutronitähti: räjähdyksen ydin';
  if (b.giant) return 'Jättimäinen musta aukko: ' + sunsOf(b.m / 2000) + ' Aurinkoa';
  if (b.kind === 'hole') return 'Musta aukko: mikään ei pääse pois';
  const deg = fi(T) + ' °C';
  if (b.kind === 'gas') return deg + ' · kaasujätti' + (b.m > IGNITE * 0.4 ? ', melkein tähti' : '');
  if (b.kind === 'comet') return deg + ' · jäätä ja pölyä';
  return deg + ' · ' + (T > 700 ? 'pinta on laavaa' : b.water < 0.02 ? 'kuiva' : T > BOIL ? 'meret kiehuvat pois' : T < ICE ? 'meret jäässä' : 'meret sulina') + (b.life >= CITY ? ', kaupunkeja' : b.life >= GREEN ? ', elämää' : '');
}
const range = b => ({ rock: [0.002, 12], comet: [0.002, 0.02], gas: [0.05, 400], star: [160, 12000], neutron: [500, COLLAPSE], hole: b.giant ? [b.m / 2, b.m * 2] : [500, 20000] })[b.kind];
const toSlide = (m, [a, z]) => Math.round(Math.log(m / a) / Math.log(z / a) * 1000), fromSlide = (v, [a, z]) => a * (z / a) ** (v / 1000);
function pick(id) { if (mark && mark.id !== id) dropMark(); picked = id; setPush(false); if (id) { shutTool(); learn(1); guide = ''; } card(true); awake = 2; }
function card(fresh) {
  const b = byId(world, picked); if (!b) { picked = 0; if (mark) dropMark(); } $('kortti').hidden = !b; if (!b) return;
  const put = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  $('laskeudu').disabled = !landable(b); $('laskeudu').hidden = b.kind === 'star'; $('vertaa').hidden = b.kind !== 'star'; $('vertaa').disabled = !comparable(b); $('kokoa').disabled = !!b.giant; put('laskeudu', mark ? 'Laskeudu tähän' : 'Laskeudu'); put('nimi', b.name); put('tila', state(b)); put('lahelle', look.to < b.r * 9 ? 'Kauas' : 'Lähelle');
  if (fresh || !sizing) $('kokoa').value = toSlide(b.m, range(b));
}

// ---- Adding ----
function openTool() {
  const b = byId(world, picked); anchor = b && !massive(b) ? b.id : 0; pick(0); card(); $('lisays').hidden = false; chooser(true);
  const p = anchor && ruler(world, b); if (p) { const room = Math.min(hillOf(world, b, p) * 0.5, plump(b) * 10); look.to = Math.max(look.to, room / (W > H ? 0.3 : 0.25)); }   // a moon's farthest orbit fits in
}
function closeTool() { if (byId(world, anchor)) pick(anchor); else shutTool(); }
function shutTool() { anchor = 0; tool = null; aim = null; G3D.ahead?.(world, null); $('lisays').hidden = true; }
function chooser(open) { $('lajit').hidden = !open; $('koko').hidden = open; $('lisays').querySelector('p').hidden = open; }
function choose(type) { tool = type; const k = TYPES[type]; toolM = k.m; $('laji').textContent = k.icon + ' ' + k.name; $('uusikoko').value = toSlide(toolM, [k.min, k.max]); chooser(false); sfx('valinta', 0.25); }
const iconButton = (k, onclick) => { const b = document.createElement('button'), i = document.createElement('i'); i.textContent = k.icon; b.append(i, k.name); b.onclick = onclick; return b; };
$('lajit').replaceChildren(...Object.entries(TYPES).map(([id, k]) => iconButton(k, () => choose(id))));
$('uusikoko').oninput = () => { const k = TYPES[tool]; toolM = fromSlide(+$('uusikoko').value, [k.min, k.max]); };
$('laji').onclick = () => chooser(true); $('sulje').onclick = closeTool;
$('lisaa').onclick = () => { if ($('lisays').hidden) openTool(); else closeTool(); };

// ---- Pushing the picked body: the throw's finger, arrow and path, on a body that is there already ----
let pushing = false;
function setPush(on) { pushing = on; $('tonaise').textContent = on ? 'Peru' : 'Tönäise'; $('tonaise').className = on ? 'valittu' : ''; $('ohje').hidden = !on; }
$('tonaise').onclick = () => { setPush(!pushing); sfx('valinta', 0.25); awake = 2; };

function startAim(x, y) {
  if (pushing) { const b = byId(world, picked); if (b) aim = { b, push: true, x0: x, y0: y, x, y, far: 0, v: null, path: null }; return; }
  if (world.bodies.length >= MAX) { tell('Avaruus on täynnä. Poista ensin jotain.'); return; }
  const f = followee(), g = G3D.ground(x, y, f ? f.y : 0); if (!g) return;
  let at = { x: g.x, y: f ? f.y : 0, z: g.z }; const on = bodyAt(x, y, 20);
  if (on && on.m > toolM * 2) at = moonSpot(world, on);
  const b = makeBody(world, tool, { m: toolM, ...at }); world.next--;   // the real one gets the same number, and so the same looks
  aim = { b, x0: x, y0: y, x, y, far: 0, v: null, path: null }; foreseeAim();
}
function foreseeAim() {
  const o = round(world, aim.b), full = (o ? o.v : 15) * (aim.push ? 0.5 : 1); let v = o ? { x: o.x * o.v, z: o.z * o.v } : { x: 0, z: 0 };
  if (aim.far >= 12) {
    const a = G3D.ground(aim.x0, aim.y0, aim.b.y), g = G3D.ground(aim.x, aim.y, aim.b.y), px = Math.hypot(aim.x - aim.x0, aim.y - aim.y0);
    if (a && g) { const dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz) || 1, s = Math.min(px / 90, 2.5) * full; v = aim.v = { x: dx / d * s, z: dz / d * s }; }
  }
  if (aim.push && !aim.v) return;
  const close = Math.min(...world.bodies.map(o => o.id === aim.b.id ? Infinity : gap(o, aim.b)));
  aim.wide = aim.v ? Math.min(9 / G3D.project(aim.b.x, aim.b.y, aim.b.z)?.[2] || 0, close / 3) : 0;   // nine pixels: a finger's aim, but not what is beside it from the start
  aim.path = foresee(world, aim.b, v.x, v.z, aim.push, aim.wide); G3D.ahead(world, aim.path);
}
function finishAim() {
  if (aim.dirty) foreseeAim(); const { b, v, push, wide } = aim; aim = null; G3D.ahead(world, null);
  if (push) { if (v) { remember(); shove(world, b, v.x, v.z); b.wide = wide; setPush(false); sfx('suhahdus', 0.3, 0.8); } return; }
  remember();
  const made = add(world, tool, b.m, b.x, b.y, b.z, v, wide); learn(2); sfx('suhahdus', 0.25, clamp(1.3 - Math.log10(b.m + 1) * 0.2, 0.5, 1.3));
  if (made) G3D.flash(made.x, made.y, made.z, made.r * 1.5, [0.5, 0.7, 1], 0.5);
  // a moon too near its planet to be told from it here: one goes closer
  const p = made && byId(world, made.parent), d = p && gap(made, p); if (p && !massive(p) && d * G3D.project(p.x, p.y, p.z)?.[2] < 30) { anchor = p.id; look.to = d / 0.15; }
  events();
}

// ---- Moving the picked body with a finger ----
function startMove(b, x, y) { const g = G3D.ground(x, y, b.y); if (!g) return; remember(); held = { id: b.id, dx: b.x - g.x, dz: b.z - g.z, moons: moonsOf(world, b).map(o => o.id), moved: false }; }
function moveTo(x, y) {
  const b = byId(world, held.id), g = b && G3D.ground(x, y, b.y); if (!g) return;
  const nx = g.x + held.dx, nz = g.z + held.dz; if (Math.hypot(nx - look.x, nz - look.z) > edgeOf(world) / 2) return;
  carry(world, b, nx, b.y, nz, held.moons.map(id => byId(world, id))); held.moved = true;
}
function endMove(cancel) {
  const h = held; held = null; if (!h) return;
  if (cancel || !h.moved) { takeBack(); followed = world.bodies.length ? followed : -1; return; }
  const b = byId(world, h.id); settle(world, b, h.moons.map(id => byId(world, id))); for (const k of ['x', 'y', 'z']) off[k] = look[k] - b[k]; sfx('suhahdus', 0.2);
}

// ---- Fingers ----
const fingers = new Map(); let spotTold = false; let gesture = null;
function bodyAt(x, y, slack) {
  let best = null, top = Infinity;
  for (const b of world.bodies) { const p = G3D.project(b.x, b.y, b.z); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y) - p[2] * b.r, s = d - Math.log(b.m + 1) * 1.5; if (d < slack && s < top) { top = s; best = b; } }
  return best;
}
const spot = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
c.addEventListener('pointerdown', e => {
  if (!G3D.ready || !W) return; const [x, y] = spot(e); fingers.set(e.pointerId, { x, y }); awake = 2; try { c.setPointerCapture(e.pointerId); } catch (_) { /* a made-up finger of a test */ }
  gesture = { x0: x, y0: y, far: 0, t: e.timeStamp, pinch: fingers.size > 1 };
  if (gesture.pinch) { if (aim) { aim = null; G3D.ahead(world, null); } if (held) endMove(true); return; }
  if (map || land || beside) return; if (tool || pushing) startAim(x, y); else { const b = byId(world, picked), p = b && G3D.project(b.x, b.y, b.z); const big = p ? p[2] * b.r : 0; gesture.grab = !!p && big < 60 && Math.hypot(p[0] - x, p[1] - y) < Math.max(30, big); }   // a globe that fills the view is turned, not moved: the view follows it, so one would not see it leave
});
c.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f || !gesture) return; const [x, y] = spot(e), dx = x - f.x, dy = y - f.y; awake = 2;
  if (gesture.pinch) {
    if (land && [...fingers.keys()].some(k => k >= 9000)) { f.x = x; f.y = y; landTurn(dx, dy); return; }   // a key of nappaimet.js turns, and the mouse too
    const two = [...fingers.values()], wide = () => Math.hypot(two[0].x - two[1].x, two[0].y - two[1].y), was = two.length > 1 ? wide() : 0; f.x = x; f.y = y;
    if (two.length > 1) { if (was > 8 && wide() > 8) { if (land) landZoom(was / wide()); else { zoom(was / wide()); if (!look.eye && !look.calm) look.dist = look.to; } } (map ? mapTurn : land ? landTurn : turn)(dx / 2, dy / 2); learn(0); } return;
  }
  f.x = x; f.y = y; gesture.far = Math.max(gesture.far, Math.hypot(x - gesture.x0, y - gesture.y0));
  if (map || land) { if (gesture.far > 10) (map ? mapTurn : landTurn)(dx, dy); return; }
  if (aim) { aim.x = x; aim.y = y; aim.far = gesture.far; aim.dirty = true; }
  else if (held) moveTo(x, y);
  else if (gesture.far > 10 && gesture.grab) { startMove(byId(world, picked) || {}, gesture.x0, gesture.y0); if (held) moveTo(x, y); else gesture.grab = false; }
  else if (gesture.far > 10 && !tool) { turn(dx, dy); learn(0); }
});
function turn(dx, dy) { look.turn = look.tilt = null; look.yaw -= dx * 0.0075; look.pitch = clamp(look.pitch + dy * 0.006, look.low ?? 0.1, 1.5); }
function lift(e) {
  if (!fingers.delete(e.pointerId)) return; const g = gesture; awake = 2; if (!fingers.size) gesture = null;
  if (!g || g.pinch) return;
  if (map) { if (e.type === 'pointerup' && g.far <= 10) mapTap(...spot(e)); return; }
  if (land || beside) return;
  if (e.type === 'pointercancel') { aim = null; G3D.ahead(world, null); endMove(true); return; }
  if (aim) finishAim(); else if (held) endMove(); else if (g.far <= 10 && !tool && e.timeStamp - g.t < 600) { const b = bodyAt(...spot(e), 26); if (markSpot(b, ...spot(e))) return; if (mark) dropMark(); if (b) sfx('valinta', 0.25); pick(b ? b.id : 0); }
}
c.addEventListener('pointerup', lift); c.addEventListener('pointercancel', lift);
// A button tapped while another finger drags a body: the move ends there first, so undo and delete see a whole world. A push is dropped.
document.addEventListener('pointerdown', e => { if ((held || aim?.push) && e.target !== c) { if (held) endMove(); else { aim = null; G3D.ahead(world, null); } gesture = null; } }, true);
c.addEventListener('wheel', e => { (land ? landZoom : zoom)(Math.exp(e.deltaY * 0.0012)); awake = 2; e.preventDefault(); }, { passive: false });

// ---- Buttons ----
let sizing = null;   // 'over': the star exploded under the finger, which does nothing more. the range the drag began with: a gas giant that lights up under the finger must not jump to a star's range
$('kokoa').oninput = () => { const b = byId(world, picked); if (!b || sizing === 'over') return; if (!sizing) { sizing = range(b); remember(); } resize(world, b, Math.max(fromSlide(+$('kokoa').value, sizing), range(b)[0])); if (world.fx.some(f => f.what === 'nova')) sizing = 'over'; events(); awake = 2; };
for (const e of ['change', 'pointerup', 'pointercancel']) $('kokoa').addEventListener(e, () => { sizing = null; });
$('poista').onclick = () => { remember(); world.bodies = world.bodies.filter(b => b.id !== picked); world.touched = true; sfx('naksu', 0.3); pick(0); };
$('kiinni').onclick = () => pick(0);
$('lahelle').onclick = () => { const b = byId(world, picked); if (b) { if (look.to < b.r * 9) look.to = world.view; else { closeUp(b); if (landable(b) && !spotTold) { spotTold = true; tell('Napauta paikkaa, johon laskeudut'); } } awake = 2; } };
$('kumoa').onclick = () => { if (!undo.length) return; takeBack(); sfx('naksu', 0.3); card(true); awake = 2; };
$('kumoa').disabled = true;
let land = null;   // on the ground: see ground.js
let beside = null, guide = '';   // a star beside the Sun, and what to do at the special star one is at: see special.js
// The speed chosen last is kept while the time is stopped.
const REALTIME = 320 / 31557600, SPEEDS = [REALTIME, 1 / 64, 1 / 16, 1 / 4, 1, 4, 16, 64, 256, 1024]; let pace = 1;   // REALTIME: a year takes a year
// The fastest pace (16 at most) at which a day there lasts at least s seconds.
const calmest = (b, s) => SPEEDS.findLast(v => v <= 16 && b && TAU / Math.abs(b.spin) / PACE / v >= s) ?? REALTIME;
function setSpeed(s) {
  speed = s; if (s) pace = s; const i = SPEEDS.indexOf(pace); $('nopeus').textContent = pace === REALTIME ? 'reaali-aika' : (pace < 1 ? '1/' + 1 / pace : pace) + '×'; $('nopeus').className = pace === REALTIME || pace > 999 || pace < 0.05 ? 'pitka' : ''; $('hitaammin').disabled = !i; $('nopeammin').disabled = i === (land ? SPEEDS.indexOf(calmest(byId(world, land.id), 3)) : SPEEDS.length - 1);
  $('seis').textContent = s ? '⏸' : '▶'; $('seis').className = s ? '' : 'valittu'; $('seis').setAttribute('aria-label', s ? 'Pysäytä aika' : 'Jatka aikaa'); awake = 2;
}
$('seis').onclick = () => setSpeed(speed ? 0 : pace); $('hitaammin').onclick = () => { setSpeed(SPEEDS[SPEEDS.indexOf(pace) - 1]); if (speed === REALTIME) tell('Reaaliaika: vuosi kestää vuoden'); }; $('nopeammin').onclick = () => setSpeed(SPEEDS[SPEEDS.indexOf(pace) + 1]);
function begin(w) { guide = ''; $('lehti').hidden = true; remember(); keep(); world = w; shutTool(); pick(0); look.to = world.view; if (w.scene === 'tyhja') openTool(); if (!speed) setSpeed(1); save(); }
function sheet(title, items) { $('otsikko').textContent = title; $('lista').replaceChildren(...items); $('lehti').hidden = false; }
$('tehtavat').onclick = () => sheet('Tehtävät', TASKS.map(t => { const p = document.createElement('p'); p.textContent = t.text; if (done.includes(t.id)) p.className = 'tehty'; return p; }));
$('maailmat').onclick = () => sheet('Aloita uusi maailma', [...(place ? [iconButton({ name: starInfo(place).name + ' alusta', icon: '🔄' }, () => begin(startStar(place)))] : []), ...Object.entries(SCENES).filter(([, s]) => s.icon).map(([id, s]) => iconButton(s, () => begin(startScene(id))))]);
$('lehtikiinni').onclick = () => { $('lehti').hidden = true; awake = 2; };
const stars = () => { $('tehtavat').textContent = '⭐ ' + done.length + '/' + TASKS.length; };

// ---- What the world tells ----
const LIVES = { life: 'maa alkoi vihertää', city: 'kaupunkien valot syttyivät', dark: 'kaupunkien valot sammuivat', dead: 'elämä sammui' };
function events() {
  for (const t of doneNow(world, done)) { done.push(t.id); store('tehtavat', JSON.stringify(done)); stars(); tell('⭐ ' + t.text, true); sfx('onnistui', 0.3); }
  for (const f of world.fx) {
    const s = f.size || 0.01, heavy = s / TRUE[(f.b || f.a || { kind: 'rock' }).kind], loud = clamp(0.12 + heavy * 0.12, 0.1, 0.4);
    if (f.what === 'hit') { G3D.flash(f.x, f.y, f.z, s * 2.4, [1, 0.6, 0.25]); sfx('tomahdys', loud, clamp(1.3 - heavy * 0.35, 0.5, 1.3)); if (f.b.kind === 'comet' && f.now.kind === 'rock') tell(f.now.name + ' sai vettä'); if (land?.id === f.now.id && f.now.kind === land.kind && byId(world, land.id)) struck(f); }
    if (f.what === 'shatter') { G3D.flash(f.x, f.y, f.z, s * 2.6, [1, 0.75, 0.45], 1.3); sfx('rajahdys', 0.3, 0.8); tell(f.a.name + ' ja ' + f.b.name + ' hajosivat'); }
    if (f.what === 'swallow') { G3D.flash(f.x, f.y, f.z, s * 3, f.a.kind === 'hole' ? [0.7, 0.5, 1] : [1, 0.8, 0.4]); sfx('tomahdys', loud, 0.6); if (f.torn && f.b.kind === 'star') { tell(f.b.name + ' tuli liian lähelle mustaa aukkoa ja repesi kaasuksi'); watchTear(f.now); } else if (big(f.b) || f.b.kind === 'star') tell(f.a.name + ' nielaisi: ' + f.b.name); }
    if (f.what === 'ignite') { G3D.flash(f.x, f.y, f.z, s * 3, [1, 0.5, 0.2], 1.6); sfx('nousu', 0.25, 0.7); tell(f.a.name + ' syttyi tähdeksi!'); }
    if (f.what === 'nova') { noteLight(world, place, true); G3D.flash(f.x, f.y, f.z, 60, [0.9, 0.95, 1], 4); sfx('rajahdys', 0.4, 0.45); if (land && byId(world, land.id)) boom(f.x, f.y, f.z, 1); tell(f.a.name + ' räjähti supernovana!'); if (followee() === f.a) look.to = Math.max(look.to, world.view); }
    if (f.what === 'gone' && (f.a.touched || f.a.home || f.a.id === picked)) tell(f.a.name + ' tuhoutui');
    if (f.what in LIVES && (f.a.touched || f.a.home || f.a.id === picked)) tell(f.a.name + ': ' + LIVES[f.what]);
    if (f.what === 'collapse') { G3D.flash(f.x, f.y, f.z, s * 4, [0.8, 0.85, 1], 2.2); sfx('rajahdys', 0.35, 0.55); tell(f.a.name + ' romahti mustaksi aukoksi!'); }
    if (f.what === 'dry' && (f.a.touched || f.a.home || f.a.id === picked)) tell(f.a.name + ': meret kiehuivat pois');
    // the eye stays with what is left
    if (f.b && f.now && f.b.id === picked) pick(f.now.id);
    if (f.what === 'shatter' && (f.a.id === picked || f.b.id === picked)) { pick(world.bodies.reduce((a, b) => gap(b, f) < gap(a, f) ? b : a).id); look.to *= 2; }
  }
  world.fx = []; if (land && byId(world, land.id)?.kind !== land.kind) leaveGround();
}

// ---- Over the picture: names, the ring round the picked one, the throw ----
const text = (s, x, y, size, col) => { cx.font = '600 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.fillStyle = col; cx.fillText(s, x, y); };
function pill(s, x, y) { cx.font = '700 14px system-ui,sans-serif'; const w = cx.measureText(s).width / 2 + 10; x = clamp(x, w + 6, W - w - 6); y = Math.max(y, 120); cx.fillStyle = 'rgba(16,24,43,.9)'; cx.fillRect(x - w, y - 18, w * 2, 26); text(s, x, y, 14, '#fff'); }
function overlay() {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (G3D.lost()) { text('Kuva katosi hetkeksi. Maailma odottaa.', W / 2, H * 0.4, 16, '#fff'); return; }
  if (fade) { const s = 1 + (1 - fade) * (land?.to ? 0.25 : 0); cx.globalAlpha = fade * fade * (3 - 2 * fade); cx.drawImage(before, W / 2 * (1 - s), H / 2 * (1 - s), W * s, H * s); cx.globalAlpha = 1; }
  if (land && land.k < 1) return;   // no names in flight
  drawMark(); const thick = land && scapeOf(byId(world, land.id)).thick, used = [], floor = H - $('ala').offsetHeight * (W > H ? 0 : 1);
  for (const b of [...world.bodies].sort((a, b) => (b.id === picked) - (a.id === picked) || b.m - a.m)) {
    if (land && (!G3D.risen(b) || thick && b.kind !== 'star' || land.storm > 0.5)) continue; const p = G3D.project(b.x, b.y, b.z); if (!p) continue; const r = p[2] * (land ? skyR(b) : b.r), me = !land && b.id === picked, hole = b.kind === 'hole';   // nothing is written over a hole seen near by
    if (me) { cx.strokeStyle = '#ffd45e'; cx.lineWidth = 2; cx.beginPath(); cx.arc(p[0], p[1], Math.max(r * 1.16 + 3, 13), 0, TAU); if (r < (hole ? 9 : 45)) cx.stroke(); }
    if (used.length > 11 || r > (hole ? 14 : 70) || p[0] < 0 || p[0] > W || p[1] < 60 || p[1] > floor || b.kind === 'comet' && !me) continue;
    const up = !me && !massive(b) && byId(world, b.parent), q = up && !massive(up) && G3D.project(up.x, up.y, up.z); if (q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 14) continue;   // a moon not told from its planet here
    const x = p[0], y = p[1] + Math.max(hole ? r * 2.6 : r, me ? 13 : 4) + 14, w = b.name.length * 3.6 + 4;
    if (used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 15)) continue;
    used.push([x, y, w]); if (land) text(b.name, x + 1, y + 1, 12, 'rgba(0,0,0,.6)'); text(b.name, x, y, 12, me ? '#ffd45e' : land ? '#fff' : 'rgba(214,226,250,.72)');
  }
  markLight(); const b = aim ? aim.b : held && byId(world, held.id); if (!b) return;
  const p = G3D.project(b.x, b.y, b.z); if (!p) return;
  const T = warmth(world, b), warm = massive(b) || aim?.push ? '' : state(b, T).split(', ')[0];
  if (aim) {
    cx.fillStyle = aim.push ? 'transparent' : css(colour({ ...b, T })); cx.beginPath(); cx.arc(p[0], p[1], Math.max(p[2] * b.r, 4), 0, TAU); cx.fill();
    if (aim.v) { const a = Math.atan2(aim.y - aim.y0, aim.x - aim.x0), q = [p[0] + aim.x - aim.x0, p[1] + aim.y - aim.y0]; cx.strokeStyle = cx.fillStyle = '#ffd45e'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(p[0], p[1]); cx.lineTo(...q); cx.stroke(); cx.beginPath(); cx.moveTo(q[0] + Math.cos(a) * 9, q[1] + Math.sin(a) * 9); for (const s of [2.4, -2.4]) cx.lineTo(q[0] + Math.cos(a + s) * 9, q[1] + Math.sin(a + s) * 9); cx.fill(); }
  }
  const hit = aim && aim.path?.hit && byId(world, aim.path.hit);
  const words = hit ? 'Osuu: ' + hit.name : warm; if (words) pill(words, p[0], p[1] - Math.max(p[2] * b.r, 20) - 26);
}

// ---- The main loop ----
function onResize() { W = c.clientWidth; H = c.clientHeight; DPR = Math.min(devicePixelRatio || 1, 2); c.width = W * DPR; c.height = H * DPR; if (W && H) G3D.resize?.(W, H); awake = 2; }
// Runs the world by dt seconds of the player's time, in even pieces; a phone too slow for them all runs the world slower.
let owed = 0;   // in real time a picture's share is too short a step to take: it is saved up
function advance(dt, limit = Infinity) { if ((owed += dt * speed * PACE) < 1e-5) { events(); return; } const t0 = performance.now(), fast = speed > 64 && world.dust.n < 600, h = fast ? 0.08 : 0.02; let n = 0;
  world.calm = 18 / (speed * PACE); let left = owed; owed = 0; for (; left > 1e-9; left -= h) { step(world, Math.min(left, h), fast ? 0.04 : STEP); if (fast && ++n % 2 === 0) G3D.trace(world); if (performance.now() - t0 > limit) break; } events(); }
let prevT = 0, saveT = 0, sized = false;
function frame(now) {
  requestAnimationFrame(frame); const dt = clamp(now / 1000 - prevT, 0, 0.1); prevT = now / 1000;
  if (G3D.failed) { $('vika').hidden = false; for (const id of ['yla', 'ala', 'vuosi', 'neuvo']) $(id).hidden = true; return; }
  if (!G3D.ready || window.HOLD || document.readyState === 'loading') return;   // over a slow connection the last files are still on their way
  if (!sized) { sized = true; onResize(); }
  tickFrame(dt);
}
// A star is torn in a blink, in a place too small to see: time slows and the eye goes there, and both come back after a while or when
// the player takes the speed in hand. watched: null, or { w (the world), pace, to, me, at (what to go back to: speed, distance, the picked body, the anchor), near, left (seconds) }.
const SHOW = 20; let watched = null;
function watchTear(hole) {
  const q = world.torn.findLast(q => q.id === hole.id); if (!q || land || map || beside || !speed) return; const near = Math.hypot(...q.at) * 9;
  const me = watched ? watched.me : picked, at = watched ? watched.at : anchor; pick(0);   // it also gives back the speed a marked spot had slowed
  watched = { w: world, pace: watched ? watched.pace : pace, to: watched ? watched.to : look.to, me, at, near, left: SHOW }; anchor = hole.id; look.to = near; look.tilt = 0.8; setSpeed(Math.min(pace, SPEEDS[1])); q.t = world.t + speed * PACE * 1.2;   // it waits until the eye is there
}
const unwatch = () => { if (watched) { pace = watched.pace; watched = null; } };   // the player goes on to something that sets the speed itself
function watchOn(dt) {
  const o = watched; if (!o) return; if (o.w !== world || land || map || speed && speed !== SPEEDS[1]) { watched = null; if (o.w !== world && pace === SPEEDS[1]) { pace = o.pace; setSpeed(speed ? pace : 0); } return; }
  if (!speed || (o.left -= dt) > 0) return; watched = null; setSpeed(o.pace); if (Math.abs(look.to / o.near - 1) > 0.01 || picked) return;
  if (byId(world, o.me)) pick(o.me); else if (!o.me) anchor = o.at; look.to = o.to;
}
let drift = 0;   // the clouds' own clock: slow when the time is slow (the owner's wish), still when it stands
function tickFrame(dt) {
  clock += dt; drift += dt * (speed && clamp(speed / 4, 0.1, 1)); tickNews(dt); if (G3D.lost()) { overlay(); return; }
  if (!beside) lightFrame(dt); if (map) { mapFrame(dt); return; }
  if (beside) { besideFrame(dt); return; }
  const still = aim || held || land && land.k !== land.to || !$('lehti').hidden; if (speed && !still) { advance(dt, speed > 64 ? 14 : 8); awake = 2; }
  if ((awake -= dt) < 0) return;   // a stopped world is not drawn again and again
  if (aim && aim.dirty) { aim.dirty = false; foreseeAim(); }
  watchOn(dt); moveCamera(dt); flyLand(dt); walk(dt); weatherTick(dt); G3D.draw(world, look, dt, clock, land); overlay(); card();
  const year = (place ? starInfo(place).name + ' · ' : '') + 'Vuosi ' + (Math.floor(world.t / YEAR) + 1) + (land ? ' · ' + byId(world, land.id).name + ', ' + fi(warmAt(byId(world, land.id), land.dir)) + ' °C' : ''); if ($('vuosi').textContent !== year) $('vuosi').textContent = year;
  const hint = !$('kortti').hidden || !$('lisays').hidden || land ? '' : lightHint() || guide || LESSONS[learned] || ''; if (hint && $('neuvo').textContent !== hint) $('neuvo').textContent = hint; $('neuvo').className = hint ? 'nakyy' : '';
  if ((saveT += dt) > 5) { saveT = 0; save(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', save);
addEventListener('resize', onResize); if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);
look.to = look.dist = world.view; look.dist *= 1.5; stars(); setSpeed(1); onResize(); requestAnimationFrame(frame);
