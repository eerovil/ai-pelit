'use strict';
// Möhkäle: the thumbs, the screens, the frame loop, saves and sound.

const KEY = 'ai-pelit:mohkale:';
const STICK_R = 54;
let MINI_TOP = 60;
const stick = { on: false, id: null, ox: 0, oy: 0 };
const $ = id => document.getElementById(id);
let frameId = 0, lastTs = 0, acc = 0, saveIn = 2, paused = false, hintUntil = 0, lastSound = {}, hudText = {};

function load(name, def) { try { const v = localStorage.getItem(KEY + name); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
function store(name, v) { try { if (v === null) localStorage.removeItem(KEY + name); else localStorage.setItem(KEY + name, JSON.stringify(v)); return true; } catch (e) { return false; /* full or blocked: play on */ } }

// The saved run ('peli2'; the older 'peli' had no pad and no look, so it is not offered). Two tabs
// on one phone share it: the tab that last started or resumed the run is its writer (TAB, kept in
// the save). A tab that is no longer the writer never writes over the newer run, buys, sells or
// sends a score from its stale copy: it stops and shows the menu, whose Jatka loads the newest.
const SAVE = 'peli2';
const TAB = Math.random().toString(36).slice(2) + Date.now().toString(36);
let wroteSave = false;
function isWriter() {
  const s = load(SAVE, null);
  // No save at all: ours if we never wrote one (or storage is blocked); else another tab ended it.
  return s ? s.writer === TAB : !wroteSave;
}
function saveRun() {
  if (!G || !(G.phase === 'dive' || G.phase === 'shop') || !isWriter()) return false;
  if (store(SAVE, snapshot())) wroteSave = true;
  return true;
}
function takeOver() { G.writer = TAB; if (store(SAVE, snapshot())) wroteSave = true; }
// Call before acting on the run: false (and the menu shown) when another tab has taken it over.
function stillMine() {
  if (isWriter()) return true;
  stop(); paused = false; G = null;
  showMenu();
  hint('Peli jatkui toisessa välilehdessä', 'warn', 3);
  return false;
}

// ---- Sound: recorded effects after the first tap, a short beep when one is missing ----
const S_NAMES = ['osuma', 'naksu', 'rajahdys', 'onnistui', 'halytys', 'voitto', 'tappio', 'valinta', 'kolari', 'nousu'];
if (window.AiPelitAanet) AiPelitAanet.load(S_NAMES);
let actx = null;
function tone(f, len, vol) {
  try {
    if (!actx) return;
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(vol || 0.05, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + len);
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + len);
  } catch (e) { /* no sound */ }
}
function sound(name, opts, beep) {
  const now = performance.now();
  if (now - (lastSound[name] || 0) < 70) return; // a burst of blocks is one sound
  lastSound[name] = now;
  const ok = window.AiPelitAanet && AiPelitAanet.play(name, opts || {});
  if (!ok && beep) tone(beep[0], beep[1], beep[2]);
}
addEventListener('pointerdown', () => {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  else if (actx.state === 'suspended') actx.resume();
}, true);

// ---- The thumbs ----

function stickFrom(e) {
  const r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
cv.addEventListener('pointerdown', e => {
  if (G && G.phase !== 'dive') return;
  const p = stickFrom(e);
  if (stick.on || p.x > VW * 0.62) return;
  stick.on = true; stick.id = e.pointerId; stick.ox = p.x; stick.oy = p.y;
  ctl.sx = 0; ctl.sy = 0;
  try { cv.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  if (!stick.on || e.pointerId !== stick.id) return;
  const p = stickFrom(e);
  let dx = (p.x - stick.ox) / STICK_R, dy = (p.y - stick.oy) / STICK_R;
  const l = Math.hypot(dx, dy);
  if (l > 1) {
    // Past the ring the stick follows the thumb, so it never runs out.
    stick.ox += (dx - dx / l) * STICK_R; stick.oy += (dy - dy / l) * STICK_R;
    dx /= l; dy /= l;
  }
  ctl.sx = dx; ctl.sy = dy;
});
function stickOff(e) { if (stick.on && e.pointerId === stick.id) { stick.on = false; stick.id = null; ctl.sx = 0; ctl.sy = 0; } }
cv.addEventListener('pointerup', stickOff);
cv.addEventListener('pointercancel', stickOff);

// The dig button is also the look stick (the owner's ask): the thumb that holds it digs, and
// sliding it turns the way the miner looks and digs. A still thumb keeps the look it had.
const digBtn = $('dig'), lookDot = $('look');
const aim = { id: null, ox: 0, oy: 0 };
digBtn.addEventListener('pointerdown', e => {
  aim.id = e.pointerId; aim.ox = e.clientX; aim.oy = e.clientY;
  ctl.dig = true; ctl.ax = 0; ctl.ay = 0; digBtn.classList.add('on');
  try { digBtn.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ }
  e.preventDefault();
});
digBtn.addEventListener('pointermove', e => {
  if (e.pointerId !== aim.id) return;
  let dx = (e.clientX - aim.ox) / STICK_R, dy = (e.clientY - aim.oy) / STICK_R;
  const l = Math.hypot(dx, dy);
  if (l > 1) { aim.ox += (dx - dx / l) * STICK_R; aim.oy += (dy - dy / l) * STICK_R; dx /= l; dy /= l; }
  ctl.ax = dx; ctl.ay = dy;
});
function digOff(e) { if (e.pointerId === aim.id) { aim.id = null; ctl.dig = false; ctl.ax = ctl.ay = 0; digBtn.classList.remove('on'); } }
digBtn.addEventListener('pointerup', digOff);
digBtn.addEventListener('pointercancel', digOff);
// The knob on the button points where the miner looks.
function showLook() {
  if (!G) return;
  const r = digBtn.offsetWidth * 0.36;
  lookDot.style.transform = 'translate(' + (Math.cos(G.look) * r).toFixed(1) + 'px,' + (Math.sin(G.look) * r).toFixed(1) + 'px)';
}
digBtn.addEventListener('contextmenu', e => e.preventDefault());

// A button that leaves the round acts on the finger lifting inside it.
function onTap(btn, fn) {
  btn.addEventListener('click', e => { e.preventDefault(); fn(); });
}
onTap($('leave'), () => { if (G && G.phase === 'dive' && inLander(G.dive)) dayOver('home'); });

// ---- Messages ----

function hint(text, cls, secs) {
  const h = $('hint');
  h.textContent = text; h.className = cls || '';
  hintUntil = performance.now() + (secs || 2.2) * 1000;
}
function hintTick() { if (hintUntil && performance.now() > hintUntil) { $('hint').textContent = ''; hintUntil = 0; } }

function setText(id, text) { if (hudText[id] !== text) { hudText[id] = text; $(id).textContent = text; } }
function updateHud() {
  const d = G && G.dive;
  if (!d) return;
  setText('day', 'Päivä ' + G.day + '/' + DAYS);
  setText('bag', '🎒 ' + Math.floor(cargoCount(d)) + '/' + bagCap());
  setText('mass', '🪨 ' + Math.ceil(shareLeft() * 100) + ' %');
  const share = d.air / airSecs();
  const w = Math.round(share * 100) + '%';
  if (hudText.air !== w) { hudText.air = w; $('air-bar').style.width = w; $('air').classList.toggle('low', share < 0.3); }
  const home = inLander(d);
  if (hudText.home !== home) { hudText.home = home; $('leave').hidden = !home; }
}

// ---- What happened in a step ----

function spark(x, y, c, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = (0.5 + Math.random()) * (speed || 3);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, c, r: 0.12 + Math.random() * 0.14, age: 0, life: 0.4 + Math.random() * 0.4 });
  }
}
function handleEvents() {
  for (const ev of events) {
    if (ev.kind === 'cell') {
      paintAround(ev.x, ev.y);
      if (ev.why === 'dig') spark((ev.x + 0.5) / RES, (ev.y + 0.5) / RES, BLOCKS[ev.t].color, 1);
    } else if (ev.kind === 'dug') {
      sound('osuma', { vol: 0.3, rate: 0.8 + Math.random() * 0.3 }, [140, 0.06]);
    } else if (ev.kind === 'piece') {
      for (const c of ev.cells) paintAround(c.x, c.y);
      if (G.phase === 'dive') hint('Lohkare irtosi!', 'good', 1.6);
    } else if (ev.kind === 'ore') {
      sound('naksu', { vol: 0.4 }, [660, 0.06]);
    } else if (ev.kind === 'full') {
      hint('Laukku täynnä – malmi menee hukkaan! Vie lasti laskeutujaan', 'warn', 2);
    } else if (ev.kind === 'boom') {
      spark(ev.x, ev.y, '#ffc36a', 18, 6);
      sound('rajahdys', { vol: 0.18 }, [70, 0.25]);
    } else if (ev.kind === 'dazed') {
      hint('Liian lähellä tykkien osumaa!', 'warn', 1.5);
    }
  }
  events.length = 0;
}

// ---- The frame loop: it runs only during a dive ----

function frame(ts) {
  frameId = 0;
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
  lastTs = ts;
  if (!G || G.phase !== 'dive' || paused) return;
  acc += dt;
  let over = null;
  while (acc >= STEP && !over) { acc -= STEP; over = step(STEP); }
  handleEvents();
  const d = G.dive;
  if (!d.warned && d.air < airSecs() * 0.3) { d.warned = true; hint('Happi vähissä – palaa laskeutujaan!', 'warn', 3); sound('halytys', { vol: 0.25 }, [880, 0.2]); }
  if (G.day === 1 && d.t < 7 && !hintUntil) hint('Vasen peukalo: kävele ja lennä ylös · pidä ⛏ pohjassa: kaiva · liu\'uta ⛏: käänny', 'tip', 7 - d.t);
  moveCamera(dt);
  render(dt, ts / 1000);
  updateHud();
  showLook();
  hintTick();
  saveIn -= dt;
  if (saveIn <= 0) { saveIn = 2; if (!saveRun() && G) { stillMine(); return; } }
  if (over) { dayOver(over); return; }
  frameId = requestAnimationFrame(frame);
}
function run() { if (!frameId) { lastTs = 0; acc = 0; frameId = requestAnimationFrame(frame); } }
function stop() { if (frameId) cancelAnimationFrame(frameId); frameId = 0; }

// ---- Screens ----

const panels = ['menu', 'shop', 'pause-panel', 'confirm', 'end'];
function show(id) {
  for (const p of panels) $(p).hidden = p !== id;
  $('overlay').hidden = !id;
  const diving = !id && G && G.phase === 'dive';
  for (const b of ['dig', 'hud']) $(b).hidden = !diving;
  if (!diving) { $('leave').hidden = true; hudText.home = undefined; ctl.dig = false; aim.id = null; ctl.ax = ctl.ay = 0; stick.on = false; ctl.sx = ctl.sy = 0; digBtn.classList.remove('on'); }
}

function showMenu() {
  stop(); paused = false;
  const saved = load(SAVE, null), best = load('ennatys', 0);
  const ok = saved && saved.v === 1 && saved.day >= 1 && !!saved.pad;
  $('resume').hidden = !ok;
  if (ok) $('resume').textContent = 'Jatka (päivä ' + saved.day + '/' + DAYS + ')';
  $('best').textContent = best ? 'Ennätys: ' + best + ' p' : '';
  show('menu');
}

function beginDive() {
  if (!stillMine()) return;
  startDay();
  saveRun();
  enterDive(true);
  sound('nousu', { vol: 0.25 });
}
function enterDive(snap) {
  hudText = {};
  show(null);
  layout();
  showLook();
  moveCamera(0, true);
  if (snap) hint('Päivä ' + G.day + ' · törmäykseen ' + (DAYS - G.day + 1) + ' päivää', 'tip', 2);
  paused = false;
  run();
}

function dayOver(why) {
  stop();
  if (!stillMine()) return;
  endDay(why);
  handleEvents();
  paintRock();
  drawBg();
  if (G.phase === 'end') return showEnd();
  saveRun();
  sound(why === 'home' ? 'onnistui' : 'kolari', { vol: why === 'home' ? 0.3 : 0.25 }, [why === 'home' ? 520 : 120, 0.2]);
  showShop();
}

function eur(n) { return n.toLocaleString('fi-FI') + ' €'; }

function showShop() {
  const r = G.report;
  const lines = [];
  if (r) {
    if (r.why === 'home') lines.push('Päivä ' + r.day + ': myit malmia ' + eur(r.sold) + ' (hinta ' + Math.round(r.price * 100) + ' %).');
    else if (r.why === 'out') lines.push('Happi loppui! Drooni toi sinut alukseen, mutta lasti menetettiin.');
    else lines.push('Putosit avaruuteen! Drooni toi sinut alukseen, mutta lasti menetettiin.');
    if (r.night) lines.push('Aluksen tykit murensivat yöllä ' + Math.max(1, Math.round(r.night / G.massStart * 100)) + ' % möhkäleestä.');
  }
  $('report').innerHTML = '';
  for (const t of lines) { const p = document.createElement('p'); p.textContent = t; $('report').appendChild(p); }
  $('shop-title').textContent = 'Päivä ' + G.day + '/' + DAYS;
  $('left').textContent = 'Möhkäleestä jäljellä ' + Math.ceil(shareLeft() * 100) + ' % · hajoaa ' + Math.round(BREAK_AT * 100) + ' %:ssa';
  $('left-bar').style.width = Math.min(100, Math.max(0, (shareLeft() - BREAK_AT) / (1 - BREAK_AT) * 100)) + '%';
  $('money').textContent = '💰 ' + eur(G.money) + ' · tänään hinta ' + Math.round(priceOf(G.day) * 100) + ' %';
  const box = $('ups');
  box.innerHTML = '';
  for (const u of UPGRADES) {
    const lvl = G.up[u.id], next = priceNext(u.id);
    const b = document.createElement('button');
    b.className = 'up'; b.dataset.id = u.id;
    const now = u.levels ? u.levels[lvl] : 'taso ' + lvl;
    const nextName = next === null ? 'paras' : (u.levels ? u.levels[lvl + 1] : 'taso ' + (lvl + 1));
    b.innerHTML = '<span class="i"></span><span class="t"><b></b><small></small></span><span class="p"></span>';
    b.querySelector('.i').textContent = u.icon;
    b.querySelector('b').textContent = u.name + ': ' + now;
    b.querySelector('small').textContent = next === null ? 'Täysin päivitetty' : '→ ' + nextName + ' ' + upgradeGain(u, lvl + 1);
    b.querySelector('.p').textContent = next === null ? '✓' : eur(next);
    b.disabled = next === null || G.money < next;
    onTap(b, () => { if (stillMine() && buy(u.id)) { sound('valinta', { vol: 0.3 }, [700, 0.06]); saveRun(); showShop(); } });
    box.appendChild(b);
  }
  $('go').textContent = 'Lähde kaivamaan ›';
  show('shop');
}
function upgradeGain(u, l) {
  if (u.id === 'air') return '(' + u.secs[l] + ' s)';
  if (u.id === 'bag') return '(' + u.cap[l] + ' palaa)';
  if (u.id === 'ref') return '(+' + Math.round(u.bonus[l] * 100) + ' %)';
  if (u.id === 'guns') return '(' + u.shots[l] + ' laukausta/yö)';
  if (u.id === 'jet') return '(×' + u.mult[l] + ')';
  return '';
}

function showEnd() {
  const res = G.result, best = load('ennatys', 0);
  store(SAVE, null);
  const record = res.score > best;
  if (record) store('ennatys', res.score);
  $('end-title').textContent = res.won ? 'Möhkäle hajosi! 🎉' : 'Möhkäle osui Maahan';
  $('end-text').textContent = res.won
    ? 'Tuhosit sen päivänä ' + res.day + '/' + DAYS + '. Maa on pelastettu.'
    : 'Tuhosit ' + Math.floor((1 - res.share) * 100) + ' % – ei aivan tarpeeksi.';
  $('end-score').textContent = res.score + ' p';
  $('end-best').textContent = record ? 'Uusi ennätys!' : best ? 'Ennätys: ' + best + ' p' : '';
  sound(res.won ? 'voitto' : 'tappio', { vol: 0.3 }, [res.won ? 660 : 200, 0.3]);
  show('end');
  // The first score on a phone asks for a nickname: only once the result has been seen.
  if (window.AiPelitScores && AiPelitScores.submit(res.score, true) === true) setTimeout(() => { if (!$('end').hidden) AiPelitScores.prompt(); }, 1500);
}

function newGame() {
  newRun();
  takeOver();
  paintRock();
  drawBg();
  beginDive();
}

onTap($('new'), () => { if (load(SAVE, null)) show('confirm'); else newGame(); });
onTap($('confirm-yes'), newGame);
onTap($('confirm-no'), showMenu);
onTap($('resume'), () => {
  if (!restore(load(SAVE, null))) { store(SAVE, null); return showMenu(); }
  takeOver();
  paintRock();
  drawBg();
  if (G.phase === 'dive') enterDive(false); else showShop();
});
onTap($('go'), beginDive);
onTap($('again'), newGame);
onTap($('end-menu'), showMenu);
onTap($('pause'), () => { if (G && G.phase === 'dive' && stillMine()) { paused = true; stop(); saveRun(); show('pause-panel'); } });
onTap($('continue'), () => { if (G && stillMine()) enterDive(false); });
onTap($('to-menu'), () => { saveRun(); showMenu(); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden && G && G.phase === 'dive' && !paused) { paused = true; stop(); if (saveRun()) show('pause-panel'); else stillMine(); }
});
addEventListener('pagehide', saveRun);

function layout() {
  resize();
  const hud = $('hud').getBoundingClientRect();
  MINI_TOP = Math.round((hud.height ? hud.bottom : 52) + 8);
  if (G && G.dive) { moveCamera(0, true); render(0, performance.now() / 1000); }
}
new ResizeObserver(layout).observe(cv);
layout();
showMenu();
