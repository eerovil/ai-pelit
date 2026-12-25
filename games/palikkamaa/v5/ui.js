'use strict';
// Palikkamaa (#755): the page. Menus, the bag, what is on the screen, fingers, sound, and the loop.
const $ = id => document.getElementById(id), SND = window.AiPelitAanet;
if (SND) SND.load(['askel', 'ruoho', 'hiekka', 'lumi', 'osuma', 'puu', 'naksu', 'pop', 'tomahdys', 'potku', 'rouske', 'onnistui', 'loiskis', 'narina', 'karhu', 'suhahdus', 'nousu']);
const sound = (n, vol = 0.4, rate = 1, block = false) =>
  ((block || n === 'naksu') && window.AiPelitTausta?.effect(n, { vol: vol * 2, rate })) ||
  (SND && SND.play(n, { vol, rate }));
let nightWind = null;
function updateWind(active) {
  if (active) nightWind ??= window.AiPelitTausta?.loop('night');
  else { nightWind?.stop(); nightWind = null; }
}
let screenNow = 'menu', dirtyHud = true, bagTab = 'bag', picked = null, saveIn = 10, storeFull = false;   // screenNow: menu, play, bag, stop, dead, wait

// ---- Which screen ----
function show(name) {
  if (name !== 'play') updateWind(false);
  $('joint').hidden = name !== 'stop' || !!party || !rooms.prepareWorld();
  screenNow = name; $('menu').hidden = name !== 'menu'; $('hud').hidden = name === 'menu' || name === 'wait'; $('bag').hidden = name !== 'bag'; $('stop').hidden = name !== 'stop' && name !== 'dead'; $('wait').hidden = name !== 'wait';
  letGo(); dirtyHud = true; if (name === 'menu') { privateWriter?.close(); privateWriter = null; menuTexts(); }
}
function menuTexts() {
  for (const [mode, go, fresh, title] of [['selviytyminen', 'goSurvive', 'newSurvive', '🌲 Selviydy'], ['vapaa', 'goFree', 'newFree', '🏗️ Rakenna vapaasti']]) {
    const s = saved(mode); $(go).textContent = s && !s.broken ? (mode === 'vapaa' ? '🏗️ Jatka rakentamista' : `${title} – päivä ${s.day}`) : title;
    $(fresh).hidden = !s; $(fresh).classList.remove('sure'); $(fresh).textContent = s && s.broken ? 'Vanhaa maailmaa ei voitu lukea. Tee uusi' : 'Uusi maailma';
  }
}
async function start(mode, fresh) {
  if (privateWriter || screenNow !== 'menu') return;
  try {
    const w = await worldSave.writer(KEY + mode);
    if (screenNow !== 'menu' || rooms.inRoom || privateWriter) return w.close();
    privateWriter = w;
    w.read(KEY + mode);
  } catch {
    privateWriter?.close(); privateWriter = null;
    return $('sub').textContent = 'Tarkista tallennustila ja sulje muut peli-ikkunat.';
  }
  const s = saved(mode); if (s && s.broken && !fresh) { privateWriter.close(); privateWriter = null; return $('sub').textContent = 'Tallennettua maailmaa ei voitu lukea. Sitä ei ole poistettu.'; }
  if (V3.failed) return $('sub').textContent = 'Tämä puhelin ei osaa piirtää 3D-pelejä.';
  G = null; show('wait');   // the world before this one must not pass for the new one
  // Two frames, so the words are on the screen before the phone gets busy.
  requestAnimationFrame(() => setTimeout(() => {
    if (party || rooms.inRoom || !privateWriter?.valid()) return show('menu');
    try { if (s && !fresh) loadGame(mode); else newGame(mode, Math.floor(Math.random() * 2147483647)); }
    catch (e) { G = null; show('menu'); $('sub').textContent = 'Tallennettua maailmaa ei voitu lukea. Sitä ei ole poistettu.'; return; }
    rooms.beginSolo(); G.on = heard; saveIn = 10; if (V3.ready) V3.reset(); wake();
  }, 30));
}
function openWorld() { show('play'); if (G.dead) heard('dead'); save(); }
// "Uusi maailma" wipes the old one, so it asks once more on the same button.
function fresh(mode, b) { if (!b.classList.contains('sure')) { menuTexts(); b.classList.add('sure'); b.textContent = 'Vanha maailma häviää. Varmasti?'; } else start(mode, true); }
function save() { if (worldSave.busy || !G || screenNow === 'wait' || screenNow === 'menu') return; const ok = party ? saveParty() : saveGame(); if (!ok && !storeFull) toast('Puhelimen muisti on täynnä: maailma ei tallennu'); storeFull = !ok; $('saveError').hidden = !party || ok; saveIn = 10; }

// ---- What the game says ----
const queue = [];
function heard(kind, d) {
  if (kind === 'sound') sound(...d); else if (kind === 'msg') toast(d); else if (kind === 'got') toast('+' + d[1] + ' ' + ITEM[d[0]].name, d[0]);
  else if (kind === 'bag') dirtyHud = true; else if (kind === 'craft') openBag('craft'); else if (kind === 'hurt') dirtyHud = true;
  else if (kind === 'goal') { sound('onnistui', 0.3); $('goal').classList.add('won'); setTimeout(() => { $('goal').classList.remove('won'); dirtyHud = true; }, 1200); }
  else if (kind === 'night') toast('Yö tulee. Möröt liikkuvat pimeässä!');
  else if (kind === 'morning') { $('tint').classList.add('black'); setTimeout(() => $('tint').classList.remove('black'), 700); toast('Huomenta! Päivä ' + G.day); sound('nousu', 0.2); if (!party) save(); }
  else if (kind === 'dead') { if (party) party.checkpoint = true; else save(); show('dead'); $('stopTitle').textContent = 'Voi ei!'; $('stopNote').textContent = G.why + '.' + (G.graves.length ? ' Tavarasi jäivät reppuun sinne, missä kaaduit. Keltainen valo näyttää paikan.' : ''); $('resume').textContent = 'Herää'; }
}
function toast(text, id) {
  const box = $('toast'), old = [...box.children].find(e => e.dataset.k === (id ? 'i' + id : text));
  if (old) { old.n = (old.n || 1) + 1; old.t = performance.now(); if (id) old.lastChild.textContent = '+' + old.n + ' ' + ITEM[id].name; return; }
  const e = document.createElement('span'); e.dataset.k = id ? 'i' + id : text; e.t = performance.now(); if (id) { const g = new Image(); g.src = icon(id); e.append(g); } e.append(text); box.append(e); while (box.children.length > 3) box.firstChild.remove();
}

// ---- On the screen while playing: written only when it changes ----
function slotOf(s, on) {
  const b = document.createElement('button'); b.className = 'slot' + (on ? ' on' : ''); if (!s) return b;
  const g = new Image(); g.src = icon(s.id); b.append(g); b.setAttribute('aria-label', ITEM[s.id].name);
  if (s.left) { const u = document.createElement('u'), i = document.createElement('i'); i.style.width = Math.round(s.left / USES[ITEM[s.id].tier] * 100) + '%'; u.append(i); b.append(u); } else if (s.n > 1) { const n = document.createElement('b'); n.textContent = s.n; b.append(n); }
  return b;
}
const PIC = { hp: ['.xx.xx..', 'xoxxxxx.', 'xxxxxxx.', '.xxxxx..', '..xxx...', '...x....'], food: ['..xxx...', '.xoxxx..', '.xxxxx..', '..xxx...', '....xx..', '.....x..'], air: ['..xxx...', '.xo..x..', '.x...x..', '.x...x..', '..xxx...', '........'] }, PCOL = { hp: '#e8433c', food: '#d8923f', air: '#8fd0ff' };
function bar(kind, v) {
  const c = $(kind).getContext('2d'); c.clearRect(0, 0, 90, 9);
  for (let i = 0; i < 10; i++) PIC[kind].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') return; const full = v >= i * 2 + 2 || (v >= i * 2 + 1 && x < 3); if (kind === 'air' && !full) return; c.fillStyle = !full ? 'rgba(10,12,18,.6)' : ch === 'o' ? '#fff' : PCOL[kind]; c.fillRect(i * 9 + x, y + 1, 1, 1); }));
}
let shown = '';
function hud() {
  const p = G.p, hour = Math.floor((G.time * 24 + 6) % 24), swing = G.swing > 0.12; $('hand').classList.toggle('hit', swing);
  const digging = G.dig && !free() && BLOCK[blockAt(G.w, G.dig.x, G.dig.y, G.dig.z)].tool, tool = digging && bestTool(digging), hand = tool || (G.swing > 0 && mobNear() && bestTool('miekka')) || held();
  const key = [hour, G.day, p.hp, p.food, Math.ceil(p.air), G.fly, hand && hand.id, screenNow].join(); $('tint').style.opacity = $('tint').classList.contains('black') ? 1 : p.hurt ? p.hurt * 2 : !free() && p.hp <= 5 ? 0.35 : 0;
  if (key === shown && !dirtyHud) return; shown = key; dirtyHud = false;
  $('clock').textContent = (free() ? '' : 'Päivä ' + G.day + ' ') + (night() ? '🌙' : '☀️') + ' ' + hour + ':00';
  const g = goal(); if (!$('goal').classList.contains('won')) $('goal').textContent = g ? g[1] : '';
  bar('hp', p.hp); bar('food', p.food); bar('air', p.under || p.air < AIR ? Math.ceil(p.air) * 2 : 0); $('bars').hidden = free();
  $('fly').hidden = !free(); $('fly').classList.toggle('on', !!G.fly); $('downB').hidden = !G.fly;
  if (hand) { if ($('hand').dataset.id !== String(hand.id)) { $('hand').src = icon(hand.id); $('hand').dataset.id = hand.id; } $('hand').hidden = false; } else $('hand').hidden = true;
  const hot = $('hot'); hot.textContent = '';
  for (let i = 0; i < HOT; i++) { const b = slotOf(G.bag[i], i === G.sel); b.dataset.i = i; hot.append(b); }
  const b = document.createElement('button'); b.className = 'slot'; b.id = 'openBag'; b.textContent = '🎒'; hot.append(b);
}
const mobNear = () => G.mobs.some(m => dist2(m.x - G.p.x, m.z - G.p.z) < 5);
$('hot').addEventListener('pointerdown', e => {
  const b = e.target.closest('button'); if (!b || screenNow !== 'play') return; e.preventDefault();
  if (b.id === 'openBag') return;   // opens on lifting, below
  const i = +b.dataset.i, s = G.bag[i]; if (requestAction('select', i)) return; if (i === G.sel && s && ITEM[s.id].food) eat(); G.sel = i; dirtyHud = true; if (s) toast(ITEM[s.id].name);
});
$('hot').addEventListener('click', e => { if (e.target.closest('#openBag') && screenNow === 'play') openBag('bag'); });

// ---- The bag and the recipes; the game stands still meanwhile ----
function openBag(tab) { bagTab = tab; picked = null; show('bag'); drawBag(true); }
let order = [];
function drawBag(sort) {
  const craftTab = bagTab === 'craft' && !free(); $('tabCraft').hidden = free(); $('tabBag').classList.toggle('on', !craftTab); $('tabCraft').classList.toggle('on', craftTab); $('slots').hidden = craftTab; $('recipes').hidden = !craftTab;
  const note = $('bagNote'), box = $('slots'); note.textContent = ''; box.textContent = '';
  if (!craftTab) {
    const s = picked !== null && G.bag[picked];
    note.append(free() ? 'Napauta alarivin paikkaa ja valitse siihen palikka.' : s ? ITEM[s.id].name + (s.left ? ` (kestää vielä ${s.left} kertaa)` : '') : 'Napauta tavaraa ja sitten uutta paikkaa. Alin rivi näkyy pelissä.');
    if (s && !free()) { const b = document.createElement('button'); b.textContent = '🗑️ Heitä pois'; b.onclick = () => { if (requestAction('discard', picked)) { picked = null; return; } G.bag[picked] = null; picked = null; drawBag(); }; note.append(b); }
    const add = (e, i, id) => { e.onclick = () => tapSlot(i, id); box.append(e); };
    if (free()) for (const id of PALETTE) add(slotOf({ id, n: 1 }), null, id); else for (let i = HOT; i < SLOTS; i++) add(slotOf(G.bag[i], i === picked), i);
    const gap = document.createElement('div'); gap.className = 'gap'; box.append(gap); for (let i = 0; i < HOT; i++) add(slotOf(G.bag[i], free() ? i === G.sel : i === picked), i);
    return;
  }
  const have = rc => rc.need.reduce((n, [id, k]) => n + Math.min(1, count(id) / k), 0) / rc.need.length;
  // Sorted when opened, never under the finger: what can be made now comes first.
  if (sort) order = RECIPES.map((rc, i) => ({ rc, s: (lacks(rc) ? 0 : 10) + have(rc) - i / 1000 })).sort((a, b) => b.s - a.s).map(o => o.rc);
  note.textContent = 'Napauta, niin valmistat.'; const list = $('recipes'), y = list.scrollTop; list.textContent = '';
  for (const rc of order) {
    const why = lacks(rc), b = document.createElement('button'), g = new Image(), t = document.createElement('span'), m = document.createElement('em'); b.className = 'rc ' + (why ? 'no' : 'yes'); b.dataset.out = rc.out; g.src = icon(rc.out);
    t.append(ITEM[rc.out].name + (rc.n > 1 ? ' × ' + rc.n : '')); if (why) { const w = document.createElement('small'); w.textContent = why; t.append(w); }
    for (const [id, n] of rc.need) { const q = document.createElement('span'), i = new Image(); i.src = icon(id); i.alt = ITEM[id].name; q.append(i, Math.min(count(id), 99) + '/' + n); if (count(id) < n) q.className = 'miss'; m.append(q); }
    b.append(g, t, m); b.onclick = () => { if (requestAction('craft', RECIPES.indexOf(rc))) return; if (craft(rc)) drawBag(); else sound('naksu', 0.2, 0.6); }; list.append(b);
  }
  list.scrollTop = sort ? 0 : y;
}
function tapSlot(i, id) {
  if (free()) { if (requestAction(id ? 'palette' : 'select', id || i)) return; if (id) { G.bag[G.sel] = { id, n: 1 }; } else G.sel = i; return drawBag(); }
  if (picked === null) picked = G.bag[i] ? i : null; else { if (picked !== i && !requestAction('swap', picked, i)) swapSlots(picked, i); picked = null; } drawBag();
}
$('tabBag').onclick = () => { bagTab = 'bag'; drawBag(); }; $('tabCraft').onclick = () => { bagTab = 'craft'; picked = null; drawBag(true); };
$('closeBag').onclick = () => { show('play'); save(); };

// ---- Fingers on the world: the left lower corner walks, everything else looks, taps and digs ----
const STICK = 48, SLOP = 10, HOLD = 230, fingers = new Map(); let stickAt = null;
const home = () => cam.w > cam.h ? { x: 96, y: cam.h - 92 } : { x: 84, y: cam.h - 186 };
const inStick = (x, y) => cam.w > cam.h ? x < cam.w * 0.36 && y > cam.h * 0.36 : x < cam.w * 0.46 && y > cam.h * 0.56;
function letGo() { $('up').classList.remove('on'); $('downB').classList.remove('on'); fingers.clear(); Object.assign(input, { mx: 0, my: 0, jump: false, down: false, aim: null }); stickAt = null; if (cam.w > 1) placeStick(); }
function placeStick() { const s = stickAt || home(), e = $('stick'); e.style.left = s.x + 'px'; e.style.top = s.y + 'px'; e.style.opacity = stickAt ? 1 : 0.6; e.firstChild.style.transform = `translate(${input.mx * STICK}px,${input.my * STICK}px)`; }
function spot(e) { const r = $('g').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
const field = $('g');
field.addEventListener('pointerdown', e => {
  if (screenNow !== 'play') return; e.preventDefault(); try { field.setPointerCapture(e.pointerId); } catch (_) { /* a finger already gone */ }
  const s = spot(e), walk = inStick(s.x, s.y) && ![...fingers.values()].some(f => f.walk);
  fingers.set(e.pointerId, { walk, x0: s.x, y0: s.y, x: s.x, y: s.y, far: 0, at: performance.now(), dig: false });
  if (walk) { stickAt = { x: s.x, y: s.y }; placeStick(); }
});
field.addEventListener('pointermove', e => {
  const f = fingers.get(e.pointerId); if (!f || screenNow !== 'play') return;
  const s = spot(e), dx = s.x - f.x, dy = s.y - f.y; f.x = s.x; f.y = s.y; const was = f.far; f.far = Math.max(f.far, dist2(s.x - f.x0, s.y - f.y0));
  if (f.walk) {
    let mx = (s.x - stickAt.x) / STICK, my = (s.y - stickAt.y) / STICK; const l = dist2(mx, my);
    if (l > 1) { mx /= l; my /= l; if (l > 1.5) { stickAt.x += mx * (l - 1.5) * STICK; stickAt.y += my * (l - 1.5) * STICK; } } if (l < 0.14) mx = my = 0;
    input.mx = mx; input.my = my; placeStick(); return;
  }
  if (f.dig || f.far < SLOP || was < SLOP) return;   // the first move past the slop only starts the turn
  G.p.yaw -= dx * 0.0072; G.p.pitch = clamp(G.p.pitch - dy * 0.0072, -1.55, 1.55);
});
function lift(e, off) {
  const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
  if (f.walk) { input.mx = input.my = 0; stickAt = null; placeStick(); }
  if (f.dig) input.aim = null;
  // A short still touch is a tap, on the walking side as well.
  if (!off && screenNow === 'play' && !f.dig && f.far < SLOP && performance.now() - f.at < (f.walk ? 200 : 350)) { const d = rayAt(f.x, f.y); if (!requestAction('tap', d)) tapAt(d); }
}
field.addEventListener('pointerup', e => lift(e)); field.addEventListener('pointercancel', e => lift(e, true));
// A finger that stays still starts to dig, and then digs where it is.
function readFingers(now) { for (const f of fingers.values()) { if (!f.walk && !f.dig && f.far < SLOP && now - f.at > HOLD) f.dig = true; if (f.dig) input.aim = rayAt(f.x, f.y); } }
for (const [id, k] of [['up', 'jump'], ['downB', 'down']]) {
  $(id).addEventListener('pointerdown', e => { e.preventDefault(); if (screenNow === 'play') { input[k] = true; $(id).classList.add('on'); } });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(n, () => { input[k] = false; $(id).classList.remove('on'); });
}
$('fly').onclick = () => { if (requestAction('fly')) return; G.fly = !G.fly; dirtyHud = true; toast(G.fly ? 'Lennät: ⤒ ylös, ⤓ alas' : 'Kävelet'); };

// ---- Buttons ----
$('goSurvive').onclick = () => start('selviytyminen'); $('goFree').onclick = () => start('vapaa');
$('newSurvive').onclick = e => fresh('selviytyminen', e.target); $('newFree').onclick = e => fresh('vapaa', e.target);
function pause() { if (screenNow !== 'play' && screenNow !== 'bag') return; show('stop'); $('stopTitle').textContent = 'Tauko'; $('stopNote').textContent = party ? 'Peli jatkuu taustalla. Poistu huoneesta Pelit-valikosta.' : 'Maailma on tallessa tässä puhelimessa.'; $('resume').textContent = 'Jatka'; save(); if (storeFull) $('stopNote').textContent = 'Puhelimen muisti on täynnä: maailma ei tallentunut.'; }
$('pause').onclick = pause;
$('resume').onclick = () => { if (screenNow === 'dead') { if (requestAction('wake')) return; wakeUp(); show('play'); save(); } else show('play'); };
$('toMenu').onclick = () => { if (screenNow === 'dead') wakeUp(); save(); rooms.detachSolo(); show('menu'); $('sub').textContent = 'Kaiva, rakenna ja selviä yöstä omalla palikkasaarellasi.'; };
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); pause(); } }); addEventListener('pagehide', () => { save(); privateWriter?.close(); privateWriter = null; });
addEventListener('pageshow', e => { if (e.persisted && G) location.reload(); });

// ---- The loop: runs only while something can move ----
let before = 0, spare = 0, running = false;
function wake() { if (!running) { running = true; before = performance.now(); requestAnimationFrame(loop); } }
function loop(now) {
  fit();
  if (party && V3.failed && !party.failed) failParty(party);
  if (party && !party.host && !G && !rooms.paused && (party.retry -= (now-before)/1000) <= 0) refresh();
  if (party?.failed) { running = false; return; }
  if (screenNow === 'wait' && G) {
    if (V3.failed) { show('menu'); $('sub').textContent = 'Tämä puhelin ei osaa piirtää 3D-pelejä.'; }
    else if (V3.ready) { V3.draw(now, 30); if (!V3.pending()) openWorld(); }
  } else if (screenNow === 'play' || (party && G)) {
    if (screenNow === 'play') readFingers(now); spare = Math.min(0.1, spare + (now - before) / 1000);
    while (G && spare >= 1 / 60 && (party || screenNow === 'play')) { if (party) partyStep(1 / 60); else step(1 / 60); spare -= 1 / 60; }
    saveIn -= (now - before) / 1000; if (saveIn <= 0) save();
    for (const e of [...$('toast').children]) if (now - e.t > 2200) e.remove();
    if (G) { hud(); V3.draw(now); }
  }
  updateWind(screenNow === 'play' && G && night());
  before = now;
  if (party || screenNow === 'play' || screenNow === 'wait') requestAnimationFrame(loop); else { if (G && screenNow !== 'menu') hud(); running = false; }
}
let sizeWas = '';
function fit() {
  const r = $('g').getBoundingClientRect(), k = r.width + 'x' + r.height; if (k === sizeWas) return; sizeWas = k; cam.w = r.width; cam.h = r.height;
  document.body.classList.toggle('land', r.width > r.height); V3.resize(); letGo();
}
new ResizeObserver(() => { fit(); if (G && V3.ready && screenNow !== 'wait' && screenNow !== 'play') V3.draw(performance.now()); }).observe($('g'));
const goOn = show; show = name => { goOn(name); if (name === 'play' || name === 'wait') wake(); };
fit(); show('menu');

const worldView = watchWorld($('g'), () => [
  $('clock').textContent + (free() ? ' · Vapaa' : ' · ❤ ' + G.p.hp + ' · Ruoka ' + G.p.food + (G.p.under ? ' · Ilma ' + Math.ceil(G.p.air) : '')),
  screenNow === 'play' ? '' : screenNow === 'dead' ? 'Herääminen' : 'Tauko'
], letGo, () => { if (G && !running && V3.ready) V3.draw(performance.now()); });
setupFriends();
