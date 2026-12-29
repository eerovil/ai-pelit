// Fingers, tools and buttons.
'use strict';
const $ = (id) => document.getElementById(id);
const WIDTHS = [2.5, 6, 14, Geo.THICK]; // px on the screen
const ADMIN = 'ai-pelit:_yllapito:avain'; // the key public/yllapito/ keeps on the admin's phone
let tool = store.get('piirrin') === 'pensseli' ? 'pensseli' : 'kyna'; // pensseli: a brush that draws at its tip
let drawer = tool; // the one of the two used last
let colour = store.get('vari') ?? 0, width = store.get('paksuus') ?? 1;
const undo = []; // keys of this visit's own strokes, newest last

// ---- Messages
let sayTimer = 0, hint = ''; // the hint shows once the sheet is there
function say(text, stay) {
  clearTimeout(sayTimer);
  $('viesti').textContent = text;
  $('viesti').hidden = !text;
  if (text && !stay) sayTimer = setTimeout(() => { $('viesti').hidden = true; }, 4000);
}
function showPeople() {
  $('vaki').hidden = here < 2;
  $('vaki').textContent = '👥 ' + here;
}
function zoomText() {
  const deep = (cam.l + Math.log2(cam.s / least)) * Math.log10(2);
  if (deep < 1) return Math.max(1, 10 ** deep).toFixed(1).replace('.', ',').replace(',0', '') + '×';
  if (deep < 6) return Math.round(10 ** deep).toLocaleString('fi-FI') + '×';
  const power = Math.floor(deep), n = Math.min(9, Math.floor(10 ** (deep - power)));
  return n + '·10' + [...String(power)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('') + '×';
}
let lookTimer = 0, zoomShown = '';
function moved() { // the view changed
  dirty = true;
  tellEye();
  const t = zoomText();
  if (t !== zoomShown) $('zoom').textContent = zoomShown = t;
  if (!lookTimer) lookTimer = setTimeout(() => { lookTimer = 0; look(); saveView(); }, 150);
}
function saveView() {
  store.set('paikka', { p: Geo.path(cam.l, cam.x, cam.y), fx: cam.fx, fy: cam.fy, s: cam.s });
}
function loadView() {
  const v = store.get('paikka');
  if (!v || !Geo.isPath(v.p) || v.p.length > Geo.DEEP || ![v.fx, v.fy, v.s].every(Number.isFinite)) return;
  cam = Geo.settle({ ...Geo.cell(v.p), fx: v.fx, fy: v.fy, s: Math.min(2 * Geo.SCALE - 1, Math.max(1, v.s)) });
  if (!cam.l && cam.s < least) cam.s = least;
}

// ---- Drawing. The stroke's points are in the widths of the cell the view was in when it began.
function onPaper(x, y) {
  const [a, b, c, d] = Geo.edges(cam, 1e6);
  return x >= a && x <= c && y >= b && y <= d;
}
function begin(x, y) {
  const cell = { l: cam.l, x: cam.x, y: cam.y };
  mine = { k: newKey(), cell, p: Geo.path(cam.l, cam.x, cam.y), c: colour, w: WIDTHS[width] / cam.s * UNIT, z: cam.l, y: cam.l,
    raw: [], pts: [], told: 0, toldAt: 0, at: performance.now() };
  extend(x, y);
}
function extend(x, y) {
  const m = mine, r = m.raw, a = x / cam.s + cam.fx, b = y / cam.s + cam.fy, n = r.length, was = m.pts.length;
  if (n && Math.hypot(a - r[n - 2], b - r[n - 1]) * cam.s < 1.5) return;
  r.push(a, b);
  if (n < 4) { if (!n) put(a, b); } else {
    // A fast finger leaves long gaps: a curve from the middle of one gap to the middle of the next.
    const [x0, y0, x1, y1] = r.slice(n - 4), ax = (x0 + x1) / 2, ay = (y0 + y1) / 2, bx = (x1 + a) / 2, by = (y1 + b) / 2;
    const steps = Math.max(1, Math.min(16, Math.round(Math.hypot(bx - ax, by - ay) * cam.s / 5)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      put(u * u * ax + 2 * u * t * x1 + t * t * bx, u * u * ay + 2 * u * t * y1 + t * t * by);
    }
  }
  raise(was);
  share();
  dirty = true;
  if (m.pts.length > 2 * Geo.POINTS - 40) { finish(); begin(x, y); } // a very long line goes on as a new one
}
const put = (a, b) => mine.pts.push(a * UNIT, b * UNIT);

// A stroke covers what its drawer can see: it rises to the layer of the strokes it touches, but at
// most RAISE, so a drawing made much deeper stays on top. Looks along the line itself from the point
// before `was`, a brush's width at a time: a fast finger's touches are far apart.
function raise(was) {
  const m = mine, r = m.w / UNIT * cam.s / 2, way = [];
  for (let i = Math.max(0, was - 2); i < m.pts.length; i += 2) {
    const x = (m.pts[i] / UNIT - cam.fx) * cam.s, y = (m.pts[i + 1] / UNIT - cam.fy) * cam.s, [a, b] = way.at(-1) || [x, y];
    const n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / (2 * r)));
    for (let j = 1; j <= n; j++) way.push([a + (x - a) * j / n, b + (y - b) * j / n]);
  }
  for (const s of order) {
    if (s.y <= m.y || s.z > m.z + Geo.RAISE) continue;
    const t = spot(s, cam);
    if (t.inside || Math.max(s.x1 - s.x0, s.y1 - s.y0) * t.k < 24) continue;
    if (way.some(([x, y]) => near(s, t, x, y, r))) m.y = Math.min(m.z + Geo.RAISE, s.y);
  }
}
function near(s, t, x, y, r) {
  if (t.inside) return Geo.away(s.pts, t.x, t.y) < (s.w / 2) ** 2;
  const a = (x - t.x) / t.k, b = (y - t.y) / t.k, far = r / t.k;
  if (a < s.x0 - far || a > s.x1 + far || b < s.y0 - far || b > s.y1 + far) return false;
  return Geo.away(s.pts, a, b) < (s.w / 2 + far) ** 2;
}
function share() { // others see the stroke as it grows
  const m = mine, now = performance.now();
  if (!online || here < 2 || now - m.toldAt < 140) return;
  const a = m.pts.slice(m.told, m.told + 400).map(Math.round);
  if (!a.length) return;
  m.toldAt = now;
  m.told += a.length;
  post({ t: 'live', k: m.k, p: m.p, c: m.c, w: Math.round(m.w), a });
}
function finish() {
  const m = mine;
  if (!m) return;
  const was = m.pts.length;
  m.pts.push(...m.raw.slice(-2).map((n) => n * UNIT));
  raise(was);
  mine = null;
  dirty = true;
  const h = Geo.home(m.cell, m.pts.map((n) => n / UNIT), m.w / UNIT);
  const s = { k: m.k, p: h.p, z: m.z, y: m.y, c: m.c, w: h.w, d: Geo.pack(h.pts) };
  if (Geo.valid(s)) { addMine(s); undo.push(idOf(s)); }
  buttons();
}
function cancel() {
  if (mine && mine.told) post({ t: 'live', k: mine.k, x: 1 });
  mine = null;
  dirty = true;
}

// ---- The brush: the finger holds its handle and the line comes at the tip, in sight above the finger.
const TIP = 64; // px from the finger up to the tip; straight up, so both side edges can be reached
const drawing = () => tool === 'kyna' || tool === 'pensseli';
const nib = (p) => (tool === 'pensseli' ? { x: p.x, y: p.y - TIP } : p); // where the line comes for a finger
let brushTimer = 0;
function showBrush(p, stay) { // at the finger p; without `stay` it fades out a moment later
  const b = $('sivellin'), t = nib(p);
  clearTimeout(brushTimer);
  b.style.transform = `translate(${t.x + W / 2}px, ${t.y + H / 2}px)`;
  b.lastElementChild.style.fill = PALETTE[colour];
  for (const part of ['.holkki', '.harjas']) b.querySelector(part).setAttribute('transform', `scale(${Math.max(8, WIDTHS[width]) / 13} 1)`);
  b.classList.add('on');
  if (!stay) brushTimer = setTimeout(hideBrush, 900);
}
function hideBrush() { clearTimeout(brushTimer); $('sivellin').classList.remove('on'); }

// The topmost stroke under a finger that `ok` accepts, of about the view's own size or smaller.
function topmost(x, y, r, ok) {
  for (let i = order.length - 1; i >= 0; i--) {
    const s = order[i];
    if (!ok(s)) continue;
    const t = spot(s, cam);
    if (!t.inside && Math.max(s.x1 - s.x0, s.y1 - s.y0) * t.k < 3) continue;
    if (near(s, t, x, y, r)) return s;
  }
  return null;
}
function erase(x, y, from = { x, y }) {
  // A fast finger leaves long gaps: every 8 px of the way is wiped.
  const steps = Math.ceil(Math.hypot(x - from.x, y - from.y) / 8);
  for (let i = 1; i < steps; i++) wipe(from.x + (x - from.x) * i / steps, from.y + (y - from.y) * i / steps);
  wipe(x, y);
}
function wipe(x, y) {
  // Not an own stroke so large that it only looks like the background here.
  const s = topmost(x, y, 9, (o) => o.o === me && o.z >= cam.l - 3);
  if (s) removeMine(s);
}

// ---- Fingers
const fingers = new Map(); // id -> {x, y} from the middle of the screen
let moving = false; // two fingers are, or were, down: nothing is drawn until all are up
let tap = null; // where a single finger came down
const at = (e) => ({ x: e.clientX - W / 2, y: e.clientY - H / 2 });

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a test's own event */ }
  fly = false;
  closeMenu();
  const p = at(e);
  fingers.set(e.pointerId, p);
  if (fingers.size > 1) {
    // The first finger of a pinch leaves no mark; a line already well under way stays.
    if (mine && performance.now() - mine.at < 400) cancel(); else finish();
    moving = true;
    hideBrush();
    tap = null;
    return;
  }
  if (e.button === 1 || e.button === 2) moving = true;
  if (moving) return;
  tap = { ...p, far: 0 };
  if (tool === 'pensseli') showBrush(p, true);
  if ((drawing() || tool === 'kumi') && !ready()) return say(why || 'Ei yhteyttä. Yhdistetään…', true);
  const n = nib(p);
  if (drawing()) { if (onPaper(n.x, n.y)) begin(n.x, n.y); } else if (tool === 'kumi') erase(p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  const old = fingers.get(e.pointerId);
  if (!old) return;
  if (moving || tool === 'kasi' || tool === 'poisto') {
    const p = at(e), before = [...fingers.values()].slice(0, 2);
    fingers.set(e.pointerId, p);
    const after = [...fingers.values()].slice(0, 2);
    if (tap) tap.far = Math.max(tap.far, Math.hypot(p.x - tap.x, p.y - tap.y));
    if (tap && tap.far < 8) return;
    if (before.length < 2) Geo.pan(cam, p.x - old.x, p.y - old.y);
    else {
      const mid = (f) => [(f[0].x + f[1].x) / 2, (f[0].y + f[1].y) / 2], wide = (f) => Math.max(20, Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y));
      const [ax, ay] = mid(before), [bx, by] = mid(after);
      Geo.pan(cam, bx - ax, by - ay);
      Geo.zoom(cam, wide(after) / wide(before), bx, by, least);
    }
    return moved();
  }
  for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const p = nib(at(q));
    if (tool === 'kumi') { if (ready()) erase(p.x, p.y, fingers.get(e.pointerId)); fingers.set(e.pointerId, p); } else if (!onPaper(p.x, p.y)) finish(); // off the edge the line ends
    else if (mine) extend(p.x, p.y);
    else if (ready()) begin(p.x, p.y);
  }
  fingers.set(e.pointerId, at(e));
  if (tool === 'pensseli') showBrush(at(e), true);
});
function up(e) {
  const p = fingers.get(e.pointerId);
  if (!fingers.delete(e.pointerId)) return;
  if (mine) finish();
  if (tool === 'pensseli' && !moving) showBrush(p);
  if (tap && tap.far < 8 && !moving && tool === 'poisto') askRemoval(topmost(tap.x, tap.y, 6, () => true));
  if (!fingers.size) { moving = false; tap = null; }
}
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mine) return;
  fly = false;
  const p = at(e);
  Geo.zoom(cam, 2 ** (-e.deltaY / 300), p.x, p.y, least);
  moved();
}, { passive: false });

// ---- Buttons
const TOOLS = ['kyna', 'pensseli', 'kumi', 'kasi', 'poisto'];
function buttons() {
  for (const id of TOOLS) $(id).classList.toggle('on', tool === id);
  $('vari').firstElementChild.style.background = PALETTE[colour];
  const d = Math.max(5, WIDTHS[width] * 0.85) + 'px';
  Object.assign($('paksuus').firstElementChild.style, { width: d, height: d });
  $('kumoa').disabled = !undo.length;
}
function closeMenu() { $('valikko').hidden = true; }
function openMenu(kind, list) {
  const box = $('valikko');
  if (!box.hidden && box.className === kind) return closeMenu();
  box.className = kind;
  box.replaceChildren(...list);
  box.hidden = false;
}
function choice(label, on, pick) {
  const b = document.createElement('button');
  b.setAttribute('aria-label', label);
  b.classList.toggle('on', on);
  b.onclick = () => { pick(); closeMenu(); buttons(); };
  return b;
}
const NAMES = ['Musta', 'Valkoinen', 'Harmaa', 'Ruskea', 'Punainen', 'Oranssi', 'Keltainen', 'Vihreä', 'Vaaleansininen', 'Sininen', 'Violetti', 'Vaaleanpunainen'];
$('vari').onclick = () => openMenu('varit', PALETTE.map((c, i) => {
  const b = choice(NAMES[i], i === colour, () => { store.set('vari', colour = i); take(drawer); });
  b.style.background = c;
  return b;
}));
$('paksuus').onclick = () => openMenu('paksuudet', WIDTHS.map((w, i) => {
  const b = choice('Paksuus ' + (i + 1), i === width, () => { store.set('paksuus', width = i); take(drawer); }), dot = document.createElement('i');
  dot.style.width = dot.style.height = Math.max(5, w) + 'px';
  b.append(dot);
  return b;
}));
function take(id) {
  tool = id;
  hideBrush();
  if (drawing()) store.set('piirrin', drawer = id);
  if (id === 'pensseli') showBrush({ x: 0, y: TIP }, true); // in the middle, until a finger takes it
}
for (const id of TOOLS) $(id).onclick = () => {
  take(id);
  closeMenu();
  buttons();
  if (id === 'pensseli' && !store.get('pensseliNahty')) { say('Pidä sormea varrella: viiva tulee pensselin kärkeen.'); store.set('pensseliNahty', 1); }
};
$('kumoa').onclick = () => {
  while (ready() && undo.length) {
    const s = strokes.get(undo.pop());
    if (s) { removeMine(s); break; }
  }
  buttons();
};
function zoomBy(f) {
  if (fingers.size) return; // the view stays put under a line being drawn
  let left = 12;
  fly = false;
  (function step() {
    Geo.zoom(cam, f ** (1 / 12), 0, 0, least);
    moved();
    if (--left && !fly && !fingers.size) requestAnimationFrame(step);
  })();
}
$('lahemmas').onclick = () => zoomBy(4);
$('kauemmas').onclick = () => zoomBy(1 / 4);
$('koko').onclick = () => { fly = !fingers.size; };

// ---- The site's owner removes strokes with the admin key kept on their phone.
const adminKey = () => { try { return localStorage.getItem(ADMIN); } catch (e) { return null; } };
function askRemoval(s) {
  if (!s) return closeMenu();
  const button = (text, cls, run) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.className = cls;
    b.onclick = run;
    return b;
  };
  let sure = false;
  $('valikko').hidden = true;
  openMenu('poistot', [
    button('Poista tämä viiva', '', () => { closeMenu(); admin({ op: 'one', p: s.p, k: s.k, o: s.o }); }),
    button('Poista kaikki tämän piirtäjän viivat', 'vaara', (e) => {
      if (!sure) { sure = true; e.currentTarget.textContent = 'Varmasti kaikki? Näitä ei saa takaisin.'; return; }
      closeMenu();
      admin({ op: 'all', o: s.o });
    }),
    button('Peruuta', '', closeMenu),
  ]);
}
async function admin(m) {
  let n = 0;
  try {
    for (;;) {
      const r = await fetch('/api/admin/paperi', { method: 'POST', body: JSON.stringify(m), headers: { 'content-type': 'application/json', 'x-admin-key': adminKey() || '' } });
      if (r.status === 403) return say('Ylläpidon avain ei kelpaa.');
      if (!r.ok) throw new Error(r.status);
      const got = await r.json();
      n += got.n;
      if (!got.more) return say('Poistettu ' + n + (n === 1 ? ' viiva.' : ' viivaa.'));
    }
  } catch (e) { say('Poisto ei onnistunut. Yritä uudelleen.'); }
}

// ---- Start
addEventListener('resize', () => { fit(); moved(); });
addEventListener('pagehide', saveView);
fit();
cam = Geo.view(least);
loadView();
$('poisto').hidden = !adminKey();
for (const m of queue) if (m.t === 'add') { levels.add(m.s.p.length); insert(dress({ ...m.s, i: Date.now() * 1000 + strokes.size, o: me, wait: true, tried: true })); }
if (!store.get('nahty')) {
  hint = 'Piirrä! Zoomaa kahdella sormella ja piirrä vielä pienemmällä.';
  store.set('nahty', 1);
}
if (tool === 'pensseli') take(tool);
buttons();
moved();
setTimeout(() => { if (!online && $('viesti').hidden) say('Yhdistetään…', true); }, 1200);
connect();
requestAnimationFrame(frame);
