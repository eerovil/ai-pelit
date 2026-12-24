// The loop, the touches, the way from scene to scene, and the menu.
'use strict';
const SCENES = [sofa, room, table, fridge, pantry, hole, yard, sling, stop, ride, bakery, roof, beach, fishing, wreck, dive, belly, island,
  frozenShore, sledge, cave, snowfight, sauna, fell,
  launch, flight, moon, choir, lab, bridge,
  gate, tower, armoury, darkHall, witch, throne,
  fair, cups, mirrors, rope, circus, ferris];
const CHAPTERS = ['Koti', 'Ulkona', 'Meri', 'Talvi', 'Avaruus', 'Linna', 'Tivoli'], PART = 6; // six scenes in each
const $ = id => document.getElementById(id);
const canvas = $('kuva'), back = $('tausta'), ctx = canvas.getContext('2d'), bctx = back.getContext('2d');
const gagKey = (sc, id) => sc.id + ':' + id;
const found = sc => Object.keys(sc.gag).filter(id => save.gagit[gagKey(sc, id)]).length;
const allGags = () => SCENES.reduce((n, sc) => n + Object.keys(sc.gag).length, 0);
const allFound = () => SCENES.reduce((n, sc) => n + found(sc), 0);
const script = gen => ({ gen, w: null, t: 0, done: false });

// ---- Scenes and gags
function setScene(i) {
  if (G.hum) G.hum.stop(); // left in the middle of the vacuum's gag
  G.hum = null;
  bits.length = 0;
  Object.assign(G, { i, sc: SCENES[i], P: SCENES[i].setup(), N: newHero(), M: newMouse(), act: null, idle: 0, shake: 0 });
  G.M.show = false;
  paintBack();
}
function goScene(i) {
  setScene(i); G.mode = 'peli'; G.iris = 0;
  G.M.show = G.sc !== fridge; G.M.x = view.R + 400; // off the stage until a scene brings it in
  G.act = script((function* () { const opens = G.sc.start(G.P, G.N, G.M), first = opens.next(); yield tw(0.5, k => { G.iris = k; }); if (!first.done) yield first.value; yield* opens; /* the cast is in its place before the circle opens */ rest(G.N); })());
}
function playGag(id) {
  const sc = G.sc, i = G.i;
  G.idle = 0;
  save.gagit[gagKey(sc, id)] = 1; writeSave();
  G.act = script((function* () {
    const over = yield* sc.gag[id].call(sc, G.P, G.N, G.M);
    if (!over) { const f = G.N.fat; rest(G.N); G.N.fat = f; if (sc.pal) yield* home(G.M, sc.pal); return; }
    save.nyt = i < LAST ? i + 1 : 0; save.auki = Math.max(save.auki, Math.min(i + 1, LAST)); writeSave(); // earned: saved at once
    yield tw(0.55, k => { G.iris = 1 - k; });
    yield 0.25;
    if (i < LAST) G.next = i + 1; else G.next = 'loppu';
  })());
}
function* home(m, x) { // the friend goes back to its place
  Object.assign(m, { y: ground(), rot: 0, sx: 1, sy: 1, arm: 0, hold: null, talk: 0, mouth: 0, mood: 'virne' });
  if (Math.abs(m.x - x) > 1) yield walk(m, x, 260);
  m.dir = -1;
}
let pokes = 0;
function* poke(n) {
  switch (pokes++ % 3) {
    case 0: snd('pop', 0.4); n.mood = 'ilo'; babble(330, 5, 0.6); yield shiver(n, 3, 0.6); break;
    case 1: snd('boing', 0.35); yield to(n, { hatY: 34, hatRot: 0.4 }, 0.18, ease.out); yield to(n, { hatY: 0, hatRot: 0 }, 0.2, ease.in); yield* say(n, 0.5, 'viha'); break;
    default: n.puff = 1.4; snd('pop', 0.5, 0.8); emit('poly', ...chest(n), 6); yield to(n, { puff: 0 }, 0.5); n.mood = 'tylsa'; yield 0.5;
  }
  rest(n);
}

// ---- Time
function step(dt) {
  G.t += dt; boil = Math.floor(G.t * 8);
  const n = G.N;
  if (G.sc.arcade && G.mode === 'peli') G.sc.tick(G.P, n, G.M, dt);
  if (G.P.tug && G.P.tug.n) G.P.tug.k = Math.max(0, G.P.tug.k - TUG.back * dt);
  if (G.act) { const a = G.act; runScript(a, dt); if (a.done && G.act === a) G.act = null; } else if (!G.sc.arcade || !G.P.go) { // breathing
    const k = Math.sin(G.t * 3.2) * 0.022; n.sx = 1 - k; n.sy = 1 + k;
  }
  n.blink = G.t % 3.4 < 0.12 ? 1 : 0;
  G.idle += dt; G.shake = Math.max(0, G.shake - dt);
  stepBits(dt);
  if (G.next !== undefined) { const to_ = G.next; G.next = undefined; if (to_ === 'loppu') showEnd(); else goScene(to_); }
}

// ---- Drawing
function setCtx(c) { g = c; g.setTransform(view.dpr * view.s, 0, 0, view.dpr * view.s, view.dpr * view.ox, view.dpr * view.oy); }
function paintBack() { if (!view.w) return; const b = boil; boil = 0; setCtx(bctx); g.clearRect(view.L, view.T, view.R - view.L, view.B - view.T); G.sc.bg(); boil = b; }
function draw() {
  setCtx(ctx); g.clearRect(view.L - 1, view.T - 1, view.R - view.L + 2, view.B - view.T + 2);
  const { P, N, M, sc } = G;
  const s = G.shake > 0 ? G.shake * 22 : 0; g.save(); if (s) g.translate(wob(1, s), wob(2, s));
  const props = G.mode !== 'valikko'; // the menu shows only the cast
  if (props) sc.draw(P, N, M);
  if (P.car) { drawMouse(M); drawHero(N); } else { drawHero(N); drawMouse(M); }
  if (P.hatFly) at(P.hatFly.x, P.hatFly.y, drawHat, P.hatFly.rot);
  if (props && sc.over) sc.over(P, N, M);
  drawBits();
  if (G.mode === 'peli' && !G.act && !sc.arcade && G.idle > (allFound() ? 9 : 2)) drawHint(P);
  g.restore();
  if (G.iris < 1) { // the cartoon circle closes on the hero
    const x = clamp(N.show ? N.x : 180, 40, 320), r = G.iris * G.iris * Math.hypot(view.R - view.L, view.B - view.T);
    g.fillStyle = INK; g.beginPath(); g.rect(view.L - 2, view.T - 2, view.R - view.L + 4, view.B - view.T + 4); g.closePath(); g.moveTo(x + r, FLOOR - 50); g.arc(x, FLOOR - 50, r, 0, Math.PI * 2); g.fill('evenodd');
  }
}
function drawHint(P) { // after a quiet while: a ring on what takes the story on
  const hots = G.sc.hot(P), h = hots.find(q => q.id === G.sc.next(P)) || hots[0], k = (G.t * 0.8) % 1;
  g.globalAlpha = 1 - k; g.beginPath(); g.arc(h.x, h.y, h.r * (0.6 + k * 0.6), 0, 7); ink(5, '#fff'); g.stroke(); g.globalAlpha = 1;
}

// ---- Touches
function stagePoint(e) { const b = canvas.getBoundingClientRect(); return [((e.clientX - b.left) * view.w / b.width - view.ox) / view.s, ((e.clientY - b.top) * view.h / b.height - view.oy) / view.s]; }
let finger = null;
function press(x, y) {
  G.idle = 0;
  const { P, N, sc } = G;
  if (P.tug) { P.tug.k += TUG.tap; P.tug.n++; snd('narina', 0.12, 1 + P.tug.k); return; }
  if (sc.arcade) { if (!P.done && !(G.act && !P.go)) sc.press(P, N, x, y); return; }
  if (G.act) return;
  const near = sc.hot(P).map(h => ({ h, d: Math.hypot(x - h.x, y - h.y) - h.r })).filter(q => q.d < 12).sort((a, b) => a.d - b.d)[0];
  if (Math.hypot(x - N.x, y - (N.y - 48)) < 44 && !(near && near.d < 0)) { G.act = script(poke(N)); return; }
  if (!near) { N.look = [clamp((x - N.x) / 90, -1, 1) * N.dir, clamp((y - N.y + 55) / 90, -1, 1)]; emit('poly', x, y, 3, { v: 40, d: 0.4 }); snd('kupla', 0.25); return; }
  if (near.h.nope) G.act = script((function* () { yield* NOPE[near.h.nope](N, near.h.at); rest(N); })()); else playGag(near.h.id);
}
canvas.addEventListener('pointerdown', e => {
  wakeVoice();
  if (G.mode !== 'peli' || finger !== null) return;
  finger = e.pointerId; try { canvas.setPointerCapture(finger); } catch (err) { /* the touch is already over */ }
  press(...stagePoint(e));
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === finger && G.sc.drag) { G.idle = 0; G.sc.drag(G.P, G.N, ...stagePoint(e)); } });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, e => { if (e.pointerId === finger) { finger = null; if (G.sc.release) G.sc.release(G.P); } });

// ---- Menu and end
let chapter = 0;
function showMenu() {
  setScene(save.nyt); G.mode = 'valikko'; G.iris = 1; G.N.x = 120; G.M.show = true; G.M.x = 262; G.M.hold = bun(1); G.M.arm = 0.8;
  if (G.sc === pantry) G.M.y = FLOOR;
  $('valikko').hidden = false; $('loppu').hidden = true; $('valikkoon').hidden = true;
  $('pelaa').textContent = save.nyt ? 'Jatka' : 'Pelaa';
  showChapter(Math.floor(save.nyt / PART));
}
function showChapter(c) {
  chapter = c; $('lukunimi').textContent = `${c + 1}. ${CHAPTERS[c]}`; $('edellinen').disabled = c === 0; $('seuraava').disabled = c === CHAPTERS.length - 1;
  $('kohtaukset').replaceChildren(...SCENES.slice(c * PART, (c + 1) * PART).map((sc, k) => {
    const i = c * PART + k;
    const b = document.createElement('button'), s = document.createElement('small'), total = Object.keys(sc.gag).length;
    b.type = 'button'; b.disabled = i > save.auki; b.className = i === save.nyt ? 'nyt' : ''; b.append(b.disabled ? '🔒' : String(i + 1)); s.textContent = b.disabled ? '' : `${found(sc)}/${total}`; b.append(s);
    b.setAttribute('aria-label', b.disabled ? `Kohtaus ${i + 1}, lukossa` : `Kohtaus ${i + 1}, hassutuksia ${found(sc)}/${total}`); b.onclick = () => play(i); return b;
  }));
}
function play(i) { wakeVoice(); $('valikko').hidden = $('loppu').hidden = true; $('valikkoon').hidden = false; save.nyt = i; writeSave(); goScene(i); }
function showEnd() {
  setScene(LAST); G.mode = 'loppu'; G.iris = 1; G.N.x = 130; G.M.show = true; G.M.x = 232; G.N.mood = 'ilo'; G.M.mood = 'ilo'; G.sc.finale(G.P, G.N, G.M);
  const n = allFound(), all = allGags();
  $('tulos').textContent = n < all ? `Hassutuksia löytyi ${n}/${all}. Loput löytyvät, kun napautat eri järjestyksessä.` : `Löysit kaikki ${all} hassutusta!`;
  $('loppu').hidden = false; $('valikkoon').hidden = true;
}
$('edellinen').onclick = () => showChapter(chapter - 1);
$('seuraava').onclick = () => showChapter(chapter + 1);
$('pelaa').onclick = () => play(save.nyt);
$('uudestaan').onclick = () => play(0);
$('loppuun').onclick = $('valikkoon').onclick = showMenu;

// ---- The size of the screen, and the frames
function fit() {
  const b = $('peli').getBoundingClientRect(); if (!b.width || !b.height) return;
  fitView(b.width, b.height);
  for (const c of [canvas, back]) { c.width = Math.round(view.w * view.dpr); c.height = Math.round(view.h * view.dpr); }
  paintBack(); draw();
}
let last = 0, skipped = 0;
const quiet = () => !G.act && !bits.length && !(G.sc.arcade && G.P.go); // nothing happens: half the frames are enough
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  if (quiet() && dt < 0.03 && ++skipped < 2) return;
  skipped = 0; last = now;
  if (window.__stop) return; // a test drives step() itself
  for (let left = dt; left > 1e-6; left -= 1 / 60) step(Math.min(left, 1 / 60));
  draw();
}
loadSave();
fitView(innerWidth || W, innerHeight || H);
showMenu(); fit();
new ResizeObserver(fit).observe($('peli'));
requestAnimationFrame(t => { last = t; frame(t); });
