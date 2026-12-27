// The shared sheet: what has been loaded, what others draw, and what waits to be sent.
//
// The game is played online only (Eero's choice): nothing is drawn without the sheet. But strokes
// this phone has made wait in `queue`, saved on the phone, until the sheet has answered. A
// stroke sent twice is kept once (its key is its own), so whatever is unsure is simply sent again.
'use strict';
// On this phone only (the same place as back.js's AiPelitLaite, which loads later): another phone of
// the same player has strokes of its own.
const store = {
  get: (name) => { try { return JSON.parse(localStorage.getItem('ai-pelit:_laite:paperi:' + name)); } catch (e) { return null; } },
  set: (name, v) => { try { localStorage.setItem('ai-pelit:_laite:paperi:' + name, JSON.stringify(v)); return true; } catch (e) { return false; } },
};
const letters = (n, from) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => from[b % from.length]).join('');
const newKey = () => letters(12, 'abcdefghijklmnopqrstuvwxyz012345');

let secret = store.get('avain');
if (!/^[a-f0-9]{32}$/.test(secret || '')) store.set('avain', secret = letters(32, '0123456789abcdef'));
let me = store.get('oma') || ''; // this phone's public id on the sheet
let queue = store.get('jono') || []; // [{t: 'add', s} or {t: 'del', p, k}]
let socket = null, online = false, tries = 0, here = 1;
let gen = 0; // grows with each connection: strokes of an older one may have been removed since
let levels = new Set(); // the levels that have strokes
const have = new Set(); // 'level|cell' loaded in this connection
let asking = null, asked = 0; // the question on its way, {q, keys, m: the message}
let sent = null; // the queue's first one, on its way
let lastId = 0; // the newest arrival seen
let waitUntil = 0, why = ''; // the sheet said it is full, and what the player is told

function saveQueue() {
  if (!store.set('jono', queue)) say('Puhelimen muisti on täynnä. Uudet viivat eivät ehkä tallennu.');
}
// A stroke of this phone's own: on the paper at once, to the others as soon as it can.
function addMine(s) {
  levels.add(s.p.length);
  queue.push({ t: 'add', s });
  saveQueue();
  insert(dress({ ...s, i: Math.max(lastId, Date.now() * 1000) + queue.length, o: me, wait: true }));
  flush();
}
function removeMine(s) {
  removeStroke(idOf(s));
  const n = queue.findIndex((m) => m.t === 'add' && idOf(m.s) === idOf(s));
  if (n >= 0 && queue[n] !== sent) queue.splice(n, 1); // never sent
  if (n < 0 || queue[n] === sent || s.tried) queue.push({ t: 'del', p: s.p, k: s.k });
  saveQueue();
  flush();
}
const ready = () => online && Date.now() >= waitUntil; // whether one may draw
function flush() {
  if (!online || sent || !queue.length || Date.now() < waitUntil) return;
  sent = queue[0];
  const s = sent.t === 'add' && strokes.get(idOf(sent.s));
  if (s) s.tried = true;
  post(sent);
}
function answered(id) {
  if (!sent || idOf(sent.s || sent) !== id) return;
  if (queue[0] === sent) queue.shift();
  sent = null;
  saveQueue();
  flush();
}
function post(m) {
  if (socket && socket.readyState === 1) socket.send(JSON.stringify(m));
}

function connect() {
  if (location.protocol === 'file:') return;
  const ws = socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/paperi?v=1&key=' + secret);
  ws.onmessage = (e) => {
    if (ws !== socket) return;
    heardAt = Date.now();
    if (e.data !== '_pong') hear(JSON.parse(e.data));
  };
  ws.onclose = (e) => {
    if (ws !== socket) return;
    socket = null;
    online = false;
    sent = asking = null;
    others.clear();
    eyes.clear();
    dirty = true;
    if (e.code === 4002) return say('Peli on päivittynyt. Avaa se uudelleen hyllystä.', true);
    say(e.code === 4001 ? 'Paperilla on nyt liikaa piirtäjiä. Yritetään pian uudelleen.'
      : 'Ei yhteyttä. Yhdistetään…', true);
    setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(5, tries++)) * (0.7 + Math.random() * 0.6));
  };
}
let heardAt = 0;
setInterval(() => {
  if (!online) return;
  if (Date.now() - heardAt > 45000) return socket.close();
  socket.send('_ping');
  if (Date.now() >= waitUntil) { if (waitUntil) { waitUntil = 0; why = ''; say(''); look(); } flush(); }
}, 20000);

function hear(m) {
  if (m.t === 'hi') {
    if (me !== m.me) {
      const own = [...strokes.values()].filter((s) => s.wait);
      for (const s of own) removeStroke(idOf(s));
      store.set('oma', me = m.me);
      for (const s of own) insert(Object.assign(s, { o: me }));
    }
    levels = new Set([...m.lv, ...queue.filter((o) => o.s).map((o) => o.s.p.length)]);
    online = true;
    here = 1;
    eyes.clear();
    tries = 0;
    gen++;
    have.clear();
    waitUntil = 0;
    why = '';
    say(hint);
    hint = '';
    look();
    flush();
  } else if (m.t === 'n') {
    if (m.n > here) setTimeout(tellEye, 0, true); // somebody came, who has not seen this screen
    here = m.n;
    showPeople();
  } else if (m.t === 'seen') {
    if (!asking || asking.q !== m.q) return;
    const known = m.s.length < 40 ? insert : null, list = m.s.filter((s) => !dropped(s)).map(arrive);
    if (known) list.forEach(known); else insertMany(list);
    if (!m.end) return;
    if (m.next) return post({ ...asking.m, from: m.next }); // there is more: go on from there
    for (const k of asking.keys) have.add(k);
    asking = null;
    look();
  } else if (m.t === 'add') {
    const s = m.s;
    levels.add(s.p.length);
    others.delete(s.o + s.k);
    if (!dropped(s)) insert(arrive(s));
    answered(idOf(s));
  } else if (m.t === 'gone') {
    removeStroke(idOf(m));
    answered(idOf(m));
  } else if (m.t === 'wipe') {
    for (const s of [...strokes.values()]) if (s.o === m.o && !s.wait) removeStroke(idOf(s));
    look();
  } else if (m.t === 'live') {
    const id = m.o + m.k;
    let o = others.get(id);
    if (m.x) others.delete(id);
    else {
      if (!o) others.set(id, o = { p: m.p, cell: Geo.cell(m.p), c: m.c, w: m.w, pts: [] });
      if (o.pts.length < 4000) o.pts.push(...m.a);
      o.at = performance.now();
    }
    dirty = true;
  } else if (m.t === 'eye') {
    hearEye(m);
  } else if (m.t === 'no') {
    // Refused: a question is asked again later, a stroke the sheet does not take goes for good.
    if (!m.k) return askAgain(10000);
    if (!sent || !sent.s || sent.s.k !== m.k) return;
    const id = idOf(sent.s);
    removeStroke(id);
    answered(id);
  } else if (m.t === 'slow') {
    if (m.k) setTimeout(() => { sent = null; flush(); }, 1500);
    else askAgain(1500);
  } else if (m.t === 'full') {
    sent = asking = null;
    waitUntil = Date.now() + 10 * 60e3;
    why = m.why === 'day' ? 'Tämän päivän viivat on piirretty. Paperi aukeaa taas aamuyöllä.' : 'Paperi on aivan täynnä.';
    say(why, true);
  }
}
function askAgain(ms) {
  const old = asking;
  setTimeout(() => { if (old && asking === old) { asking = null; look(); } }, ms);
}
const dropped = (s) => queue.some((o) => o.t === 'del' && idOf(o) === idOf(s));
function arrive(s) {
  lastId = Math.max(lastId, s.i);
  s.gen = gen;
  return dress(s);
}

// ---- Loading what the view shows
function seenCells() { // and one cell more on each side
  const more = 1, out = [], a = Math.floor(cam.fx - W / 2 / cam.s) - more, b = Math.floor(cam.fx + W / 2 / cam.s) + more;
  const c = Math.floor(cam.fy - H / 2 / cam.s) - more, d = Math.floor(cam.fy + H / 2 / cam.s) + more, size = 1n << BigInt(cam.l);
  for (let y = Math.max(c, -9); y <= Math.min(d, 9); y++) {
    for (let x = Math.max(a, -9); x <= Math.min(b, 9); x++) {
      const X = cam.x + BigInt(x), Y = cam.y + BigInt(y);
      if (X >= 0n && Y >= 0n && X < size && Y < size) out.push([x, y]);
    }
  }
  return out;
}
function loaded(l, p) {
  for (let n = p.length; n >= Math.max(0, l - Geo.SEE); n--) if (have.has(l + '|' + p.slice(0, n))) return true;
  return false;
}
function look() {
  if (!online || asking || Date.now() < waitUntil) return;
  if (strokes.size > 40000) forget();
  const at = Geo.path(cam.l, cam.x, cam.y), offs = seenCells(), paths = offs.map((o) => Geo.cellsFor(at, [o], cam.l)[0]);
  // Levels that lack the same cells are asked for together; the rest in the next question.
  let c = '', l = [];
  const up = [], keys = [];
  for (const n of [...levels].sort((a, b) => a - b)) {
    if (n > cam.l + Geo.SEE) break;
    if (n < cam.l) {
      const cells = Geo.cellsFor(at, offs, n);
      if (cells.every((p) => loaded(n, p))) continue;
      up.push(n);
      for (const p of cells) keys.push(n + '|' + p);
    } else {
      const lack = offs.filter((o, i) => !loaded(n, paths[i]));
      if (!lack.length || (c && c !== String(lack))) continue;
      c = String(lack);
      l.push(n);
      offs.forEach((o, i) => { if (lack.includes(o)) keys.push(n + '|' + paths[i]); });
    }
  }
  if (!keys.length) { // everything is here: what this connection has not shown is gone from the sheet
    for (const s of [...strokes.values()]) {
      if (s.gen !== gen && !s.wait && (!levels.has(s.p.length) || loaded(s.p.length, s.p))) removeStroke(idOf(s));
    }
    return;
  }
  const n = c.split(',').map(Number), lack = [];
  if (c) for (let i = 0; i < n.length; i += 2) lack.push([n[i], n[i + 1]]);
  // The larger strokes are looked for around the whole view, so they get a question of their own.
  const q = ++asked;
  asking = up.length ? { q, keys: keys.filter((k) => up.includes(+k.split('|')[0])), m: { t: 'see', q, at, c: offs, l: [], up } }
    : { q, keys, m: { t: 'see', q, at, c: lack, l, up: [] } };
  post(asking.m);
}
function forget() {
  for (const [k, s] of strokes) if (!s.wait) strokes.delete(k);
  have.clear();
  insertMany([]);
}
