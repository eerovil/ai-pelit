'use strict';
// Möhkäle v6 (#688): playing with friends in a live room (public/rooms.js), together on one rock.
// The owner's choices: co-op on one shared rock; each player's own money and upgrades, the ship's
// guns shared (anyone pays toward the next level); the days together, a day ending when every
// miner is home or out of air, the next starting when everyone pressed "Laskeudu".
//
// The phone that made the room (the host) keeps the shared run: the true rock, the day, the guns,
// and every player's money, upgrades and bag. Each phone moves and digs its own miner on its own
// copy of the rock at once, and tells the host what it cut ('dig'); the host cuts what is still
// there, counts the ore into that player's bag by the bag rule of dig(), and tells everyone what
// really left the rock ('rock', numbered). Shells, loose pieces, the night and the day's end are
// the host's alone. A guest never saves; room rounds never touch the solo save.
//
// Messages, each with the round (r) and day:
//   guest → host: 'join' (a page that just started; a second one mid-day is a reload: that day is
//     lost, else a reload would be a free trip home), 'need' (a rock change went missing), 'p' (my
//     miner, ~10 Hz), 'dig' (n: rising per day, c: cut cells), 'done' (why), 'buy' (q: rising per
//     player, id, lvl), 'ready' (padAt).
//   host → guests: 'grid' (the whole rock, v), 'rock' (cells removed, v), 'st' (the run and this
//     player's part of it), 'ack' (a dig's n and the bag as counted), 'f' (everyone's miners and
//     who the round waits for, ~10 Hz; also the host's heartbeat), 'sh' (a day shell), 'end'.


const NET_GAP = 0.1;          // s between a phone's miner messages
const SILENT = 15;            // host: a miner unheard this long (room not paused) is done for the day
const DAY_SPARE = 45;         // host: the day's limit is the longest air time plus this
const HOST_GONE = 2;          // guest: no word from the host this long (its page asleep): stand still
const LEAD = 1;               // guest: its miner runs at most this many game seconds past the host's day clock
const RESEND = 1.5;           // s before an unanswered 'done', 'ready', 'buy' or 'join' goes again
const PART = 7000;            // a big message goes in parts this long (the room's cap is 64 000)
const COLS = ['#4fa3ff', '#3fcf7f', '#ff8a5c', '#c88aff'];

let NET = null;   // in a room: this phone's part of the round
let H = null;     // the host's shared run

// ---- Small helpers ----
function bagCount(bag) { let n = 0; for (let i = 1; i < bag.length; i++) if (isOre(i)) n += bag[i]; return n / VOX; }
function zeros() { return BLOCKS.map(() => 0); }
const r2 = v => Math.round(v * 100) / 100;
function nameOf(id) { return (NET && NET.names[id]) || 'Kaveri'; }
function waitNames() { return (NET.wait || []).filter(id => id !== R.me).map(nameOf); }

// A message too long for the room goes in parts that the other phone joins up again.
let bigSeq = 0;
function sendBig(msg, to) {
  const json = JSON.stringify(msg);
  if (json.length <= PART) return R.send(msg, to);
  const n = Math.ceil(json.length / PART), k = ++bigSeq;
  for (let i = 0; i < n; i++) R.send({ t: 'part', k, i, n, d: json.slice(i * PART, (i + 1) * PART) }, to);
}
// A guest keeps the parts of one message at a time: the room keeps their order, so a new number
// means the old one's parts will not all come.
let parts = null;
function partOf(m) {
  if (!parts || parts.k !== m.k) parts = { k: m.k, n: m.n, got: 0, d: [] };
  if (parts.d[m.i] === undefined) { parts.d[m.i] = String(m.d); parts.got++; }
  if (parts.got < parts.n) return null;
  const json = parts.d.join(''); parts = null;
  try { return JSON.parse(json); } catch (e) { return null; }
}

// Removed cells as runs of grid indexes: [start, length, start, length, ...] in base 36.
function packCells(list) {
  list.sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < list.length;) {
    let j = i + 1;
    while (j < list.length && list[j] <= list[j - 1] + 1) j++;
    out.push(list[i].toString(36), (list[j - 1] - list[i] + 1).toString(36));
    i = j;
  }
  return out.join(',');
}
function unpackCells(s) {
  const out = [];
  if (typeof s !== 'string' || !s) return out;
  const a = s.split(',');
  for (let i = 0; i + 1 < a.length; i += 2) {
    const j0 = parseInt(a[i], 36), n = parseInt(a[i + 1], 36);
    if (!(j0 >= 0) || !(n > 0) || j0 + n > NX * NY) return [];
    for (let k = 0; k < n; k++) out.push(j0 + k);
  }
  return out;
}
// Cells another phone said are gone: removed here too (drawn as the events say; no loose-piece
// check on a guest, the host sends the pieces).
function dropCells(list) {
  for (const j of list) {
    const t = grid[j];
    if (!t || t === PAD) continue;
    grid[j] = 0; G.mass--;
    const x = j % NX;
    events.push({ kind: 'cell', x, y: (j - x) / NX, t, why: 'net' });
  }
}

// ---- Joining a round ----

R.on('start', st => {
  if (R.watchingSolo && R.watching) return;
  quitRoom(true);
  NET = { host: st.host, round: st.round, names: {}, cols: {}, others: {}, v: 0, wait: [], view: 'wait',
    sendT: 0, heard: performance.now(), digN: 0, cut: [], base: zeros(), pend: [], q: 0, asked: {}, st: null,
    page: Math.random().toString(36).slice(2), dayStarted: 0, ready: false, buying: null, gap: false, hostDayT: 0 };
  document.body.classList.add('in-room');
  st.players.forEach((p, i) => {
    NET.names[p.id] = p.name; NET.cols[p.id] = COLS[i % COLS.length];
    if (p.id !== R.me) NET.others[p.id] = { tr: AiPelitSulava.track({ keys: ['x', 'y', 'up'], angles: ['up'], jump: 6 }), p: null };
  });
  // Back after the round ended: rooms.js sends its 'end' next, and that is all this phone hears.
  if (st.over) { NET.over = true; return; }
  stop(); flight = null; G = null;
  show(null);
  hint('Odotetaan huoneen tekijää…', 'tip', 30);
  if (st.host) hostStart(st.players);
  else { NET.asked.join = performance.now(); send({ t: 'join', page: NET.page }); }
  run();
});
function quitRoom(quiet) {
  document.body.classList.remove('in-room');
  if (!NET) { if (!quiet) showMenu(); return; }
  NET = null; H = null; parts = null;
  stop(); flight = null; G = null; debris = []; shells = []; events.length = 0;
  if (!quiet) showMenu();
}
R.on('lobby', () => { if (!R.watchingSolo) quitRoom(); });
R.on('leave', () => quitRoom());
R.on('menu', () => quitRoom());

// A guest's message to the host carries the round and the day.
// It also carries this page's id: the host drops what a page from before a reload sent late.
function send(m) { m.r = NET.round; m.day = NET.st ? NET.st.day : 0; m.pg = NET.page; R.send(m); }

// ---- The host's shared run ----

function hostStart(players) {
  newRun();
  paintRock(); drawBg();
  H = { v: 0, t: 0, day: 1, phase: 'dive', guns: 0, pot: 0, pl: {}, out: [], dayT: 0, shellIn: 0, over: null };
  for (const p of players) H.pl[p.id] = newPlayer();
  H.pl[R.me].joined = true;
  hostDay();
}
function newPlayer() {
  return { money: 0, earned: 0, up: { tool: 0, air: 0, bag: 0, scan: 0, jet: 0, ref: 0, guns: 0, lander: 0 }, padAt: 0,
    bag: zeros(), done: null, ready: false, lastDig: 0, lastReq: 0, lastAns: null, heard: 0, inL: true, joined: false,
    wasOut: false, lastAir: 0,
    released: false, quiet: false, rep: null, p: null };
}
function inRoundIds() { return Object.keys(H.pl).filter(id => !H.pl[id].released); }

// A new day for everyone.
function hostDay() {
  H.phase = 'dive'; H.dayT = 0; H.t = H.t || 0;
  G.up.guns = H.guns;
  H.shellIn = shellGap() * 0.6;
  for (const id of Object.keys(H.pl)) {
    const pl = H.pl[id];
    Object.assign(pl, { bag: zeros(), done: pl.released ? 'home' : null, quiet: false, ready: false, lastDig: 0, heard: H.t, inL: true, rep: null, p: null,
      wasOut: false, lastAir: UP.air.secs[pl.up.air] });
  }
  stAll();
}
function stFor(id) {
  const pl = H.pl[id];
  return { t: 'st', r: NET.round, day: H.day, phase: H.phase, guns: H.guns, pot: H.pot, seed: G.seed,
    you: { money: pl.money, earned: pl.earned, up: pl.up, padAt: pl.padAt, done: pl.done, ready: pl.ready,
      lastDig: pl.lastDig, lastReq: pl.lastReq, rep: pl.rep, bag: pl.bag } };
}
function stTo(id) { const m = stFor(id); if (id === R.me) applySt(m); else R.send(m, id); }
function stAll() { for (const id of Object.keys(H.pl)) stTo(id); hostWait(); }
// Whom the round waits for: the miners still out, or those not yet at the hatch.
function hostWait() {
  NET.wait = inRoundIds().filter(id => H.phase === 'dive' ? !H.pl[id].done : H.phase === 'shop' ? !H.pl[id].ready : false);
}
function sendGrid(to) {
  const m = { t: 'grid', r: NET.round, v: H.v, seed: G.seed };
  if (H.v) m.g = encodeGrid();   // an untouched rock is made again from its seed
  sendBig(m, to);
}

// A friend's message, after the fences: this round, this day, a player still in it.
function hostMsg(m, from) {
  const pl = H.pl[from];
  if (!pl || pl.released || m.r !== NET.round) return;
  if (m.t === 'join') {
    // The first one is the page that just joined the round; a later one is a reload, and a
    // reload mid-day loses that day's bag (the design review: no free way home).
    // A join sent again by the same page (its answer was slow) is no reload.
    if (pl.joined && pl.page !== m.page && H.phase === 'dive' && !pl.done) { pl.done = 'out'; pl.bag = zeros(); }
    else if (!pl.joined && pl.quiet && H.phase === 'dive') { pl.done = null; pl.quiet = false; }
    pl.joined = true; pl.page = m.page; pl.heard = H.t;
    sendGrid(from); stTo(from); hostWait();
    return;
  }
  if (m.pg !== pl.page) return;   // a page the host has since replaced (the review: no late dig from it)
  if (m.t === 'need') { sendGrid(from); return; }
  if (m.day !== H.day) return;
  if (m.t === 'buy') { hostBuy(from, m); return; }
  if (m.t === 'ready') {
    if (H.phase !== 'shop') return;
    const pads = UP.lander.pads[pl.up.lander];
    pl.padAt = m.padAt >= 0 && m.padAt < pads ? m.padAt | 0 : 0;
    if (!pl.ready) { pl.ready = true; stAll(); hostMaybeDay(); } else stTo(from);
    return;
  }
  if (H.phase !== 'dive') return;
  if (m.t === 'done') {
    if (!pl.done && ['home', 'out', 'space'].includes(m.why)) { pl.done = m.why; if (m.why !== 'home') pl.bag = zeros(); stAll(); hostWait(); }
    else stTo(from);
    return;
  }
  if (pl.done && m.t !== 'dig') return;
  if (m.t === 'p' && Array.isArray(m.p)) { pl.p = m.p; pl.heard = H.t; pl.inL = !!m.p[9]; pl.wasOut = !!m.p[13]; pl.lastAir = +m.p[10] || 0; return; }
  if (m.t === 'dig' && m.n > pl.lastDig) {
    pl.lastDig = m.n;
    const cap = UP.bag.cap[pl.up.bag], e0 = events.length;
    for (const j of unpackCells(m.c)) {
      const x = j % NX, t = removeCell(x, (j - x) / NX, 'dig');
      if (isOre(t) && !pl.done && bagCount(pl.bag) < cap) pl.bag[t]++;
    }
    detachNear(e0);
    R.send({ t: 'ack', r: NET.round, day: H.day, n: m.n, bag: pl.bag }, from);
  }
}
// A buy, or a payment toward the guns: once per request number, and only for the level it was for.
function hostBuy(id, m) {
  const pl = H.pl[id];
  if (!(m.q > pl.lastReq)) { if (m.q === pl.lastReq) stTo(id); return; }
  pl.lastReq = m.q;
  if (H.phase !== 'shop' || !UP[m.id]) return stTo(id);
  if (m.id === 'guns') {
    const p = UP.guns.price[H.guns + 1];
    if (p !== undefined && m.lvl === H.guns && pl.money > 0) {
      const pay = Math.min(pl.money, p - H.pot);
      pl.money -= pay; H.pot += pay;
      if (H.pot >= p) { H.guns++; H.pot = 0; G.up.guns = H.guns; }
      return stAll();
    }
  } else {
    const p = UP[m.id].price[pl.up[m.id] + 1];
    if (p !== undefined && m.lvl === pl.up[m.id] && pl.money >= p) { pl.money -= p; pl.up[m.id]++; }
  }
  stTo(id);
}
function hostMaybeDay(force) {
  if (H.phase !== 'shop') return;
  const ids = inRoundIds();
  if (!force && !ids.every(id => H.pl[id].ready)) return;
  H.day++;
  hostDay();
}

// One step of the shared day on the host, apart from its own miner: the day shells, loose pieces'
// drift, the rock breaking, and the miners who went quiet or ran past the day's limit.
// How a day ends for a miner the host stops hearing, one past the day's limit or one let go (v7, the
// design review): home with the bag only from inside the lander, after being out on the rock, and
// with air left by the clock (air runs in the lander too); else out, the bag lost.
function endedAs(pl) {
  return pl.inL && pl.wasOut && pl.lastAir - (H.t - pl.heard) > 0 ? 'home' : 'out';
}
function hostStep(dt) {
  if (H.phase !== 'dive') return;
  H.t += dt; H.dayT += dt;
  if (UP.guns.shots[H.guns]) {
    H.shellIn -= dt;
    if (H.shellIn <= 0) {
      H.shellIn = shellGap() * (0.6 + Math.random() * 0.8);
      const s = surfaceAt(-Math.PI * (0.1 + Math.random() * 0.8));
      if (s) { shells.push({ x: s.x, y: s.y, t: 0, fall: 0.7, host: true }); R.send({ t: 'sh', r: NET.round, day: H.day, x: r2(s.x), y: r2(s.y) }); }
    }
  }
  for (const p of debris) { p.age += dt; p.ox += p.vx * dt; p.oy += p.vy * dt; p.rot += p.vr * dt; }
  debris = debris.filter(p => p.age < 5);
  let limit = 0;
  for (const id of inRoundIds()) limit = Math.max(limit, UP.air.secs[H.pl[id].up.air]);
  const late = H.dayT > limit + DAY_SPARE;
  let changed = false;
  for (const id of inRoundIds()) {
    const pl = H.pl[id];
    if (pl.done || id === R.me) continue;
    if (late || H.t - pl.heard > SILENT) { pl.done = endedAs(pl); pl.quiet = !late; if (pl.done !== 'home') pl.bag = zeros(); changed = true; }
  }
  if (late && NET.view === 'dive' && G.dive && !G.dive.done) {
    const d = G.dive;
    d.done = inLander(d) && d.wasOut && d.air > 0 ? 'home' : 'out';
    minerDone(d.done, true);
  }
  if (changed) stAll();
  if (shareLeft() <= BREAK_AT) return hostNight(true);
  if (inRoundIds().every(id => H.pl[id].done)) hostNight(false);
}

// The day ends for everyone: each bag that came home is sold, the guns fire through the night,
// the whole rock goes to every phone, and the run goes on to the shop or ends.
function hostNight(broken) {
  if (H.phase !== 'dive') return;
  hostCollect(); events.length = 0; hostFlush();
  const price = priceOf(H.day);
  for (const id of Object.keys(H.pl)) {
    const pl = H.pl[id], why = broken && !pl.done ? 'home' : pl.done || 'home';
    const sold = why === 'home' ? Math.round(cargoValue(pl.bag) * price * (1 + UP.ref.bonus[pl.up.ref])) : 0;
    pl.money += sold; pl.earned += sold;
    pl.rep = { day: H.day, why, sold, price, night: 0, pieces: 0 };
    pl.bag = zeros();
  }
  let night = 0;
  if (!broken) {
    const n = UP.guns.shots[H.guns], m0 = G.mass, r = mulberry(G.seed * 7 + H.day * 131);
    for (let i = 0; i < n; i++) {
      const s = surfaceAt(r() * Math.PI * 2), e0 = events.length;
      if (s) blast(s.x, s.y, BLAST_NIGHT, 'night');
      detachNear(e0);
    }
    night = m0 - G.mass;
  }
  handleEvents();   // the night's craters painted here; the whole rock goes to the others below
  for (const id of Object.keys(H.pl)) H.pl[id].rep.night = night;
  shells = []; debris = [];
  H.out = [];   // the whole rock goes now; no list of what the night took
  H.v++;
  sendGrid();
  const won = shareLeft() <= BREAK_AT;
  if (won || H.day >= DAYS) {
    H.phase = 'end';
    const res = {};
    for (const id of Object.keys(H.pl)) res[id] = { earned: H.pl[id].earned, score: H.pl[id].earned + (won ? 1000 + (DAYS - H.day) * 400 : 0) };
    const end = { t: 'end', won, day: H.day, share: shareLeft(), res };
    R.deliver(end); R.endRound();
    stAll();
    roomEnd(end);
    return;
  }
  H.phase = 'shop';
  stAll();
}
// The cells that left the host's rock since the last message, to every phone.
function hostCollect() {
  for (const ev of events) {
    if (ev.kind === 'cell') H.out.push(ev.y * NX + ev.x);
    else if (ev.kind === 'piece') for (const c of ev.cells) H.out.push(c.y * NX + c.x);
  }
}
function hostFlush() {
  if (!H.out.length) return;
  H.v++;
  sendBig({ t: 'rock', r: NET.round, v: H.v, c: packCells(H.out) });
  H.out = [];
}

R.on('message', (m, from) => {
  if (!NET || !m || typeof m.t !== 'string') return;
  if (NET.over) { if (m.t === 'end') roomEnd(m); return; }
  if (NET.host) return H && hostMsg(m, from);
  if (m.t === 'part') { const whole = partOf(m); if (whole) guestMsg(whole); return; }
  guestMsg(m);
});
R.on('hello', id => { if (NET && NET.host && H && H.pl[id]) { H.pl[id].heard = H.t; sendGrid(id); stTo(id); } });
// "Jatka ilman heitä": the round goes on without them; their day ends as it stands.
R.on('continue', ids => {
  if (!NET || !NET.host || !H) return;
  for (const id of ids) {
    const pl = H.pl[id];
    if (!pl) continue;
    pl.released = true;
    if (H.phase === 'dive' && !pl.done) { pl.done = endedAs(pl); if (pl.done !== 'home') pl.bag = zeros(); }
  }
  stAll(); hostMaybeDay();
});
R.on('back', id => { if (NET && NET.host && H && H.pl[id]) { H.pl[id].released = false; H.pl[id].heard = H.t; hostWait(); } });

// ---- A guest hears the host ----

function guestMsg(m) {
  if (m.r !== undefined && m.r !== NET.round) return;
  if (m.t === 'grid') {
    // The whole rock: from its seed when untouched; this phone's own cuts not yet answered go.
    const g = m.g ? decodeGrid(m.g) : null;
    if (m.g && !g) return;
    const had = G && G.seed === m.seed ? seen : null;
    if (!G || G.seed !== m.seed) newRun(m.seed);
    else if (!g) grid = makeRockOnly(m.seed);
    if (g) grid = g;
    G.mass = countMass();
    roomFog(m.seed, had);
    NET.v = m.v; NET.gap = false; NET.cut = []; NET.pend = [];
    if (G.dive) G.dive.cargo = NET.base.slice();
    events.length = 0;
    paintRock(); drawBg();
    return;
  }
  if (!G) return;
  if (m.t === 'rock') {
    if (m.v <= NET.v || NET.gap) return;
    if (m.v !== NET.v + 1) { NET.gap = true; send({ t: 'need' }); return; }
    NET.v = m.v;
    dropCells(unpackCells(m.c));
    return;
  }
  if (m.t === 'st') { applySt(m); return; }
  if (m.t === 'ack') {
    if (!NET.st || m.day !== NET.st.day || !Array.isArray(m.bag)) return;
    NET.base = m.bag.slice();
    NET.pend = NET.pend.filter(b => b.n > m.n);
    previewBag();
    return;
  }
  if (m.t === 'f') { takeF(m); return; }
  if (m.t === 'sh' && NET.st && m.day === NET.st.day) { shells.push({ x: +m.x, y: +m.y, t: 0, fall: 0.7 }); return; }
  if (m.t === 'end') roomEnd(m);
}
// A rock with only its seed: what newRun() made, the pads laid.
function makeRockOnly(seed) {
  const keep = G, sh = shells, db = debris, sn = seen;
  newRun(seed);
  const g = grid;
  G = keep; shells = sh; debris = db; seen = sn;
  return g;
}

// ---- The dark in a room (v7) ----
// Each phone keeps its own dark, lit by its own lamp and scanner and by its friends' lamps. A guest
// that reloads mid-round gets the whole rock again; what it had seen comes back from 'huone-nakyma'
// (this round and rock only; written every FOG_SAVE s and on leaving the page). The run's own save
// is never touched in a room.
const FOG_KEY = 'huone-nakyma', FOG_SAVE = 5;
let fogSaveIn = FOG_SAVE;
function roomFog(seed, had) {
  fogInit();
  const add = a => { if (a && a.length === seen.length) for (let i = 0; i < a.length; i++) if (a[i] && grid[i] && !seen[i]) seen[i] = a[i]; };
  add(had);
  const o = load(FOG_KEY, null);
  if (o && o.room === R.code && o.round === NET.round && o.seed === seed) add(decodeGrid(o.seen, NX * NY, 3));
}
function saveRoomFog() {
  if (!NET || !G || NET.over) return;
  store(FOG_KEY, { room: R.code, round: NET.round, seed: G.seed, day: G.day, seen: encodeGrid(seen) });
}
addEventListener('pagehide', saveRoomFog);
// The friends' lamps light this phone's dark too, each by its own scanner level.
function friendLamps() {
  for (const id of Object.keys(NET.others)) {
    const o = NET.others[id], p = o.p;
    if (!p || p[11]) continue;
    const at = o.tr.at();
    if (!at) continue;
    reveal(at.x + Math.cos(at.up) * 0.5, at.y + Math.sin(at.up) * 0.5, LIGHTS[Math.min(LIGHTS.length - 1, p[14] | 0)], 1);
  }
}

// The bag shown: what the host counted, and this phone's cuts it has not answered yet.
function previewBag() {
  const d = G && G.dive;
  if (!d || d.done) return;
  const c = NET.base.slice();
  for (const b of NET.pend) for (let i = 0; i < c.length; i++) c[i] += b.ore[i];
  d.cargo = c;
}

// ---- Every phone: the run as the host keeps it ----

function applySt(m) {
  if (!G) return;
  NET.st = m;
  const y = m.you;
  G.money = y.money; G.earned = y.earned;
  G.up = Object.assign({}, y.up, { guns: m.guns });
  G.day = m.day;
  if (!NET.host) {
    // The host's numbers go on from where this phone's own left off (a reload starts at 0).
    NET.digN = Math.max(NET.digN, y.lastDig); NET.q = Math.max(NET.q, y.lastReq);
    if (NET.buying && y.lastReq >= NET.buying.q) NET.buying = null;
  }
  if (flight) return;   // the flight's end looks at the newest state again
  if (m.phase === 'dive') {
    const fresh = NET.dayStarted !== m.day;
    if (fresh) {
      NET.dayStarted = m.day; NET.ready = false; NET.hostDayT = 0;
      for (const id of Object.keys(NET.others)) NET.others[id].p = null;
      G.padAt = Math.min(y.padAt, G.pads.length - 1); G.pad = G.pads[G.padAt];
      startDay();
      NET.base = zeros(); NET.pend = []; NET.cut = []; NET.digN = Math.max(0, y.lastDig);
      if (NET.host) H.pl[R.me].bag = G.dive.cargo;
      else NET.base = (y.bag || zeros()).slice();
      if (y.done) { G.dive.done = y.done; standInLander(G.dive); NET.view = 'watch'; enterWatch(); }
      else {
        NET.view = 'flight'; launchSound();
        startFlight('down', () => { NET.view = 'dive'; enterDive(true); if (NET.st.phase !== 'dive' || NET.st.you.done) applySt(NET.st); });
      }
    } else if (y.done && G.dive && !G.dive.done) {
      // The host ended this miner's day (it went quiet, or the day ran out).
      G.dive.done = y.done; minerDone(y.done, true);
    }
  } else if (m.phase === 'shop') {
    G.phase = 'shop';
    G.report = y.rep;
    if (NET.view === 'dive' || NET.view === 'watch' || NET.view === 'wait') {
      G.dive = null; shells = []; debris = [];
      NET.view = 'flight';
      startFlight('up', () => { NET.view = 'ship'; showShip(true); roomShipBits(); if (NET.st.phase !== 'shop') applySt(NET.st); });
    } else if (NET.view === 'ship') { showSign(); shownAt = undefined; showCard(); roomShipBits(); }
  }
  if (m.phase === 'dive') G.phase = 'dive';
}
function standInLander(d) { d.x = d.lx; d.y = d.ly; d.up = d.lup; d.vx = d.vy = 0; d.dig = null; }

// This phone's miner is done for the day: it is in the ship's care and the view waits.
function minerDone(why, told) {
  const d = G.dive;
  d.done = why;
  if (!NET.host) {
    flushDigs();
    if (why !== 'home') { NET.base = zeros(); NET.pend = []; d.cargo = zeros(); }
  }
  else if (why !== 'home') { d.cargo = zeros(); H.pl[R.me].bag = d.cargo; }
  standInLander(d);
  // Nothing steps this miner's rockets, ore bits and scanner ring any more: they go with it.
  rockets = []; booms = []; orebits = []; orenames = []; scanRing = null;
  // Day one's controls tip goes with the controls.
  if (hintUntil && $('hint').className === 'tip') { $('hint').textContent = ''; hintUntil = 0; }
  if (NET.host) { const pl = H.pl[R.me]; if (!pl.done) { pl.done = why; stAll(); } }
  else if (!told) { NET.asked.done = 0; NET.doneWhy = why; }
  sound(why === 'home' ? 'onnistui' : 'kolari', { vol: why === 'home' ? 0.3 : 0.25 }, [why === 'home' ? 520 : 120, 0.2]);
  if (why === 'out') hint('Happi loppui! Drooni toi sinut alukseen, lasti menetettiin.', 'warn', 3);
  else if (why === 'space') hint('Eksyit avaruuteen! Drooni toi sinut alukseen, lasti menetettiin.', 'warn', 3);
  NET.view = 'watch';
  enterWatch();
}
function enterWatch() {
  mode = 'dive';
  show(null);
  for (const b of ['dig', 'auto', 'leave', 'pause']) $(b).hidden = true;
  $('hud').hidden = false;
  ctl.dig = false; ctl.sx = ctl.sy = 0;
  layout();
  moveCamera(0, true);
}

// The room's own lines ("Odotetaan: …") wait for the game's own hint to run out, and are written
// only when they change.
const ROOM_HINT = /^(Odotetaan|Tauko|Valmis)/;
function roomHint(text, cls) {
  const h = $('hint');
  if (hintUntil && !ROOM_HINT.test(h.textContent)) return;
  if (h.textContent !== text) { h.textContent = text; h.className = cls; }
  hintUntil = performance.now() + 400;
}

// ---- The frame in a room ----

function roomFrame(dt, ts) {
  const now = performance.now();
  // A guest waits for a host whose page is asleep, or so slowed (a phone in a pocket runs its
  // frames at about once a second) that this miner got ahead of the host's day clock (the review).
  const ahead = !NET.host && NET.view === 'dive' && G && G.dive && !G.dive.done && G.dive.t > NET.hostDayT + LEAD;
  const hostAway = !NET.host && (now - NET.heard > HOST_GONE * 1000 || ahead);
  const held = R.paused || hostAway;
  if (flight) flightTick(dt, ts / 1000);
  else if (NET.view === 'ship') shipTick(dt, ts / 1000);
  if (G && G.phase === 'dive' && G.dive && (NET.view === 'dive' || NET.view === 'watch' || NET.view === 'flight')) {
    if (!held) {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        if (NET.view === 'dive' && !G.dive.done) ownStep(STEP);
        if (NET.host && H) hostStep(STEP);
        if (!G || !G.dive) break;
        guestShells(STEP);
      }
      if (G && G.dive) friendLamps();
    } else acc = 0;
    if (NET.host && H) hostCollect();
    else if (NET.view === 'dive') takeCuts();
    handleEvents();
    if (!flight && G && G.dive) {
      moveCamera(dt);
      render(dt, ts / 1000);
      updateHud();
      airEffect(NET.view === 'dive' ? G.dive : null, ts);
      if ((fogSaveIn -= dt) <= 0) { fogSaveIn = FOG_SAVE; saveRoomFog(); }
      if (NET.view === 'dive') { showLook(); if (G.day === 1 && G.dive.t < 7 && !hintUntil && !held) controlsHint(G.dive); }
      if (held) roomHint(R.paused ? 'Tauko – odotetaan kaveria' : 'Odotetaan huoneen tekijää…', 'warn');
      else if (NET.view === 'watch') roomHint('Odotetaan: ' + (waitNames().join(', ') || '…'), 'tip');
      hintTick();
    }
  } else if (NET.host && H) { hostCollect(); events.length = 0; }
  else handleEvents();
  if (NET && NET.view === 'ship' && !flight) shipWait();
  if (NET) netSend(dt, held);
}

// This phone's own miner, one step: as step() in world.js, but no shells, no loose pieces on a
// guest (the host's), and no rock-breaking check (the host's).
function ownStep(dt) {
  const d = G.dive;
  d.t += dt;
  d.stun = Math.max(0, d.stun - dt);
  moveMiner(d, dt);
  const before = G.mass, e0 = events.length;
  dig(d, dt);
  if (NET.host && G.mass !== before) detachNear(e0);
  // Air runs in the lander too (v7, the owner), and Lähde waits for a walk out on the rock.
  d.air = Math.max(0, d.air - dt);
  if (!inLander(d)) d.wasOut = true;
  lookAround(d, dt);
  if (!d.warned && d.air < 30) { d.warned = true; hint('Happi vähissä – palaa laskeutujaan!', 'warn', 3); sound('halytys', { vol: 0.25 }, [880, 0.2]); }
  if (d.air <= 0) minerDone('out');
  else if (Math.hypot(d.x - ROCK_CX, d.y - ROCK_CY) > LOST_R) minerDone('space');
}
// Shells falling: drawn on every phone; the host's burst on the rock, and anyone's own miner too
// close is knocked back as in solo.
function guestShells(dt) {
  const d = G.dive;
  for (const s of shells) {
    s.t += dt;
    if (s.t >= s.fall && !s.done) {
      s.done = true;
      if (s.host) { const e0 = events.length; blast(s.x, s.y, BLAST_DAY, 'gun'); detachNear(e0); }
      events.push({ kind: 'boom', x: s.x, y: s.y });
      if (NET.view !== 'dive' || d.done) continue;
      const b = bodyAt(d.x, d.y, upVec(d)), dist = Math.hypot(b[0] - s.x, b[1] - s.y);
      if (dist < BLAST_DAY + 1.5) {
        const a = Math.atan2(b[1] - s.y, b[0] - s.x), U = upVec(d);
        d.vx += Math.cos(a) * 7 + U[0] * 3; d.vy += Math.sin(a) * 7 + U[1] * 3; d.stun = 0.8;
        events.push({ kind: 'dazed' });
      }
    }
  }
  shells = shells.filter(s => s.t < s.fall + 0.6);
}
// A guest gathers its own cuts for the next 'dig'.
function takeCuts() {
  for (const ev of events) if (ev.kind === 'cell' && ev.why === 'dig') NET.cut.push(ev.y * NX + ev.x);
}
function flushDigs() {
  if (NET.host || !NET.cut.length || !G.dive) return;
  const n = ++NET.digN;
  // The ore this batch put in the bag here, so the shown bag stays right until the host answers.
  const c = NET.base.slice();
  for (const b of NET.pend) for (let i = 0; i < c.length; i++) c[i] += b.ore[i];
  NET.pend.push({ n, ore: G.dive.cargo.map((v, i) => Math.max(0, v - c[i])) });
  send({ t: 'dig', n, c: packCells(NET.cut) });
  NET.cut = [];
}
function minerPack() {
  const d = G.dive;
  return [r2(AiPelitSulava.now()), r2(d.x), r2(d.y), r2(d.up), d.face || 1, d.jet ? 1 : 0,
    d.dig && typeof d.dig.a === 'number' ? r2(d.dig.a) : null, d.stun > 0 ? 1 : 0, G.up.tool, inLander(d) ? 1 : 0,
    r2(d.air), d.done ? 1 : 0, G.padAt, d.wasOut ? 1 : 0, G.up.scan || 0];
}
function netSend(dt, held) {
  if ((NET.sendT -= dt) > 0) return;
  NET.sendT = NET_GAP;
  const st = NET.st;
  if (NET.host) {
    if (!H) return;
    hostFlush();
    hostWait();
    const ps = {};
    for (const id of Object.keys(H.pl)) {
      const pl = H.pl[id];
      if (id === R.me || !pl.p || pl.released) continue;
      ps[id] = pl.done ? pl.p.slice(0, 11).concat([1], pl.p.slice(12)) : pl.p;
    }
    if (G && G.dive && H.phase === 'dive') ps[R.me] = minerPack();
    R.send({ t: 'f', r: NET.round, day: H.day, dt: r2(H.dayT), ps, w: NET.wait });
    for (const id of Object.keys(ps)) if (id !== R.me) takeSpot(id, ps[id]);
    return;
  }
  if (!st) { askAgain('join', () => ({ t: 'join', page: NET.page })); return; }
  if (NET.gap) askAgain('need', () => ({ t: 'need' }));
  if (st.phase === 'dive' && G && G.dive && !held) {
    if (NET.view === 'dive' && !G.dive.done) { flushDigs(); send({ t: 'p', p: minerPack() }); }
    if (G.dive.done && !st.you.done) askAgain('done', () => ({ t: 'done', why: G.dive.done }));
  }
  if (st.phase === 'shop') {
    if (NET.ready && !st.you.ready) askAgain('ready', () => ({ t: 'ready', padAt: G.padAt }));
    if (NET.buying) askAgain('buy', () => NET.buying);
  }
}
// Sends m again every RESEND s until the host's answer clears what asked for it.
function askAgain(k, make) {
  const now = performance.now();
  if (now - (NET.asked[k] || 0) < RESEND * 1000) return;
  NET.asked[k] = now;
  send(Object.assign({}, make()));
}
function takeF(m) {
  // Only the host's own tick counts as hearing it, and its day clock bounds this phone's miner.
  NET.heard = performance.now();
  if (NET.st && m.day === NET.st.day && typeof m.dt === 'number') NET.hostDayT = m.dt;
  NET.wait = Array.isArray(m.w) ? m.w : [];
  if (!m.ps) return;
  for (const id of Object.keys(m.ps)) if (id !== R.me) takeSpot(id, m.ps[id]);
}
function takeSpot(id, p) {
  const o = NET.others[id];
  if (!o || !Array.isArray(p)) return;
  if (!o.p || o.p[11] !== p[11]) o.tr.snap(p[0], { x: p[1], y: p[2], up: p[3] }); else o.tr.push(p[0], { x: p[1], y: p[2], up: p[3] });
  o.p = p;
}

// ---- Drawing the friends (draw.js calls these) ----

function drawOthers(now) {
  if (!NET || !G || !G.dive || G.phase !== 'dive') return;
  for (const id of Object.keys(NET.others)) {
    const o = NET.others[id], p = o.p;
    if (!p) continue;
    const pad = G.pads[Math.min(G.pads.length - 1, p[12] | 0)];
    drawLander({ lx: pad.x, ly: pad.y, lup: pad.up });
    if (p[11]) continue;   // done for the day
    const at = o.tr.at();
    if (!at) continue;
    const look = { face: p[4], jet: !!p[5], dig: p[6] === null ? null : { a: p[6], x: null }, stun: p[7] ? 1 : 0, tl: p[8], ground: true, vx: 0, up: at.up, x: at.x, y: at.y, climb: 0 };
    drawFigure(sxOf(at.x), syOf(at.y), at.up + Math.PI / 2, look, now);
    // The name over the helmet, turned with the miner.
    const U = [Math.cos(at.up), Math.sin(at.up)];
    cx.save();
    cx.translate(sxOf(at.x + U[0] * 1.5), syOf(at.y + U[1] * 1.5));
    cx.rotate(-viewRot(G.dive));
    cx.font = 'bold 12px system-ui'; cx.textAlign = 'center';
    cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fillText(nameOf(id), 1, 1);
    cx.fillStyle = NET.cols[id]; cx.fillText(nameOf(id), 0, 0);
    cx.restore();
  }
}
function miniOthers(x, y, m) {
  if (!NET) return;
  for (const id of Object.keys(NET.others)) {
    const p = NET.others[id].p;
    if (!p || p[11]) continue;
    cx.fillStyle = NET.cols[id];
    cx.fillRect(x + p[1] * m - 2, y + p[2] * m - 2, 4, 4);
  }
}

// ---- The ship in a room ----

// The hatch readies this phone; the host can also start the day for everyone.
function roomShipBits() {
  const st = NET.st;
  $('force').hidden = !(NET.host && st && st.phase === 'shop' && st.you.ready && NET.wait.length);
}
function shipWait() {
  const st = NET.st;
  if (!st || st.phase !== 'shop') return;
  roomShipBits();
  if (st.you.ready || NET.ready) roomHint('Valmis · odotetaan: ' + (waitNames().join(', ') || '…'), 'tip');
}
function roomReady() {
  if (!NET.st || NET.st.phase !== 'shop') return;
  NET.ready = true;
  sound('valinta', { vol: 0.25 }, [600, 0.05]);
  if (NET.host) hostMsg({ t: 'ready', r: NET.round, day: H.day, padAt: G.padAt }, R.me);
  else { NET.asked.ready = 0; }
  showCard();
}
function roomBuy(id) {
  if (!NET.st || NET.st.phase !== 'shop' || NET.buying) return;
  const m = { t: 'buy', q: ++NET.q, id, lvl: id === 'guns' ? NET.st.guns : G.up[id] };
  if (NET.host) { hostBuy(R.me, Object.assign(m, { r: NET.round, day: H.day })); sound('valinta', { vol: 0.3 }, [700, 0.06]); return; }
  NET.buying = m; NET.asked.buy = 0;
  sound('valinta', { vol: 0.3 }, [700, 0.06]);
}

// ---- The end ----

function roomEnd(m) {
  if (!NET || NET.ended) return;
  NET.ended = true;
  const mine = (m.res || {})[R.me] || { earned: G ? G.earned : 0, score: 0 };
  stop(); flight = null;
  G = G || newRun();
  G.phase = 'end';
  G.result = { won: !!m.won, day: m.day, score: mine.score, share: m.share, best: 0, record: false, first: false };
  NET.view = 'end';
  showEnd();
  $('again').hidden = true;
  // Together: "you" is all of you.
  $('end-text').textContent = m.won ? 'Tuhositte sen päivänä ' + m.day + '/' + DAYS + '. Maa on pelastettu.'
    : 'Tuhositte ' + Math.floor((1 - m.share) * 100) + ' % – ei aivan tarpeeksi.';
  $('end-menu').textContent = 'Takaisin huoneeseen';
  const names = Object.keys(m.res || {}).sort((a, b) => m.res[b].score - m.res[a].score)
    .map(id => (id === R.me ? 'Sinä' : nameOf(id)) + ' ' + m.res[id].score + ' p');
  $('end-best').textContent = names.join(' · ');
}
function roomEndBack() {
  const won = G && G.result && G.result.won;
  R.backToRoom(won ? 'Möhkäle hajosi – Maa pelastui!' : 'Möhkäle osui Maahan.', won ? 'win' : 'lose');
  NET = null; H = null; G = null;
  document.body.classList.remove('in-room');
  stop();
}

$('multi').addEventListener('click', () => R.open());
$('force').addEventListener('click', e => { e.preventDefault(); if (NET && NET.host && H) hostMaybeDay(true); });
