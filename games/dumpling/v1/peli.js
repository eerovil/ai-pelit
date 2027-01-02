// The round: shop, opening at home, the collection; touches, sound and the loop.
'use strict';
const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:dumpling:tila';
const ODDS = [[0.62, 0.27, 0.09, 0.02], [0, 0.62, 0.3, 0.08]];   // a plain and a golden steamer
const SWAP = 4;   // this many spare doubles buy a dumpling not seen yet

// ---- What is kept: found dumplings with counts, packs not opened yet, trips made ----
let save = { have: {}, packs: [], trips: 0, last: null };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.have && Array.isArray(s.packs)) save = { ...save, ...s }; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const found = () => NYYTIT.filter(n => save.have[n.id]).length;
const spares = () => NYYTIT.reduce((s, n) => s + Math.max(0, (save.have[n.id] || 0) - 1), 0);

function roll(kind) {
  const unseen = NYYTIT.filter(n => !save.have[n.id]);
  if (kind === 2 && unseen.length) { const easy = Math.min(...unseen.map(n => n.r)); return pick(unseen.filter(n => n.r === easy)); }
  let q = Math.random(), r = 0;
  const odds = ODDS[kind === 1 ? 1 : 0];
  while (r < 3 && q >= odds[r]) q -= odds[r++];
  return pick(NYYTIT.filter(n => n.r === r));
}
// The pack goes and the dumpling comes in one write, so closing the game loses nothing and gives nothing twice.
function openPack() {
  const n = roll(save.packs.shift()), isNew = !save.have[n.id];
  save.have[n.id] = (save.have[n.id] || 0) + 1; save.last = n.id; store();
  return { n, isNew };
}
function swapSpares() {
  if (spares() < SWAP || found() === NYYTIT.length) return false;
  for (let i = 0; i < SWAP; i++) { const most = NYYTIT.reduce((a, b) => (save.have[b.id] || 0) > (save.have[a.id] || 0) ? b : a); save.have[most.id]--; }
  save.packs.unshift(2); store();
  return true;
}

// ---- Screens ----
let phase = 'menu', T = 0, W = 360, H = 640, trip = null, say = '', sayT = 0, bits = [];
let home = null;   // { step: 'film' | 'lid' | 'show', film, lid, kind, n, isNew, age }
let fresh = new Set();
const SCREENS = { menu: ['menu'], shop: ['hud', 'hinku'], bill: ['lasku'], home: [], album: ['kokoelma'], look: [] };
function go(p) {
  phase = p; soft.dents = []; soft.squash = soft.vs = 0; fingers.clear();
  for (const id of ['menu', 'hud', 'hinku', 'lasku', 'kokoelma', 'vihje', 'nimi', 'hyllyyn']) $(id).hidden = !SCREENS[p].includes(id);
  if (p === 'menu') {
    $('menuTxt').textContent = save.trips ? `Löydetty ${found()} / ${NYYTIT.length}. ${found() === NYYTIT.length ? 'Kaikki löytyi!' : 'Mitä seuraavasta rasiasta löytyy?'}` : 'Hinku äidiltä dumplingeja kaupassa. Kotona selviää, mitä rasioissa on.';
    $('avaa').hidden = !save.packs.length; $('avaa').textContent = `Avaa ${save.packs.length} ${save.packs.length === 1 ? 'rasia' : 'rasiaa'}`;
    $('kokoelmaan').textContent = `Kokoelma ${found()} / ${NYYTIT.length}`; $('kokoelmaan').hidden = !found();
  }
  if (p === 'album') album();
  ask();
}
function tell(text, s = 1.5) { say = text; sayT = s; }

function startShop() { trip = newTrip(save.trips); bits = []; say = ''; go('shop'); if (!save.trips) tell('Auta vähän, niin katsotaan.', 2.4); }
const LINES = {
  no: ['EI!', 'Nyt riittää!', 'Ei tule mitään!'], pack: ['No olkoon. Yksi!', 'Huoh. Ota sitten.', 'Hyvä on, hyvä on.'],
  puhelin: ['Haloo?', 'Hetki, puhelin…'], tuttu: ['No mutta hei!', 'Ai mitä kuuluu?'], help: ['Kiitos, kulta!', 'Hyvä apulainen!'], wrong: ['Ei tuota!', 'Ei me sitä tarvita.'], hermo: ['Mikä hinta!', 'Onpa täällä kuuma.'],
};
function shopEvents() {
  for (const e of trip.events.splice(0)) {
    if (LINES[e]) tell(pick(LINES[e]), e === 'no' ? 1.6 : 1.3);
    if (e === 'pack') { play('onnistui', 0.28); burst(shopLayout(W, H).mum + 100, shopLayout(W, H).floor - 120, 14); }
    else if (e === 'no') { play('virhe', 0.25); voice(0); }
    else if (e === 'help') play('pop', 0.35);
    else if (e === 'wrong') play('naksu', 0.4);
    else if (e === 'puhelin') play('kello', 0.15, 1.6);
    else if (e === 'stop' && atTill(trip)) tell('Viimeinen mahdollisuus: kassa!', 2);
    else if (e === 'end') endShop();
  }
}
function endShop() {
  voice(0);
  const packs = tripPacks(trip), gold = packs.includes(1);
  save.packs.push(...packs); save.trips++; store();
  $('laskuOts').textContent = packs.length ? `${packs.length} ${packs.length === 1 ? 'rasia' : 'rasiaa'}!` : 'Ei yhtään rasiaa';
  $('laskuTxt').textContent = (trip.no >= TUNE.maxNo ? 'Kolme kertaa ei: äiti lähti kassalle. ' : '') +
    (!packs.length ? 'Hinku pitkään, kun äiti on puhelimessa, ja päästä irti ennen kuin hermot menevät.' : gold ? 'Autoit niin paljon, että yksi rasia on kultainen: siinä ei ole tavallista!' : `Auta äitiä ${TUNE.goldHelp} kertaa, niin yksi rasia on kultainen. Nyt autoit ${trip.helped}.`);
  $('laskuOk').textContent = packs.length ? 'Kotiin avaamaan' : 'Uudestaan';
  billT = performance.now();
  go('bill');
}
let billT = 0;

function nextPack() {
  if (!save.packs.length) return go('album');
  home = { step: 'film', film: 0, lid: 0, kind: save.packs[0], n: null, isNew: false, age: 0 };
  go('home'); hint();
}
function hint() {
  const text = home.step === 'film' ? 'Revi muovi: vedä →' : home.step === 'lid' ? 'Nosta kansi ↑' : '';
  $('vihje').hidden = !text; $('vihje').textContent = text;
}
function reveal() {
  Object.assign(home, openPack(), { step: 'show', age: 0 });
  if (home.isNew) fresh.add(home.n.id);
  hint(); showName(home.n, home.isNew ? 'UUSI! ' : '');
  $('hyllyyn').hidden = false; $('hyllyyn').textContent = save.packs.length ? `Seuraava rasia (${save.packs.length})` : 'Hyllyyn!';
  soft.squash = -0.35; soft.vs = 3;
  const p = spot(); burst(p.x, p.y, 10 + home.n.r * 26);
  play(home.n.r > 1 ? 'mitali' : home.n.r ? 'nousu' : 'pop', home.n.r > 1 ? 0.35 : 0.3);
}
function showName(n, pre) {
  $('nimi').hidden = false; $('nimi').querySelector('b').textContent = n.name;
  const s = $('nimi').querySelector('span'); s.textContent = pre + RARITY[n.r].name; s.style.background = RARITY[n.r].color;
}
function look(n) {
  home = { step: 'show', n, age: 9, film: 1, lid: 999, kind: 0 };
  go('look'); showName(n, ''); $('hyllyyn').hidden = false; $('hyllyyn').textContent = 'Takaisin hyllyyn';
}
function album() {
  $('kokoelma').querySelector('h2').textContent = `Kokoelma ${found()} / ${NYYTIT.length}`;
  const grid = $('ruudukko'); grid.textContent = '';
  const d = Math.min(3, devicePixelRatio || 1), cells = [];
  for (const n of NYYTIT) {
    const b = document.createElement('button'), c = document.createElement('canvas'), count = save.have[n.id] || 0;
    b.style.setProperty('--vari', RARITY[n.r].color); b.disabled = !count; b.append(c); b.dataset.id = n.id;
    b.setAttribute('aria-label', count ? n.name : 'Löytämättä');
    if (count > 1) b.append(Object.assign(document.createElement('small'), { textContent: '×' + count }));
    if (fresh.has(n.id)) b.append(Object.assign(document.createElement('em'), { textContent: 'UUSI' }));
    b.onclick = () => look(n);
    grid.append(b); cells.push([n, c, count]);
  }
  for (const [n, c, count] of cells) {
    const w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d'); c.width = w * d; c.height = h * d; g.scale(d, d);
    const s = Math.min(w / 262, h / 250);
    if (count) drawNyytti(g, n, w / 2, h / 2 + 24 * s, s, 1);
    else { g.fillStyle = '#d99fb2'; g.font = `900 ${h * 0.5}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', w / 2, h / 2 + 2); }
  }
  const left = SWAP - spares(), all = found() === NYYTIT.length;
  $('vaihda').hidden = all; $('vaihda').disabled = left > 0;
  $('vaihda').textContent = left > 0 ? `Vielä ${left} tuplaa, niin saat vaihtaa uuteen` : `Vaihda ${SWAP} tuplaa uuteen!`;
}

// ---- Touch: several fingers squeeze; one tears the wrap and lifts the lid ----
const fingers = new Map();
const spot = () => phase === 'menu' ? (W > H ? { x: (W - 330) / 2, y: H * 0.5, s: Math.min((W - 330) / 260, H / 330) } : { x: W / 2, y: (H - 250) * 0.56, s: Math.min(W / 300, (H - 250) / 330) })
  : W > H ? { x: W * 0.36, y: H * 0.56, s: Math.min(W / 420, H / 300) } : { x: W / 2, y: H * 0.52, s: Math.min(W / 290, H / 430) };
const inHand = () => phase === 'menu' ? byId(save.last) || NYYTIT[0] : (phase === 'home' || phase === 'look') && home.step === 'show' ? home.n : null;
const at = e => { const r = $('c').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
$('c').addEventListener('pointerdown', e => {
  const [x, y] = at(e), p = spot(); ask();
  if (phase === 'shop') {
    const i = shelfCells(W, H).findIndex(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h + 6);
    if (i >= 0) { advance(e.timeStamp); fetchItem(trip, trip.items[i]); shopEvents(); }
    return;
  }
  const n = inHand(), lx = (x - p.x) / p.s, ly = (y - p.y) / p.s;
  if (n) {
    if (Math.abs(lx) > 128 || ly < -125 || ly > 88) return;
    fingers.set(e.pointerId, { dent: dentAt(e.pointerId, lx, ly) });
    soft.vs += 0.7; play('litsahdus', 0.16, 1.2 + Math.random() * 0.3);
  } else if (phase === 'home') fingers.set(e.pointerId, { x, y, film: home.film, step: home.step });
  try { $('c').setPointerCapture(e.pointerId); } catch {}
});
$('c').addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f) return;
  const [x, y] = at(e), p = spot(); ask();
  if (f.dent) return dragDent(f.dent, (x - p.x) / p.s, (y - p.y) / p.s);
  if (phase !== 'home' || f.step !== home.step) return;   // one drag does one thing
  if (home.step === 'film') {
    home.film = Math.max(home.film, Math.min(1, f.film + Math.abs(x - f.x) / (170 * p.s)));
    if (home.film >= 1) { home.step = 'lid'; play('suhahdus', 0.35, 1.5); hint(); }
  } else if (home.step === 'lid') {
    home.lid = Math.max(home.lid, f.y - y);
    if (home.lid > 70 * p.s) reveal();
  }
});
function lift(e) {
  const f = fingers.get(e.pointerId); if (!f) return;
  fingers.delete(e.pointerId);
  if (f.dent) { f.dent.held = false; play('kupla', 0.14, 0.8 + Math.random() * 0.4); }
  ask();
}
$('c').addEventListener('pointerup', lift); $('c').addEventListener('pointercancel', lift);

let whining = null;   // the finger on the button
$('hinku').addEventListener('pointerdown', e => {
  if (phase !== 'shop' || whining !== null) return;
  advance(e.timeStamp); shopEvents();
  if (phase === 'shop' && startWhine(trip)) { whining = e.pointerId; try { $('hinku').setPointerCapture(e.pointerId); } catch {} }
});
function quiet(e) {
  if (whining === null || (e && e.pointerId !== whining)) return;
  whining = null;
  if (phase !== 'shop') return;
  if (e) advance(e.timeStamp);
  letGoWhine(trip); shopEvents();
}
$('hinku').addEventListener('pointerup', quiet); $('hinku').addEventListener('pointercancel', quiet);

const press = (id, fn) => $(id).addEventListener('click', () => { lastT = performance.now(); fn(); });
press('kauppaan', startShop); press('avaa', nextPack); press('kokoelmaan', () => go('album'));
// A finger still whining as the card comes up does not press its button.
press('laskuOk', () => { if (performance.now() - billT > 400) save.packs.length ? nextPack() : startShop(); });
press('hyllyyn', () => phase === 'look' ? go('album') : nextPack());
press('takaisin', () => { fresh.clear(); go('menu'); }); press('vaihda', () => { if (swapSpares()) nextPack(); });

// ---- Sound: shared recordings, and the child's own small voice ----
const S = window.AiPelitAanet;
S?.load(['onnistui', 'virhe', 'pop', 'naksu', 'kello', 'mitali', 'nousu', 'litsahdus', 'kupla', 'suhahdus']);
const play = (n, vol, rate = 1) => S?.play(n, { vol, rate });
let ctx = null, v = null;
function voice(s) {   // s: seconds whined so far; 0 is silence
  try {
    if (!s) { if (v) { v.out.gain.setTargetAtTime(0, ctx.currentTime, 0.03); v.osc.stop(ctx.currentTime + 0.2); v = null; } return; }
    if (!v) {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator(), a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), out = ctx.createGain();
      osc.type = 'sawtooth'; a.type = b.type = 'bandpass'; a.Q.value = 5; b.Q.value = 9; out.gain.value = 0;
      osc.connect(a).connect(out); osc.connect(b).connect(out); out.connect(ctx.destination); osc.start();
      v = { osc, a, b, out };
    }
    const now = ctx.currentTime, i = Math.min(1, s / 0.45);   // from "ä" to a long "i"
    v.osc.frequency.setTargetAtTime(330 + 45 * Math.min(3, s) + Math.sin(s * 34) * 13, now, 0.02);
    v.a.frequency.setTargetAtTime(780 - 440 * i, now, 0.03); v.b.frequency.setTargetAtTime(1700 + 800 * i, now, 0.03);
    v.out.gain.setTargetAtTime(s > 0.16 && s < 0.22 ? 0.005 : 0.075, now, 0.02);   // the "t"
  } catch {}
}

// ---- Loop: nothing is drawn while nothing moves ----
let lastT = performance.now(), acc = 0, asked = false, was = '';
const STEP = 1 / 60;
function ask() { if (!asked) { asked = true; requestAnimationFrame(frame); } }
function burst(x, y, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 7, q = rnd(60, 330); bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 120, t: rnd(0.6, 1.3), c: pick(['#ff5c8a', '#ffd044', '#6fd0ff', '#9be8a2', '#c2a2ff']) }); } }
function step(dt) {
  T += dt; softStep(dt);
  if (phase === 'shop') { stepTrip(trip, dt); shopEvents(); }
  if (home) home.age += dt;
  if (sayT > 0 && (sayT -= dt) <= 0) say = '';
  for (const b of bits) { b.t -= dt; b.vy += 500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
  bits = bits.filter(b => b.t > 0);
}
function advance(t) {
  acc += Math.max(0, Math.min(0.1, (t - lastT) / 1000)); lastT = Math.max(lastT, t);
  while (acc >= STEP) { acc -= STEP; step(STEP); }
}
const moving = () => phase === 'shop' || (phase === 'home' && home.age < 1.5) || (phase === 'home' && home.step !== 'show') || bits.length > 0 || softMoves();
function frame(t) {
  asked = false;
  if (moving()) advance(t); else lastT = t;
  voice(phase === 'shop' && trip.holding ? Math.max(0.01, trip.hold) : 0);
  draw(); if (moving()) ask();
}
function hud() {
  const key = [trip.stop, trip.no, trip.packs, trip.yes.toFixed(2), trip.holding, trip.stun > 0].join();
  if (key === was) return; was = key;
  $('matka').textContent = atTill(trip) ? 'Kassa' : `Hylly ${trip.stop + 1} / ${TUNE.stops}`;
  $('eit').textContent = 'EI! '.repeat(trip.no).trim();
  $('mittari').querySelector('i').style.width = trip.yes * 100 + '%';
  $('mittari').querySelector('b').textContent = trip.packs >= TUNE.maxPacks ? 'Kärryt täynnä!' : `Rasioita ${trip.packs}`;
  $('hinku').className = trip.stun > 0 ? 'hiljaa' : trip.holding ? 'pohjassa' : '';
}
let dpr = 1;
function resize() {
  const r = $('c').getBoundingClientRect(); if (!r.width || !r.height) return;
  W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
  $('c').width = Math.round(W * dpr); $('c').height = Math.round(H * dpr);
  for (const d of soft.dents) d.held = false;   // a finger's place means nothing on the turned screen
  fingers.clear();
  if (phase === 'album') album();
}
function draw() {
  const g = $('c').getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (phase === 'shop' || phase === 'bill') { drawShop(g, W, H, trip, T, say); hud(); }
  else if (phase !== 'album') {
    const p = spot(), dark = phase !== 'menu' && home.n?.pattern === 'glow' && home.step === 'show';
    g.fillStyle = dark ? '#2a2c4a' : '#fbe3ea'; g.fillRect(0, 0, W, H);
    document.body.style.color = dark ? '#fff' : '';
    const ty = p.y + 62 * p.s; g.fillStyle = dark ? '#3a3450' : '#e9b98c'; g.fillRect(0, ty, W, H); g.fillStyle = dark ? '#4a4264' : '#f4cda5'; g.fillRect(0, ty, W, 10);
    const n = inHand();
    if (n) {
      if (phase !== 'menu' && n.r > 1 && !dark) { const R = W + H; g.save(); g.translate(p.x, p.y); for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillStyle = RARITY[n.r].color + '2e'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-R * 0.12, -R); g.lineTo(R * 0.12, -R); g.fill(); } g.restore(); g.fillStyle = '#e9b98c'; g.fillRect(0, ty, W, H); }
      const q = phase === 'home' ? Math.min(1, home.age / 0.35) : 1;
      drawNyytti(g, n, p.x, p.y - Math.sin(q * Math.PI) * 60, p.s * (0.45 + 0.55 * q), T, soft);
    } else {
      const wob = home.step === 'lid' ? Math.sin(T * 22) * Math.max(0, Math.sin(T * 2.2)) * 3 : 0;
      for (let i = 1; i < save.packs.length; i++) drawKori(g, p.x + (i - save.packs.length / 2) * 62, ty - 30 - p.s * 190, 0.24, save.packs[i], 0, 0);
      drawKori(g, p.x + wob, p.y + 8, p.s * 0.95, home.kind, home.lid / p.s, home.film);
      const q = T * 0.7 % 1; g.globalAlpha = Math.sin(q * Math.PI) * 0.8; g.fillStyle = '#fff'; g.strokeStyle = '#c0265a'; g.lineWidth = 4; g.beginPath();
      if (home.step === 'film') g.arc(p.x + (q - 0.5) * 190 * p.s, p.y + 30 * p.s, 17, 0, 7); else g.arc(p.x, p.y - 20 * p.s - q * 90 * p.s, 17, 0, 7);
      g.fill(); g.stroke(); g.globalAlpha = 1;
    }
  }
  for (const b of bits) { g.globalAlpha = Math.min(1, b.t * 2); g.fillStyle = b.c; g.fillRect(b.x - 4, b.y - 4, 8, 8); } g.globalAlpha = 1;
}
new ResizeObserver(() => { resize(); ask(); }).observe($('c'));
addEventListener('fullscreenchange', () => { resize(); ask(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { quiet(); voice(0); } else { lastT = performance.now(); ask(); } });
addEventListener('pageshow', () => { lastT = performance.now(); ask(); });
resize(); go('menu');
