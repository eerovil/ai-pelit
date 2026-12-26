'use strict';
// Kameleontti v10 (#713, #971, #1033, #1040, #1047): the round with friends, 2-8 phones in one room (design on #713).
//
// The host's phone runs the round: the clock, the roles, the computer's players and every shot. Each
// phone moves its own player and sends its spot, pose and thing 15 times a second; the host sends the
// whole room as often, and every phone draws the others through lib/sulava-1.
//
// Who drives a player: `own` rises on continue (the computer takes over), back and hello, and the
// host takes only spots with the current count. `ep` rises on continue alone: the phone then starts
// again from the host's spot and forgets shots it had not got through. A spot also names the role
// its phone believes in: a found hider's late spots, still from its hiding place, are left out.
//
// Shots: a guest numbers its shots and sends those not yet confirmed in every spot; the host judges
// each number once, against its own players, and confirms the last one. So a lost or repeated message
// never costs five seconds twice. The page's own id (PID) lets a reloaded page number from 1 again.
//
// Paint: too big for every snapshot, so a picture travels whole in a message of its own. The host's
// snapshot tells each player's picture number (pv); a phone that has another one asks for it. A guest
// sends its own picture until the host confirms it, and says it is ready only after that.
const RM = window.AiPelitRooms, SU = window.AiPelitSulava;
const newPid = () => Math.random().toString(36).slice(2, 8);
let PID = newPid();
let lastEnd = null, hostSeq = 0;
const r3 = n => Math.round(n * 1000) / 1000, num = v => Number.isFinite(+v) ? +v : 0, r3s = l => l.map(r3);
const stampNow = () => SU ? SU.now() : performance.now() / 1000;
const shortText = v => typeof v === 'string' ? v.slice(0, 40) : '';
const tracks = new Map();
function pushSpot(k) { if (!SU) return; if (!tracks.has(k.id)) tracks.set(k.id, SU.track({ keys: ['x', 'y', 'z', 'f'], angles: ['f'], jump: 3 })); tracks.get(k.id).push(k.stamp || 0, { x: k.x, y: k.y, z: k.z, f: k.yaw }); }
function drawnSpot(k) { if (!world || runsHere(k)) return null; const t = tracks.get(k.id); return t ? t.at() : null; }
// Players this phone moves: its own; on the host also the computer's and those it took over.
function runsHere(k) { if (k === me) return !net.cpuMine; const rec = RM.isHost && net.recs.get(k.id); return !!rec && (rec.kind === 'cpu' || rec.drive || rec.hand); }

// ---- The host's snapshot ----
function hostState(source = net) {
  const w = world;
  return { t: 's', round: source.round, seq: ++hostSeq, seed: w.seed, map: w.map.id, mode: w.mode, ph: w.phase, left: r3(w.t), time: r3(w.time), hunt: r3(w.huntAt), won: w.won,
    sh: w.shots.map(s => [s.n, s.by, r3s(s.o), r3s(s.p), s.hit, s.miss ? 1 : 0, s.ax]),
    ks: w.ks.map(k => { const rec = source.recs.get(k.id) || {kind:k.cpu ? 'cpu' : 'me'}; return { id: k.id, n: k.name, w: rec.kind === 'cpu' ? 1 : rec.drive ? 2 : 0, own: k.own, ep: rec.ep, ack: [rec.pid, rec.done, rec.pic], s: r3(source === net ? k.stamp || 0 : w.time), o: k.fit,
      p: r3s([k.x, k.y, k.z, k.yaw, k.look, k.pitch]), po: k.pose, pr: k.prop, r: k.role === 'etsii' ? 1 : 0, f1: k.first ? 1 : 0, rd: k.ready ? 1 : 0, fz: r3(k.freeze), fa: k.foundAt === null ? -1 : r3(k.foundAt), fi: k.finds, pt: [r3(k.pts), r3(k.watch)], pv: k.pv }; }) };
}
// ---- The round moves to another phone (#875) ----
// This phone runs the round from now on, from the last snapshot it got; the others go on from where
// their own phones have them. Answers the ids the computer plays, or false with no round to go on with.
function takeOver() {
  if (net.camera || RM.watching) return false;
  const w = world, m = net.last;
  if (!w || !m || net.res) return false;
  hostSeq = Math.max(hostSeq, m.seq); tracks.clear(); net.recs.clear(); net.sent.clear();
  w.ai = null; w.shotN = Math.max(0, ...w.shots.map(s => s.n));
  for (const k of w.ks) {
    const a = m.ks.find(o => o.id === k.id), mine = k === me;
    k.own = a.own + 1;
    net.recs.set(k.id, { kind: mine ? 'me' : a.w === 1 ? 'cpu' : 'net', drive: a.w === 2 && !mine, hand: false, ep: a.ep + (mine && a.w === 2 ? 1 : 0), pid: mine ? '' : a.ack[0], done: mine ? 0 : a.ack[1], pic: mine ? 0 : a.ack[2], s: -1, bud: 2, budT: w.time });
    // Every picture goes out again under a number nobody has seen, but not one I know to be old.
    if (mine ? k.pv : a.pv) k.pv = a.pv + (mine || (net.have.get(k.id) || 0) >= a.pv ? 100 : 0);
  }
  const cool = me ? me.cool : 0;
  for (const [, o, d] of net.shots) { me.cool = 0; shoot(w, me, o, d); }   // shots of mine the old host never confirmed
  if (me) me.cool = Math.max(cool, me.cool);
  net.shots = []; net.cpuMine = false; net.sendT = 0; acc = 0; mode = 'netplay';
  return w.ks.filter(k => net.recs.get(k.id).drive).map(k => k.id);
}
// Another phone runs it now: this one is a guest that waits for the first snapshot, and sends its own
// paint again. The new host knows no shots of its, so they are numbered from 1.
function giveUp() {
  if (world) net.last = hostState();   // should the round come straight back
  net.recs.clear(); net.shots = []; net.shotN = 0; PID = newPid(); net.h = net.ep = -1; net.from = ''; net.mine = !!(me && me.pv);
  for (const k of world ? world.ks : []) { k.hv = k.pv; net.have.set(k.id, k.pv); }
}
const picture = (k, round = net.round) => Object.assign({ t: 'pic', round, id: k.id, pv: k.pv }, packPaint(k));

// No multiplayer ownership or input in the local simulation. A watcher cannot
// ask for missing pictures, so every greeting includes a complete baseline.
const soloView = {recs:new Map(), sent:new Map(), next:0, paintAt:0};
function sendSoloView(dt, to) {
  if (!to && (soloView.next -= dt) > 0) return;
  soloView.next = 1 / 15;
  soloView.round = RM.streaming;
  const state = hostState(soloView);
  state.camera = [view.yaw, view.pitch, painting, me.cool, fly && { x: r3(fly.x), y: r3(fly.y), z: r3(fly.z) }, zoom];
  const blind = me.role === 'etsii' && world.phase === 'hide';
  if (blind) state.ks = state.ks.filter(k => k.id === me.id);
  RM.send(state, to);
  if (blind || world.mode !== 'maalaus' || (!to && world.time < soloView.paintAt)) return;
  if (!to) soloView.paintAt = world.time + 0.35;
  for (const k of world.ks) {
    if (!k.pv || (!to && soloView.sent.get(k.id) === k.pv)) continue;
    RM.send(picture(k, state.round), to);
    if (!to) soloView.sent.set(k.id, k.pv);
  }
}

function netStart(s) {
  net = { round: s.round, lastSeq: -1, recs: new Map(), sent: new Map(), have: new Map(), res: null, sendT: 0, picT: 0, needT: 1, h: -1, ep: -1, cpuMine: false, shots: [], shotN: 0, picAck: 0, mine: false };
  tracks.clear(); world = me = null; mode = 'netwait'; freshRound();
  if (!s.host || s.over) return;
  const people = s.players.slice(0, 8), who = addCpus(people.map(p => ({ id: p.id, name: p.name, fit: p.id === RM.me ? outfitId() : '' })));
  world = newWorld((Date.now() % 1e9) >>> 0, pickMode, who, 0, pickSeekers(people.map(p => p.id), seekersOf(who.length), seekTurn), nextMap());
  for (const k of world.ks) { k.own = 0; net.recs.set(k.id, { kind: k.id === RM.me ? 'me' : k.cpu ? 'cpu' : 'net', drive: false, hand: false, ep: 0, pid: '', done: 0, pic: 0, s: -1, bud: 2, budT: 0 }); }
  me = byId(world, RM.me) || null; mode = 'netplay'; freshRound();
  RM.send(hostState());
}

// ---- A guest hears the host ----
function guestState(m) {
  if (net.from !== RM.hostId) { net.from = RM.hostId; net.lastSeq = -1; net.picAck = 0; tracks.clear(); }   // another phone's count and clock (#875)
  if (net.res || !(m.seq > net.lastSeq) || !Array.isArray(m.ks)) return;   // an older snapshot, overtaken
  net.lastSeq = m.seq; net.last = m;
  const watchingSolo = RM.watching && RM.me === 'me';
  if (watchingSolo) {
    if (!Array.isArray(m.camera) || !m.ks.some(k => k.id === 'me')) return;
    net.camera = m.camera;
  }
  const fresh = !world || world.seed !== m.seed || (watchingSolo && world.ks.length !== m.ks.length);
  if (fresh) {
    world = newWorld(m.seed, m.mode === 'esine' ? 'esine' : 'maalaus', m.ks.map(a => ({ id: a.id, name: a.n, cpu: a.w === 1, fit: shortText(a.o) })), 0, m.ks.filter(a => a.f1).map(a => a.id), m.map);
    me = byId(world, RM.me) || null; mode = 'netplay'; freshRound();
    shotSeen = Math.max(0, ...m.sh.map(s => s[0]));
    // Should I run the next round: whose turn it is to seek, and another place than this one.
    const turn = Math.max(0, ...seekTurn.values()) + 1; for (const a of m.ks) if (a.f1) seekTurn.set(a.id, turn);
    lastMap = m.map;
  }
  const w = world;
  w.phase = m.ph; w.t = m.left; w.time = m.time; w.huntAt = m.hunt; w.won = m.won;
  w.shots = m.sh.map(([n, by, o, p, hit, miss, ax]) => ({ n, by, o, p, hit, miss: !!miss, ax }));
  for (const a of m.ks) {
    const k = byId(w, a.id);
    if (!k) continue;
    k.own = a.own; k.stamp = a.s; k.finds = a.fi; k.foundAt = a.fa < 0 ? null : a.fa; k.hv = a.pv; [k.pts, k.watch] = Array.isArray(a.pt) ? a.pt.map(num) : [0, 0];
    const role = a.r ? 'etsii' : 'piilo', spot = () => { [k.x, k.y, k.z, k.yaw, k.look, k.pitch] = a.p.map(num); k.pose = a.po; k.prop = a.pr; k.ready = !!a.rd; k.freeze = a.fz; };
    if (k !== me) { k.fit = shortText(a.o); k.role = role; const x = k.x, z = k.z; spot(); k.moving = fresh ? 0 : Math.hypot(k.x - x, k.z - z) * 15; pushSpot(k); continue; }
    if (watchingSolo) {
      k.role = role; k.fit = shortText(a.o); spot();
      continue;
    }
    net.cpuMine = a.w === 2;
    if (a.ep !== net.ep) { net.ep = a.ep; net.shots = []; net.h = -1; }
    if (a.ack[0] === PID) { net.shots = net.shots.filter(s => s[0] > a.ack[1]); net.picAck = Math.max(net.picAck, a.ack[2]); }
    if (net.cpuMine || net.h < 0) { k.role = role; spot(); pushSpot(k); if (net.cpuMine) comeBack(); if (!fly) view.yaw = k.look; }
    else if (role !== k.role) { spot(); k.role = role; k.cool = 0; }   // found: I stand where the host stood me up
    net.h = net.cpuMine ? -1 : a.own;
  }
}
function guestPicture(m) {
  const k = world && byId(world, m.id);
  if (net.camera && (!Number.isSafeInteger(m.pv) || m.pv !== k?.hv)) return;
  if (!k || (net.have.get(k.id) || 0) >= m.pv) return;
  if (k === me && net.mine) return;   // I have painted since: mine is the newer one
  if (unpackPaint(k, m)) { net.have.set(k.id, m.pv); k.pv++; if (k === me) net.picAck = k.pv; }
}
// A shot of mine on a guest's phone: it flies at once, the host says what it did.
function netShoot(o, d) {
  if (net.cpuMine || net.h < 0 || me.freeze > 0 || me.cool > 0.02 || world.t <= 0) return;
  me.cool = RELOAD; net.shots.push([++net.shotN, r3s(o), d.map(v => Math.round(v * 1e5) / 1e5)]);
  let t = 40, hit = false; const wall = rayHouse(world.solids, o, d, 40); if (wall) t = wall.t;
  for (const h of hiders(world)) { const r = rayPlayer(h, o, d, t); if (r) { t = r.t; hit = true; } }
  sfx('kupla', 0.3, 1.4); showShot({ o, p: at(o, d, t), ax: wall ? wall.ax : 1, hit, by: me.id }, true);
}

// ---- The host hears a guest ----
function hostSpot(m, from) {
  const k = byId(world, from), rec = net.recs.get(from);
  if (!k || !rec || rec.kind !== 'net' || rec.drive || m.h !== k.own || !Array.isArray(m.p) || m.p.length !== 6 || !m.p.every(Number.isFinite)) return;
  const pid = shortText(m.pid);
  if (pid !== rec.pid) { rec.pid = pid; rec.done = 0; rec.pic = 0; rec.s = -1; }
  rec.hand = false; k.fit = shortText(m.o);
  if ((m.r ? 'etsii' : 'piilo') !== k.role) return;   // it has not heard yet that it was found
  if (m.s > rec.s && !(k.role === 'etsii' && world.phase === 'hide')) {
    const dt = Math.max(0.03, num(m.s) - rec.s), x = k.x, z = k.z;
    rec.s = num(m.s); k.stamp = rec.s; [k.x, k.y, k.z, k.yaw, k.look, k.pitch] = m.p;
    k.x = clamp(k.x, -HX + 0.2, HX - 0.2); k.z = clamp(k.z, -HZ + 0.2, HZ - 0.2); k.y = clamp(k.y, 0, 6); k.moving = Math.hypot(k.x - x, k.z - z) / dt;
    if (k.role === 'piilo') {
      if (world.mode === 'maalaus') k.pose = POSES[m.po] ? m.po : 0;
      else if (world.map.kinds.includes(m.pr)) k.prop = m.pr;
      k.ready = m.rd === 1;
    }
    pushSpot(k);
  }
  if (RM.paused || !Array.isArray(m.shots)) return;   // while the room waits, shots wait too: the phone sends them again
  for (const s of m.shots) {
    if (!Array.isArray(s) || s[0] !== rec.done + 1 || ![s[1], s[2]].every(v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))) continue;
    rec.done = s[0];
    // Messages bunch up on the way, so a phone's pace is judged by a budget and not by the gap between two.
    rec.bud = Math.min(3, rec.bud + (world.time - rec.budT) / RELOAD); rec.budT = world.time;
    if (rec.bud < 0.9) continue;
    rec.bud--;
    const l = Math.hypot(...s[2]) || 1, e = eyeOf(k), o = Math.hypot(...s[1].map((v, i) => v - e[i])) < 1.5 ? s[1] : e;
    k.cool = 0; shoot(world, k, o, s[2].map(v => v / l));
  }
}
function hostPicture(m, from) {
  const k = byId(world, from), rec = net.recs.get(from);
  if (!k || !rec || rec.kind !== 'net' || rec.drive || m.h !== k.own || world.mode !== 'maalaus') return;
  if (shortText(m.pid) !== rec.pid) { rec.pid = shortText(m.pid); rec.done = 0; rec.pic = 0; rec.s = -1; }
  if (m.v > rec.pic && (k.role !== 'piilo' || unpackPaint(k, m))) { rec.pic = m.v; k.pv++; }
}

// ---- Each frame, in a room ----
function netTick(dt) {
  if (!net || net.camera || net.res || !world || RM.paused) return;
  const host = RM.isHost;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    if (me && !net.cpuMine && (host || net.h >= 0)) driveMe(STEP);
    if (host) { for (const k of world.ks) { if (k !== me && runsHere(k)) driveCpu(k, STEP); if (runsHere(k)) k.stamp = stampNow(); } tickClock(world, STEP); }
    else { world.time += STEP; if (world.phase !== 'over') world.t = Math.max(0, world.t - STEP); if (me) { me.cool = Math.max(0, me.cool - STEP); me.freeze = Math.max(0, me.freeze - STEP); } }
  }
  if (host && world.phase === 'over') { hostEnd(); return; }
  if ((net.picT -= dt) <= 0) { net.picT = 0.35; host ? hostPictures() : guestPictures(); }
  if ((net.sendT -= dt) > 0) return;
  net.sendT = 1 / 15;
  if (host) RM.send(hostState());
  else if (me && net.h >= 0) RM.send({ t: 'p', round: net.round, h: net.h, pid: PID, s: r3(stampNow()), p: r3s([me.x, me.y, me.z, me.yaw, fly ? me.look : view.yaw, fly ? me.pitch : view.pitch]), po: me.pose, pr: me.prop, r: me.role === 'etsii' ? 1 : 0, o: outfitId(),
    rd: me.ready && (world.mode !== 'maalaus' || net.picAck >= me.pv) ? 1 : 0, shots: net.shots.slice(0, 6) });
}
function hostPictures() { if (world.mode === 'maalaus') for (const k of world.ks) if (k.role === 'piilo' && (net.sent.get(k.id) || 0) < k.pv) { net.sent.set(k.id, k.pv); RM.send(picture(k)); } }
function guestPictures() {
  if (world.mode !== 'maalaus') return;
  if (me && me.role === 'piilo' && net.h >= 0 && me.pv > net.picAck && net.mine) RM.send(Object.assign({ t: 'pic', round: net.round, h: net.h, pid: PID, v: me.pv }, packPaint(me)));
  // Pictures that should have come by now: asked for again.
  const miss = world.ks.filter(k => k.role === 'piilo' && k.hv > (net.have.get(k.id) || 0) && !(k === me && net.mine)).map(k => k.id);
  net.needT = miss.length ? net.needT - 0.35 : 1;
  if (net.needT <= 0) { net.needT = 1.2; RM.send({ t: 'need', round: net.round, ids: miss }); }
}

// ---- The end ----
function hostEnd() {
  const m = { t: 'end', round: net.round, won: world.won, res: resultOf(world) };
  RM.send(hostState()); RM.deliver(m); RM.endRound(); netEnd(m);
}
function netEnd(m) {
  if (!net || net.res || !Array.isArray(m.res)) return;
  net.res = m.res; if (RM.isHost) lastEnd = m;
  const row = m.res.find(o => o.id === RM.me);
  result = { net: true, won: !!(row && row.w), side: m.won, rows: m.res };
  if (RM.once(net.round)) showEnd(); else backRoom();   // seen already: straight back to the room
}
function backRoom() {
  if (!net || !net.res) return;
  const r = result, words = endWords(r.rows.find(o => o.id === RM.me), r.side, r.rows), t = (words.why ? words.why.replace('!', '') + ' · ' : '') + words.round;
  RM.note('🏆 ' + r.rows.filter(o => o.w).map(o => o.id === RM.me ? 'Sinä' : o.n).join(', '));
  toSolo(); RM.backToRoom((r.won ? 'Voitit! ' : '') + t, r.won ? 'win' : 'lose');
}
function toSolo() { if (!net) return; net = null; tracks.clear(); showMenu(); }
// On the room mode: the host picks how and where the next round is played, everyone their outfit.
let extraEl = null, extraHost = null;
function roomControls() {
  if (!RM.extra || !RM.inRoom || (extraEl && extraHost === RM.isHost)) return;
  extraHost = RM.isHost; extraEl = document.createElement('div'); extraEl.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center';
  const put = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', f); extraEl.appendChild(b); return b; };
  if (RM.isHost) {
    const both = ['maalaus', 'esine'].map(m => [m, put(MODE_NAME[m], () => { pickMode = m; save('tila', m); mark(); })]), maps = MAP_PICKS.map(id => [id, put(mapLabel(id), () => { pickMap = id; save('kentta', id); mark(); })]);
    const mark = () => [[pickMode, both], [pickMap, maps]].forEach(([now, l]) => l.forEach(([id, b]) => { b.setAttribute('aria-pressed', now === id); b.style.outline = now === id ? '3px solid #ffd54a' : ''; b.style.opacity = now === id ? 1 : 0.65; }));
    mark();
  }
  if (outfit) put('👕 Asu', () => AiPelitOutfits.open());
  RM.extra(extraEl);
}
if (RM) {
  RM.on('start', netStart);
  RM.on('shareFailed', () => { if (mode === 'end' && !result?.net) replay(); });
  if (RM.carry) RM.carry({ take: () => net ? takeOver() : false, give: () => { if (net) giveUp(); } });
  RM.on('message', (m, from) => {
    if (!net || !m || m.round !== net.round) return;
    if (RM.isHost) {
      if (!world || net.res) return;
      if (m.t === 'p') hostSpot(m, from); else if (m.t === 'pic') hostPicture(m, from);
      else if (m.t === 'need' && Array.isArray(m.ids)) for (const id of m.ids.slice(0, 8)) { const k = byId(world, id); if (k) RM.send(picture(k), from); }
    } else if (from !== RM.hostId && RM.hostId) return;
    else if (m.t === 's') guestState(m); else if (m.t === 'pic') guestPicture(m); else if (m.t === 'end') netEnd(m);
  });
  RM.on('hello', id => {
    if (!net && RM.streaming && world) return sendSoloView(0, id);
    if (net && !net.res && world) { const k = byId(world, id), rec = net.recs.get(id); if (k && rec && rec.kind === 'net' && !rec.drive) k.own++; RM.send(hostState(), id); }
    else if (lastEnd && lastEnd.round === RM.round) RM.send(lastEnd, id);
  });
  RM.on('continue', ids => {
    if (!net || net.res || !world) return;
    for (const id of ids) {
      const k = byId(world, id), rec = net.recs.get(id);
      if (!k || rec.kind !== 'net' || rec.drive) continue;
      rec.drive = true; rec.hand = false; rec.ep++; k.own++; k.ready = true; k.moving = 0;   // a hider stays as it is, a seeker goes on searching
    }
  });
  RM.on('back', id => {
    const k = net && world && byId(world, id), rec = k && net.recs.get(id);
    if (!rec || !rec.drive) return;
    rec.drive = false; rec.hand = true; k.own++; RM.send(hostState(), id);   // the computer plays on until the phone's first spot
  });
  RM.on('lobby', toSolo); RM.on('leave', () => { extraEl = null; toSolo(); });   // the next room's buttons show the picks of then
  RM.on('menu', () => { if (net) toSolo(); else showMenu(); });
  RM.on('peers', roomControls);
}
onResize();
if (RM && RM.inRoom) hideAll(); else showMenu();
requestAnimationFrame(frame);
