'use strict';
// The loop, the input, the texts and the sounds of Mäyräpappa kalassa.
const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');

// ---- Saves (ai-pelit:mayrapappa:*) ----
const KEY = 'ai-pelit:mayrapappa:';
function load(k) { try { return Number(JSON.parse(localStorage.getItem(KEY + k))) || 0; } catch (e) { return 0; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let best = Math.max(0, load('ennatys'));   // kilos
let taught = load('opastus');              // hints already learnt: 1 cast, 2 reel, 3 a big fish

// ---- Texts ----
const kg = v => String(v).replace('.', ',');
const bestText = () => best ? `Ennätyksesi on ${kg(best)} kg.` : '';
let msgEnd = 0;
function say(text, seconds) { $('viesti').firstElementChild.textContent = text; msgEnd = performance.now() + seconds * 1000; }
function learn(n) { if (taught < n) { taught = n; save('opastus', n); } }

// ---- Sounds: quiet ones only (#337) ----
const A = window.AiPelitAanet;
A?.load(['suhahdus', 'loiskis', 'naksu', 'kupla', 'onnistui', 'pop', 'kello', 'narina']);
const sound = (name, vol, rate = 1) => A?.play(name, { vol, rate });
let click = 0, creak = 0;
function hum(dt) {
  if (reeling && phase === 'play' && lure.len > TUNE.minLine && (click -= dt) < 0) { click = 0.09; sound('naksu', 0.12, 1.3); }
  if (phase === 'play' && strain > TUNE.unbroken * 0.6 && (creak -= dt) < 0) { creak = 0.5; sound('narina', 0.35); }
}

// ---- What happened ----
const drops = [];      // the splashes, for piirto.js
const flash = { kind: null, t: 0 };   // the catch just landed, over pappa's head
const HAPPENED = {
  cast() { sound('suhahdus', 0.25); if (taught < 2) say('Siima juoksee. Kala nappaa, kun sen suu osuu uistimeen.', 6); learn(1); },
  splash(e) { sound('loiskis', e.big ? 0.4 : 0.2, e.big ? 0.9 : 1.3); for (let i = 0; i < (e.big ? 16 : 7); i++) drops.push({ x: lure.x, y: view.sy, vx: between(-50, 50), vy: -between(60, e.big ? 210 : 120), t: 0 }); },
  bite(e) {
    sound('kupla', 0.5, 0.8); navigator.vibrate?.(60); learn(2);
    say(taught < 3 ? 'Nappasi! Pidä KELAA pohjassa, mutta hellitä välillä.' : 'Nappasi!', taught < 3 ? 5 : 1.2);
  },
  catch(e) {
    const k = KINDS[e.kind];
    sound('onnistui', 0.3); navigator.vibrate?.(30);
    flash.kind = e.kind; flash.t = 1.6;
    if (k.kg > 1) learn(3);
    say(`${k.name} ${kg(k.kg)} kg`, 1.6);
  },
  lost(e) { sound('pop', 0.3, 0.7); say(`${KINDS[e.kind].name} irtosi: kelasit liian pitkään yhtä soittoa!`, 3); },
  noon() { sound('kello', 0.35); say(hooked ? 'Kello on 12! Äkkiä viimeinen kala rantaan!' : 'Kello on 12! Kalaretki päättyy.', TUNE.late); },
  end: finish,
};

// ---- Screens ----
function show() {
  $('menu').classList.toggle('hidden', phase !== 'menu');
  $('loppu').classList.toggle('hidden', phase !== 'end');
  $('kela').classList.toggle('hidden', phase !== 'play');
  $('ennatys').textContent = bestText();
}
function start() {
  startRound(); drops.length = 0; flash.t = 0; msgEnd = 0; acc = 0;
  if (taught < 1) say('Pidä KELAA pohjassa ja heilauta vapaa toisella sormella taakse ja eteen. Päästä nappi irti kesken heilautuksen!', 15);
  show();
}
function finish() {
  const total = kilos(), food = dish(total), record = total > best, count = k => caught.filter(c => c === k).length;
  if (record) { best = total; save('ennatys', best); }
  letReelGo(); finger = null;
  $('puhe').textContent = food ? `Hyvä pappa! Sait ${kg(total)} ${total === 1 ? 'kilon' : 'kiloa'} kalaa. Teen huomenna näistä ${food}.`
    : 'Voi pappa! Ei yhtään kalaa. Syödään sitten puuroa.';
  const list = Object.keys(KINDS).filter(count).map(k => `${KINDS[k].name.toLowerCase()} × ${count(k)}`).join(', ');
  $('tulos').textContent = [list, record ? 'Uusi ennätys!' : bestText()].filter(Boolean).join('. ');
  show();
  if (total > 0) window.AiPelitScores?.submit(total, true);   // no nickname form over mummi: the 🏆 chip asks it
}

// ---- Input: one finger on the picture is the rod, another on the button reels ----
let finger = null;   // { id, x, y, tx, ty }: where it went down, and where the rod's tip was then
function toWorld(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * view.W, y: (e.clientY - r.top) / r.height * view.H }; }
canvas.addEventListener('pointerdown', e => {
  if (phase !== 'play' || finger || e.button) return;
  const p = toWorld(e), at = tip();
  finger = { id: e.pointerId, x: p.x, y: p.y, tx: at.x, ty: at.y };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  started = true;
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id) return;
  const p = toWorld(e), h = hand(), x = finger.tx + (p.x - finger.x) * 1.2, y = finger.ty + (p.y - finger.y) * 1.2;
  let a = Math.atan2(h.x - x, h.y - y);
  if (a < -2.5) a += Math.PI * 2;   // straight down counts as far forward, not as far back
  rod.aim = clamp(a, -0.95, 1.8);
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { if (e.pointerId === finger?.id) finger = null; });

const held = new Set();   // what holds the reel down: a pointer's id or the space bar
function hold(id) { if (phase !== 'play') return; held.add(id); setReel(true); $('kela').classList.add('alas'); }
function unhold(id) { if (held.delete(id) && !held.size) letReelGo(); }
function letReelGo() { held.clear(); setReel(false); $('kela').classList.remove('alas'); }
$('kela').addEventListener('pointerdown', e => { e.preventDefault(); try { $('kela').setPointerCapture(e.pointerId); } catch (err) {} hold(e.pointerId); });
for (const t of ['pointerup', 'pointercancel']) $('kela').addEventListener(t, e => unhold(e.pointerId));
$('kela').addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.code === 'Space' && phase === 'play') { e.preventDefault(); if (!e.repeat) hold('Space'); } });
addEventListener('keyup', e => { if (e.code === 'Space') unhold('Space'); });
addEventListener('blur', () => { letReelGo(); finger = null; });
$('aloita').addEventListener('click', start);
$('uudestaan').addEventListener('click', start);

// ---- The loop ----
function fit() {
  const w = canvas.clientWidth, h = canvas.clientHeight, s = Math.min(w / 360, h / 400), dpr = Math.min(2.5, devicePixelRatio || 1);
  if (!w || !h || (canvas.width === Math.round(w * dpr) && canvas.height === Math.round(h * dpr))) return;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  finger = null;
  setView(w / s, h / s);
}
const STEP = 1 / 120;
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  fit();
  const inset = getComputedStyle($('wrap'));   // its padding is the safe area; the canvas itself fills the screen
  view.top = parseFloat(inset.paddingTop) * view.H / canvas.clientHeight || 0;
  view.right = parseFloat(inset.paddingRight) * view.W / canvas.clientWidth || 0;
  for (acc += dt; acc >= STEP; acc -= STEP) step(STEP);
  for (const e of events.splice(0)) HAPPENED[e.type](e);
  hum(dt);
  flash.t = Math.max(0, flash.t - dt);
  $('viesti').classList.toggle('hidden', phase !== 'play' || now > msgEnd);
  const k = strain / TUNE.unbroken;
  $('kela').style.setProperty('--osa', Math.round(k * 100) + '%');
  $('kela').style.setProperty('--vari', k > 0.8 ? '#d8321f' : k > 0.5 ? '#e8a21c' : '#5fae4a');
  draw(ctx, now / 1000, dt);
}
fit(); show();
requestAnimationFrame(frame);
