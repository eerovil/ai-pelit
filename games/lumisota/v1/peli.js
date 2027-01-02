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
const chosen = new Set(); let building = false, placing = null, ghost = null;   // the troops picked; the house buttons open, the house in hand and where it is held
let puffs = [], floats = [], runners = [], mark = null;
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---- Texts ----
const KID_NAMES = { keraaja: 'Kerääjä', heittaja: 'Heittäjä', kilpi: 'Kilpi', pulkkailija: 'Pulkka' };
const HOUSE_NAMES = { linna: 'Lumilinna', paja: 'Pallopaja', kaakao: 'Kaakaokoju', maki: 'Pulkkamäki', ukko: 'Lumiukko' };
const HOUSE_DOES = { linna: 'Täältä tulee kerääjiä, ja se heittää palloja. Jos se sortuu, häviät.', paja: 'Täältä tulee heittäjiä ja kilpiä. Kaksi pajaa tekee niitä kaksi kertaa nopeammin.', kaakao: 'Joukkoon mahtuu 8 lisää. Lämmittää lähellä olevat kuntoon, ja lumen voi tuoda tänne.', maki: 'Täältä tulee pulkkailijoita. Kaksi mäkeä tekee niitä kaksi kertaa nopeammin.', ukko: 'Vartioi paikkaansa: heittää palloja naapureihin.' };
const about = kind => `${HOUSE_NAMES[kind]}: ${HOUSE_DOES[kind][0].toLowerCase()}${HOUSE_DOES[kind].slice(1)}`;
const WHY = { lumi: 'Lunta on liian vähän.', jono: 'Jono on täynnä.', tiella: 'Tähän ei mahdu, jotain on edessä.', kaukana: 'Liian kaukana omista rakennuksista.', naapuri: 'Liian lähellä naapurin rakennusta.', reuna: 'Pihan reuna tulee vastaan.', talo: kind => `Rakenna ensin ${KIDS[kind].from === 'paja' ? 'pallopaja' : 'pulkkamäki'}.`, katto: kind => kind === 'keraaja' ? 'Kerääjiä ei mahdu enempää.' : 'Joukko on täynnä. Rakenna kaakaokoju.' };
let msgEnd = 0;
function say(text, seconds = 2.5) { $('viesti').firstElementChild.textContent = text; msgEnd = performance.now() + seconds * 1000; }
// The first war teaches one thing at a time; a step is over once the player has done it.
const LESSONS = [
  ['Lapset hakevat lunta itse. Paina Rakenna ja valitse pallopaja.', () => placing || S.houses.some(h => !h.side && h.kind === 'paja')],
  ['Napauta pallopajalle paikka siniseltä alueelta.', () => S.houses.some(h => !h.side && h.kind === 'paja')],
  ['Kun pallopaja on valmis, tee heittäjiä alareunasta.', () => army(S, 0) > 0],
  ['Valitse joukko: napauta heittäjää tai nappia Kaikki.', () => chosen.size > 0],
  ['Napauta, minne joukko menee. Takaisin päin se juoksee pysähtymättä.', () => S.kids.some(u => !u.side && chosen.has(u.id) && u.order)],
  ['Yksi sormi liikuttaa karttaa, kaksi suurentaa. Pikkukartasta pääset suoraan paikalle.', () => lessonAge > 9 || moved],
  ['Haluatko vain osan joukosta? Pidä sormea hetki paikallaan ja piirrä ympyrä heidän ympärilleen.', () => lessonAge > 10 || circled],
  ['Kilpi voittaa heittäjän, heittäjä pulkan ja pulkka kilven.', () => lessonAge > 7],
];
let lessonAge = 0, moved = false, circled = false;   // has the player moved the map, or drawn a circle, since this lesson began?
function teach(dt) {
  if (taught >= LESSONS.length) return;
  lessonAge += dt;
  if (LESSONS[taught][1]()) { save('opastus', ++taught); lessonAge = 0; moved = circled = false; }
}

// ---- Sounds: quiet ones only (#337) ----
const A = window.AiPelitAanet;
A?.load(['suhahdus', 'lumi', 'litsahdus', 'onnistui', 'pop', 'kello', 'tomahdys', 'valinta', 'virhe', 'voitto', 'tappio']);
const heard = {};
function sound(name, vol, rate = 1, gap = 0) { const t = performance.now(); if (t - (heard[name] || -1e9) < gap * 1000) return; heard[name] = t; A?.play(name, { vol, rate: rate * (0.94 + Math.random() * 0.12) }); }

// ---- What happened ----
function puff(x, y, z, n, size = 0.12) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = 0.5 + Math.random() * 1.6; puffs.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * 2, t: 0, life: 0.5, r: size * (0.6 + Math.random() * 0.8) }); } }
const HAPPENED = {
  heitto(e) { if (sees(S, 0, e)) sound('suhahdus', 0.1, 1.4, 0.12); },
  osuma(e) { if (!sees(S, 0, e)) return; puff(e.x, e.y, 0.8, 4); sound('litsahdus', 0.14, 1.2, 0.1); },
  lunta(e) { floats.push({ x: e.x, y: e.y, text: '+' + e.n, t: 0 }); $('lumi').animate([{ transform: 'scale(1.12)' }, { transform: 'none' }], 250); sound('lumi', 0.12, 1.2, 0.3); },
  uusi(e) { if (!e.side) sound('pop', 0.25, 1.1, 0.2); },
  valmis(e) { if (!sees(S, 0, e)) return; puff(e.x, e.y, 0.5, 14, 0.2); if (!e.side) { sound('onnistui', 0.25); say(about(e.kind), 5); } },
  kotiin(e) { if (!sees(S, 0, e)) return; puff(e.x, e.y, 0.7, 6); runners.push({ ...e, t: 0 }); if (!e.side) sound('pop', 0.2, 0.7, 0.2); },
  sortui(e) { if (e.side && !sees(S, 0, e)) return; puff(e.x, e.y, 1, 40, 0.3); sound('tomahdys', 0.35); if (!e.side && e.kind !== 'linna') say(`${HOUSE_NAMES[e.kind]} sortui!`); },
  loppu: finish,
};

// ---- Screens ----
function show() {
  $('menu').classList.toggle('hidden', phase !== 'menu'); $('loppu').classList.toggle('hidden', phase !== 'end');
  for (const id of ['tiedot', 'palkki', 'kartta', 'ryhmat']) $(id).classList.toggle('hidden', phase !== 'play');
  if (phase !== 'play') $('talot').classList.add('hidden');
  $('tasot').replaceChildren(...Object.keys(LEVELS).map(l => {
    const b = document.createElement('button'), t = document.createElement('small');
    b.textContent = LEVELS[l].name; t.textContent = best[l] ? 'Paras ' + clock(best[l]) : 'Ei voittoa'; b.append(t);
    b.classList.toggle('valittu', l === level); b.onclick = () => { level = l; save('taso', l); show(); };
    return b;
  }));
}
function start() {
  S = newWar(1 + Math.floor(Math.random() * 1e6)); mind = newMind(level); phase = 'play'; warned = false; acc = 0;
  chosen.clear(); building = false; placing = ghost = null; alarm = -99; puffs = []; floats = []; runners = []; mark = null; fingers.clear(); finger = null; msgEnd = 0; lessonAge = 0;
  show(); view.s = Math.min(view.W, view.H) / 18; layout(); lookAt(...FORT); paintHaze(S, true); buttons();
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
function button(pic, name, press) {   // b: its name, span: the price or what is missing, u: how many wait, i: how far the first is
  const b = document.createElement('button'), n = document.createElement('b');
  n.textContent = name; b.append(pic, n, ...['span', 'i', 'u'].map(t => document.createElement(t)));
  b.addEventListener('click', press); return b;
}
const kidButtons = {}, houseButtons = {}, groups = {};
for (const kind in KIDS) kidButtons[kind] = button(picture(g => drawKid(g, { side: 0, kind, a: 0 }), 76, 116), KID_NAMES[kind], () => { did(train(S, 0, kind), kind); buttons(); });
// The houses are a list that says what each one does; once one is picked the list makes way for the field.
for (const kind of ['paja', 'maki', 'kaakao', 'ukko']) {
  const b = houseButtons[kind] = button(picture(g => drawHouse(g, { side: 0, kind, whole: 1, done: 1 }), 46, 98), HOUSE_NAMES[kind], () => {
    if (!did(S.sides[0].snow < HOUSES[kind].cost ? 'lumi' : '')) { placing = kind; building = false; ghost = null; chosen.clear(); say('Napauta paikka siniseltä alueelta.', 4); }
    buttons();
  });
  const does = document.createElement('small'); does.textContent = HOUSE_DOES[kind]; b.children[1].after(does);
}
const open = button(picture(g => { g.rotate(0.6); line(g, [[0, 0.55], [0, -0.45]], 0.17, '#c98f5a'); shape(g, [[-0.5, -0.3], [-0.42, -0.72], [0.42, -0.72], [0.5, -0.3]], '#dfe9f3'); }, 62, 70), 'Rakenna', () => { building = !building && !placing; placing = ghost = null; msgEnd = 0; sound('valinta', 0.25); buttons(); });
for (const [id, kind] of [['kerays', 'keraaja'], ['joukot', 'heittaja']]) $(id).prepend(picture(g => drawKid(g, { side: 0, kind, a: 0 }), 76, 116));
$('napit').append(open, ...Object.values(kidButtons)); $('talot').append(...Object.values(houseButtons));
// The groups: one tap picks everybody, or everybody of one kind, wherever they are; another tap lets them go.
for (const kind of ['kaikki', ...TROOPS]) {
  const b = document.createElement('button'), n = document.createElement('b'), pic = kind === 'kaikki' ? document.createElement('em') : picture(g => drawKid(g, { side: 0, kind, a: 0 }), 76, 116);
  if (kind === 'kaikki') pic.textContent = 'Kaikki';
  b.append(pic, n); groups[kind] = b; $('ryhmat').append(b);
  b.addEventListener('click', () => {
    const them = mine().filter(u => kind === 'kaikki' || u.kind === kind), had = chosen.size === them.length && them.every(u => chosen.has(u.id));
    chosen.clear(); if (!had) for (const u of them) chosen.add(u.id);
    sound('valinta', 0.2); buttons();
  });
}
function did(why, kind) { if (why && why !== 'ohi') { say(typeof WHY[why] === 'function' ? WHY[why](kind) : WHY[why]); sound('virhe', 0.2); } else sound('valinta', 0.25); return why; }
function put(el, text) { if (el.textContent !== text) el.textContent = text; }
function buttons() {
  $('talot').classList.toggle('hidden', !building || phase !== 'play'); open.classList.toggle('valittu', building || !!placing); put(open.children[1], building ? 'Sulje' : placing ? 'Peru' : 'Rakenna');
  const snow = Math.floor(S.sides[0].snow), troops = mine();
  put($('lumi').lastChild, String(snow)); put($('joukot').lastChild, `${army(S, 0)}/${cap(S, 0)}`); put($('kerays').lastChild, `${count(S, 0, 'keraaja')}/${CAP.collectors}`); put($('aika'), clock(Math.max(0, DINNER - S.t)));
  const price = (b, cost, why) => { b.classList.toggle('ei', !!why); b.classList.toggle('koyha', why === 'lumi'); };
  for (const kind in KIDS) {
    const b = kidButtons[kind], q = S.houses.flatMap(h => h.side ? [] : h.queue.slice(0, 1)).filter(e => e.kind === kind), why = whyNotTrain(S, 0, kind);
    price(b, KIDS[kind].cost, why); put(b.querySelector('span'), why === 'talo' ? (KIDS[kind].from === 'paja' ? 'vaatii pajan' : 'vaatii mäen') : why === 'katto' ? 'täynnä' : '❄ ' + KIDS[kind].cost);
    put(b.lastChild, String(queued(S, 0, kind) || '')); b.querySelector('i').style.width = q.length ? 100 * (1 - Math.min(...q.map(e => e.left)) / KIDS[kind].time) + '%' : '0';
  }
  for (const kind in houseButtons) { const b = houseButtons[kind]; price(b, HOUSES[kind].cost, snow < HOUSES[kind].cost ? 'lumi' : ''); put(b.querySelector('span'), '❄ ' + HOUSES[kind].cost); }
  for (const kind in groups) {
    const them = troops.filter(u => kind === 'kaikki' || u.kind === kind);
    groups[kind].classList.toggle('hidden', !them.length); groups[kind].classList.toggle('valittu', them.length > 0 && them.every(u => chosen.has(u.id))); put(groups[kind].lastChild, String(them.length));
  }
}

// ---- The small map: what is known of the field, and where one looks ----
const small = $('kartta'), sctx = small.getContext('2d');
function smallMap() {
  const [w, h] = size(), k = 4; if (small.width !== w * k) { small.width = w * k; small.height = h * k; }
  const dot = (o, r, color) => { const [a, b] = place(o.x, o.y); sctx.fillStyle = color; sctx.fillRect((a - r) * k, (b - r) * k, r * 2 * k, r * 2 * k); };
  sctx.fillStyle = '#eef5fb'; sctx.fillRect(0, 0, w * k, h * k);
  for (const p of S.piles) if (p.left > LOAD) dot(p, 0.9, '#9dbbd6');
  for (const t of trees) dot(t, t.r * 0.8, '#3c7257');
  for (let y = 0; y < FIELD.h; y++) for (let x = 0; x < FIELD.w; x++) { const o = { x: x + 0.5, y: y + 0.5 }; if (!sees(S, 0, o)) dot(o, 0.5, knows(S, 0, o) ? '#7e98b860' : '#7e98b8'); }
  for (const h of [...S.houses.filter(h => !h.side), ...S.sides[0].houses]) dot(h, h.r * 0.9, TEAM[h.side]);
  for (const u of S.kids) if (!u.side || sees(S, 0, u)) dot(u, 0.55, TEAM[u.side]);
  if (S.t - alarm < 4 && Math.floor(S.t * 4) % 2) dot(alarmAt, 2, '#ffb000');
  const a = view.area, p = place(...Object.values(from(a.x, a.y))), q = place(...Object.values(from(a.x + a.w, a.y + a.h)));
  sctx.strokeStyle = '#ffb000'; sctx.lineWidth = 5; sctx.strokeRect(p[0] * k, p[1] * k, (q[0] - p[0]) * k, (q[1] - p[1]) * k);
}
function jump(e) {
  const r = small.getBoundingClientRect(), [w, h] = size(), a = (e.clientX - r.left) / r.width * w, b = (e.clientY - r.top) / r.height * h;
  moved = true; if (view.turn) lookAt(b, FIELD.h - a); else lookAt(a, b); smallMap();
}
small.addEventListener('pointerdown', e => { if (phase !== 'play') return; try { small.setPointerCapture(e.pointerId); } catch (err) {} jump(e); });
small.addEventListener('pointermove', e => { if (phase === 'play' && e.buttons) jump(e); });
let alarm = -99, alarmAt = { x: 0, y: 0 };
function watch() {   // warns of blows out of sight
  if (S.t - alarm < 15) return;
  const hurt = [...S.houses, ...S.kids.filter(u => u.kind === 'keraaja')].find(o => !o.side && S.t - (o.hitAt ?? -9) < 0.5);
  if (!hurt) return;
  const p = to(hurt.x, hurt.y), a = view.area; if (p.x > a.x && p.y > a.y && p.x < a.x + a.w && p.y < a.y + a.h) return;
  alarm = S.t; alarmAt = { x: hurt.x, y: hurt.y }; sound('kello', 0.2, 1.5); say('Naapurit hyökkäävät! Katso pikkukarttaa.', 3);
}

// ---- The fingers: a tap sends, picks or builds, one finger moves the map and two zoom it. Held still for a moment first, the
// finger draws a circle round the troops to pick, or carries the house in hand ----
const fingers = new Map(), HOLD = 350, STILL = 10; let finger = null, grip = null;   // finger: { id, path: [[x, y]], far, since, held }; grip: the two fingers' middle and distance
function held(f) { if (!f.held && f.far <= STILL && performance.now() - f.since > HOLD) { f.held = true; sound('valinta', 0.15, 1.3); } return f.held; }
const spot = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * view.W, (e.clientY - r.top) / r.height * view.H]; };
function hold() { const [[ax, ay], [bx, by]] = [...fingers.values()]; return { x: (ax + bx) / 2, y: (ay + by) / 2, d: Math.max(20, Math.hypot(ax - bx, ay - by)) }; }
function shift(a, b, zoom = 1) {   // moves the map so that what was at a is at b
  const p = from(a.x, a.y); moved = true; lookAt(view.x, view.y, view.s * zoom);
  const q = from(b.x, b.y); lookAt(view.x + p.x - q.x, view.y + p.y - q.y);
}
canvas.addEventListener('pointerdown', e => {
  if (phase !== 'play') return;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  fingers.set(e.pointerId, spot(e));
  const drag = e.pointerType === 'mouse' && e.button > 0;   // a mouse moves the map with its other buttons
  finger = fingers.size === 1 && !drag ? { id: e.pointerId, path: [spot(e)], far: 0, since: performance.now(), held: false } : null;
  grip = fingers.size === 2 ? hold() : drag ? 'mouse' : null; ghost = finger && placing ? from(...spot(e)) : null;
});
canvas.addEventListener('pointermove', e => {
  const old = fingers.get(e.pointerId), p = spot(e); if (!old) return;
  fingers.set(e.pointerId, p);
  if (grip === 'mouse') shift({ x: old[0], y: old[1] }, { x: p[0], y: p[1] });
  else if (grip && fingers.size === 2) { const g = hold(); shift(grip, g, g.d / grip.d); grip = g; }
  else if (e.pointerId === finger?.id) {
    const [x, y] = finger.path[0], still = held(finger);   // asked before this move counts
    finger.far = Math.max(finger.far, Math.hypot(p[0] - x, p[1] - y)); finger.path.push(p);
    if (still) { if (placing) ghost = from(...p); } else if (finger.far > STILL) { ghost = null; shift({ x: old[0], y: old[1] }, { x: p[0], y: p[1] }); }
  }
});
canvas.addEventListener('pointerup', e => {
  fingers.delete(e.pointerId); grip = null;
  if (e.pointerId !== finger?.id) return;
  const f = finger; finger = null;
  if (phase !== 'play' || !f.held && f.far > STILL) return;   // it moved the map
  if (placing) { const p = from(...f.path.at(-1)), kind = placing; ghost = null; if (!did(build(S, 0, kind, p.x, p.y), kind)) { placing = null; msgEnd = 0; } }
  else if (f.far > STILL) circle(f.path); else tap(...f.path[0]);
  buttons();
});
canvas.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); finger = grip = ghost = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); if (phase !== 'play') return; const [x, y] = spot(e); shift({ x, y }, { x, y }, Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

const mine = () => S.kids.filter(u => !u.side && u.kind !== 'keraaja');
function circle(path) {
  chosen.clear();
  for (const u of mine()) {
    const p = to(u.x, u.y, 0.6); let inside = false;
    for (let i = 0, j = path.length - 1; i < path.length; j = i++) { const [ax, ay] = path[i], [bx, by] = path[j]; if (ay > p.y !== by > p.y && p.x < (bx - ax) * (p.y - ay) / (by - ay) + ax) inside = !inside; }
    if (inside || path.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < 13)) chosen.add(u.id);   // a stroke over them picks too
  }
  circled = true; if (chosen.size) sound('valinta', 0.25);
}
function tap(x, y) {
  const near = (list, z, reach) => list.map(o => { const p = to(o.x, o.y, z); return { o, d: Math.hypot(p.x - x, p.y - y) - (o.r || 0) * p.s * 0.8 }; }).filter(e => e.d < reach).sort((a, b) => a.d - b.d)[0]?.o;
  const foe = chosen.size && (near(S.kids.filter(u => u.side && sees(S, 0, u)), 0.6, 14) || near(S.houses.filter(h => h.side && sees(S, 0, h)), 0.7, 6)), own = near(mine(), 0.6, 16);
  if (foe) { send(S, 0, [...chosen], foe.x, foe.y, foe.id); mark = { x: foe.x, y: foe.y, t: 0, foe: true }; sound('valinta', 0.25, 0.8); }
  else if (own && !(chosen.size && chosen.has(own.id))) { chosen.clear(); for (const u of mine()) if (u.kind === own.kind && far(u, own) < 4) chosen.add(u.id); sound('valinta', 0.25); }
  else if (chosen.size) { const goal = from(x, y); send(S, 0, [...chosen], goal.x, goal.y); mark = { x: within(goal.x, 0, FIELD.w), y: within(goal.y, 0, FIELD.h), t: 0 }; sound('valinta', 0.2, 1.2); }
  else { const house = near([...S.houses.filter(h => !h.side), ...S.sides[0].houses], 0.7, 6); if (house) say(about(house.kind), 5); }   // what is this?
}

// ---- The picture ----
let safe = [0, 0, 0, 0];
function layout() {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
  const cs = getComputedStyle($('wrap')); safe = ['Top', 'Right', 'Bottom', 'Left'].map(s => parseFloat(cs['padding' + s]) || 0);
  const turned = w > h, fresh = turned !== view.turn || dpr !== view.dpr || !view.area;
  view.W = w; view.H = h; view.dpr = dpr; view.turn = turned; fingers.clear(); finger = grip = ghost = null;
  const side = turned && h <= 500;   // the buttons stand on the right on a phone held sideways, below otherwise
  view.area = { x: safe[3], y: safe[0] + 44, w: w - safe[1] - safe[3] - (side ? 92 : 0), h: h - safe[0] - safe[2] - 44 - (side ? 0 : 92) };
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.dpr = dpr;
  if (fresh) { poses.clear(); paintGround(); }
  lookAt(view.x, view.y); paintHaze(S, true); smallMap();
}
function ring(o, r, color, width = 2) { const p = to(o.x, o.y); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.ellipse(p.x, p.y, r * p.s, r * p.s * 0.55, 0, 0, 7); ctx.stroke(); }
function bar(o, z, w, color) { const p = to(o.x, o.y, z); ctx.fillStyle = '#1d3350b0'; ctx.fillRect(p.x - w / 2 - 1, p.y - 1, w + 2, 5); ctx.fillStyle = color; ctx.fillRect(p.x - w / 2, p.y, w * Math.max(0, o.hp / o.max), 3); }
function draw(now, dt) {
  ctx.setTransform(canvas.dpr, 0, 0, canvas.dpr, 0, 0); ctx.clearRect(0, 0, view.W, view.H);
  for (const u of S.kids) if (chosen.has(u.id)) ring(u, 0.5, '#ff9d00', 3);
  if (placing) yard();
  if (mark) ring(mark, 0.9 - mark.t, mark.foe ? '#d3452f' : '#ff9d00', 3);
  const k = phase === 'play' ? acc / STEP : 1, between = (a, b) => a === undefined ? b : a + (b - a) * k;
  const seen = S.kids.filter(u => !u.side || sees(S, 0, u)), kids = seen.map(u => ({ side: u.side, kind: u.kind, x: between(u.px, u.x), y: between(u.py, u.y), dir: u.dir, a: onScreen(u.dir), walk: u.moving ? now * 11 + u.id : 0, hit: S.t - (u.hit ?? -9) < 0.35 ? (S.t - u.hit) / 0.35 : 0, load: u.load, roll: u.kind === 'keraaja' && !u.load ? u.roll / LOADING : 0 }));
  for (const r of runners) { const dir = r.side ? -1.57 : 1.57; kids.push({ side: r.side, kind: r.kind, x: r.x, y: r.y, dir, a: onScreen(dir), walk: now * 18 }); }
  paint(ctx, S, kids, now);
  if (placing && ghost) { const p = to(ghost.x, ghost.y), bad = whyNotHere(S, 0, placing, ghost.x, ghost.y); ring(ghost, HOUSES[placing].r, bad ? '#d3452f' : '#2f9e57', 4); ctx.globalAlpha = bad ? 0.45 : 0.85; stampHouse(ctx, p, { side: 0, kind: placing, hp: 1, max: 1, left: 0 }, now); ctx.globalAlpha = 1; }
  for (const p of puffs) { const q = to(p.x, p.y, p.z); ctx.globalAlpha = 1 - p.t / p.life; stampBall(ctx, q, Math.min(0.48, p.r)); } ctx.globalAlpha = 1;
  for (const u of seen) if (u.hp < u.max) bar(u, 1.75, 16, u.side ? '#ff6a50' : '#4fa3ff');
  for (const h of S.houses) if (h.hp < h.max && (!h.side || sees(S, 0, h))) bar(h, h.kind === 'linna' ? 3.1 : 2.5, h.kind === 'linna' ? 52 : 30, h.left ? '#ffd95e' : h.side ? '#ff6a50' : '#4fa3ff');
  ctx.font = '800 14px system-ui,sans-serif'; ctx.textAlign = 'center';
  for (const f of floats) { const p = to(f.x, f.y, 1.6 + f.t); ctx.globalAlpha = Math.min(1, 2 - f.t * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeText(f.text, p.x, p.y); ctx.fillStyle = '#2f5f9f'; ctx.fillText(f.text, p.x, p.y); } ctx.globalAlpha = 1;
  if (finger && !placing && held(finger)) { const [x, y] = finger.path.at(-1); ctx.beginPath(); ctx.arc(x, y, 34, 0, 7); ctx.strokeStyle = '#ff9d00'; ctx.lineWidth = 3; ctx.stroke(); }   // ready to draw
  if (finger?.held && !placing && finger.far > STILL) { ctx.beginPath(); finger.path.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.fillStyle = '#ff9d0026'; ctx.fill(); ctx.strokeStyle = '#ff9d00'; ctx.lineWidth = 3; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(); }
}
function yard() {   // where one may build
  ctx.beginPath();
  for (const h of S.houses) if (!h.side && !h.left) { const p = to(h.x, h.y); ctx.moveTo(p.x + YARD * p.s, p.y); ctx.ellipse(p.x, p.y, YARD * p.s, YARD * p.s * TILT, 0, 0, 7); }
  ctx.fillStyle = '#2f6fd033'; ctx.fill();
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
  if (phase === 'play') watch();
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
  if (phase === 'play' && now - drawn > 120) { drawn = now; buttons(); smallMap(); paintHaze(S); $('ilta').style.opacity = (0.34 * (S.t / DINNER) ** 2).toFixed(3); }
  const lesson = phase === 'play' && taught < LESSONS.length && now > msgEnd && !building;
  if (lesson) put($('viesti').firstElementChild, LESSONS[taught][0]);
  $('viesti').classList.toggle('hidden', phase !== 'play' || (!lesson && now > msgEnd));
  draw(now / 1000, dt);
}
$('aloita').addEventListener('click', start); $('uudestaan').addEventListener('click', start);
$('valikkoon').addEventListener('click', () => { phase = 'menu'; show(); });
layout(); show(); buttons();
requestAnimationFrame(frame);
