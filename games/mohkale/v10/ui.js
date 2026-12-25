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

// The saved run ('peli3', v7; v6's 'peli2' is taken over once, below; the older 'peli' had no pad
// and no look, so it is not offered). Two tabs
// on one phone share it: the tab that last started or resumed the run is its writer (TAB, kept in
// the save). A tab that is no longer the writer never writes over the newer run, buys, sells or
// sends a score from its stale copy: it stops and shows the menu, whose Jatka loads the newest.
const SAVE = 'peli3';
// v7: a run v6 left unfinished goes on here, moved to v7's bigger world (fromV6). It is taken over
// once: 'peli2-siirretty' is written only after the copy is, and never removed, so a run finished
// in v7 does not come back. 'peli2' itself is never written or removed (an older version reads it).
const MOVED = 'peli2-siirretty';
// The moved run when writing it failed: playable from memory this time, moved again next launch.
let v6Run = null;
function savedRun() { return load(SAVE, null) || v6Run; }
function takeV6Run() {
  try {
    if (localStorage.getItem(KEY + MOVED) !== null) return;
    if (localStorage.getItem(KEY + SAVE) !== null) {
      if (load(SAVE, null)?.v === 1) store(MOVED, true);
      return;
    }
  } catch { return; }
  const old = load('peli2', null);
  if (!old) return;
  const n = fromV6(old);
  if (n && store(SAVE, n) && JSON.stringify(load(SAVE, null)) === JSON.stringify(n)) store(MOVED, true);
  else v6Run = n;
}
// v7: the rock to play (the owner: more rocks), kept for the next new game.
let level = LEVELS[load('taso', 0)] ? load('taso', 0) : 0;
// Each rock has its own record; Möhkäle's stays under v1's key, and only it sends scores.
function bestKey(l) { return l ? 'ennatys-' + l : 'ennatys'; }
const TAB = Math.random().toString(36).slice(2) + Date.now().toString(36);
let wroteSave = false;
// v6: true while this phone plays a round in a live room (room.js); a room never saves the run.
function inRoom() { return typeof NET !== 'undefined' && !!NET; }
// Serialize competing starts, in particular two results tabs replaying
// into the same empty slot. Never wait for a room while holding the lock.
function claim(action) {
  // Blocking site data can also deny Web Locks. Memory-only play has no shared slot.
  if (slot() === undefined || !navigator.locks) return action();
  return navigator.locks.request(KEY + SAVE, action);
}
function slot() {
  try { return localStorage.getItem(KEY + SAVE); } catch { return undefined; }
}
function isWriter() {
  const s = load(SAVE, null);
  if (!s && slot() != null) return false;
  // No save at all: ours if we never wrote one (or storage is blocked); else another tab ended it.
  return s ? s.writer === TAB : !wroteSave;
}
function saveRun() {
  if (inRoom()) return false;
  if (!G || !(G.phase === 'dive' || G.phase === 'shop') || !isWriter()) return false;
  if (slot() !== undefined && store(SAVE, snapshot())) wroteSave = true;
  return true;
}
function takeOver() {
  G.writer = TAB;
  wroteSave = slot() !== undefined && store(SAVE, snapshot());
}
// Call before acting on the run: false (and the menu shown) when another tab has taken it over.
function stillMine() {
  if (inRoom() || isWriter()) return true;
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
function launchSound() {
  window.AiPelitTausta?.effect() || sound('nousu', { vol: 0.25 });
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
  // The stick walks on the rock (left part of the screen) and on the ship's deck (anywhere).
  if (!G || flight || !(mode === 'dive' || mode === 'ship')) return;
  const p = stickFrom(e);
  if (stick.on || (mode === 'dive' && p.x > VW * 0.62)) return;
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
// sliding it turns the way the miner looks and digs. A still thumb aims as Autokaivu does (v4):
// at the wall the walk is stopped by, down with the left stick pulled down, up when flying up;
// otherwise it keeps the look it had.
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
// The Autokaivuu box under ⛏ (v4; the word "Autokaivuu" since v5, the owner): kept on the phone, for
// every run, under v4's key.
const autoBox = $('auto-on');
ctl.auto = autoBox.checked = load('autokaivu', false) === true;
autoBox.addEventListener('change', () => {
  ctl.auto = autoBox.checked; store('autokaivu', ctl.auto);
  // The controls tip showing switches with the box (a review: it kept the other choice's words).
  if (hintUntil && $('hint').className === 'tip' && G && G.dive) controlsHint(G.dive);
});

// A button that leaves the round acts on the finger lifting inside it.
function onTap(btn, fn) {
  btn.addEventListener('click', e => { e.preventDefault(); fn(); });
}
onTap($('leave'), () => {
  if (inRoom()) { if (G && G.dive && !G.dive.done && inLander(G.dive) && G.dive.wasOut) minerDone('home'); return; }
  if (G && G.phase === 'dive' && inLander(G.dive) && G.dive.wasOut) dayOver('home');
});

// ---- Messages ----

function hint(text, cls, secs) {
  const h = $('hint');
  h.textContent = text; h.className = cls || '';
  hintUntil = performance.now() + (secs || 2.2) * 1000;
}
// Day one's first seven seconds: how the controls work, by the Autokaivu choice.
function controlsHint(d) {
  hint(ctl.auto ? 'Autokaivuu: kävele seinää päin, vedä alas tai lennä kattoon, niin kaivat'
    : 'Vasen peukalo: kävele ja lennä · ⛏: kaiva, liu\'uta: käänny', 'tip', 7 - d.t);
}
// v7, low air (the owner: an effect from 30 s left): a red edge that breathes in and out,
// stronger and faster as the air runs out, and a heartbeat under 10 s. Air runs in the lander too.
let beatAt = 0;
function airEffect(d, now) {
  const air = d && !d.done ? d.air : 99, v = $('lowair');
  if (air >= 30) { if (v.style.opacity !== '0') v.style.opacity = '0'; return; }
  const k = 1 - air / 30, rate = 0.6 + 1.6 * k; // breaths a second
  v.style.opacity = ((0.25 + 0.6 * k) * (0.55 + 0.45 * Math.sin(now / 1000 * rate * Math.PI * 2))).toFixed(3);
  if (air < 10 && now > beatAt) { beatAt = now + 1000 * (0.4 + air / 20); tone(60, 0.08, 0.06); setTimeout(() => tone(55, 0.08, 0.04), 140); }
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
  if (hudText.air !== w) { hudText.air = w; $('air-bar').style.width = w; $('air').classList.toggle('low', d.air < 30); }
  // Lähde only once the miner has been out on the rock this dive (the owner: no leaving at once;
  // step() keeps d.wasOut).
  const home = inLander(d) && !d.done && !!d.wasOut;
  if (hudText.home !== home) { hudText.home = home; $('leave').hidden = !home; }
}

// ---- What happened in a step ----

function spark(x, y, c, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, v = (0.5 + Math.random()) * (speed || 3);
    sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, c, r: 0.12 + Math.random() * 0.14, age: 0, life: 0.4 + Math.random() * 0.4 });
  }
}
// A drill can remove a whole strip per frame. Keep one beat per tool.
function miningCue(name, gap = 130) {
  const now = performance.now(), key = 'mine:' + name;
  if (now - (lastSound[key] ?? -Infinity) < gap) return true;
  lastSound[key] = now;
  return window.AiPelitTausta?.effect(name);
}
function handleEvents() {
  // The removed voxels are painted in groups: a shell's crater or a piece in one box.
  let group = [], why = null;
  const flush = () => { paintCells(group); group = []; };
  for (const ev of events) {
    if (ev.kind === 'cell') {
      if (ev.why !== why || ev.why === 'dig' || (group.length && Math.abs(ev.x - group[0].x) + Math.abs(ev.y - group[0].y) > 64)) flush();
      why = ev.why; group.push(ev);
      if (ev.why === 'dig') spark((ev.x + 0.5) / RES, (ev.y + 0.5) / RES, BLOCKS[ev.t].color, 1);
    } else if (ev.kind === 'dug') {
      // Each tool sounds its own: the pick clicks, the hammer thuds, the drill hums, the laser
      // zings and the plasma cutter hisses.
      if (ev.tool === 'moukari') spark(ev.x, ev.y, '#b9ab9c', 10, 4);
      if (miningCue(ev.tool)) continue;
      if (ev.tool === 'hakku') sound('naksu', { vol: 0.25, rate: 1.3 + Math.random() * 0.3 }, [900, 0.03]);
      else if (ev.tool === 'moukari') { sound('kolari', { vol: 0.3, rate: 0.7 }, [70, 0.15]); }
      else if (ev.tool === 'pora') tone(95 + Math.random() * 20, 0.09, 0.04);
      else if (ev.tool === 'laser') tone(1400 + Math.random() * 300, 0.05, 0.02);
      else tone(300 + Math.random() * 600, 0.05, 0.015);
    } else if (ev.kind === 'strike') {
      if (ev.tool === 'moukari') cam.shake = 0.22;
    } else if (ev.kind === 'piece') {
      flush(); why = null;
      paintCells(ev.cells);
      // Only a big piece is worth a word (the owner): 20 units, a few miners' size; crumbs go quietly.
      if (G.phase === 'dive' && ev.n >= 20 * VOX) miningCue('piece', 350);
      if (G.phase === 'dive' && ev.n >= 20 * VOX) hint('Lohkare irtosi!', 'good', 1.6);
    } else if (ev.kind === 'ore') {
      miningCue('ore') || sound('naksu', { vol: 0.4 }, [660, 0.06]);
    } else if (ev.kind === 'full') {
      miningCue('full', 3000);
      hint('Laukku täynnä – malmi menee hukkaan! Vie lasti laskeutujaan', 'warn', 2);
    } else if (ev.kind === 'boom') {
      spark(ev.x, ev.y, '#ffc36a', 18, 6);
      sound('rajahdys', { vol: 0.18 }, [70, 0.25]);
    } else if (ev.kind === 'dazed') {
      miningCue('dazed');
      hint('Liian lähellä tykkien osumaa!', 'warn', 1.5);
    } else if (ev.kind === 'tough') {
      // Rock too hard for the tool: a clink, and which tool it needs.
      miningCue('tough') || tone(2200, 0.05, 0.03);
      hint('Liian kovaa – tarvitset: ' + UP.tool.levels[ev.need], 'warn', 1.8);
    }
  }
  flush();
  events.length = 0;
}

// ---- The frame loop: it runs during a dive, on the ship and during a flight ----

let mode = 'menu', flight = null;
function looping() { return inRoom() || !!G && (flight || mode === 'ship' || (mode === 'dive' && G.phase === 'dive' && !paused)); }

function frame(ts) {
  frameId = 0;
  const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
  lastTs = ts;
  if (inRoom()) { roomFrame(dt, ts); if (!frameId && looping()) frameId = requestAnimationFrame(frame); return; }
  if (!G) return;
  if (flight) flightTick(dt, ts / 1000);
  else if (mode === 'ship') shipTick(dt, ts / 1000);
  else if (mode === 'dive' && G.phase === 'dive' && !paused && !diveTick(dt, ts)) return;
  if (!frameId && looping()) frameId = requestAnimationFrame(frame);
}
// One frame of the dive; false once the day is over.
function diveTick(dt, ts) {
  acc += dt;
  let over = null;
  while (acc >= STEP && !over) { acc -= STEP; over = step(STEP); }
  handleEvents();
  const d = G.dive;
  if (!d.warned && d.air < 30) { d.warned = true; hint('Happi vähissä – palaa laskeutujaan!', 'warn', 3); sound('halytys', { vol: 0.25 }, [880, 0.2]); }
  if (G.day === 1 && d.t < 7 && !hintUntil) controlsHint(d);
  moveCamera(dt);
  render(dt, ts / 1000);
  updateHud();
  airEffect(d, ts);
  showLook();
  hintTick();
  saveIn -= dt;
  if (saveIn <= 0) { saveIn = 2; if (!saveRun() && G) { stillMine(); return false; } }
  if (over) { dayOver(over); return false; }
  return true;
}
function shipTick(dt, now) {
  stepShip(dt);
  showCard();
  drawShip(now);
  hintTick();
}
// A flight only draws: what it leads to was started and saved before it began.
function flightTick(dt, now) {
  flight.t += dt;
  drawFlight(flight, now);
  if (flight.t >= flight.T) { const f = flight; flight = null; f.done(); }
}
function startFlight(kind, done) {
  show(null);
  $('dig').hidden = $('auto').hidden = $('hud').hidden = true;
  flight = { kind, t: 0, T: FLIGHT_SECS, done };
  mode = 'flight';
  run();
}
function run() { if (!frameId && looping()) { lastTs = 0; acc = 0; frameId = requestAnimationFrame(frame); } }
function stop() { if (frameId) cancelAnimationFrame(frameId); frameId = 0; }
// A tap during a flight skips it.
cv.addEventListener('pointerdown', () => { if (flight) flight.t = flight.T; }, true);

// ---- Screens ----

const panels = ['menu', 'levels', 'pause-panel', 'confirm', 'end'];
function show(id) {
  for (const p of panels) $(p).hidden = p !== id;
  if (id === 'pause-panel') mineWatch.refresh();
  if (id) $('lowair').style.opacity = '0';
  $('overlay').hidden = !id || id === 'ship';
  $('ship').hidden = id !== 'ship';
  document.body.classList.toggle('on-ship', id === 'ship');
  const diving = !id && G && G.phase === 'dive' && mode === 'dive';
  for (const b of ['dig', 'auto', 'hud']) $(b).hidden = !diving;
  if (!diving) { $('leave').hidden = true; hudText.home = undefined; ctl.dig = false; aim.id = null; ctl.ax = ctl.ay = 0; stick.on = false; ctl.sx = ctl.sy = 0; digBtn.classList.remove('on'); }
}

function showMenu() {
  stop(); paused = false; flight = null; mode = 'menu';
  $('again').hidden = false; $('end-menu').textContent = 'Valikkoon';
  const rooms = window.AiPelitRooms;
  if (rooms.soloSession) rooms.detachSolo();
  if (!rooms.inFrame && !rooms.inRoom && !new URLSearchParams(location.search).has('huone')) takeV6Run();
  const saved = savedRun(), best = load('ennatys', 0);
  const ok = saved && saved.v === 1 && saved.day >= 1 && Array.isArray(saved.pads);
  $('resume').hidden = !ok;
  if (ok) {
    const L = LEVELS[saved.lvl] || LEVELS[0];
    $('resume').textContent = 'Jatka (' + (saved.lvl ? L.name + ', ' : '') + 'päivä ' + saved.day + '/' + L.days + ')';
  }
  $('best').textContent = best ? 'Ennätys: ' + best + ' p' : '';
  show('menu');
}

// The one place a day starts: from the ship, once. It is saved before the flight down is drawn,
// and the flight (or a tap skipping it) only shows the dive that already began.
function beginDive() {
  if (inRoom()) return roomReady();
  if (!G || G.phase !== 'shop' || flight || !stillMine()) return;
  startDay();
  saveRun();
  launchSound();
  startFlight('down', () => enterDive(true));
}
function enterDive(snap) {
  hudText = {};
  mode = 'dive';
  show(null);
  layout();
  showLook();
  moveCamera(0, true);
  if (snap) hint('Päivä ' + G.day + ' · törmäykseen ' + (DAYS - G.day + 1) + ' päivää', 'tip', 2);
  paused = false;
  if (!inRoom() && R.streaming) mineWatch.refresh();
  run();
}

// The one place a day ends. Everything it changes is committed before the flight home is drawn:
// the ship's save, or for a finished run the record, the score and the cleared save.
function dayOver(why) {
  if (!G || G.phase !== 'dive' || inRoom()) return;
  stop();
  if (!stillMine()) return;
  endDay(why);
  // The night's craters are painted by their events; no whole repaint.
  handleEvents();
  drawBg();
  const ended = G.phase === 'end';
  if (ended) commitEnd(); else saveRun();
  sound(why === 'home' ? 'onnistui' : 'kolari', { vol: why === 'home' ? 0.3 : 0.25 }, [why === 'home' ? 520 : 120, 0.2]);
  startFlight('up', () => ended ? showEnd() : showShip(true));
}
function commitEnd() {
  const res = G.result, key = bestKey(G.lvl), best = load(key, 0);
  res.best = best; res.record = res.score > best;
  if (res.record) store(key, res.score);
  // The high-score list is Möhkäle's alone: the other rocks are smaller or bigger.
  res.first = !G.lvl && !!(window.AiPelitScores && AiPelitScores.submit(res.score, true) === true);
  if (wroteSave && isWriter()) store(SAVE, null);
}

function eur(n) { return n.toLocaleString('fi-FI') + ' €'; }

// The ship between days: the sign, the day's report on arrival, and the card of the station the
// miner stands at.
function showShip(arrive) {
  mode = 'ship';
  shipEnter();
  show('ship');
  const r = G.report, lines = [];
  if (arrive && r) {
    if (r.why === 'home') lines.push('Päivä ' + r.day + ': myit malmia ' + eur(r.sold) + ' (hinta ' + Math.round(r.price * 100) + ' %).');
    else if (r.why === 'out') lines.push('Happi loppui! Drooni toi sinut alukseen, mutta lasti menetettiin.');
    else lines.push('Eksyit avaruuteen! Drooni toi sinut alukseen, mutta lasti menetettiin.');
    if (r.night) lines.push('Aluksen tykit murensivat yöllä ' + Math.max(1, Math.round(r.night / G.massStart * 100)) + ' % möhkäleestä.');
  }
  $('report-lines').innerHTML = '';
  for (const t of lines) { const p = document.createElement('p'); p.textContent = t; $('report-lines').appendChild(p); }
  $('report').hidden = !lines.length;
  showSign();
  shownAt = undefined;
  showCard();
  if (G.day === 2 && arrive) hint('Kävele asemille ostamaan · luukusta laskeudut', 'tip', 4);
  layout();
  run();
}
function showSign() {
  $('shop-title').textContent = 'Päivä ' + G.day + '/' + DAYS;
  $('left').textContent = 'Möhkäleestä jäljellä ' + Math.ceil(shareLeft() * 100) + ' % · hajoaa ' + Math.round(BREAK_AT * 100) + ' %:ssa';
  $('left-bar').style.width = Math.min(100, Math.max(0, (shareLeft() - BREAK_AT) / (1 - BREAK_AT) * 100)) + '%';
  $('money').textContent = '💰 ' + eur(G.money) + ' · hinta tänään ' + Math.round(priceOf(G.day) * 100) + ' %';
}
let shownAt, shownKey;
function showCard() {
  const st = stationAt(), card = $('card');
  const room = inRoom() ? [NET.ready, !!NET.buying, NET.st && NET.st.pot, NET.st && NET.st.you.ready].join() : '';
  const key = st ? st.id + ':' + (st.id === 'hatch' ? G.padAt + ':' + G.up.lander : G.up[st.id] + ':' + G.money) + room : '';
  if (st === shownAt && key === shownKey) return;
  shownAt = st; shownKey = key;
  card.hidden = !st;
  if (!st) return;
  $('report').hidden = true;
  const go = st.id === 'hatch';
  $('go').hidden = !go; $('buy').hidden = go;
  // With more than one pad open, the hatch also picks where to land.
  $('where').hidden = !go || padsOpen() < 2;
  // v6: in a room the hatch says this phone is ready; the day starts when everyone is.
  const ready = inRoom() && (NET.ready || (NET.st && NET.st.you.ready));
  $('go').textContent = ready ? 'Valmis ✓' : 'Laskeudu ›';
  $('go').disabled = !!ready;
  if (ready) $('where').hidden = true;
  if (go) {
    card.querySelector('.i').textContent = '🚀';
    card.querySelector('b').textContent = 'Laskeutuja';
    card.querySelector('small').textContent = padsOpen() < 2 ? 'Lennä möhkäleelle kaivamaan'
      : 'Paikka: ' + SIDES[G.padAt].name + ' (' + (G.padAt + 1) + '/' + padsOpen() + ')';
    return;
  }
  const u = UP[st.id], lvl = G.up[u.id], next = priceNext(u.id);
  const now = u.levels ? u.levels[lvl] : 'taso ' + lvl;
  card.querySelector('.i').textContent = u.icon;
  card.querySelector('b').textContent = u.name + ': ' + now;
  card.querySelector('small').textContent = next === null ? 'Täysin päivitetty'
    : '→ ' + (u.levels ? u.levels[lvl + 1] : 'taso ' + (lvl + 1)) + ' ' + upgradeGain(u, lvl + 1);
  $('buy').textContent = next === null ? '✓' : 'Osta ' + eur(next);
  $('buy').disabled = next === null || G.money < next;
  // v6: the guns are shared in a room, and anyone pays toward their next level.
  if (inRoom() && u.id === 'guns' && next !== null) {
    const pot = NET.st ? NET.st.pot : 0, pay = Math.min(G.money, next - pot);
    card.querySelector('small').textContent += ' · yhteinen: ' + eur(pot) + ' / ' + eur(next);
    $('buy').textContent = 'Maksa ' + eur(Math.max(0, pay));
    $('buy').disabled = pay <= 0;
  }
  if (inRoom() && NET.buying) $('buy').disabled = true;
}
function buyHere() {
  const st = stationAt();
  if (!G || mode !== 'ship' || !st || st.id === 'hatch' || !stillMine()) return;
  if (inRoom()) return roomBuy(st.id);
  if (!buy(st.id)) return;
  sound('valinta', { vol: 0.3 }, [700, 0.06]);
  saveRun();
  showSign();
  showCard();
}
function changePad() {
  if (!G || mode !== 'ship' || !stillMine() || padsOpen() < 2 || inRoom() && NET.ready) return;
  const st = stationAt();
  if (!st || st.id !== 'hatch') return;
  nextPad();
  sound('valinta', { vol: 0.25 }, [600, 0.05]);
  saveRun();
  showCard();
}
function upgradeGain(u, l) {
  if (u.id === 'lander') return '(' + u.pads[l] + ' laskeutumispaikkaa: ' + SIDES[l].name.toLowerCase() + ')';
  if (u.id === 'air') return '(' + u.secs[l] + ' s)';
  if (u.id === 'bag') return '(' + u.cap[l] + ' palaa)';
  if (u.id === 'ref') return '(+' + Math.round(u.bonus[l] * 100) + ' %)';
  if (u.id === 'guns') return '(' + u.shots[l] + ' laukausta/yö)';
  if (u.id === 'scan') return '(lamppu ' + LIGHTS[l] + ' m, näyttää malmit ' + u.range[l] + ' m päähän)';
  if (u.id === 'jet') return '(×' + u.mult[l] + ')';
  if (u.id === 'tool') return ['', '(kaivaa basalttia)', '(kaivaa graniittia ja platinaa)', '(kaivaa obsidiaania ja iridiumia, 4 m)', '(raketit räjäyttävät kiveä)', '(8 m, kaksi leveyttä)'][l];
  return '';
}

// The end screen only shows the result: commitEnd() already stored it.
function showEnd() {
  mode = 'end';
  $('hint').textContent = '';
  const res = G.result;
  const name = (LEVELS[G.lvl] || LEVELS[0]).name;
  $('end-title').textContent = res.won ? name + ' hajosi! 🎉' : name + ' osui Maahan';
  $('end-text').textContent = res.won
    ? 'Tuhosit sen päivänä ' + res.day + '/' + DAYS + '. Maa on pelastettu.'
    : 'Tuhosit ' + Math.floor((1 - res.share) * 100) + ' % – ei aivan tarpeeksi.';
  $('end-score').textContent = res.score + ' p';
  $('end-best').textContent = res.record ? 'Uusi ennätys!' : res.best ? 'Ennätys: ' + res.best + ' p' : '';
  sound(res.won ? 'voitto' : 'tappio', { vol: 0.3 }, [res.won ? 660 : 200, 0.3]);
  show('end');
  $('together').hidden = inRoom();
  if (!inRoom()) mineWatch.finish();
  // The first score on a phone asks for a nickname: only once the result has been seen.
  if (res.first && window.AiPelitScores) setTimeout(() => { if (G?.result === res && !$('end').hidden) AiPelitScores.prompt(); }, 1500);
}

function newGame() {
  stop(); flight = null;
  newRun(undefined, level);
  takeOver();
  paintRock();
  drawBg();
  beginDive();
  if (G) R.beginSolo();
}

// v7: "Uusi peli" opens the list of rocks; each starts from scratch.
onTap($('new'), showLevels);
onTap($('lv-back'), showMenu);
let replacing;
function startSelected(confirmed) {
  const panel = confirmed ? 'confirm' : 'levels';
  claim(() => {
    if ($(panel).hidden || inRoom()) return;
    const current = slot();
    if (current != null && (!confirmed || current !== replacing)) {
      replacing = current;
      return show('confirm');
    }
    newGame();
  });
}
onTap($('confirm-yes'), () => startSelected(true));
onTap($('confirm-no'), showLevels);
// A little outline of a rock, from its size and shape alone, the biggest one 44 px wide.
function levelThumb(L) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 48;
  const k = c.getContext('2d'), m = 22 / 104;
  k.fillStyle = '#8a7d70'; k.beginPath();
  for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, r = L.shape ? L.shape(a) : 1; k.lineTo(32 + Math.cos(a) * L.rx * r * m, 24 + Math.sin(a) * L.ry * r * m); }
  k.fill();
  return c;
}
function showLevels() {
  const list = $('lv-list');
  list.textContent = '';
  LEVELS.forEach((L, i) => {
    const b = document.createElement('button'), t = document.createElement('span'), best = load(bestKey(i), 0);
    b.appendChild(levelThumb(L));
    const h = document.createElement('b'), sm = document.createElement('small');
    h.textContent = (i + 1) + '. ' + L.name;
    sm.textContent = L.text + ' · ' + L.days + ' päivää' + (best ? ' · ennätys ' + best + ' p' : '');
    t.appendChild(h); t.appendChild(document.createElement('br')); t.appendChild(sm);
    b.appendChild(t);
    if (i === level) b.classList.add('primary');
    onTap(b, () => { level = i; store('taso', i); startSelected(false); });
    list.appendChild(b);
  });
  show('levels');
}
onTap($('resume'), () => claim(() => {
  if ($('menu').hidden || inRoom()) return;
  const run = savedRun();
  v6Run = null;
  if (!restore(run)) return showMenu();
  takeOver();
  if (!stillMine()) return;
  R.beginSolo();
  paintRock();
  drawBg();
  if (G.phase === 'dive') enterDive(false); else showShip(false);
}));
onTap($('go'), beginDive);
onTap($('where'), changePad);
onTap($('buy'), buyHere);
onTap($('report-ok'), () => { $('report').hidden = true; });
onTap($('again'), () => mineWatch.replay());
onTap($('end-menu'), () => { if (inRoom()) roomEndBack(); else showMenu(); });
onTap($('pause'), () => { if (G && G.phase === 'dive' && stillMine()) { paused = true; stop(); saveRun(); show('pause-panel'); } });
onTap($('continue'), () => { if (G && stillMine()) enterDive(false); });
onTap($('to-menu'), () => { saveRun(); showMenu(); });

document.addEventListener('visibilitychange', () => {
  // In a room the round goes on (room.js): the host ends a quiet miner's day.
  if (document.hidden && !inRoom() && G && G.phase === 'dive' && mode === 'dive' && !paused) { paused = true; stop(); if (saveRun()) show('pause-panel'); else stillMine(); }
});
addEventListener('pagehide', saveRun);

function layout() {
  resize();
  const hud = $('hud').getBoundingClientRect();
  MINI_TOP = Math.round((hud.height ? hud.bottom : 52) + 8);
  if (G && G.dive && mode === 'dive') { moveCamera(0, true); render(0, performance.now() / 1000); }
  else if (mode === 'ship') drawShip(performance.now() / 1000);
}
new ResizeObserver(layout).observe(cv);
layout();
showMenu();
