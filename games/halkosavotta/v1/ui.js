'use strict';
// Halkosavotta: the finger, the menus, the shop, the saves, the sounds and the main loop.
const c = document.getElementById('c'), cx = c.getContext('2d'), $ = id => document.getElementById(id);
let W = 360, H = 640, DPR = 1, LAND = false, wasLand = null;
function onResize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const r = c.getBoundingClientRect(); W = r.width || innerWidth; H = r.height || innerHeight;
  c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); LAND = W > H; document.body.classList.toggle('land', LAND); G3D.resize();
  if (LAND !== wasLand) { wasLand = LAND; letGo(); }
}
addEventListener('resize', onResize);
if (window.visualViewport) visualViewport.addEventListener('resize', onResize);
if (window.ResizeObserver) new ResizeObserver(onResize).observe(c);

// ---- Saves (ai-pelit:halkosavotta:*): money, tools owned, orders open, stars, the round under way ----
const KEY = 'ai-pelit:halkosavotta:';
function load_(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const whole = (v, d) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : d), list = v => (Array.isArray(v) ? v : []);
let money = whole(load_('raha', 0), 0), open_ = clamp(whole(load_('tilaukset', 1), 1), 1, JOBS.length), known = list(load_('osattu', []));
let owned = list(load_('valineet', [])); owned = SHOP.filter(t => t.price && owned.includes(t.id)).map(t => t.id);
let stars = load_('tahdet', {}); if (!stars || typeof stars !== 'object' || Array.isArray(stars)) stars = {};
while (open_ < JOBS.length && stars[open_] > 0) open_++;
let game = unpack(load_('kesken', null), owned), job = game ? Math.min(game.y, open_ - 1) : open_ - 1, mode = 'menu', saveT = 0;
// The money and the round are written together, so a reload can never pay for the same order twice.
function keep() { save('raha', money); save('kesken', game && !game.over ? pack(game) : null); saveT = 0; }
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });
const learnt = k => known.includes(k), learn = k => { if (!learnt(k)) { known.push(k); save('osattu', known); } };

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['valinta', 'onnistui', 'voitto', 'tomahdys', 'naksu', 'puu', 'pop', 'suhahdus', 'rouske', 'narina', 'ruoho', 'askel', 'hiekka', 'lasku', 'kartti', 'moottori', 'rullaus']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
const loops = {}; function hum(name, vol, rate) { if (!vol) { if (loops[name]) { loops[name].stop(); delete loops[name]; } return; } if (!loops[name] && S) loops[name] = S.loop(name, { vol, rate }); if (loops[name]) loops[name].set({ vol, rate }); }
const hush = () => { hum('moottori', 0); hum('kartti', 0); };

window.OUTFIT = window.AiPelitAsut3d && AiPelitAsut3d.setup({ default: 'punainen', button: 'asu', change(o) { window.OUTFIT = o; G3D.dress(o); } });

// ---- The finger: a thumb anywhere walks or drives; at a job it does the work ----
const STICK = 50;
let stick = null, hand = null, pressT = 0;   // hand: the finger at a job; pressT: seconds until the machine's wedge is through
function letGo() { stick = hand = null; G3D.carry = null; G3D.sawX = 0; }
const size = () => Math.min(W, H) / 360;   // a stroke is as long on a big screen as on a small one
const motor = () => !!best(game, 'saha').motor;
const slotAt = (x, y) => (y > slots().y - 16 ? Math.floor((x - slots().x) / slots().w) : -1);
const slots = () => ({ x: 8, y: H - (LAND ? 104 : 124), w: (W - 122) / 3, h: 96 });
const onLog = e => { const [x, z] = G3D.onFloor(e.clientX / W, e.clientY / H, TOP); return [(x - BLOCK[0]) / LOGR, (z - BLOCK[1]) / LOGR]; };
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || stick || hand || !game || game.over) return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  const at = game.at, p = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
  if (!at) { stick = p; return; }
  hand = { ...p, t: e.timeStamp, way: 0, run: 0, axis: at.k === 'fell' ? 'saw' : '', off: 0, push: 0 };
  if (at.k === 'fell' && at.ph === 'aim') point(e);
  if (at.k === 'fell' && at.ph === 'hung') { shove(game); events_(); }
  if (at.k === 'split') { hand.from = onLog(e); hand.inside = Math.hypot(...hand.from) < 1; }
  if (at.k === 'stack') { const i = slotAt(e.clientX, e.clientY); if (i >= 0 && i < 3 && game.offer[i]) { hand.slot = i; sfx('naksu', 0.2, 0.9); carry(e); } }
});
function point(e) { const t = game.trees[game.at.n], [x, z] = G3D.onFloor(e.clientX / W, e.clientY / H, 0); if (Math.hypot(x - t.x, z - t.z) > 0.7) aim(game, Math.atan2(x - t.x, z - t.z)); }
function carry(e) {
  const s = game.offer[hand.slot], [x, y] = G3D.onPile(e.clientX / W, (e.clientY - 64) / H), left = SHED[0] - COLS * CELLW / 2, up = e.clientY < slots().y - 6;
  hand.col = up && Math.abs(x - SHED[0]) < 1.5 ? clamp(Math.round((x - left) / CELLW - s.length / 2), 0, COLS - s.length) : -1;
  G3D.carry = { s, x: hand.col < 0 ? x : left + (hand.col + s.length / 2) * CELLW, y: Math.max(0.14, y) };
}
c.addEventListener('pointermove', e => {
  if (stick && e.pointerId === stick.id) {
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), m = STICK * 1.5; if (d > m) { stick.x0 = stick.x - dx / d * m; stick.y0 = stick.y - dy / d * m; } return;
  }
  if (!hand || e.pointerId !== hand.id || mode !== 'play' || !game.at) return;
  const at = game.at, dx = e.clientX - hand.x, dy = e.clientY - hand.y; hand.x = e.clientX; hand.y = e.clientY;
  if (at.k === 'fell' && at.ph === 'aim') point(e);
  if (at.k === 'fell' && at.ph === 'saw') { if (motor()) hand.push = Math.hypot(hand.x - hand.x0, hand.y - hand.y0) / 90 / size(); else sawing(dx); }
  if (at.k === 'saw' && game.horse) {
    // Sideways moves the saw along the trunk, up and down cuts. Once the teeth are in, only the cutting is left.
    const free = game.horse.cut === 0; hand.off = Math.abs(dx) > Math.abs(dy) ? 0 : hand.off + Math.abs(dy);
    if (free && hand.off < 16) { const [u] = G3D.at(HORSE[0], 0.9, HORSE[1]), [v] = G3D.at(HORSE[0] + 1, 0.9, HORSE[1]); slide(game, dx / W / (v - u)); hand.y0 = hand.y; hand.push = 0; if (Math.abs(dx) > 2) learn('paikka'); }
    else if (motor()) hand.push = Math.max(0, hand.y - hand.y0) / 90 / size(); else sawing(dy);
  }
  if (at.k === 'split' && game.block && !hand.done) {
    const q = onLog(e);
    if (best(game, 'kirves').wedge) { if (pressT <= 0) nudge(game, q[0] - hand.from[0], q[1] - hand.from[1]); hand.from = q; }
    else if (Math.hypot(...q) < 1) hand.inside = true; else if (hand.inside) blow(e, q);
  }
  if (at.k === 'stack' && hand.slot !== undefined) carry(e);
  events_();
});
// One finger movement of the hand saw; the saw in the picture follows it.
function sawing(d) {
  if (!d) return; const way = Math.sign(d); if (way !== hand.way) { if (hand.run > 30) sfx('rouske', 0.07, way > 0 ? 0.62 : 0.72); hand.way = way; hand.run = 0; } hand.run += Math.abs(d) / size();
  G3D.sawX = clamp(G3D.sawX + d / 60 / size(), -1, 1); if (stroke(game, Math.abs(d) / size(), hand.run) > 0) dust();
}
function dust() {
  const g = game, at = g.at; if (!at || Math.random() > 0.35) return;
  if (at.k === 'fell') { const t = g.trees[at.n]; G3D.puff(1, t.x, 0.42, t.z, { wild: 1, vy: 0.4, life: 0.7, size: 0.5, colors: ['#ecc98f'] }); } else if (g.horse) G3D.puff(1, HORSE[0] - 0.72 + g.horse.pos, 0.8, HORSE[1] + 0.1, { wild: 0.8, life: 0.7, size: 0.5, colors: ['#ecc98f'] });
}
function blow(e, q) {
  const fast = Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) / size() / Math.max(30, e.timeStamp - hand.t), did = chop(game, ...hand.from, ...q, fast); hand.done = true;
  if (did) { G3D.swing(Math.atan2(q[1] - hand.from[1], q[0] - hand.from[0])); learn('halko'); } else tell('Ohi!', 'Vedä pölkyn yli', 1.2);
}
for (const kind of ['pointerup', 'pointercancel']) c.addEventListener(kind, e => {
  if (stick && e.pointerId === stick.id) stick = null; if (!hand || e.pointerId !== hand.id) return;
  if (kind === 'pointerup' && mode === 'play' && game.at) {
    const at = game.at;
    if (at.k === 'split' && game.block) { if (best(game, 'kirves').wedge) { if (pressT <= 0) { pressT = 0.27; G3D.press(); sfx('narina', 0.12, 1.4); } } else if (!hand.done && Math.hypot(e.clientX - hand.x0, e.clientY - hand.y0) > 40) blow(e, onLog(e)); }
    if (at.k === 'stack' && hand.slot !== undefined) { carry(e); if (hand.col >= 0 && drop(game, hand.slot, hand.col)) learn('pino'); }
  }
  hand = null; G3D.carry = null; if (game) events_();
});
function stickInput() { if (!stick) return [0, 0]; const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy); return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy]; }

// ---- The round ----
let acc = 0, last = null, note = 0, stride = 0, endT = 0, words = [];
const show = (id, on) => { if ($(id).hidden === on) $(id).hidden = !on; }, put_ = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function tell(big, small, t) { const [b, s] = $('viesti').children; put_(b, big); put_(s, small || ''); note = t || 3; show('viesti', true); }
const cheer = (t, x, y, z, col) => words.push({ t: 0, s: t, x, y, z, col });
function play(fresh) {
  if (fresh || !game || game.over) { game = newRound(job, owned, Math.floor(Math.random() * 1000) + 1); tell(JOBS[job].name, JOBS[job].news, 4.5); }
  mode = 'play'; last = null; acc = 0; endT = pressT = 0; words = []; letGo(); hideAll(note > 0); keep(); hud();
}
function events_() {
  const g = game;
  for (const [f, a, b] of g.fx.splice(0)) {
    if (f === 'kaatuu') { sfx('narina', 0.3, 0.8); letGo(); learn('kaato'); }
    if (f === 'kaatui') { G3D.thud(g.trees[a]); const t = g.trees[a], leaf = { koivu: ['#b9c94c', '#d8c13f'], kuusi: ['#2f5d3f', '#4a7f58'], manty: ['#4f7a4a', '#5d8a52'] }[t.k]; sfx('tomahdys', 0.45, 0.7); sfx('ruoho', 0.25, 0.7); for (let i = 0; i < 6; i++) G3D.puff(14, t.tx + Math.sin(t.a) * (i * 0.6 - 0.6), 0.5, t.tz + Math.cos(t.a) * (i * 0.6 - 0.6), { wide: 2, wild: 2.4, vy: 1.8, life: 1.3, size: 1.6, colors: leaf }); keep(); if (wanted(g) > 0 && learnt('ajo')) tell('Kaatui!', wanted(g) === 1 ? 'Vielä yksi puu' : 'Vielä ' + wanted(g) + ' puuta', 2); else if (!learnt('ajo')) tell('Kaatui!', wanted(g) > 0 ? 'Vielä yksi, sitten haetaan traktori' : 'Hae traktori ja aja rungon viereen', 3.5); }
    if (f === 'konkelo') { sfx('puu', 0.35, 0.7); tell('Puu jäi konkeloon', 'Napauta ja tönäise se alas', 3); }
    if (f === 'tönäisy') sfx('puu', 0.25, 0.8 + Math.random() * 0.2);
    if (f === 'jumi') { sfx('narina', 0.25, 0.6); tell('Terä jumittaa', 'Paina vähän kevyemmin', 1.6); }
    if (f === 'kyytiin') { sfx('puu', 0.3, 0.7); learn('ajo'); const n = load(g).length, cap = best(g, 'karry').cap; if (n >= cap) tell('Kärry on täynnä', 'Aja pihaan', 2); keep(); }
    if (f === 'purku') { sfx('lasku', 0.3, 0.6); sfx('puu', 0.3, 0.6); if (!learnt('purku')) tell('Rungot ovat pihassa', 'Nouse kyydistä ja mene sahapukille', 3.5); learn('purku'); keep(); }
    if (f === 'kuoppa') sfx('lasku', clamp(a * 0.06, 0.05, 0.25), 0.7);
    if (f === 'putosi') { sfx('tomahdys', 0.35, 0.8); tell('Runko putosi!', 'Aja kuoppien yli hiljaa. Voit lastata sen uudelleen.', 3.5); keep(); }
    // The finger is lifted between logs, so a stroke that runs over does not start the next cut in a wrong place.
    if (f === 'pölkky') { G3D.cutOff(); sfx('tomahdys', 0.25, 1.2); hand = null; cheer(a > 0.97 ? 'Tasan!' : a > 0.6 ? 'Melkein tasan' : g.logs[g.logs.length - 1].len > T_ ? 'Pitkä pölkky' : 'Lyhyt pölkky', HORSE[0] - 0.3, 1.2, HORSE[1], a > 0.97 ? '#ffd23f' : '#fff'); learn('pölkky'); if (a > 0.97) sfx('onnistui', 0.12, 1.2); }
    if (f === 'pätkitty') { sfx('onnistui', 0.25); if (!g.at) { letGo(); tell('Rungot on pätkitty!', 'Seuraavaksi pilkotaan', 2.5); } keep(); }
    if (f === 'halki') { G3D.shake(0.03); sfx('puu', 0.4, 0.9 + Math.random() * 0.2); sfx('naksu', 0.2, 0.7); G3D.puff(9, BLOCK[0], TOP, BLOCK[1], { wild: 2.2, vy: 1.4, life: 0.7, size: 0.7, colors: ['#ecc98f', '#dcae6c'] }); }
    if (f === 'jäi') { sfx('tomahdys', 0.3, 1.1); cheer(a.knot ? 'Oksa!' : a.along ? 'Lyö uudestaan' : 'Osu halkeamaan', BLOCK[0], 1.3, BLOCK[1], '#fff'); }
    if (f === 'pilkottu') { G3D.burst(b, !g.logs.length); if (!g.logs.length) sfx('suhahdus', 0.2, 0.8); sfx('lasku', 0.16, 1.1); cheer(a > 0.97 ? 'Hyvät halot!' : a > 0.7 ? 'Halkoja!' : 'Vähän sälettä', BLOCK[0], 1.3, BLOCK[1], a > 0.97 ? '#ffd23f' : '#fff'); if (!g.logs.length) { letGo(); tell('Pölkyt on pilkottu!', count(g, 1, 2, 3, 4) || wanted(g) > 0 ? '' : 'Enää pinoaminen', 2.5); } keep(); }
    if (f === 'pinoon') { sfx('puu', 0.25, 1.1 + Math.random() * 0.2); sfx('lasku', 0.12, 1.2); }
    if (f === 'valui') { G3D.spill(a); sfx('lasku', 0.3, 0.7); tell('Pino valui', 'Pidä se tasaisena', 1.8); }
    if (f === 'valmis') { letGo(); endT = 1.7; sfx('voitto', 0.3); tell('Pino on valmis!', '', 1.7); pay(); }
  }
  if (g.at && g.at.k === 'stack' && !g.pool.length && !g.over) { leave(g); letGo(); tell('Halot on pinottu', g.logs.length || g.block || count(g, 2, 3, 4) ? '' : 'Lisää puita metsästä', 2.5); keep(); }
}
// The order's money comes at once, so a reload during the last seconds loses nothing.
function pay() { const g = game, o = g.over; money += o.base + o.good; const firstTime = g.y + 2 > open_ && g.y + 1 < JOBS.length; if (firstTime) { open_ = g.y + 2; save('tilaukset', open_); } if (o.stars > (stars[g.y + 1] || 0)) { stars[g.y + 1] = o.stars; save('tahdet', stars); } keep(); }
function over() {
  const g = game, o = g.over; mode = 'end'; endT = 0; hush(); hideAll(); show('end', true); hud(); purse();
  const lastJob = g.y === JOBS.length - 1; job = lastJob ? g.y : g.y + 1; put_($('endTahdet'), '⭐'.repeat(o.stars) + '☆'.repeat(3 - o.stars));
  const weak = [[o.log, 'Tasaisemmat pölkyt toisivat lisää.'], [o.halko, 'Lyö keskeltä, niin halot ovat tasakokoisia.'], [o.pile, 'Suorempi pino toisi lisää.']].sort((a, b) => a[0] - b[0])[0];
  put_($('endNote'), JOBS[g.y].who + ' kiittää! ' + (o.stars === 3 ? 'Hienoa työtä.' : weak[1]));
  const box = $('lasku'), pc = v => Math.round(v * 100) + ' %'; box.textContent = '';
  for (const [k, v] of [['🪚 Tasaiset pölkyt', pc(o.log)], ['🪓 Hyvät halot', pc(o.halko)], ['🪵 Suora pino', pc(o.pile)], ['Tilaus', '+' + o.base + ' €'], ['Hyvä työ', '+' + o.good + ' €'], ['Rahaa nyt', money + ' €']]) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = k; b.textContent = v; d.append(a, b); box.append(d); }
  put_($('seuraava'), lastJob ? 'Tee uudelleen' : 'Seuraava: ' + JOBS[job].name); shopHint();
}
function shopHint() { const next = SHOP.filter(t => t.price && !owned.includes(t.id)).sort((a, b) => a.price - b.price)[0], can = next && money >= next.price; put_($('endKauppa'), !next ? '🛒 Kauppa' : can ? '🛒 Osta ' + next.name.toLowerCase() + '!' : '🛒 ' + next.name + ': puuttuu ' + (next.price - money) + ' €'); $('endKauppa').style.background = can ? '#2f7d46' : ''; }

// ---- Menus and the shop ----
let back = 'menu', shots = null;
function hideAll(keepNote) { for (const id of ['menu', 'end', 'kauppa']) show(id, false); if (!keepNote) { show('viesti', false); note = 0; } }
const purse = () => { for (const e of document.querySelectorAll('.kukkaro')) put_(e, money + ' €'); };
function showMenu() {
  if (game && game.over) game = null;
  keep(); mode = 'menu'; letGo(); hush(); hideAll(); show('menu', true); hud(); purse();
  show('jatka', !!game); if (game) put_($('jatka'), 'Jatka: ' + JOBS[game.y].name + ' ' + Math.floor(share(game) * 100) + ' %');
  const box = $('tilaukset'); box.textContent = '';
  JOBS.forEach((Y, i) => {
    const b = document.createElement('button'), s = document.createElement('small'), n = stars[i + 1] || 0; b.textContent = Y.name; s.textContent = i >= open_ ? '🔒' : '⭐'.repeat(n) + '☆'.repeat(3 - n); b.append(s);
    b.disabled = i >= open_; b.className = i === job ? 'on' : ''; b.addEventListener('click', () => { sfx('valinta', 0.3); job = i; showMenu(); }); box.append(b);
  });
  put_($('aloita'), game ? 'Aloita alusta: ' + JOBS[job].name : 'Metsään!'); $('aloita').classList.toggle('big', !game);
  put_($('uutta'), JOBS[job].who + ': ”' + JOBS[job].news + '”');
}
const picture = id => { if (!shots && G3D.ready) shots = G3D.shots(); return shots ? shots[id] : ''; };
function showShop() {
  back = mode === 'end' ? 'end' : 'menu'; hideAll(); show('kauppa', true); purse(); const box = $('hylly'); box.textContent = '';
  for (const t of SHOP) {
    const b = document.createElement('button'), m = document.createElement('img'), s = document.createElement('span'), d = document.createElement('small'), p = document.createElement('b'), have = !t.price || owned.includes(t.id), use = have && best({ own: START.concat(owned) }, t.line) === t;
    m.src = picture(t.id); m.alt = ''; s.textContent = t.name; d.textContent = t.tell; s.append(d); p.textContent = !have ? t.price + ' €' : use ? 'Käytössä' : 'Oma';
    b.dataset.id = t.id; b.className = use ? 'on' : have ? '' : money >= t.price ? 'voi' : 'kallis'; b.disabled = have || money < t.price; b.append(m, s, p);
    b.addEventListener('click', () => { if (!buy(t)) return; sfx('onnistui', 0.3); const y = box.scrollTop, was = back; showShop(); back = was; box.scrollTop = y; }); box.append(b);
  }
}
// Pays for a tool and takes it to use at once, in the round under way too. False: too little money, or owned already.
function buy(t) {
  if (!t.price || owned.includes(t.id) || money < t.price) return false;
  money -= t.price; owned.push(t.id); owned = SHOP.filter(q => owned.includes(q.id)).map(q => q.id); save('valineet', owned); if (game) game.own = START.concat(owned); keep(); return true;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('jatka', () => play(false)); tap('aloita', () => play(true)); tap('tauko', showMenu); tap('kauppaan', showShop); tap('endKauppa', showShop); tap('seuraava', () => play(true)); tap('valikko', showMenu);
tap('kaupasta', () => { if (back === 'end') { hideAll(); show('end', true); purse(); put_($('lasku').lastChild.lastChild, money + ' €'); shopHint(); } else showMenu(); });
$('toimi').addEventListener('click', () => {
  if (mode !== 'play' || game.over) return; const g = game; letGo();
  if (g.at) { if (g.at.ph === 'aim' && !startCut(g)) tell('Traktori on tiellä', 'Käännä suuntaa', 1.8); else sfx('naksu', 0.3); hud(); return; }
  const d = act(g); if (d) { sfx('naksu', 0.3); if (d.k !== 'load' && d.k !== 'unload') { note = 0; show('viesti', false); } if (d.k === 'drive' && !learnt('ajo')) tell('Vedä sormella ja aja', 'Suoraan taakse vetämällä se peruuttaa', 3.5); keep(); } events_(); hud();
});
$('nouse').addEventListener('click', () => { if (mode !== 'play' || game.over) return; sfx('naksu', 0.3); letGo(); if (game.at) leave(game); else getOff(game); pressT = 0; keep(); hud(); });

// ---- What the screen tells: written only when it changes ----
const DO = { fell: ['🌲', 'Kaada'], drive: ['🚜', 'Kyytiin'], load: ['🪵', 'Lastaa'], unload: ['⬇️', 'Pura'], saw: ['🪚', 'Pätki'], split: ['🪓', 'Pilko'], stack: ['🧱', 'Pinoa'] };
const STAGES = { kaato: ['🌲', 'Kaato'], ajo: ['🚜', 'Kuljetus'], saha: ['🪚', 'Pätkintä'], halko: ['🪓', 'Pilkonta'], pino: ['🪵', 'Pinoaminen'] };
function hint(g) {
  const q = g.at; if (!q) { const t = todo(g); return t ? t[2] : ''; }
  if (q.k === 'fell') return { aim: 'Vedä nuoli kaatosuuntaan', saw: motor() ? 'Paina ja vedä sivulle' : 'Sahaa pitkin vedoin sivulle', fall: 'Puu kaatuu!', hung: 'Napauta ja tönäise' }[q.ph];
  if (q.k === 'saw') return !g.horse ? '' : g.horse.cut > 0 || (learnt('paikka') && hand && hand.off > 0) ? (motor() ? 'Paina alaspäin' : 'Sahaa ylös ja alas') : !g.horse.last || best(g, 'saha').tape ? 'Siirrä saha mitan päähän' : 'Yhtä pitkä kuin edellinen';
  if (q.k === 'split') return best(g, 'kirves').wedge ? 'Vedä pölkky ristin alle ja päästä' : g.block && g.block.P.length > 1 ? 'Halkaise puolikkaat poikki' : 'Pyyhkäise halkeamaa pitkin';
  return 'Vedä sylillinen pinoon';
}
function hud() {
  const g = game, on = mode === 'play' && !!g, d = on ? deed(g) : null, aiming = on && g.at && g.at.ph === 'aim', free = on && !g.over && (g.on ? still(g) || !d : !!g.at && g.at.ph !== 'fall');
  document.body.classList.toggle('lahella', on && !!g.at); show('hud', on); show('tauko', on); show('toimi', on && (!!d || !!aiming)); show('nouse', free); $('nouse').classList.toggle('alhaalla', !d && !aiming); if (!on) return;
  const [b, t] = $('toimi').children, w = aiming ? ['🪚', 'Sahaa'] : d ? DO[d.k] : ['', '']; put_(b, w[0]); put_(t, w[1]);
  const [nb, nt] = $('nouse').children; put_(nb, g.at ? '✕' : '🚶'); put_(nt, g.at ? 'Lopeta' : 'Nouse'); put_($('ohje'), g.over ? 'Valmis!' : hint(g));
  const p = Math.floor(share(g) * 100 + 1e-6); put_($('osuus'), p + ' %'); $('palkki').firstChild.style.width = p + '%';
  const now = parts(g), row = $('vaiheet'), need = JOBS[g.y].need;
  if (!row.children.length) for (const k in STAGES) { const e = document.createElement('div'), i = document.createElement('i'), n = document.createElement('span'); i.textContent = STAGES[k][0]; e.append(i, n); e.dataset.k = k; e.setAttribute('aria-label', STAGES[k][1]); row.append(e); }
  for (const e of row.children) { const k = e.dataset.k, v = now[k], full = v > 0.9999; put_(e.lastChild, full ? '✓' : k === 'kaato' || k === 'ajo' ? Math.round(v * need) + '/' + need : Math.floor(v * 100) + '%'); e.classList.toggle('on', full); }
}
const text = (t, x, y, s, col) => { cx.font = '800 ' + s + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(3, s / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(52,40,20,.92)'; cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
const slab = (x, y, w, h, r, fill) => { cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, w, h, r); else cx.rect(x, y, w, h); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function pointer(x, y, a, s) { cx.save(); cx.translate(x, y); cx.rotate(a); cx.scale(s, s); cx.beginPath(); cx.moveTo(20, 0); cx.lineTo(-12, -16); cx.lineTo(-5, 0); cx.lineTo(-12, 16); cx.closePath(); cx.lineWidth = 6; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(52,40,20,.9)'; cx.stroke(); cx.fillStyle = '#ffd23f'; cx.fill(); cx.restore(); }
// The armfuls to choose from, and the column the carried one falls in.
function armfuls(g) {
  const L = slots(), cw = Math.min(20, (L.w - 12) / 4);
  g.offer.forEach((s, i) => {
    const x = L.x + i * L.w; slab(x + 3, L.y, L.w - 6, L.h, 12, 'rgba(50,46,24,.72)'); if (!s || (hand && hand.slot === i)) return;
    s.forEach((n, k) => { for (let j = 0; j < n; j++) { const X = x + L.w / 2 + (k - s.length / 2) * cw, Y = L.y + L.h - 16 - (j + 1) * cw; slab(X + 0.5, Y + 0.5, cw - 1, cw - 1, 3, '#8a6137'); slab(X + 2, Y + 2, cw - 4, cw - 4, 2, (k + j) % 2 ? '#ecc98f' : '#e2ba7a'); } });
  });
  if (!hand || hand.slot === undefined || !(hand.col >= 0)) return;
  const s = g.offer[hand.slot], left = SHED[0] - COLS * CELLW / 2; if (!s) return; cx.strokeStyle = '#ffd23f'; cx.lineWidth = 2.5;
  s.forEach((n, k) => { const h = g.h[hand.col + k], X = left + (hand.col + k) * CELLW, [u0, v0] = G3D.at(X, PILE0 + h * CELLH, SHED[1] + 0.3), [u1, v1] = G3D.at(X + CELLW, PILE0 + (h + n) * CELLH, SHED[1] + 0.3); slab(u0 * W + 1, v1 * H, (u1 - u0) * W - 2, (v0 - v1) * H, 3); });
}
function gauge(g) {   // how hard the chainsaw is pressed: green cuts, red jams
  const x = 20, h = Math.min(200, H * 0.4), y = H / 2 - h / 2 + 20, q = clamp(hand ? hand.push : 0, 0, 1.5) / 1.5; slab(x - 5, y - 5, 26, h + 10, 9, 'rgba(50,46,24,.8)'); slab(x, y, 16, h, 5, '#8b8f86'); slab(x, y + h * 0.2, 16, h * 0.4, 0, '#3fa85c'); slab(x, y, 16, h * 0.2, 4, '#d14a35'); slab(x - 6, y + h * (1 - q) - 3, 28, 6, 3, '#fff');
}
function overlay(g, dt, t) {
  const q = g.at;
  if (q && q.k === 'stack') armfuls(g);
  if (cutting(g) && motor()) gauge(g);
  if (q && q.k === 'split' && g.block && pressT <= 0 && best(g, 'kirves').wedge) for (const [x, z] of [[1.25, 0], [0, 1.25]]) {   // where the machine's cross comes down
    const [u, v] = G3D.at(BLOCK[0] - x * LOGR, TOP, BLOCK[1] - z * LOGR), [u2, v2] = G3D.at(BLOCK[0] + x * LOGR, TOP, BLOCK[1] + z * LOGR); cx.lineCap = 'round';
    for (const [w, col] of [[7, 'rgba(52,40,20,.8)'], [3.5, '#ffd23f']]) { cx.lineWidth = w; cx.strokeStyle = col; cx.beginPath(); cx.moveTo(u * W, v * H); cx.lineTo(u2 * W, v2 * H); cx.stroke(); }
  }
  if (q && !hand && !g.over && !(note > 0 && LAND)) {   // a hand shows the gesture until it is learnt
    const s = Math.sin(t * 4), show_ = (x, y, a) => pointer(x, y, a, 1.1), y = H * 0.72;
    if (q.ph === 'saw' && !learnt('kaato')) show_(W * 0.45 + s * 55, y, Math.cos(t * 4) > 0 ? 0 : Math.PI);
    if (q.k === 'saw' && !learnt('pölkky') && g.horse) { if (learnt('paikka') || g.horse.cut > 0) show_(W * 0.45, y - 20 + s * 45, Math.cos(t * 4) > 0 ? Math.PI / 2 : -Math.PI / 2); else show_(W * 0.45 + s * 45, y, Math.cos(t * 4) > 0 ? 0 : Math.PI); }
    if (q.k === 'split' && !learnt('halko') && g.block && !best(g, 'kirves').wedge) { const a = g.block.crack, k = ((t * 0.9) % 1) * 3.2 - 1.6, [u, v] = G3D.at(BLOCK[0] + Math.cos(a) * k * LOGR, TOP, BLOCK[1] + Math.sin(a) * k * LOGR), [u2, v2] = G3D.at(BLOCK[0] + Math.cos(a) * (k + 0.1) * LOGR, TOP, BLOCK[1] + Math.sin(a) * (k + 0.1) * LOGR); show_(u * W, v * H, Math.atan2((v2 - v) * H, (u2 - u) * W)); }
    if (q.k === 'stack' && !learnt('pino')) { const L = slots(), k = (t * 0.7) % 1; show_(L.x + L.w / 2 + k * (W / 2 - L.x - L.w / 2), L.y + 20 - k * H * 0.25, -1.2); }
  }
  if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(52,40,20,.5)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(52,40,20,.55)'); }
  else if (!q && !g.on && !learnt('kavely')) text('Vedä sormella ja kävele', W * 0.42, H * 0.72, 19);
  words = words.filter(w => (w.t += dt) < 1.2);
  for (const w of words) { const [u, v] = G3D.at(w.x, w.y, w.z); cx.globalAlpha = clamp(2.6 - w.t * 2.2, 0, 1); text(w.s, clamp(u * W, 80, W - 80), v * H - w.t * 40, 22, w.col); cx.globalAlpha = 1; }
  const to = todo(g); if (!to || deed(g)) return;
  const [u, v] = G3D.at(to[0], 1.2, to[1]), x = u * W, y = v * H, m = 30, top = LAND ? 74 : 124, low = H - (LAND ? 30 : 40);
  if (x > m && x < W - m && y > top && y < low) { pointer(x, y - 34 + Math.sin(t * 5) * 5, Math.PI / 2, 0.9); return; }
  pointer(clamp(x, m, W - m), clamp(y, top, low), Math.atan2(to[1] - g.z, to[0] - g.x), 1);
}

// ---- The main loop ----
let prevT = 0; const demos = {}, lerp = (a, b, k) => a + (b - a) * k, snap = g => ({ x: g.x, z: g.z, a: g.a });
function tick() {
  const g = game; last = snap(g); step(g, ...stickInput()); if (g.at || g.on) { stride = 0; } else { stride += Math.hypot(g.x - last.x, g.z - last.z); if (stride > 1) { stride = 0; sfx(g.z > YARD ? 'askel' : 'ruoho', 0.07, 0.8 + Math.random() * 0.2); learn('kavely'); } }
  if (g.fx.length) events_();
}
function noises(g) {
  const v = Math.abs(g.tr.v), on = g.on && !g.over; hum('moottori', on ? 0.05 + v * 0.012 : 0, 0.45 + v * 0.12);
  const saw = cutting(g) && motor(), p = hand ? clamp(hand.push, 0, 1.2) : 0; hum('kartti', saw ? 0.03 + p * 0.06 : 0, 1.1 + p * 0.7);
}
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t; if (G3D.failed) show('vika', true);
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    acc += dt; while (acc >= STEP && mode === 'play') { acc -= STEP; tick(); }
    if (cutting(game) && motor()) { if (hand && hand.push > 0.1) { G3D.sawX = 1; if (press(game, hand.push, dt) > 0) dust(); events_(); } else G3D.sawX = 0; }
    if (pressT > 0 && (pressT -= dt) <= 0) { pressT = 0; if (game.at && game.at.k === 'split') wedge(game); events_(); }
    if (note > 0 && (note -= dt) <= 0) show('viesti', false);
    noises(game); if ((saveT += dt) > 3 && !game.over) keep(); hud(); if (endT > 0 && (endT -= dt) <= 0) over();
  }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H); if (!G3D.ready) return;
  // Behind the menu is the yard of the chosen order.
  const menu = mode === 'menu', g = menu && !(game && game.y === job) ? demos[job] || (demos[job] = newRound(job, owned, 7)) : game, k = last && mode === 'play' && !g.at ? clamp(acc / STEP, 0, 1) : 1, o = last && mode === 'play' ? last : g, far = last ? Math.hypot(g.x - last.x, g.z - last.z) / STEP : 0;
  G3D.draw(g, { x: lerp(o.x, g.x, k), z: lerp(o.z, g.z, k), a: o.a + wrap(g.a - o.a) * k, v: stick && mode === 'play' ? far : 0 }, t, menu);
  if (mode === 'play') overlay(g, dt, t);
}
onResize(); showMenu();
requestAnimationFrame(frame);
