// Ralli v1 (#784): the rally, the run, the thumbs, the screens and the saves.
'use strict';

const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:ralli:', BACK = 5, REPAIR = 60, LOST = 22;
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v === null ? d : v; } catch (e) { return d; } };
const save = (k, v) => { try { v === null ? localStorage.removeItem(KEY + k) : localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) { /* plays on without saving */ } };
const isTime = v => Number.isFinite(v) && v > 0 && v < 1e5, cent = t => Math.round(t * 100) / 100;
const clock = (t, n = 2) => { const u = 10 ** n, c = Math.floor(t * u + 1e-6), m = Math.floor(c / u / 60); return m + '.' + ((c - m * 60 * u) / u).toFixed(n).padStart(n + 3, '0').replace('.', ','); };
const gapText = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1).replace('.', ',');

// ---- Saves: 'parhaat' = { sora|yo|lumi: { t, split: [2] }, ralli: { t } }, 'kesken' = the rally
// waiting for its next stage { seed, times, damage }, 'aani' = the co-driver's voice,
// 'kuvakulma' = 'takaa' when the car is watched from behind ----
const best = {};
(function readBest() {
  const raw = load('parhaat', {}); if (!raw || typeof raw !== 'object') return;
  for (const d of STAGES) { const r = raw[d.id]; if (r && isTime(r.t)) best[d.id] = { t: r.t, split: Array.isArray(r.split) && r.split.length === 2 && r.split.every(isTime) ? r.split : null }; }
  if (raw.ralli && isTime(raw.ralli.t)) best.ralli = { t: raw.ralli.t };
})();
function readRally() {
  const r = load('kesken', null);
  if (!r || !Number.isInteger(r.seed) || !Array.isArray(r.times) || r.times.length >= STAGES.length || !r.times.every(isTime) || !(r.damage >= 0 && r.damage <= 100)) return null;
  return { seed: r.seed, times: r.times, damage: r.damage };
}
Kartturi.on = load('aani', true) !== false;
let behind = load('kuvakulma', '') === 'takaa';

// ---- The other drivers: made-up people, each as quick as the day (the seed) makes them ----
const RIVALS = [['Vesa Vauhkonen', 0.91], ['Saara Sorala', 0.94], ['Tapio Tuisku', 0.98], ['Kerttu Kaarre', 1.02], ['Osmo Ojala', 1.07], ['Pirkko Penkka', 1.13], ['Lauri Luisu', 1.2], ['Helmi Hidas', 1.3]];
function rivalTimes(seed, index) {
  const roll = dice(seed * 31 + index * 977 + 5);
  return RIVALS.map(([name, pace]) => ({ name, t: cent(STAGES[index].par * (pace + (roll() - 0.5) * 0.05)) }));
}
// The table after the given stages: sorted, the player among the others (first on a tie).
function table(seed, stages, mine) {
  const rows = RIVALS.map(([name], i) => ({ name, t: cent(stages.reduce((sum, n) => sum + rivalTimes(seed, n)[i].t, 0)) }));
  return [{ name: 'Sinä', t: cent(mine), me: true }, ...rows].sort((a, b) => a.t - b.t);
}
const placeOf = rows => rows.findIndex(r => r.me) + 1;

// ---- The run ----
let R = null, S = null, mode = 'lataus';      // R: the rally or null; mode: lataus, valikko, ajo, tauko, tulos, loppu
const stages = [];
const stageAt = n => stages[n] || (stages[n] = buildStage(n));
function begin(n, rally) {
  R = rally || null; show('lataus');
  // One picture first, so "Ladataan" is seen while the forest grows.
  setTimeout(() => { prepare(n); show('ajo'); }, 40);
}
function prepare(n) {
  const stage = stageAt(n), car = makeCar(stage);
  car.damage = car.engine = R ? R.damage : 0;   // the service puts the parts back; the engine keeps what it could not mend
  S = { n, stage, car, steps: 0, added: 0, hold: 3.6, lamp: 4, going: false, safe: stage.start, splits: [], stuck: 0, note: '', noteT: 0, seed: R ? R.seed : Math.floor(Math.random() * 1e6) };
  Kartturi.reset();
  if (V && V.stage !== stage) buildWorld(stage); else if (V) { V.eyeY = null; cabFor(stage.def.id); }
}
const timeNow = () => cent(S.steps * DT + S.added);

// One small step of the run: the car, then what it met.
function stepRun() {
  const c = S.car, st = S.stage;
  S.steps++; stepCar(st, c, hands());
  if (c.hit) { play(c.hit > 7 ? 'kolari' : 'puu', clamp(c.hit * 0.05, 0.12, 0.45)); if (c.hit > 3) buzz(); c.hit = 0; }
  if (c.fell.length) {
    play('metalli', 0.25, 0.8); if (c.fell.includes('pyora')) say('Pyörä irtosi!<small>Maaliin pääsee hitaammin</small>', 3);
    c.fell.length = 0;
  }
  if (c.landed > 1.2) play('tomahdys', clamp(c.landed * 0.08, 0.1, 0.35)); c.landed = 0;
  const off = Math.abs(c.at.lat) - st.def.half;
  if (off < 0) S.safe = Math.max(S.safe, Math.min(c.at.s, st.finish - 1));
  // Off the road or against a tree: the button that puts the car back comes up.
  S.stuck = c.at.s > st.start + 6 && (off > 1.2 || Math.hypot(c.vx, c.vy) < 1) ? S.stuck + DT : Math.max(0, S.stuck - DT * 4);
  if (S.splits.length < 2 && c.at.s >= st.finish * (S.splits.length + 1) / 3) split();
  if (c.at.s >= st.finish) return finish();
  if (Math.abs(c.at.lat) > LOST) back();
}
// Your best run so far to compare with, or else the quickest rival's even share.
function split() {
  const i = S.splits.length, t = timeNow(), old = best[S.stage.def.id]; S.splits.push(t);
  const lead = Math.min(...rivalTimes(S.seed, S.n).map(r => r.t)), d = t - (old && old.split ? old.split[i] : lead * (i + 1) / 3);
  say(`Väliaika ${clock(t, 1)}<b class="${d <= 0 ? 'hyva' : 'huono'}">${gapText(d)}</b><small>${old && old.split ? 'omaan parhaaseen' : 'kärkeen'}</small>`, 3.5);
}
// Back on the road where the car last was on it: never further than it has driven.
function back() {
  S.added += BACK; putOnRoad(S.stage, S.car, S.safe); S.stuck = 0; S.car.hit = 0; S.car.landed = 0;
  Kartturi.said = -1; Kartturi.follow(S.stage.notes, S.car.at.s, 0); if (V) V.eyeY = null;
  letGo(); say(`Takaisin tielle<b class="huono">+${BACK} s</b>`, 2.2);
}
function finish() {
  const id = S.stage.def.id, t = timeNow(), old = best[id], A = window.AiPelitScores;
  S.t = t; S.record = !!old && t < old.t;
  if (!old || t < old.t) best[id] = { t, split: S.splits.slice() };
  // In a rally the nickname is asked for at the end, not between the stages.
  if (A) { A.board('ek-' + (S.n + 1), S.stage.def.name); A.submit(t, !!R); }
  if (R) {
    R.times.push(t); R.after = S.car.damage; R.damage = Math.max(0, S.car.engine - REPAIR);
    if (R.times.length === STAGES.length) {
      R.total = cent(R.times.reduce((a, b) => a + b, 0)); R.record = !!best.ralli && R.total < best.ralli.t;
      if (!best.ralli || R.total < best.ralli.t) best.ralli = { t: R.total };
      save('kesken', null); if (A) { A.board('ralli', 'Koko ralli'); A.submit(R.total); }
    } else keepRally();
  }
  save('parhaat', best); play('onnistui', 0.3); show('tulos');
}
function keepRally() { save('kesken', { seed: R.seed, times: R.times, damage: R.damage }); }

// ---- The thumbs: the left half steers sideways, the right half is gas (up) and brake (down) ----
// Each half has its own finger, and the middle is wherever that finger came down.
const hold = { ohjaus: null, polkimet: null, kasi: null }, FULL = 62, PEDAL = 46;
function hands() {
  const a = hold.ohjaus, b = hold.polkimet, dx = a ? clamp((a.x - a.x0) / FULL, -1, 1) : 0, dy = b ? (b.y0 - b.y - Math.sign(b.y0 - b.y) * 5) / PEDAL : 0, far = b ? Math.abs(b.y0 - b.y) > 5 : false;
  return { steer: Math.sign(dx) * Math.abs(dx) ** 1.35, gas: far && dy > 0 ? Math.min(1, dy) : 0, brake: far && dy < 0 ? Math.min(1, -dy) : 0, hand: !!hold.kasi };
}
function letGo() { hold.ohjaus = hold.polkimet = hold.kasi = null; sticks(); }
function sticks() {
  for (const [id, up] of [['ohjaus', false], ['polkimet', true]]) {
    const h = hold[id], el = $(id), dot = el.firstElementChild, r = $('peli').getBoundingClientRect();
    el.classList.toggle('on', !!h);
    el.style.left = h ? h.x0 - r.left + 'px' : ''; el.style.top = h ? h.y0 - r.top + 'px' : ''; el.style.bottom = h ? 'auto' : ''; el.style.right = h ? 'auto' : '';
    dot.style.transform = h ? (up ? `translateY(${clamp(h.y - h.y0, -PEDAL - 5, PEDAL + 5)}px)` : `translateX(${clamp(h.x - h.x0, -FULL, FULL)}px)`) : '';
  }
  $('kasijarru').classList.toggle('on', !!hold.kasi);
}
function down(e, part) { e.preventDefault(); if (hold[part]) return; hold[part] = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone already */ } sticks(); }
$('alue').addEventListener('pointerdown', e => down(e, e.clientX < innerWidth / 2 ? 'ohjaus' : 'polkimet'));
$('kasijarru').addEventListener('pointerdown', e => down(e, 'kasi'));
for (const el of [$('alue'), $('kasijarru')]) {
  el.addEventListener('pointermove', e => {
    for (const k in hold) if (hold[k] && hold[k].id === e.pointerId) {
      const h = hold[k]; h.x = e.clientX; h.y = e.clientY;
      // A thumb that slides past the end takes the middle along, so turning back answers at once.
      h.x0 = clamp(h.x0, h.x - FULL - 12, h.x + FULL + 12); h.y0 = clamp(h.y0, h.y - PEDAL - 16, h.y + PEDAL + 16); sticks();
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, e => { for (const k in hold) if (hold[k] && hold[k].id === e.pointerId) hold[k] = null; sticks(); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}

// ---- Sound ----
const A = window.AiPelitAanet, loops = {};
if (A) A.load(['moottori', 'rullaus', 'tuuli', 'sade', 'kolari', 'puu', 'tomahdys', 'metalli', 'naksu', 'valinta', 'onnistui', 'hiekka', 'lumi']);
function play(name, vol, rate) { if (A) A.play(name, { vol, rate: rate || 1 }); }
function buzz() { try { if (navigator.vibrate) navigator.vibrate(50); } catch (e) { /* no motor */ } }
let gearWas = 1, skid = 0;
function hum(dt) {
  if (!A) return;
  if (mode !== 'ajo') { for (const k in loops) { loops[k].stop(); delete loops[k]; } return; }
  const c = S.car, v = Math.hypot(c.vx, c.vy), gas = hands().gas, want = {
    moottori: [0.55 + 1.35 * c.rpm / CAR.revs, 0.14 + 0.15 * gas + 0.05 * c.rpm / CAR.revs],
    rullaus: [0.7 + v / 45, c.air > 0 ? 0 : clamp(v / 130, 0, 0.22) + c.slide * 0.08], tuuli: [0.8 + v / 90, clamp((v - 14) / 260, 0, 0.12)],
  };
  if (S.stage.def.id === 'yo') want.sade = [1, 0.14];
  for (const k in want) { if (!loops[k]) loops[k] = A.loop(k, { vol: 0 }); loops[k].set({ rate: want[k][0], vol: want[k][1] }); }
  if (c.gear !== gearWas) { gearWas = c.gear; play('naksu', 0.12, 0.7); }
  skid -= dt; if (c.slide > 0.45 && c.air <= 0 && skid <= 0) { skid = 0.4; play(S.stage.snow ? 'lumi' : 'hiekka', 0.1 + c.slide * 0.1, 0.8 + Math.random() * 0.3); }
}

// ---- Screens ----
let sayT = 0;
function say(html, sec) { $('viesti').innerHTML = html; sayT = sec; }
function show(m) {
  if (m === mode && m !== 'valikko') return;
  mode = m; letGo(); document.body.classList.toggle('ajo', m === 'ajo');
  for (const [id, on] of [['peli', m === 'ajo' || m === 'tauko'], ['valikko', m === 'valikko'], ['taukoruutu', m === 'tauko'], ['tulos', m === 'tulos'], ['loppu', m === 'loppu'], ['lataus', m === 'lataus']]) $(id).hidden = !on;
  if (m !== 'ajo') Kartturi.hush();
  if (m === 'valikko') menu();
  if (m === 'tauko') $('taukonimi').textContent = S.stage.def.name;
  if (m === 'tulos') result();
  if (m === 'loppu') ending();
  hum(0); ask(); chooseList();
}
// The shared list: the whole rally, or the stage just driven alone. scores.js loads after this
// file, so index.html calls this once more then.
function chooseList() {
  if (!window.AiPelitScores) return;
  if (S && !R && mode !== 'valikko') AiPelitScores.board('ek-' + (S.n + 1), S.stage.def.name); else AiPelitScores.board('ralli', 'Koko ralli');
}
function menu() {
  const r = readRally();
  $('jatkaralli').hidden = !r; if (r) $('jatkaralli').innerHTML = `Jatka rallia<small>${r.times.length + 1}. erikoiskoe: ${STAGES[r.times.length].name}</small>`;
  $('uusi').className = r ? 'toinen' : ''; $('uusi').innerHTML = `Uusi ralli<small>${best.ralli ? 'Paras ' + clock(best.ralli.t) : 'Kolme erikoiskoetta'}</small>`;
  $('patkat').textContent = '';
  STAGES.forEach((d, n) => { const el = document.createElement('button'); el.type = 'button'; el.className = 'toinen'; el.innerHTML = `${d.name}<small>${d.kind}</small><small class="aika">${best[d.id] ? clock(best[d.id].t) : 'ei ajettu'}</small>`; el.onclick = () => begin(n); $('patkat').append(el); });
  voiceText(); viewText(); if (no3d) broken();
}
function voiceText() { $('aani').textContent = 'Kartturin ääni: ' + (Kartturi.on ? 'päällä' : 'pois'); $('aani2').textContent = $('aani').textContent; }
// ---- The view: from the driver's seat, or from behind the car. The run itself does not know which ----
function viewText() { $('nakyma').textContent = $('nakyma2').textContent = 'Näkymä: ' + (behind ? 'auton takaa' : 'auton sisältä'); if (V) V.behind = behind; $('mittari').hidden = !behind; }
function setView(b) { behind = b; save('kuvakulma', b ? 'takaa' : 'sisalta'); if (V) V.eyeY = null; viewText(); ask(); }
function rowsHtml(rows) { const lead = rows[0].t; return rows.map((r, i) => `<li class="${r.me ? 'mina' : ''}"><i>${i + 1}.</i><span>${r.name}</span><b>${i ? gapText(r.t - lead) : clock(r.t)}</b></li>`).join(''); }
function result() {
  const rows = table(S.seed, [S.n], S.t), last = R && R.times.length === STAGES.length;
  $('tulosnimi').textContent = S.record ? 'Oma ennätys!' : `${R ? S.n + 1 + '. ' : ''}${S.stage.def.name}`;
  $('tulosaika').textContent = clock(S.t);
  $('tulosrivi').textContent = `${placeOf(rows)}. sija` + (S.added ? ` · tielle palautuksia +${S.added} s` : '');
  $('tulostaulu').innerHTML = rowsHtml(rows);
  const hurt = Math.round(S.car.damage); let text = hurt ? `Auton vauriot ${hurt} %.` : 'Auto on ehjä.';
  if (R && !last) { const all = R.times.map((t, i) => i), sum = table(R.seed, all, R.times.reduce((a, b) => a + b, 0)); text += (hurt ? ` Huolto korjasi: jäljellä ${Math.round(R.damage)} %.` : '') + (R.times.length > 1 ? ` Rallissa olet ${placeOf(sum)}. sijalla.` : ''); }
  $('huolto').textContent = text;
  $('seuraava').textContent = !R ? 'Aja uudestaan' : last ? 'Rallin tulokset' : `Seuraava: ${STAGES[S.n + 1].name}`;
}
function ending() {
  const rows = table(R.seed, [0, 1, 2], R.total), p = placeOf(rows);
  $('loppunimi').textContent = p === 1 ? 'Voitit rallin!' : p <= 3 ? `Palkintopallilla: ${p}. sija` : `${p}. sija`;
  $('loppuaika').textContent = clock(R.total); $('loppurivi').textContent = R.record ? 'Uusi oma ennätys!' : 'Kokonaisaika';
  $('lopputaulu').innerHTML = rowsHtml(rows);
}
function newRally() { R = { seed: Math.floor(Math.random() * 1e6), times: [], damage: 0 }; keepRally(); begin(0, R); }
$('uusi').onclick = $('uusiralli').onclick = newRally;
$('jatkaralli').onclick = () => { const r = readRally(); if (r) begin(r.times.length, r); };
$('seuraava').onclick = () => { if (!R) begin(S.n); else if (R.times.length === STAGES.length) show('loppu'); else begin(R.times.length, R); };
$('valikkoon').onclick = $('valikkoon2').onclick = $('lopeta').onclick = () => show('valikko');
$('tauko').onclick = () => { if (mode === 'ajo') show('tauko'); };
$('kamera').onclick = $('nakyma').onclick = $('nakyma2').onclick = () => setView(!behind);
$('jatka').onclick = () => { if (S.going) { S.hold = 1.5; S.lamp = 9; } show('ajo'); };
$('alusta').onclick = () => begin(S.n, R);
$('palauta').onclick = () => { if (mode === 'ajo' && S.going) back(); };
$('aani').onclick = $('aani2').onclick = () => { Kartturi.on = !Kartturi.on; save('aani', Kartturi.on); if (!Kartturi.on) Kartturi.hush(); voiceText(); };

// ---- The frame loop ----
let raf = 0, last = 0, left = 0;
function ask() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
// Before the start, and for a moment after a pause, the car is held and the clock stands.
function run(dt) {
  if (S.hold > 0) {
    S.hold -= dt; const lamp = Math.max(0, Math.ceil(S.hold));
    S.car.rpm += (CAR.idle + hands().gas * 4200 - S.car.rpm) * Math.min(1, dt * 8);
    if (lamp !== S.lamp) { S.lamp = lamp; if (lamp && lamp < 4) play('valinta', 0.2, 0.8); }
    if (S.hold > 0) return;
    dt = -S.hold; S.hold = 0; left = 0; if (!S.going) { S.going = true; say('AJA!', 1.1); play('valinta', 0.3, 1.5); }
  }
  left += dt / DT;
  while (left >= 1 && mode === 'ajo' && S.hold <= 0) { left--; stepRun(); }
}
const put = (el, k, v) => { if (el[k] !== v) el[k] = v; };
function hud(dt) {
  const c = S.car, k = Kartturi, st = S.stage;
  k.follow(st.notes, c.at.s, c.vx);
  const n = st.notes[k.next], m = st.notes[k.next + 1], way = Math.max(0, Math.round((n.s - c.at.s) / 10) * 10), fast = S.going && tooFast(st, c), key = k.next + '|' + way + fast;
  if (key !== k.shown) {
    k.shown = key; const word = q => q.dir ? `${q.dir < 0 ? 'Vasen' : 'Oikea'} ${q.grade}${q.tail ? '<em>' + q.tail + '</em>' : ''}` : q.tail[0].toUpperCase() + q.tail.slice(1);
    $('nuotti').innerHTML = `${noteIcon(n)}<span>${word(n)}<small>${fast ? 'Jarruta!' : way ? way + ' m' : 'nyt'}</small></span>`;
    $('nuotti').classList.toggle('kova', fast);
    $('nuotti2').innerHTML = m ? noteIcon(m) + `<span>${word(m)}</span>` : '';
  }
  if (behind) {   // the dashboard is not in the picture, so its numbers are on the screen
    const text = `${Math.round(Math.abs(c.vx) * 3.6)}<small>km/h</small><span>${c.vx < -0.5 ? 'Pakki' : S.hold > 0 ? 'Vapaa' : c.gear + '. vaihde'}${c.damage > 35 ? '<b>VIKA</b>' : ''}</span>`;
    if (S.meter !== text) $('mittari').innerHTML = S.meter = text;
  }
  put($('kello'), 'textContent', clock(timeNow(), 1)); put($('matka').style, 'width', (100 * clamp(c.at.s / st.finish, 0, 1)).toFixed(1) + '%');
  put($('palauta'), 'hidden', !(S.going && S.stuck > 1.2));
  const wrong = S.going && c.vx > 3 && Math.cos(c.h - c.at.h) < -0.3;
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('viesti').textContent = ''; } else put($('viesti'), 'innerHTML', S.hold > 0 ? (S.lamp > 3 && !S.going ? `${st.def.name}` : S.lamp ? String(Math.min(3, S.lamp)) : '') : wrong ? 'Väärä suunta' : '');
  put($('ohje'), 'hidden', S.going && c.at.s > 45);
}
function frame(now) {
  raf = 0;
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
  if (mode === 'ajo') { run(dt); if (mode === 'ajo') { hud(dt); hum(dt); } }
  if (V && S && mode !== 'lataus') drawView(S.car, mode === 'ajo' ? dt : 0, hands(), { held: S.hold > 0 });
  if (mode === 'ajo' && !raf) raf = requestAnimationFrame(frame);
}
new ResizeObserver(ask).observe($('c'));
addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'ajo') show('tauko'); hum(0); } });

// ---- The start ----
function broken() { $('vika').hidden = false; $('vika').textContent = 'Peli tarvitsee 3D-grafiikkaa, eikä se käynnistynyt tällä laitteella. Sulje muita sovelluksia ja avaa peli uudestaan.'; for (const b of document.querySelectorAll('#uusi, #jatkaralli, #patkat button')) b.disabled = true; }
function ready(three) {
  THREE = three;
  try { initView(); prepare(0); } catch (e) { V = null; no3d = true; console.warn(e); }
  show('valikko');
}
function failed() { no3d = true; show('valikko'); }
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); no3d = true; V = null; S = null; show('valikko'); });
