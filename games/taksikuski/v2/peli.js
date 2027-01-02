// Taksikuski v2 (#1166): the shift, the passengers, the thumbs, the sounds and the screens.
'use strict';

const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:taksikuski:', DT = 1 / 60;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* plays on without saving */ } };

// Saves: 'nakyma' 1 from the seat or 0 from behind, 'taso' the highest shift open (1-6), 'parhaat' { shift: most euros }, 'tahdet' { shift: stars }.
const level = () => clamp(Math.floor(Number(load('taso', 1))) || 1, 1, SHIFTS.length);
const kept = k => { const v = load(k, {}); return typeof v === 'object' ? v : {}; };
const starsOf = (def, money, fines, why) => why === 'kortti' || money < def.goal ? 0 : 1 + (money >= def.goal * 1.5) + !fines;

// ---- The shift. G: { n: 1-6, def, town, T, taxi, J, ride, goal, route, arrows, side, time, money, serious, fines, done } ----
let G = null, mode = 'valikko';
function newShift(n, seed = Math.floor(Math.random() * 1e6)) {
  const def = SHIFTS[n - 1], town = makeTown(def.plan), T = makeTraffic(town, def.cars, seed);
  G = { n, def, town, T, taxi: makeTaxi(town), J: makeJudge(), ride: null, goal: null, route: null, arrows: [], side: 0, time: def.time, hints: {}, money: 0, serious: 0, fines: [], done: 0, steps: 0 };
  T.cars = T.cars.filter(c => Math.hypot(c.x - G.taxi.x, c.z - G.taxi.z) > 25);
  nextRide();
}
// A random place by the kerb that is at least `low` and about at most `high` metres' drive away.
function pickPlace(from, low, high) {
  let best = null;
  for (let k = 0; k < 40; k++) {
    const n = G.town.nodes[Math.floor(G.T.roll() * G.town.nodes.length)], d = Math.floor(G.T.roll() * 4);
    if (!allowed(n, d)) continue;
    const s = n.arms[d].zebra ? (G.T.roll() < 0.5 ? 16 : LEG - 14) : 16 + G.T.roll() * (LEG - 32), way = findRoute(G.town, from, { n, d, s });
    const miss = Math.max(low - way.len, way.len - high, 0); if (!best || miss < best.miss) best = { n, d, s, len: way.len, miss };
    if (!miss) break;
  }
  return best;
}
const taxiLeg = () => { const at = G.taxi.at; return at.road && at.legal ? { n: at.n, d: at.d, s: at.s } : null; };
function nextRide() {
  const from = taxiLeg() || G.lastLeg, place = pickPlace(from, 60, G.done ? 260 : 90);
  G.ride = { state: 'odottaa', from: place, to: null, kind: KINDS[G.done < 1 ? 0 : Math.floor(G.T.roll() * KINDS.length)], name: NAMES[Math.floor(G.T.roll() * NAMES.length)], look: Math.floor(G.T.roll() * 1e6), mood: 5, t: 0 };
  G.goal = place;
}
// Who is on foot in the picture: the walkers, and the passenger on the way in or out.
function folk() {
  const list = G.T.people.filter(p => p.state !== 'poissa').map(p => ({ ...walkerPose(p), look: p.look, step: p.moving ? G.T.t * 9 : 0, down: p.hurt > 0 })), r = G.ride;
  if (r.state !== 'kyyti') {
    const g = r.state === 'ulos' ? r.to : r.from, p = legPose(g.n, g.d, g.s), side = k => ({ x: p.x + Math.cos(p.h) * k, z: p.z + Math.sin(p.h) * k }), kerb = side(HALF - LANE + 0.9), c = G.taxi;
    const door = { x: c.x + Math.cos(c.h) * 1.2, z: c.z + Math.sin(c.h) * 1.2 }, k = r.state === 'sisaan' ? clamp(r.t / 1.1, 0, 1) : r.state === 'ulos' ? 1 - clamp(r.t / 1.1, 0, 1) : 0;
    list.push({ x: kerb.x + (door.x - kerb.x) * k, z: kerb.z + (door.z - kerb.z) * k, h: p.h + (r.state === 'ulos' ? 1 : -1) * Math.PI / 2, look: r.look, step: k > 0 && k < 1 ? G.T.t * 10 : 0 });
  }
  return list;
}
const clock = s => `${Math.floor(s / 60)}.${String(Math.floor(s % 60)).padStart(2, '0')}`;
const euro = v => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',') + ' €';
function stepRide(dt) {
  const r = G.ride, c = G.taxi, at = c.at, g = G.goal; r.t += dt;
  const there = g && at.road && at.n === g.n && at.d === g.d && Math.abs(at.s - g.s) < 5.5 && at.lat > 0.4 && Math.abs(c.v) < 0.3;
  if (r.state === 'odottaa' && there) { r.state = 'sisaan'; r.t = 0; G.goal = null; }
  else if (r.state === 'sisaan' && Math.abs(c.v) > 1) { r.state = 'odottaa'; G.goal = r.from; }   // driven off with the door open
  else if (r.state === 'sisaan' && r.t > 1.3) {
    r.state = 'kyyti'; r.t = 0; r.to = G.goal = pickPlace(taxiLeg() || r.from, 170, 420); r.fare = Math.round((4 + r.to.len / 30) * 2) / 2; r.due = (r.to.len / 5.5 + 25) * r.kind.hurry; r.late = false; play('tomahdys', 0.12, 1.4);
    say(`<small>${r.name}:</small>”${r.kind.says[Math.floor(G.T.roll() * r.kind.says.length)]}”`, '', 3.5);
  } else if (r.state === 'kyyti') {
    // Hard braking and sharp bends wear the passenger's mood, and so does being late.
    if (Math.abs(c.acc) > 7 || Math.abs(c.yaw * c.v) > 5.4) { r.mood -= 0.6 * r.kind.tender * dt; if (!r.rough) { r.rough = true; say(`${r.name}: ”Hui, pehmeämmin!”`, '', 2); } }
    if (r.t > r.due) { r.mood -= 0.05 * dt; if (!r.late) { r.late = true; say(`${r.name}: ”Ehditäänköhän me?”`, '', 2); } }
    r.mood = clamp(r.mood, 1, 5);
    if (there) { const tip = Math.round(r.fare * r.kind.tip * (r.mood - 1) / 8 * 2) / 2; r.state = 'ulos'; r.t = 0; G.goal = null; G.done++; play('onnistui', 0.3); G.money += r.fare + tip; say(`+${euro(r.fare + tip)}<small>${'★'.repeat(Math.round(r.mood))}${'☆'.repeat(5 - Math.round(r.mood))} ${tip ? 'tippi ' + euro(tip) : 'ei tippiä'}</small>`, 'hyva', 3); }
  } else if (r.state === 'ulos' && r.t > 1.3) nextRide();
}
// The way to the goal from here, the turn that comes next and the arrows on the street.
function navigate() {
  const c = G.taxi, leg = taxiLeg(); if (leg) G.lastLeg = leg;
  if (!G.goal) { G.route = null; G.arrows = []; G.side = 0; c.plan = c.at.road ? c.at.d : c.plan; return; }
  if (leg || !G.route) G.route = findRoute(G.town, G.lastLeg, G.goal);
  const r = G.route, at = c.at, next = r.turns[0];
  const from = G.lastLeg, left = LEG - from.s; G.turn = next ? { e: turnOf(next.d, next.e), far: leg ? left : 0 } : null;
  if (at.road) { c.plan = next ? next.e : at.d; G.side = next && left < 32 ? [0, 1, 0, -1][turnOf(next.d, next.e)] : 0; }
  const list = [], push = (pose, far) => { if (far > 5 && list.length < ARROWS_MOST) list.push(pose); };
  let far = leg ? left : 0; const end = next ? LEG : G.goal.s;
  for (let s = Math.ceil(from.s / 5) * 5; s < end && leg; s += 5) push(legPose(from.n, from.d, s), s - from.s);
  r.turns.slice(0, 3).forEach((t, i) => {
    const len = move(t.d, t.e).len, last = i === r.turns.length - 1;
    if (leg || i) for (let s = 1.5; s < len; s += 4) push(movePose(t.n, t.d, t.e, s), far + s);
    far += len; for (let s = 2; s < (last ? G.goal.s : LEG); s += 5) push(legPose(t.n, t.e, s), far + s); far += LEG;
  });
  G.arrows = list;
}
function breach(id) {
  const [name, fine, serious] = RULES[id]; play(id === 'kolari' || id === 'ihminen' ? 'kolari' : 'virhe', 0.25);
  G.money -= fine; G.fines.push(id); if (G.ride.state === 'kyyti') G.ride.mood = Math.max(1, G.ride.mood - (serious ? 2 : 1));
  if (serious) { G.serious++; navigator.vibrate?.(60); }
  say(`${name}<small>Sakko ${fine} €${serious ? ` · törkeä rike ${G.serious}/3` : ''}</small>`, 'huono', 3.5);
}
function stepShift(stick) {
  const c = G.taxi; hint(); stepTaxi(G.town, c, stick, DT); stepTraffic(G.T, c, DT);
  for (const id of judge(G.J, G.T, c, DT)) { breach(id); if (G.serious >= 3) return end('kortti'); }
  if (c.hit) { if (c.hit > 3) play('tomahdys', 0.25); c.hit = 0; }
  stepRide(DT); if (G.steps++ % 6 === 0 || G.goal && !G.route) navigate();
  // The last ride may be driven to its end.
  G.time = Math.max(0, G.time - DT); if (!G.time && G.ride.state === 'odottaa') end('aika');
}
// The first two times a new kind of place is near, its rule in a few words.
const HINTS = {
  tasa: 'Tasa-arvoinen risteys<small>Oikealta tuleva menee ensin</small>', karki: 'Väistä<small>Risteävän tien autot menevät ensin</small>', stop: 'STOP<small>Pysähdy kokonaan, sitten väistä</small>',
  etuajo: 'Etuajo-oikeus<small>Muut väistävät sinua</small>', suojatie: 'Suojatie<small>Päästä ihmiset yli</small>',
};
function hint() {
  const at = G.taxi.at; if (!at.road || sayT > 0 || G.taxi.v < 2) return;
  const n = at.to, far = LEG - at.s, place = at.road.zebra && at.s < ZEBRA ? ['suojatie', ZEBRA - at.s] : [n.kind !== 'karki' ? n.kind : at.d % 2 === n.main ? 'etuajo' : n.stop ? 'stop' : 'karki', far], [id, m] = place;
  const key = id + at.road.id; if (!HINTS[id] || m > 30 || m < 12 || G.hints[key] || (G.hints[id] || 0) >= 2) return;
  G.hints[key] = 1; G.hints[id] = (G.hints[id] || 0) + 1; say(HINTS[id], '', 2.2);
}
function end(why) {
  const { n, def, money, fines } = G, stars = G.stars = starsOf(def, money, fines.length, why), best = kept('parhaat'), won = kept('tahdet'), A = window.AiPelitScores, counts = money > 0 && why !== 'kortti', record = counts && !(best[n] >= money);
  if (record) { best[n] = money; save('parhaat', best); }
  if (stars > (won[n] || 0)) { won[n] = stars; save('tahdet', won); }
  const opens = stars && n === level() && n < SHIFTS.length; if (opens) save('taso', n + 1);
  const count = {}; for (const id of fines) count[id] = (count[id] || 0) + 1;
  $('loppunimi').textContent = why === 'kortti' ? 'Ajokortti lähti!' : stars ? 'Hyvä vuoro!' : 'Vuoro päättyi';
  $('lasku').innerHTML = `<div class="tahdet">${starText(stars)}</div><div class="iso">${euro(money)}</div><p>${record ? 'Oma ennätys! ' : ''}Kyytejä ${G.done} · tavoite ${def.goal} €</p>
    <ul>${Object.keys(count).map(id => `<li><span>${RULES[id][0]}${count[id] > 1 ? ' ×' + count[id] : ''}</span><b>−${RULES[id][1] * count[id]} €</b></li>`).join('')}</ul><p>${why === 'kortti' ? 'Kolme törkeää rikettä päätti vuoron.' : !fines.length ? 'Ei yhtään rikettä!' : ''}${opens ? ' Uusi vuoro aukesi.' : ''}</p>`;
  $('seuraava').hidden = n >= level(); $('uudestaan').className = $('seuraava').hidden ? '' : 'toinen';
  play(stars ? 'voitto' : 'valinta', 0.3); show('loppu');
  if (A && counts) { A.board('vuoro-' + n, def.name); A.submit(money); }
}
const starText = k => '★'.repeat(k) + '<i>' + '★'.repeat(3 - k) + '</i>';

// ---- The thumbs: the left one drives with a round stick, the right one turns the camera (Eero's choice) ----
const REACH = 58, LOOK = 130;   // pixels to the stick's edge; pixels for a quarter turn of the camera
let hold = null, look = null, view = 0, rest = 0, inside = load('nakyma', 1) !== 0;   // inside: from the driver's seat
const stickHome = () => { const r = $('peli').getBoundingClientRect(); return [96, r.height - 104]; };
const stickNow = () => hold ? { x: clamp((hold.x - hold.x0) / REACH, -1, 1), y: clamp((hold.y0 - hold.y) / REACH, -1, 1) } : { x: 0, y: 0 };
function drawStick() {
  const el = $('tikku'), home = stickHome(), s = stickNow(); el.classList.toggle('on', !!hold); el.style.left = (hold ? hold.x0 : home[0]) + 'px'; el.style.top = (hold ? hold.y0 : home[1]) + 'px';
  el.firstElementChild.style.transform = `translate(${s.x * REACH}px, ${-s.y * REACH}px)`;
}
function letGo() { hold = look = null; view = 0; drawStick(); }
// The head or the camera turns back once the thumb has let go; the camera, and a mouse that never lets go, also when it rests while the car drives.
function turnView(dt) { rest += dt; if (rest > (look ? 1.5 : 0.5) && (!look || (!inside || document.pointerLockElement) && G.taxi.v > 2)) view *= Math.exp(-dt * 5); }
const area = $('c');
area.addEventListener('pointerdown', e => {
  e.preventDefault(); if (mode !== 'ajo') return; const f = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY };
  if (e.clientX < innerWidth / 2 ? hold : look) return;
  if (e.clientX < innerWidth / 2) hold = f; else { look = f; rest = 0; }
  try { area.setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone */ } drawStick();
});
area.addEventListener('pointermove', e => {
  if (hold && hold.id === e.pointerId) { const h = hold; h.x = e.clientX; h.y = e.clientY; h.x0 = clamp(h.x0, h.x - REACH - 14, h.x + REACH + 14); h.y0 = clamp(h.y0, h.y - REACH - 14, h.y + REACH + 14); drawStick(); }   // the middle follows a thumb that slides past the edge
  if (look && look.id === e.pointerId && e.clientX !== look.x) { const far = inside ? 2.2 : 2.8; view = clamp(view + (e.clientX - look.x) / LOOK * Math.PI / 2, -far, far); look.x = e.clientX; rest = 0; }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) area.addEventListener(type, e => { if (hold && hold.id === e.pointerId) hold = null; if (look && look.id === e.pointerId) { look = null; rest = 0; } drawStick(); });
area.addEventListener('contextmenu', e => e.preventDefault());

// ---- Sound ----
const A = window.AiPelitAanet, loops = {};
if (A) A.load(['moottori', 'tuuli', 'naksu', 'valinta', 'onnistui', 'virhe', 'kolari', 'tomahdys', 'jarru', 'torvi', 'voitto']);
window.AiPelitTausta?.select(['../musiikki-9/rauha', .6], {});
function play(name, vol, rate) { if (A) A.play(name, { vol, rate }); }
let tick = false, squeal = 0, honk = 0;
function hum(dt) {
  if (!A) return;
  if (mode !== 'ajo') { for (const k in loops) { loops[k].stop(); delete loops[k]; } return; }
  const c = G.taxi, v = Math.abs(c.v), want = { moottori: [0.5 + (v % 8) / 14 + v / 40, 0.07 + Math.max(0, c.acc) * 0.012], tuuli: [0.7 + v / 45, clamp(v / 140, 0, 0.14)] };
  for (const k in want) { if (!loops[k]) loops[k] = A.loop(k, { vol: 0 }); loops[k].set({ rate: want[k][0], vol: want[k][1] }); }
  const on = !!G.side && G.T.t % 0.7 < 0.38; if (on !== tick) { tick = on; if (G.side) play('naksu', 0.1, on ? 1.2 : 1); }
  squeal -= dt; if (c.acc < -7 && v > 4 && squeal <= 0) { squeal = 1; play('jarru', 0.14); }
  // A car that has stood behind or before the taxi for a while gives one polite toot.
  honk = c.v < 0.3 && G.ride.state !== 'sisaan' && G.T.cars.some(o => o.v < 0.2 && !o.in && near(poseAt(o, o.s + 6), c)) && !(c.at.road && c.at.to.kind === 'valot') ? honk + dt : 0; if (honk > 9) { honk = 0; play('torvi', 0.12); }
}

// ---- Screens ----
let sayT = 0;
function say(html, kind, sec) { $('viesti').innerHTML = html; $('viesti').className = kind; sayT = sec; }
function show(m) {
  const shift = m === 'ajo' || m === 'tauko'; mode = m; letGo(); document.body.classList.toggle('ajo', shift);
  for (const [id, on] of [['peli', shift], ['valikko', m === 'valikko'], ['kortti', m === 'kortti'], ['taukoruutu', m === 'tauko'], ['loppu', m === 'loppu']]) $(id).hidden = !on;
  if (m === 'valikko') menu();
  hum(0); ask();
}
function menu() {
  const best = kept('parhaat'), won = kept('tahdet'), open = level(); $('vuorot').textContent = '';
  SHIFTS.forEach((def, i) => {
    const n = i + 1, b = document.createElement('button'); b.type = 'button'; b.disabled = n > open || !V; b.className = n === open ? '' : 'toinen';
    b.innerHTML = `<small>${n}. vuoro</small>${def.name}<small>${n > open ? 'lukossa' : `<span class="tahdet">${starText(won[n] || 0)}</span> ${best[n] ? euro(best[n]) : ''}`}</small>`; b.onclick = () => card(n); $('vuorot').append(b);
  });
  chooseList();
}
// scores.js loads after this file, so index.html calls this once more then.
function chooseList() { if (window.AiPelitScores) AiPelitScores.board('vuoro-' + level(), SHIFTS[level() - 1].name); }
// The card before a shift: its new rule and the sign.
function card(n) {
  const def = SHIFTS[n - 1]; newShift(n); buildTown(G.town); navigate();
  $('korttinimi').textContent = `${n}. vuoro: ${def.name}`; $('korttiteksti').textContent = def.text; $('ohje').hidden = n > 1 || !navigator.maxTouchPoints; $('korttitavoite').textContent = `Ansaitse ${def.goal} € · aikaa ${clock(def.time)}`;
  $('korttimerkki').textContent = ''; if (def.sign) $('korttimerkki').append(signCanvas(...def.sign)); show('kortti');
}
$('aloita').onclick = () => { say('', '', 0); show('ajo'); };
$('uudestaan').onclick = () => card(G.n); $('seuraava').onclick = () => card(G.n + 1);
$('jatka').onclick = () => show('ajo'); $('tauko').onclick = () => show('tauko');
$('tauko').addEventListener('pointerdown', () => show('tauko'));   // a second finger sends no click
function viewText() { $('nakyma').textContent = 'Näkymä: ' + (inside ? 'kuljettajan paikalta' : 'auton takaa'); $('ohjekatse').textContent = inside ? 'Oikea peukalo kääntää päätä: katso sivuille ja peileihin.' : 'Oikea peukalo kääntää kameraa.'; document.body.classList.toggle('sisalla', inside); if (V) fov(); }
$('nakyma').onclick = () => { inside = !inside; save('nakyma', inside ? 1 : 0); viewText(); ask(); };
$('lopeta').onclick = $('valikkoon').onclick = $('takaisin').onclick = () => show('valikko');

const ARROWS = { 0: 'M20 36V8M10 18 20 7l10 11', 1: 'M12 36V20q0-6 6-6h14M24 5l9 9-9 9', 3: 'M28 36V20q0-6-6-6H8M16 5l-9 9 9 9', maali: 'M20 36V6h14l-4 6 4 6H20' };
const put = (id, html) => { const el = $(id); if (el.shown !== html) el.innerHTML = el.shown = html; };
let mapT = 0;
function hud(dt) {
  const r = G.ride, kmh = Math.round(Math.abs(G.taxi.v) * 3.6), turn = G.turn, near = m => (m > 8 ? Math.round(m / 10) * 10 + ' m' : 'nyt');
  const way = !G.goal ? '' : turn ? [ARROWS[turn.e], near(turn.far)] : [ARROWS.maali, near(Math.max(0, G.goal.s - G.lastLeg.s))];
  put('opas', way && `<svg viewBox="0 0 40 40" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="${way[0]}"/></svg><span>${way[1]}<small>${r.state === 'kyyti' ? `Vie ${r.name}${r.kind.mark ? ' · ' + r.kind.mark : ''}` : `Hae ${r.name}`}<br>${G.route ? Math.round(G.route.len / 10) * 10 : 0} m perille</small></span>`); $('opas').hidden = !way;
  put('nopeus', `${kmh}<small>km/h</small>`); $('nopeus').classList.toggle('yli', kmh > G.J.limit + OVER); put('raja', String(G.J.limit));
  put('rahat', `${euro(G.money)}<small> / ${G.def.goal}</small>`); put('kello', clock(G.time)); put('rikkeet', '<span style="color:#ff6a55">✖</span>'.repeat(G.serious));
  if (sayT > 0 && (sayT -= dt) <= 0) $('viesti').textContent = '';
  if (mapT++ % 3 === 0) drawMap();
}
// The round map: the streets, cars and people around, the taxi in the middle and its nose up.
function drawMap() {
  const g = $('kartta').getContext('2d'), c = G.taxi, W = 224, k = W / 130; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#31513a'; g.fillRect(0, 0, W, W);
  g.translate(W / 2, W * 0.58); g.scale(k, k); g.rotate(-c.h); g.translate(-c.x, -c.z); g.lineCap = 'square';
  for (const [width, colour] of [[11, '#aeb4b8'], [8, '#4b5157']]) { g.lineWidth = width; g.strokeStyle = colour; g.beginPath(); for (const r of G.town.roads) { g.moveTo(r.a.x, r.a.z); g.lineTo(r.b.x, r.b.z); } g.stroke(); }
  const dot = (p, r, colour) => { g.fillStyle = colour; g.beginPath(); g.arc(p.x, p.z, r, 0, 7); g.fill(); };
  for (const p of G.arrows) dot(p, 1.3, '#4aa3ff');
  if (G.goal) dot(legPose(G.goal.n, G.goal.d, G.goal.s), 4, '#35e070');
  const mark = (o, colour) => { g.save(); g.translate(o.x, o.z); g.rotate(o.h); g.fillStyle = colour; g.fillRect(-1.5, -3, 3, 6); g.restore(); };
  for (const o of G.T.cars) mark(o, '#fff'); for (const p of G.T.people) if (p.state !== 'poissa') dot(walkerPose(p), 1.4, '#ff8a3c');
  mark(c, '#ffc400');
}

// ---- The frame loop ----
let raf = 0, last = 0, left = 0;
function ask() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0; const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
  if (mode === 'ajo') { left += dt / DT; while (left >= 1 && mode === 'ajo') { left--; stepShift(stickNow()); } if (mode === 'ajo') { turnView(dt); hud(dt); hum(dt); } }
  if (V && G) drawView(G, mode === 'ajo' ? dt : 0);
  if (mode === 'ajo' && !raf) raf = requestAnimationFrame(frame);
}
new ResizeObserver(() => { drawStick(); ask(); }).observe($('c'));
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ajo') show('tauko'); });

function broken(e) { V = null; console.warn(e); $('vika').hidden = false; $('vika').textContent = 'Peli tarvitsee 3D-grafiikkaa, eikä se käynnistynyt tällä laitteella. Sulje muita sovelluksia ja avaa peli uudestaan.'; show('valikko'); }
function ready(three) {
  THREE = three;
  try { initView(); newShift(level()); buildTown(G.town); } catch (e) { return broken(e); }
  viewText(); show('valikko');
}
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); broken('context lost'); });
