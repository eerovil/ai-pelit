'use strict';
// Kameleontti v10 (#713, #971, #1033, #1040, #1047): the fingers, the paint view, the menus, the saves, the sounds, the 2D layer
// over the 3D picture and the main loop. Alone the phone runs the whole round; with friends net.js does.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, SAFE_T = 0, SAFE_B = 0, SAFE_L = 0, SAFE_R = 0, LAND = false, wasLand = null;
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect(), cs = getComputedStyle($('safe'));
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  SAFE_T = parseFloat(cs.paddingTop) || 0; SAFE_B = parseFloat(cs.paddingBottom) || 0; SAFE_L = parseFloat(cs.paddingLeft) || 0; SAFE_R = parseFloat(cs.paddingRight) || 0;
  LAND = W > H; document.body.classList.toggle('land', LAND);
  G3D.resize();
  if (LAND !== wasLand) { wasLand = LAND; letGo(); }
}
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:kameleontti:*) ----
const KEY = 'ai-pelit:kameleontti:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const count = v => Math.max(0, Math.floor(+v) || 0);
const wins = { piilo: count(load('voitot-piilo', 0)), etsii: count(load('voitot-etsija', 0)) };
let pickMode = load('tila', 'maalaus') === 'esine' ? 'esine' : 'maalaus', pickRole = load('rooli', 'piilo') === 'etsii' ? 'etsii' : 'piilo';
// The map: one the player picked, or drawn by lot and then never the same twice in a row.
const RANDOM = 'satunnainen', MAP_PICKS = [RANDOM, ...Object.keys(MAPS)];
let pickMap = MAP_PICKS.includes(load('kentta', RANDOM)) ? load('kentta', RANDOM) : RANDOM, lastMap = load('viime-kentta', '');
const mapLabel = id => id === RANDOM ? '🎲 Satunnainen' : MAPS[id].icon + ' ' + MAPS[id].name;
function nextMap() {
  const ids = Object.keys(MAPS).filter(id => id !== lastMap);
  lastMap = pickMap === RANDOM ? ids[Math.floor(Math.random() * ids.length)] : pickMap;
  save('viime-kentta', lastMap); return lastMap;
}
const MODE_NAME = { maalaus: '🎨 Maalaus', esine: '📦 Prop hunt' };

// ---- The outfit is the seekers': a hider is always white, painted or a thing ----
let outfit = null;
if (window.AiPelitAsut3d && window.AiPelitOutfits) outfit = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(o) { outfit = o; if (me) me.fit = o.id; } });
else $('asu').hidden = true;
const outfitId = () => outfit ? outfit.id : '';
const CPU_FITS = ['punainen', 'vihrea', 'liila', 'kurpitsa', 'musta', 'sankari', 'yosankari'], CPU_NAMES = ['Aino', 'Eetu', 'Iida', 'Leo', 'Helmi', 'Onni', 'Venla'];
function addCpus(who) { for (let i = 0; who.length < SPOTS; i++) who.push({ id: 'cpu' + i, name: CPU_NAMES[i], cpu: true, fit: CPU_FITS[i] }); return who; }

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['naksu', 'kupla', 'litsahdus', 'nousu', 'hyppy', 'gongi', 'valinta', 'voitto', 'tappio', 'pop', 'virhe']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };

// ---- The round ----
let mode = 'menu', world = null, me = null, net = null, result = null, acc = 0, endT = 0, seekTurn = new Map();
let view = { yaw: 0, pitch: -0.25 }, painting = false, shotSeen = 0, phaseSeen = '', roleSeen = '', missT = 0, missN = 0, hitT = 0, feed = [], note = '', noteT = 0, ptsSeen = 0;
function freshRound() { fly = null; acc = 0; endT = 0; result = null; painting = false; shotSeen = 0; phaseSeen = ''; roleSeen = ''; feed = []; noteT = missT = hitT = ptsSeen = 0; masked = null; letGo(); hideAll(); if (me) { view.yaw = me.yaw; view.pitch = -0.25; } }
function soloRound() {
  const who = addCpus([{ id: 'me', name: 'Sinä', fit: outfitId() }]), seed = (Date.now() % 1e9) >>> 0;
  world = newWorld(seed, pickMode, who, 0, pickRole === 'etsii' ? ['me'] : ['cpu' + seed % (SPOTS - 1)], nextMap());
  me = world.ks[0]; mode = 'play'; freshRound();
  soloView.sent.clear(); soloView.paintAt = 0;
  RM?.beginSolo?.();
}
function say(t, s) { note = t; noteT = s || 2; }
// My own player for one step.
function driveMe(dt) {
  if (fly) { movePlayer(world, me, { mx: 0, mz: 0 }, dt); return; }   // the body stays where it hides
  const [sx, sy] = painting ? [0, 0] : stickInput(), cy = Math.cos(view.yaw), sn = Math.sin(view.yaw);
  movePlayer(world, me, { mx: cy * sx + sn * sy, mz: -sn * sx + cy * sy, jump: held === 'hyppy', look: view.yaw, pitch: view.pitch }, dt);
}
function driveCpu(k, dt) {
  const a = aiStep(world, k, dt);
  movePlayer(world, k, a, dt);
  if (a.fire) shoot(world, k, eyeOf(k), aimOf(k.look, k.pitch));
}
function soloStep(dt) {
  driveMe(dt);
  for (const k of world.ks) if (k !== me) driveCpu(k, dt);
  tickClock(world, dt);
}
function soloEnd() {
  if (result) return;
  RM?.endSolo?.();
  const won = wonOf(world, me), role = me.first ? 'etsii' : 'piilo';
  if (won) { wins[role]++; save(role === 'etsii' ? 'voitot-etsija' : 'voitot-piilo', wins[role]); }
  result = { net: false, won, side: world.won, rows: resultOf(world) };
}
function fire() {
  if (!world || !me || me.role !== 'etsii' || world.phase !== 'hunt') return;
  const o = eyeOf(me), d = aimOf(view.yaw, view.pitch);
  if (net && !AiPelitRooms.isHost) { netShoot(o, d); return; }
  shoot(world, me, o, d);
}
// A quiet tick for every tenth point: the closer the seeker that looks at me, the faster they come.
function pointTicks() { const n = Math.floor((me.pts || 0) / 10); if (n > ptsSeen && hiding() && world.phase === 'hunt') sfx('valinta', 0.12, 1.5); ptsSeen = n; }
// What happened since the last frame, on any phone: shots, the hunt's start, my own change of side.
function news() {
  const w = world;
  if (phaseSeen !== w.phase) {
    if (phaseSeen && w.phase === 'hunt') { sfx('gongi', 0.3); say(me && me.role === 'etsii' ? 'Etsi kaikki piiloutujat!' : 'Etsijät tulivat!', 2.5); }
    phaseSeen = w.phase;
  }
  if (me && roleSeen !== me.role) {
    if (roleSeen) { painting = false; fly = null; letGo(); view.yaw = me.look; view.pitch = 0; sfx('nousu', 0.35); }
    roleSeen = me.role; if (!me.freeze) view.pitch = me.role === 'etsii' ? 0 : -0.25;
  }
  for (const s of w.shots) {
    if (s.n <= shotSeen) continue;
    shotSeen = s.n;
    const mine = me && s.by === me.id, by = byId(w, s.by), hit = s.hit && byId(w, s.hit), far = me && !mine ? clamp(1 - Math.hypot(s.o[0] - me.x, s.o[2] - me.z) / 12, 0.1, 1) : 1;
    if (!(mine && net && !net.camera && !AiPelitRooms.isHost)) { sfx('kupla', 0.3 * far, 1.4); showShot(s, mine); }
    if (hit) window.AiPelitTausta?.effect('found', {
      vol: far, family: mine ? 'localHit' : 'remoteHit'
    });
    sfx(hit ? 'pop' : 'litsahdus', 0.3 * far);
    if (hit) { feed.push({ t: 4, s: (mine ? 'Löysit: ' : (by ? by.name : '?') + ' löysi: ') + hit.name }); if (mine) { hitT = 0.4; say('Löysit: ' + hit.name + '!', 2); } }
    else if (s.miss) { missN = missT > 0 ? missN + MISS : MISS; missT = 1.2; }
  }
}
function showShot(s, mine) {
  const f = mine ? aimOf(view.yaw, view.pitch) : [0, 0, 0], from = mine ? [s.o[0] + f[0] * 0.5 + Math.cos(view.yaw) * 0.18, s.o[1] - 0.16 + f[1] * 0.5, s.o[2] + f[2] * 0.5 - Math.sin(view.yaw) * 0.18] : [s.o[0], s.o[1] - 0.3, s.o[2]];
  G3D.tracer(from, s.p, s.ax, !!s.hit); G3D.puff(mine ? null : s.by);
}

// ---- The paint in my hand ----
const BRUSH = [0.04 * SMALL, 0.085 * SMALL, 0.16 * SMALL];
let ink = '#e8b04a', lately = [], brush = 1, tool = 'sivellin', stroke = null, dot = null, masked = null, maskT = 0;
function pickInk(hex) { ink = hex; lately = [hex, ...lately.filter(v => v !== hex)].slice(0, 6); sfx('valinta', 0.2, 1.3); }
const bodyAt = (x, y) => { const r = G3D.ray(x, y); if (!r) return null; const wall = rayHouse(world.solids, r.o, r.d, 9); return hitBody(me, r.o, r.d, wall ? wall.t : 9, 0.028 * SMALL); };
function paintAt(x, y) { const h = bodyAt(x, y); if (h) { dab(me, h.i, BRUSH[brush], ink); if (net) net.mine = true; } return !!h; }
function paintLine(x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8); for (let i = 1; i <= n; i++) paintAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); }
function tapAt(x, y) {
  const r = G3D.ray(x, y), h = r && bodyAt(x, y);
  if (h) { if (tool === 'täyttö') { fillGroup(me, groupOf(h.i), ink); if (net) net.mine = true; window.AiPelitTausta?.effect('paint') || sfx('litsahdus', 0.25, 1.3); } return; }
  if (r) { pickInk(seenColor(world.solids, r.o, r.d)); dot = { x, y, t: 0.7 }; }
}

// ---- Closer in the paint view: two fingers (#1033) ----
// s: how many times larger; x, y: the place of the unzoomed picture that is in the middle of the screen, 0..1.
const ZOOM_MIN = 0.7, ZOOM_MAX = 5, fingers = new Map();
let zoom = { s: 1, x: 0.5, y: 0.5 }, pinch = null;
function setZoom(s, x, y) {
  const room = Math.max(0, 0.5 - 0.5 / s);   // the middle stays where the unzoomed picture still fills the screen
  zoom = { s, x: clamp(x, 0.5 - room, 0.5 + room), y: clamp(y, 0.5 - room, 0.5 + room) };
}
function pinchNow() { const [a, b] = [...fingers.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 / W - 0.5, y: (a.y + b.y) / 2 / H - 0.5 }; }
function startPinch() {
  // The first finger of a pinch may have painted before the second one came: that paint was not meant.
  if (stroke && stroke.was && (stroke.far <= TAP || performance.now() - stroke.at < 300)) { me.col = stroke.was.col; me.pal = stroke.was.pal; me.pv++; }
  stroke = null; const p = pinchNow();
  pinch = { d: p.d / zoom.s, x: zoom.x + p.x / zoom.s, y: zoom.y + p.y / zoom.s };   // the place between the fingers stays between them
}
function movePinch() { const p = pinchNow(), s = clamp(p.d / pinch.d, ZOOM_MIN, ZOOM_MAX); setZoom(s, pinch.x - p.x / s, pinch.y - p.y / s); }

// ---- A hidden player flies around and watches (#1033) ----
// Only the picture flies: the body stays in its place, on every phone, and can be found there.
const FLY = 5, FLY_LIFT = 3, FLY_OUT = 5, FLY_TOP = 12;
let fly = null;   // { x, y, z, yaw, pitch: the view to come back to }
const mayFly = () => hiding() && (world.phase === 'hunt' || me.ready);
function takeOff() { const [x, y, z] = G3D.eye(); fly = { x, y, z, yaw: view.yaw, pitch: view.pitch }; letGo(); say('Hahmosi jää piiloon', 2); }
function comeBack() { if (!fly) return; view.yaw = fly.yaw; view.pitch = fly.pitch; fly = null; letGo(); }
function flyStep(dt) {
  const [sx, sy] = stickInput(), f = aimOf(view.yaw, view.pitch), v = FLY * dt, up = held === 'ylös' ? 1 : held === 'alas' ? -1 : 0;
  fly.x = clamp(fly.x + (Math.cos(view.yaw) * sx - f[0] * sy) * v, -HX - FLY_OUT, HX + FLY_OUT);
  fly.z = clamp(fly.z + (-Math.sin(view.yaw) * sx - f[2] * sy) * v, -HZ - FLY_OUT, HZ + FLY_OUT);
  fly.y = clamp(fly.y - f[1] * sy * v + up * FLY_LIFT * dt, groundY(world.map.soil, fly.x, fly.z) + 0.3, FLY_TOP);
}

// ---- The buttons: round ones in play, rows of them in the paint view ----
const hiding = () => me && me.role === 'piilo';
function buttons() {
  if (!world || !me || world.phase === 'over') return [];
  const out = [], R = W - SAFE_R - 18, B = H - SAFE_B - (LAND ? 18 : 34);
  if (painting) {
    const pw = LAND ? 236 : Math.min(W - SAFE_L - SAFE_R - 16, 420), px = LAND ? W - SAFE_R - pw - 8 : (W - pw) / 2, rh = LAND ? 42 : 44, rows = [
      Array.from({ length: 6 }, (_, i) => ({ id: 'väri' + i, ink: lately[i] })),
      [{ id: 'sivellin', t: '🖌 Sivellin', on: tool === 'sivellin' }, { id: 'täyttö', t: '🪣 Täyttö', on: tool === 'täyttö' }],
      [0, 1, 2].map(i => ({ id: 'koko' + i, size: i, on: brush === i && tool === 'sivellin' })).concat({ id: 'käänny', t: '↻ Käänny', wide: 1.6 }),
      [{ id: 'asento-', t: '‹ Asento' }, { id: 'asento', t: 'Asento ›' }, { id: 'sulje', t: '✓ Valmis', big: 1 }]];
    let y = B - rows.length * (rh + 5) + (LAND ? 10 : 26);
    for (const row of rows) { const one = (pw - (row.length - 1) * 6) / row.reduce((n, b) => n + (b.wide || 1), 0); let x = px; for (const b of row) { const w = one * (b.wide || 1); out.push(Object.assign(b, { x, y, w, h: rh })); x += w + 6; } y += rh + 5; }
    return out;
  }
  const round = (id, t, x, y, r, col) => out.push({ id, t, cx: x, cy: y, r, col });
  if (!hiding()) { if (world.phase === 'hunt') { round('ammu', 'Ammu', R - 44, B - 48, 44, '#ff3d8b'); round('hyppy', 'Hyppy', R - 124, B - 32, 30); } return out; }
  if (fly) { round('ylös', 'Ylös', R - 32, B - 112, 32); round('alas', 'Alas', R - 32, B - 32, 32); round('takaisin', 'Takaisin', R - 112, B - 106, 36, '#ff3d8b'); return out; }
  round('hyppy', 'Hyppy', R - 32, B - 32, 32);
  if (mayFly()) round('lennä', 'Lennä', R - 112, B - 108, 32, '#18a058');
  if (world.mode === 'maalaus') { round('maalaa', 'Maalaa', R - 38, B - 112, 38, '#ff3d8b'); round('asento', 'Asento', R - 108, B - 34, 34); round('asento-', '‹', R - 172, B - 26, 24); }
  else { const n = nearThing(world, me); round('muutu', 'Muutu', R - 38, B - 112, 38, n ? '#ff3d8b' : null); }
  if (world.phase === 'hide') out.push({ id: 'valmis', t: me.ready ? 'Valmis ✓' : 'Olen piilossa', x: W / 2 - 74, y: SAFE_T + 74, w: 148, h: 40, on: me.ready });
  return out;
}
const over = (b, x, y) => b.r ? Math.hypot(x - b.cx, y - b.cy) < b.r + 6 : x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2;
function press(id) {
  if (id === 'ammu') fire();
  else if (id === 'lennä') takeOff();
  else if (id === 'takaisin') comeBack();
  else if (id === 'maalaa') { painting = true; setZoom(1, 0.5, 0.5); letGo(); if (me.pose === 0) me.yaw = snapYaw(me.yaw); }
  else if (id === 'sulje') { painting = false; letGo(); }
  else if (id === 'asento' || id === 'asento-') { if (nextPose(world, me, id === 'asento' ? 1 : -1)) sfx('naksu', 0.25); else { sfx('virhe', 0.2); say('Tähän ei mahdu', 1.2); } }
  else if (id === 'käänny') { me.yaw = wrap(me.yaw + Math.PI); sfx('naksu', 0.25, 1.2); }
  else if (id === 'muutu') { const n = nearThing(world, me); if (n && become(world, me)) { window.AiPelitTausta?.effect() || sfx('pop', 0.35); say('Olet nyt ' + KINDS[me.prop].name, 1.6); } else { sfx('virhe', 0.2); say(n ? 'Tähän ei mahdu' : 'Mene esineen viereen', 1.4); } }
  else if (id === 'valmis') { me.ready = !me.ready; sfx('valinta', 0.3); }
  else if (id === 'sivellin' || id === 'täyttö') tool = id;
  else if (id.startsWith('koko')) { brush = +id[4]; tool = 'sivellin'; }
  else if (id.startsWith('väri') && lately[id[4]]) ink = lately[id[4]];
}

// ---- The fingers: the left half walks, the right half looks ----
const STICK = 50, LOOK = 0.0062, TAP = 10;
let stick = null, look = null, held = null, heldPtr = null;
function letGo() { stick = look = held = heldPtr = stroke = pinch = null; fingers.clear(); }
const playing = () => (mode === 'play' || mode === 'netplay') && world && me && !G3D.failed && !(net && (AiPelitRooms.paused || net.camera || net.cpuMine));
c.addEventListener('pointerdown', e => {
  if (!playing()) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const x = e.clientX, y = e.clientY, b = buttons().find(q => over(q, x, y));
  if (b) { if (heldPtr === null) { held = b.id; heldPtr = e.pointerId; } press(b.id); if (!painting && !look && b.r) look = { id: e.pointerId, x, y }; return; }
  if (painting) {
    if (fingers.size >= 2) return;
    fingers.set(e.pointerId, { x, y });
    if (fingers.size === 2) { startPinch(); return; }
    stroke = { id: e.pointerId, x0: x, y0: y, x, y, far: 0, body: !!bodyAt(x, y), at: performance.now(), was: null };
    if (stroke.body && tool === 'sivellin') { stroke.was = { col: me.col.slice(), pal: me.pal.slice() }; paintAt(x, y); }
    return;
  }
  if (!stick && x < W / 2) { stick = { id: e.pointerId, x0: x, y0: y, x, y }; return; }
  if (!look) look = { id: e.pointerId, x, y };
});
function turnView(dx, dy, s) { view.yaw = wrap(view.yaw - dx * s); view.pitch = clamp(view.pitch - dy * s * 0.8, hiding() ? -1.3 : -1.1, hiding() && !fly ? 0.35 : 0.9); }
c.addEventListener('pointermove', e => {
  const x = e.clientX, y = e.clientY, f = fingers.get(e.pointerId);
  if (f) { f.x = x; f.y = y; }
  if (f && pinch) { if (playing()) movePinch(); }
  else if (stick && e.pointerId === stick.id) {
    stick.x = x; stick.y = y;
    const dx = x - stick.x0, dy = y - stick.y0, d = Math.hypot(dx, dy), m = STICK * 1.5;
    if (d > m) { stick.x0 = x - dx / d * m; stick.y0 = y - dy / d * m; }
  } else if (look && e.pointerId === look.id) { if (playing()) turnView(x - look.x, y - look.y, LOOK); look.x = x; look.y = y; }
  else if (stroke && e.pointerId === stroke.id && playing()) {
    stroke.far = Math.max(stroke.far, Math.hypot(x - stroke.x0, y - stroke.y0));
    if (stroke.body) { if (tool === 'sivellin') paintLine(stroke.x, stroke.y, x, y); } else if (stroke.far > TAP) turnView(x - stroke.x, y - stroke.y, LOOK * 1.2 / Math.max(1, zoom.s));
    stroke.x = x; stroke.y = y;
  }
});
function lift(e, lost) {
  if (fingers.delete(e.pointerId)) pinch = null;   // the finger left behind neither paints nor picks: it waits for the other
  if (stick && e.pointerId === stick.id) stick = null;
  if (look && e.pointerId === look.id) look = null;
  if (e.pointerId === heldPtr) held = heldPtr = null;
  if (stroke && e.pointerId === stroke.id) { const s = stroke; stroke = null; if (!lost && s.far <= TAP && painting && playing()) tapAt(s.x0, s.y0); }
}
c.addEventListener('pointerup', e => lift(e, false));
c.addEventListener('pointercancel', e => lift(e, true));
document.addEventListener('visibilitychange', () => { if (document.hidden) letGo(); });
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- Menus ----
function hideAll() { $('menu').hidden = $('end').hidden = true; if (window.AiPelitOutfits && AiPelitOutfits.isOpen && AiPelitOutfits.isOpen()) AiPelitOutfits.close(); }
const MODE_TEXT = { maalaus: 'Maalaa valkoinen hahmosi seinän väriseksi ja pysy piilossa, kunnes aika loppuu! Saat pisteitä, kun etsijä katsoo sinua päin.', esine: 'Muutu tavaraksi ja pysy piilossa, kunnes aika loppuu! Saat pisteitä, kun etsijä katsoo sinua päin.' };
function showPicks() {
  for (const m of ['maalaus', 'esine']) $('m-' + m).classList.toggle('on', pickMode === m);
  for (const r of ['piilo', 'etsii']) $('r-' + r).classList.toggle('on', pickRole === r);
  for (const b of $('maps').children) b.classList.toggle('on', b.dataset.map === pickMap);
  $('sub').textContent = pickRole === 'etsii' ? 'Löydä kaikki piiloutujat ja osu heihin väripallolla. Huti vie ' + MISS + ' sekuntia!' : MODE_TEXT[pickMode];
  $('best').textContent = wins.piilo || wins.etsii ? '🏆 Piilossa ' + wins.piilo + ' · etsijänä ' + wins.etsii : '';
}
function showMenu() { mode = 'menu'; menuW = menuWorld(); world = me = result = null; painting = false; letGo(); hideAll(); $('menu').hidden = false; showPicks(); }
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
function showEnd() {
  const r = result; mode = 'end'; painting = false; hideAll(); letGo(); $('end').hidden = false;
  $('endTitle').textContent = r.won ? 'Voitit!' : 'Hävisit';
  $('again').textContent = r.net ? 'Takaisin huoneeseen' : 'Uusi kierros'; $('toMenu').hidden = r.net;
  const mine = net ? AiPelitRooms.me : 'me', words = endWords(r.rows.find(o => o.id === mine), r.side, r.rows);
  $('endWhy').textContent = words.why; $('endWhy').hidden = !words.why; $('endNote').textContent = words.round;
  $('endList').innerHTML = r.rows.map(o => `<li${o.id === mine ? ' class="me"' : ''}><span>${o.w ? '🏆 ' : ''}${o.id === mine ? 'Sinä' : esc(o.n)}${o.b ? ' 🤖' : ''}</span><b>${o.s ? '🔎 löysi ' + o.f : (o.at < 0 ? 'Ei löytynyt!' : 'Löytyi ' + mmss(o.at) + (o.f ? ' · 🔎 ' + o.f : '')) + ' · 👁 ' + num(o.p) + ' p'}</b></li>`).join('');
  sfx(r.won ? 'voitto' : 'tappio', 0.3);
}
const click = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
for (const id of MAP_PICKS) {
  const b = document.createElement('button'), [icon, name] = mapLabel(id).split(' ');
  b.id = 'k-' + id; b.dataset.map = id; b.innerHTML = `<span>${icon}</span>${name}`; $('maps').append(b);
  click(b.id, () => { pickMap = id; save('kentta', id); menuW = menuWorld(); showPicks(); });
}
click('go', soloRound);
// A lost decision cannot strand the local player on the results screen.
function replay() {
  if (result?.net) return backRoom();
  if (!RM?.shareNext?.()) return soloRound();
  const previous = result;
  setTimeout(() => {
    if (previous === result && mode === 'end') { RM.detachSolo(); soloRound(); }
  }, 8000);
}
click('again', replay);
click('friends', () => { if (window.AiPelitRooms) AiPelitRooms.open(); });
click('toMenu', () => { RM?.detachSolo?.(); showMenu(); });
for (const m of ['maalaus', 'esine']) click('m-' + m, () => { pickMode = m; save('tila', m); showPicks(); });
for (const r of ['piilo', 'etsii']) click('r-' + r, () => { pickRole = r; save('rooli', r); showPicks(); });

// ---- The 2D layer ----
function text(t, x, y, size, col, align) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
  cx.strokeStyle = 'rgba(15,35,45,.75)'; cx.lineWidth = Math.max(2.5, size / 6); cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y);
}
const pill = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect(x, y, w, h, r === undefined ? h / 2 : r); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
const DARK = 'rgba(17,48,58,.78)';
function drawButton(b) {
  if (b.r) {
    const on = held === b.id; disc(b.cx, b.cy + 3, b.r, 'rgba(10,30,40,.4)'); disc(b.cx, b.cy, b.r, on ? '#ffd54a' : b.col || DARK); cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = 2.5; disc(b.cx, b.cy, b.r);
    text(b.t, b.cx, b.cy, b.r > 36 ? 16 : 13.5); return;
  }
  pill(b.x, b.y, b.w, b.h, b.big ? '#ff3d8b' : b.on ? '#18a058' : DARK, 12);
  if (b.id.startsWith('väri')) { if (b.ink) { pill(b.x + 5, b.y + 5, b.w - 10, b.h - 10, b.ink, 8); if (b.ink === ink) { cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.beginPath(); cx.roundRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 10); cx.stroke(); } } }
  else if (b.size !== undefined) disc(b.x + b.w / 2, b.y + b.h / 2, [4, 8, 14][b.size], '#fff');
  else text(b.t, b.x + b.w / 2, b.y + b.h / 2 + 1, b.t.length > 9 ? 14 : 15);
}
function drawHUD(w, dt) {
  const mid = W / 2, blind = me && me.role === 'etsii' && w.phase === 'hide';
  if (blind) {
    const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d5b66'); g.addColorStop(1, '#123640'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    text('🙈', mid, H * 0.3, 64); text('Olet etsijä', mid, H * 0.3 + 62, 28, '#ffd54a'); text(w.map.icon + ' ' + w.map.name, mid, H * 0.3 + 238, 16, '#ffe9a8'); text('Muut piiloutuvat…', mid, H * 0.3 + 94, 17); text(String(Math.max(0, Math.ceil(w.t))), mid, H * 0.3 + 150, 56);
    text(w.mode === 'maalaus' ? 'Etsi seinistä hahmoja, joiden väri ei ihan täsmää' : 'Etsi esineitä, jotka ovat oudossa paikassa', mid, H * 0.3 + 206, W < 380 ? 13 : 15); return;
  }
  pill(mid - 74, SAFE_T + 10, 148, 34, DARK); const low = w.phase === 'hunt' && w.t < 15;
  text(mmss(Math.ceil(w.t)), mid - 32, SAFE_T + 28, 20, low ? '#ff8a80' : '#fff'); text('🫥 ' + hiders(w).length, mid + 38, SAFE_T + 28, 17);
  text(w.phase === 'hide' ? 'Piiloutumisaika · ' + w.map.name : w.phase === 'hunt' ? hiding() ? 'Pysy piilossa' : 'Etsi piiloutujat' : '', mid, SAFE_T + 57, 13, '#ffe9a8');
  if (missT > 0) { cx.globalAlpha = Math.min(1, missT * 2); text('−' + missN + ' s', mid - 32, SAFE_T + 84 - missT * 12, 22, '#ff6b6b'); cx.globalAlpha = 1; }
  feed = feed.filter(f => (f.t -= dt) > 0); feed.slice(-3).forEach((f, i) => text(f.s, SAFE_L + 12, SAFE_T + (LAND ? 74 : 130) + i * 19, 13, '#fff', 'left'));
  if ((net || fly) && !net?.camera) for (const o of w.ks) {   // names over the seekers one can see; a hider's name would give it away
    if (o === me || o.role !== 'etsii' || !me) continue;
    const p = G3D.project(o.dx, o.dy + 2, o.dz), e = [o.dx, o.dy + EYE, o.dz], q = fly ? [fly.x, fly.y, fly.z] : hiding() ? [me.x, me.y + sizeOf(me).h, me.z] : eyeOf(me), d = e.map((v, i) => v - q[i]), l = Math.hypot(...d) || 1;
    if (p && !rayHouse(w.solids, q, d.map(v => v / l), l)) text(o.name, p[0], p[1], 12);
  }
  if (!me) return;
  if (noteT > 0) text(note, mid, H * (LAND ? 0.42 : 0.3), Math.min(24, W / note.length * 1.65), '#ffd54a');
  if (hiding()) {
    if (w.phase === 'hunt') {   // my points, and that somebody looks my way right now
      const on = me.watch > 0, y = SAFE_T + 57, t = '👁 ' + Math.floor(me.pts || 0) + ' p', x = mid + 82 + 34;
      pill(x - 34, SAFE_T + 10, 68, 34, on ? '#d81b60' : DARK); text(t, x, SAFE_T + 28, 15);
      if (on) text('Sinua katsotaan!', x, y, 12, '#ff8fbc');
    }
    if (w.mode === 'maalaus' && masked !== null && !fly) { const good = masked >= 0.8 ? '#7ee08a' : masked >= 0.55 ? '#ffd54a' : '#ff9d8a'; text('Naamio ' + Math.round(masked * 100) + ' %', LAND ? SAFE_L + 70 : mid, painting || net?.camera ? SAFE_T + 82 : LAND ? H - SAFE_B - 22 : H - SAFE_B - 18, 16, good); }
    if (net?.camera) return;
    if (painting) {
      const t = tool === 'täyttö' ? 'Napauta kättä, jalkaa, päätä tai vartaloa' : 'Vedä sormella hahmon päällä';
      text(lately.length ? t : 'Napauta seinää: saat sen värin', LAND ? (W - 236) / 2 : mid, LAND ? H - SAFE_B - 20 : buttons()[0].y - 18, 14);
      if (!lately.length) { /* the tip above comes first */ } else if (LAND ? 0 : H > 600) text('Napauta huonetta: uusi väri · nipistä: zoomaa', mid, buttons()[0].y - 38, 12, '#d8f0f0');
      if (dot && (dot.t -= dt) > 0) { cx.lineWidth = 6; cx.strokeStyle = '#fff'; disc(dot.x, dot.y, 20); cx.lineWidth = 3; cx.strokeStyle = ink; disc(dot.x, dot.y, 20); }
    } else if (fly) { const p = G3D.project(me.dx, me.dy + sizeOf(me).h + 0.25, me.dz); if (p) text('Sinä ▼', p[0], p[1], 13, '#ffd54a'); }
    else if (w.phase === 'hide' && noteT <= 0) text(w.mode === 'maalaus' ? 'Etsi paikka, ota asento ja maalaa itsesi' : me.prop ? 'Etsi paikka, johon ' + KINDS[me.prop].name + ' sopii' : 'Mene esineen viereen ja paina Muutu', LAND ? mid : mid, SAFE_T + 132, W < 380 ? 14 : 15);
  } else if (w.phase === 'hunt') {
    if (me.freeze > 0 && me.foundAt !== null) { text('Sinut löydettiin!', mid, H * 0.36, 28, '#ff8fbc'); text('Olet nyt etsijä', mid, H * 0.36 + 32, 19); }
    cx.strokeStyle = hitT > 0 ? '#ffd54a' : 'rgba(20,40,50,.8)'; cx.lineWidth = 5; disc(mid, H / 2, 11); cx.strokeStyle = hitT > 0 ? '#ffd54a' : '#fff'; cx.lineWidth = 2.5; disc(mid, H / 2, 11); disc(mid, H / 2, 2.2, '#fff');
    if (me.cool > 0) { cx.strokeStyle = '#ff3d8b'; cx.lineWidth = 4; cx.beginPath(); cx.arc(mid, H / 2, 17, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - me.cool / RELOAD)); cx.stroke(); }
  }
  if (net?.camera) return;
  for (const b of buttons()) drawButton(b);
  if (stick) { const [ix, iy] = stickInput(); cx.lineWidth = 3; cx.strokeStyle = 'rgba(255,255,255,.55)'; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(255,255,255,.6)'); }
  else if (!painting && !fly && w.phase !== 'over' && w.time < 8) { text('Kävele', W * 0.22, H * 0.72, 16); text('vedä täältä', W * 0.22, H * 0.72 + 19, 12); text('Katso', W * 0.72, H * 0.5, 16); text('vedä täältä', W * 0.72, H * 0.5 + 19, 12); }
  if (net && AiPelitRooms.paused) text('Odotetaan kaveria…', mid, H * 0.44, 18);
  if (net && net.cpuMine) text('Tietokone pelaa puolestasi…', mid, H * 0.44, 16);
}
// Where each player is drawn: its own spot, or for another phone's player the smoothed one.
function placeAll(w) {
  for (const k of w.ks) {
    const s = net ? drawnSpot(k) : null, on = s || w.phase === 'over' ? 0 : acc;
    k.dx = s ? s.x : k.x + (k.ux || 0) * on; k.dy = s ? s.y : k.y - (k.lift || 0); k.dz = s ? s.z : k.z + (k.uz || 0) * on; k.dyaw = s ? s.f : k === me && k.role === 'etsii' ? view.yaw : k.yaw; k.dpitch = k.pitch;
  }
}
// Behind the menu: the picked map, or by lot one of them.
let menuW = null;
function menuWorld() {
  const ids = Object.keys(MAPS), w = newWorld(7, 'maalaus', addCpus([]), 0, null, pickMap === RANDOM ? ids[Math.floor(Math.random() * ids.length)] : pickMap);
  aiRound(w); w.ks.forEach((k, i) => { const s = w.ai.m[k.id].spot; if (s) { k.x = s.x; k.y = s.y; k.z = s.z; k.yaw = s.yaw; k.pose = s.pose; for (let g = 0; g < 6; g++) fillGroup(k, g, BOOKS[(i + g) % 5]); } else { k.x = START[0]; k.z = START[1]; } });
  return w;
}
function draw(clock, dt) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  const w = world || menuW || (menuW = menuWorld()), live = world && (mode === 'play' || mode === 'netplay');
  placeAll(w);
  if (!(live && me && me.role === 'etsii' && w.phase === 'hide')) G3D.draw(w, live && me ? { k: me, yaw: view.yaw, pitch: view.pitch, near: painting, zoom, fly } : null, clock);
  if (G3D.failed) { cx.fillStyle = '#123640'; cx.fillRect(0, 0, W, H); text('Puhelimesi ei osaa piirtää 3D-kuvaa', W / 2, H * 0.2, 17, '#ffd54a'); }
  if (mode === 'netwait') text('Odotetaan muita…', W / 2, H * 0.4, 20);
  if (live) drawHUD(world, dt);
}
let last = 0, clock = 0, maskKey = '';
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 1 / 60; last = now;
  clock += dt; missT = Math.max(0, missT - dt); hitT = Math.max(0, hitT - dt); noteT = Math.max(0, noteT - dt);
  if (net) netTick(dt);
  else if (mode === 'play') {
    acc += dt;
    while (acc >= STEP && !result) { acc -= STEP; soloStep(STEP); if (world.phase === 'over') soloEnd(); }
    if (!result && RM?.streaming) sendSoloView(dt);
    if (result && (endT += dt) > 2) showEnd();
  }
  if (world && (mode === 'play' || mode === 'netplay')) {
    news();
    if (me) pointTicks();
    if (net?.camera) [view.yaw, view.pitch, painting, me.cool, fly = null, zoom = zoom] = net.camera;
    else if (fly && playing()) flyStep(dt);
    // The camouflage takes many rays: only when something changed, and a few times a second at most.
    if (hiding() && world.mode === 'maalaus' && (maskT -= dt) <= 0 && me.moving < 0.1) { const key = [me.pv, me.pose, me.yaw, me.x.toFixed(2), me.y.toFixed(2), me.z.toFixed(2)].join(); if (key !== maskKey || masked === null) { maskKey = key; masked = camo(world, me); maskT = 0.6; } }
  }
  draw(clock, dt);
}
