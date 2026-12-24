// Lukumetsä: what to ask next, and the saves. A missed task comes back a few tasks later, and
// again in later rounds until it is answered right at the first try there (spaced practice).
var Harjoittelu = (function () {
  'use strict';
  var SAVE = 'ai-pelit:lukumetsa:tallenne', ROUND = 'ai-pelit:lukumetsa:kierros';
  var NEED = { m: 10, s: 8, p: 8, v: 8, k: 4, a: 5, x: 10 }, GAP = 3, KEEP = 40, OLD = 3;

  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; } }
  function write(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (err) { /* private mode: play on */ } }
  function whole(v, a, b) { return typeof v === 'number' && Math.floor(v) === v && v >= a && v <= b; }
  function good(t) {
    var list = function (o, k) { return Array.isArray(o) && o.length === k && o.every(function (q) { return q && typeof q.t === 'string' && isFinite(q.v); }); };
    if (!t || typeof t !== 'object') return false;
    if (t.m === 'm') return typeof t.q === 'string' && list(t.o, 4) && whole(t.r, 0, 3);
    if (t.m === 's') return typeof t.q === 'string' && t.max > t.min && t.step > 0 && t.v >= t.min && t.v <= t.max && Array.isArray(t.labels);
    if (t.m === 'p') return typeof t.q === 'string' && list(t.tiles, 6) && isFinite(t.target) && Array.isArray(t.sol);
    if (t.m === 'v') return typeof t.l === 'string' && typeof t.r === 'string' && Array.isArray(t.L) && Array.isArray(t.R) && list(t.o, 4) && isFinite(t.x);
    if (t.m === 'k') return typeof t.q === 'string' && list(t.tiles, 8) && (t.target === null || isFinite(t.target));
    return t.m === 'a' && '+−·:'.indexOf(t.op) >= 0 && whole(t.a, 1, 1e6) && whole(t.b, 1, 1e6) && whole(t.d, 0, 3);
  }
  // { grade, round: rounds played, stars: {grade: [12 × 0–3]}, review: {grade: [{t, round}]} }
  function load() {
    var v = read(SAVE), out = { grade: 0, round: 0, stars: {}, review: {} };
    if (!v || typeof v !== 'object') v = {};
    if (whole(v.grade, 1, 6)) out.grade = v.grade;
    if (whole(v.round, 0, 1e9)) out.round = v.round;
    for (var g = 1; g <= 6; g++) {
      var s = (v.stars || {})[g], r = (v.review || {})[g];
      out.stars[g] = [];
      for (var i = 0; i < 12; i++) out.stars[g].push(Array.isArray(s) && whole(s[i], 0, 3) ? s[i] : 0);
      out.review[g] = Array.isArray(r) ? r.filter(function (q) { return q && good(q.t) && whole(q.round, 0, 1e9); }).slice(-KEEP) : [];
    }
    return out;
  }
  var save = load();
  function store() { write(SAVE, save); }

  // ---- a round: { g, i, need, done, miss, n: tasks shown, fresh: new ones made, old: from earlier rounds, again: [{t, due}], seen, t: the task now,
  //                 missed: this one already went wrong, back: it had come back, run: right in a row, pace } ----
  function start(g, i) {
    save.round++; store();
    var R = { g: g, i: i, need: NEED[Tehtavat.GRADES[g].places[i][0]], done: 0, miss: 0, n: 0, fresh: 0, old: 0, again: [], seen: [], run: 0, pace: 1 };
    next(R);
    return R;
  }
  function next(R) {
    var last = R.t ? Tehtavat.key(R.t) : '', kind = Tehtavat.GRADES[R.g].places[R.i][0], t = null, made = false, k;
    var a = R.again[0];
    R.back = false;
    if (a && (a.due <= R.n || R.need - R.done <= R.again.length) && Tehtavat.key(a.t) !== last) { t = a.t; R.again.shift(); R.back = true; }
    if (!t && R.n % 3 === 2 && R.old < OLD) {
      var old = save.review[R.g].filter(function (q) { return q.round < save.round && (kind === 'x' || q.t.m === kind) && R.seen.indexOf(Tehtavat.key(q.t)) < 0; })[0];
      if (old) { t = old.t; R.old++; }
    }
    for (k = 0; !t || (k < 30 && !R.back && R.seen.indexOf(Tehtavat.key(t)) >= 0); k++) { t = Tehtavat.make(R.g, R.i, R.fresh); made = true; }
    if (made) R.fresh++;   // the last place takes its ways to play in turn, so old tasks must not use up a turn
    R.t = t; R.n++; R.missed = false;
    if (R.seen.indexOf(Tehtavat.key(t)) < 0) R.seen.push(Tehtavat.key(t));
    write(ROUND, R);
  }
  // The first mistake in a task. It is noted at once, so a reload does not forget it.
  function miss(R) {
    if (R.missed) return;
    var key = Tehtavat.key(R.t), list = save.review[R.g].filter(function (q) { return Tehtavat.key(q.t) !== key; });
    R.missed = true; R.miss++; R.run = 0; R.pace = Math.min(1.5, R.pace * 1.25);
    list.push({ t: R.t, round: save.round });
    save.review[R.g] = list.slice(-KEEP);
    store(); write(ROUND, R);
  }
  // The task is over. Returns true when the round is too.
  function over(R) {
    if (!R.missed) {
      var key = Tehtavat.key(R.t);
      R.done++; R.run++; R.pace = Math.max(0.45, R.pace * 0.92);
      save.review[R.g] = save.review[R.g].filter(function (q) { return Tehtavat.key(q.t) !== key || q.round >= save.round; });
      store();
    } else if (R.back) R.done++;   // twice is enough for one round: it waits for a later one
    else R.again.push({ t: R.t, due: R.n + GAP });
    if (R.done < R.need) { next(R); return false; }
    write(ROUND, null);
    return true;
  }
  function stars(R) { return R.miss <= R.need * 0.1 ? 3 : R.miss <= R.need * 0.4 ? 2 : 1; }
  function finish(R) {
    var had = save.stars[R.g][R.i], got = stars(R);
    save.stars[R.g][R.i] = Math.max(had, got); store();
    return { stars: got, first: !had };
  }
  function resume() {
    var R = read(ROUND);
    try {
      if (R && whole(R.g, 1, 6) && whole(R.i, 0, 11) && open(R.g, R.i) && R.need === NEED[Tehtavat.GRADES[R.g].places[R.i][0]] && whole(R.done, 0, R.need - 1) && whole(R.miss, 0, 1e4) && whole(R.n, 1, 1e4) && whole(R.fresh, 0, 1e4) && whole(R.old, 0, OLD) && whole(R.run, 0, 1e4) &&
        R.pace > 0.4 && R.pace <= 1.5 && Array.isArray(R.seen) && Array.isArray(R.again) && R.again.every(function (q) { return good(q.t) && q.due >= 0; }) && good(R.t)) return R;
    } catch (err) { /* a save this version cannot read */ }
    write(ROUND, null);
    return null;
  }
  function open(g, i) { return i === 0 || save.stars[g][i - 1] > 0 || save.stars[g][i] > 0; }
  function quit() { write(ROUND, null); }
  return { save: save, store: store, start: start, miss: miss, over: over, finish: finish, resume: resume, open: open, quit: quit };
})();
