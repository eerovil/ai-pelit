'use strict';
// Kanttori: the fingers, the menus, the saves, what is drawn over the picture, and the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id), TAU = Math.PI * 2;
let W = 360, H = 640, DPR = 1, LAND = false;
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); const r = c.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); LAND = W > H; document.body.classList.toggle('land', LAND); G3D.resize(); letGo();
}
addEventListener('resize', onResize); if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:kanttori:*): the stars of each day, and what has been learnt ----
const KEY = 'ai-pelit:kanttori:';
function load(k, d) { try { const v = JSON.parse(localStorage.getItem(KEY + k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : d; } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const stars = load('tahdet', {}), known = load('osattu', {});
const starsOf = (w, d) => clamp(Math.floor(+stars[w * 4 + d]) || 0, 0, 3), learnt = k => !!known[k], learn = k => { if (!known[k]) { known[k] = 1; save('osattu', known); } };
// The days open one after another; the first one not done yet is where the player is.
const nextDay = () => { for (let i = 0; i < WEEKS * 4; i++) if (!starsOf(Math.floor(i / 4), i % 4)) return i; return WEEKS * 4 - 1; };
let at_ = nextDay(), game = null, mode = 'menu', demo = null;

AiPelitAanet.load(['valinta', 'onnistui', 'voitto', 'naksu', 'askel', 'virhe']);
const sfx = (n, vol, rate) => AiPelitAanet.play(n, { vol, rate });

// ---- The words ----
const DAY = [
  { pic: '🎼', name: 'Torstai', job: 'Kuoroharjoitus', tell: 'Etsi epävireinen laulaja', how: 'Vedä hänen ääntään ylös tai alas' },
  { pic: '🕯️', name: 'Perjantai', job: 'Hautajaiset', tell: 'Soita hiljaa ja rauhassa', how: 'Napauta tahtia, vasen liuku on voimakkuus' },
  { pic: '💍', name: 'Lauantai', job: 'Häät', tell: 'Päätä marssi alttarille', how: 'Napauta tahtia ja katso peiliin' },
  { pic: '⛪', name: 'Sunnuntai', job: 'Jumalanpalvelus', tell: 'Johda seurakunnan virttä', how: 'Napauta tahtia, veisuu tulee perässä' },
];
const BAD = {
  hengitys: ['Anna hengittää!', 'Nosta peukalo hetkeksi säkeen lopussa'], nopea: ['Veisuu jää jälkeen', 'Odota heitä vähän'], hidas: ['Liian hitaasti', 'Pidä tahti yllä'],
  ilma: ['Ilma loppuu', 'Säe venyy liian pitkäksi'], kovaa: ['Urut peittävät laulun', 'Soita hiljempaa'], hiljaa: ['Urut eivät kuulu', 'Soita voimakkaammin'], odotus: ['Seurakunta odottaa', 'Aloita seuraava säe'],
};
const STOP = { halaus: 'Mummo halaa morsianta', vilkutus: 'Pari jäi vilkuttamaan', huntu: 'Huntu takertui penkkiin' };
const put_ = (e, t) => { if (e.textContent !== t) e.textContent = t; }, show = (id, on) => { if ($(id).hidden === on) $(id).hidden = !on; };
let note = 0;
function tell(big, small, t) { const [b, s] = $('viesti').children; put_(b, big); put_(s, small || ''); note = t || 2.4; show('viesti', true); }

// ---- The fingers: the slider on the left sets how loud, anywhere else is the beat. In the choir: a singer ----
const SAFE = () => { const s = getComputedStyle($('tauko')); return { t: (parseFloat(s.top) || 8) - 8, r: (parseFloat(s.right) || 10) - 10, l: (parseFloat(getComputedStyle($('paatos')).left) || 14) - 14 }; };
const slider = () => ({ x: 14 + SAFE().l, y: LAND ? H * 0.36 : H * 0.5, w: 46, h: LAND ? H * 0.54 : H * 0.36 });
// Where the beat's ring is drawn; nappaimet.js presses it with Space, and pushes the slider with W and S.
const beatSpot = () => (game.kind === 'kuoro' ? { cx: W / 2, cy: H - (LAND ? 80 : 130), r: 34 } : game.kind === 'haat' ? { cx: LAND ? W * 0.82 : W * 0.66, cy: H - (LAND ? 92 : 100), r: 34 } : { cx: LAND ? W * 0.82 : W * 0.6, cy: H - (LAND ? 92 : 118), r: 34 });
const knob = () => { if (!game || !hasSlider(game)) return null; const s = slider(); return { cx: s.x + s.w / 2, cy: s.y + (1 - game.vol) * s.h, r: 19 }; };
const hasSlider = g => g.kind === 'hautajaiset' || g.kind === 'jumalanpalvelus';
const fingers = new Map(); let tuning = null;
function letGo() { if (game && fingers.size) { lift(game); if (tuning) release(game); } fingers.clear(); tuning = null; }
function setVolume(y) { const s = slider(); game.vol = clamp(1 - (y - s.y) / s.h, 0, 1); Sound.volume(game.vol); learn('voima'); }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || !game) return; e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  Sound.start(); advance(e.timeStamp); const s = slider();
  if (hasSlider(game) && e.clientX < s.x + s.w + 14 && e.clientY > s.y - 26) { fingers.set(e.pointerId, 'vol'); setVolume(e.clientY); return; }
  if (game.kind === 'kuoro' && game.phase !== 'alku') {
    if (tuning) return; let n = -1, far = 58; G3D.heads.forEach(([u, v], i) => { const d = Math.hypot(u * W - e.clientX, v * H + 8 - e.clientY); if (d < far) { far = d; n = i; } });
    if (n >= 0) { grab(game, n); tuning = { id: e.pointerId, y: e.clientY }; fingers.set(e.pointerId, 'choir'); events(); } return;
  }
  fingers.set(e.pointerId, 'beat'); press(game); events();
});
c.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (mode !== 'play' || !f) return;
  if (f === 'vol') setVolume(e.clientY);
  if (f === 'choir' && tuning) { tune(game, tuning.y - e.clientY); tuning.y = e.clientY; Sound.tuneChoir(game.singers, game.hold); events(); }
});
for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, e => {
  const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (!game) return;
  if (mode === 'play') advance(e.timeStamp);
  if (f === 'choir') { tuning = null; release(game); } if (f === 'beat' && ![...fingers.values()].includes('beat')) lift(game); events();
});

// ---- The job ----
let last = 0, sang = [], notes = [];
// The job runs on to the moment of a tap before the tap is judged.
function advance(ms) {
  const gap = clamp((ms - last) / 1000, 0, 0.25); if (ms > last) last = ms; if (mode !== 'play' || !game || !G3D.ready || window.HOLD) return;
  let left = gap; while (left > 1e-6 && !game.over) { const d = Math.min(left, 1 / 60); stepJob(game, d); left -= d; } events();
}
function begin(i) {
  at_ = i; const w = Math.floor(i / 4), d = i % 4; game = newJob(w, d, 1 + Math.floor(Math.random() * 999)); game.rest = false; mode = 'play'; notes = []; fingers.clear(); tuning = null;
  Sound.off(); Sound.key = (game.T && game.T.up) || 0; Sound.volume(game.kind === 'haat' ? 0.7 : game.vol); last = performance.now(); hideAll(); tell(DAY[d].tell, DAY[d].how, 5); hud();
}
function events() {
  const g = game; if (!g) return;
  for (const [f, a] of g.fx.splice(0)) {
    if (f === 'urut') Sound.organ(a);
    if (f === 'veisuu') { Sound.sing(a, g.voice); if (a[0] > 0 && G3D.heads.length) for (let n = 0; n < 1 + g.voice * 2.5; n++) { const [u, v] = G3D.heads[Math.floor(Math.random() * G3D.heads.length)]; notes.push({ x: u * W, y: v * H, t: 0, s: Math.random() }); } }
    if (f === 'kuoro') { g.rest = false; Sound.choir(a, g.singers); Sound.tuneChoir(g.singers, g.hold); }
    if (f === 'tauko') { g.rest = true; Sound.choirOff(); }
    if (f === 'hiljaa') { Sound.organOff(); Sound.singOff(); }
    if (f === 'isku') { G3D.hit(); learn('tahti'); }
    if (f === 'moite' && BAD[a]) tell(...BAD[a], 2);
    if (f === 'hengitti') learn('hengitys');
    if (f === 'sakeisto') tell((a + 1) + '. säkeistö', g.want[a] === QUIET ? 'Hiljaa' : g.want[a] === FULL ? 'Täysillä uruilla!' : '', 2.4);
    if (f === 'sammui') { Sound.off(); sfx('virhe', 0.15, 0.8); tell('Virsi sammui', 'Napauta, niin säkeistö alkaa alusta', 9); }
    if (f === 'ote' || f === 'harhautui') Sound.tuneChoir(g.singers, g.hold);
    if (f === 'vire') { sfx('onnistui', 0.2, 1.1); learn('vire'); if (navigator.vibrate) navigator.vibrate(12); }
    if (f === 'tilaus') sfx('naksu', 0.3, a ? 1.1 : 0.8);
    if (f === 'paatos') tell('Päätös alkaa', 'Kolme iskua', 2);
    if (f === 'pysahdys') tell(STOP[a], '', 2.2);
    if (f === 'perilla' && g.endT === null) tell('Pari on alttarilla', g.ending ? '' : 'Päätä marssi!', 3);
    if (f === 'loppusointu') setTimeout(() => { if (game === g) Sound.organOff(); }, 1500);
    if (f === 'valmis') return over();
  }
}
const PRAISE = {
  kuoro: ['Kuoro lauloi vähän sinne päin.', 'Kuoro soi jo kauniisti.', 'Kuoro soi täydellisessä vireessä!'],
  hautajaiset: ['Omaiset kiittävät. Ensi kerralla vielä rauhallisemmin.', 'Kaunis ja rauhallinen hetki.', 'Omaiset muistavat tämän virren pitkään.'],
  jumalanpalvelus: ['Virsi saatiin loppuun.', 'Seurakunta veisasi reippaasti.', 'Koko kirkko raikui!'],
};
function over() {
  const g = game, s = g.over.stars; if (s > starsOf(g.week, g.day)) { stars[g.week * 4 + g.day] = s; save('tahdet', stars); }
  mode = 'end'; fingers.clear(); tuning = null; Sound.off(); hideAll(); show('end', true); hud(); if (s > 1) sfx('voitto', 0.25);
  put_($('endOtsikko'), DAY[g.day].job); put_($('endTahdet'), '⭐'.repeat(s) + '☆'.repeat(3 - s));
  const off = g.over.off, sec = Math.abs(off || 0).toFixed(1).replace('.', ',');
  put_($('endNote'), g.kind !== 'haat' ? PRAISE[g.kind][s - 1] + (g.kind === 'kuoro' ? '' : ' Mukana lauloi keskimäärin ' + Math.round(g.over.share * 100) + ' %.') : s === 3 ? 'Marssi päättyi juuri alttarilla!' : g.over.gap > Math.abs(off) ? 'Marssi oli välillä hiljaa ' + g.over.gap.toFixed(1).replace('.', ',') + ' s.' : off < 0 ? 'Marssi loppui ' + sec + ' s liian aikaisin.' : 'Pari odotti alttarilla ' + sec + ' s.');
  const n = at_ + 1; show('seuraava', n < WEEKS * 4); put_($('seuraava'), n % 4 ? 'Seuraava: ' + DAY[n % 4].name.toLowerCase() : 'Seuraava viikko');
}

// ---- Menus ----
function hideAll() { for (const id of ['menu', 'end', 'viesti']) show(id, false); note = 0; }
function showMenu() {
  if (game && game.over) game = null; mode = 'menu'; letGo(); Sound.off(); hideAll(); show('menu', true); hud();
  const w = Math.floor(at_ / 4), open = nextDay(); demo = newJob(w, 3, 5); put_($('viikko'), 'Viikko ' + (w + 1)); $('edel').disabled = w === 0; $('seur').disabled = (w + 1) * 4 > open || w === WEEKS - 1;
  show('jatka', !!game); if (game) put_($('jatka'), 'Jatka: ' + DAY[game.day].job.toLowerCase());
  const box = $('paivat'); box.textContent = '';
  DAY.forEach((D, d) => {
    const i = w * 4 + d, b = document.createElement('button'), p = document.createElement('i'), s = document.createElement('span'), m = document.createElement('small'), e = document.createElement('em');
    p.textContent = D.pic; s.textContent = D.name; m.textContent = D.job; s.append(m); e.textContent = i > open ? '🔒' : '⭐'.repeat(starsOf(w, d)) + '☆'.repeat(3 - starsOf(w, d)); b.append(p, s, e);
    b.disabled = i > open; b.className = i === at_ ? 'on' : ''; b.addEventListener('click', () => { sfx('valinta', 0.3); at_ = i; showMenu(); }); box.append(b);
  });
  put_($('aloita'), 'Aloita: ' + DAY[at_ % 4].job.toLowerCase()); $('aloita').classList.toggle('big', !game);
}
const tap = (id, f) => $(id).addEventListener('click', () => { Sound.start(); sfx('valinta', 0.3); f(); });
tap('aloita', () => begin(at_)); tap('uudelleen', () => begin(at_)); tap('valikko', showMenu); tap('tauko', showMenu); tap('seuraava', () => begin(at_ + 1));
tap('jatka', () => { mode = 'play'; at_ = game.week * 4 + game.day; Sound.key = (game.T && game.T.up) || 0; Sound.volume(game.kind === 'haat' ? 0.7 : game.vol); hideAll(); rest(); last = performance.now(); hud(); });
tap('edel', () => { at_ = Math.max(0, (Math.floor(at_ / 4) - 1) * 4); showMenu(); }); tap('seur', () => { at_ = Math.min((Math.floor(at_ / 4) + 1) * 4, nextDay()); showMenu(); });
$('paatos').addEventListener('click', e => { if (mode !== 'play') return; advance(e.timeStamp); arm(game); events(); hud(); });
// After a pause the beat goes on from where it was: the pause is not a slow beat, and the line's breath is whole again.
// After a pause the beat goes on as if just tapped. In a hymn endT is the lift of the thumb and moves too; in the
// wedding it is when the march ended, which the score is counted from, and never moves.
function rest() { const g = game; if (!g || g.phase === 'alku' || g.kind === 'kuoro') return; g.tapT = g.t - g.beat * 0.4; g.lineT = Math.max(g.lineT || 0, g.t - g.beat * 4); if (g.endT && g.kind !== 'haat') g.endT = Math.max(g.endT, g.t - g.beat * 0.5); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play') showMenu(); Sound.sleep(); } });
function hud() {
  const on = mode === 'play' && !!game; document.body.classList.toggle('haat', on && game.kind === 'haat'); show('tauko', on); show('paatos', on && game.kind === 'haat'); if (!on || game.kind !== 'haat') return;
  $('paatos').classList.toggle('on', game.armed); $('paatos').disabled = game.phase === 'alku' || game.ending || game.endT !== null;
  put_($('paatos').lastChild, game.ending || game.endT !== null ? 'soi' : game.armed ? 'alkaa ' + tapsToEnd(game) + ' iskun päästä' : 'tahti vielä ' + tapsToEnd(game));
}

// ---- Over the picture ----
const text = (t, x, y, size, col, align) => { cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = align || 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(3, size / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(44,34,30,.9)'; cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y); };
const round = (x, y, w, h, r, fill) => { cx.beginPath(); cx.roundRect ? cx.roundRect(x, y, w, h, r) : cx.rect(x, y, w, h); cx.fillStyle = fill; cx.fill(); };
const disc = (x, y, r, fill, line) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } if (line) { cx.strokeStyle = line; cx.stroke(); } };
// The line of the tune as dots: how far you are, and where the people sing.
function ribbon(g, beats, k, hold, people) {
  const top = SAFE().t + (LAND ? 10 : 64), x0 = LAND ? 108 + SAFE().l : 14, w = W - x0 - (LAND ? 70 + SAFE().r : 14), h = LAND ? 58 : 66; round(x0, top, w, h, 14, 'rgba(44,34,30,.8)');
  const n = beats.length, len = n - 1 + hold, X = b => x0 + 22 + b / (len + 0.35) * (w - 44), tops = beats.map(b => b.map(s => Math.abs(s[1])).find(m => m) || 60), lo = Math.min(...tops), hi = Math.max(...tops), Y = m => top + h - 18 - (m - lo) / Math.max(4, hi - lo) * (h - 34);
  for (let i = 0; i < n; i++) {
    const past = i < k, y = Y(tops[i]), end = i === n - 1; if (end) { round(X(i) - 6, y - 6, X(len) - X(i) + 6, 12, 6, past ? '#f3c86d' : 'rgba(255,255,255,.75)'); continue; }
    if (beats[i][0][1] < 0) { round(X(i) - 9, y - 2, 18, 4, 2, past ? '#f3c86d' : 'rgba(255,255,255,.5)'); continue; }
    disc(X(i), y, 6, past ? '#f3c86d' : 'rgba(255,255,255,.75)'); if (beats[i].length > 1) disc((X(i) + X(i + 1)) / 2, (y + Y(tops[i + 1])) / 2, 3, past ? '#f3c86d' : 'rgba(255,255,255,.55)');
  }
  if (k < n) { cx.lineWidth = 3; disc(X(k), Y(tops[k]), 11, null, '#fff'); }
  if (people !== null) { const x = X(clamp(people, 0, len)), y = top + h - 5, far = k - 1 - people, col = far > 0.75 ? '#ff8a6b' : far > 0.5 ? '#ffd27a' : '#bfe6a8'; for (const [dx, r] of [[-6, 3.6], [6, 3.6], [0, 4.6]]) disc(x + dx, y - (dx ? 0 : 2), r, col); }
  return top + h;
}
// The ring that says when: it closes in on the beat, and opens as a breath at a line's end.
function ring(x, y, k, label, col) { cx.lineWidth = 5; disc(x, y, 34, 'rgba(44,34,30,.55)', 'rgba(255,255,255,.35)'); disc(x, y, 34 + 26 * (1 - k), null, col || '#f3c86d'); if (label) text(label, x, y + 54, 17); text(k > 0.96 ? '●' : '', x, y, 26, col || '#f3c86d'); }
function overHymn(g) {
  const p = g.presses[Math.min(g.k, g.presses.length - 1)], after = g.phase === 'loppu', cur = after ? g.presses[g.k - 1] || g.presses[g.presses.length - 1] : p, L = g.T.lines[cur.line], k = after ? L.beats.length : cur.i;
  let sung = null; if (g.phase === 'soi' || after) sung = Math.min(k - 1 + (g.t - g.singT) / g.iv, k - 1 + (after ? L.hold : 0.9)); ribbon(g, L.beats, k, L.hold, sung);
  const { cx: x, cy: y } = beatSpot(), since = (g.t - g.tapT) / g.beat, green = g.verse === 0 && (g.k < 9 || !learnt('hengitys'));
  if (g.phase === 'alku' || g.phase === 'sammui') ring(x, y, (g.clock || 0) / g.beat % 1, 'Napauta tahtia');
  else if (g.phase === 'soi' && green) ring(x, y, clamp(since, 0, 1), g.k < 5 ? 'Napauta tahtia' : '');
  else if (after && !(done(g) && g.k >= g.presses.length)) { if (g.held) ring(x, y, 0.4, since > 0.7 ? 'Nosta: hengitys' : 'Säkeen loppu', '#9fd3ea'); else ring(x, y, clamp((g.t - g.endT) / (0.8 * g.beat), 0, 1), g.t - g.endT > 0.75 * g.beat ? 'Uusi säe' : 'Hengitys…', '#9fd3ea'); }
  // How loud: the light band is what this place of the hymn wants.
  const s = slider(), want = wanted(g), ok = Math.abs(g.vol - want) <= g.tol, yy = v => s.y + (1 - v) * s.h; round(s.x, s.y - 10, s.w, s.h + 20, 23, 'rgba(44,34,30,.75)');
  const a = yy(Math.min(1, want + g.tol)), b = yy(Math.max(0, want - g.tol)); round(s.x + 6, a, s.w - 12, b - a, 12, ok ? 'rgba(150,205,130,.75)' : 'rgba(243,200,109,.9)');
  disc(s.x + s.w / 2, yy(g.vol), 19, '#fffaf0', '#5d3a26'); cx.font = '18px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#5d3a26'; cx.fillText(g.vol < 0.36 ? '🔈' : g.vol < 0.68 ? '🔉' : '🔊', s.x + s.w / 2, yy(g.vol) + 1);
  text('Voima', s.x + s.w / 2 + 2, s.y - 24, 14); if (!ok && g.phase === 'soi') text(g.vol < want ? '▲' : '▼', s.x + s.w + 14, yy(want), 20, '#f3c86d');
}
function overMarch(g) {
  const beats = g.ending ? g.T.end : g.T.parts[g.part], y0 = ribbon(g, beats, g.endT !== null ? 3 : g.k, 1, null), { cx: x, cy: y } = beatSpot();
  if (g.phase === 'alku') ring(x, y, (g.clock || 0) / g.beat % 1, 'Napauta tahtia'); else if (g.endT === null && g.walked < 7) ring(x, y, clamp((g.t - g.tapT) / g.beat, 0, 1), '');
  const w = LAND ? 220 : W - 60, X = LAND ? W / 2 - 110 : 30, Y = y0 + 24, k = g.x / AISLE; round(X, Y - 5, w, 10, 5, 'rgba(44,34,30,.8)'); round(X, Y - 5, Math.max(10, w * k), 10, 5, '#e9b7b0'); cx.font = '22px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#fff'; cx.fillText('⛪', X + w, Y - 2); cx.fillText('👰', X + w * k, Y - 2);
}
// A singer's note against its line. In tune means the round head sits on the line, as on real sheet music, so the
// note is drawn by hand: a font's ♪ is centred by the whole sign and its head hangs below.
function staffNote(x, y, d, held, right) {
  round(x - 17, y - 44, 34, 72, 12, held ? 'rgba(44,34,30,.9)' : 'rgba(44,34,30,.6)'); round(x - 14, y - 1.5, 28, 3, 1.5, '#fff3cf');
  const h = y + d; cx.fillStyle = cx.strokeStyle = right ? '#bfe6a8' : '#ffb27a'; cx.lineWidth = 2; cx.lineCap = 'round';
  cx.beginPath(); cx.ellipse(x - 1, h, 6.5, 5, -0.35, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(x + 4.8, h - 1); cx.lineTo(x + 4.8, h - 19); cx.quadraticCurveTo(x + 6, h - 13, x + 11, h - 10); cx.stroke();
}
function overChoir(g) {
  if (g.phase === 'alku') { ring(beatSpot().cx, beatSpot().cy, (g.clock || 0) % 1, 'Aloita laulu napauttamalla'); return; }
  const top = SAFE().t + (LAND ? 14 : 70), x0 = LAND ? W * 0.25 : 20, w = LAND ? W * 0.5 : W - 40; round(x0, top, w, 12, 6, 'rgba(44,34,30,.8)'); round(x0, top, Math.max(12, w * progress(g)), 12, 6, '#f3c86d');
  G3D.heads.forEach(([u, v], i) => {
    const s = g.singers[i], held = g.hold === i, x = u * W, y = v * H - (LAND ? 34 : 44); if (s.snap && held) { staffNote(x, y, 0, true, true); return; }
    // The ear is quicker than the eye: the note over the head shows only after a while.
    if (!held && !(s.off && g.t - s.since > (learnt('vire') ? 2.6 : 0.8))) return;
    staffNote(x, y, -s.off / 160 * 21, held, Math.abs(s.off) < 1);
  });
  if (note <= 0 && !learnt('vire') && g.singers.some(s => s.off) && g.hold === null) text('Tartu laulajaan ja vedä nuotti viivalle', W / 2, H - (LAND ? 26 : 90), LAND ? 17 : 16);
}
function overlay(g, dt) {
  notes = notes.filter(q => (q.t += dt) < 1.4); for (const q of notes) { cx.globalAlpha = Math.min(1, (1.4 - q.t) * 1.4) * 0.85; cx.font = '700 ' + (15 + q.s * 7) + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.fillStyle = '#fff3cf'; cx.fillText(q.s < 0.5 ? '♪' : '♫', q.x + Math.sin(q.t * 3 + q.s * 9) * 7, q.y - q.t * 44); } cx.globalAlpha = 1;
  g.clock = (g.clock || 0) + dt; (g.kind === 'kuoro' ? overChoir : g.kind === 'haat' ? overMarch : overHymn)(g);
}

// ---- The main loop ----
let prev = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = clamp((now - prev) / 1000, 0, 0.1); prev = now; if (G3D.failed) show('vika', true);
  if (mode === 'play') { advance(now); if (game && !game.over) { if (note > 0 && (note -= dt) <= 0) show('viesti', false); if (hasSlider(game)) Sound.share(game.voice); hud(); } }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); if (!G3D.ready) return;
  G3D.draw(mode === 'menu' ? demo : game, dt, mode === 'menu', game && game.kind === 'kuoro' ? game.hold : null); if (mode === 'play') overlay(game, dt);
}
onResize(); showMenu(); requestAnimationFrame(frame);
