'use strict';
// The loop, the fingers, the buttons, the texts and the sounds of Lumisota.
const $ = id => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');

// ---- Saves (ai-pelit:lumisota:*) ----
const KEY = 'ai-pelit:lumisota:';
function load(k, or) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? or; } catch (e) { return or; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const saved = load('ajat', {}), best = {};   // the fastest win of each level, in seconds
for (const l in LEVELS) if (saved?.[l] > 0) best[l] = Number(saved[l]);
let level = Object.hasOwn(LEVELS, load('taso')) ? load('taso') : 'helppo', taught = Number(load('opastus', 0)) || 0;

// ---- The war going on ----
let S = newWar(1), mind = newMind(level), phase = 'menu';
const chosen = new Set(); let plot = -1;      // the troops picked, and the plot whose houses the buttons show
let puffs = [], floats = [], runners = [], mark = null;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---- Texts ----
const KID_NAMES = { keraaja: 'Kerääjä', heittaja: 'Heittäjä', kilpi: 'Kilpi', pulkkailija: 'Pulkka' };
const HOUSE_NAMES = { paja: 'Pallopaja', kaakao: 'Kaakaokoju', maki: 'Pulkkamäki', ukko: 'Lumiukko' };
const HOUSE_DOES = { paja: 'Pallopajasta tulee heittäjiä ja kilpiä.', kaakao: 'Kaakaokoju tuo 8 paikkaa lisää ja lämmittää lähellä olevia.', maki: 'Pulkkamäestä tulee pulkkailijoita.', ukko: 'Lumiukko heittää palloja itsestään.' };
const WHY = { lumi: 'Lunta on liian vähän.', jono: 'Jono on täynnä.', varattu: 'Paikka on jo käytössä.', talo: kind => `Rakenna ensin ${KIDS[kind].from === 'paja' ? 'pallopaja' : 'pulkkamäki'}.`, katto: kind => kind === 'keraaja' ? 'Kerääjiä ei mahdu enempää.' : 'Joukko on täynnä. Rakenna kaakaokoju.' };
let msgEnd = 0;
function say(text, seconds = 2.5) { $('viesti').firstElementChild.textContent = text; msgEnd = performance.now() + seconds * 1000; }
// The first war teaches one thing at a time; a step is over once the player has done it.
const LESSONS = [
  ['Lapset hakevat lunta itse. Napauta lippua ja rakenna pallopaja.', () => S.houses.some(h => !h.side && h.kind === 'paja')],
  ['Pallopaja nousee. Kun se on valmis, tee heittäjiä alareunasta.', () => army(S, 0) > 0],
  ['Piirrä sormella ympyrä joukon ympäri.', () => chosen.size > 0],
  ['Napauta, minne joukko menee. Takaisin päin se juoksee pysähtymättä.', () => S.kids.some(u => !u.side && chosen.has(u.id) && u.order)],
  ['Kilpi voittaa heittäjän, heittäjä pulkan ja pulkka kilven.', () => lessonAge > 7],
];
let lessonAge = 0;
function teach(dt) {
  if (taught >= LESSONS.length) return;
  lessonAge += dt;
  if (LESSONS[taught][1]()) { save('opastus', ++taught); lessonAge = 0; }
}

// ---- Sounds: quiet ones only (#337) ----
const A = window.AiPelitAanet;
A?.load(['suhahdus', 'lumi', 'litsahdus', 'onnistui', 'pop', 'kello', 'tomahdys', 'valinta', 'virhe', 'voitto', 'tappio']);
const heard = {};
function sound(name, vol, rate = 1, gap = 0) { const t = performance.now(); if (t - (heard[name] || -1e9) < gap * 1000) return; heard[name] = t; A?.play(name, { vol, rate: rate * (0.94 + Math.random() * 0.12) }); }

// ---- What happened ----
function puff(x, y, z, n, size = 0.12) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 0.5 + Math.random() * 1.6; puffs.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * 2, t: 0, life: 0.5, r: size * (0.6 + Math.random() * 0.8) }); } }
const HAPPENED = {
  heitto() { sound('suhahdus', 0.1, 1.4, 0.12); },
  osuma(e) { puff(e.x, e.y, 0.8, 4); sound('litsahdus', 0.14, 1.2, 0.1); },
  lunta(e) { floats.push({ x: e.x, y: e.y, text: '+' + e.n, t: 0 }); sound('lumi', 0.12, 1.2, 0.3); },
  uusi(e) { if (!e.side) sound('pop', 0.25, 1.1, 0.2); },
  valmis(e) { puff(e.x, e.y, 0.5, 14, 0.2); if (!e.side) { sound('onnistui', 0.25); say(HOUSE_DOES[e.kind], 4); } },
  kotiin(e) { puff(e.x, e.y, 0.7, 6); runners.push({ ...e, t: 0 }); if (!e.side) sound('pop', 0.2, 0.7, 0.2); },
  sortui(e) { puff(e.x, e.y, 1, 40, 0.3); sound('tomahdys', 0.35); if (!e.side && e.kind !== 'linna') say(`${HOUSE_NAMES[e.kind]} sortui!`); },
  loppu: finish,
};

// ---- Screens ----
function show() {
  $('menu').classList.toggle('hidden', phase !== 'menu'); $('loppu').classList.toggle('hidden', phase !== 'end');
  for (const id of ['tiedot', 'palkki']) $(id).classList.toggle('hidden', phase !== 'play');
  $('tasot').replaceChildren(...Object.keys(LEVELS).map(l => {
    const b = document.createElement('button'), t = document.createElement('small');
    b.textContent = LEVELS[l].name; t.textContent = best[l] ? 'Paras ' + clock(best[l]) : 'Ei voittoa'; b.append(t);
    b.classList.toggle('valittu', l === level); b.onclick = () => { level = l; save('taso', l); show(); };
    return b;
  }));
}
function start() {
  S = newWar(1 + Math.floor(Math.random() * 1e6)); mind = newMind(level); phase = 'play'; warned = false; acc = 0;
  chosen.clear(); plot = -1; puffs = []; floats = []; runners = []; mark = null; finger = null; msgEnd = 0; lessonAge = 0;
  show(); buttons(); layout();
}
function finish() {
  const o = S.over, won = o.winner === 0, record = won && !(best[level] <= o.t);
  if (record) { best[level] = Math.round(o.t); save('ajat', best); }
  phase = 'end'; finger = null;
  $('tulos').textContent = won ? 'Voitto!' : o.winner < 0 ? 'Tasapeli' : 'Häviö';
  $('selitys').textContent = (o.why === 'ruoka' ? 'Äiti huusi syömään. ' + (won ? 'Sinun linnasi oli paremmassa kunnossa.' : o.winner < 0 ? 'Linnat olivat yhtä hyvässä kunnossa.' : 'Naapurin linna oli paremmassa kunnossa.')
    : won ? `Naapurin linna sortui ajassa ${clock(o.t)}.` : o.winner < 0 ? 'Molemmat linnat sortuivat yhtä aikaa.' : 'Oma linnasi sortui.') + (record ? ' Uusi ennätys!' : '') + ` Lähetit kaakaolle ${S.sides[0].sent} naapurin lasta.`;
  sound(won ? 'voitto' : 'tappio', 0.3); show();
}

// ---- The buttons ----
function picture(draw, s, y) { const c = document.createElement('canvas'); c.width = 132; c.height = 120; const g = c.getContext('2d'); g.translate(66, y); g.scale(s, s); draw(g); return c; }
function button(pic, name, cost, press) {
  const b = document.createElement('button'), n = document.createElement('b');
  n.textContent = name; b.append(pic, n, cost, document.createElement('i'), document.createElement('u'));
  b.addEventListener('click', press); return b;
}
const all = button(picture(g => { for (const [x, y, kind] of [[-0.75, -0.2, 'kilpi'], [0.75, -0.2, 'pulkkailija'], [0, 0.1, 'heittaja']]) { g.save(); g.translate(x, y); drawKid(g, { side: 0, kind, a: 0 }); g.restore(); } }, 58, 104), 'Kaikki', 'joukot', () => {
  const mine = S.kids.filter(u => !u.side && u.kind !== 'keraaja'), had = chosen.size === mine.length;
  chosen.clear(); if (!had) for (const u of mine) chosen.add(u.id);
  if (!mine.length) say('Sinulla ei ole vielä joukkoja.'); else sound('valinta', 0.2);
});
const kidButtons = {}, houseButtons = {};
for (const kind in KIDS) kidButtons[kind] = button(picture(g => drawKid(g, { side: 0, kind, a: 0 }), 74, 114), KID_NAMES[kind], KIDS[kind].cost + ' lunta', () => did(train(S, 0, kind), kind));
for (const kind in HOUSE_NAMES) houseButtons[kind] = button(picture(g => drawHouse(g, { side: 0, kind, whole: 1, done: 1 }), 44, 96), { kaakao: 'Kaakao', maki: 'Mäki' }[kind] || HOUSE_NAMES[kind], HOUSES[kind].cost + ' lunta', () => { if (!did(build(S, 0, plot, kind), kind)) plot = -1; buttons(); });
const close = button(picture(g => { line(g, [[-0.5, -0.5], [0.5, 0.5]], 0.2, '#62758a'); line(g, [[0.5, -0.5], [-0.5, 0.5]], 0.2, '#62758a'); }, 50, 62), 'Sulje', '', () => { plot = -1; buttons(); });
$('napit').append(all, ...Object.values(kidButtons)); $('talot').append(...Object.values(houseButtons), close);
function did(why, kind) { if (why && why !== 'ohi') { say(typeof WHY[why] === 'function' ? WHY[why](kind) : WHY[why]); sound('virhe', 0.2); } else sound('valinta', 0.25); return why; }
function put(el, text) { if (el.textContent !== text) el.textContent = text; }
function buttons() {
  $('napit').classList.toggle('hidden', plot >= 0); $('talot').classList.toggle('hidden', plot < 0);
  const snow = Math.floor(S.sides[0].snow);
  put($('lumi'), `❄ ${snow}`); put($('joukot'), `Joukot ${army(S, 0)}/${cap(S, 0)}`); put($('aika'), clock(Math.max(0, DINNER - S.t)));
  for (const kind in KIDS) {
    const b = kidButtons[kind], q = S.houses.flatMap(h => h.side ? [] : h.queue.slice(0, 1)).filter(e => e.kind === kind);
    b.classList.toggle('ei', !!whyNotTrain(S, 0, kind)); put(b.lastChild, String(queued(S, 0, kind) || ''));
    b.querySelector('i').style.width = q.length ? 100 * (1 - Math.min(...q.map(e => e.left)) / KIDS[kind].time) + '%' : '0';
  }
  for (const kind in houseButtons) houseButtons[kind].classList.toggle('ei', snow < HOUSES[kind].cost);
  all.classList.toggle('valittu', chosen.size > 0); put(all.lastChild, String(chosen.size || ''));
}

// ---- The finger: a tap sends or picks, a drawn circle picks ----
let finger = null;   // { id, path: [[x, y]], far }
const spot = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * view.W, (e.clientY - r.top) / r.height * view.H]; };
canvas.addEventListener('pointerdown', e => {
  if (phase !== 'play' || e.button) return;
  if (finger) { finger.off = true; return; }   // a second finger: neither of them orders anything
  finger = { id: e.pointerId, path: [spot(e)], far: 0 };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId !== finger?.id) return;
  const p = spot(e), [x, y] = finger.path[0];
  finger.far = Math.max(finger.far, Math.hypot(p[0] - x, p[1] - y)); finger.path.push(p);
});
canvas.addEventListener('pointerup', e => {
  if (e.pointerId !== finger?.id) return;
  const f = finger; finger = null;
  if (f.off || phase !== 'play') return;
  if (f.far > 14) circle(f.path); else tap(...f.path[0]);
  buttons();
});
canvas.addEventListener('pointercancel', e => { if (e.pointerId === finger?.id) finger = null; });

const mine = () => S.kids.filter(u => !u.side && u.kind !== 'keraaja');
function circle(path) {
  chosen.clear();
  for (const u of mine()) {
    const p = look.to(u.x, u.y, 0.6); let inside = false;
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) { const [ax, ay] = path[i], [bx, by] = path[j]; if (ay > p.y !== by > p.y && p.x < (bx - ax) * (p.y - ay) / (by - ay) + ax) inside = !inside; }
    if (inside || path.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 13)) chosen.add(u.id);   // a stroke over them picks too
  }
  if (chosen.size) sound('valinta', 0.25);
}
function tap(x, y) {
  const near = (list, z, reach) => list.map(o => { const p = look.to(o.x, o.y, z); return { o, d: Math.hypot(p.x - x, p.y - y) - (o.r || 0) * p.s * 0.8 }; }).filter(e => e.d < reach).sort((a, b) => a.d - b.d)[0]?.o;
  const empty = S.sides[0].plots.filter(p => !houseOn(S, p)), p = near(empty, 0, chosen.size ? 18 : 28);
  if (p) { plot = S.sides[0].plots.indexOf(p); sound('valinta', 0.2); return; }
  plot = -1;
  const foe = chosen.size && (near(S.kids.filter(u => u.side), 0.6, 14) || near(S.houses.filter(h => h.side), 0.7, 6)), own = near(mine(), 0.6, 16);
  if (foe) { send(S, 0, [...chosen], foe.x, foe.y, foe.id); mark = { x: foe.x, y: foe.y, t: 0, foe: true }; sound('valinta', 0.25, 0.8); }
  else if (own && !(chosen.size && chosen.has(own.id))) { chosen.clear(); for (const u of mine()) if (u.kind === own.kind && far(u, own) < 4) chosen.add(u.id); sound('valinta', 0.25); }
  else if (chosen.size) { const to = look.from(x, y); send(S, 0, [...chosen], to.x, to.y); mark = { x: within(to.x, 0, FIELD.w), y: within(to.y, 0, FIELD.h), t: 0 }; sound('valinta', 0.2, 1.2); }
}

// ---- The picture ----
let look = Flat;
async function setLook(three) {
  if (three && !Deep.ready) await Deep.start();
  if (three && !Deep.ready) { say('Puhelin ei pysty piirtämään 3D-kuvaa.', 5); three = false; }
  look = three ? Deep : Flat; Flat.hide(three); Deep.hide(!three); layout();
}
let safe = [0, 0, 0, 0];
function layout() {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
  const cs = getComputedStyle($('wrap')); safe = ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(cs['padding' + s]) || 0);
  view.W = w; view.H = h; view.dpr = dpr; view.turn = w > h; finger = null;
  const bar = view.turn && h <= 500;   // the buttons stand on the right on a phone held sideways, below otherwise
  view.area = { x: safe[3] + 3, y: safe[0] + (view.turn ? 6 : 44), w: w - safe[1] - safe[3] - (bar ? 96 : 6), h: h - safe[0] - safe[2] - (bar ? 12 : view.turn ? 96 : 136) };
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.dpr = dpr;
  look.fit(dpr);
}
function ring(o, r, color, width = 2) { const p = look.to(o.x, o.y); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * p.s, r * p.s * 0.55, 0, 0, 7); ctx.stroke(); }
function bar(o, z, w, color) { const p = look.to(o.x, o.y, z); ctx.fillStyle = '#1d3350b0'; ctx.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 5); ctx.fillStyle = color; ctx.fillRect(p.x - w / 2, p.y, w * Math.max(0, o.hp / o.max), 3); }
function draw(now, dt) {
  ctx.setTransform(canvas.dpr, 0, 0, canvas.dpr, 0, 0); ctx.clearRect(0, 0, view.W, view.H);
  for (const u of S.kids) if (chosen.has(u.id)) ring(u, 0.5, '#ff9d00', 3);
  if (phase === 'play') for (const p of S.sides[0].plots) if (!houseOn(S, p)) plotMark(p, now, S.sides[0].plots.indexOf(p) === plot);
  if (mark) ring(mark, 0.9 - mark.t, mark.foe ? '#d3452f' : '#ff9d00', 3);
  const k = phase === 'play' ? acc / STEP : 1, between = (a, b) => a === undefined ? b : a + (b - a) * k;
  const kids = S.kids.map(u => ({ side: u.side, kind: u.kind, x: between(u.px, u.x), y: between(u.py, u.y), dir: u.dir, a: onScreen(u.dir), walk: u.moving ? now * 11 + u.id : 0, hit: S.t - (u.hit ?? -9) < 0.35 ? (S.t - u.hit) / 0.35 : 0, load: u.load, roll: u.kind === 'keraaja' && !u.load ? u.roll / LOADING : 0 }));
  for (const r of runners) { const dir = r.side ? -1.57 : 1.57; kids.push({ side: r.side, kind: r.kind, x: r.x, y: r.y, dir, a: onScreen(dir), walk: now * 18 }); }
  look.paint(ctx, S, kids, now, dt);
  for (const p of puffs) { const q = look.to(p.x, p.y, p.z); ctx.globalAlpha = 1 - p.t / p.life; stampBall(ctx, q, Math.min(0.48, p.r)); } ctx.globalAlpha = 1;
  for (const u of S.kids) if (u.hp < u.max) bar(u, 1.75, 16, u.side ? '#ff6a50' : '#4fa3ff');
  for (const h of S.houses) if (h.hp < h.max) bar(h, h.kind === 'linna' ? 3.1 : 2.5, h.kind === 'linna' ? 52 : 30, h.left ? '#ffd95e' : h.side ? '#ff6a50' : '#4fa3ff');
  ctx.font = '800 14px system-ui,sans-serif'; ctx.textAlign = 'center';
  for (const f of floats) { const p = look.to(f.x, f.y, 1.6 + f.t); ctx.globalAlpha = Math.min(1, 2 - f.t * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText(f.text, p.x, p.y); ctx.fillStyle = '#2f5f9f'; ctx.fillText(f.text, p.x, p.y); } ctx.globalAlpha = 1;
  if (finger && finger.far > 14) { ctx.beginPath(); finger.path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fillStyle = '#ff9d0026'; ctx.fill(); ctx.strokeStyle = '#ff9d00'; ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(); }
}
function plotMark(p, now, open) {
  const can = S.sides[0].snow >= HOUSES.kaakao.cost, k = open || can ? 1 + Math.sin(now * 4) * 0.06 : 0.9;
  ring(p, 1.05 * k, open ? '#ff9d00' : can ? '#2f6fd0' : '#8fa9c2', 2.5);
  const q = look.to(p.x, p.y); ctx.save(); ctx.translate(q.x, q.y); ctx.scale(q.s, q.s); flag(ctx, 0, 0.1, 1.2, can ? '#2f6fd0' : '#8fa9c2', now); ctx.restore();
}

// ---- The loop ----
const STEP = 1 / 30;
let last = 0, acc = 0, warned = false, drawn = 0;
function pass(dt) {   // the war and everything that only moves on the screen
  for (acc += dt; acc >= STEP - 1e-9 && phase === 'play'; acc -= STEP) {
    think(S, mind, 1); step(S, STEP);
    for (const e of S.events.splice(0)) HAPPENED[e.type](e);
  }
  if (phase !== 'play') acc = 0; else teach(dt);
  if (!warned && S.t > WARN && phase === 'play') { warned = true; sound('kello', 0.3); say('Äiti huutaa: ruoka on minuutin päästä valmista!', 4); }
  for (const id of chosen) if (!S.kids.some(u => u.id === id)) chosen.delete(id);
  for (const p of puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z = Math.max(0, p.z + p.vz * dt); p.vz -= 9 * dt; }
  for (const f of floats) f.t += dt;
  for (const r of runners) { r.t += dt; r.y += (r.side ? -7 : 7) * dt; }
  puffs = puffs.filter(p => p.t < p.life); floats = floats.filter(f => f.t < 1); runners = runners.filter(r => r.t < 1.6 && r.y > 0 && r.y < FIELD.h);
  if (mark && (mark.t += dt) > 0.6) mark = null;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if (canvas.clientWidth !== view.W || canvas.clientHeight !== view.H) layout();
  pass(dt);
  if (phase === 'play' && now - drawn > 120) { drawn = now; buttons(); $('ilta').style.opacity = (0.34 * (S.t / DINNER) ** 2).toFixed(3); }
  const lesson = phase === 'play' && taught < LESSONS.length && now > msgEnd;
  if (lesson) put($('viesti').firstElementChild, LESSONS[taught][0]);
  $('viesti').classList.toggle('hidden', phase !== 'play' || (!lesson && now > msgEnd));
  draw(now / 1000, dt);
}
$('aloita').addEventListener('click', start); $('uudestaan').addEventListener('click', start);
$('valikkoon').addEventListener('click', () => { phase = 'menu'; show(); });
layout(); show(); buttons();
requestAnimationFrame(frame);
