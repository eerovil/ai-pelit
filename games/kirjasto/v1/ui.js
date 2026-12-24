'use strict';
// Kirjastoapulainen: the fingers, the menus, the saves, the sounds, the panels over the picture and
// the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, LAND = false, wasLand = null;
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect();
  W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  LAND = W > H; document.body.classList.toggle('land', LAND);
  G3D.resize();
  if (LAND !== wasLand) { wasLand = LAND; letGo(); }
}
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:kirjasto:*): the days open, the best stars of each, the day under way ----
const KEY = 'ai-pelit:kirjasto:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let open_ = clamp(Math.floor(+load('paiva', 1)) || 1, 1, DAYS.length), day = open_ - 1, taught = load('osattu', false) === true;
let stars = load('tahdet', {}); if (!stars || typeof stars !== 'object' || Array.isArray(stars)) stars = {};
let game = unpackGame(load('kesken', null)), mode = 'menu', saveT = 0;
if (game) day = Math.min(game.day, open_ - 1);
function keep() { if (game && game.phase !== 'valmis') save('kesken', packGame(game)); saveT = 0; }
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['askel', 'askel2', 'valinta', 'onnistui', 'voitto', 'naksu', 'puu', 'osuma', 'kello', 'nams', 'rouske', 'narina', 'pop']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };

// ---- The outfit, shared by the 3D games ----
window.OUTFIT = window.AiPelitAsut3d && AiPelitAsut3d.setup({ default: 'vihrea', button: 'asu', change(o) { window.OUTFIT = o; G3D.dress(o); } });

// ---- The fingers: a thumb anywhere on the picture walks, the round button acts ----
const STICK = 50;
let stick = null, actPtr = null;
function letGo() { stick = null; actPtr = null; $('toimi').classList.remove('alas'); }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || stick) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
});
c.addEventListener('pointermove', e => {
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX; stick.y = e.clientY;
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), M = STICK * 1.5;
  if (d > M) { stick.x0 = stick.x - dx / d * M; stick.y0 = stick.y - dy / d * M; }
});
for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { if (stick && e.pointerId === stick.id) stick = null; });
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}
$('toimi').addEventListener('pointerdown', e => {
  if (mode !== 'play' || busy() || actPtr !== null) return;
  e.preventDefault(); actPtr = e.pointerId; $('toimi').classList.add('alas');
  act(game); events();
});
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('toimi').addEventListener(t, () => { actPtr = null; $('toimi').classList.remove('alas'); });
// A mouse is not captured by the button: when the press hides it, the release lands elsewhere.
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === actPtr) { actPtr = null; $('toimi').classList.remove('alas'); } });

// ---- The round ----
let acc = 0, last = null, note = 0, stride = 0, foot = 0, banner = 0, row = null, lines = null, bites = 0;
const show = (id, on) => { if ($(id).hidden === on) $(id).hidden = !on; };
const put_ = (e, text) => { if (e.textContent !== text) e.textContent = text; };
const busy = () => banner > 0 || row !== null || lines !== null || bites > 0;
function tell(big, small, t) { const [b, s] = $('viesti').children; put_(b, big); put_(s, small || ''); note = t || 2.4; show('viesti', true); }
function announce(big, small) {
  const v = $('vaihe'), [b, s] = v.children; b.textContent = big; s.textContent = small;
  v.hidden = true; void v.offsetWidth; v.hidden = false; banner = 1.1; note = 0; show('viesti', false);
}
function closePanels() { row = lines = null; bites = 0; banner = note = 0; for (const id of ['rivi', 'puhe', 'lounas', 'vaihe', 'viesti']) show(id, false); if (game) game.sit = null; }
function play(fresh) {
  closePanels();
  if (fresh || !game || game.phase === 'valmis') { game = newDay(day, Math.floor(Math.random() * 4294967296)); announce(DAYS[day].name + ' 8.00', DAYS[day].news); }
  mode = 'play'; last = null; acc = 0; letGo(); hideAll(); keep(); hud();
}
function events() {
  const g = game, D = DAYS[g.day], who = PEOPLE[D.owner];
  for (const [f, b] of g.fx.splice(0)) {
    if (f === 'ota') { sfx('pop', 0.25); if (D.plain && g.phase === 'aamu') tell('Mitä kirja kertoo?', 'Päättele hylly nimestä'); }
    if (f === 'vaara') { tell('Ei tähän hyllyyn', D.plain ? 'Oikea hylly on ' + GENRES[b.genre].name : 'Etsi kyltti ' + GENRES[b.genre].icon + ' ' + GENRES[b.genre].name); sfx('puu', 0.3, 0.8); }
    if (f === 'rivi') openRow(b);
    if (f === 'aakkoset') sfx('puu', 0.3, 0.8);
    if (f === 'hyllyssa') { tell('Oikea paikka!', '', 1.2); window.AiPelitTausta?.effect() || sfx('onnistui', 0.3); }
    if (f === 'puhe') talk([
      ['Johtaja Leena', D.owner === 'leena' ? 'Tervetuloa kokoukseen. Minulla on huonoja uutisia.' : 'Tervetuloa kokoukseen. Yhdeltä meistä on hävinnyt jotain.'],
      [who.name, LOST[D.owner][0]],
      ['Olli', 'Minä muistan yhden vihjeen. ' + PLACES[g.place].clue],
      ['Johtaja Leena', 'Sinä olet paras etsijä. Löydätkö ' + D.gen + '?'],
    ], () => getUp(g));
    if (f === 'syo') { bites = 5; eat(true); }
    if (f === 'tyhja') { tell(b, ['Vain villakoira.', 'Täällä on vanha kirjanmerkki.', 'Ei täällä.', 'Vain hiljaisuutta.'][g.tried.length % 4]); sfx('naksu', 0.3); }
    if (f === 'karkasi') { tell('Hamsteri livahti!', 'Vihje: ' + PLACES[g.place].clue, 5); sfx('pop', 0.35, 1.4); }
    if (f === 'loytyi') { tell(D.icon + ' Löytyi!', 'Vie löytö: ' + who.name); sfx('onnistui', 0.3); }
    if (f === 'kiitos') { sfx('onnistui', 0.3, 1.1); talk([[who.name, LOST[D.owner][1]]], () => announce(clock(g), 'Lounasaika! ' + D.dish)); }
    if (f === 'vaihe') {
      if (g.phase === 'kokous') { announce(clock(g), 'Kaikki kokoukseen!'); sfx('kello', 0.25); }
      if (g.phase === 'etsi') tell('Etsi ' + D.icon, PLACES[g.place].clue, 5);
      if (g.phase === 'ip') announce(clock(g), 'Iltapäivän kirjat ovat kärryssä');
      if (g.phase === 'lahto') { announce(clock(g), 'Työpäivä on ohi!'); sfx('kello', 0.25); }
    }
    if (f === 'ulos') { tell('Hei hei, huomiseen!', '', 3); sfx('narina', 0.25); }
    if (f === 'valmis') { finish(); return; }
    keep();
  }
  hud();
}
function finish() {
  const g = game, n = starsFor(g.miss);
  if (g.day + 2 > open_ && g.day + 1 < DAYS.length) { open_ = g.day + 2; save('paiva', open_); }
  if (n > (stars[g.day + 1] || 0)) { stars[g.day + 1] = n; save('tahdet', stars); }
  save('kesken', null);
  mode = 'end'; letGo(); closePanels(); hideAll(); show('end', true); hud();
  const lastDay = g.day === DAYS.length - 1;
  day = lastDay ? 0 : g.day + 1;
  $('endTahdet').textContent = '⭐'.repeat(n) + '☆'.repeat(3 - n);
  $('endNote').textContent = DAYS[g.day].name + ' on tehty. ' + (g.miss === 0 ? 'Jokainen kirja meni kerralla oikein!' : 'Vääriä paikkoja: ' + g.miss + '.') + (lastDay ? ' Hyvää viikonloppua!' : '');
  $('seuraava').textContent = lastDay ? 'Uusi viikko' : DAYS[day].name;
  sfx('voitto', 0.3);
}

// ---- The row of an open shelf: pick the gap in the alphabet ----
function openRow(b) {
  row = b; letGo();
  const g = game, D = DAYS[g.day], q = GENRES[b.genre], box = $('riviHylly');
  put_($('riviOhje'), 'Mihin väliin kirja kuuluu?');
  const k = $('riviKirja'); k.style.background = q.color; k.innerHTML = '<b></b><span></span>'; k.firstChild.textContent = label(g, b.author); k.lastChild.textContent = b.title;
  box.textContent = '';
  for (let i = 0; i <= b.row.length; i++) {
    const s = document.createElement('button'); s.textContent = '▾'; s.setAttribute('aria-label', 'Väli ' + (i + 1));
    s.addEventListener('click', () => {
      if (row !== b) return;
      if (placeAt(g, b, i)) { row = null; show('rivi', false); }
      else { s.className = 'ei'; s.textContent = '✕'; s.disabled = true; put_($('riviOhje'), 'Ei siihen. Aakkoset: … X Y Z Å Ä Ö'); }
      events();
    });
    box.append(s);
    if (i < b.row.length) { const e = document.createElement('i'), t = document.createElement('span'); t.textContent = label(g, b.row[i]); e.append(t); e.style.background = q.color; e.style.height = 84 + (i * 37 % 16) + '%'; box.append(e); }
  }
  if (D.letters === 1) put_($('riviOhje'), 'Mihin väliin kirja kuuluu aakkosissa?');
  show('rivi', true);
}
$('riviPois').addEventListener('click', () => { row = null; show('rivi', false); hud(); });

// ---- Talking and eating ----
function talk(list, then) { letGo(); lines = { list, i: 0, then }; note = 0; show('viesti', false); say(); show('puhe', true); }
function say() { const [who, text] = lines.list[lines.i]; put_($('puhuja'), who); put_($('puheTeksti'), text); put_($('puheOk'), lines.i < lines.list.length - 1 ? 'Jatka' : 'Selvä!'); }
$('puheOk').addEventListener('click', () => {
  if (!lines) return;
  sfx('valinta', 0.25);
  if (++lines.i < lines.list.length) return say();
  const then = lines.then; lines = null; show('puhe', false); then(); events();
});
function eat(fresh) {
  const D = DAYS[game.day], l = $('lautanen'); letGo();
  if (fresh) { put_($('ruoka'), D.food + ' ja maitoa'); show('lounas', true); }
  l.textContent = bites > 1 ? D.dish : '😋'; l.style.transform = 'scale(' + (bites > 1 ? 0.45 + (bites - 1) * 0.1375 : 1) + ')'; put_($('syo'), bites > 1 ? 'Nam!' : 'Takaisin töihin');
}
$('syo').addEventListener('click', () => {
  if (!bites) return;
  if (--bites > 0) { sfx('nams', 0.35, 0.95 + bites * 0.04); eat(false); } else { show('lounas', false); getUp(game); events(); }
});

// ---- Menus ----
function hideAll() { show('menu', false); show('end', false); }
function showMenu() {
  closePanels(); keep(); if (game && game.phase === 'valmis') game = last = null; mode = 'menu'; letGo(); hideAll(); show('menu', true); hud();
  const on = !!game && game.phase !== 'valmis';
  show('jatka', on); if (on) $('jatka').textContent = 'Jatka: ' + DAYS[game.day].name.toLowerCase() + ' ' + clock(game);
  const box = $('paivat'); box.textContent = '';
  DAYS.forEach((D, i) => {
    const b = document.createElement('button'), s = document.createElement('small');
    b.textContent = D.name.slice(0, 2); b.setAttribute('aria-label', D.name); s.textContent = i < open_ ? '⭐'.repeat(stars[i + 1] || 0) : '🔒'; b.append(s);
    b.disabled = i >= open_; b.className = i === day ? 'on' : '';
    b.addEventListener('click', () => { sfx('valinta', 0.3); day = i; showMenu(); }); box.append(b);
  });
  $('aloita').textContent = 'Aloita ' + DAYS[day].name.toLowerCase(); $('aloita').classList.toggle('big', !on);
  $('uutta').textContent = DAYS[day].news;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('jatka', () => play(false)); tap('aloita', () => play(true)); tap('tauko', showMenu);
tap('seuraava', () => play(true)); tap('uudestaan', () => { day = game.day; play(true); }); tap('valikko', showMenu);

// ---- What the screen tells: written only when it changes ----
let cards = '';
function hud() {
  const g = game, on = mode === 'play';
  show('hud', on); show('tauko', on);
  const a = on && !busy() ? actionOf(g) : null;
  show('toimi', !!a); if (a) put_($('toimi'), a.label);
  if (!on) return;
  const left = shelving(g) ? g.books.filter(b => b.at === 'karry' || b.at === 'kasi').length : 0;
  put_($('kello'), DAYS[g.day].name.slice(0, 2) + ' ' + clock(g) + (left ? ' · 📚 ' + left : '')); put_($('tehtava'), task(g));
  const h = held(g), D = DAYS[g.day], key = JSON.stringify([g.seed, g.pick, h.map(b => [b.title, b.missed])]);
  if (key === cards) return;
  cards = key; const box = $('kortit'); box.textContent = '';
  h.forEach((b, i) => {
    const k = document.createElement('button'), s = document.createElement('small'), known = !D.plain || b.missed;
    k.className = 'kortti' + (i === g.pick ? ' on' : ''); k.lang = 'fi'; k.textContent = b.title; k.style.background = known ? GENRES[b.genre].color : '#8b6f5a';
    s.textContent = known ? GENRES[b.genre].icon + ' ' + GENRES[b.genre].name : '❔'; k.append(s);
    k.addEventListener('click', () => { g.pick = i; sfx('naksu', 0.2); hud(); }); box.append(k);
  });
}
const text = (t, x, y, size, col) => { cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(3, size / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(60,34,20,.85)'; cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function overlay(g) {
  if (busy()) return;
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(255,255,255,.6)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(255,255,255,.65)'); }
  else if (!taught) { text('Kävele', W * 0.3, H * 0.78, 20); text('vedä sormella', W * 0.3, H * 0.78 + 22, 14); }
  // An arrow at the edge toward the next spot, when it is out of sight.
  const to = target(g); if (!to || g.sit) return;
  const [u, v] = G3D.at(to[0], 1, to[1]), x = u * W, y = v * H, m = 34, top = LAND ? 70 : 175;
  if (x > m / 2 && x < W - m / 2 && y > top - 40 && y < H - m) return;
  const a = Math.atan2(y - H / 2, x - W / 2), px = clamp(x, m, W - m), py = clamp(y, top, H - (LAND ? m : 170));
  cx.save(); cx.translate(px, py); cx.rotate(a); cx.beginPath(); cx.moveTo(20, 0); cx.lineTo(-12, -16); cx.lineTo(-5, 0); cx.lineTo(-12, 16); cx.closePath(); cx.lineWidth = 6; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(60,34,20,.85)'; cx.stroke(); cx.fillStyle = '#ffd021'; cx.fill(); cx.restore();
}

// ---- The main loop ----
let prevT = 0;
const demo = newDay(0, 7), lerp = (a, b, k) => a + (b - a) * k;
function tick() {
  const g = game; last = { x: g.x, z: g.z };
  step(g, ...stickInput());
  stride += Math.hypot(g.x - last.x, g.z - last.z); if (stride > 1.15) { stride = 0; sfx((foot = 1 - foot) ? 'askel' : 'askel2', 0.1); }
  if (!taught && g.t > 1 && Math.hypot(g.x - 7, g.z - 18.4) > 1) { taught = true; save('osattu', true); }
  if (g.fx.length) events();
}
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) show('vika', true);
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    saveT += dt;
    if (banner > 0) { banner -= dt; acc = 0; } else if (!busy()) { acc += dt; while (acc >= STEP && mode === 'play' && !busy()) { acc -= STEP; tick(); } }
    if (note > 0 && (note -= dt) <= 0) show('viesti', false);
    if (saveT > 1) keep();
    hud();
  }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (!G3D.ready) return;
  const g = game || demo, k = last ? clamp(acc / STEP, 0, 1) : 1, o = last || g;
  G3D.draw(g, { x: lerp(o.x, g.x, k), z: lerp(o.z, g.z, k) }, t, mode !== 'play');
  if (mode === 'play') overlay(g);
}
onResize(); showMenu();
requestAnimationFrame(frame);
