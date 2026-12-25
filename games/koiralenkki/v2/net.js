'use strict';
// Koiran ulkoilutus v1: the walk with friends, 2-6 phones on one walk. One walks, the others are
// the dogs, and the next walk somebody else holds the leashes.
//
// The host's phone runs the only real walk (world.js) and sends all of it 12 times a second
// (packWalk). A guest sends its stick, its held button and its dash presses, on every change and at
// least 10 times a second. A guest silent for a second counts as having let go.
//
// A press is numbered (`p`), so a repeated message dashes once. `pid` is new each time a page
// opens: numbers from before a reload never mix with those after it.
//
// A guest moves its own figure at once with the host's own rules (moveDog, moveWalker, leashes).
// Each snapshot tells which of its messages the host had used (`e`: its stamp, and for how long):
// the guest compares the host's spot with where it itself was then, and makes up a part of the
// difference each time. Everybody else is drawn through lib/sulava-1.
//
// `hist` holds who has walked how often and everyone's points in this room. It goes whole in
// every snapshot and end message, so any phone can become the host and go on with it.
const RM = window.AiPelitRooms, SU = window.AiPelitSulava;
const stampNow = () => SU ? SU.now() : performance.now() / 1000;
const num = (v, a, b) => clamp(Number.isFinite(+v) ? +v : 0, a, b);
const PID = Math.random().toString(36).slice(2, 8);
const SEND_T = 1 / 12, MIN_DOGS = 2;
let hostSeq = 0, inputQ = 0, lastEnd = null;

// ---- Turns and points in this room: { code, n, by: { id: [walks, last walk, points] } } ----
let hist = { code: '', n: 0, by: {} };
function useHist(h) {
  if (!h || typeof h !== 'object' || !h.by) return;
  hist = h;
  try { sessionStorage.setItem('koiralenkki:vuorot', JSON.stringify(h)); } catch (e) {}
}
function roomHist() {
  if (hist.code === RM.code) return hist;
  let h = null;
  try { h = JSON.parse(sessionStorage.getItem('koiralenkki:vuorot')); } catch (e) {}
  return hist = h && h.by && h.code === RM.code ? h : { code: RM.code, n: 0, by: {} };
}
// Whoever has walked least; of those, whose walk is longest ago; then the room's own order.
function pickWalker(people) {
  const h = roomHist().by, of = p => h[p.id] || [0, 0, 0];
  return people.slice().sort((a, b) => of(a)[0] - of(b)[0] || of(a)[1] - of(b)[1] || people.indexOf(a) - people.indexOf(b))[0];
}

// ---- The start ----
const newRec = id => ({ id, pid: '', q: -1, st: null, at: performance.now(), x: 0, y: 0, h: false, p: 0, want: 0, o: '' });
const walkView = installWalkView();
function netStart(s) {
  if (walkView.viewing) return;
  net = { round: s.round, from: '', lastSeq: -1, last: null, recs: new Map(), tracks: new Map(), past: [], res: null, sendT: 0, sent: '', sentT: 0, o: '', fresh: true };
  hideAll(); letGo();
  world = null; me = null; brains = []; wBrain = null; result = null; seen = null; pops = []; presses = 0;
  mode = 'netwait';
  if (s.host && !s.over) {
    const people = s.players.slice(0, 6), walker = pickWalker(people);
    const list = people.map(p => ({ id: p.id, name: p.name, role: p === walker ? 'walker' : 'dog', cpu: 0 }));
    for (let i = 0; list.length < MIN_DOGS + 1; i++) list.push({ id: 'cpu' + i, name: DOG_NAMES[i], role: 'dog', cpu: 1 });
    world = newWalk(levelN, (Date.now() % 1e9) >>> 0, list);
    runIt();
    RM.send(hostState());
  }
  wake();
}
const figures = w => [w.walker].concat(w.dogs);
// This phone runs the walk from here on: from the start, or from the last snapshot (carry).
function runIt() {
  me = figures(world).find(o => o.id === RM.me) || null;
  brains = newBrains(world); wBrain = walkerBrain(world.seed + 5);
  net.recs.clear(); net.tracks.clear(); net.sendT = 0;
  for (const o of figures(world)) { o.draw = null; if (o !== me && o.cpu !== 1) net.recs.set(o.id, newRec(o.id)); }
  if (me) me.cpu = 0;
  mode = 'netplay';
}
function hostState() {
  const w = world, now = performance.now(), e = {};
  for (const r of net.recs.values()) if (r.st !== null) e[r.id] = [r.st, r2((now - r.at) / 1000)];
  const k = net.recs.get(w.walker.id);
  return { t: 's', round: net.round, seq: ++hostSeq, ph: w.ph, ps: figures(w).map(o => ({ id: o.id })), st: Math.round(stampNow() * 1000) / 1000, w: packWalk(w), o: w.walker === me ? (outfit ? outfit.id : '') : k ? k.o : '', hi: roomHist(), e };
}

// ---- A guest hears the host ----
function guestState(m, from) {
  if (net.res) return;
  if (net.from !== from) { net.from = from; net.lastSeq = -1; net.fresh = true; net.tracks.clear(); }   // a new host counts its own
  if (!(m.seq > net.lastSeq)) return;
  net.lastSeq = m.seq; net.last = m; net.o = String(m.o || '').slice(0, 40);
  useHist(m.hi);
  const s = m.w;
  if (!world || world.seed !== s.sd || world.level !== s.lv) { world = newWalk(s.lv, s.sd, peopleOf(s)); net.fresh = true; }
  const w = world, own = figures(w).find(o => o.id === RM.me) || null, mine = own && !RM.watching && s.who.find(a => a[0] === own.id)[2] === 0 ? own : null;
  if (own !== me) { me = own; net.fresh = true; }
  // My own figure stays where I have it, but takes the host's word at the start, after a fall or
  // when the computer has had it.
  const keep = mine && !net.fresh && w.ph === 'play' && s.ph === 'play' && !(mine === w.walker && s.k[5] > 0) ? mine : null;
  const t = w.t;
  unpackWalk(w, s, keep);
  if (!net.fresh && Math.abs(w.t - t) < 0.5) w.t = t + (w.t - t) * 0.15;   // so cars and bicycles do not jump
  net.mine = mine;
  if (keep) correct(keep, keep === w.walker ? s.k : s.d[keep.i], m.e && m.e[keep.id]);
  else net.past = [];
  for (const o of figures(w)) {
    if (o === mine) { o.draw = null; continue; }
    if (!SU) continue;
    let tr = net.tracks.get(o.id);
    if (!tr) net.tracks.set(o.id, tr = SU.track({ keys: ['x', 'y', 'face'], angles: ['face'], jump: 3 }));
    tr.push(m.st, o);
  }
  net.fresh = false;
  if (mode === 'netwait') { mode = 'netplay'; letGo(); }
}
// `a`: the host's spot of my figure; `e`: [the stamp of my message it was using, for how long].
function correct(o, a, e) {
  if (!e) return;
  const t = e[0] + e[1], P = net.past;
  while (P.length > 1 && P[1].t <= t) P.shift();
  if (!P.length || P[0].t > t + 0.05) return;
  const b = P[1], f = b ? clamp((t - P[0].t) / (b.t - P[0].t || 1), 0, 1) : 0;
  const ex = a[0] - (P[0].x + (b ? (b.x - P[0].x) * f : 0)), ey = a[1] - (P[0].y + (b ? (b.y - P[0].y) * f : 0));
  const k = Math.hypot(ex, ey) > 2.5 ? 1 : 0.35;
  o.x += ex * k; o.y += ey * k;
  for (const p of P) { p.x += ex * k; p.y += ey * k; }
}

// ---- Each frame, in a room ----
function netTick(dt) {
  if (!net || net.res || !world) return;
  if (RM.paused) { letGo(); return; }   // somebody is away: everyone waits
  if (RM.isHost) return hostTick(dt);
  const w = world, o = net.mine;
  if (w.ph === 'count') w.cd = Math.max(0, w.cd - dt);
  if (w.ph === 'play') {
    w.t += dt;
    for (const p of w.passers) p.y -= 1.1 * dt;
    if (o) for (let left = dt; left > 1e-9; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60);
      steerMe();
      if (o === w.walker) moveWalker(w, o, h); else { dashClock(o, h); moveDog(w, o, h); }
      leashes(w, h, o);
      slide(o, 0.3, w.posts, w.len);
    }
  }
  for (const f of figures(w)) { const tr = f !== o && net.tracks.get(f.id); if (tr) f.draw = Object.assign(f.draw || {}, tr.at()); }
  if (!o) return;
  const st = Math.round(stampNow() * 1000) / 1000, p = push();
  net.past.push({ t: st, x: o.x, y: o.y });
  if (net.past.length > 120) net.past.shift();
  const m = { x: r2(p.x), y: r2(p.y), h: btn !== null ? 1 : 0, p: presses }, key = JSON.stringify(m);
  net.sentT -= dt;
  if (net.sentT <= 0 || (key !== net.sent && net.sentT < 0.07)) {   // at most about 30 a second
    net.sent = key; net.sentT = 0.1;
    RM.send(Object.assign(m, { t: 'i', round: net.round, pid: PID, q: ++inputQ, st, o: outfit ? outfit.id : '' }));
  }
}
function hostTick(dt) {
  const w = world, now = performance.now();
  if (!brains.length) return;
  if (me) steerMe();
  for (const o of figures(w)) {
    const r = net.recs.get(o.id);
    if (o.cpu) { if (o === w.walker) walkerThink(w, wBrain, dt); else dogThink(w, o, brains[o.i], dt); continue; }
    if (!r) continue;
    const gone = now - r.at > 1000;
    o.ix = gone ? 0 : r.x; o.iy = gone ? 0 : r.y;
    if (o === w.walker) o.hold = !gone && r.h;
    // A press that came a moment before the wait was over still counts.
    else if (r.want > 0) { r.want -= dt; o.want = true; if (o.dash > 0) { r.want = 0; o.want = false; } }
  }
  step(w, dt);
  if (w.ph === 'over') return hostEnd();
  net.sendT -= dt;
  if (net.sendT <= 0) { net.sendT = SEND_T; RM.send(hostState()); }
}
function hostInput(m, from) {
  const r = net.recs.get(from);
  if (!r || !world) return;
  const p = Math.floor(num(m.p, 0, 1e6)), pid = String(m.pid);
  if (r.pid !== pid) { r.pid = pid; r.q = -1; r.p = p; }   // a page opened anew
  if (!(m.q > r.q)) return;
  r.q = m.q; r.at = performance.now(); r.st = num(m.st, 0, 1e9);
  r.x = num(m.x, -1, 1); r.y = num(m.y, -1, 1); r.h = !!m.h; r.o = typeof m.o === 'string' ? m.o.slice(0, 40) : '';
  if (p > r.p) { r.p = p; r.want = 0.25; }
}

// ---- Another phone becomes the host (rooms.js, carry) ----
function takeOver() {
  const m = net && net.last;
  if (!m || net.res || !world || m.ph === 'over') return false;
  unpackWalk(world, m.w);
  hostSeq = Math.max(hostSeq, m.seq); net.mine = null;
  runIt();
  return figures(world).filter(o => o.cpu === 2).map(o => o.id);
}
function giveUp() {
  if (!net) return;
  if (world) net.last = hostState();   // should the walk come straight back
  net.recs.clear(); brains = []; net.from = ''; net.mine = null;
}

// ---- The end ----
function hostEnd() {
  const w = world, h = JSON.parse(JSON.stringify(roomHist())), res = [];
  h.n++;
  for (const o of figures(w)) {
    const walker = o === w.walker, pts = walker ? walkerPoints(w) : dogPoints(o);
    if (o.cpu !== 1) { const b = h.by[o.id] || (h.by[o.id] = [0, 0, 0]); if (walker) { b[0]++; b[1] = h.n; } b[2] += pts; }
    res.push({ id: o.id, n: o.name, w: walker ? 1 : 0, c: o.cpu, i: walker ? -1 : o.i, p: pts, s: o.cpu === 1 ? null : h.by[o.id][2] });
  }
  const m = { t: 'end', round: net.round, home: w.home ? 1 : 0, res, hi: h };
  RM.send(hostState());
  RM.deliver(m);
  RM.endRound();
  netEnd(m);
}
// The result, on every phone; shown once.
function netEnd(m) {
  if (!net || net.res) return;
  net.res = m.res; lastEnd = m; useHist(m.hi);
  const dogs = m.res.filter(o => !o.w).sort((a, b) => b.p - a.p), top = dogs.length ? dogs[0].p : 0;
  const here = (RM.members || []).filter(p => p.on !== false), next = here.length ? pickWalker(here) : null;
  result = {
    net: true, home: !!m.home, next: next ? (next.id === RM.me ? 'sinä' : next.name) : '',
    rows: m.res.filter(o => o.w).concat(dogs).map(o => ({ name: o.id === RM.me ? 'Sinä' : o.n, me: o.id === RM.me, walker: !!o.w, cpu: !!o.c, pts: o.p, total: o.s, top: !o.w && top > 0 && o.p === top, col: o.w ? '#ffffff' : LOOKS[o.i % 5].own })),
  };
  if (RM.once(net.round)) showEnd(); else backRoom();
}
function backRoom() {
  if (!net || !net.res) return;
  const home = result.home;
  RM.note(result.rows.map(o => (o.walker ? '🚶 ' : '🐕 ') + o.name + ' ' + o.pts + ' p').join(' · '));
  toSolo();
  RM.backToRoom(home ? 'Koirat ovat kotona!' : 'Sydämet loppuivat kesken', home ? 'win' : 'lose');
}
function toSolo() {
  if (net) { net = null; world = null; me = null; brains = []; showMenu(); }
  roomControls();
}

// ---- The room screen: the host picks the walk; every walk is open there ----
let roomEl = null;
function roomControls() {
  if (!RM || !RM.extra || !RM.inRoom || RM.soloSession || RM.watchingSolo) return;
  if (!roomEl) {
    const css = document.createElement('style');
    css.textContent = '#klk-room{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:2px 0 4px}#klk-room p{margin:0;width:100%;text-align:center}' +
      '#aipr #klk-room button{font-size:15px;padding:7px 12px;background:#3f7f46;box-shadow:0 3px 0 #265230}#aipr #klk-room button.on{background:#e0483a;box-shadow:0 3px 0 #96271c}';
    document.head.appendChild(css);
    roomEl = document.createElement('div'); roomEl.id = 'klk-room';
    roomEl.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !RM.isHost || net) return;
      levelN = clamp(+b.dataset.n || 1, 1, LEVELS.length); wake(); roomControls();
    });
  }
  if (!roomEl.isConnected) RM.extra(roomEl);
  const next = pickWalker((RM.members || []).slice()), who = next ? `<p class="small">🚶 Taluttaa: ${esc(next.id === RM.me ? 'sinä' : next.name)} · muut ovat koiria</p>` : '';
  const h = (RM.members || []).find(p => p.id === RM.hostId);
  roomEl.innerHTML = who + (RM.isHost ? LEVELS.map((L, i) => `<button data-n="${i + 1}"${i + 1 === levelN ? ' class="on"' : ''}>${L.name}</button>`).join('') : `<p class="small">${h ? esc(h.name) : 'Huoneen tekijä'} valitsee lenkin.</p>`);
}

if (RM) {
  RM.on('start', netStart);
  RM.on('message', (m, from) => {
    if (!net || !m || m.round !== net.round) return;
    if (RM.isHost) { if (m.t === 'i') hostInput(m, from); return; }
    if (RM.hostId && from !== RM.hostId) return;
    if (m.t === 's') guestState(m, from); else if (m.t === 'end') netEnd(m);
  });
  RM.on('hello', id => {
    // Also a watcher, whom the walk does not know: it gets the picture, and nothing changes.
    if (net && !net.res && world) RM.send(hostState(), id);
    else if (lastEnd && lastEnd.round === RM.round) RM.send(lastEnd, id);
  });
  RM.on('continue', ids => { if (net && !net.res && world) for (const o of figures(world)) if (o !== me && o.cpu === 0 && ids.includes(o.id)) o.cpu = 2; });
  RM.on('back', id => {
    const o = net && !net.res && world && figures(world).find(f => f.id === id);
    if (!o || o.cpu !== 2) return;
    o.cpu = 0; o.ix = o.iy = 0; o.want = false; net.recs.set(id, newRec(id));
    if (o === world.walker) o.hold = false;
  });
  if (RM.carry) RM.carry({ take: takeOver, give: giveUp });
  RM.on('lobby', toSolo);
  RM.on('leave', () => {
    if (hist.code) {
      hist = { code: '', n: 0, by: {} };
      try { sessionStorage.removeItem('koiralenkki:vuorot'); } catch (e) {}
    }
    levelN = clamp(levelN, 1, opened);
    toSolo();
  });
  RM.on('menu', () => { levelN = clamp(levelN, 1, opened); if (net) toSolo(); else showMenu(); });
  RM.on('peers', roomControls);
}
begin();
