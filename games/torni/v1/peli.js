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
  slow: 4.4, fast: 2.3, tempo: 30,   // seconds for a whole swing: first, in the end, how soon (floors)
  perfectTime: 0.05, perfectTight: 0.025, tightAt: 110,  // dead centre: seconds either way, less by this floor
  perfectMin: 8, perfectMax: 14,     // the same in units
  swayKick: 11, swayRest: 6, calm: 5,  // units a crooked floor adds to the top's sway, what wind and height keep up, seconds to settle
  swaySpeed: 1.7,      // radians/s
  drops: 3,            // floors on the ground that close the site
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
const KINDS = ['tiili', 'tiili', 'rappaus', 'rappaus', 'puu', 'betoni', 'lasi'];

// ---- The state of a round ----
let phase = 'menu';          // menu, play, fall, end
let T = 0;                   // the round's own clock, seconds
let floors = [];             // { x, y, h, w, kind, seed }, the lowest first
let amp = 0;                 // how far the top sways to each side, units
let dropped = 0;             // floors that fell to the ground
let wreck = null;            // the tower breaking: see topple()
let swayAt = 0;              // the sway's phase
let streak = 0, bestStreak = 0, straight = 0;
let crane = null;            // the hanging or falling floor
let wind = 0;
let bits = [], tumbling = [];  // dust and floors that missed
let toldWind = false, toldNarrow = false;
let roundBest = 0, fallT = 0, reason = '';
let msg = '', msgT = 0, endedAt = 0;

const topFloor = () => floors[floors.length - 1];
const topY = () => floors.length ? topFloor().y + topFloor().h : 0;
const metres = () => Math.round(topY() / M);
const swayRate = () => TUNE.swaySpeed;
// How far the top is from its place at rest, `r` seconds from now.
function sway(r = 0) { return Math.sin(swayAt + swayRate() * r) * amp * Math.min(1, floors.length / 8); }
// How much of the top's sway a height has: the ground stands still, the top bends most.
function bend(y, top) { return top ? Math.sqrt(y / top) * Math.exp(-(top - y) / 330) : 0; }

// Real balance: at every joint, the middle of the weight of everything above it against the edge of what
// carries it. 0 is over the middle, 1 (or -1, to the left) is on the edge: past it the tower tips there.
function balance(lean = sway()) {
  const top = topY(); let mass = 0, moment = 0, bent = 0, worst = { load: 0, at: 0, edge: 0 };
  for (let i = floors.length - 1; i > 0; i--) {
    const f = floors[i], u = floors[i - 1], m = f.w * f.h;
    mass += m; moment += m * f.x; bent += m * bend(f.y + f.h / 2, top);
    const x = moment / mass + lean * (bent / mass - bend(f.y, top)) - u.x, d = Math.sign(x) || 1;
    const edge = d > 0 ? Math.min(u.x + u.w / 2, f.x + f.w / 2) - u.x : u.x - Math.max(u.x - u.w / 2, f.x - f.w / 2);
    const load = Math.abs(x) / Math.max(4, edge);
    if (load > Math.abs(worst.load)) worst = { load: d * load, at: i, edge: u.x + d * edge };
  }
  return worst;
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
  const speed = Math.abs(c.rate * TUNE.swing * Math.cos(c.phase0) - Math.cos(swayAt + swayRate() * r) * swayRate() * amp);
  const near = Math.min(TUNE.perfectMax, Math.max(TUNE.perfectMin * grow(1, 0.6, TUNE.tightAt), speed * grow(TUNE.perfectTime, TUNE.perfectTight, TUNE.tightAt)));
  const half = top.w / 2, off = Math.abs(dx) / half, side = Math.sign(dx);
  if (off > 1) {
    // Its weight is past the edge: it tips over the edge if it touched it, or falls straight past.
    const touched = Math.abs(dx) < half + c.w / 2, v = Math.sqrt(2 * TUNE.g * TUNE.gap);
    tumbling.push({ x, y: at + c.h / 2, vx: side * (touched ? 60 : 0), vy: touched ? -40 : -v, a: 0, va: side * (touched ? 2.4 : 0.2), w: c.w, h: c.h, kind: c.kind, seed: c.seed });
    streak = 0; dropped++;
    if (touched) amp += TUNE.swayKick;
    say(dropped < TUNE.drops ? `Putosi! ${dropped}/${TUNE.drops}` : 'Putosi!', 1.8); sound(touched ? 'edge' : 'miss');
  } else {
    const perfect = Math.abs(dx) <= near;
    floors.push({ x: perfect ? top.x : top.x + dx, y: at, h: c.h, w: c.w, kind: c.kind, seed: c.seed });
    if (perfect) {
      streak++; straight++; bestStreak = Math.max(bestStreak, streak);
      amp *= 0.6;
      say(streak % 2 === 0 && streak <= 6 ? `${streak} suoraan: korkeampi kerros!` : streak > 1 ? `Suora! ${streak} putkeen` : 'Suora!', 1.4);
      sound('perfect');
    } else {
      streak = 0; amp += TUNE.swayKick * off;
      // Say what helps: the next floor to the other side brings the weight back over the middle.
      const still = balance(0).load;
      if (Math.abs(still) > 0.45) say(still > 0 ? 'Nojaa oikealle, vie seuraava vasemmalle' : 'Nojaa vasemmalle, vie seuraava oikealle', 2.4);
      sound('land');
    }
    dust(x, at, 6 + off * 8);
  }
  after(before);
}

// `before`: the height before this floor, so a miss passes no mark.
function after(before) {
  const m = metres();
  if (m > best) { best = m; save('ennatys', best); }
  for (const [h, name] of MARKS) if (m >= h && before < h) { say(`${name} ohitettu!`, 2.4); sound('mark'); }
  if (dropped >= TUNE.drops) { closeSite(); return; }
  const b = balance();
  if (Math.abs(b.load) >= 1) { topple(b); return; }
  if (Math.abs(b.load) > 0.7) sound('creak');
  saveRound();
  newCrane();
}

// The height goes to the shared list before the saved round is dropped, so leaving the page while the tower
// falls loses nothing. The nickname sheet waits for the end card.
let askName = false;
function sendHeight(m) { askName = m > 0 && window.AiPelitScores?.submit(m, true) === true; }
function finish(why) {
  phase = 'fall'; fallT = 0; crane = null; reason = why;
  sendHeight(metres()); drop('kesken2'); say('', 0); show();
}
function closeSite() { wreck = null; finish('Kolmas kerros putosi maahan, ja työmaa suljettiin.'); }
// The tower breaks at the joint where the weight passed the edge: what is above turns over that edge,
// comes apart and falls; what is below stays standing.
function topple(b) {
  const dir = Math.sign(b.load), lean = sway(), top = topY();
  wreck = { at: b.at, dir, x: b.edge + lean * bend(floors[b.at].y, top), y: floors[b.at].y, turn: 0, speed: 0.12, loose: false, bodies: [], g: TUNE.g * Math.max(1, top / 1400) };
  wreck.bodies = floors.slice(b.at).map(f => ({ ...f, x: f.x + lean * bend(f.y + f.h / 2, top), y: f.y + f.h / 2, a: 0, vx: 0, vy: 0, va: 0, down: false }));
  for (const o of wreck.bodies) { o.rx = o.x - wreck.x; o.ry = o.y - wreck.y; }
  finish(`Paino meni reunan yli, ja torni kaatui ${dir > 0 ? 'oikealle' : 'vasemmalle'}.`); sound('topple');
}
function stepWreck(dt) {
  const k = wreck; if (!k) return;
  if (!k.loose) {
    k.speed += 5.5 * Math.sin(k.turn + 0.12) * dt; k.turn += k.speed * dt;
    const c = Math.cos(k.turn), s = Math.sin(k.turn) * k.dir;
    for (const o of k.bodies) { o.x = k.x + o.rx * c + o.ry * s; o.y = k.y + o.ry * c - o.rx * s; o.a = k.dir * k.turn; }
    if (k.turn > 0.5) {
      k.loose = true;
      for (const o of k.bodies) { o.vx = k.dir * k.speed * (o.y - k.y) * (0.75 + Math.random() * 0.4); o.vy = -k.dir * k.speed * (o.x - k.x); o.va = k.dir * k.speed * (0.5 + Math.random() * 1.3); }
    }
    return;
  }
  for (const o of k.bodies) {
    if (o.down) continue;
    o.vy -= k.g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
    const reach = (Math.abs(Math.sin(o.a)) * o.w + Math.abs(Math.cos(o.a)) * o.h) / 2;
    if (o.y <= reach) {
      if (o.vy < -250) { dust(o.x, 0, 7); sound('crash'); o.vy *= -0.18; o.vx *= 0.5; o.va *= 0.5; o.y = reach; }
      else {   // comes to rest on its nearest side
        o.a = Math.round(o.a / (Math.PI / 2)) * Math.PI / 2; o.down = true;
        o.y = (Math.round(Math.abs(Math.sin(o.a))) ? o.w : o.h) / 2;
      }
    }
  }
}

function endRound() {
  if (phase !== 'fall') return;
  phase = 'end'; endedAt = performance.now(); snapCamera();
  const m = metres();
  $('syy').textContent = reason;
  $('tulos').textContent = m + ' m';
  $('uusiEnnatys').textContent = m > roundBest ? 'Uusi ennätys!' : '';
  $('tilasto').textContent = `${floors.length === 1 ? '1 kerros.' : `${floors.length} kerrosta, joista suoria ${straight}.`} ${m > roundBest ? '' : `Ennätyksesi on ${best} m.`}`;
  if (m > roundBest) sound('record');
  show();
  if (askName) { askName = false; window.AiPelitScores?.prompt?.(); }
}

// ---- A round survives a reload ----
function saveRound() { save('kesken2', { f: floors.map(f => [Math.round(f.x * 10) / 10, f.h, f.w, f.kind, f.seed]), amp, dropped, streak, bestStreak, straight, roundBest }); }
function savedRound() {
  const s = load('kesken2', null);
  const num = v => typeof v === 'number' && isFinite(v);
  if (!s || !Array.isArray(s.f) || !s.f.length || !(s.amp >= 0 && s.amp < 200)) return null;
  if (!s.f.every(f => Array.isArray(f) && num(f[0]) && f[1] > 0 && f[1] <= 6 * M && f[2] > 0 && f[2] <= TUNE.width && num(f[4]))) return null;
  return s;
}
const savedHeight = s => Math.round(s.f.reduce((a, f) => a + f[1], 0) / M);
function clearRound() {
  askName = false;
  floors = []; wreck = null; dropped = amp = swayAt = streak = bestStreak = straight = T = 0;
  lastCrash = -1; bits = []; tumbling = []; reason = ''; toldWind = toldNarrow = false; roundBest = best;
}
function start() {
  // A tower left unfinished and now given up still counts with the height it had.
  const left = savedRound();
  if (left) sendHeight(savedHeight(left));
  clearRound(); drop('kesken2');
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
  amp = s.amp; dropped = Math.min(TUNE.drops - 1, n(s.dropped)); streak = n(s.streak); bestStreak = n(s.bestStreak); straight = n(s.straight); roundBest = n(s.roundBest);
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
    fallT += dt; stepWreck(dt);
    if (fallT >= 6 || (wreck ? wreck.loose && wreck.bodies.every(o => o.down) && fallT > 3 : fallT > 1.8)) endRound();
  }
  T += dt;
  swayAt += swayRate() * dt;
  // A kicked tower settles by itself, down to what its height and the wind keep up.
  const rest = TUNE.swayRest * Math.min(1, floors.length / 40) + Math.abs(wind) * 0.15;
  amp += (rest - amp) * Math.min(1, dt / TUNE.calm);
  if (phase === 'play') { const b = balance(); if (Math.abs(b.load) >= 1) topple(b); }
  for (const t of tumbling) { t.vy -= TUNE.g * 0.7 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.a += t.va * dt; }
  tumbling = tumbling.filter(t => t.y > topY() - 1200 && t.y > 20);
  for (const b of bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= b.g * dt; }
  bits = bits.filter(b => b.t < b.life);
  if (msgT > 0 && (msgT -= dt) <= 0) say('', 0);
}

function dust(x, y, n) {
  for (let i = 0; i < n && bits.length < 90; i++) bits.push({ x: x + (Math.random() - 0.5) * 90, y: y + 3, vx: (Math.random() - 0.5) * 110, vy: 8 + Math.random() * 26, g: 14, t: 0, life: 0.7 + Math.random() * 0.5, r: 7 + Math.random() * 9 });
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
    if (s) $('jatka').textContent = `Jatka tornia (${savedHeight(s)} m)`;
  }
  hudKey = ''; ask();
}
let hudKey = '';
function hud() {
  const m = metres(), now = Math.max(-1, Math.min(1, balance().load)), still = Math.abs(balance(0).load);
  $('kupla').style.transform = `translateX(${(now * 45).toFixed(1)}px)`;
  const level = still < 0.45 ? 0 : still < 0.72 ? 1 : 2, key = m + '|' + level + '|' + dropped;
  if (key === hudKey) return;
  hudKey = key;
  const next = MARKS.find(k => k[0] > m);
  $('korkeus').textContent = m + ' m';
  $('seuraava').textContent = next ? `${next[1]} ${next[0]} m` : '';
  $('vatupassi').className = ['', 'varo', 'vaara'][level];
  $('mittariTxt').textContent = ['Tasapaino', 'Nojaa', 'Kohta kaatuu!'][level];
  $('pudonneet').textContent = '✕'.repeat(dropped) + '·'.repeat(TUNE.drops - dropped);
}

// ---- Sound ----
const S = window.AiPelitAanet;
S?.load(['naksu', 'puu', 'tomahdys', 'onnistui', 'suhahdus', 'narina', 'voitto', 'kello']);
let lastCrash = -1;
function sound(k) {
  const play = (n, o) => S?.play(n, o);
  if (k === 'drop') play('naksu', { vol: 0.5 });
  else if (k === 'land') play('tomahdys', { vol: 0.6 });
  else if (k === 'perfect') { play('puu', { vol: 0.5 }); play('onnistui', { vol: 0.28, rate: 1 + Math.min(streak, 8) * 0.06 }); }
  else if (k === 'edge') { play('tomahdys', { vol: 0.5 }); play('suhahdus', { vol: 0.4, delay: 0.1 }); }
  else if (k === 'crash') { if (T - lastCrash > 0.12) { lastCrash = T; play('tomahdys', { vol: 0.55, rate: 0.7 + Math.random() * 0.3 }); } }
  else if (k === 'miss') play('suhahdus', { vol: 0.5 });
  else if (k === 'creak') play('narina', { vol: 0.45, delay: 0.15 });
  else if (k === 'mark') play('kello', { vol: 0.35, delay: 0.2 });
  else if (k === 'topple') play('narina', { vol: 0.5 });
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
