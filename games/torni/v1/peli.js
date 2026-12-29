'use strict';
// Huojuva torni (#1088): the rules, the round, the input and the sounds. kuva.js draws what is here.
// World units: x to the right, y up from the ground, 16 units to a metre.

// ---- Numbers that set the difficulty, all in one place ----
const M = 16;
const TUNE = {
  width: 92, narrow: 70,
  gap: 150,            // from the hanging floor's bottom to the tower's top
  g: 1500,             // fall, units/s²
  swing: 112,          // how far the crane swings to each side
  slow: 3.3, fast: 2.05, tempo: 26,   // seconds for a whole swing: first, in the end, how soon (floors)
  perfectTime: 0.045, perfectTight: 0.022, tightAt: 110,  // dead centre: seconds either way, less by this floor
  perfectMin: 8, perfectMax: 15,  // the same in units
  crooked: 0.32, miss: 0.3, steady: 0.07,             // what a floor does to the sway meter (0 to 1)
  gentle: 0.5, harsh: 1.35, harshAt: 70,              // how much of that at first, and from this floor on
  sway: 58,            // how far the top sways when the meter is full
  swaySpeed: 1.7,      // radians/s
  windFrom: 20, narrowFrom: 35, patienceFrom: 3,
};

// ---- Saves (ai-pelit:torni:*) ----
const KEY = 'ai-pelit:torni:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
function drop(k) { try { localStorage.removeItem(KEY + k); } catch (e) {} }
let best = Math.max(0, Math.floor(Number(load('ennatys', 0))) || 0);   // metres

// Real heights in metres, so there is always a next one in sight.
const MARKS = [[10, 'Hyppytorni'], [40, 'Vesitorni'], [72, 'Olympiastadionin torni'], [134, 'Kalasataman Majakka'],
  [168, 'Näsinneula'], [330, 'Eiffel-torni'], [443, 'Empire State Building'], [828, 'Burj Khalifa']];
const KINDS = ['koti', 'koti', 'koti', 'sauna', 'kirjasto', 'kasvihuone', 'disko', 'kissala', 'leipomo'];

// ---- The state of a round ----
let phase = 'menu';          // menu, play, fall, end
let T = 0;                   // the round's own clock, seconds
let floors = [];             // { x, y, h, w, kind, seed }, the lowest first
let wob = 0, wobShown = 0;   // the sway meter, and what is drawn of it (follows softly)
let swayAt = 0;              // the sway's phase
let streak = 0, bestStreak = 0, straight = 0;
let crane = null;            // the hanging or falling floor
let wind = 0;
let bits = [], tumbling = [];  // dust and floors that missed
let toldWind = false, toldNarrow = false;
let roundBest = 0, fallT = 0, fallDir = 1, reason = '';
let msg = '', msgT = 0, endedAt = 0;

const topFloor = () => floors[floors.length - 1];
const topY = () => floors.length ? topFloor().y + topFloor().h : 0;
const metres = () => Math.round(topY() / M);
const swayRate = () => TUNE.swaySpeed;
// How far the top is from its place at rest, `r` seconds from now.
function sway(r = 0) {
  return Math.sin(swayAt + swayRate() * r) * (2 + TUNE.sway * wobShown) * Math.min(1, floors.length / 8);
}
const period = n => TUNE.fast + (TUNE.slow - TUNE.fast) * Math.exp(-n / TUNE.tempo);
const grow = (from, to, at) => from + (to - from) * Math.min(1, floors.length / at);
const hookX = (c, r = 0) => c.cx + TUNE.swing * Math.sin(c.phase + c.rate * r);
const patience = n => n < TUNE.patienceFrom ? Infinity : Math.max(6, 9 - n * 0.06);
const FALL = Math.sqrt(2 * TUNE.gap / TUNE.g);
// Where a floor let go at `x` is after `t` seconds in the air: the wind takes it more the longer it falls.
const fallX = (c, t) => c.x + c.wind * (t / FALL) ** 2;

function newCrane() {
  const n = floors.length, side = Math.random() < 0.5 ? -1 : 1;
  const narrow = n >= TUNE.narrowFrom && n % 3 === 0;
  if (n >= TUNE.windFrom) {
    // Changes little by little and is calm at times, so it can be read.
    wind = n % 7 < 2 ? 0 : Math.round((Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * Math.min(24, n - 10)));
    if (wind && !toldWind) { toldWind = true; say('Tuulee! Tuulipussi näyttää suunnan', 3); }
  } else wind = 0;
  if (narrow && !toldNarrow) { toldNarrow = true; say('Kapea kerros, tarkkana!', 2.5); }
  crane = {
    state: 'hang', cx: n ? topFloor().x : 0, phase: side * Math.PI / 2, rate: 2 * Math.PI / period(n),
    h: M * (3 + Math.min(3, Math.floor(streak / 2))), w: narrow ? TUNE.narrow : TUNE.width,
    kind: n ? KINDS[Math.floor(Math.random() * KINDS.length)] : 'aula', seed: Math.floor(Math.random() * 1000),
    born: T, x: 0, wind, t0: 0,
  };
}

// Lets the floor go `r` seconds after the last whole step: at the tap's own moment (#404).
function letGo(r = 0) {
  if (phase !== 'play' || !crane || crane.state !== 'hang' || T + r < crane.born + 0.25) return false;
  crane.x = hookX(crane, r); crane.t0 = T + r; crane.state = 'fall';
  sound('drop');
  return true;
}

// The floor meets the tower's top `r` seconds into this step.
function land(r) {
  const c = crane, top = topFloor(), x = fallX(c, FALL);
  crane = null;
  if (!top) {   // the first one lands on the ground, wherever it is
    floors.push({ x, y: 0, h: c.h, w: c.w, kind: c.kind, seed: c.seed });
    say('Nyt seuraava sen päälle!', 2.5); sound('land'); dust(x, 0, 8); after(0); return;
  }
  const before = metres(), at = topY(), dx = x - (top.x + sway(r));
  // Dead centre is as long in time however fast the floor and the tower pass each other (Piano v4).
  const speed = Math.abs(c.rate * TUNE.swing * Math.cos(c.phase0) - Math.cos(swayAt + swayRate() * r) * swayRate() * TUNE.sway * wobShown);
  const near = Math.min(TUNE.perfectMax, Math.max(TUNE.perfectMin * grow(1, 0.6, TUNE.tightAt), speed * grow(TUNE.perfectTime, TUNE.perfectTight, TUNE.tightAt)));
  const hurt = grow(TUNE.gentle, TUNE.harsh, TUNE.harshAt);
  const half = top.w / 2, off = Math.abs(dx) / half;
  if (off > 1) {
    tumbling.push({ x, y: at, vx: Math.sign(dx) * 70, vy: 60, a: 0, va: Math.sign(dx) * 3, w: c.w, h: c.h, kind: c.kind, seed: c.seed });
    streak = 0; wob += TUNE.miss * hurt; fallDir = Math.sign(dx);
    reason = 'Viimeinen kerros meni ohi.';
    say(dx < 0 ? 'Ohi vasemmalta!' : 'Ohi oikealta!', 1.6); sound('miss');
  } else {
    const perfect = Math.abs(dx) <= near;
    floors.push({ x: perfect ? top.x : top.x + dx, y: at, h: c.h, w: c.w, kind: c.kind, seed: c.seed });
    if (perfect) {
      streak++; straight++; bestStreak = Math.max(bestStreak, streak);
      wob = Math.max(0, wob - TUNE.steady);
      say(streak > 1 ? `Suora! ${streak} putkeen` : 'Suora!', 1.2);
      sound('perfect'); sparkle(x, at);
      if (streak % 2 === 0 && streak <= 6) say(`${streak} putkeen: korkeampi kerros!`, 1.8);
    } else {
      streak = 0; fallDir = Math.sign(dx);
      wob += hurt * TUNE.crooked * off ** 1.5 * Math.sqrt(c.h / (3 * M));
      reason = 'Viimeinen kerros jäi liian vinoon.';
      if (off > 0.55) say('Huh, melkein ohi!', 1.4); else if (off > 0.3) say('Vino!', 1);
      sound('land'); dust(x, at, 5 + off * 10);
    }
  }
  after(before);
}

// `before`: the height before this floor, so a miss passes no mark.
function after(before) {
  const m = metres();
  if (m > best) { best = m; save('ennatys', best); }
  for (const [h, name] of MARKS) if (m >= h && before < h) { say(`${name} ohitettu!`, 2.4); sound('mark'); }
  if (wob >= 1) { topple(); return; }
  if (wob > 0.7) sound('creak');
  saveRound();
  newCrane();
}

function topple() {
  phase = 'fall'; fallT = 0; crane = null;
  drop('kesken1');
  say('', 0); show(); sound('topple');
}

function endRound() {
  if (phase !== 'fall') return;
  phase = 'end'; endedAt = performance.now();
  const m = metres();
  $('syy').textContent = `Torni huojui kumoon. ${reason}`;
  $('tulos').textContent = m + ' m';
  $('uusiEnnatys').textContent = m > roundBest ? 'Uusi ennätys!' : '';
  $('tilasto').textContent = `${floors.length} kerrosta, joista suoria ${straight}. ${m > roundBest ? '' : `Ennätyksesi on ${best} m.`}`;
  if (m > roundBest) sound('record');
  show();
  if (m > 0) window.AiPelitScores?.submit(m);
}

// ---- A round survives a reload ----
function saveRound() { save('kesken1', { f: floors.map(f => [Math.round(f.x * 10) / 10, f.h, f.w, f.kind, f.seed]), wob, streak, bestStreak, straight, roundBest }); }
function savedRound() {
  const s = load('kesken1', null);
  const num = v => typeof v === 'number' && isFinite(v);
  if (!s || !Array.isArray(s.f) || !s.f.length || !(s.wob >= 0 && s.wob < 1)) return null;
  if (!s.f.every(f => Array.isArray(f) && num(f[0]) && f[1] > 0 && f[1] <= 6 * M && f[2] > 0 && f[2] <= TUNE.width && num(f[4]))) return null;
  return s;
}
function clearRound() {
  floors = []; wob = wobShown = swayAt = streak = bestStreak = straight = T = 0;
  bits = []; tumbling = []; reason = ''; toldWind = toldNarrow = false; roundBest = best;
}
function start() {
  clearRound(); drop('kesken1');
  phase = 'play'; newCrane(); say('Napauta, kun kerros on kohdalla', 60);
  snapCamera(); show();
}
function resume() {
  const s = savedRound();
  if (!s) { start(); return; }
  clearRound();
  let y = 0;
  for (const [x, h, w, kind, seed] of s.f) { floors.push({ x, y, h, w, kind, seed }); y += h; }
  const n = v => Math.max(0, Math.floor(Number(v)) || 0);
  wob = wobShown = s.wob; streak = n(s.streak); bestStreak = n(s.bestStreak); straight = n(s.straight); roundBest = n(s.roundBest);
  toldWind = floors.length > TUNE.windFrom; toldNarrow = floors.length > TUNE.narrowFrom;
  phase = 'play'; newCrane(); snapCamera(); show();
}

// ---- One step of the game ----
function step(dt) {
  if (phase === 'play') {
    let landed = null;
    if (crane.state === 'hang') {
      const left = patience(floors.length) - (T - crane.born);
      // The crane lets go by itself, at its own exact moment inside the step.
      if (left <= dt) letGo(Math.max(0, left));
    }
    if (crane.state === 'fall') {
      if (crane.phase0 === undefined) crane.phase0 = crane.phase + crane.rate * (crane.t0 - T);
      if (crane.t0 + FALL <= T + dt) landed = Math.max(0, crane.t0 + FALL - T);
    }
    if (landed !== null) land(landed);
    if (crane) crane.phase += crane.rate * dt;
  } else if (phase === 'fall') {
    fallT += dt;
    if (fallT >= 3.4) endRound();
  }
  T += dt;
  swayAt += swayRate() * dt;
  wobShown += (Math.min(1, wob) - wobShown) * Math.min(1, dt * 3);
  for (const t of tumbling) { t.vy -= TUNE.g * 0.7 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.va * dt; }
  tumbling = tumbling.filter(t => t.y > topY() - 1200 && t.y > -100);
  for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= b.g * dt; }
  bits = bits.filter(b => b.t < b.life);
  if (msgT > 0 && (msgT -= dt) <= 0) say('', 0);
}

function dust(x, y, n) {
  for (let i = 0; i < n; i++) bits.push({ x: x + (Math.random() - 0.5) * 90, y, vx: (Math.random() - 0.5) * 130, vy: 20 + Math.random() * 50, g: 60, t: 0, life: 0.6, r: 3 + Math.random() * 4, c: '#e9dcc3' });
}
function sparkle(x, y) {
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; bits.push({ x: x + s * 46, y, vx: s * (40 + Math.random() * 130), vy: Math.random() * 150, g: 260, t: 0, life: 0.7, r: 2.5 + Math.random() * 2, c: i % 3 ? '#ffd166' : '#fff' }); }
}

// ---- Page: the panels, the numbers and one message at a time ----
const $ = id => document.getElementById(id);
function say(text, seconds) {
  msg = text; msgT = seconds;
  $('viesti').firstElementChild.textContent = text;
  $('viesti').classList.toggle('hidden', !text);
}
function show() {
  $('menu').classList.toggle('hidden', phase !== 'menu');
  $('loppu').classList.toggle('hidden', phase !== 'end');
  $('hud').classList.toggle('hidden', phase !== 'play');
  if (phase === 'menu') {
    const s = savedRound();
    $('ennatys').textContent = best ? `Ennätyksesi: ${best} m` : '';
    $('jatka').classList.toggle('hidden', !s);
    $('aloita').className = s ? 'mid' : 'big';
    $('aloita').textContent = s ? 'Aloita uusi torni' : 'Rakenna!';
    if (s) $('jatka').textContent = `Jatka tornia (${Math.round(s.f.reduce((a, f) => a + f[1], 0) / M)} m)`;
  }
  hudKey = ''; ask();
}
let hudKey = '';
function hud() {
  const m = metres(), w = Math.round(wobShown * 50) * 2, key = m + '|' + w;
  if (key === hudKey) return;
  hudKey = key;
  const next = MARKS.find(k => k[0] > m);
  $('korkeus').textContent = m + ' m';
  $('seuraava').textContent = next ? `${next[1]} ${next[0]} m` : '';
  const bar = $('mittari').firstElementChild;
  bar.style.width = w + '%';
  bar.style.background = w < 40 ? '#7ee081' : w < 70 ? '#ffd166' : '#ff6b5e';
  $('mittariTxt').textContent = w < 70 ? 'Huojunta' : 'Kohta kaatuu!';
}

// ---- Sound ----
const S = window.AiPelitAanet;
S?.load(['naksu', 'puu', 'tomahdys', 'onnistui', 'suhahdus', 'narina', 'rima', 'voitto', 'kello']);
function sound(k) {
  const play = (n, o) => S?.play(n, o);
  if (k === 'drop') play('naksu', { vol: 0.5 });
  else if (k === 'land') play('tomahdys', { vol: 0.6 });
  else if (k === 'perfect') { play('puu', { vol: 0.5 }); play('onnistui', { vol: 0.28, rate: 1 + Math.min(streak, 8) * 0.06 }); }
  else if (k === 'miss') play('suhahdus', { vol: 0.5 });
  else if (k === 'creak') play('narina', { vol: 0.45, delay: 0.15 });
  else if (k === 'mark') play('kello', { vol: 0.35, delay: 0.2 });
  else if (k === 'topple') { play('narina', { vol: 0.5 }); play('rima', { vol: 0.4, delay: 1.5 }); play('tomahdys', { vol: 0.7, delay: 1.9 }); }
  else if (k === 'record') play('voitto', { vol: 0.6 });
}

// ---- Loop: fixed steps; the menus stand still and draw only when asked ----
const STEP = 1 / 60;
let lastT = performance.now(), acc = 0, asked = false;
const running = () => phase === 'play' || phase === 'fall';
function ask() { if (asked) return; asked = true; requestAnimationFrame(frame); }
function advance(t) {
  acc += Math.max(0, Math.min(0.1, (t - lastT) / 1000)); lastT = Math.max(lastT, t);
  while (acc >= STEP) { step(STEP); acc -= STEP; }
}
function frame(t) {
  asked = false;
  if (running()) { const was = lastT; advance(t); moveCamera(Math.min(0.1, Math.max(0, (t - was) / 1000))); } else { acc = 0; lastT = t; }
  if (phase === 'play') hud();
  draw(running() ? acc : 0);
  if (running()) ask();
}
$('c').addEventListener('pointerdown', e => {
  if (!e.isPrimary && phase !== 'play') return;
  if (phase === 'play') { advance(e.timeStamp); if (letGo(acc) && msgT > 10) say('', 0); }
  else if (phase === 'fall' && fallT > 0.7) endRound();
});
function press(id, fn) { $(id).addEventListener('click', () => { lastT = performance.now(); fn(); }); }
press('aloita', start);
// A finger still tapping as the end card comes up does not throw the result away.
press('uudestaan', () => { if (performance.now() - endedAt > 400) start(); }); press('jatka', resume);

new ResizeObserver(() => { resize(); ask(); }).observe($('c'));
addEventListener('fullscreenchange', () => { resize(); ask(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastT = performance.now(); ask(); } });
addEventListener('pageshow', () => { lastT = performance.now(); ask(); });

menuTower();
resize(); show();
