'use strict';
// Koiran ulkoilutus v1: the screen, the fingers, the menus, the saves, the sounds and the main
// loop. draw3d.js draws the park on #g underneath; this file draws the numbers and the stick on #c.

const $ = id => document.getElementById(id);
const c = $('c'), cx = c.getContext('2d');
let W = 360, H = 640, DPR = 1, SAFE_T = 0, SAFE_B = 0, SAFE_L = 0, SAFE_R = 0, LAND = false;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect();
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  const cs = getComputedStyle($('safe'));
  SAFE_T = parseFloat(cs.paddingTop) || 0; SAFE_B = parseFloat(cs.paddingBottom) || 0;
  SAFE_L = parseFloat(cs.paddingLeft) || 0; SAFE_R = parseFloat(cs.paddingRight) || 0;
  LAND = W > H;
  document.body.classList.toggle('land', LAND);
  wake();
}
addEventListener('resize', resize);
if (window.visualViewport) visualViewport.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(c);

// ---- Saves (ai-pelit:koiralenkki:*) ----
const KEY = 'ai-pelit:koiralenkki:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
function drop(k) { try { localStorage.removeItem(KEY + k); } catch (e) {} }
let opened = clamp(Math.floor(load('auki', 1)) || 1, 1, LEVELS.length);       // walks opened, alone
let levelN = clamp(Math.floor(load('lenkki', 1)) || 1, 1, opened);
const table = k => { const v = load(k, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
let stars = table('tahdet'), best = table('ennatys');                         // { "1": n, ... }
function setBoard() { if (window.AiPelitScores) AiPelitScores.board('taso-' + levelN, LEVELS[levelN - 1].name); }

// ---- Sounds (after the first tap; aanet-5 waits for it) ----
const S = window.AiPelitAanet;
if (S) S.load(['ruoho', 'onnistui', 'naksu', 'tomahdys', 'pop', 'voitto', 'tappio', 'pruut', 'valinta', 'suhahdus', 'lintu', 'kello', 'jarru', 'nams', 'virhe']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let ac = null, tapped = false;
addEventListener('pointerdown', () => { tapped = true; }, true);
// A small dog's bark: a falling tone through a low filter, twice.
function bark(i, vol) {
  if (!tapped) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const base = [430, 300, 520, 360, 470][i % 5];
    for (const at of [0, 0.17]) {
      const t = ac.currentTime + at, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(base * 0.8, t); o.frequency.linearRampToValueAtTime(base * 1.25, t + 0.025); o.frequency.exponentialRampToValueAtTime(base * 0.5, t + 0.11);
      f.type = 'lowpass'; f.frequency.value = 1500;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(f); f.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.14);
    }
  } catch (e) {}
}
// What changed since the last frame, on any phone (the host's walk or a guest's copy of it).
let seen = null, pops = [];
// The four accidents: what is written over the dog, its sound, and the mark on the screen.
const HURTS = { auto: ['Auto säikäytti!', 'jarru', '🚗'], pyora: ['Pyörä osui!', 'kello', '🚲'], siili: ['Ai, siili piikitti!', 'virhe', '🦔'], suklaa: ['Hyi, suklaata!', 'nams', '🍫'] };
const PRIZE = { haju: ['+' + P_SNIFF, 'onnistui', 0.12], orava: ['Orava! +' + P_SQUIRREL, 'suhahdus', 0.25], kaveri: ['Kaveri! +' + P_GREET, 'onnistui', 0.2] };
function changes(w) {
  if (!w) { seen = null; return; }
  const k = w.walker, now = { w, ph: w.ph, falls: k.falls, hearts: w.hearts, picked: w.choc.filter(h => h.done === 2).length, bell: w.bikes.some(b => { const y = bikeY(w, b); return y > k.y && y < k.y + 15; }), bags: k.bags, freed: k.freed, poop: w.poopN, ev: w.dogs.map(d => d.evN), bad: w.dogs.map(d => d.bad), dash: w.dogs.map(d => d.dash > 0) };
  if (seen && seen.w === w) {
    if (seen.ph === 'count' && w.ph === 'play') { bark(0, 0.05); sfx('lintu', 0.12); }
    if (now.falls > seen.falls) { sfx('tomahdys', 0.4); pops.push({ o: k, h: 1.4, text: 'Kops!', col: '#ffb0a0', t: 0 }); }
    if (now.bags > seen.bags) { sfx('pop', 0.3); pops.push({ o: k, h: 2.2, text: 'Kerätty! +' + P_BAG, col: '#c8ffb0', t: 0 }); }
    if (now.freed > seen.freed) { sfx('naksu', 0.4); pops.push({ o: k, h: 2.2, text: 'Hihna vapaa!', col: '#ffffff', t: 0 }); }
    if (now.picked > seen.picked) { sfx('pop', 0.3); pops.push({ o: k, h: 2.2, text: 'Suklaa talteen!', col: '#c8ffb0', t: 0 }); }
    if (now.bell && !seen.bell) for (const at of [0, 260]) setTimeout(() => sfx('kello', 0.16, 1.9), at);
    if (now.poop > seen.poop) sfx('pruut', 0.14, 1.3);
    w.dogs.forEach((d, i) => {
      if (now.ev[i] > seen.ev[i] && HURTS[d.ev]) {
        const [text, snd] = HURTS[d.ev];
        sfx(snd, 0.25); bark(i, 0.06);
        pops.push({ o: d, h: 1.5, text: '💔 ' + text + (net && d.bad > seen.bad[i] ? ' +' + P_NAUGHTY : ''), col: '#ffb0a0', t: -0.7 });
      } else if (now.ev[i] > seen.ev[i] && PRIZE[d.ev]) {
        const [text, snd, vol] = PRIZE[d.ev], mine = d === me || (me === k && w.dogs.length < 3);
        sfx(snd, mine ? vol : vol * 0.5, 1.1);
        if (d.ev !== 'haju') bark(i, 0.04);
        pops.push({ o: d, h: 1.3, text, col: LOOKS[i % 5].own, t: 0 });
      }
      if (now.dash[i] && !seen.dash[i]) bark(i, d === me ? 0.05 : 0.07);
    });
  }
  seen = now;
}

// ---- The walk ----
// mode: menu, play (alone), end, netwait and netplay (net.js).
let mode = 'menu', world = null, me = null, brains = [], wBrain = null, result = null, endT = 0, saveT = 0;
let net = null;   // the room's walk (net.js)
let outfit = null;
function soloPeople(level) {
  const people = [{ id: 'me', name: 'Sinä', role: 'walker', cpu: 0 }];
  for (let i = 0; i < LEVELS[level - 1].dogs; i++) people.push({ id: 'cpu' + i, name: DOG_NAMES[i], role: 'dog', cpu: 1 });
  return people;
}
function newBrains(w) { return w.dogs.map((d, i) => dogBrain(w.seed + i * 31 + 7)); }
function soloWalk(resume) {
  world = resume || newWalk(levelN, (Date.now() % 1e9) >>> 0, soloPeople(levelN));
  levelN = world.level; me = world.walker; brains = newBrains(world);
  setBoard();
  mode = 'play'; result = null; endT = 0; saveT = 0; seen = null; pops = [];
  letGo(); hideAll(); keepWalk(); wake();
}
// The walk under way is kept about once a second, so a reload or a call goes on from there.
function keepWalk() { if (mode === 'play' && world && !net && world.ph !== 'over') save('kesken2', packWalk(world)); }
function readWalk() {
  const m = load('kesken2', null);
  if (!m) return null;
  try {
    if (!(m.lv >= 1 && m.lv <= opened) || m.ph === 'over' || m.who.length !== LEVELS[m.lv - 1].dogs + 1) throw 0;
    const w = newWalk(m.lv, m.sd, peopleOf(m));
    unpackWalk(w, m);
    if ([w.walker].concat(w.dogs).some(o => ![o.x, o.y, o.vx, o.vy, o.face].every(Number.isFinite)) || !Number.isFinite(w.t)) throw 0;
    // A moment to find the controls again.
    w.ph = 'count'; w.cd = COUNT_T; w.walker.hold = false;
    return w;
  } catch (e) { drop('kesken2'); return null; }
}
document.addEventListener('visibilitychange', () => { letGo(); if (document.hidden) keepWalk(); else wake(); });
addEventListener('pagehide', keepWalk);
function soloEnd() {
  const r = result = soloResult(world), n = world.level;
  walkView.finish(r.home ? 'Kotona! ' + r.score + ' p' : 'Sydämet loppuivat kesken');
  drop('kesken2');
  r.level = n; r.newBest = r.score > (best[n] || 0); r.opened = 0;
  if (r.newBest) { best[n] = r.score; save('ennatys', best); }
  if (r.stars > (stars[n] || 0)) { stars[n] = r.stars; save('tahdet', stars); }
  if (r.home && n === opened && opened < LEVELS.length) { opened++; r.opened = opened; save('auki', opened); }
  if (window.AiPelitScores && r.score > 0) { setBoard(); AiPelitScores.submit(r.score); }
}

// ---- The fingers ----
// A finger anywhere is a floating stick; the round button at the bottom right is held by the
// walker (short leash, braced) and pressed by a dog (a dash). Both work at once.
const STICK = 46, DEAD = 7;
let stick = null, btn = null, presses = 0;
function button() {
  const r = LAND ? 44 : 48;
  return { x: W - SAFE_R - r - (LAND ? 24 : 22), y: H - SAFE_B - r - (LAND ? 18 : 26), r };
}
const playing = () => mode === 'play' || mode === 'netplay';
const isDog = () => !!(me && world && me !== world.walker);
function letGo() { stick = null; btn = null; }
c.addEventListener('pointerdown', e => {
  if (!playing()) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const b = button();
  if (Math.hypot(e.clientX - b.x, e.clientY - b.y) < b.r + 16) {
    if (btn === null) { btn = e.pointerId; if (isDog() && world.ph === 'play' && !(net && RM.paused)) { presses++; me.want = true; } }
    return;
  }
  if (stick) return;   // a second finger that misses the button leaves the stick alone
  stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
});
c.addEventListener('pointermove', e => {
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX; stick.y = e.clientY;
  // A finger past the stick's reach drags the middle along, so turning back is quick.
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy);
  if (d > STICK) { stick.x0 = stick.x - dx / d * STICK; stick.y0 = stick.y - dy / d * STICK; }
});
function lift(e) { if (stick && e.pointerId === stick.id) stick = null; if (btn === e.pointerId) btn = null; }
c.addEventListener('pointerup', lift);
c.addEventListener('pointercancel', lift);
// The stick as a push of 0..1 each way, y onward (up the screen).
function push() {
  if (!stick) return { x: 0, y: 0 };
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy);
  if (d < DEAD) return { x: 0, y: 0 };
  const k = Math.min(1, d / (STICK * 0.85)) / d;
  return { x: dx * k, y: -dy * k };
}
function steerMe() { const p = push(); me.ix = p.x; me.iy = p.y; if (!isDog()) me.hold = btn !== null; }

// ---- Menus (DOM, over the canvas) ----
function hideAll() { for (const id of ['menu', 'end']) $(id).hidden = true; }
const starText = n => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);
function esc(s) { return String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]); }
function showMenu() {
  mode = 'menu'; world = null; me = null; seen = null; letGo();
  hideAll(); $('menu').hidden = false;
  const box = $('walks'); box.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const n = i + 1, b = document.createElement('button');
    b.className = 'walk' + (n === levelN ? ' on' : ''); b.disabled = n > opened;
    b.innerHTML = `<b>${n}. ${L.name}</b><small>${n > opened ? '🔒 Vie koira ensin kotiin' : `${L.note}<br><i>${starText(stars[n] || 0)}</i>${best[n] ? ' ' + best[n] + ' p' : ''}`}</small>`;
    b.addEventListener('click', () => { levelN = n; save('lenkki', n); sfx('valinta', 0.3); showMenu(); });
    box.appendChild(b);
  });
  $('go').disabled = $('friends').disabled = no3d;
  $('no3d').hidden = !no3d;
  setBoard(); wake();
}
function showEnd() {
  mode = 'end'; letGo(); hideAll(); $('end').hidden = false;
  const r = result, list = $('endList'); list.innerHTML = '';
  const row = (cls, a, b) => { const li = document.createElement('li'); li.className = cls; li.innerHTML = `<span>${a}</span><span>${b}</span>`; list.appendChild(li); };
  $('endTitle').textContent = r.home ? 'Kotona!' : 'Sydämet loppuivat!';
  $('end').classList.toggle('net', !!r.net); $('endStars').hidden = !!r.net; $('toMenu').hidden = !!r.net;
  if (r.net) {
    $('endNote').textContent = r.next ? 'Seuraavaksi taluttaa: ' + r.next : '';
    row('head', 'Tämä lenkki', 'yhteensä');
    for (const o of r.rows) row(o.me ? 'me' : '', `<i style="background:${o.col}"></i>${o.walker ? '🚶' : '🐕'} ${esc(o.name)}${o.cpu ? ' 🤖' : ''} <b>${o.pts} p</b>${o.top ? ' <em>Paras koira</em>' : ''}`, o.total === null ? '' : o.total + ' p');
    $('again').textContent = 'Takaisin huoneeseen';
  } else {
    $('endStars').textContent = starText(r.stars);
    $('endNote').textContent = r.opened ? '🔓 ' + LEVELS[r.opened - 1].name + ' aukesi!' : r.home ? r.score + ' p' + (r.newBest ? ' – uusi ennätys!' : ' · ennätys ' + (best[r.level] || 0) + ' p') : 'Koira lepää hetken. Pidä PIDÄ, kun näet ⚠️.';
    row(r.star[0] ? 'ok' : 'no', r.lost ? `Koiralle sattui: ${r.lost}` : 'Koira pysyi turvassa', r.star[0] ? '★' : '☆');
    row(r.star[1] ? 'ok' : 'no', `Koirien ilo ${r.joy} / ${r.want}`, r.star[1] ? '★' : '☆');
    row(r.star[2] ? 'ok' : 'no', r.left ? `Kakkoja jäi: ${r.left}` : r.falls ? `Kaatumisia: ${r.falls}` : 'Siisti lenkki, ei kaatumisia', r.star[2] ? '★' : '☆');
    $('again').textContent = r.opened ? 'Seuraava lenkki' : 'Uudestaan';
  }
  sfx(r.home ? 'voitto' : 'tappio', 0.3);
  wake();
}
$('go').addEventListener('click', () => { sfx('valinta', 0.3); walkView.start(() => soloWalk(null)); });
$('again').addEventListener('click', () => {
  sfx('valinta', 0.3);
  if (result && result.net) return backRoom();
  if (result && result.opened) { levelN = result.opened; save('lenkki', levelN); }
  walkView.start(() => soloWalk(null));
});
$('toMenu').addEventListener('click', () => { sfx('valinta', 0.3); RM.detachSolo(); showMenu(); });
$('friends').addEventListener('click', () => { sfx('valinta', 0.3); walkView.room(); });
if (window.AiPelitAsut3d && window.AiPelitOutfits) outfit = AiPelitAsut3d.setup({ default: 'haalari', button: 'asu', change(o) { outfit = o; wake(); } });
else $('asu').hidden = true;

// ---- Drawing on the 2D canvas ----
function say(t, x, y, size, col, align) {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle';
  cx.lineJoin = 'round'; cx.lineWidth = Math.max(3, size / 5); cx.strokeStyle = 'rgba(16,30,22,.72)'; cx.strokeText(t, x, y);
  cx.fillStyle = col; cx.fillText(t, x, y);
}
function pill(x, y, w, h, col) { const r = h / 2; cx.fillStyle = col; cx.beginPath(); cx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5); cx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2); cx.fill(); }
// One line of help for what is going on now. Always for a caught leash; the rest until learnt.
let learnt = load('osattu', false);
function hint(w) {
  if (RM && RM.watching) return '';
  const k = w.walker, wait = w.ph !== 'over', first = !learnt || !!net;
  if (!wait) return '';
  if (isDog()) {
    if (me.wraps.length && me.taut) return 'Hihna on puun ympärillä: kierrä takaisin';
    if (w.ph === 'count') return 'Olet koira! Nuuhki värikkäitä hajuja';
    return me.pts < 2 && w.t < 16 ? 'Nuuhki, jahtaa oravia, tee pahojasi: suklaa ja siili +' + P_NAUGHTY : '';
  }
  if (w.dogs.some(d => d.wraps.length && d.taut)) return 'Hihna jumissa: mene puun viereen, pidä PIDÄ';
  if (Object.values(w.twist).some(q => q.n > 0)) return 'Hihnat sotkussa: pidä PIDÄ pohjassa';
  // The dangers are told until the walk has been walked home once.
  if (w.ph === 'play' && (net || !stars[w.level])) {
    if (w.bikes.some(b => { const y = bikeY(w, b); return y > k.y && y < k.y + 15; })) return 'Pyörä tulee: PIDÄ, niin se väistää';
    const road = w.roads.some(q => q.y - ROAD > k.y - 0.5 && q.y - ROAD < k.y + 7), t = w.dogs.map(d => threat(w, d)).find(Boolean);
    if (road) return 'Tie! Pidä PIDÄ ja odota, että auto menee';
    if (t && t.what === 'siili') return 'Siili piikittää: pidä PIDÄ ja kierrä kaukaa';
    if (t && t.what === 'suklaa') return 'Suklaa on koiralle myrkkyä: PIDÄ ja nosta se itse';
  }
  if (w.poops.length && k.bags < 2) return 'Kerää kakka: kävele sen päälle';
  if (!first) return '';
  if (w.ph === 'count') return 'Vedä sormella: kävele polkua kotiin';
  if (w.t < 7) return 'Ei kiirettä! PIDÄ lyhentää hihnan';
  return w.t < 16 ? 'Anna koiran nuuhkia: se tuo ilopisteitä' : '';
}
// The dangers just outside the picture: a car at its side of the road, a bicycle at the top.
function drawWarnings(w) {
  const k = w.walker, mark = (x, y, t) => {
    const r = 17 + Math.sin(performance.now() / 90) * 2;
    x = clamp(x, SAFE_L + 24, W - SAFE_R - 24); y = clamp(y, SAFE_T + (W > H ? 28 : 96), H - SAFE_B - 150);
    cx.fillStyle = 'rgba(224,60,48,.9)'; cx.beginPath(); cx.arc(x, y, r, 0, TAU); cx.fill();
    say(t, x, y + 1, 18, '#fff');
  };
  for (const q of w.roads) if (Math.abs(q.y - k.y) < 13) for (const c of q.cars) {
    const x = carX(w, c), p = project(x, carY(q, c), 0.8);
    if ((p.x < 0 || p.x > W) && (k.x - x) * c.dir > 0 && Math.abs(k.x - x) < 17) mark(p.x, p.y, '🚗');
  }
  for (const b of w.bikes) { const y = bikeY(w, b), p = project(bikeX(w, y), y, 1); if (y > k.y && y < k.y + 20 && p.y < SAFE_T + 100) mark(p.x, 0, '🚲'); }
}
function drawHUD(w, dt) {
  const k = w.walker, joy = joyOf(w);
  // The way home, along the top beside the back chip.
  const x0 = SAFE_L + 104, x1 = LAND ? Math.min(W / 2 - 20, x0 + 260) : W - SAFE_R - 30, y = SAFE_T + 24, f = clamp(k.y / w.len, 0, 1);
  pill(x0, y - 5, x1 - x0, 10, 'rgba(16,30,22,.5)'); pill(x0, y - 5, Math.max(10, (x1 - x0) * f), 10, '#ffe14a');
  say('🏠', x1 + 8, y - 1, 20, '#fff'); say('🚶', x0 + (x1 - x0) * f, y - 2, 18, '#fff');
  // The hearts, and joy alone or each dog's points in a room.
  const y2 = y + 28;
  say(w.max > 3 ? '❤️ ' + w.hearts + ' / ' + w.max : '❤️'.repeat(w.hearts) + '🤍'.repeat(w.max - w.hearts), x0 - 4, y2, 17, w.hearts < 2 ? '#ffb0a0' : '#fff', 'left');
  if (!net) say('🐾 ' + joy + ' / ' + LEVELS[w.level - 1].joy, x0 + 84, y2, 17, joy >= LEVELS[w.level - 1].joy ? '#c8ffb0' : '#fff', 'left');
  if (w.poops.length) say('💩 ' + w.poops.length, x0 + (net ? 84 : 182), y2, 17, '#fff', 'left');
  if (net) {
    const list = [k].concat(w.dogs), cw = Math.min(58, (W - SAFE_L - SAFE_R - 20) / list.length), lx = LAND ? x0 : SAFE_L + 12, ly = LAND ? y2 + 14 : y2 + 16;
    list.forEach((o, i) => {
      const x = lx + i * cw;
      pill(x, ly, cw - 5, 22, o === me ? 'rgba(255,225,74,.5)' : 'rgba(16,30,22,.5)');
      cx.fillStyle = i ? LOOKS[(i - 1) % 5].own : '#fff'; cx.beginPath(); cx.arc(x + 12, ly + 11, 6, 0, TAU); cx.fill();
      say(String(i ? dogPoints(o) : Math.max(0, k.bags - k.falls)), x + cw / 2 + 6, ly + 12, 14, '#fff');
    });
  }

  // Over the figures: names in a room, a warning before a dash, what a dog is doing.
  const spot = o => o.draw || o, threats = w.dogs.map(d => threat(w, d));
  if (w.ph === 'play') drawWarnings(w);
  if (net) { const s = spot(k), p = project(s.x, s.y, 2.35); say(k === me ? '▼' : k.name, p.x, p.y, 13, k === me ? '#ffe14a' : '#fff'); }
  w.dogs.forEach((d, i) => {
    const s = spot(d), p = project(s.x, s.y, 1.55);
    const t = w.ph === 'play' && threats[i];
    if (t) { const m = project(t.x, t.y, 1.3); if (m.x > 0 && m.x < W) say('⚠️', clamp(m.x, SAFE_L + 20, W - SAFE_R - 20), m.y + Math.sin(performance.now() / 90) * 3, 26, '#fff'); }
    if (d.dash > DASH_T) say('❗', p.x, p.y - 14, 28, '#fff');
    else if (d.sniff > 0.03 || d.eat > 0.03) {
      cx.lineWidth = 6; cx.strokeStyle = 'rgba(16,30,22,.5)'; cx.beginPath(); cx.arc(p.x, p.y, 10, 0, TAU); cx.stroke();
      cx.lineWidth = 4; cx.strokeStyle = d.eat > 0.03 ? '#ff5a4a' : '#fff'; cx.beginPath(); cx.arc(p.x, p.y, 10, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, d.eat > 0.03 ? d.eat : d.sniff)); cx.stroke();
    } else if (net) say(d === me ? '▼' : d.name, p.x, p.y, 13, d === me ? '#ffe14a' : LOOKS[i % 5].own);
  });
  if (k.down > 0) { const s = spot(k), p = project(s.x, s.y, 1.2); say('💫', p.x + Math.sin(k.down * 8) * 8, p.y, 24, '#fff'); }
  if (k.freeT > 0.05) { const s = spot(k), p = project(s.x, s.y, 2.6); cx.lineWidth = 6; cx.strokeStyle = '#c8ffb0'; cx.beginPath(); cx.arc(p.x, p.y, 13, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, k.freeT / FREE_T)); cx.stroke(); }
  pops = pops.filter(p => (p.t += dt) < 1.3);   // t below 0: stays longer
  for (const o of pops) {
    const s = spot(o.o), p = project(s.x, s.y, o.h);
    cx.font = '800 20px system-ui,sans-serif';
    const half = cx.measureText(o.text).width / 2 + 8;
    cx.globalAlpha = Math.min(1, (1.3 - o.t) * 3);
    say(o.text, clamp(p.x, SAFE_L + half, W - SAFE_R - half), p.y - 12 - Math.max(0, o.t) * 34, 20, o.col);
    cx.globalAlpha = 1;
  }

  if (w.ph === 'count') say(String(Math.max(1, Math.ceil(w.cd))), W / 2, H * 0.36, 64, '#fff');
  else if (w.ph === 'play' && w.t < 0.8) say('LENKILLE!', W / 2, H * 0.36, 40, '#ffe14a');
  if (net && RM.paused) say('Odotetaan kaveria…', W / 2, H * 0.45, 20, '#fff');

  // The help line keeps left of the button, on two lines if it must.
  const b = button(), text = hint(w);
  if (text) {
    cx.font = '800 15px system-ui,sans-serif';
    const room = LAND ? W - SAFE_L - SAFE_R - 330 : b.x - b.r - SAFE_L - 26, lines = [''];
    for (const word of text.split(' ')) { const t = lines[lines.length - 1]; if (t && cx.measureText(t + ' ' + word).width > room) lines.push(word); else lines[lines.length - 1] = t ? t + ' ' + word : word; }
    const x = LAND ? SAFE_L + (W - SAFE_L - SAFE_R) / 2 : SAFE_L + 14 + room / 2;
    lines.forEach((t, i) => say(t, x, H - SAFE_B - 24 - (lines.length - 1 - i) * 20, 15, '#ffe14a'));
  }

  if (!me || (RM && RM.watching)) return;
  if (stick) {
    const p = push();
    cx.strokeStyle = 'rgba(255,255,255,.45)'; cx.lineWidth = 3; cx.beginPath(); cx.arc(stick.x0, stick.y0, STICK, 0, TAU); cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.6)'; cx.beginPath(); cx.arc(stick.x0 + p.x * STICK * 0.7, stick.y0 - p.y * STICK * 0.7, 19, 0, TAU); cx.fill();
  }
  const dog = isDog(), ready = !dog || (me.rest <= 0 && me.squat <= 0), alarm = !dog && !me.hold && (w.dogs.some(d => d.dash > 0) || threats.some(Boolean));
  cx.fillStyle = btn !== null ? '#ffe14a' : alarm ? '#ff5a4a' : ready ? 'rgba(224,72,58,.86)' : 'rgba(70,80,80,.7)';
  cx.beginPath(); cx.arc(b.x, b.y, b.r + (alarm ? Math.sin(performance.now() / 60) * 3 : 0), 0, TAU); cx.fill();
  cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = 4;
  // The ring: a dog's wait for the next dash; for the walker how near a fall is.
  const ring = dog ? 1 - me.rest / DASH_REST : 1 - k.strain / STRAIN_FALL;
  cx.beginPath(); cx.arc(b.x, b.y, b.r - 4, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(ring, 0, 1)); cx.stroke();
  say(dog ? 'SYÖKSY' : 'PIDÄ', b.x, b.y, dog ? 17 : 20, '#fff');
}
let mw = null;
function menuWalk() { if (!mw || mw.level !== levelN) mw = newWalk(levelN, 11, soloPeople(levelN)); return mw; }
function draw(dt) {
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, W, H);
  if (mode === 'watch') {
    walkView.check();
    if (!world) {
      cx.fillStyle = '#294c46'; cx.fillRect(0,0,W,H);
      say('Odotetaan kuvaa…', W/2, H/2, 20, '#fff');
      return;
    }
  }
  const w = world || menuWalk(), fit = mode === 'watch' ? walkView.fit : net && w.walker !== me ? net.o : outfit ? outfit.id : '';
  if (V3 && !no3d) render3d(w, me, dt, fit);
  if (mode === 'netwait') say('Odotetaan muita…', W / 2, H * 0.4, 20, '#fff');
  if (world && (playing() || mode === 'watch')) drawHUD(world, dt);
}

// ---- The main loop ----
// Every frame during a walk; on the menus a few frames and then rest, so the phone stays cool.
let raf = 0, last = 0, still = 0;
function wake() { still = 0; if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
function frame(now) {
  raf = 0;
  const ms = last ? now - last : 16, dt = last ? Math.min(0.1, ms / 1000) : 1 / 60; last = now;
  if (net) netTick(dt);
  else if (mode === 'play' && world && (V3 || no3d)) {   // the walk waits for the picture
    steerMe();
    world.dogs.forEach((d, i) => dogThink(world, d, brains[i], dt));
    step(world, dt);
    if ((saveT += dt) > 1) { saveT = 0; keepWalk(); }
    if (world.ph === 'over') { if (!result) { soloEnd(); if (!learnt) { learnt = true; save('osattu', true); } } endT += dt; if (endT > 0.7) showEnd(); }
  }
  changes(playing() ? world : null);
  draw(dt);
  if (playing()) tune(ms);
  const moving = playing() || mode === 'netwait' || mode === 'watch';
  document.body.classList.toggle('playing', moving);
  if (moving || still++ < 4) raf = requestAnimationFrame(frame);
}
function begin() {
  resize();
  // Room auto-join runs after the game scripts, before any solo resume.
  if (RM.inRoom || RM.inFrame || new URLSearchParams(location.search).has('huone')) { hideAll(); return; }
  const w = readWalk();
  if (w) walkView.start(() => soloWalk(w)); else showMenu();
}
