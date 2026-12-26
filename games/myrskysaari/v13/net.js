'use strict';
// Myrskysaari v6: the round with friends, 2-8 phones in one room (design on #696).
//
// The host's phone runs the round: its clock `rt`, the computer's players, everyone's health, who is
// out and who wins. Each phone moves its own player itself and sends its spot 15 times a second;
// the host sends the whole room as often, and every phone draws the others through lib/sulava-1.
//
// Who drives a player: each has a hand-over count `own`. The host raises it on `continue` (the
// computer takes over), `back` and `hello`, and takes only spots with the current count. `ep`
// rises on `continue` alone: a phone that sees it rise starts again from the host's spot, with
// the host's magazine, and forgets the hits it had not got through.
//
// Hits: a guest's phone sees what its own balls hit. It numbers each hit and sends the ones the
// host has not yet confirmed in every spot; the host takes each number once and confirms the last
// one in its snapshot, so a lost or repeated message changes nothing. The page has an id of its own
// (`pid`), so a reloaded page starts numbering from 1 again. A phone cannot hit more often than
// its blaster fires: a budget of one magazine that refills at the blaster's own average rate.
// Blasters to pick up: the host alone says who got one (takeItems) and its snapshot says which are
// gone (`it`) and each player's blaster and pick-up count (`g`, `gn`). A phone starts the new
// magazine when its count rises, and the host takes its word on blaster and balls only with the
// newest count. A hit names its blaster; for a picked-up one the host allows as many hits as that
// player's pick-ups held balls (`pow`).
// The parachute (`ch`) goes only from open to gone, and the host closes it itself CHUTE_T s into the
// round, so a phone cannot stay out of the balls' reach with it.
// Friends' phones are trusted for the rest (where they are and what they hit).
const SU = window.AiPelitSulava;
const newPid = () => Math.random().toString(36).slice(2, 8);
let PID = newPid();
const HIT_RATE = MAG / (MAG * FIRE_DT + RELOAD), HIT_CAP = MAG + 4;
const CHUTE_T = 15;
let lastEnd = null, hostSeq = 0;
const r3 = n => Math.round(n * 1000) / 1000, num = v => Number.isFinite(+v) ? +v : 0;
const stampNow = () => SU ? SU.now() : performance.now() / 1000;
const outfitStr = v => typeof v === 'string' ? v.slice(0, 40) : '';
// What a phone says of its player's looks: the outfit `o`, and the hat and the dance in `e`.
function setLooks(k, a) { k.o = outfitStr(a.o); const e = Array.isArray(a.e) ? a.e : []; k.hat = pickOf(HATS, e[0]); k.dance = pickOf(DANCES, e[1]); }

const tracks = new Map();
function trackOf(id) {
  if (!tracks.has(id) && SU) tracks.set(id, SU.track({ keys: ['x', 'y', 'z', 'f'], angles: ['f'], jump: 4 }));
  return tracks.get(id);
}
const pushSpot = k => { const t = trackOf(k.id); if (t) t.push(k.stamp, { x: k.x, y: k.y, z: k.z, f: k.yaw }); };
function drawnSpot(k) { if (!world || runsHere(k) || k.out) return null; const t = trackOf(k.id); return t ? t.at() : null; }
// Players this phone moves: its own; on the host also the computer's and those it took over.
function runsHere(k) {
  if (k === me) return !net.cpuMine;
  if (!RM.isHost) return false;
  const rec = net.recs.get(k.id);
  return !!rec && (rec.kind === 'cpu' || rec.drive || rec.hand || rec.silent);
}

// ---- The host's snapshot ----
function hostState(solo) {
  const w = world;
  return { t: 's', round: solo || net.round, seq: ++hostSeq, seed: w.seed, rt: r3(w.rt), ph: w.ph, it: w.items.reduce((n, o, i) => n | (o.taken ? 1 << i : 0), 0), md: w.m, cr: w.crown ? [w.crown.by, r3(w.crown.x), r3(w.crown.y), r3(w.crown.z)] : 0, fl: w.flags ? w.flags.map(f => [f.by, r3(f.x), r3(f.y), r3(f.z), f.home ? 1 : 0]) : 0, cp: w.caps || 0, ps: w.ps.map(k => {
    const rec = solo ? {kind:k.kind, ep:0, pid:'', done:0} : net.recs.get(k.id);
    return { id: k.id, n: k.name, c: k.col, w: rec.kind === 'cpu' ? 1 : rec.drive ? 2 : 0, hl: rec.helped ? 1 : 0, own: k.own, ch: k.chute ? 1 : 0, ep: rec.ep, ack: [rec.pid, rec.done], s: r3(solo ? w.rt : k.stamp), o: k.o, e: [k.hat, k.dance],
      p: [k.x, k.y, k.z, k.vx, k.vy, k.vz, k.yaw, k.pitch].map(r3), hp: r3(k.hp), ko: k.ko, tm: k.tm, f: k.falls, ct: r3(k.ct), out: k.out ? [r3(k.outRt), k.place] : 0, by: k.by, sb: k.shotBy, sn: k.shotN, m: k.mag, g: k.wpn, gn: k.gn, rl: r3(k.reload), sh: k.shots, d: k.dir.map(r3), j: k.jumps };
  }) };
}
// ---- The round moves to another phone (#875) ----
// This phone runs the round from now on, from the last snapshot it got: the others go on from where
// their own phones have them. What the snapshot does not tell (the computer's plans, when a thing was
// taken) starts anew. Answers the ids the computer plays, or false when there is no round to go on with.
function takeOver() {
  const w = world, m = net.last;
  if (!w || !m || net.res || w.ph === 'over') return false;
  hostSeq = Math.max(hostSeq, m.seq); tracks.clear(); net.recs.clear();
  brains = w.ps.map((k, i) => {
    const a = m.ps.find(o => o.id === k.id), mine = k === me, kind = mine ? 'me' : a.w === 1 ? 'cpu' : 'net', drive = a.w === 2 && !mine;
    k.kind = kind; k.own = a.own + 1; k.up = k.chute ? w.rt : 0;
    net.recs.set(k.id, { kind, drive, hand: false, silent: false, helped: a.w === 2 || !!a.hl, inT: performance.now(), ep: a.ep + (mine && a.w === 2 ? 1 : 0), pid: mine ? '' : a.ack[0], done: mine ? 0 : a.ack[1], s: -1, bud: HIT_CAP, budT: w.rt,
      pow: WPN.map((g, n) => n && n === k.wpn ? g.mag * g.n : 0) });
    return kind === 'cpu' || drive ? cpuBrain(1, w.seed + i * 31 + 7) : null;
  });
  for (const o of w.items) if (o.taken) o.gone = w.rt;
  for (const [, id, g] of net.hits) { const o = byId(w, id); if (o && o !== me) hurt(w, o, WPN[g].dmg, me); }   // hits of mine the old host never confirmed
  net.cpuMine = false; net.hits = []; net.sendT = 0; acc = 0; mode = 'netplay';
  return w.ps.filter(k => net.recs.get(k.id).drive).map(k => k.id);
}
// Another phone runs it now: this one is a guest that waits for the first snapshot.
function giveUp() {
  if (world) net.last = hostState();   // should the round come straight back
  net.recs.clear(); brains = []; net.hits = []; net.hitN = 0; PID = newPid(); net.h = net.ep = -1; net.from = '';
}
function setSpot(k, p) { [k.x, k.y, k.z, k.vx, k.vy, k.vz, k.yaw, k.pitch] = p.map(num); }
// Another phone's shot: a ball to look at only.
function showShots(k, n, dir) {
  if (n > k.shots && Array.isArray(dir) && world.ph === 'play' && !k.out) { k.dir = [num(dir[0]), num(dir[1]), num(dir[2])]; newBall(world, k, false); }
  k.shots = Math.max(k.shots, Math.floor(num(n)));
}

function netStart(s) {
  net = { round: s.round, lastSeq: -1, recs: new Map(), res: null, sendT: 0, h: -1, ep: -1, cpuMine: false, hits: [], hitN: 0 };
  hideAll(); letGo(); tracks.clear();
  world = null; me = null; brains = []; result = null; seen = null; acc = landed = 0; sight = null; shots = [];
  mode = 'netwait';
  if (!s.host || s.over) return;
  const players = addCpus(s.players.slice(0, 8).map((p, i) => ({ id: p.id, name: p.name, kind: p.id === RM.me ? 'me' : 'net', col: i, ...(p.id === RM.me ? looks() : { o: '' }) })));
  if (MODES[netRules].teams) teamUp(players, netSplit);
  world = newWorld(players, (Date.now() % 1e9) >>> 0, netRules);
  world.ps.forEach((k, i) => {
    net.recs.set(k.id, { kind: k.kind, drive: false, hand: false, silent: false, helped: false, inT: performance.now(), ep: 0, pid: '', done: 0, s: -1, bud: HIT_CAP, budT: 0, pow: WPN.map(() => 0) });
    brains[i] = k.kind === 'cpu' ? cpuBrain(1, world.seed + i * 31) : null;
  });
  me = byId(world, RM.me) || null;
  mode = 'netplay';
  RM.send(hostState());
}

// ---- A guest hears the host ----
function guestState(m) {
  if (net.from !== RM.hostId) { net.from = RM.hostId; net.lastSeq = -1; tracks.clear(); }   // another phone's count and clock (#875)
  if (net.res || !(m.seq > net.lastSeq) || !Array.isArray(m.ps)) return;   // an older snapshot, overtaken
  net.lastSeq = m.seq; net.last = m;
  const fresh = !world || world.seed !== m.seed;
  if (fresh) {
    world = newWorld(m.ps.map(a => ({ id: a.id, name: a.n, col: a.c, kind: a.w === 1 ? 'cpu' : 'net', tm: a.tm })), m.seed, m.md);
    world.rt = m.rt; netRules = world.m;   // the next round is the same if I start it
    me = byId(world, RM.me) || null;
    if (me && !RM.watching) Object.assign(me, looks());   // the host may not know them yet
  }
  const w = world, d = m.rt - w.rt;
  w.rt += Math.abs(d) > 0.3 ? d : d * 0.15;
  if (m.ph !== 'count') w.ph = m.ph;
  w.items.forEach((o, i) => { o.taken = !!(m.it >> i & 1); });
  for (const a of m.ps) {
    const k = byId(w, a.id);
    if (!k) continue;
    if (k !== me || RM.watching) setLooks(k, a);
    // Back after a knockout, even one this phone never heard of: again from the host's spot.
    const back = !a.out && (k.out || a.f > k.falls);
    if (back) { revive(k); k.up = w.rt; if (k === me) net.hits = []; }
    k.hp = a.hp; k.ko = a.ko; k.by = a.by; k.shotBy = a.sb; k.shotN = a.sn; k.own = a.own; k.stamp = a.s;
    if (k === me) {
      net.cpuMine = RM.watching || a.w === 2;
      if (a.ep !== net.ep) { net.ep = a.ep; net.hits = []; net.h = -1; }
      if (a.ack[0] === PID) net.hits = net.hits.filter(h => h[0] > a.ack[1]);
      if (net.cpuMine || net.h < 0 || back) { setSpot(k, a.p); k.chute = !!a.ch; k.wpn = a.g; k.gn = a.gn; k.mag = a.m; k.reload = a.rl; }
      else if (a.gn > k.gn) { k.gn = a.gn; equip(k, a.g); }
      if (!a.ch) k.chute = false;   // the host has landed me, or shut it: I drop, and shoot again
      if (!net.cpuMine) net.h = a.own;
    }
    if (k !== me || net.cpuMine) {
      setSpot(k, a.p); k.chute = !!a.ch; pushSpot(k);
      // The shot that empties a blaster comes with the ordinary one already back: drawn first, as what it was.
      if (a.gn > k.gn) k.wpn = a.g;
      showShots(k, a.sh, a.d); k.wpn = a.g; k.gn = a.gn; k.jumps = a.j;
    }
    // A phone that comes back sees everyone where they are, never first at the start: it would shoot there.
    if (fresh) { setSpot(k, a.p); k.dx = k.x; k.dy = k.y; k.dz = k.z; k.dyaw = k.yaw; k.dpitch = k.pitch; }
    if (a.out && !k.out) { knockOut(w, k, a.out[0], a.out[1]); const by = byId(w, a.by); w.feed.push({ rt: w.rt, by: by ? by.name : '', who: k.name }); }
    k.falls = a.f; k.ct = a.ct;
    k.shots = Math.max(k.shots, a.sh);
  }
  if (w.crown && Array.isArray(m.cr)) [w.crown.by, w.crown.x, w.crown.y, w.crown.z] = m.cr;
  if (w.flags && Array.isArray(m.fl)) m.fl.forEach(([by, x, y, z, home], t) => Object.assign(w.flags[t], { by, x, y, z, home: !!home }));
  if (w.caps && Array.isArray(m.cp)) w.caps = m.cp.slice();
  if (mode === 'netwait') mode = 'netplay';
}

// ---- The host hears a guest ----
function hostSpot(m, from) {
  const k = byId(world, from), rec = net.recs.get(from);
  if (!k || !rec || rec.kind !== 'net' || rec.drive || m.h !== k.own || !Array.isArray(m.p) || m.p.length !== 8 || !m.p.every(Number.isFinite)) return;
  const pid = outfitStr(m.pid);
  if (pid !== rec.pid) { rec.pid = pid; rec.done = 0; rec.s = -1; }
  rec.inT = performance.now(); rec.silent = false; rec.hand = false;
  if (m.s > rec.s && !k.out) {
    rec.s = num(m.s); k.stamp = rec.s;
    setSpot(k, m.p);
    keepIn(k);
    k.y = clamp(k.y, groundAt(k.x, k.z), SKY + 1); if (m.ch !== 1) k.chute = false;
    pushSpot(k); showShots(k, m.sh, m.d);
    k.jumps = num(m.j); setLooks(k, m);
    // Its blaster can only run empty, never turn into another: that takes a pick-up.
    if (m.gn === k.gn) { if (m.g === 0) k.wpn = 0; k.mag = clamp(Math.floor(num(m.m)), 0, WPN[k.wpn].mag); k.reload = clamp(num(m.rl), 0, RELOAD); }
  }
  // While the room waits, hits wait too: the phone sends them again.
  if (RM.paused || !Array.isArray(m.hits)) return;
  for (const [n, id, g] of m.hits) {
    if (!Number.isInteger(n) || n <= rec.done) continue;   // taken already
    rec.done = n;
    const o = byId(world, id);
    if (!o || o === k || Math.hypot(o.x - k.x, o.z - k.z) > RANGE + 10) continue;
    if (g) { if (rec.pow[g] >= 1) { rec.pow[g]--; hurt(world, o, WPN[g].dmg, k); } continue; }
    rec.bud = Math.min(HIT_CAP, rec.bud + (world.rt - rec.budT) * HIT_RATE); rec.budT = world.rt;
    if (rec.bud < 1) continue;
    rec.bud--;
    hurt(world, o, DMG, k);
  }
}

// ---- Each frame, in a room ----
function netTick(dt) {
  if (!net || net.res || !world) return;
  if (RM.paused) { if (RM.isHost) for (const rec of net.recs.values()) rec.inT = performance.now(); return; }
  acc += dt;
  while (acc >= STEP) { acc -= STEP; if (RM.isHost) hostStep(STEP); else guestStep(STEP); }
  if (RM.isHost && world.ph === 'over') { hostEnd(); return; }
  if ((net.sendT -= dt) > 0) return;
  net.sendT = 1 / 15;
  if (RM.isHost) RM.send(hostState());
  else if (me && net.h >= 0 && !net.cpuMine) RM.send({ t: 'p', round: net.round, h: net.h, ch: me.chute ? 1 : 0, pid: PID, s: r3(stampNow()), p: [me.x, me.y, me.z, me.vx, me.vy, me.vz, me.yaw, me.pitch].map(r3),
    sh: me.shots, d: me.dir.map(r3), j: me.jumps, m: me.mag, g: me.wpn, gn: me.gn, rl: r3(me.reload), o: outfitId(), e: [hat, dance], hits: net.hits.slice(0, 20) });
}
function hostStep(dt) {
  const w = world, now = performance.now(), run = [];
  if (me) driveMe(dt);
  w.ps.forEach((k, i) => {
    const rec = net.recs.get(k.id);
    // A phone silent for a second of running round: its player stands still.
    rec.silent = rec.kind === 'net' && !rec.drive && !rec.hand && now - rec.inT > 1000;
    if (w.rt > k.up + CHUTE_T) k.chute = false;
    if (rec.silent) { k.ix = k.iz = 0; k.jump = false; }
    if (!runsHere(k)) return;
    run.push(k);
    if (brains[i] && !k.out && (rec.kind === 'cpu' || rec.drive || rec.hand)) driveCpu(k, brains[i], dt);
  });
  stepWorld(w, dt, run);
  for (const k of run) k.stamp = stampNow();
  takeItems(w, (k, o) => { net.recs.get(k.id).pow[o.g] += WPN[o.g].mag * WPN[o.g].n; });
  if (w.ph !== 'play') return;
  // Only the computer's left: they finish it quickly, nobody waits long for the result.
  const hard = w.ps.some(k => !k.out && net.recs.get(k.id).kind !== 'cpu' && !net.recs.get(k.id).drive) || MODES[w.m].back ? 1 : 4;
  stepBalls(w, dt, (b, o) => { if (b.by === RM.me) paintContact(); hurt(w, o, WPN[b.g].dmg * hard, byId(w, b.by)); });
  stormHurt(w, dt, hard);
  modeStep(w, dt);
}
function guestStep(dt) {
  const mine = me && net.h >= 0 && !net.cpuMine && !me.out;
  if (mine) driveMe(dt);
  stepWorld(world, dt, mine ? [me] : []);
  if (world.ph === 'play') stepBalls(world, dt, (b, o) => { if (RM.watching) return; paintContact(); net.hits.push([++net.hitN, o.id, b.g]); });
}

// ---- The end ----
function hostEnd() {
  const m = { t: 'end', round: net.round, win: world.winner, md: world.m, wt: world.wt, pt: [points(world, 0), points(world, 1)], res: standings(world).map(k => { const rec = net.recs.get(k.id); return { id: k.id, n: k.name, c: k.col, p: k.place, tm: k.tm, ct: Math.floor(k.ct), ko: k.ko, b: rec.kind === 'cpu' ? 1 : 0, m: rec.helped ? 1 : 0 }; }) };
  RM.send(hostState());
  RM.deliver(m);
  RM.endRound();
  netEnd(m);
}
function netEnd(m) {
  if (!net || net.res) return;
  net.res = m.res; net.win = m.win; net.team = m.wt >= 0;
  if (RM.isHost) lastEnd = m;
  const row = m.res.find(o => o.id === RM.me), top = m.res.find(o => o.id === m.win);
  net.won = m.wt >= 0 ? !!row && row.tm === m.wt : m.win === RM.me;
  net.who = m.wt >= 0 ? TEAMS[m.wt].name : top ? top.n : 'Joku';
  result = { net: true, won: net.won, m: m.md, wt: m.wt, pt: m.pt, winnerName: top ? top.n : '', place: row ? row.p : 0, ko: row ? row.ko : 0, helped: !!(row && row.m),
    rows: m.res.map(o => ({ name: o.id === RM.me ? 'Sinä' : o.n, col: o.c, place: o.p, tm: o.tm, ct: o.ct, ko: o.ko, me: o.id === RM.me, cpu: !!o.b, helped: !!o.m })) };
  if (!RM.once(net.round)) { backRoom(); return; }   // seen already: straight back to the room
  if (net.won) won('voitot-kaverit');
  // The winner dances first (frame); a phone that never saw the round has nobody to show.
  if (world) { world.winner = m.win; world.wt = m.wt; world.ph = 'over'; }
  endT = 0;
  if (!world || !starOf(world)) showEnd();
}
function backRoom() {
  if (!net || !net.res) return;
  const { won, who, team } = net;
  RM.note('🏆 ' + (won && !team ? 'Sinä' : who));
  toSolo();
  RM.backToRoom(won ? team ? 'Joukkueesi voitti kierroksen!' : 'Voitit kierroksen!' : who + (team ? ' voittivat kierroksen' : ' voitti kierroksen'), won ? 'win' : 'lose');
}
function toSolo() {
  if (!net) { if (closet) hideAll(); return; }   // the room closed under the page of hats: its message must show
  net = null; brains = []; tracks.clear(); letGo();
  showMenu();
}
// The room page: the host chooses the way to play, and how friends make teams.
let roomEl = null, netRules = 0, netSplit = !!load('kaksi-joukkuetta', false);
function roomControls() {
  if (!RM.extra || !RM.inRoom) return;
  if (!roomEl) {
    netRules = rules;
    const box = document.createElement('div');
    roomEl = document.createElement('div'); roomEl.className = 'modes'; box.appendChild(roomEl);
    roomEl.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !RM.isHost || net) return;
      if (b.dataset.m) netRules = +b.dataset.m; else save('kaksi-joukkuetta', netSplit = b.dataset.s === '1');
      roomControls();
    });
    if (outfit) {
      const a = document.createElement('button'); a.type = 'button'; a.id = 'roomAsu'; a.textContent = '👕 Asu';
      a.addEventListener('click', () => AiPelitOutfits.open()); box.appendChild(a);
    }
    const c = document.createElement('button'); c.type = 'button'; c.id = 'roomCloset'; c.textContent = '🎩 Hatut ja tanssit';
    c.addEventListener('click', openCloset); box.appendChild(c);
    RM.extra(box);
  }
  const html = RM.isHost ? modeButtons(netRules) + (MODES[netRules].teams ? [['0', 'Kaverit vastaan kone'], ['1', 'Kaksi joukkuetta']].map(([s, t]) => `<button type="button" data-s="${s}"${(s === '1') === netSplit ? ' class="on"' : ''}>${t}</button>`).join('') + '<p>Jos kavereita on yli neljä, heistä tehdään kaksi joukkuetta.</p>' : '')
    : '<p>Pelitavan valitsee se, jolla on 👑.</p>';
  if (roomEl.innerHTML !== html) roomEl.innerHTML = html;
}
if (RM) {
  RM.on('start', netStart);
  if (RM.carry) RM.carry({ take: () => net ? takeOver() : false, give: () => { if (net) giveUp(); } });
  RM.on('message', (m, from) => {
    if (!net || !m || m.round !== net.round) return;
    if (RM.isHost) { if (m.t === 'p' && world && !net.res) hostSpot(m, from); }
    else if (from !== RM.hostId && RM.hostId) return;
    else if (m.t === 's') guestState(m);
    else if (m.t === 'end') netEnd(m);
  });
  RM.on('hello', id => {
    if (!net && RM.streaming) return RM.send(hostState(RM.streaming), id);
    if (net && !net.res && world) {
      const k = byId(world, id), rec = net.recs.get(id);
      if (k && rec && rec.kind === 'net' && !rec.drive && !k.out) { rec.hand = true; k.own++; k.ix = k.iz = 0; k.jump = false; rec.inT = performance.now(); }
      RM.send(hostState(), id);
    } else if (lastEnd && lastEnd.round === RM.round) RM.send(lastEnd, id);
  });
  RM.on('continue', ids => {
    if (!net || net.res || !world) return;
    world.ps.forEach((k, i) => {
      const rec = net.recs.get(k.id);
      if (!ids.includes(k.id) || rec.kind !== 'net' || rec.drive) return;
      rec.drive = rec.helped = true; rec.hand = false; rec.ep++; k.own++;
      brains[i] = cpuBrain(1, world.seed + i * 31 + 7);
    });
  });
  RM.on('back', id => {
    const k = net && world && byId(world, id), rec = k && net.recs.get(id);
    if (!rec || !rec.drive) return;
    // The computer plays on until the phone's first spot with the new count.
    rec.drive = false; rec.hand = true; rec.inT = performance.now(); k.own++;
    RM.send(hostState(), id);
  });
  RM.on('lobby', toSolo);
  RM.on('leave', toSolo);
  RM.on('menu', () => { if (net) toSolo(); else showMenu(); });
  RM.on('peers', roomControls);
}
