// Drives Crossi's courses without a screen, for the tests: works in the page and in Node.
// `ride()` looks for buttons that take the bike from one place to another (a beam search over short
// presses), `person()` holds gas and leans against the tilt with a person's delay.
const Kuski = (() => {
  const TICK = 0.15, STEPS = Math.round(TICK / DT);
  const MOVES = [];
  for (const gas of [true, false]) for (const lean of [0, 1, -1]) MOVES.push({ gas, brake: false, lean });
  for (const lean of [0, 1, -1]) MOVES.push({ gas: false, brake: true, lean });
  const copy = b => ({ ...b, rear: { ...b.rear }, front: { ...b.front }, over: { ...b.over } });
  const turn = a => Math.atan2(Math.sin(a), Math.cos(a));
  function starts(course) { return [[0, 0], ...course.checks].map(([x, y]) => [x, y + 0.75]); }

  // How far along the course: once round a loop counts as its whole circle.
  function along(course, b) {
    let more = 0;
    for (const [i, o] of course.loops.entries()) {
      if (Math.abs(b.x - o.x) < o.r && b.y > o.y + 0.35 * o.r + 0.5) {
        const q = Math.atan2(b.x - o.x, o.y + o.r - b.y);
        return { at: o.x + more + o.r * (q < 0 ? q + 2 * Math.PI : q), loop: true };
      }
      if (b.over[i]) more += 2 * Math.PI * o.r;
    }
    return { at: b.x + more, loop: false };
  }
  // The steepness of the ground a little ahead of the bike.
  function ahead(course, b) {
    const y = x => {
      let best = -Infinity;
      for (const s of course.ground.near(x)) {
        if (s.loop !== undefined || s.dx <= 0 || x < s.ax || x > s.ax + s.dx) continue;
        const at = s.ay + s.dy * (x - s.ax) / s.dx;
        if (at < b.y + 0.6 && at > best) best = at;
      }
      return best;
    };
    const p = y(b.x + b.vx * 0.3 - 0.6), q = y(b.x + b.vx * 0.3 + 0.6);
    return isFinite(p) && isFinite(q) ? Math.max(-0.6, Math.min(0.6, Math.atan2(q - p, 1.2))) : 0;
  }

  function ride(course, from, goal, { beam = 30, limit = 30, past = Infinity } = {}) {
    let far = from[0], states = [{ b: makeBike(...from), path: [], best: -Infinity }];
    for (let t = 0; t < limit; t += TICK) {
      const next = new Map();
      for (const s of states) {
        for (let m = 0; m < MOVES.length; m++) {
          const b = copy(s.b);
          for (let i = 0; i < STEPS && !b.crashed; i++) stepBike(b, MOVES[m], course.ground);
          if (b.crashed || b.x > past) continue;
          const path = { m, up: s.path };
          if (typeof goal === 'function' ? goal(b) : b.x >= goal) { const all = []; for (let p = path; p.up; p = p.up) all.unshift(p.m); return { time: t + TICK, moves: all, end: b }; }
          const a = turn(b.a), key = [Math.round(b.x * 2), Math.round(b.y * 1.5), Math.round(a * 3), Math.round(b.vx / 2), Object.values(b.over)].join();
          const p = along(course, b), score = p.at + (p.loop ? 0.35 * Math.hypot(b.vx, b.vy) : 0.35 * b.vx - 1.2 * Math.abs(a) + 0.25 * b.y);
          if (!next.has(key) || next.get(key).score < score) next.set(key, { b, path, score });
        }
      }
      states = [...next.values()].sort((p, q) => q.score - p.score);
      // Half of the beam by the best, half spread over the slower ones, so a run-up is not lost.
      const top = states.slice(0, beam / 2), rest = states.slice(beam / 2), gapN = Math.max(1, Math.floor(rest.length / (beam / 2)));
      states = top.concat(rest.filter((_, i) => i % gapN === 0).slice(0, beam / 2));
      if (!states.length) return { far };
      far = Math.max(far, states[0].b.x);
    }
    return { far };
  }

  function person(course, from, goal, { delay = 0.2, limit = 60, gasOnly = false } = {}) {
    const b = makeBike(...from), seen = [], late = Math.round(delay / DT);
    for (let i = 0; i < limit / DT; i++) {
      const both = b.rear.ground && b.front.ground, loop = along(course, b).loop;
      seen.push(gasOnly || both || loop ? 0 : turn(b.a - ahead(course, b)));
      const a = seen[Math.max(0, i - late)];
      stepBike(b, { gas: true, brake: false, lean: a > 0.3 ? 1 : a < -0.3 ? -1 : 0 }, course.ground);
      if (b.crashed) return { ok: false, x: b.x };
      if (b.x >= goal) return { ok: true, time: i * DT };
    }
    return { ok: false, x: b.x };
  }
  return { ride, person, starts, MOVES, STEPS };
})();
