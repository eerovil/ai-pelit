'use strict';
// Kotipuuhat: the finger, the menus, the shop, the saves, the sounds and the main loop.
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

// ---- Saves (ai-pelit:kotipuuhat:*): money, tools owned, homes open, stars, the round under way ----
const KEY = 'ai-pelit:kotipuuhat:';
function load(k, d) { try { const v = localStorage.getItem(KEY + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch (e) {} }
const whole = (v, d) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : d), list = v => (Array.isArray(v) ? v : []);
let money = whole(load('raha', 0), 0), open_ = clamp(whole(load('kodit', 1), 1), 1, HOMES.length), known = list(load('osattu', []));
let owned = list(load('valineet', [])); owned = SHOP.filter(t => t.price && owned.includes(t.id)).map(t => t.id);
let stars = load('tahdet', {}); if (!stars || typeof stars !== 'object' || Array.isArray(stars)) stars = {};
while (open_ < HOMES.length && stars[open_] > 0) open_++;
let game = unpack(load('kesken', null), owned), home_ = game ? Math.min(game.y, open_ - 1) : open_ - 1, mode = 'menu', saveT = 0;
// The money and the round are written together, so a reload can never pay for the same work twice.
function keep() { save('raha', money); save('kesken', game ? pack(game) : null); saveT = 0; }
addEventListener('pagehide', keep);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); letGo(); } });
const learnt = k => known.includes(k), learn = k => { if (!learnt(k)) { known.push(k); save('osattu', known); } };

// ---- Sounds (aanet-5): only after the first tap, quiet ----
const S = window.AiPelitAanet;
if (S) S.load(['valinta', 'onnistui', 'voitto', 'tomahdys', 'humina', 'naksu', 'puu', 'pop', 'suhahdus', 'lusikka', 'askel', 'lumi', 'kupla', 'hiekka', 'osuma']);
const sfx = (name, vol, rate) => { if (S) S.play(name, { vol, rate: rate || 1 }); };
let motor = null;
function hum(vol, rate) { if (!vol) { if (motor) { motor.stop(); motor = null; } return; } if (!motor && S) motor = S.loop('humina', { vol, rate }); if (motor) motor.set({ vol, rate }); }

window.OUTFIT = window.AiPelitAsut3d && AiPelitAsut3d.setup({ default: 'punainen', button: 'asu', change(o) { window.OUTFIT = o; G3D.dress(o); } });

// ---- The finger: a thumb anywhere walks; in a close-up it does the chore ----
const STICK = 50;
let stick = null, hand = null;   // hand: the finger of a close-up: { id, x0, y0, x, y, ... }
function letGo() { stick = hand = null; G3D.drag = G3D.flap = G3D.cloth = null; }
const pick = (e, what) => G3D.pick(e.clientX / W, e.clientY / H, what);
c.addEventListener('pointerdown', e => {
  if (mode !== 'play' || stick || hand) return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (_) {}
  if (!game.at) { stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; return; }
  hand = { id: e.pointerId, x0: e.clientX, y0: e.clientY, f: '', far: 0 };
  const k = game.at.k;
  if (k === 'rug') beat(e);
  if (k === 'top') { hand.at = pick(e, 'top'); G3D.cloth = hand.at; }
  if (k === 'dishes') {
    let far = 62, n = -1; game.dishes.forEach((q, i) => { if (q.s) return; const p = rackAt(i), [u, v] = G3D.at(STAGE + p[0], p[1], p[2]), d = Math.hypot(u * W - e.clientX, v * H - e.clientY); if (d < far) { far = d; n = i; } });
    if (n >= 0) { const p = pick(e); G3D.drag = { n, x: p[0], y: p[1] }; sfx('naksu', 0.2, 1.2); }
  }
});
c.addEventListener('pointermove', e => {
  if (hand && e.pointerId === hand.id && mode === 'play' && game.at) {
    const k = game.at.k;
    if (k === 'top') { const at = pick(e, 'top'), off = wipe(game, ...hand.at, ...at), t = game.at && game.tops[game.at.n]; hand.at = at; G3D.cloth = at; if (off > 0 && t) { hand.off = (hand.off || 0) + off; if (hand.off > 2.5) { hand.off = 0; sfx(t.k === 'tops' ? 'lumi' : 'kupla', 0.12, 1.2 + Math.random() * 0.3); } G3D.puff(2, at[0], t.y + 0.05, at[1], { wide: 0.25, wild: 0.5, vy: 0.5, life: 0.7, float: true, size: 0.7, color: t.k === 'tops' ? '#e0d9cd' : '#e6f6ff' }); } events_(); }
    if (k === 'dishes' && G3D.drag) { const p = pick(e); G3D.drag.x = p[0]; G3D.drag.y = p[1]; }
    if (k === 'wash') swipe(e);
    return;
  }
  if (!stick || e.pointerId !== stick.id) return;
  stick.x = e.clientX; stick.y = e.clientY;
  const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy), m = STICK * 1.5; if (d > m) { stick.x0 = stick.x - dx / d * m; stick.y0 = stick.y - dy / d * m; }
});
for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { if (stick && e.pointerId === stick.id) stick = null; if (hand && e.pointerId === hand.id) { if (t === 'pointerup' && mode === 'play' && game.at) release(e); hand = null; G3D.drag = G3D.flap = G3D.cloth = null; } });
function stickInput() { if (!stick) return [0, 0]; const dx = (stick.x - stick.x0) / STICK, dy = (stick.y - stick.y0) / STICK, m = Math.hypot(dx, dy); return m < 0.15 ? [0, 0] : m > 1 ? [dx / m, dy / m] : [dx, dy]; }

// The rug: every tap is a whack where the finger lands.
function beat(e) {
  const [u, v] = pick(e, 'rug'); if (u < -0.08 || u > 1.08 || v < -0.1 || v > 1.1) return;
  const off = whack(game, u, v); G3D.hit(u, v); sfx('tomahdys', 0.3, 0.9 + Math.random() * 0.2); learn('matto');
  G3D.puff(Math.min(26, 3 + Math.round(off * 5)), STAGE + (u - 0.5) * 2.1, 2.05 - v * 1.4, 0.15, { wide: 0.5, tall: 1.5, wild: 1.1, vz: 0.7, vy: 0.3, life: 1.3, size: 1.5, float: true, color: '#b9a183' }); events_();
}
// The laundry: a flap follows the finger, and folds over when it is let go past the middle or flicked.
const SWIPE = { L: [1, 0], R: [-1, 0], B: [0, -1] };
function swipe(e) {
  const q = nextWash(game); if (!q) return; const dx = e.clientX - hand.x0, dy = e.clientY - hand.y0;
  if (!hand.f) { if (Math.hypot(dx, dy) < 12) return; hand.f = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'L' : 'R') : dy < 0 ? 'B' : '-'; if (hand.f === '-' || !mayFold(q, hand.f)) hand.f = '-'; }
  if (hand.f === '-') return;
  hand.far = Math.max(hand.far, dx * SWIPE[hand.f][0] + dy * SWIPE[hand.f][1]); G3D.flap = { f: hand.f, k: clamp((dx * SWIPE[hand.f][0] + dy * SWIPE[hand.f][1]) / 130, 0, 0.95) };
}
function release(e) {
  const k = game.at.k;   // the last dish ends the close-up
  if (k === 'dishes' && G3D.drag) {
    const p = pick(e, 'shelf'), to = Object.keys(SHELF).find(k => Math.abs(p[0] - STAGE - SHELF[k][0]) < 0.52 && Math.abs(p[1] - SHELF[k][1]) < 0.31), q = game.dishes[G3D.drag.n];
    if (to && shelve(game, G3D.drag.n, to)) learn('astia'); else if (to) { sfx('puu', 0.2); tell('Ei ihan tähän', 'Samanlaiset samaan paikkaan', 1.6); }
  }
  if (k === 'wash' && hand.f && hand.f !== '-') { swipe(e); if (hand.far > 45 && G3D.flap.k > 0.2 && fold(game, hand.f)) learn('viikkaus'); }
  events_();
}

// ---- The round ----
let acc = 0, last = null, note = 0, stride = 0, find = null, findT = 0, coins = [];
const show = (id, on) => { if ($(id).hidden === on) $(id).hidden = !on; }, put_ = (e, text) => { if (e.textContent !== text) e.textContent = text; };
function tell(big, small, t) { const [b, s] = $('viesti').children; put_(b, big); put_(s, small || ''); note = t || 3; show('viesti', true); }
function play(fresh) {
  if (fresh || !game || game.over) { game = newRound(home_, owned, Math.floor(Math.random() * 1000) + 1); tell(HOMES[home_].name, HOMES[home_].news, 4.5); }
  mode = 'play'; last = null; acc = 0; find = null; findT = 0; coins = []; letGo(); hideAll(note > 0); keep(); hud();
}
const WORDS = { dust: ['🧹', 'Murut'], dirt: ['💧', 'Tahrat'], things: ['🧸', 'Tavarat'], tops: ['✨', 'Pölyt'], table: ['🧽', 'Pöytä'], rugs: ['💨', 'Matot'], dishes: ['🍽️', 'Astiat'], wash: ['👕', 'Pyykit'] };
function events_() {
  const g = game;
  for (const [f, a, x, z] of g.fx.splice(0)) {
    if (f === 'raha') { money += a; const q = coins[coins.length - 1]; if (q && q.t < 0.35) q.n += a; else coins.push({ n: a, t: 0, x: g.x, z: g.z, close: !!g.at }); }
    if (f === 'nosto') { sfx('pop', 0.22, 1.1); if (!learnt('tavara')) tell('Vie se paikalleen', THINGS[a.k].to, 3); }
    if (f === 'paikalleen') { sfx('onnistui', 0.16, 1.2); learn('tavara'); G3D.puff(5, a.x, 0.9, a.z, { wild: 1.4, vy: 1.2, life: 0.5, size: 0.7, color: '#ffe07a' }); }
    if (f === 'murut') { sfx('hiekka', 0.12); if (a) tell('Murut jäävät lattialle', 'Ne lähtevät imurilla', 3.5); else tell('Imuroi murut ensin', 'Moppi ei vie muruja', 3.5); }
    if (f === 'lattia') { sfx('onnistui', 0.3); tell(a === 'dust' ? 'Lattiat on imuroitu!' : 'Lattiat kiiltävät!', a === 'dust' && sums(g).dirt > 0 ? 'Nyt voi luututa' : '', 2.5); if (a === 'dust' && !g.mop && sums(g).dirt > 0) { g.mop = true; } }
    if (f === 'sotku') { sfx('kupla', 0.25); tell({ muruja: 'Onni söi pullaa', lelu: 'Onni jätti lelun', jalkia: 'Onnilla oli mutaiset varpaat' }[a], { muruja: 'Muutama muru jäi', lelu: 'Se kuuluu lelulaatikkoon', jalkia: 'Pienet jäljet lattialla' }[a], 2.5); }
    if (f === 'apu') { sfx('onnistui', 0.3, 1.2); tell('Onni auttaa!', 'Hän vie tavaroita paikoilleen', 2.5); }
    if (f === 'matto' || f === 'pinta' || f === 'tiskit' || f === 'pyykit') { sfx('onnistui', 0.3); tell({ matto: 'Matto on puhdas!', pinta: 'Kiiltää!', tiskit: 'Astiat ovat kaapissa!', pyykit: 'Pyykit on viikattu!' }[f], '', 1.6); letGo(); if (!g.over) doneT = 0.9; keep(); }
    if (f === 'astia') sfx(g.dishes[a].k === 'lusikka' ? 'lusikka' : 'naksu', 0.25, 0.9 + Math.random() * 0.2);
    if (f === 'taitos') sfx('suhahdus', 0.22, 1.1);
    if (f === 'viikattu') sfx('pop', 0.2, 0.8);
    if (f === 'valmis') { over(); return; }
  }
}
let doneT = 0;   // a finished close-up stays in view this long
function over() {
  const g = game, o = g.over, first = g.y + 2 > open_ && g.y + 1 < HOMES.length;
  money += o.clean; if (first) { open_ = g.y + 2; save('kodit', open_); }
  if (o.stars > (stars[g.y + 1] || 0)) { stars[g.y + 1] = o.stars; save('tahdet', stars); }
  keep(); mode = 'end'; doneT = 0; letGo(); hum(0); hideAll(); show('end', true); hud(); sfx('voitto', 0.3);
  const lastHome = g.y === HOMES.length - 1; home_ = lastHome ? g.y : g.y + 1;
  put_($('endTahdet'), '⭐'.repeat(o.stars) + '☆'.repeat(3 - o.stars));
  put_($('endNote'), o.stars === 3 ? HOMES[g.y].who + ' kiittää: täydellistä!' : o.stars === 2 ? 'Melkein valmista! Kolmas tähti tulee, kun kaikki on tehty.' : 'Mukavan siistiä! Lisää tähtiä saa, kun siivoaa loputkin.');
  const box = $('lasku'); box.textContent = '';
  for (const [k, v] of [['Siivous', o.base], ['Kaikki tehty', o.clean], ['Rahaa nyt', money]]) { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = k; b.textContent = (k === 'Rahaa nyt' ? '' : '+') + v + ' €'; d.append(a, b); box.append(d); }
  put_($('seuraava'), lastHome ? 'Siivoa uudelleen' : 'Seuraava: ' + HOMES[home_].name);
  const next = SHOP.filter(t => !owned.includes(t.id) && t.price).sort((a, b) => a.price - b.price)[0], can = next && money >= next.price;
  put_($('endKauppa'), !next ? '🛒 Kauppa' : can ? '🛒 Osta ' + next.name.toLowerCase() + '!' : '🛒 ' + next.name + ': puuttuu ' + (next.price - money) + ' €'); $('endKauppa').style.background = can ? '#2f7d46' : '';
}

// ---- Menus and the shop ----
let back = 'menu', shots = null;
function hideAll(keepNote) { for (const id of ['menu', 'end', 'kauppa']) show(id, false); if (!keepNote) { show('viesti', false); note = 0; } }
const purse = () => { for (const e of document.querySelectorAll('.kukkaro')) put_(e, money + ' €'); };
function showMenu() {
  if (game && game.over) game = null;
  keep(); mode = 'menu'; letGo(); hum(0); hideAll(); show('menu', true); hud(); purse();
  show('jatka', !!game); if (game) put_($('jatka'), 'Jatka: ' + HOMES[game.y].name + ' ' + Math.floor(share(game) * 100) + ' %');
  const box = $('kodit'); box.textContent = '';
  HOMES.forEach((Y, i) => {
    const b = document.createElement('button'), s = document.createElement('small'); b.textContent = Y.name; s.textContent = i >= open_ ? '🔒' : '⭐'.repeat(stars[i + 1] || 0) + '☆'.repeat(3 - (stars[i + 1] || 0)); b.append(s);
    b.disabled = i >= open_; b.className = i === home_ ? 'on' : ''; b.addEventListener('click', () => { sfx('valinta', 0.3); home_ = i; showMenu(); }); box.append(b);
  });
  put_($('aloita'), game ? 'Aloita alusta: ' + HOMES[home_].name : 'Siivoamaan!'); $('aloita').classList.toggle('big', !game);
  put_($('uutta'), HOMES[home_].who + ': ”' + HOMES[home_].news + '”');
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
  money -= t.price; owned.push(t.id); owned = SHOP.filter(q => owned.includes(q.id)).map(q => q.id); save('valineet', owned);
  if (game && !game.over) { game.own = START.concat(owned); robotIn(game); } keep(); return true;
}
const tap = (id, f) => $(id).addEventListener('click', () => { sfx('valinta', 0.3); f(); });
tap('jatka', () => play(false)); tap('aloita', () => play(true)); tap('tauko', showMenu); tap('kauppaan', showShop); tap('endKauppa', showShop); tap('seuraava', () => play(true)); tap('valikko', showMenu);
tap('kaupasta', () => { if (back === 'end') { hideAll(); show('end', true); put_($('lasku').lastChild.lastChild, money + ' €'); put_($('endKauppa'), '🛒 Kauppa'); $('endKauppa').style.background = ''; } else showMenu(); });
tap('valmis', () => { if (mode === 'play') { finish(game); events_(); } });
$('vaihda').addEventListener('click', () => { if (mode !== 'play' || game.at) return; game.mop = !game.mop; learn('vaihto'); sfx('naksu', 0.3); hud(); });
$('toimi').addEventListener('click', () => {
  if (mode !== 'play') return; const g = game, s = station(g); letGo(); sfx('naksu', 0.3);
  if (g.at) { leave(g); doneT = 0; keep(); } else if (s) { enter(g, s); hum(0); note = 0; show('viesti', false); keep(); } else if (childNear(g)) askHelp(g);
  events_(); hud();
});

// ---- What the screen tells: written only when it changes ----
let face = '';
const DO = { rug: ['💨', 'Tamppaa'], top: ['✨', 'Pyyhi'], dishes: ['🍽️', 'Tyhjennä'], wash: ['👕', 'Viikkaa'] };
function hud() {
  const g = game, on = mode === 'play' && !!g, s = on && !g.at ? station(g) : null, kid = on && !g.at && !s && childNear(g);
  document.body.classList.toggle('lahella', on && !!g.at); show('hud', on); show('tauko', on); show('vaihda', on && !g.at); show('toimi', on && (!!g.at || !!s || kid)); if (!on) { show('valmis', false); return; }
  const q = share(g); show('valmis', !g.at && q >= DONE && q < 1);
  const [b, t] = $('toimi').children, d = g.at ? ['✕', 'Lopeta'] : s ? (s.k === 'top' && g.tops[s.n].k === 'table' ? ['🧽', 'Pyyhi'] : DO[s.k]) : ['👋', 'Auta, Onni!']; put_(b, d[0]); put_(t, d[1]); $('toimi').classList.toggle('kesken', !!g.at);
  const p = Math.floor(q * 100); put_($('raha'), money + ' €'); put_($('osuus'), p + ' %'); $('palkki').firstChild.style.width = p + '%';
  const now = parts(g), row = $('puuhat'), keys = Object.keys(WORDS).filter(k => k in now);
  if (row.dataset.of !== keys.join()) { row.dataset.of = keys.join(); row.textContent = ''; for (const k of keys) { const e = document.createElement('button'), i = document.createElement('i'), n = document.createElement('small'); i.textContent = WORDS[k][0]; e.append(i, n); e.dataset.k = k; e.setAttribute('aria-label', WORDS[k][1]); e.addEventListener('click', () => tell(WORDS[k][1] + ' ' + Math.floor(parts(game)[k] * 100 + 1e-6) + ' %', '', 1.5)); row.append(e); } }
  for (const e of row.children) { const v = now[e.dataset.k], full = v > 0.9999; put_(e.lastChild, full ? '✓' : Math.floor(v * 100) + '%'); e.classList.toggle('on', full); }
  $('vaihda').classList.toggle('vihje', g.mop && g.t - g.crumbT < 1.5);   // the mop is on crumbs: the vacuum is here
  const T1 = best(g, g.mop ? 'imuri' : 'moppi'); if (face !== T1.id) { const src = picture(T1.id); if (src) { $('vaihda').firstChild.src = src; put_($('vaihda').lastChild, g.mop ? 'Imuroi' : 'Luuttua'); face = T1.id; } }
}
const text = (t, x, y, size, col) => { cx.font = '800 ' + size + 'px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(3, size / 5); cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(74,44,28,.92)'; cx.strokeText(t, x, y); cx.fillStyle = col || '#fff'; cx.fillText(t, x, y); };
const disc = (x, y, r, fill) => { cx.beginPath(); cx.arc(x, y, r, 0, TAU); if (fill) { cx.fillStyle = fill; cx.fill(); } else cx.stroke(); };
function pointer(x, y, a, s) { cx.save(); cx.translate(x, y); cx.rotate(a); cx.scale(s, s); cx.beginPath(); cx.moveTo(20, 0); cx.lineTo(-12, -16); cx.lineTo(-5, 0); cx.lineTo(-12, 16); cx.closePath(); cx.lineWidth = 6; cx.lineJoin = 'round'; cx.strokeStyle = 'rgba(74,44,28,.9)'; cx.stroke(); cx.fillStyle = '#ffd23f'; cx.fill(); cx.restore(); }
function closeUp(g, t) {
  const y = H - (LAND ? 24 : 136), k = g.at.k, tell_ = m => text(m, W / 2, y, 19);
  if (k === 'rug' && !learnt('matto')) tell_('Napauta mattoa!');
  if (k === 'top' && !(hand && hand.off)) tell_('Pyyhi sormella');
  if (k === 'dishes' && !learnt('astia')) tell_('Vedä astia omaan hyllyynsä');
  if (k === 'wash') {
    const q = nextWash(g); if (!q) return; const f = [...folds(q)].find(v => mayFold(q, v)), w = WASH[q.k], s = (t * 0.7) % 1;
    if (!learnt('viikkaus')) tell_('Pyyhkäise nuolen suuntaan');
    if (hand || doneT > 0) return;
    const from = f === 'L' ? [-w.w - w.l * 0.6, 0] : f === 'R' ? [w.w + w.r * 0.6, 0] : [0, w.h * 0.8], [u, v] = G3D.at(STAGE + middle(q) + from[0], 0.9, 0.2 + from[1]); pointer(u * W + SWIPE[f][0] * s * 46, v * H + SWIPE[f][1] * s * 46, Math.atan2(SWIPE[f][1], SWIPE[f][0]), 1.1);
  }
}
function overlay(g, dt, t) {
  if (g.at) closeUp(g, t);
  else {
    if (stick) { const [ix, iy] = stickInput(); cx.strokeStyle = 'rgba(74,44,28,.5)'; cx.lineWidth = 3; disc(stick.x0, stick.y0, STICK); disc(stick.x0 + ix * STICK, stick.y0 + iy * STICK, 20, 'rgba(74,44,28,.55)'); }
    else if (!learnt('kavely')) { text('Vedä sormella', W * 0.42, H * 0.7, 22); text('ja kävele murujen yli', W * 0.42, H * 0.7 + 25, 16); }
    // Where the things on the arm belong.
    for (const k of new Set(held(g).map(q => q.k))) { const b = placeOf(g, k), [u, v] = G3D.at((b[0] + b[2]) / 2, 1.5, (b[1] + b[3]) / 2), x = u * W, y = v * H + Math.sin(t * 4) * 5, m = 34, top = LAND ? 70 : 150, X = clamp(x, m, W - m), Y = clamp(y, top, H - m); disc(X, Y, 23, 'rgba(255,250,242,.95)'); cx.font = '26px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#000'; cx.fillText(THINGS[k].pic, X, Y + 1); const a = X === x && Y === y ? Math.PI / 2 : Math.atan2(y - Y, x - X); pointer(X + Math.cos(a) * 32, Y + Math.sin(a) * 32, a, 0.55); }
  }
  coins = coins.filter(q => (q.t += dt) < 1.1);
  for (const q of coins) { const [u, v] = q.close ? [0.5, 0.45] : G3D.at(q.x, 1.5, q.z); cx.globalAlpha = clamp(2.4 - q.t * 2.2, 0, 1); text('+' + q.n + ' €', u * W, v * H - q.t * 46, 21, '#ffd23f'); cx.globalAlpha = 1; }
  if (g.at || !find || held(g).length) return;
  const [u, v] = G3D.at(find[0], 0.4, find[1]), x = u * W, y = v * H, m = 30, top = LAND ? 70 : 150;
  if (x > m && x < W - m && y > top && y < H - m) { pointer(x, y - 30 + Math.sin(t * 5) * 5, Math.PI / 2, 0.8); return; }
  pointer(clamp(x, m, W - m), clamp(y, top, H - m), Math.atan2(y - H / 2, x - W / 2), 1);
}

// ---- The main loop ----
let prevT = 0; const demos = {}, lerp = (a, b, k) => a + (b - a) * k;
function tick() {
  const g = game; last = { x: g.x, z: g.z, a: g.a }; step(g, ...stickInput());
  const far = Math.hypot(g.x - last.x, g.z - last.z); stride += far; if (stride > 0.95) { stride = 0; sfx('askel', 0.07, 0.8 + Math.random() * 0.2); learn('kavely'); }
  if (g.rub > 0.03 && Math.random() < 0.05) sfx('lumi', 0.07, 1.5);
  if (g.fx.length) events_();
}
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = clamp(t - prevT, 0, 0.1); prevT = t;
  if (G3D.failed) show('vika', true);
  if (mode === 'play' && G3D.ready && !window.HOLD) {
    if (!game.at) { acc += dt; while (acc >= STEP && mode === 'play') { acc -= STEP; tick(); } if (mode === 'play') hum(game.mop ? 0 : 0.05 + Math.min(0.05, game.suck * 0.3), 1.25 + Math.min(0.25, game.suck)); } else last = null;
    if (doneT > 0 && (doneT -= dt) <= 0) { leave(game); keep(); }
    if (note > 0 && (note -= dt) <= 0) show('viesti', false);
    if (mode === 'play') { if ((findT -= dt) < 0) { findT = 0.3; const A = game.mop ? 'dirt' : 'dust'; find = share(game) > 0.75 || sums(game)[A] < game.sum0[A] * 0.12 ? nearest(game) : null; } if ((saveT += dt) > 3) keep(); }
    hud();
  }
  cx.setTransform(DPR, 0, 0, DPR, 0, 0); cx.clearRect(0, 0, W, H);
  if (!G3D.ready) return;
  // Behind the menu is the chosen home, as it is before the work.
  const menu = mode === 'menu', g = menu && !(game && game.y === home_) ? demos[home_] || (demos[home_] = newRound(home_, owned, 7)) : game, k = last && mode === 'play' ? clamp(acc / STEP, 0, 1) : 1, o = last && mode === 'play' ? last : g;
  G3D.draw(g, { x: lerp(o.x, g.x, k), z: lerp(o.z, g.z, k), a: o.a + wrap(g.a - o.a) * k }, t, menu);
  if (mode === 'play') overlay(g, dt, t);
}
onResize(); showMenu();
requestAnimationFrame(frame);
