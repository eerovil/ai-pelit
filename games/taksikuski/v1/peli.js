// Taksikuski v1 (#1166): the shift, the passengers, the thumbs and the screens.
'use strict';

const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:taksikuski:', DT = 1 / 60, SHIFT = 300;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* plays on without saving */ } };

const TOWN = { cols: 4, rows: 4, missing: ['1,0,2', '2,2,1'], lights: ['1,1', '2,1', '1,2'], zebras: ['0,1,1', '2,0,2', '1,1,2', '2,1,1', '1,3,1'] };
const NAMES = ['Aino', 'Veikko', 'Leena', 'Onni', 'Helmi', 'Tauno', 'Sanna', 'Eetu', 'Kerttu', 'Jussi', 'Maija', 'Pentti'];

// ---- The shift. G: { town, T, taxi, J, ride, goal, route, arrows, side, time, money, serious, fines, done } ----
let G = null, mode = 'valikko';
function newShift(seed = Math.floor(Math.random() * 1e6)) {
  const town = makeTown(TOWN), start = { n: town.nodes[5], d: 2 }, T = makeTraffic(town, 10, seed);
  G = { town, T, taxi: makeTaxi(town, start, 12), J: makeJudge(), ride: null, goal: null, route: null, arrows: [], side: 0, time: SHIFT, money: 0, serious: 0, fines: [], done: 0, steps: 0, last: '', folk };
  T.cars = T.cars.filter(c => Math.hypot(c.x - G.taxi.x, c.z - G.taxi.z) > 25);
  G.taxi.at = locate(town, G.taxi.x, G.taxi.z, G.taxi.h);
  nextRide();
}
// A random place by the kerb that is at least `low` and about at most `high` metres' drive away.
function pickPlace(from, low, high) {
  let best = null;
  for (let k = 0; k < 40; k++) {
    const n = G.town.nodes[Math.floor(G.T.roll() * G.town.nodes.length)], d = Math.floor(G.T.roll() * 4);
    if (!allowed(n, d)) continue;
    const s = n.arms[d].zebra ? (G.T.roll() < 0.5 ? 16 : LEG - 14) : 16 + G.T.roll() * (LEG - 32), way = findRoute(G.town, from, { n, d, s });
    if (!way) continue;
    const miss = Math.max(low - way.len, way.len - high, 0); if (!best || miss < best.miss) best = { n, d, s, len: way.len, miss };
    if (!miss) break;
  }
  return best;
}
const taxiLeg = () => { const at = G.taxi.at; return at && at.road && at.legal ? { n: at.n, d: at.d, s: at.s } : null; };
function nextRide() {
  const from = taxiLeg() || G.lastLeg, place = pickPlace(from, 60, 260);
  G.ride = { state: 'odottaa', from: place, to: null, name: NAMES[Math.floor(G.T.roll() * NAMES.length)], look: Math.floor(G.T.roll() * 1e6), mood: 5, t: 0 };
  G.goal = place;
}
// Who is on foot in the picture: the walkers, and the passenger on the way in or out.
function folk() {
  const list = G.T.people.filter(p => p.state !== 'poissa').map(p => ({ ...walkerPose(p), look: p.look, step: p.moving ? G.T.t * 9 : 0, down: p.hurt > 0 })), r = G.ride;
  if (r && r.state !== 'kyyti') {
    const g = r.state === 'ulos' ? r.to : r.from, p = legPose(g.n, g.d, g.s), side = k => ({ x: p.x + Math.cos(p.h) * k, z: p.z + Math.sin(p.h) * k }), kerb = side(HALF - LANE + 0.9), c = G.taxi;
    const door = { x: c.x + Math.cos(c.h) * 1.2, z: c.z + Math.sin(c.h) * 1.2 }, k = r.state === 'sisaan' ? clamp(r.t / 1.1, 0, 1) : r.state === 'ulos' ? 1 - clamp(r.t / 1.1, 0, 1) : 0;
    list.push({ x: kerb.x + (door.x - kerb.x) * k, z: kerb.z + (door.z - kerb.z) * k, h: p.h + (r.state === 'ulos' ? 1 : -1) * Math.PI / 2, look: r.look, step: k > 0 && k < 1 ? G.T.t * 10 : 0 });
  }
  return list;
}
const euro = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',') + ' €';
function stepRide(dt) {
  const r = G.ride, c = G.taxi, at = c.at, g = G.goal; r.t += dt;
  const there = g && at.road && at.n === g.n && at.d === g.d && Math.abs(at.s - g.s) < 5.5 && at.lat > 0.4 && Math.abs(c.v) < 0.3;
  if (r.state === 'odottaa' && there) { r.state = 'sisaan'; r.t = 0; G.goal = null; }
  else if (r.state === 'sisaan' && r.t > 1.3) {
    r.state = 'kyyti'; r.t = 0; r.to = G.goal = pickPlace(taxiLeg() || r.from, 170, 420); r.fare = Math.round((4 + r.to.len / 30) * 2) / 2; r.due = r.to.len / 6 + 25;
    say(`${r.name} kyydissä<small>Kyyti ${euro(r.fare)}, tippiä sujuvasta ajosta</small>`, '', 3);
  } else if (r.state === 'kyyti') {
    // Hard braking and sharp bends wear the passenger's mood, and so does being late.
    if (Math.abs(c.acc) > 6.5 || Math.abs(c.yaw * c.v) > 5.4) r.mood -= 0.5 * dt;
    if (r.t > r.due) r.mood -= 0.03 * dt;
    r.mood = clamp(r.mood, 1, 5);
    if (there) { const tip = Math.round(r.fare * (r.mood - 1) / 8 * 2) / 2; r.state = 'ulos'; r.t = 0; G.goal = null; G.done++; G.money += r.fare + tip; say(`+${euro(r.fare + tip)}<small>${'★'.repeat(Math.round(r.mood))}${'☆'.repeat(5 - Math.round(r.mood))} ${tip ? 'tippi ' + euro(tip) : 'ei tippiä'}</small>`, 'hyva', 3); }
  } else if (r.state === 'ulos' && r.t > 1.3) nextRide();
}
// The way to the goal from here, the turn that comes next and the arrows on the street.
function navigate() {
  const c = G.taxi, leg = taxiLeg(); if (leg) G.lastLeg = leg;
  if (!G.goal) { G.route = null; G.arrows = []; G.side = 0; c.plan = c.at.road ? c.at.d : c.plan; return; }
  if (leg || !G.route) G.route = findRoute(G.town, leg || G.lastLeg, G.goal) || G.route;
  const r = G.route, at = c.at, next = r && r.turns[0]; if (!r) return;
  const from = leg || G.lastLeg, left = LEG - from.s; G.turn = next ? { e: turnOf(next.d, next.e), far: leg ? left : 0 } : null;
  if (at.road) { c.plan = next ? next.e : at.d; G.side = next && left < 32 ? [0, 1, 0, -1][turnOf(next.d, next.e)] : 0; }
  const list = [], push = (pose, far) => { if (far > 5 && list.length < 24) list.push(pose); };
  let far = leg ? 0 : -BOX; const end = next ? LEG : G.goal.s;
  for (let s = Math.ceil(from.s / 5) * 5; s < end && leg; s += 5) push(legPose(from.n, from.d, s), s - from.s);
  far = leg ? left : 0;
  r.turns.slice(0, 3).forEach((t, i) => {
    const len = move(t.d, t.e).len, last = i === r.turns.length - 1;
    if (leg || i) for (let s = 1.5; s < len; s += 4) push(movePose(t.n, t.d, t.e, s), far + s);
    far += len; for (let s = 2; s < (last ? G.goal.s : LEG); s += 5) push(legPose(t.n, t.e, s), far + s); far += LEG;
  });
  G.arrows = list;
}
function breach(id) {
  const [name, fine, serious] = RULES[id];
  G.money -= fine; G.fines.push(id); if (G.ride.state === 'kyyti') G.ride.mood = Math.max(1, G.ride.mood - (serious ? 2 : 1));
  if (serious) G.serious++;
  say(`${name}<small>Sakko ${fine} €${serious ? ` · törkeä rike ${G.serious}/3` : ''}</small>`, 'huono', 3.5);
  if (serious) buzz();
}
const buzz = () => { try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* no motor */ } };
function stepShift(stick) {
  const c = G.taxi; stepTaxi(G.town, c, stick, DT); stepTraffic(G.T, c, DT);
  for (const id of judge(G.J, G.T, c, DT)) { breach(id); if (G.serious >= 3) return end('kortti'); }
  if (c.at.road && c.hit) c.hit = 0;
  stepRide(DT); if (G.steps++ % 6 === 0) navigate();
  // The last ride may be driven to its end.
  G.time = Math.max(0, G.time - DT); if (!G.time && !['kyyti', 'sisaan', 'ulos'].includes(G.ride.state)) end('aika');
}
function end(why) {
  G.why = why; $('loppunimi').textContent = why === 'kortti' ? 'Ajokortti lähti!' : 'Vuoro päättyi';
  const count = {}; for (const id of G.fines) count[id] = (count[id] || 0) + 1;
  $('lasku').innerHTML = `<p>Kyytejä ${G.done}</p>${Object.keys(count).map(id => `<p>${RULES[id][0]} ${count[id] > 1 ? count[id] + ' ×' : ''} −${RULES[id][1] * count[id]} €</p>`).join('') || '<p>Ei yhtään rikettä!</p>'}<h2>${euro(G.money)}</h2>`;
  show('loppu');
}

// ---- The thumbs: the left one drives with a round stick, the right one turns the camera (Eero's choice) ----
const REACH = 58, LOOK = 130;   // pixels to the stick's edge; pixels for a quarter turn of the camera
let hold = null, look = null, view = 0, rest = 0;
const stickHome = () => { const r = $('peli').getBoundingClientRect(); return [96, r.height - 104]; };
const stickNow = () => hold ? { x: clamp((hold.x - hold.x0) / REACH, -1, 1), y: clamp((hold.y0 - hold.y) / REACH, -1, 1) } : { x: 0, y: 0 };
function drawStick() {
  const el = $('tikku'), home = stickHome(), s = stickNow(); el.classList.toggle('on', !!hold); el.style.left = (hold ? hold.x0 : home[0]) + 'px'; el.style.top = (hold ? hold.y0 : home[1]) + 'px';
  el.firstElementChild.style.transform = `translate(${s.x * REACH}px, ${-s.y * REACH}px)`;
}
function letGo() { hold = look = null; view = 0; drawStick(); }
// The camera comes back behind the car once the thumb has let go, or rests while the car drives.
function turnView(dt) { rest += dt; if (rest > (look ? 1.5 : 0.5) && (!look || G.taxi.v > 2)) view *= Math.exp(-dt * 5); }
const area = $('alue');
area.addEventListener('pointerdown', e => {
  e.preventDefault(); const f = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  if (e.clientX < innerWidth / 2 ? hold : look) return;
  if (e.clientX < innerWidth / 2) hold = f; else { look = f; rest = 0; }
  try { area.setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone */ } drawStick();
});
area.addEventListener('pointermove', e => {
  if (hold && hold.id === e.pointerId) { const h = hold; h.x = e.clientX; h.y = e.clientY; h.x0 = clamp(h.x0, h.x - REACH - 14, h.x + REACH + 14); h.y0 = clamp(h.y0, h.y - REACH - 14, h.y + REACH + 14); drawStick(); }   // the middle follows a thumb that slides past the edge
  if (look && look.id === e.pointerId && e.clientX !== look.x) { view = clamp(view + (e.clientX - look.x) / LOOK * Math.PI / 2, -2.8, 2.8); look.x = e.clientX; rest = 0; }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(type, e => { if (hold && hold.id === e.pointerId) hold = null; if (look && look.id === e.pointerId) { look = null; rest = 0; } drawStick(); });
area.addEventListener('contextmenu', e => e.preventDefault());

// ---- Screens ----
let sayT = 0;
function say(html, kind, sec) { $('viesti').innerHTML = html; $('viesti').className = kind; sayT = sec; }
function show(m) {
  mode = m; letGo();
  for (const [id, on] of [['peli', m === 'ajo' || m === 'tauko'], ['valikko', m === 'valikko'], ['taukoruutu', m === 'tauko'], ['loppu', m === 'loppu']]) $(id).hidden = !on;
  ask();
}
const help = () => say('Vasen peukalo: aja<small>Ylös: kaasu, sivulle: ohjaus, irti: auto pysähtyy, alas: jarru</small>Oikea peukalo: käännä kameraa', '', 7);
const begin = () => { newShift(); buildTown(G.town); help(); navigate(); show('ajo'); };
$('aloita').onclick = $('uudestaan').onclick = begin;
$('jatka').onclick = () => show('ajo'); $('tauko').onclick = () => { if (mode === 'ajo') show('tauko'); };
$('lopeta').onclick = $('valikkoon').onclick = () => show('valikko');

const ARROWS = { 0: 'M20 36V8M10 18 20 7l10 11', 1: 'M12 36V20q0-6 6-6h14M24 5l9 9-9 9', 3: 'M28 36V20q0-6-6-6H8M16 5l-9 9 9 9', maali: 'M20 36V6h14l-4 6 4 6H20' };
const put = (id, html) => { const el = $(id); if (el.shown !== html) el.innerHTML = el.shown = html; };
let mapT = 0;
function hud(dt) {
  const c = G.taxi, r = G.ride, kmh = Math.round(Math.abs(c.v) * 3.6), turn = G.turn, near = m => (m > 8 ? Math.round(m / 10) * 10 + ' m' : 'nyt');
  const way = !G.goal ? '' : turn ? [ARROWS[turn.e], near(turn.far)] : [ARROWS.maali, near(Math.max(0, G.goal.s - (G.lastLeg || G.goal).s))];
  put('opas', way && `<svg viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="${way[0]}"/></svg><span>${way[1]}<small>${r.state === 'kyyti' ? `Vie ${r.name} perille` : `Hae ${r.name}`}</small></span>`); $('opas').hidden = !way;
  put('nopeus', `${kmh}<small>km/h</small>`); $('nopeus').classList.toggle('yli', kmh > G.J.limit + OVER); put('raja', String(G.J.limit));
  put('rahat', euro(G.money)); put('kello', `${Math.floor(G.time / 60)}.${String(Math.floor(G.time % 60)).padStart(2, '0')}`); put('kortti', '<span style="color:#ff6a55">✖</span>'.repeat(G.serious));
  if (sayT > 0 && (sayT -= dt) <= 0) $('viesti').textContent = '';
  if (mapT++ % 3 === 0) drawMap();
}
// The round map: the streets, cars and people around, the taxi in the middle and its nose up.
function drawMap() {
  const g = $('kartta').getContext('2d'), c = G.taxi, W = 224, k = W / 130; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#31513a'; g.fillRect(0, 0, W, W);
  g.translate(W / 2, W * 0.58); g.scale(k, k); g.rotate(-c.h); g.translate(-c.x, -c.z); g.lineCap = 'square';
  for (const [width, colour] of [[11, '#aeb4b8'], [8, '#4b5157']]) { g.lineWidth = width; g.strokeStyle = colour; g.beginPath(); for (const r of G.town.roads) { g.moveTo(r.a.x, r.a.z); g.lineTo(r.b.x, r.b.z); } g.stroke(); }
  g.fillStyle = '#4aa3ff'; for (const p of G.arrows) { g.beginPath(); g.arc(p.x, p.z, 1.3, 0, 7); g.fill(); }
  if (G.goal) { const p = legPose(G.goal.n, G.goal.d, G.goal.s); g.fillStyle = '#35e070'; g.beginPath(); g.arc(p.x, p.z, 4, 0, 7); g.fill(); }
  const mark = (o, colour) => { g.save(); g.translate(o.x, o.z); g.rotate(o.h); g.fillStyle = colour; g.fillRect(-1.5, -3, 3, 6); g.restore(); };
  for (const o of G.T.cars) mark(o, '#fff'); g.fillStyle = '#ff8a3c'; for (const p of G.T.people) if (p.state !== 'poissa') { const q = walkerPose(p); g.beginPath(); g.arc(q.x, q.z, 1.4, 0, 7); g.fill(); }
  mark(c, '#ffc400');
}

// ---- The frame loop ----
let raf = 0, last = 0, left = 0;
function ask() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0; const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
  if (mode === 'ajo') { left += dt / DT; while (left >= 1 && mode === 'ajo') { left--; stepShift(stickNow()); } if (mode === 'ajo') { turnView(dt); hud(dt); } }
  if (V && G) drawView(G, mode === 'ajo' ? dt : 0);
  if (mode === 'ajo' && !raf) raf = requestAnimationFrame(frame);
}
new ResizeObserver(() => { drawStick(); ask(); }).observe($('c'));
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ajo') show('tauko'); });

function broken(e) { V = null; console.warn(e); $('vika').hidden = false; $('vika').textContent = 'Peli tarvitsee 3D-grafiikkaa, eikä se käynnistynyt tällä laitteella. Sulje muita sovelluksia ja avaa peli uudestaan.'; $('aloita').disabled = true; show('valikko'); }
function ready(three) {
  THREE = three;
  try { initView(); newShift(1); buildTown(G.town); } catch (e) { return broken(e); }
  $('aloita').disabled = false; $('aloita').textContent = 'Aloita vuoro'; show('valikko');
}
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); broken('context lost'); });
drawStick();
