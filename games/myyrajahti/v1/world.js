'use strict';
// The garden's rules in plain numbers, no page in sight. Every phone in a room makes the same
// garden from the same seed, so only the seed, the clock and the hits travel between them.
const HOLES = 12, ROUND = 60000, COUNTDOWN = 3000;
const POINTS = {mole: 10, gold: 30, hedgehog: -20};
const LATE = 120;      // a blow this long after the critter ducked still counts
const HUTI = 350;      // a blow on an empty hole keeps the hammer down this long
const DECIDE = 150;    // how long the host waits for a quicker claim on the same critter

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rnd) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// The whole round's critters: {n, hole, kind, t (comes up), up (stays, ms)}, in time order.
// The kinds come from bags of ten, so every solo round has about as much to hit.
function makeGarden(seed, players) {
  const rnd = random(seed), list = [], busy = Array(HOLES).fill(0);
  const crowd = Math.min(2, 1 + (players - 1) * .25);
  let bag = [], last = -1;
  for (let beat = 200; ; ) {
    const f = beat / ROUND, up = 1500 - 800 * f, gap = (850 - 520 * f) / crowd;
    if (beat + gap * .6 + up > ROUND) return list;
    const t = Math.round(beat + rnd() * gap * .6);
    const free = busy.flatMap((until, hole) => until < t && hole !== last ? [hole] : []);
    if (!bag.length) bag = shuffled(['mole','mole','mole','mole','mole','mole','mole','gold','hedgehog','hedgehog'], rnd);
    if (free.length) {
      const hole = last = free[Math.floor(rnd() * free.length)];
      // The first three are always plain moles.
      const kind = list.length < 3 ? bag.splice(bag.indexOf('mole'), 1)[0] : bag.pop();
      const stay = Math.round(kind === 'gold' ? up * .85 : up);
      busy[hole] = t + stay + 250;
      list.push({n: list.length, hole, kind, t, up: stay});
    }
    beat += gap;
  }
}

// How far out of its hole a critter is, 0–1.
function height(c, ms) {
  const since = ms - c.t, left = c.t + c.up - ms;
  return Math.max(0, Math.min(1, since / 130, left / 130));
}

// The host's book: who has claimed what, who got it, and the points. Alone it decides at once.
class Referee {
  constructor(garden, ids, wait = DECIDE) {
    Object.assign(this, {garden, wait, open: new Map(), taken: {}});
    this.score = Object.fromEntries(ids.map(id => [id, 0]));
  }
  // `react` is how long after the critter came up on the claimer's own screen the blow fell.
  claim(id, n, react, now) {
    const c = Number.isInteger(n) ? this.garden[n] : null;
    if (!c || !(id in this.score) || this.taken[n] || typeof react !== 'number') return false;
    if (!(react >= 0 && react <= c.up + LATE) || now < c.t - 400 || now > c.t + c.up + 1500) return false;
    const o = this.open.get(n) || {at: now, claims: []};
    if (o.claims.some(x => x.id === id)) return false;
    o.claims.push({id, react});
    this.open.set(n, o);
    return true;
  }
  // The critters whose wait is over by `now`, given to their quickest claimer.
  settle(now, all = false) {
    const out = [];
    for (const [n, o] of this.open) {
      if (!all && now - o.at < this.wait) continue;
      this.open.delete(n);
      const id = o.claims.reduce((a, b) => b.react < a.react ? b : a).id;
      const was = this.score[id];
      this.score[id] = Math.max(0, was + POINTS[this.garden[n].kind]);
      this.taken[n] = id;
      out.push({n, id, pts: this.score[id] - was});
    }
    return out;
  }
}
