'use strict';
// Raksa v1 (#691): the jobs only the bigger buildings have: the footing, the frost boards, the
// floor's layers, the wall wool, the taped seams, the blown attic wool and the outer boards. The
// same shape as the jobs in jobs.js. `cx` is the middle of the part being worked on: a long wall is
// started by hand and goes on like it was started.
const FLOOR = 0.42;                              // the top of the bottom beams above the lawn
const SILL = 0.28;                               // the foundations' top, where the concrete line is
const wallTop = def => FLOOR + def.h, doorW = 0.9;

// --- The footing: pour along the form, then level it with a board ---------------------------------
const FOOT = 0.34;                               // the poured part's height
// A building stands on a footing when its options say how many steel bars go in.
function isFooting(def, pick) { return !!stageDef(def, 'perustus').groups.antura || optionOf(def, 'perustus', pick, 'pilarit').bars != null; }
function footingOf(def, pick) {
  const own = !!stageDef(def, 'perustus').groups.antura;
  return own ? { wide: optionOf(def, 'perustus', pick, 'antura').size, bars: optionOf(def, 'perustus', pick, 'teras').bars, deep: 0.7 }
    : { wide: optionOf(def, 'perustus', pick, 'pilarit').size, bars: 2, deep: Math.max(0.4, optionOf(def, 'perustus', pick, 'syvyys').size) };
}
function footingJob(def, pick, rnd) {
  const N = 40, span = 2.6, h = new Float32Array(N), foot = footingOf(def, pick), lump = Array.from({ length: N }, () => 0.75 + rnd() * 0.5);
  const near = (x, r, fn) => { for (let i = 0; i < N; i++) { const k = 1 - Math.abs((i + 0.5) / N * span - span / 2 - x) / r; if (k > 0) fn(i, k); } };
  return {
    kind: 'antura', pick: { z: def.d / 2 - 0.15 }, N, span, cx: 0, h, foot, phase: 'valu', x: 0, aim: 0, held: false, flow: 0, load: 0, time: 10, over: false, button: null, events: [],
    get hint() { return this.phase === 'valu' ? 'Pidä pohjassa ja liikuta letkua, niin muotti täyttyy punaiseen viivaan' : 'Vedä laudalla betoni tasaiseksi: kasat kuoppiin'; },
    get meter() { return this.phase === 'valu' ? { label: 'Betonia', value: clamp(this.mean(), 0, 1) } : { label: 'Tasaisuus', value: this.score() }; },
    get timer() { return this.phase === 'linjari' ? this.time / 10 : null; },
    mean() { let n = 0; for (const v of h) n += v; return n / N; },
    down(p) { this.held = true; this.aim = this.x = clamp(p.x, -span / 2, span / 2); },
    move(p) {
      if (!this.held) return;
      this.aim = clamp(p.x, -span / 2, span / 2); if (this.phase !== 'linjari') return;
      const from = this.x, n = Math.max(1, Math.ceil(Math.abs(this.aim - from) / 0.04));
      for (let i = 1; i <= n; i++) { this.x = from + (this.aim - from) * i / n; this.level(); }
    },
    up() { this.held = false; this.drop(); },
    level() {
      near(this.x, 0.16, (i, k) => { if (h[i] > 1) { const t = (h[i] - 1) * Math.min(1, k * 1.6) * 0.7; h[i] -= t; this.load += t; } });
      near(this.x, 0.16, (i, k) => { if (h[i] < 1 && this.load > 0) { const t = Math.min(this.load, (1 - h[i]) * k * 0.7); h[i] += t; this.load -= t; } });
    },
    drop() {                                     // what the board still pushes stays where it stops
      if (this.load <= 0) return;
      let sum = 0; near(this.x, 0.2, (i, k) => { sum += k; }); const load = this.load; this.load = 0;
      near(this.x, 0.2, (i, k) => { h[i] += load * k / sum; });
    },
    step(dt) {
      if (this.over) return;
      if (this.phase === 'linjari') { if (this.held && (this.time -= dt) <= 0) this.press(); return; }
      this.x += (this.aim - this.x) * (1 - Math.exp(-dt * 9));
      this.flow += ((this.held ? 1 : 0) - this.flow) * (1 - Math.exp(-dt / 0.08));
      if (this.flow > 0.03) { let sum = 0; near(this.x, 0.3, (i, k) => { sum += k * lump[i]; }); near(this.x, 0.3, (i, k) => { h[i] += this.flow * dt * N / 6 * k * lump[i] / sum; }); }
      for (let i = 1; i < N; i++) { const d = h[i] - h[i - 1]; if (Math.abs(d) > 0.14) { const t = (Math.abs(d) - 0.14) * 0.25 * Math.sign(d); h[i] -= t; h[i - 1] += t; } }   // wet concrete slumps
      if (this.mean() >= 1) { this.phase = 'linjari'; this.held = false; this.flow = 0; this.button = 'Valmis'; this.events.push('kaistale'); }
    },
    press() { if (this.phase === 'linjari') { this.drop(); this.over = true; } },
    score() { let e = 0; for (const v of h) e += Math.abs(v - 1); return clamp(1 - Math.max(0, e / N - 0.005) / 0.14, 0, 1); },
  };
}

// --- The frost boards: fit the cut boards into the strip without a gap ----------------------------
const CELL = 0.4, COLS = 9;
// How the boards fill the strip: [column, row, columns, rows], two and three rows wide. The player
// gets them turned and mixed up, and any way that fits is right.
const TILES = { 2: [[0, 0, 2, 2], [2, 0, 3, 1], [2, 1, 3, 1], [5, 0, 1, 2], [6, 0, 3, 1], [6, 1, 3, 1]],
  3: [[0, 0, 3, 2], [0, 2, 3, 1], [3, 0, 1, 3], [4, 0, 2, 2], [4, 2, 4, 1], [6, 0, 3, 1], [6, 1, 2, 1], [8, 1, 1, 2]] };
function boardJob(def, pick, rnd) {
  const rows = optionOf(def, 'routa', pick, 'leveys').rows, thick = optionOf(def, 'routa', pick, 'paksuus').size, z0 = def.d / 2 + 0.14, x0 = -COLS * CELL / 2;
  const pieces = TILES[rows].map(([, , w, h]) => rnd() < 0.5 ? { w, h } : { w: h, h: w }).map(p => ({ p, k: rnd() })).sort((a, b) => a.k - b.k).map(o => o.p);
  let x = x0 - 0.1, z = z0 + rows * CELL + 0.3, tall = 0;           // they lie on the lawn in front
  for (const p of pieces) {
    if (x + p.w * CELL > -x0 + 0.15) { x = x0 - 0.1; z += tall + 0.14; tall = 0; }
    Object.assign(p, { x: x + p.w * CELL / 2, z: z + p.h * CELL / 2, at: null }); p.home = [p.x, p.z]; x += p.w * CELL + 0.14; tall = Math.max(tall, p.h * CELL);
  }
  return {
    kind: 'routa', tops: 0, pick: { y: 0.06 }, rows, thick, z0, x0, deep: z + tall, pieces, sel: null, held: false, moved: 0, wait: 0, over: false, events: [], last: '',
    get hint() { return this.last || 'Vedä levyt kaistaan niin, ettei rakoja jää. Napautus kääntää levyn.'; },
    get meter() { return { label: 'Peitetty', value: this.score() }; },
    get button() { return this.wait || !pieces.some(p => p.at) ? null : 'Valmis'; },
    taken(skip) { const m = new Set(); for (const p of pieces) if (p.at && p !== skip) for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) m.add((p.at[0] + i) + ',' + (p.at[1] + j)); return m; },
    fits(p, c, r) {
      if (c < 0 || r < 0 || c + p.w > COLS || r + p.h > rows) return false;
      const m = this.taken(p); for (let i = 0; i < p.w; i++) for (let j = 0; j < p.h; j++) if (m.has((c + i) + ',' + (r + j))) return false;
      return true;
    },
    cellOf(p) { return [Math.round((p.x - p.w * CELL / 2 - x0) / CELL), Math.round((p.z - p.h * CELL / 2 - z0) / CELL)]; },
    down(q) {
      if (this.wait) return;
      let best = null, d = 0.12;                 // the one under the finger, or just beside it
      for (const p of pieces) { const e = Math.max(0, Math.abs(q.x - p.x) - p.w * CELL / 2, Math.abs(q.z - p.z) - p.h * CELL / 2); if (e < d || (e === d && best && (p.top || 0) > (best.top || 0))) { d = e; best = p; } }
      if (best) best.top = ++this.tops;          // of two that overlap, the one touched last
      this.sel = best; this.moved = 0; this.held = !!best; this.last = ''; if (best) this.grab = [best.x - q.x, best.z - q.z, best.at];
    },
    move(q) {
      const p = this.sel; if (!p) return;
      const x1 = q.x + this.grab[0], z1 = q.z + this.grab[1]; this.moved = Math.max(this.moved, Math.hypot(x1 - p.x, z1 - p.z) + (this.moved > 0.1 ? 1 : 0));
      if (this.moved > 0.1) { p.at = null; p.x = x1; p.z = z1; }
    },
    place(p, c, r) { p.at = [c, r]; p.x = x0 + (c + p.w / 2) * CELL; p.z = z0 + (r + p.h / 2) * CELL; this.events.push('isku'); if (this.score() >= 1) this.wait = 0.8; },
    up() {
      const p = this.sel; this.sel = null; this.held = false; if (!p) return;
      if (this.moved <= 0.1) {                   // a tap turns it, on the spot when it still fits there
        const was = p.at; [p.w, p.h] = [p.h, p.w]; p.at = null; this.events.push('ok');
        if (was) { if (this.fits(p, ...was)) this.place(p, ...was); else [p.x, p.z] = p.home; }
        return;
      }
      const [c, r] = this.cellOf(p);
      if (this.fits(p, c, r)) this.place(p, c, r);
      else {                                     // back to its own place, where the finger reaches it
        if (p.z - p.h * CELL / 2 < z0 + rows * CELL - 0.08) { this.last = 'Ei mahdu siihen. Käännä levy napauttamalla tai kokeile toista kohtaa.'; this.events.push('kolhu'); }
        [p.x, p.z] = p.home;
      }
    },
    step(dt) { if (this.wait && (this.wait -= dt) <= 0) this.over = true; },
    press() { if (!this.wait) this.over = true; },
    score() { return this.taken(null).size / (rows * COLS); },
  };
}

// --- The floor's layers: pick the next one, throw it in, spread it out ----------------------------
function layerJob(def, pick, rnd) {
  const layers = stageDef(def, 'lattia').layers, big = bigness(def), nx = 14, nz = 10, W = def.w - 0.2, D = def.d - 0.2;
  const piles = layers.map((l, i) => ({ l, i, k: rnd() })).sort((a, b) => a.k - b.k);
  if (piles[0].i === 0 && piles[1].i === 1) piles.reverse();       // never served in the right order
  piles.forEach((p, n) => { p.x = p.hx = ((n + 0.5) / piles.length - 0.5) * (def.w + 0.6); p.z = p.hz = def.d / 2 + 0.75 * big; });
  const cover = layers.map(() => new Uint8Array(nx * nz));
  return {
    kind: 'kerrokset', pick: { y: FLOOR }, layers, piles, cover, nx, nz, W, D, big, i: 0, sel: null, phase: 'valitse', wrong: 0, held: false, x: 0, z: 0, over: false, button: null, events: [], last: '', rub: 0,
    get hint() { return this.phase === 'levita' ? `${layers[this.i].name}: levitä se koko lattialle` : this.last || (this.i ? 'Mikä tulee seuraavaksi?' : 'Mikä kerros tulee alimmaksi? Vedä se paikalleen.'); },
    get meter() { return this.phase === 'levita' ? { label: 'Levitetty', value: this.part() } : { label: `Kerros ${Math.min(this.i + 1, layers.length)}/${layers.length}`, value: this.i / layers.length }; },
    part() { let n = 0; for (const v of cover[Math.min(this.i, layers.length - 1)]) n += v; return n / (nx * nz); },
    inside(p) { return Math.abs(p.x) < def.w / 2 + 0.2 && Math.abs(p.z) < def.d / 2 + 0.1; },
    down(p) {
      this.x = p.x; this.z = p.z; this.held = true;
      if (this.phase === 'levita') { this.spread(p.x, p.z); return; }
      this.sel = piles.filter(q => !q.used).map(q => ({ q, d: Math.hypot(q.hx - p.x, q.hz - p.z) })).filter(o => o.d < 0.62 * big).sort((a, b) => a.d - b.d).map(o => o.q)[0] || null;
      this.went = 0;
    },
    move(p) {
      if (!this.held) return;
      if (this.phase === 'levita') {
        const n = Math.max(1, Math.ceil(Math.hypot(p.x - this.x, p.z - this.z) / 0.15)), x0 = this.x, z0 = this.z; this.rub += Math.hypot(p.x - x0, p.z - z0) / big;
        for (let i = 1; i <= n && this.phase === 'levita'; i++) this.spread(x0 + (p.x - x0) * i / n, z0 + (p.z - z0) * i / n);
        if (this.rub > 1.3) { this.rub = 0; this.events.push('laahaus'); }
      } else if (this.sel) { this.went += Math.hypot(p.x - this.x, p.z - this.z); this.sel.x = p.x; this.sel.z = p.z; }
      this.x = p.x; this.z = p.z;
    },
    up() {
      this.held = false; const q = this.sel; this.sel = null; if (!q) return;
      const thrown = this.went < 0.1 * big || this.inside(q); q.x = q.hx; q.z = q.hz; if (!thrown) return;   // a plain tap chooses too
      if (q.i === this.i) { q.used = true; this.phase = 'levita'; this.last = ''; this.events.push('kaistale'); }
      else { this.wrong++; this.last = layers[this.i].why; this.events.push('kolhu'); }
    },
    spread(x, z) {
      const c = cover[this.i], r = 0.5 * big; this.x = x; this.z = z;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (Math.hypot((i + 0.5) / nx * W - W / 2 - x, (j + 0.5) / nz * D - D / 2 - z) < r) c[j * nx + i] = 1;
      if (this.part() < 0.94) return;
      c.fill(1); this.i++; this.phase = 'valitse'; this.held = false; this.events.push('hyva');
      if (this.i >= layers.length) this.over = true;
    },
    step() {}, press() {},
    score() { return clamp(1 - this.wrong * 0.13, 0, 1); },
  };
}

// --- The wall wool: roll it down, let go just past the floor, press the bulges in ------------------
function woolJob(def, pick, rnd, b) {
  const step = optionOf(def, 'runko', b.stages.runko.pick, 'tolpat').size, spots = spacedSpots(def.w - 0.1, step), hand = 4;
  const bays = Array.from({ length: hand }, (_, i) => ({ x0: spots[i] + 0.025, x1: spots[i + 1] - 0.025, end: null, dents: [] }));
  const top = wallTop(def) - 0.07, cx = (spots[0] + spots[hand]) / 2;
  return {
    kind: 'villa', pick: { z: -def.d / 2 + optionOf(def, 'seina', pick, 'villa').size }, thick: optionOf(def, 'seina', pick, 'villa').size, bays, hand, top, cx, reach: (spots[hand] - spots[0]) / 2, i: 0, y: top - 0.12, phase: 'veto', puffs: [], left: 0, marks: [], next: 0, held: false, over: false, button: null, events: [], last: '',
    get hint() {
      return this.last || (this.phase === 'veto' ? 'Vedä villa ylhäältä alas. Päästä irti aivan vähän lattian alapuolella: pieni ylimitta tiivistää.' : 'Paina pullistumat sisään. Älä litistä muualta.');
    },
    get meter() { return { label: `Väli ${Math.min(this.i + 1, hand)}/${hand}`, value: this.phase === 'veto' ? clamp((top - this.y) / (top - FLOOR), 0, 1) * 0.5 : 1 - this.left * 0.1 }; },
    down(p) {
      if (this.next > 0 || this.over) return;
      this.held = true; this.last = '';
      if (this.phase === 'veto') { this.grab = this.y - p.y; this.from = this.y; return; }
      const n = this.puffs.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.2), bay = bays[this.i];
      if (n >= 0) { this.puffs.splice(n, 1); this.left--; this.events.push('puff'); if (this.left > this.puffs.length) this.puff(); if (!this.left) this.done(); }
      else if (p.x > bay.x0 && p.x < bay.x1 && p.y > FLOOR && p.y < top) { bay.dents.push([p.x, p.y]); this.last = 'Litistyi! Litteä villa ei eristä.'; this.events.push('ok'); }
    },
    move(p) { if (this.held && this.phase === 'veto') this.y = clamp(p.y + this.grab, FLOOR - 0.35, top - 0.12); },
    up() {
      if (!this.held) return; this.held = false;
      if (this.phase !== 'veto' || this.from - this.y < 0.2) return;
      bays[this.i].end = this.y; this.phase = 'paina'; this.left = 5; this.puffs = []; this.puff(); this.puff(); this.events.push('leikkaa');
      const e = FLOOR - this.y; this.last = e < -0.015 ? `Jäi ${Math.round(-e * 100)} cm rako lattian rajaan. Paina pullistumat.` : e > 0.08 ? 'Liian pitkä, alareuna rutistui. Paina pullistumat.' : '';
    },
    puff() {                                     // a new bulge, away from the others
      const bay = bays[this.i], lo = Math.max(FLOOR, this.y) + 0.2; let p;
      for (let n = 0; n < 12; n++) { p = { x: bay.x0 + (bay.x1 - bay.x0) * (0.3 + rnd() * 0.4), y: lo + (top - 0.2 - lo) * rnd(), t: 0 }; if (this.puffs.every(q => Math.hypot(q.x - p.x, q.y - p.y) > 0.4)) break; }
      this.puffs.push(p);
    },
    done() {
      const bay = bays[this.i], e = FLOOR - bay.end, cut = e < -0.015 ? clamp(1 + (e + 0.015) / 0.25, 0, 1) : clamp(1 - (e - 0.08) / 0.4, 0, 1), m = clamp(cut - bay.dents.length * 0.12, 0, 1);
      this.marks.push(m); this.next = 0.6; this.last = m > 0.9 ? 'Tiivis!' : m > 0.6 ? 'Melkein tiivis' : 'Tästä vetää'; this.events.push(m > 0.85 ? 'hyva' : 'ok');
    },
    step(dt) {
      for (const p of this.puffs) p.t = Math.min(1, p.t + dt * 5);
      if (this.next > 0 && (this.next -= dt) <= 0) { this.next = 0; this.i++; this.phase = 'veto'; this.y = top - 0.12; this.last = ''; if (this.i >= hand) this.over = true; }
    },
    press() {},
    score() { return this.marks.length ? this.marks.reduce((a, v) => a + v, 0) / hand : 0; },
  };
}

// --- The vapour barrier: tape the seams without wandering off them ----------------------------------
// `out`: the plastic was put on the cold side, so it is taped from behind the house.
function tapeJob(def, pick, rnd, b) {
  const out = optionOf(def, 'hoyry', pick, 'puoli').kind === 'ulko', cx = -def.w / 2 + 1.5, y0 = FLOOR + 0.12, y1 = wallTop(def) - 0.12, q = 0.3, ox = cx + 0.62, oy = FLOOR + 1.45, seams = [
    [[cx - 0.45, y1], [cx - 0.45, y0]], [[cx - 1.15, FLOOR + 0.62], [cx + 1.15, FLOOR + 0.62]], [[ox - q, oy - q], [ox - q, oy + q], [ox + q, oy + q], [ox + q, oy - q], [ox - q, oy - q]]];
  const points = []; let len = 0;
  for (const s of seams) for (let i = 1; i < s.length; i++) {
    const [a, b] = [s[i - 1], s[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 0.05); len += l;
    for (let k = 0; k < n; k++) points.push({ x: a[0] + (b[0] - a[0]) * (k + 0.5) / n, y: a[1] + (b[1] - a[1]) * (k + 0.5) / n, on: false });
  }
  return {
    kind: 'teippi', pick: { z: out ? -def.d / 2 - 0.02 : -def.d / 2 + Math.max(0.1, optionOf(def, 'seina', b.stages.seina.pick, 'villa').size) + 0.02 }, out, cx, seams, points, box: [ox, oy, q], len, tape: 1, strips: [], held: false, over: false, wait: 0, events: [],
    get hint() { return this.tape <= 0 ? 'Teippi loppui!' : 'Vedä teippi punaisia saumoja pitkin. Ohi mennyt teippi menee hukkaan.'; },
    get meter() { return { label: 'Teippiä', value: Math.max(0, this.tape) }; },
    get button() { return this.wait || this.score() < 0.3 ? null : 'Valmis'; },
    down(p) { if (this.wait) return; this.held = true; this.p = p; this.events.push('teippi'); this.cover(p); },
    cover(p) { for (const s of points) if (!s.on && Math.hypot(s.x - p.x, s.y - p.y) < 0.075) s.on = true; },
    move(p) {
      if (!this.held || this.wait) return;
      const d = Math.hypot(p.x - this.p.x, p.y - this.p.y); if (d < 0.03) return;
      const n = Math.ceil(d / 0.03); for (let i = 1; i <= n; i++) this.cover({ x: this.p.x + (p.x - this.p.x) * i / n, y: this.p.y + (p.y - this.p.y) * i / n });
      this.strips.push([this.p.x, this.p.y, p.x, p.y]); this.tape -= d / (len * 1.4); this.p = p;
      if (points.every(s => s.on)) { this.wait = 0.7; this.held = false; this.events.push('hyva'); } else if (this.tape <= 0) { this.wait = 1; this.held = false; this.events.push('kolhu'); }
    },
    up() { this.held = false; },
    step(dt) { if (this.wait && (this.wait -= dt) <= 0) this.over = true; },
    press() { if (!this.wait) this.over = true; },
    score() { return points.filter(s => s.on).length / points.length; },
  };
}

// --- The attic: blow the wool level before the bag is empty -----------------------------------------
function blowJob(def, pick, rnd) {
  const nx = 26, nz = 20, w = def.w - 0.2, d = def.d - 0.2, h = new Float32Array(nx * nz), N = nx * nz, lump = Array.from({ length: N }, () => 0.8 + rnd() * 0.4);
  const near = (x, z, fn) => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = 1 - Math.hypot(i / (nx - 1) * w - w / 2 - x, j / (nz - 1) * d - d / 2 - z) / 1.0; if (k > 0) fn(j * nx + i, k * lump[j * nx + i]); } };
  return {
    kind: 'puhallus', pick: { y: wallTop(def) + 0.2 }, nx, nz, w, d, h, deep: optionOf(def, 'ylapohja', pick, 'villa').size, bag: 1, x: 0, z: 0, aim: [0, 0], flow: 0, held: false, wait: 0, over: false, button: null, events: [],
    get hint() { return this.wait ? (this.score() > 0.8 ? 'Tasaista ja lämmintä!' : 'Sininen kohta jäi ohueksi') : 'Puhalla villaa tasaisesti, kunnes joka kohta on keltainen. Säkki riittää juuri ja juuri.'; },
    get meter() { return { label: 'Villaa säkissä', value: this.bag }; },
    down(p) { if (this.wait) return; this.held = true; this.move(p); if (this.flow < 0.03) [this.x, this.z] = this.aim; },
    move(p) { this.aim = [clamp(p.x, -w / 2, w / 2), clamp(p.z, -d / 2, d / 2)]; },
    up() { this.held = false; },
    step(dt) {
      if (this.wait) { if ((this.wait -= dt) <= 0) this.over = true; return; }
      const f = 1 - Math.exp(-dt * 10); this.x += (this.aim[0] - this.x) * f; this.z += (this.aim[1] - this.z) * f;
      this.flow += ((this.held ? 1 : 0) - this.flow) * (1 - Math.exp(-dt / 0.1)); this.slump(dt); if (this.flow < 0.03) return;
      const t = this.flow * dt / 13; let sum = 0; near(this.x, this.z, (i, k) => { sum += k; });
      near(this.x, this.z, (i, k) => { h[i] += t * 1.12 * N * k / sum; });      // the bag holds a little over the need
      if ((this.bag -= t) <= 0) { this.bag = 0; this.wait = 1.4; this.flow = 0; this.events.push(this.score() > 0.7 ? 'hyva' : 'kolhu'); }
    },
    // A heap slides down to its neighbours, so a slow finger does not waste the bag.
    slump(dt) {
      const r = Math.min(0.2, dt * 5);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, over = h[k] - 1.05; if (over <= 0) continue;
        for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const n = b * nx + a; if (a < 0 || b < 0 || a >= nx || b >= nz || h[n] >= h[k]) continue; const m = Math.min(over, h[k] - h[n]) * r / 2; h[k] -= m; h[n] += m; }
      }
    },
    press() {},
    // Thin spots cost; a little too much somewhere does not.
    score() { let e = 0; for (const v of h) e += Math.max(0, 0.92 - v); return clamp(1 - e / N / 0.45, 0, 1); },
  };
}

// --- The outer boards: nail each one to the battens before it slips ----------------------------------
const BOARD = 0.19, NAILTIME = 4.2;
function claddingJob(def) {
  const x0 = doorW / 2 + 0.12, x1 = def.w / 2 - 0.06, n = 5, count = 4, marksAt = Array.from({ length: count }, (_, i) => x0 + 0.08 + (x1 - x0 - 0.16) * i / (count - 1));
  return {
    kind: 'laudat', pick: { z: def.d / 2 + 0.06 }, cx: (x0 + x1) / 2, x0, x1, n, marksAt, i: 0, nails: [], boards: [], time: NAILTIME, next: 0, slip: 0, held: false, over: false, button: null, events: [], last: '',
    get hint() { return this.last || 'Napauta naula jokaiseen rimaan, ennen kuin lauta luiskahtaa'; },
    get meter() { return { label: `Lauta ${Math.min(this.i + 1, n)}/${n}`, value: this.i / n }; },
    get timer() { return this.next > 0 ? null : this.time / NAILTIME; },
    get y() { return FLOOR - 0.1 + (this.i + 0.5) * BOARD; },
    down(p) {
      if (this.next > 0 || this.over || Math.abs(p.y - this.y) > 0.28) return;
      let best = -1, d = 0.3; marksAt.forEach((x, k) => { const e = Math.abs(p.x - x); if (!this.nails.some(q => q.k === k) && e < d) { d = e; best = k; } }); if (best < 0) return;
      this.nails.push({ k: best, x: p.x, m: clamp(1 - Math.max(0, d - 0.04) / 0.16, 0, 1) }); this.last = d > 0.12 ? 'Ohi riman! Osu riman kohdalle.' : ''; this.events.push(d > 0.12 ? 'kolhu' : 'isku');
      if (this.nails.length >= count) { this.finish(); this.events.push('pohja'); }
    },
    move() {}, up() {},
    finish() { this.boards.push({ nails: this.nails.slice(), slip: this.slip }); this.next = 0.4; },
    step(dt) {
      if (this.over) return;
      if (this.next > 0) { if ((this.next -= dt) <= 0) { this.next = 0; this.i++; this.nails = []; this.time = NAILTIME; this.slip = 0; this.last = ''; if (this.i >= n) this.over = true; } return; }
      this.time -= dt; this.slip = clamp(1 - this.time / NAILTIME, 0, 1) * (1 - this.nails.length / count);
      if (this.time <= 0) { this.slip = 1; this.last = 'Lauta luiskahti vinoon'; this.events.push('kolhu'); this.finish(); }
    },
    press() {},
    score() { return this.boards.reduce((a, b) => a + b.nails.reduce((c, q) => c + q.m, 0), 0) / (n * count); },
  };
}
