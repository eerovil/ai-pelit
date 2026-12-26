'use strict';
// Myrskysaari v12 (#1046): capture the flag, and the rectangle it is played on. Plain rules, no
// drawing. The field replaces the island's MAP, HILLS, PADS and SPOTS while such a round is on
// (useField in world.js). It is the same for both teams: turned half way round it is itself.
//
// Alone the phone, in a room only the host, says who takes, drops, brings back and scores
// (flagStep); its snapshot carries both flags and the score to the others.
const FX = 20, FZ = 32;                     // half the width and half the length of the field
const FLAG = 4, CAPS = 3;                   // the way to play, and the flags that win a round
const BASES = [{ x: 0, z: 27 }, { x: 0, z: -27 }];   // of the blue and of the red
const TOUCH_R = 1.3, BASE_R = 2.4, DROP_T = 15, SAFE_T2 = 2;
const FLAG_END = 240, FLAG_LAST = 300;      // s: the lead wins, then the health left
const both = list => list.flatMap(([x, z, ...more]) => [[x, z, ...more], [-x, -z, ...more]]);
FIELDS.push((() => {
  const hills = [{ x: 0, z: 0, h: 2.6, top: 3, foot: 9 }];
  return { HILLS: hills, PADS: both([[-14, 21], [17, 14]]), SPOTS: [[0, 0], ...both([[8, 12], [15.5, 25.25], [-16, 11.5]])],
    MAP: mapOf(hills, add => {
      const two = (kind, x, z, w, d, h) => { add(kind, x, z, w, d, h); add(kind, -x, -z, w, d, h); };
      two('container', 14, 0, 2.6, 7, 2.4); two('crate', 14, 4.3, 1.2, 1.2, 1.2);
      two('container', 8, 12, 6, 2.6, 2.4); two('crate', 4.2, 12, 1.2, 1.2, 1.2);
      two('wall', -9, 15, 4, 0.4, 2.7);
      two('ledge', 12, 25, 4.5, 3.5, 2); two('ledge', 15.5, 25.25, 2.5, 2.5, 3.9);
      for (const [x, z, w, d] of [[-5, 21, 4, 0.5], [5, 21, 4, 0.5], [-7, 27, 0.5, 4], [7, 27, 0.5, 4], [-1, 14, 4, 0.5], [-13, 7.5, 0.5, 4]]) two('low', x, z, w, d, 1.15);
      for (const [x, z, s] of [[-16.5, 16.5, 2.4], [17, 8.5, 2]]) two('rock', x, z, s, s, s * 0.7);
      for (const [x, z] of [[-17, 28.5], [18, 19.5], [-3, 18], [11, 17.6], [-18, 6], [5.5, 7.6]]) two('tree', x, z, 0.6, 0.6, 5);
    }) };
})());

const newFlags = () => BASES.map(b => ({ by: '', x: b.x, y: 0, z: b.z, home: true, t: 0 }));
const carries = (w, k) => !!w.flags && w.flags.some(f => f.by === k.id);
// Just back at the base: nothing hurts yet, and one cannot shoot either.
const safe = (w, k) => !!w.flags && k.falls > 0 && w.rt - k.up < SAFE_T2;
const endOf = w => w.flags ? [FLAG_END, FLAG_LAST] : [END_T, LAST_T];
// On foot at one's own base, looking at the other end: `n` is the place in the row.
function atBase(k, n, back) {
  const s = k.tm ? -1 : 1;
  Object.assign(k, { x: (n % 4 - 1.5) * 2.6 * s, z: s * (back ? 30 : 24), y: 0, vx: 0, vy: 0, vz: 0, yaw: k.tm ? Math.PI : 0, pitch: -0.06, chute: false, ground: true });
}
function flagHome(f, t) { Object.assign(f, { by: '', x: BASES[t].x, y: 0, z: BASES[t].z, home: true, t: 0 }); }
function dropFlag(w, k) {
  if (!w.flags) return;
  for (const f of w.flags) if (f.by === k.id) Object.assign(f, { by: '', x: k.x, y: topAt(k.x, k.z), z: k.z, t: 0 });
}
// One step: first what lies on the ground is touched or goes home, then a carried one may score, so
// a flag that gets home in this step counts as home.
function flagStep(w, dt) {
  w.flags.forEach((f, t) => {
    if (f.by) { const c = byId(w, f.by); if (c && !c.out) return; if (c) dropFlag(w, c); else flagHome(f, t); }
    const d = k => Math.hypot(k.x - f.x, k.z - f.z);
    const k = w.ps.filter(o => !o.out && !(f.home && o.tm === t) && d(o) < TOUCH_R && Math.abs(o.y - f.y) < 1.5).sort((a, b) => d(a) - d(b))[0];
    if (k && k.tm === t) flagHome(f, t);
    else if (k) { f.by = k.id; f.home = false; }
    else if (!f.home && (f.t += dt) >= DROP_T) flagHome(f, t);
  });
  w.flags.forEach((f, t) => {
    const k = f.by && byId(w, f.by), b = BASES[1 - t];
    if (!k || w.ph !== 'play' || !w.flags[1 - t].home || Math.hypot(k.x - b.x, k.z - b.z) > BASE_R) return;
    flagHome(f, t); k.ct++;
    if (++w.caps[k.tm] >= CAPS) finish(w, k.tm);
  });
}
// Where a flag is drawn: on its carrier, or where it stands.
function flagAt(w, t) { const f = w.flags[t], k = f.by ? byId(w, f.by) : null; return k ? { x: k.dx, y: k.dy, z: k.dz, k } : { x: f.x, y: f.y, z: f.z, k: null }; }

// ---- What a computer's player wants: { x, z, run }, `run`: go on even with an opponent in sight;
// null for the one that guards the base ----
function flagPlan(w, k, b) {
  const own = w.flags[k.tm], their = w.flags[1 - k.tm], home = BASES[k.tm], place = w.ps.filter(o => o.tm === k.tm).indexOf(k);
  const at = t => flagAt(w, t), far = p => Math.hypot(p.x - k.x, p.z - k.z), guard = place === 3;
  if (their.by === k.id) {
    // Home with it; while our own is away, round the base and not on the spot.
    if (own.home || far(home) > 6) return { x: home.x, z: home.z, run: true };
    return null;
  }
  const o = at(k.tm), q = at(1 - k.tm);
  if (!own.home && (guard || their.by || far(o) < 14)) return { x: o.x, z: o.z, run: !own.by };
  if (guard) return null;
  if (their.by) return far(q) > 5 ? { x: q.x, z: q.z, run: false } : null;
  if (far(q) < 10) return { x: q.x, z: q.z, run: true };
  // Far off: along a lane of its own, another one after each knockout.
  const lane = [-10, 10, 0, 17.5, -17.5][(place + k.falls * 2 + b.lane) % 5];
  return Math.abs(q.z - k.z) > 16 ? { x: lane, z: k.z + Math.sign(q.z - k.z) * 8, run: false } : { x: q.x, z: q.z, run: false };
}
