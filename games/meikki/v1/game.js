// The screens, the finger and the camera. Draws only when something changes (ask()).
const $ = id => document.getElementById(id);
const KEY = 'ai-pelit:meikki:';
const MAX_PHOTOS = 12; // with an ordinary unfinished face this keeps the game's save under 200 KB (siirto.js)
const VIEWS = { face: [0, 0, 400, 520], eyes: [72, 176, 256, 150], lips: [120, 318, 160, 112] };
const BLINK_EVERY = 4000;

const load = (name, empty) => { try { return JSON.parse(localStorage.getItem(KEY + name)) || empty; } catch (e) { return empty; } };
const store = (name, value) => { try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch (e) { return false; } };
const play = (name, vol) => AiPelitAanet.play(name, { vol });
AiPelitAanet.load(['valinta', 'onnistui', 'kamera', 'kupla']);

let face = null, tool = toolOf('puna'), both = true, photographed = false;
const picked = {}; // each tool's latest colour
let stroke = null, finger = null;
const cam = { x: 200, y: 260, s: 0 };
let view = 'face', open = [1, 1], gaze = [0, 0], joy = 0, blinkAt = 0, mirrorAt = 0;
const canvas = $('view'), ctx = canvas.getContext('2d');
const screenName = () => document.body.dataset.screen;

// --- drawing ---
let asked = false, last = 0;
function ask() { if (!asked) { asked = true; requestAnimationFrame(frame); } }

function camTarget() {
  const [x, y, w, h] = VIEWS[view], W = canvas.clientWidth, H = canvas.clientHeight;
  return { x: x + w / 2, y: y + h / 2, s: Math.min(W / w, H / h) };
}
const toFace = (x, y) => [(x - canvas.clientWidth / 2) / cam.s + cam.x, (y - canvas.clientHeight / 2) / cam.s + cam.y];

// Moves every value towards its goal; true while something still moves.
function settle(dt, now) {
  const goal = camTarget(), k = 1 - Math.exp(-dt / 90);
  let moving = false;
  const near = (from, to, tiny) => { if (Math.abs(to - from) < tiny) return to; moving = true; return from + (to - from) * k; };
  if (!cam.s) Object.assign(cam, goal);
  cam.x = near(cam.x, goal.x, 0.1); cam.y = near(cam.y, goal.y, 0.1); cam.s = near(cam.s, goal.s, 0.002);
  const mirror = screenName() === 'mirror', blinking = now - blinkAt < 130;
  joy = near(joy, mirror ? 1 : 0, 0.01);
  const at = finger && !mirror ? finger.at : null;
  open = open.map((o, i) => {
    const s = i ? 1 : -1, close = d => Math.hypot((d - MID - s * EYE_X) / 52, (at[1] - 250) / 46) < 1;
    const lidWork = !mirror && view === 'eyes' && tool.id !== 'ripsi'; // shadow and liner go on closed lids
    const shut = lidWork || at && tool.id !== 'ripsi' && (close(at[0]) || both && close(FACE_W - at[0]));
    return near(o, shut || blinking ? 0 : 1 - 0.18 * joy, 0.02);
  });
  const look = at ? [(at[0] - MID) / 160, (at[1] - EYE_Y) / 170].map(v => Math.max(-1, Math.min(1, v))) : [0, 0];
  gaze = gaze.map((g, i) => near(g, look[i], 0.02));
  return moving || blinking || mirror && now - mirrorAt < 5000;
}

const looks = () => ({ skin: Paint.skin.canvas, lips: Paint.lips.canvas, lashes: Paint.lashes, open, gaze, joy });

function frame(now) {
  asked = false;
  if (!face || !canvas.clientWidth) return;
  const moving = settle(Math.min(50, now - last), now); last = now;
  const W = canvas.clientWidth, H = canvas.clientHeight, d = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2); ctx.scale(cam.s, cam.s); ctx.translate(-cam.x, -cam.y);
  drawFace(ctx, face, looks());
  if (screenName() === 'mirror') twinkle(now - mirrorAt);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  if (screenName() === 'mirror') bulbs(W, H, now - mirrorAt);
  if (finger) brush(finger);
  if (moving) ask();
}
// Behind a picture what #stage's background is behind the game.
function wall(c, W, H) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#fbe4dd'); g.addColorStop(1, '#eeb3c0');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
// The glitter on the face sparkles for a moment when the mirror lights up.
function twinkle(t) {
  const fade = Math.max(0, 1 - t / 5000), all = Paint.glitter, skip = Math.max(1, Math.floor(all.length / 60));
  for (let i = 0; i < all.length; i += skip) {
    const size = 9 * fade * Math.max(0, Math.sin(t / 260 + i * 2.4)), [x, y] = all[i];
    if (size > 0.5) line(ctx, '#ffffff', 1.3, c => { c.moveTo(x - size, y); c.lineTo(x + size, y); c.moveTo(x, y - size); c.lineTo(x, y + size); });
  }
}
// The make-up mirror's lamps light one after another along both sides.
function bulbs(W, H, t) {
  const n = Math.max(4, Math.floor(H / 74));
  for (const x of [17, W - 17]) for (let i = 0; i < n; i++) {
    const y = H * (i + 0.5) / n, lit = t > i * 70;
    if (lit) glow(ctx, x, y, 42, '#fff0a8', 0.8);
    ctx.fillStyle = lit ? '#fffbe2' : '#d9a9a9'; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill();
  }
}
function brush(f) {
  const r = Math.max(5, tool.r * cam.s * 0.5), color = picked[tool.id] || '#ffffff';
  ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(0.7);
  ctx.fillStyle = '#8c3a5c'; ctx.beginPath(); ctx.roundRect(-5, -r * 1.6 - 120, 10, 104, 5); ctx.fill();
  ctx.fillStyle = '#e9c98a'; ctx.fillRect(-6, -r * 1.6 - 20, 12, 20);
  ctx.globalAlpha = 0.85; ctx.fillStyle = color; ctx.strokeStyle = '#4a1f3366'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-6, -r * 1.6); ctx.quadraticCurveTo(-r, -r * 0.6, 0, 0); ctx.quadraticCurveTo(r, -r * 0.6, 6, -r * 1.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// --- the finger ---
const spot = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
canvas.addEventListener('pointerdown', e => {
  if (finger || !cam.s || screenName() !== 'paint') return;
  const [x, y] = spot(e), at = toFace(x, y);
  canvas.setPointerCapture(e.pointerId);
  finger = { id: e.pointerId, x, y, at };
  // Closer up the same brush is finer on the face, but never more than half.
  const z = Math.max(0.5, Math.min(1, camTarget().s / cam.s));
  stroke = { t: tool.id, c: picked[tool.id] || '', m: both, z: Math.round(z * 100) / 100, p: at.map(v => Math.round(v * 2)) };
  Paint.point(stroke, 0); ask();
});
canvas.addEventListener('pointermove', e => {
  if (!finger || e.pointerId !== finger.id) return;
  for (const m of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) move(...spot(m));
  ask();
});
function move(x, y) {
  if (!cam.s) return; // the screen has just changed size: no scale before the next frame
  const at = toFace(x, y), p = stroke.p, n = p.length;
  finger.x = x; finger.y = y; finger.at = at;
  const dx = Math.round(at[0] * 2) - p[n - 2], dy = Math.round(at[1] * 2) - p[n - 1];
  if (Math.hypot(dx, dy) / 2 < Paint.step(stroke)) return;
  const parts = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAX_STEP), x0 = p[n - 2], y0 = p[n - 1];
  for (let i = 1; i <= parts; i++) { p.push(x0 + Math.round(dx * i / parts), y0 + Math.round(dy * i / parts)); Paint.point(stroke, p.length - 2); }
}
function lift(e) {
  if (!finger || e && e.pointerId !== finger.id) return;
  Paint.end(stroke); add(stroke); finger = stroke = null; ask();
}
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);

// A second finger on a button waits until the stroke is finished.
$('game').addEventListener('click', e => { if (finger) e.stopPropagation(); }, true);

function add(s) { Paint.strokes.push(s); Paint.settle(); changed(); }
function changed() { photographed = false; saveFace(); buttons(); }
function saveFace() {
  const from = Paint.strokes.map(s => s.t).lastIndexOf('pese') + 1;
  kept = { f: face.id, done: photographed, s: Paint.strokes.slice(from).map(s => ({ ...s, p: packPoints(s.p) })) };
  store('kesken', kept);
}
let kept = null; // the latest save, also when the phone's storage is full
const unfinished = () => { const k = kept || load('kesken', null); return k && k.s.length && FACES.some(f => f.id === k.f) ? k : null; };
const unpack = k => k.s.map(s => ({ ...s, p: unpackPoints(s.p) }));

// --- the make-up table ---
const ICONS = {
  pohja: '<rect x="9" y="12" width="14" height="17" rx="3" fill="var(--c)" stroke="#4a1f33"/><rect x="12" y="3" width="8" height="9" rx="2" fill="#4a1f33"/>',
  puna: '<circle cx="16" cy="17" r="12" fill="#4a1f33"/><circle cx="16" cy="17" r="9" fill="var(--c)"/><path d="M10 14a7 7 0 0 1 6-4" stroke="#fff9" stroke-width="2" fill="none"/>',
  luomi: '<rect x="3" y="9" width="26" height="15" rx="4" fill="#4a1f33"/><rect x="6" y="12" width="9" height="9" rx="2" fill="var(--c)"/><rect x="17" y="12" width="9" height="9" rx="2" fill="var(--c)" opacity=".6"/>',
  rajaus: '<path d="M26 3l3 3L13 22l-7 4 4-7z" fill="#e9c98a" stroke="#4a1f33"/><path d="M6 26l4-7 3 3z" fill="var(--c)"/><path d="M4 29q9-3 20 0" stroke="var(--c)" stroke-width="2.5" fill="none"/>',
  ripsi: '<path d="M4 19q12 12 24 0" stroke="#4a1f33" stroke-width="2.5" fill="none"/><path d="M6 17L3 9M12 13l-2-9M20 13l2-9M26 17l3-8M16 12V3" stroke="var(--c)" stroke-width="2.8" stroke-linecap="round"/>',
  huuli: '<rect x="9" y="17" width="14" height="12" rx="2" fill="#4a1f33"/><rect x="11" y="12" width="10" height="6" fill="#e9c98a"/><path d="M12 12V7l8-4v9z" fill="var(--c)"/>',
  kimalle: '<path d="M14 4l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM26 3l1 4 4 1-4 1-1 4-1-4-4-1 4-1z" fill="var(--c)" stroke="#4a1f3388"/>',
  maali: '<path d="M25 3l4 4-12 13-5-5z" fill="#e9c98a" stroke="#4a1f33"/><path d="M12 15l5 5c0 7-7 9-13 8 4-3 2-10 8-13z" fill="var(--c)" stroke="#4a1f33"/>',
  pyyhi: '<rect x="4" y="9" width="24" height="16" rx="7" fill="#fff" stroke="#4a1f33"/><path d="M10 14h.1M16 17h.1M22 14h.1M12 20h.1M20 21h.1" stroke="#d79aa6" stroke-width="3" stroke-linecap="round"/>',
  kumoa: '<path d="M8 12h12a6 6 0 0 1 0 13H11M13 6l-6 6 6 6" stroke="#4a1f33" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};
function button(parent, cls, html, tap) {
  const b = document.createElement('button'); b.className = cls; b.innerHTML = html; b.onclick = tap; parent.append(b); return b;
}
const toolButton = (id, name, tap) => { const b = button($('tools'), 'tool', `<svg viewBox="0 0 32 32">${ICONS[id]}</svg>${name}`, tap); b.dataset.tool = id; return b; };
for (const t of TOOLS) { picked[t.id] = t.colors[0]; toolButton(t.id, t.name, () => { tool = t; view = t.view; play('valinta', 0.3); buttons(); ask(); }); }
const undoButton = toolButton('kumoa', 'Kumoa', () => { if (Paint.undo()) changed(); ask(); });

function buttons() {
  for (const b of $('tools').children) { b.classList.toggle('on', b.dataset.tool === tool.id); b.style.setProperty('--c', picked[b.dataset.tool]); }
  undoButton.disabled = !Paint.strokes.length;
  $('sides').classList.toggle('on', both);
  $('whole').style.display = view === 'face' ? 'none' : '';
  $('colors').replaceChildren();
  for (const c of tool.colors) button($('colors'), c === picked[tool.id] ? 'on' : '', `<i style="background:${c}"></i>`, () => { picked[tool.id] = c; play('valinta', 0.25); buttons(); }).dataset.color = c;
  if (tool.id === 'pyyhi') {
    const b = button($('colors'), 'pill', 'Pese koko naama', () => { const s = { t: 'pese' }; Paint.stroke(s); add(s); play('kupla', 0.5); ask(); });
    b.disabled = Paint.bare;
  }
}
$('sides').onclick = () => { both = !both; buttons(); };
$('whole').onclick = () => { view = 'face'; buttons(); ask(); };

// --- the screens ---
function show(name) { document.body.dataset.screen = name; if (name === 'menu') menu(); if (name === 'gallery') gallery(); ask(); }

// Without strokes the face goes on as the menu has it painted.
function begin(f, strokes, done) {
  // Blush first: it shows at once. The foundation starts from the shade nearest the skin.
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), far = c => Math.hypot(...rgb(c).map((v, i) => v - rgb(f.skin)[i]));
  picked.pohja = TOOLS[0].colors.reduce((a, b) => far(b) < far(a) ? b : a);
  face = f; tool = toolOf('puna'); view = 'face'; cam.s = 0; joy = 0; photographed = done;
  if (strokes) Paint.start(f, strokes);
  buttons(); show('paint');
}
function portrait(c, f, width) {
  c.width = width; c.height = width * FACE_H / FACE_W;
  const x = c.getContext('2d'); wall(x, c.width, c.height); x.scale(width / FACE_W, width / FACE_W);
  return x;
}
function menu() {
  const k = unfinished();
  $('faces').replaceChildren();
  // The unfinished face last: its make-up stays in Paint, ready to go on.
  const isMine = f => !!k && k.f === f.id;
  for (const f of [...FACES].sort((a, b) => isMine(a) - isMine(b))) {
    const mine = isMine(f);
    const b = button($('faces'), 'card', `<canvas></canvas><span>${f.name}</span>${mine ? '<b>Jatka</b>' : ''}`, () => {
      play('valinta', 0.3);
      if (mine) return begin(f, null, k.done);
      if (k && !k.done) return confirm(`${FACES.find(o => o.id === k.f).name} on vielä kesken eikä kuvaa ole otettu. Aloitetaanko silti uudet kasvot?`, 'Aloita uudet', () => begin(f, [], false));
      begin(f, [], false);
    });
    b.dataset.face = f.id;
    b.style.order = FACES.indexOf(f);
    Paint.start(f, mine ? unpack(k) : []);
    drawFace(portrait(b.firstChild, f, 300), f, { ...looks(), open: [1, 1], gaze: [0, 0], joy: 0.4 });
  }
  $('openGallery').textContent = `Galleria (${load('kuvat', []).length})`;
}
$('openGallery').onclick = () => show('gallery');
$('closeGallery').onclick = () => show('menu');

$('done').onclick = () => { view = 'face'; mirrorAt = performance.now(); play('onnistui', 0.3); show('mirror'); photoButton(); };
$('more').onclick = () => { view = tool.view; show('paint'); buttons(); };
$('other').onclick = () => show('menu');

function photoButton() { $('photo').textContent = photographed ? 'Katso galleriaa' : 'Ota kuva'; }
$('photo').onclick = () => {
  if (photographed) return show('gallery');
  const photos = load('kuvat', []);
  if (photos.length >= MAX_PHOTOS) return confirm(`Galleria on täynnä: ${MAX_PHOTOS} kuvaa. Poista sieltä ensin joku kuva.`, 'Avaa galleria', () => show('gallery'));
  const c = document.createElement('canvas');
  drawFace(portrait(c, face, 270), face, { ...looks(), open: [0.85, 0.85], gaze: [0, 0], joy: 1 });
  const src = c.toDataURL('image/jpeg', 0.45);
  if (!store('kuvat', [src, ...photos])) return confirm('Kuva ei mahtunut puhelimen muistiin. Poista galleriasta joku kuva.', 'Avaa galleria', () => show('gallery'));
  photographed = true; saveFace(); photoButton(); play('kamera', 0.5);
  $('flash').classList.remove('go'); void $('flash').offsetWidth; $('flash').classList.add('go');
  fly(src);
};
// The new picture drops into the gallery's button.
function fly(src) {
  const from = canvas.getBoundingClientRect(), to = $('photo').getBoundingClientRect(), img = $('fly');
  const w = Math.min(from.width, from.height * 0.77) * 0.7;
  img.src = src; Object.assign(img.style, { display: 'block', width: w + 'px', left: from.left + (from.width - w) / 2 + 'px', top: from.top + from.height * 0.1 + 'px' });
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height * 0.1 + w * 0.65);
  img.animate([{ transform: 'rotate(-3deg)' }, { transform: 'rotate(-3deg)', offset: 0.45 }, { transform: `translate(${dx}px,${dy}px) scale(.08)` }], { duration: 1300, easing: 'ease-in' }).onfinish = () => { img.style.display = 'none'; };
}

function gallery() {
  const photos = load('kuvat', []);
  $('count').textContent = photos.length ? `${photos.length}/${MAX_PHOTOS} kuvaa` : 'Täällä ei ole vielä kuvia. Meikkaa jonkun kasvot ja ota kuva!';
  $('photos').replaceChildren();
  photos.forEach((src, i) => {
    const b = button($('photos'), '', '<img alt="Kuva valmiista meikistä">', () => {
      $('big').firstChild.src = src; $('big').classList.add('on');
      $('drop').onclick = () => confirm('Poistetaanko tämä kuva?', 'Poista', () => {
        photos.splice(i, 1); store('kuvat', photos); $('big').classList.remove('on'); gallery();
        // The newest picture was the unfinished face's only one: it may be pictured again.
        const k = kept || load('kesken', null);
        if (i === 0 && k) { kept = { ...k, done: false }; store('kesken', kept); }
      });
    });
    b.firstChild.src = src;
  });
}
$('closeBig').onclick = () => $('big').classList.remove('on');

function confirm(text, yes, then) {
  $('ask').querySelector('p').textContent = text; $('yes').textContent = yes; $('ask').classList.add('on');
  $('yes').onclick = () => { $('ask').classList.remove('on'); then(); };
}
$('no').onclick = () => $('ask').classList.remove('on');

canvas.addEventListener('contextrestored', ask);
new ResizeObserver(() => { cam.s = 0; ask(); }).observe(canvas);
setInterval(() => { if (document.hidden || finger || !['paint', 'mirror'].includes(screenName())) return; blinkAt = performance.now(); ask(); }, BLINK_EVERY);
show('menu');
