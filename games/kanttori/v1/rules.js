'use strict';
// Kanttori: the rules of the four jobs. Plain numbers, no drawing and no sound: what happened is told through g.fx.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const DAYS = ['kuoro', 'hautajaiset', 'haat', 'jumalanpalvelus'], WEEKS = 6;
// Everything that sets how hard a week is. crowd: singers. drag: how much slower than you they go. air: how much longer
// than the right time a breath lasts. drift: seconds between choir singers going off key. pauses: stops on the aisle.
const HARD = [
  { crowd: 26, drag: 0.035, air: 1.26, drift: 6.0, pauses: 1, sunday: 'enkeli', choir: 'suvi' },
  { crowd: 32, drag: 0.055, air: 1.22, drift: 5.2, pauses: 2, sunday: 'linnamme', choir: 'enkeli' },
  { crowd: 38, drag: 0.070, air: 1.19, drift: 4.6, pauses: 2, sunday: 'suvi', choir: 'linnamme' },
  { crowd: 44, drag: 0.085, air: 1.16, drift: 4.1, pauses: 3, sunday: 'linnamme', choir: 'suvi' },
  { crowd: 50, drag: 0.100, air: 1.14, drift: 3.7, pauses: 3, sunday: 'enkeli', choir: 'linnamme' },
  { crowd: 56, drag: 0.115, air: 1.12, drift: 3.4, pauses: 4, sunday: 'linnamme', choir: 'enkeli' },
];
const QUIET = 0.25, MIDDLE = 0.5, FULL = 0.85;
const STARS = { hymn: [0.72, 0.91], choir: [0.8, 0.92], march: [5, 1.8] };
function dice(seed) { let r = (seed * 7919 + 13) % 2147483647 || 1; return () => (r = (r * 16807) % 2147483647) / 2147483647; }

function newJob(week, day, seed) {
  const H = HARD[clamp(week, 0, WEEKS - 1)], kind = DAYS[day], g = { week, day, kind, H, t: 0, fx: [], over: null, vol: MIDDLE, seed: seed || 1, R: dice(seed || 1) };
  if (kind === 'kuoro') return newChoir(g);
  if (kind === 'haat') return newMarch(g);
  const sad = kind === 'hautajaiset';
  // Each verse says how loud the organ should be; a line may differ from its verse.
  return newHymn(g, sad ? 'kaunis' : H.sunday, sad ? [QUIET, QUIET] : H.sunday === 'enkeli' ? [MIDDLE, QUIET, FULL] : [MIDDLE, FULL], sad);
}

// ---- A hymn: each tap plays the next beat, and the people come after ----
function newHymn(g, id, want, sad) {
  const T = HYMNS[id], presses = [];
  T.lines.forEach((L, line) => L.beats.forEach((b, i) => presses.push({ line, i, first: !i, last: i === L.beats.length - 1, slices: b, hold: L.hold })));
  // A funeral forgives a loud organ less, and its people are fewer.
  return Object.assign(g, { T, id, presses, verse: 0, k: 0, want, sad, tol: sad ? 0.14 : 0.22, crowd: sad ? 18 : g.H.crowd, beat: 60 / T.bpm, phase: 'alku', iv: 60 / T.bpm,
    tapT: 0, singT: 0, lineT: 0, endT: 0, held: false, sung: -1, voice: 1, lag: 0, why: '', whyT: -9, saidT: -9, queue: [], heard: [], deaths: 0 });
}
const wanted = g => (g.verse === 1 && g.want.length === 2 && !g.sad && g.presses[Math.min(g.k, g.presses.length - 1)].line === g.T.lines.length - 2 ? MIDDLE : g.want[g.verse]);
const lineLen = (g, n) => { const L = g.T.lines[n]; return L.beats.length - 1 + L.hold; };
function lose(g, much, why) {
  g.voice = Math.max(0, g.voice - much);
  if (why !== g.why || g.t - g.saidT > 2.5) { g.why = why; g.saidT = g.t; g.fx.push(['moite', why]); }
  g.whyT = g.t;
}
// The slices of one beat: the first sounds now, the rest wait for their moment.
function sound(g, slices, at, beat, who) { for (const [f, ...notes] of slices) g.queue.push({ t: at + f * beat, who, notes, last: false }); }

function pressHymn(g) {
  if (g.over || (g.phase !== 'alku' && g.t - g.tapT < 0.11)) return;   // a bounce of the finger is not a beat
  if (g.phase === 'sammui') { g.k = 0; g.phase = 'alku'; g.voice = 0.75; g.iv = g.beat; g.queue = []; g.why = ''; }
  if (g.k >= g.presses.length) { if (done(g)) return; nextVerse(g); }
  const p = g.presses[g.k], start = g.phase === 'alku';
  if (p.first) {
    const breath = g.t - g.endT;
    if (!start) {
      if (breath < 0.3 * g.beat) lose(g, 0.17, 'hengitys');
      else if (breath < 2.2 * g.beat) { g.voice = Math.min(1, g.voice + 0.05); g.fx.push(['hengitti']); }
    }
    g.lineT = g.t; g.singT = g.t + 0.09; if (!start) g.iv += (g.beat - g.iv) * 0.3;
  } else {
    const iv = g.t - g.tapT; g.iv += (clamp(iv, 0.35 * g.beat, 2 * g.beat) - g.iv) * 0.35;
    // The people cannot hurry as you can, a quiet organ leads them worse, and those behind try a little to catch up.
    const theirs = Math.max(g.iv * (1 + g.H.drag * (1.6 - g.vol) - 0.25 * Math.max(0, g.lag - 0.25)), 0.74 * g.beat);
    g.singT = Math.max(g.t + 0.09, g.singT + theirs);
    if (iv > 1.38 * g.beat) lose(g, Math.min(0.12, 0.01 + (iv / g.beat - 1.38) * 0.14), 'hidas');
  }
  g.lag = (g.singT - g.t) / g.beat;
  if (g.lag > 0.55) lose(g, Math.min(0.13, 0.006 + (g.lag - 0.55) * 0.2), 'nopea');
  else if (g.t - g.whyT > 0.3) g.voice = Math.min(1, g.voice + 0.013);
  g.heard.push(g.voice);
  g.queue = g.queue.filter(q => q.who !== 'urut'); sound(g, p.slices, g.t, g.iv, 'urut'); sound(g, p.slices, g.singT, g.iv, 'veisuu');
  g.phase = p.last ? 'loppu' : 'soi'; g.tapT = g.t; g.held = true; g.endT = g.t + 0.8 * g.beat; g.fx.push(['isku', p.last]);
  g.k++;
}
function liftHymn(g) { if (g.held) { g.held = false; if (g.phase === 'loppu') g.endT = Math.max(g.t, g.tapT + 0.8 * g.beat); } }

function stepHymn(g, dt) {
  g.t += dt; play(g);
  if (g.phase === 'alku' || g.phase === 'sammui' || g.over) return;
  const since = (g.t - g.tapT) / g.beat, off = g.vol - wanted(g);
  if (g.phase === 'soi') {
    // One breath carries a line only so long: too slow, and the voices end one after another.
    const used = (g.t - g.lineT) / (lineLen(g, g.presses[g.k].line) * g.beat);
    if (used > g.H.air) lose(g, 0.32 * dt, 'ilma');
    if (since > 2.1) lose(g, 0.34 * dt, 'hidas');
    if (Math.abs(off) > g.tol) lose(g, (0.012 + (Math.abs(off) - g.tol) * (g.sad && off > 0 ? 0.2 : 0.16)) * dt, off > 0 ? 'kovaa' : 'hiljaa');
  } else {
    if (g.held) g.endT = Math.max(g.endT, g.t);
    if (g.held ? since > 4.5 : g.t - g.endT > 3.2 * g.beat && !done(g)) lose(g, 0.2 * dt, g.held ? 'ilma' : 'odotus');
    if (!g.held && g.t >= g.endT && !g.cut) { g.cut = true; g.fx.push(['hiljaa']); }
    if (g.k >= g.presses.length) {
      if (!done(g)) { if (g.t >= g.endT) nextVerse(g); }
      else if (g.t >= g.endT + g.beat) return finishHymn(g);
    }
  }
  if (g.phase === 'soi') g.cut = false;
  if (g.voice < 0.1) { g.phase = 'sammui'; g.deaths++; g.held = false; g.queue = []; g.fx.push(['sammui']); }
}
function nextVerse(g) { g.verse++; g.k = 0; g.fx.push(['sakeisto', g.verse]); }
const done = g => g.verse === g.want.length - 1 && g.k >= g.presses.length;
function finishHymn(g) {
  const share = g.heard.reduce((a, b) => a + b, 0) / g.heard.length, s = STARS.hymn;
  finish(g, g.deaths ? Math.min(2, share >= s[0] ? 2 : 1) : share >= s[1] ? 3 : share >= s[0] ? 2 : 1, { share });
}
function finish(g, stars, more) { g.over = Object.assign({ stars }, more); g.queue = []; g.fx.push(['valmis']); }
// What is due by now is heard, in the order of its time.
function play(g) {
  g.queue.sort((a, b) => a.t - b.t);
  while (g.queue.length && g.queue[0].t <= g.t + 1e-9) { const q = g.queue.shift(); if (q.who === 'veisuu') g.sung = g.t; g.fx.push([q.who, q.notes]); }
}

// ---- The wedding: the couple walk at their own pace, and the march has to end with them ----
const AISLE = 12;
function newMarch(g) {
  const T = MARCH, stops = [], n = g.H.pauses;
  for (let i = 0; i < n; i++) stops.push({ x: AISLE * (i + 0.6 + g.R() * 0.6) / (n + 0.75), long: 1.8 + g.R() * 2.4, why: ['halaus', 'vilkutus', 'huntu'][Math.floor(g.R() * 3)] });
  return Object.assign(g, { T, stops, beat: 60 / T.bpm, iv: 60 / T.bpm, phase: 'alku', part: 0, k: 0, tapT: 0, x: 0, stop: null, armed: false, ending: false, endT: null, arriveT: null, gap: 0, queue: [], held: false, pace: 0.235 + g.R() * 0.03, walked: 0 });
}
function pressMarch(g) {
  if (g.over || g.endT !== null || (g.phase !== 'alku' && g.t - g.tapT < 0.11)) return;
  if (g.phase !== 'alku') g.iv += (clamp(g.t - g.tapT, 0.4 * g.beat, 2 * g.beat) - g.iv) * 0.45;
  const beats = g.ending ? g.T.end : g.T.parts[g.part];
  g.queue = []; sound(g, beats[g.k], g.t, g.iv, 'urut'); g.phase = 'soi'; g.tapT = g.t; g.held = true; g.k++; g.fx.push(['isku', false]);
  if (g.k < beats.length) return;
  g.k = 0;
  if (g.ending) { g.endT = g.t; g.phase = 'loppu'; g.fx.push(['loppusointu']); } else { g.part = (g.part + 1) % 4; if (g.armed) { g.ending = true; g.fx.push(['paatos']); } }
}
// How many taps are left before the ending can begin.
const tapsToEnd = g => (g.ending ? 0 : 8 - g.k);
function arm(g) { if (g.over || g.ending || g.endT !== null || g.phase === 'alku') return; g.armed = !g.armed; g.fx.push(['tilaus', g.armed]); }
function stepMarch(g, dt) {
  g.t += dt; play(g);
  if (g.phase === 'alku' || g.over) return;
  if (g.endT === null && g.t - g.tapT > 2.2 * g.beat) { g.gap += dt; if (g.gap - dt === 0) g.fx.push(['moite', 'hidas']); }
  if (g.arriveT === null) {
    if (g.stop) { g.stop.long -= dt; if (g.stop.long <= 0) g.stop = null; }
    else {
      g.x += g.pace * clamp(0.75 + 0.25 * g.beat / g.iv, 0.8, 1.15) * dt; g.walked += dt / g.iv;
      if (g.stops.length && g.x >= g.stops[0].x) { g.stop = g.stops.shift(); g.fx.push(['pysahdys', g.stop.why]); }
      if (g.x >= AISLE) { g.x = AISLE; g.arriveT = g.t; g.fx.push(['perilla']); }
    }
  }
  // Left in silence halfway up the aisle: nobody needs to watch all of it.
  if (g.endT !== null && g.arriveT === null && g.t - g.endT > 7) return finish(g, 1, { off: g.endT - g.t - (AISLE - g.x) / g.pace, gap: g.gap });
  const both = g.arriveT !== null && g.endT !== null;
  if (both ? g.t > Math.max(g.arriveT, g.endT) + 1.6 : g.arriveT !== null && g.t - g.arriveT > 25) {
    const off = (g.endT === null ? g.t : g.endT) - g.arriveT, bad = Math.abs(off) + g.gap;
    finish(g, bad <= STARS.march[1] ? 3 : bad <= STARS.march[0] ? 2 : 1, { off, gap: g.gap });
  }
}

// ---- The choir: hear who is off key, and pull that voice back ----
const NEAR = 11;
function newChoir(g) {
  const T = HYMNS[g.H.choir], singers = [];
  for (let i = 0; i < 8; i++) singers.push({ i, part: [0, 0, 1, 1, 2, 2, 3, 3][i], off: 0, since: 0, moved: 0 });
  return Object.assign(g, { T, verses: g.H.choir === 'enkeli' ? 2 : 1, singers, phase: 'alku', beat: 60 / (T.bpm * 0.8), nextT: 0, k: 0, line: 0, verse: 0, hold: null, driftT: 0, inT: 0, allT: 0, fixed: 0, queue: [] });
}
function pressChoir(g) { if (g.phase === 'alku') { g.phase = 'soi'; g.nextT = g.t; g.driftT = g.t + 2.5; } }
function grab(g, i) { if (g.over || g.phase !== 'soi') return; g.hold = i; const s = g.singers[i]; s.moved = 0; s.snap = false; g.fx.push(['ote', i]); }
// Up on the screen is up in pitch. A voice that reaches its place stays there until it is taken again.
function tune(g, px) {
  if (g.hold === null || g.over) return; const s = g.singers[g.hold]; if (s.snap) return;
  s.moved += px; const was = s.off;
  if (!was && Math.abs(s.moved) < 26) return;   // a finger that only listens changes nothing
  s.off = clamp(was + px * 0.9, -160, 160); if (!was) s.since = g.t;
  if (was && (Math.abs(s.off) < NEAR || s.off * was < 0)) { s.off = 0; s.snap = true; g.fixed++; g.fx.push(['vire', s.i]); }
}
function release(g) { g.hold = null; g.fx.push(['ote', null]); }
function stepChoir(g, dt) {
  g.t += dt; play(g);
  if (g.phase !== 'soi' || g.over) return;
  g.allT += dt; g.inT += dt * g.singers.filter(s => !s.off).length / 8;
  if (g.t >= g.driftT) {
    const free = g.singers.filter(s => !s.off && s.i !== g.hold), s = free[Math.floor(g.R() * free.length)];
    if (s) { s.off = (g.R() < 0.5 ? -1 : 1) * (55 + g.R() * 60); s.since = g.t; g.fx.push(['harhautui', s.i]); }
    g.driftT = g.t + g.H.drift * (0.75 + g.R() * 0.5);
  }
  while (g.t >= g.nextT && !g.over) {
    if (g.verse >= g.verses) { const share = g.inT / g.allT; finish(g, share >= STARS.choir[1] ? 3 : share >= STARS.choir[0] ? 2 : 1, { share, fixed: g.fixed }); return; }
    const L = g.T.lines[g.line], last = g.k === L.beats.length - 1;
    sound(g, L.beats[g.k], g.nextT, g.beat, 'kuoro'); g.nextT += g.beat * (last ? L.hold + 0.6 : 1);
    if (last) { g.queue.push({ t: g.nextT - g.beat * 0.6, who: 'tauko', notes: null }); g.k = 0; if (++g.line >= g.T.lines.length) { g.line = 0; g.verse++; } } else g.k++;
  }
  play(g);
}

const press = g => (g.kind === 'kuoro' ? pressChoir : g.kind === 'haat' ? pressMarch : pressHymn)(g);
const lift = g => { if (g.kind === 'haat') g.held = false; else if (g.kind !== 'kuoro') liftHymn(g); };
const stepJob = (g, dt) => (g.kind === 'kuoro' ? stepChoir : g.kind === 'haat' ? stepMarch : stepHymn)(g, dt);
// How far the job is, 0 to 1.
const progress = g => (g.over ? 1 : g.kind === 'kuoro' ? (g.verse + g.line / g.T.lines.length) / g.verses : g.kind === 'haat' ? g.x / AISLE : (g.verse + g.k / g.presses.length) / g.want.length);
