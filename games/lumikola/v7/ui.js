'use strict';
// Lumikola: the finger, the menus, the shop, the saves, the sounds and the main loop.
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

// ---- Saves (ai-pelit:lumikola:*): money, tools owned and in hand, yards open, stars, the round under way ----
const KEY = 'ai-pelit:lumikola:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const whole = (v, d) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : d);
let money = whole(load('raha', 0), 0), open_ = clamp(whole(load('pihat', 1), 1), 1, PIHAT), taught = load('osattu', false) === true, brushed = load('harjattu', false) === true;
let owned = load('valineet', []); owned = TOOLS.map(t => t.id).filter((id, i) => !i || (Array.isArray(owned) && owned.includes(id)));
let tool = Math.max(0, TOOLS.findIndex(t => t.id === load('valine', 'lapio'))); if (!owned.includes(TOOLS[tool].id)) tool = 0;
let things = load('loydot', []); things = FINDS.map((f, i) => i).filter(i => Array.isArray(things) && things.includes(i));
let stars = load('tahdet', {}); if (!stars || typeof stars !== 'object' || Array.isArray(stars)) stars = {};
// The last yard of an older version is done already: the next one opens.
while (open_ < PIHAT && stars[open_] > 0) open_++;
// The roads open one by one too, once there is a truck for them.
const isOpen = y => (isRoad(y) ? owned.includes('aura') && (y === PIHAT || stars[y] > 0) : y < open_);
let game = unpack(load('kesken', null)), yard = game && isOpen(game.y) ? game.y : open_ - 1, mode = 'menu', saveT = 0;
if (game && !owned.includes(TOOLS[game.tool].id)) game = null;
// The money and the round are written together, so a reload can never pay for the same snow twice.
function keep() { save('raha', money); save('kesken', game ? pack(game) : null); saveT = 0; }
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['lumi', 'hiekka', 'valinta', 'onnistui', 'voitto', 'tomahdys', 'humina', 'moottori', 'jarru', 'naksu', 'puu', 'tuuli', 'torvi', 'kello', 'rouske']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let engine = null, engineName = '', roar = null;
function motor(name, vol, rate) {
  if (name !== engineName) { if (engine) engine.stop(); engine = name && S ? S.loop(name, { vol, rate }) : null; engineName = name; }
  if (engine) engine.set({ vol, rate });
}
function quiet() { motor('', 0, 1); if (roar) { roar.stop(); roar = null; } }

window.OUTFIT = window.AiPelitAsut3d && AiPelitAsut3d.setup({ default: 'punainen', button: 'asu', change(o) { window.OUTFIT = o; G3D.dress(o); } });

// ---- The finger: a thumb anywhere on the picture steers ----
const STICK = 50;
let stick = null, hand = null;   // hand: the finger that brushes a car, and where on the car it was last
let aim = null;   // the finger on the pipe's stick: { id, x, z }, x and z the way it points on the ground
function letGo() { stick = hand = aim = null; }
function sweep(e) {
  const at = G3D.pick(e.clientX / W, e.clientY / H), was = hand.at || at; hand.at = at;
  const off = wipe(game, ...was, ...at); if (!off) return;
  hand.used = true; hand.off = (hand.off || 0) + off; const dx = clamp((at[0] - was[0]) * 12, -3, 3), dz = clamp((at[1] - was[1]) * 12, -3, 3);
  G3D.puff(2, at[0], 1.5, at[1], dx, 1.4, dz, 1.4, 0.7);
  if (hand.off > ROOF / 12) { hand.off = 0; sfx('lumi', 0.16, 1.2 + Math.random() * 0.3); }
}
function brush(n) { game.brush = n; letGo(); hud(); }
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || stick || hand) return;
  e.preventDefault();
  try { c.setPointerCapture(e.pointerId); } catch (_) {}
  if (game.brush >= 0) { hand = { id: e.pointerId, at: null }; sweep(e); return; }
  stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
});
c.addEventListener('pointermove', e => {
  if (hand && e.pointerId === hand.id && mode === 'play' && game.brush >= 0) { sweep(e); return; }
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX; stick.y = e.clientY;
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), m = STICK * 1.5;
  if (d > m) { stick.x0 = stick.x - dx / d * m; stick.y0 = stick.y - dy / d * m; }
});
for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { if (stick && e.pointerId === stick.id) stick = null; if (hand && e.pointerId === hand.id) hand = null; });
// The pipe's own stick, for another finger. The picture never turns, so the snow flies the way the thumb points.
// Let go, the pipe stays as it is on the machine.
const nozzle = $('suutin');
function aimed(e) {
  const r = nozzle.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, z = e.clientY - r.top - r.height / 2;
  if (Math.hypot(x, z) > 10) { aim.x = x; aim.z = z; }
}
nozzle.addEventListener('pointerdown', e => {
  if (mode !== 'play' || aim) return;
  if (isRoad(game.y)) { game.side = game.side > 0 ? -1 : 1; sfx('naksu', 0.3); return; }   // the truck's blade has two ways only
  try { nozzle.setPointerCapture(e.pointerId); } catch (_) {}
  aim = { id: e.pointerId, x: 0, z: 0 }; aimed(e);
});
nozzle.addEventListener('pointermove', e => { if (aim && e.pointerId === aim.id) aimed(e); });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) nozzle.addEventListener(t, e => { if (aim && e.pointerId === aim.id) { turnPipe(); aim = null; } });
function turnPipe() { if (aim && (aim.x || aim.z) && mode === 'play') point(game, aim.x, aim.z); }
// For the keys (nappaimet.js): the push that turns the pipe a sixth of its way to the left (1) or right (-1).
function pipePush(way) { const q = game.a + clamp(game.side + way / 3, -1, 1) * Math.PI / 2; return [Math.sin(q) * 40, Math.cos(q) * 40]; }
function stickInput() {
  if (!stick) return [0, 0];
  const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy);
  return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy];
}

// ---- The round ----
let acc = 0, last = null, note = 0, stride = 0, find = null, findT = 0, coins = [], grit = 0, slid = -9, warned = null;
const show = (id, on) => { if ($(id).hidden === on) $(id).hidden = !on; };
const put_ = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function tell(big, small, t) { const [b, s] = $('viesti').children; put_(b, big); put_(s, small || ''); note = t || 3; show('viesti', true); }
function play(fresh) {
  if (fresh || !game || game.over) { game = newRound(yard, isRoad(yard) ? AURA : tool, Math.floor(Math.random() * 1000)); tell(YARDS[yard].name, YARDS[yard].news, 4); }
  game.brush = -1; mode = 'play'; last = null; acc = 0; find = null; findT = 0; coins = []; letGo(); hideAll(); keep(); hud();
}
function events_() {
  const g = game, Y = YARDS[g.y], T = TOOLS[g.tool], bx = g.x + Math.sin(g.a) * T.reach, bz = g.z + Math.cos(g.a) * T.reach;
  for (const [f, n, x, z, w] of g.fx.splice(0)) {
    if (f === 'raha') { money += n; const q = coins[coins.length - 1]; if (q && q.t < 0.35) q.n += n; else coins.push({ n, t: 0, x: bx, z: bz }); }
    if (f === 'kasa') { sfx('hiekka', 0.22, 1.1); G3D.puff(10, bx, 0.3, bz, Math.sin(g.a) * 1.6, 1.8, Math.cos(g.a) * 1.6, 2); }
    if (f === 'aura') { tell('Aura-auto tulee!', 'Kohta pihan suulla on valli'); if (S && !roar) roar = S.loop('moottori', { vol: 0.12, rate: 0.6 }); }
    if (f === 'valli') { sfx('tomahdys', 0.35, 0.8); const b = Y.mouth; for (let i = 0; i < 8; i++) G3D.puff(7, b[0] + (b[2] - b[0]) * (i + 0.5) / 8, 0.6, b[3], 1.2, 2.6, -2.2, 3, 1.6); }
    if (f === 'katto') tell('Kattolumet putoavat!', 'Seinän vieressä on pian lunta');
    if (f === 'kattolumi') { sfx('tomahdys', 0.4, 0.6); const b = Y.roof; for (let i = 0; i < 14; i++) G3D.puff(6, b[0] + (b[2] - b[0]) * (i + 0.5) / 14, 1.6, b[1] + 0.6, 0, 0.5, 1.6, 2.4, 1.6); }
    if (f === 'tuuli') { tell('Tuulenpuuska!', 'Lunta tuiskuaa takaisin', 2.5); sfx('tuuli', 0.3); }
    if (f === 'autolahtee') { tell('Auto lähtee', n > 0 ? 'Katolta putoaa lunta' : 'Harjatulta katolta ei putoa mitään', 2.5); sfx('moottori', 0.2, 0.8); }
    if (f === 'autotulee') { tell('Auto tulee!', 'Se käy vain nopeasti', 2.5); sfx('moottori', 0.2, 0.8); }
    if (f === 'autolumessa') tell('Auto on vielä luminen', 'Harjaa se, niin saat lisää rahaa', 3);
    if (f === 'autopuhdas') { tell('Auto on puhdas!', '+' + brushPay(g.y) + ' € pihan laskuun', 3); sfx('onnistui', 0.3); brushed = true; save('harjattu', true); letGo(); keep(); }
    if (f === 'tukko') { tell('Liittymä tukossa!', 'Auraa se auki, niin saat siitä rahaa', 3); sfx('tomahdys', 0.25, 0.8); }
    if (f === 'auki') sfx('onnistui', 0.25);
    if (f === 'tuut') sfx('torvi', 0.2, 1.3);
    if (f === 'autolumi') { const b = Y.cars[n].box; sfx('tomahdys', 0.25, 1); G3D.puff(26, (b[0] + b[2]) / 2, 1.5, (b[1] + b[3]) / 2, 0, 0.6, -1, 2.6, 1.3); }
    if (f === 'valuu') {   // n, x: the bank's place; z, w: toward the paving
      G3D.puff(5, n, 0.8, x, z * 7, 1, w * 7, 1.6, 1.4); if (g.t - slid > 1 || g.t < slid) { slid = g.t; sfx('tomahdys', 0.3, 0.7); }
      if (warned !== g) { warned = g; tell('Lumikasa valuu takaisin!', 'Työnnä kasa kauemmas reunan yli', 4); }
    }
    if (f === 'loyto') found(g, n, x, z);
    if (f === 'valmis') { over(); return; }
  }
}
// A find pays at once. The yard's own thing goes to the collection the first time, and is worth less after.
function found(g, n, x, z) {
  const own = n === 0, fresh = own && !things.includes(g.y), pay = worth(g.y, fresh);
  money += pay; g.extra += pay;
  if (fresh) { things.push(g.y); save('loydot', things); }
  coins.push({ n: pay, t: -0.5, x, z, pic: own ? FINDS[g.y][0] : '🪙' });
  if (fresh) tell(FINDS[g.y][1] + ' löytyi!', 'Kokoelma ' + things.length + '/' + FINDS.length, 3);
  sfx(own ? 'onnistui' : 'kello', own ? 0.3 : 0.2); keep();
}
function over() {
  const g = game, o = g.over, road = isRoad(g.y), first = g.y + 2 > open_ && g.y + 1 < PIHAT;
  money += o.clean + o.fast + o.cars + o.gates; if (first) { open_ = g.y + 2; save('pihat', open_); }
  if (o.stars > (stars[g.y + 1] || 0)) { stars[g.y + 1] = o.stars; save('tahdet', stars); }
  if (!road) { tool = g.tool; save('valine', TOOLS[tool].id); } keep();
  mode = 'end'; letGo(); quiet(); hideAll(); show('end', true); hud(); sfx('voitto', 0.3);
  const lastYard = g.y === PIHAT - 1 || g.y === YARDS.length - 1; yard = lastYard ? g.y : g.y + 1;
  $('end').querySelector('h1').textContent = road ? 'Tie on valmis!' : 'Piha on valmis!';
  $('endTahdet').textContent = '⭐'.repeat(o.stars) + '☆'.repeat(3 - o.stars);
  $('endNote').textContent = o.stars === 3 ? YARDS[g.y].who + ' kiittää: puhdasta ja nopeasti!' : o.stars === 2 ? 'Puhdasta tuli! Kolmas tähti tulee ajasta ' + clock_(YARDS[g.y].par) + '.' : 'Toinen tähti tulee, kun ' + (road ? 'tie' : 'piha') + ' on aivan puhdas.';
  const box = $('lasku'); box.textContent = '';
  for (const [k, v] of [[road ? 'Aurattu lumi' : 'Kolattu lumi', o.base], ...(g.extra ? [['Löydöt', g.extra]] : []), ...(g.roofs.length ? [['Harjatut autot', o.cars]] : []), ...(g.gates.length ? [['Avoimet liittymät', o.gates]] : []), [road ? 'Puhdas tie' : 'Puhdas piha', o.clean], ['Aika ' + clock_(g.t), o.fast], ['Rahaa nyt', money]]) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = k; b.textContent = (k === 'Rahaa nyt' ? '' : '+') + v + ' €'; d.append(a, b); box.append(d); }
  $('seuraava').textContent = lastYard ? 'Uusi lumi: ' + YARDS[yard].name : 'Seuraava: ' + YARDS[yard].name;
  const next = nextTool(), can = next && money >= next.price;
  $('endKauppa').textContent = !next ? '🛒 Kauppa' : can ? '🛒 Osta ' + next.name.toLowerCase() + '!' : '🛒 ' + next.name + ': puuttuu ' + (next.price - money) + ' €';
  $('endKauppa').style.background = can ? '#2f7d46' : '';
}
const nextTool = () => TOOLS.filter(t => !owned.includes(t.id)).sort((a, b) => a.price - b.price)[0];
const clock_ = t => Math.floor(t / 60) + '.' + String(Math.floor(t % 60)).padStart(2, '0');

// ---- Menus and the shop ----
let back = 'menu', shots = null;
function hideAll() { for (const id of ['menu', 'end', 'kauppa', 'aarteet', 'viesti']) show(id, false); note = 0; }
const purse = () => { for (const e of document.querySelectorAll('.kukkaro')) put_(e, money + ' €'); };
let page = null;   // the half of the yards the menu shows; null: the one with the chosen yard
function showMenu() {
  if (game && game.over) game = null;
  if (game) game.brush = -1;
  keep(); mode = 'menu'; letGo(); quiet(); hideAll(); show('menu', true); hud(); purse();
  show('jatka', !!game); if (game) $('jatka').textContent = 'Jatka: ' + YARDS[game.y].name + ' ' + Math.min(100, Math.floor(share(game) / enough(game.y) * 100)) + ' %';
  const box = $('pihat'), at = page === null ? Math.floor(yard / 6) : page; box.textContent = '';
  [...$('sivut').children].forEach((b, i) => b.classList.toggle('on', i === at));
  put_($('aarteille'), '🔍 ' + things.length + '/' + FINDS.length);
  YARDS.forEach((Y, i) => {
    if (Math.floor(i / 6) !== at) return;
    const b = document.createElement('button'), s = document.createElement('small');
    b.textContent = Y.name; s.textContent = !isOpen(i) ? '🔒' : '⭐'.repeat(stars[i + 1] || 0) + '☆'.repeat(3 - (stars[i + 1] || 0)); b.append(s);
    b.disabled = !isOpen(i); b.className = i === yard ? 'on' : '';
    b.addEventListener('click', () => { sfx('valinta', 0.3); yard = i; showMenu(); }); box.append(b);
  });
  $('aloita').textContent = game ? 'Aloita alusta: ' + YARDS[yard].name : isRoad(yard) ? 'Auraamaan!' : 'Kolaamaan!'; $('aloita').classList.toggle('big', !game);
  $('uutta').textContent = at === 2 && !owned.includes('aura') ? 'Teille tarvitaan aura-auto. Osta se kaupasta!' : YARDS[yard].who + ': ”' + YARDS[yard].news + '”';
}
const picture = i => { if (!shots && G3D.ready) shots = G3D.shots(); return shots ? shots[i] : ''; };
function showShop() {
  back = mode === 'end' ? 'end' : 'menu'; hideAll(); show('kauppa', true); mode = back === 'end' ? 'end' : 'menu'; purse();
  const box = $('hylly'); box.textContent = '';
  TOOLS.forEach((t, i) => {
    const b = document.createElement('button'), m = document.createElement('img'), s = document.createElement('span'), d = document.createElement('small'), p = document.createElement('b'), have = owned.includes(t.id);
    m.src = picture(i); m.alt = ''; s.textContent = t.name; d.textContent = t.tell; s.append(d); p.textContent = !have ? t.price + ' €' : t.road ? 'Teille' : i === tool ? 'Käytössä' : 'Ota';
    b.className = i === tool ? 'on' : have ? '' : money >= t.price ? 'voi' : 'kallis'; b.disabled = !have && money < t.price; b.append(m, s, p);
    b.addEventListener('click', () => { if (!buy(i)) return; sfx(have ? 'valinta' : 'onnistui', 0.3); if (have && t.road) { page = 2; showMenu(); page = null; } else showShopAgain(); }); box.append(b);
  });
  const next = TOOLS.indexOf(nextTool()); if (next > 0) box.scrollTop = box.children[next].offsetTop - box.offsetTop - box.clientHeight + box.children[next].offsetHeight + 6;
}
function showThings() {
  hideAll(); show('aarteet', true); const box = $('loydot'); box.textContent = '';
  FINDS.forEach(([pic, name], i) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), have = things.includes(i); b.textContent = have ? pic : '❔'; s.textContent = have ? name : YARDS[i].name; d.className = have ? 'on' : ''; d.append(b, s); box.append(d); });
}
// After a tap in the shop the list stays where it was.
function showShopAgain() { const b = back, y = $('hylly').scrollTop; showShop(); $('hylly').scrollTop = y; back = b; }
// Takes a tool to use, and pays for it first when it is new. False: too little money.
function buy(i) {
  const t = TOOLS[i];
  if (!owned.includes(t.id)) { if (money < t.price) return false; money -= t.price; owned.push(t.id); save('raha', money); save('valineet', owned); }
  if (t.road) return true;   // it waits for the roads; the yards' tool stays in hand
  tool = i; save('valine', t.id);
  if (game && !game.over) { swap(game, i); keep(); }
  return true;
}
function change() {
  const g = game; if (mode !== 'play' || !g) return;
  for (let i = (g.tool + 1) % TOOLS.length; i !== g.tool; i = (i + 1) % TOOLS.length) if (owned.includes(TOOLS[i].id)) {
    if (!swap(g, i)) continue;
    tool = i; save('valine', TOOLS[i].id); sfx('naksu', 0.3); tell(TOOLS[i].name, '', 1); hud(); return;
  }
  tell('Ei mahdu tähän', 'Vaihda väljemmässä paikassa', 1.5); sfx('puu', 0.3);
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('jatka', () => play(false)); tap('aloita', () => play(true)); tap('tauko', showMenu); tap('kauppaan', showShop); tap('endKauppa', showShop);
tap('aarteille', showThings); tap('aarteista', showMenu);
[...$('sivut').children].forEach((b, i) => b.addEventListener('click', () => { sfx('valinta', 0.3); page = i; showMenu(); page = null; }));
tap('kaupasta', () => { if (back === 'end') { hideAll(); show('end', true); put_($('lasku').lastChild.lastChild, money + ' €'); $('endKauppa').textContent = '🛒 Kauppa'; $('endKauppa').style.background = ''; } else showMenu(); });
tap('seuraava', () => play(true)); tap('valikko', showMenu); tap('valmis', () => { if (mode === 'play') { finish(game); events_(); } });
$('vaihda').addEventListener('click', change);
$('harjaa').addEventListener('click', () => { if (mode !== 'play') return; sfx('naksu', 0.3); brush(game.brush >= 0 ? -1 : carNear(game)); });

// ---- What the screen tells: written only when it changes ----
let face = -1, pipeAt = '';
function hud() {
  const g = game, play_ = mode === 'play' && !!g, busy = play_ && g.brush >= 0, on = play_ && !busy, car = on ? carNear(g) : -1;
  show('hud', play_); show('tauko', play_); show('harjaa', busy || car >= 0); show('vaihda', on && !isRoad(g.y) && owned.some((id, i) => i && id !== 'aura')); show('suutin', on && !!TOOLS[g.tool].toss); show('valmis', on && share(g) >= DONE && calm(g));
  if (!play_) return;
  nozzle.classList.toggle('aura', isRoad(g.y)); nozzle.setAttribute('aria-label', isRoad(g.y) ? 'Käännä auran terä' : 'Käännä lingon putkea');
  if (busy || car >= 0) { const [b, t] = $('harjaa').children; $('harjaa').classList.toggle('kesken', busy); put_(b, busy ? '✕' : '🧹'); put_(t, busy ? 'Lopeta' : 'Harjaa'); }
  const p = Math.floor(share(g) / enough(g.y) * 100); put_($('raha'), money + ' €'); put_($('osuus'), Math.min(100, p) + ' %'); $('palkki').firstChild.style.width = Math.min(100, p) + '%';
  if (face !== g.tool && owned.length > 1) { const src = picture(g.tool); if (src) { $('vaihda').firstChild.src = src; face = g.tool; } }
  if (TOOLS[g.tool].toss) { const deg = (x, z) => Math.round(Math.atan2(x, -z) * 180 / Math.PI), to = deg(...toward(g)), front = deg(Math.sin(g.a), Math.cos(g.a)), at = to + ' ' + front; if (at !== pipeAt) { pipeAt = at; nozzle.firstChild.style.transform = 'rotate(' + to + 'deg) translateY(-30px)'; nozzle.style.setProperty('--eteen', front - 90 + 'deg'); } }
}
const text = (t, x, y, size, col) => { cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(3, size / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(16,40,72,.9)'; cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function overlay(g, dt) {
  if (g.brush >= 0) { if (!brushed && !(hand && hand.used)) text('Pyyhi lumi pois sormella', W / 2, H * (LAND ? 0.9 : 0.86), 20); }
  else autos(YARDS[g.y]).forEach((b, n) => { if (!dirty(g, n)) return; const [u, v] = G3D.at((b[0] + b[2]) / 2, 2.1, (b[1] + b[3]) / 2); text('🧹 +' + brushPay(g.y) + ' €', u * W, v * H, 17, '#ffd23f'); });
  g.gates.forEach((q, n) => { const b = YARDS[g.y].gates[n], [u, v] = G3D.at((b[0] + b[2]) / 2, 0.6, (b[1] + b[3]) / 2); text(g.shut[n] ? 'Tukossa!' : '🏠 +' + gatePay(g.y) + ' €', u * W, v * H, 16, g.shut[n] ? '#ff9a8a' : '#ffd23f'); });
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(24,52,88,.5)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(24,52,88,.55)'); }
  else if (!taught && g.brush < 0) { text('Vedä sormella', W / 2, H * 0.78, 22); text('ja työnnä lumi reunan yli', W / 2, H * 0.78 + 25, 16); }
  coins = coins.filter(q => (q.t += dt) < 1.1);
  for (const q of coins) { const [u, v] = G3D.at(q.x, 0.9, q.z); cx.globalAlpha = clamp(2.4 - q.t * 2.2, 0, 1); text('+' + q.n + ' €', u * W, v * H - q.t * 46, 21, '#ffd23f'); if (q.pic) text(q.pic, u * W, v * H - q.t * 46 - 34, 38); cx.globalAlpha = 1; }
  // Near the end an arrow at the edge points to the snow left out of sight.
  if (!find) return;
  const [u, v] = G3D.at(find[0], 0.3, find[1]), x = u * W, y = v * H, m = 30, top = LAND ? 70 : 130;
  if (x > m / 2 && x < W - m / 2 && y > 60 && y < H - m / 2) return;
  cx.save(); cx.translate(clamp(x, m, W - m), clamp(y, top, H - m)); cx.rotate(Math.atan2(y - H / 2, x - W / 2)); cx.beginPath(); cx.moveTo(20, 0); cx.lineTo(-12, -16); cx.lineTo(-5, 0); cx.lineTo(-12, 16); cx.closePath(); cx.lineWidth = 6; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(16,40,72,.9)'; cx.stroke(); cx.fillStyle = '#ff9a1f'; cx.fill(); cx.restore();
}

// ---- The main loop ----
let prevT = 0;
const demos = {}, lerp = (a, b, k) => a + (b - a) * k;
function tick() {
  const g = game, T = TOOLS[g.tool]; last = { x: g.x, z: g.z, a: g.a }; g.spill = 0; g.land = null;
  if (T.toss && !T.road) turnPipe();
  step(g, ...(g.brush < 0 ? stickInput() : [0, 0]));
  const s = Math.sin(g.a), k = Math.cos(g.a), bx = g.x + s * T.reach, bz = g.z + k * T.reach;
  stride += Math.hypot(g.x - last.x, g.z - last.z); if (stride > 1) { stride = 0; if (!T.drive) sfx('lumi', 0.12, 0.9 + Math.random() * 0.2); }
  if (g.spill > 0.0015 && Math.random() < 0.5) for (const q of [-1, 1]) G3D.puff(1, bx + k * q * T.w / 2, 0.25, bz - s * q * T.w / 2, k * q * 1.2, 1.3, -s * q * 1.2, 1, 0.8);
  // The thrown snow flies in an arc to where the rules put it.
  // The truck's comes off the whole blade as a wave.
  if (T.road) { if (g.toss > 0.002 && g.land) for (let i = 0; i < 6; i++) { const q = (Math.random() - 0.4) * T.w * g.side * 0.8, x = bx + k * q, z = bz - s * q, t = 0.5 + Math.random() * 0.25; G3D.puff(1, x, 0.5, z, (g.land[0] - x) / t + s * g.v * 0.3, 4.5 * t, (g.land[1] - z) / t + k * g.v * 0.3, 1.8, 3.4); } }
  else if (g.toss > 0.0008 && g.land && Math.random() < 0.9) { const t = 0.85; G3D.puff(3, bx, 1.2, bz, (g.land[0] - bx) / t, 2.5, (g.land[1] - bz) / t, 1.4, 1.1); }
  if (g.load > 0 && Math.abs(g.v) > 1) { grit += STEP; if (grit > 0.5) { grit = 0; sfx('hiekka', 0.05, 0.6); } }
  // A bank shoved farther out rolls ahead of the tool; one about to slide drops crumbs first.
  if (g.shove > 0.002) { if (Math.random() < 0.3) G3D.puff(1, bx + s * 0.4, 0.5, bz + k * 0.4, s * 1.4, 1.5, k * 1.4, 1.6, 1); if ((grit += STEP) > 0.4) { grit = 0; sfx('hiekka', 0.12, 0.8); } }
  for (const [i, age] of g.slip) if (Math.random() < (age < WARN ? 0.12 : 0.2)) G3D.puff(1, (i % g.nx + 0.5) * CELL, 0.75, (Math.floor(i / g.nx) + 0.5) * CELL, 0, 0.8, 0, 1.4, 0.8);
  if (g.grind && Math.random() < 0.06) { sfx('rouske', 0.12); G3D.puff(3, bx, 0.3, bz, 0, 1.4, 0, 2, 0.7); }
  if (!taught && g.best > 0.3) { taught = true; save('osattu', true); }
  if (T.toss && !T.road) motor('humina', 0.1 + Math.min(0.1, g.toss * 10), 1.1 + Math.min(0.4, g.toss * 25)); else if (T.drive && g.brush < 0) motor('moottori', 0.08 + Math.abs(g.v) * 0.015, 0.7 + Math.abs(g.v) * 0.16); else motor('', 0, 1);
  if (roar && (g.plough >= TRUCK || g.plough < 0)) { roar.stop(); roar = null; } else if (roar) roar.set({ vol: 0.2 * (1 - Math.abs(g.plough / TRUCK * 2 - 1)) + 0.03, rate: 0.6 });
  if (g.fx.length) events_();
}
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) show('vika', true);
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    acc += dt; while (acc >= STEP && mode === 'play') { acc -= STEP; tick(); }
    if (note > 0 && (note -= dt) <= 0) show('viesti', false);
    if (mode === 'play') { if ((findT -= dt) < 0) { findT = 0.3; find = share(game) > 0.85 ? nearest(game) : null; } if ((saveT += dt) > 3) keep(); }
    hud();
  }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (!G3D.ready) return;
  // Behind the menu lies the chosen yard, as it is before the work.
  const menu = mode === 'menu', g = menu && !(game && game.y === yard) ? demos[yard] || (demos[yard] = newRound(yard, tool, 7)) : game, k = last && !menu ? clamp(acc / STEP, 0, 1) : 1, o = menu ? g : last || g;
  G3D.brush = mode === 'play' && g.brush >= 0 && hand ? hand.at : null;
  G3D.draw(g, { x: lerp(o.x, g.x, k), z: lerp(o.z, g.z, k), a: o.a + wrap(g.a - o.a) * k }, t, menu, !!YARDS[g.y].falls && (menu || g.fallen < YARDS[g.y].falls), mode === 'play' ? find : null);
  if (mode === 'play') overlay(g, dt);
}
onResize(); showMenu();
requestAnimationFrame(frame);
