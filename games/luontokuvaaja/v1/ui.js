'use strict';
// Luontokuvaaja v1: the fingers, the camera, the menus, the album, the sounds and the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, SAFE = { t: 0, l: 0, r: 0 };
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect(), s = getComputedStyle($('safe')), px = k => parseFloat(s['padding' + k]) || 0;
  W = r.width || innerWidth; H = r.height || innerHeight; c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
  SAFE = { t: px('Top'), l: px('Left'), r: px('Right') };
  G3D.resize(); letGo();
}
// The side of the square that becomes the photo.
const frameSide = () => Math.min(W * 0.94, H * 0.62);

// ---- Saves (ai-pelit:luontokuvaaja:*): the stars of each animal, and a small picture of each.
// All 24 pictures must stay under siirto.js's 200 KB, hence at most PHOTO_MAX characters each. ----
const KEY = 'ai-pelit:luontokuvaaja:', PHOTO_MAX = 7000;
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
let album = load('tahdet', {}), taught = !!load('osattu', false);
if (!album || typeof album !== 'object' || Array.isArray(album)) album = {};
const starsOf = id => clamp(Math.floor(+album[id]?.stars) || 0, 0, 3), placeStars = p => p.animals.reduce((n, id) => n + starsOf(id), 0), isOpen = n => n === 0 || (!!PLACES[n] && placeStars(PLACES[n - 1]) >= OPEN_AT && isOpen(n - 1));
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
function small(canvas) { let q = 0.72, s; do { s = canvas.toDataURL('image/jpeg', q); q -= 0.1; } while (s.length > PHOTO_MAX && q > 0.05); return s; }

// ---- Sounds: only after the first tap, quiet ----
const A5 = window.AiPelitAanet; let actx = null, air = null;
if (A5) A5.load(['kamera', 'valinta', 'onnistui', 'voitto', 'naksu', 'ruoho', 'hiekka', 'lumi', 'kupla', 'kuplat', 'tuuli']);
const sfx = (name, vol, rate) => { if (A5) A5.play(name, { vol, rate }); };
// An animal's voice: a note that slides, quieter from afar.
function voice(q, loud = 1) {
  if (!actx || actx.state !== 'running') return;
  const [from, to, len] = q.A.call, t = actx.currentTime, o = actx.createOscillator(), f = actx.createBiquadFilter(), v = actx.createGain(), vol = 0.09 * loud * clamp(1.15 - q.far / 45, 0.1, 1);
  o.type = from < 250 ? 'sawtooth' : 'triangle'; o.frequency.setValueAtTime(from, t); o.frequency.linearRampToValueAtTime((from + to) / 1.7, t + len * 0.4); o.frequency.linearRampToValueAtTime(to, t + len);
  f.type = 'lowpass'; f.frequency.value = trip.place.under ? 400 : 900; v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(vol, t + len * 0.2); v.gain.linearRampToValueAtTime(0.0001, t + len);
  o.connect(f); f.connect(v); v.connect(actx.destination); o.start(t); o.stop(t + len + 0.05);
}
function ambience(on) {
  if (air) { air.stop(); air = null; }
  if (on) air = trip.place.air === 'forest' ? window.AiPelitTausta?.loop('forest', { vol: 1 }) : A5 && A5.loop(trip.place.air, { vol: trip.place.air === 'kuplat' ? 0.12 : 0.1 });
}
addEventListener('pointerup', () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state !== 'running') actx.resume(); } catch (e) {} });

// ---- The fingers: the left half walks, the right half looks ----
const STICK = 52;
let stick = null, eye = null, trip = null, mode = 'menu', up = false, zoom = 1, endT = 0;
function letGo() { stick = eye = null; }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  if (!stick && e.clientX < W / 2) stick = p; else if (!eye) eye = p;
});
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), m = STICK * 1.4;
    if (d > m) { stick.x0 = stick.x - dx / d * m; stick.y0 = stick.y - dy / d * m; }
  } else if (eye && e.pointerId === eye.id && mode === 'play') {
    // Zoomed in, the same push turns less, so an animal stays in the frame as easily as up close.
    const k = up ? 0.006 / zoom : 0.0095;
    trip.yaw = wrap(trip.yaw - (e.clientX - eye.x) * k); trip.pitch = clamp(trip.pitch - (e.clientY - eye.y) * k * 0.8, -1.2, 1.2);
    eye.x = e.clientX; eye.y = e.clientY;
  }
});
function lift(e) { if (stick?.id === e.pointerId) stick = null; if (eye?.id === e.pointerId) eye = null; }
c.addEventListener('pointerup', lift); c.addEventListener('pointercancel', lift);
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.12 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- The camera ----
const view = () => ({ x: trip.x, y: trip.y, z: trip.z, yaw: trip.yaw, pitch: trip.pitch, zoom: up ? zoom : 0.72 });
function setCamera(on) { up = on; $('ohjaimet').classList.toggle('ylos', on); $('kamera').setAttribute('aria-label', on ? 'Laske kamera' : 'Nosta kamera'); }
function setZoom(k) { zoom = lerp(ZOOM[0], ZOOM[1], k); $('zoomi').value = k * 100; }
let flash = 0, shotT = 0, taken = {};   // taken: this trip's best picture of each animal
function press() {
  if (mode !== 'play' || trip.over || !up || shotT > 0) return;
  // The animals may have moved since the last frame: draw, judge and keep the very same moment.
  const v = view(); G3D.draw(trip, v, frameSide(), clock, false); const canvas = G3D.photo(Math.round(frameSide()), 200);
  if (G3D.lost()) return;   // a black picture: it uses no shot and never reaches the album
  shotT = 0.45; flash = 1; const shot = shoot(trip, v);
  if (!shot) return;
  sfx('kamera', 0.5); if (shot.stars > 1) setTimeout(() => sfx('onnistui', 0.2 + shot.stars * 0.04, 0.9 + shot.stars * 0.1), 350);
  const url = small(canvas);
  if (shot.stars) {
    if (shot.points > (taken[shot.id]?.points || 0)) taken[shot.id] = { points: shot.points, stars: shot.stars, url };
    if (shot.points > (+album[shot.id]?.points || 0)) { album[shot.id] = { stars: shot.stars, points: shot.points }; save('tahdet', album); save('kuva:' + shot.id, url); }
    if (!taught) { taught = true; save('osattu', true); }
  }
  const box = $('vedos'); box.hidden = true; void box.offsetWidth; box.hidden = false;
  box.querySelector('img').src = url; box.querySelector('b').textContent = shot.id ? starText(shot.stars) : ''; box.querySelector('span').textContent = (shot.id && shot.stars < 3 ? ANIMALS[shot.id].name + ': ' : '') + shot.why;
  printT = 2.8;
}
let printT = 0;
$('laukaisin').addEventListener('pointerdown', e => { e.preventDefault(); press(); });
// On the press, not the click: a phone sends no click for a second finger while the first one walks.
$('kamera').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'play') { sfx('naksu', 0.25); setCamera(!up); } });
$('zoomi').addEventListener('input', e => setZoom(e.target.value / 100));

// ---- A trip ----
function begin(n) {
  trip = newTrip(n, Math.floor(Math.random() * 4294967296)); taken = {}; printT = endT = shotT = 0; setZoom(0.35); setCamera(false); calls.length = warnT = 0; resume();
}
function resume() { mode = 'play'; letGo(); show(null); $('ohjaimet').hidden = $('tauko').hidden = false; ambience(true); }
function pause() { if (mode === 'play') trip.over ? finish() : menu(); }   // a trip just over still shows its pictures
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('pagehide', pause);
function finish() {
  mode = 'end'; ambience(false); letGo(); const p = trip.place, got = p.animals.filter(id => taken[id]), n = got.reduce((s, id) => s + taken[id].stars, 0), next = trip.placeNo + 1;
  $('tulos').textContent = !got.length ? 'Tällä kertaa eläimet pääsivät karkuun. Hiivi hitaasti ja seiso välillä aivan paikallasi.' : p.name + ': ' + n + ' tähteä. Albumissa nyt ' + placeStars(p) + '\u00a0/\u00a012.';
  $('saalis').replaceChildren(...p.animals.map(id => card(id, taken[id]?.url, taken[id]?.stars || 0)));
  const go = isOpen(next), b = $('eteenpain'); b.textContent = go ? 'Seuraavaksi: ' + PLACES[next].name : 'Uusi retki tänne'; b.onclick = () => begin(go ? next : trip.placeNo); $('uudestaan').hidden = !go;
  show('loppu'); sfx('voitto', 0.25);
}

// ---- Menus and the album ----
let faces = {}, page = 0, chosen = null;
function show(id) { for (const s of ['menu', 'albumi', 'loppu']) $(s).hidden = s !== id; if (id) $('ohjaimet').hidden = $('tauko').hidden = $('vedos').hidden = true; }
function card(id, url, stars) {
  const o = document.createElement('div'), i = new Image(), s = document.createElement('i'); o.className = 'kortti' + (url ? '' : ' puuttuu'); i.alt = ''; if (url || faces[id]) i.src = url || faces[id];
  s.textContent = starText(stars); o.append(i, ANIMALS[id].name, s); return o;
}
function menu() {
  mode = 'menu'; ambience(false); letGo(); show('menu');
  const on = trip && !trip.over, all = Object.keys(ANIMALS).reduce((n, id) => n + starsOf(id), 0), latest = PLACES.reduce((m, _, n) => isOpen(n) ? n : m, 0);
  $('jatka').hidden = $('lopeta').hidden = !on; $('saldo').textContent = all ? '★ ' + all + ' / 72' : 'Hiivi eläinten luo ja ota niistä kuvia.';
  $('paikat').replaceChildren(...PLACES.map((p, n) => {
    const b = document.createElement('button'), i = new Image(), s = document.createElement('small'), open = isOpen(n), id = p.animals.reduce((m, q) => starsOf(q) > starsOf(m) ? q : m); i.alt = ''; if (faces[id]) i.src = faces[id];
    s.textContent = open ? '★ ' + placeStars(p) + ' / 12' : n && isOpen(n - 1) ? 'Avautuu: ★ ' + placeStars(PLACES[n - 1]) + ' / ' + OPEN_AT : '🔒'; b.className = open ? n === latest && !on ? 'uusin' : '' : 'kiinni'; b.disabled = !open; b.append(i, p.name, s);
    b.onclick = () => { sfx('valinta', 0.3); begin(n); }; return b;
  }));
}
function showAlbum() {
  mode = 'album'; show('albumi'); const p = PLACES[page]; $('sivu').textContent = p.name; $('edellinen').disabled = !page; $('seuraava').disabled = page === PLACES.length - 1;
  $('kuvat').replaceChildren(...p.animals.map(id => { const o = card(id, starsOf(id) ? load('kuva:' + id, null) || faces[id] : null, starsOf(id)); o.classList.toggle('valittu', id === chosen); o.onclick = () => { sfx('valinta', 0.25); chosen = id; showAlbum(); }; return o; }));
  $('tieto').textContent = !chosen ? 'Napauta kuvaa.' : starsOf(chosen) === 3 ? ANIMALS[chosen].fact : starsOf(chosen) ? 'Kolme tähteä: ' + ANIMALS[chosen].tip[0].toLowerCase() + ANIMALS[chosen].tip.slice(1) : ANIMALS[chosen].tip;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('tauko', pause); tap('jatka', resume); tap('lopeta', () => { trip.over = true; finish(); }); tap('albumiin', () => { page = trip ? trip.placeNo : 0; chosen = null; showAlbum(); }); tap('albumista', menu);
tap('edellinen', () => { page--; chosen = null; showAlbum(); }); tap('seuraava', () => { page++; chosen = null; showAlbum(); }); tap('uudestaan', () => begin(trip.placeNo)); tap('valikkoon', menu);

// ---- The 2D layer over the picture ----
const calls = [];   // voices heard from outside the view
function text(t, x, y, size, col = '#fff') {
  cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(2.5, size / 6); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(8,20,14,.72)'; cx.strokeText(t, x, y); cx.fillStyle = col; cx.fillText(t, x, y);
}
const box = (x, y, w, h, fill, r) => { cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h); cx.fillStyle = fill; cx.fill(); };
// Where something above an animal is on the screen, or null when it is out of sight.
function onScreen(q, v) { const p = project(v, q.x, q.y + q.A.tall * 1.1 + rise(q), q.z), s = frameSide(); if (!p) return null; const x = W / 2 + p.u * s, y = H / 2 - p.v * s; return x > 0 && x < W && y > -20 && y < H ? [x, clamp(y - 14, SAFE.t + 96, H)] : null; }
const iconImg = {}, WARN = 'Pysähdy! Se huomasi jotain.';
let warnT = 0;
function hud(dt) {
  const g = trip, v = view(), s = frameSide(), mid = W / 2;
  if (up) {
    const x = (W - s) / 2, y = (H - s) / 2; cx.fillStyle = 'rgba(6,12,10,.5)'; cx.fillRect(0, 0, W, y); cx.fillRect(0, y + s, W, H - y - s); cx.fillRect(0, y, x, s); cx.fillRect(x + s, y, W - x - s, s);
    cx.strokeStyle = 'rgba(255,255,255,.9)'; cx.lineWidth = 3; const k = 26; cx.beginPath(); for (const [a, b, i, j] of [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]]) { cx.moveTo(a + i * k, b); cx.lineTo(a, b); cx.lineTo(a, b + j * k); } cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.8)'; cx.beginPath(); cx.arc(mid, H / 2, 2.5, 0, TAU); cx.fill();
  }
  // What is still to find, the time and the shots.
  const n = g.place.animals.length, land = W > H, wide = 44, x0 = land ? SAFE.l + 104 : mid - n * wide / 2, y0 = land ? SAFE.t + 6 : SAFE.t + 54;
  g.place.animals.forEach((id, i) => { const x = x0 + i * wide, st = starsOf(id); box(x + 2, y0, wide - 4, 52, 'rgba(12,26,20,.55)', 9); const im = iconImg[id]; if (im) { cx.globalAlpha = st ? 1 : 0.55; cx.drawImage(im, x + 5, y0 + 1, 34, 34); cx.globalAlpha = 1; } text(starText(st), x + wide / 2, y0 + 42, 10, st ? '#ffc53d' : '#cfd6cf'); });
  const sec = Math.ceil(g.time), info = '🎞 ' + g.film + '   ⏱ ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); text(info, land ? W - SAFE.r - 130 : mid, SAFE.t + 28, 17, g.time < 20 ? '#ff9d7a' : '#fff');
  // An animal that is growing wary shows it: the eye fills up, and when full the animal runs.
  let hint = '';
  for (const q of g.beasts) {
    const at = onScreen(q, v); if (!at || q.hidden || q.far > 60) continue;
    if (q.alarm > 0.12) { const a = Math.min(1, q.alarm), col = q.act === 'flee' || a > 0.7 ? '#ff5a3c' : a > 0.4 ? '#ffb02e' : '#fff3c0'; cx.fillStyle = 'rgba(8,20,14,.6)'; cx.beginPath(); cx.ellipse(at[0], at[1], 15, 9.5, 0, 0, TAU); cx.fill(); cx.save(); cx.beginPath(); cx.rect(at[0] - 16, at[1] + 9.5 - 19 * a, 32, 19); cx.clip(); cx.fillStyle = col; cx.beginPath(); cx.ellipse(at[0], at[1], 13, 7.5, 0, 0, TAU); cx.fill(); cx.restore(); cx.fillStyle = '#14201a'; cx.beginPath(); cx.arc(at[0], at[1], 3.6, 0, TAU); cx.fill(); if (q.act !== 'flee' && a > 0.4) hint = WARN; }
    else if (q.act === 'cue' || q.act === 'special') text('✨', at[0], at[1], 20 + Math.sin(g.t * 12) * 3);
  }
  // A voice from outside the view: ripples at the edge tell which way to turn.
  for (let i = calls.length - 1; i >= 0; i--) {
    const k = calls[i]; k.t += dt; if (k.t > 2.4) { calls.splice(i, 1); continue; }
    if (onScreen(k.q, v)) continue;
    const side = wrap(Math.atan2(-(k.q.x - g.x), -(k.q.z - g.z)) - g.yaw) > 0 ? -1 : 1, ex = mid + side * (W / 2 - 6);
    cx.strokeStyle = '#ffe08a'; cx.lineWidth = 4; for (let r = 0; r < 3; r++) { cx.globalAlpha = clamp(Math.sin(k.t * 5 - r * 0.9), 0, 1) * clamp((2.4 - k.t) * 2, 0, 1); cx.beginPath(); cx.arc(ex, H * 0.45, 14 + r * 13, side > 0 ? Math.PI * 0.68 : -Math.PI * 0.32, side > 0 ? Math.PI * 1.32 : Math.PI * 0.32); cx.stroke(); } cx.globalAlpha = 1;
  }
  if (g.inGrass && !up) text('Piilossa', mid, H * 0.7, 15, '#c8f0a8');
  if (stick) { const [ix, iy] = stickInput(), m = Math.hypot(ix, iy), loud = m >= 0.55 && !up; cx.strokeStyle = loud ? 'rgba(255,150,90,.75)' : 'rgba(255,255,255,.5)'; cx.lineWidth = 3; for (const r of [STICK, STICK * 0.55]) { cx.beginPath(); cx.arc(stick.x0, stick.y0, r, 0, TAU); cx.stroke(); } box(stick.x0 + ix * STICK - 19, stick.y0 + iy * STICK - 19, 38, 38, loud ? 'rgba(255,150,90,.7)' : 'rgba(255,255,255,.6)', 19); }
  // The first trip teaches one thing at a time.
  const near = g.beasts.some(q => q.far < q.A.r * 26 && onScreen(q, v));
  if (hint) warnT = 1.5; else if ((warnT -= dt) > 0) hint = WARN;   // long enough to read
  if (!hint && !taught) hint = up ? (near ? 'Zoomaa, odota hetkeä ja paina punaista' : 'Etsi eläin kuvaan') : near ? 'Nosta kamera 📷' : 'Hiivi: työnnä vain vähän';
  if (hint) text(hint, mid, !up ? H * 0.63 : land ? (H - s) / 2 + 18 : (H + s) / 2 - 20, 16, '#ffe14a');
  if (!taught && !up) { if (!stick) text('Kävele: vedä', W * 0.22, H * 0.82, 15); if (!eye) text('Katso: vedä', W * 0.72, H * 0.72, 15); }
  if (flash > 0) { cx.fillStyle = 'rgba(255,255,255,' + flash * 0.85 + ')'; cx.fillRect(0, 0, W, H); flash -= dt * 5; }
}

// ---- The main loop ----
let prevT = 0, clock = 0, stride = 0, demo = null;
const STEP_SOUND = { ruoho: 0.13, hiekka: 0.1, lumi: 0.16, kupla: 0.08 };
// dt seconds of the trip, in steps short enough for a slow phone.
function advance(dt) {
  const [mx, mz] = stickInput();
  for (let left = dt; left > 1e-6 && mode === 'play'; left -= 1 / 30) {
    const d = Math.min(left, 1 / 30); step(trip, d, mx, mz, up); stride += trip.speed * d;
    if (stride > (trip.place.under ? 2.6 : 1.5)) { stride = 0; sfx(trip.place.step, STEP_SOUND[trip.place.step] * (trip.speed > SNEAK ? 1.3 : 0.55), 0.92 + Math.random() * 0.16); }
  }
  for (const [what, q] of trip.fx) { if (what === 'call') { voice(q); calls.push({ q, t: 0 }); } else if (what === 'cue') { voice(q, 1.6); } else if (what === 'flee' && q.far < 40) sfx(trip.place.step, 0.3, 1.4); }
  trip.fx.length = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp(now / 1000 - prevT, 0, 0.1); prevT = now / 1000;
  if (G3D.failed) { $('vika').hidden = false; $('menu').hidden = true; return; }
  if (!G3D.ready || window.HOLD) return;
  if (!faces.hirvi && !G3D.lost()) { faces = G3D.portraits(Object.keys(ANIMALS), 256); for (const id in faces) { iconImg[id] = new Image(); iconImg[id].src = faces[id]; } if (mode === 'menu') menu(); }
  tickFrame(dt);
}
function tickFrame(dt) {
  if (G3D.lost() && (mode === 'play' || mode === 'menu')) {   // the phone took the graphics away for a while: the trip waits
    cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
    if (mode === 'play') { text('Kuva katosi hetkeksi. Retki odottaa.', W / 2, H * 0.45, 16); text('Jos se ei palaa, avaa peli uudelleen.', W / 2, H * 0.45 + 26, 14); }
    return;
  }
  clock += dt; shotT = Math.max(0, shotT - dt);
  if (mode === 'play') {
    if (!trip.over) advance(dt); else if ((endT += dt) > 2.2) finish();
    if (printT > 0 && (printT -= dt) <= 0) $('vedos').hidden = true;
  }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (mode === 'album' || mode === 'end') return;   // paper covers the land
  const play = mode === 'play', g = trip || demo || (demo = newTrip(0, 7));
  G3D.draw(g, play ? view() : { yaw: 0 }, frameSide(), clock, !play);
  if (play) hud(dt);
}
addEventListener('resize', onResize); if (window.visualViewport) visualViewport.addEventListener('resize', onResize); if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);
onResize(); menu(); requestAnimationFrame(frame);
