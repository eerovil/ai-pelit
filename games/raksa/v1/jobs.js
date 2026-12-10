'use strict';
// Raksa v1 (#691): the jobs done by hand, as plain numbers in metres. Each job has
//   down(p), move(p), up()   the finger; p is the point the job's `pick` plane gives (world3d.js)
//   step(dt)                 time
//   over, score(), info()    when it is finished, how well (0..1), and what the weather needs
//   button, press()          the one button beside the picture, when the job has one
//   hint, meter              what the player is told: a line, and { label, value 0..1 }
// random() is seeded by the building, so nothing here depends on luck twice the same way.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function seeded(n) { let s = n >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// --- The ground: dig the soil out, then rake the gravel level ------------------------------------
const plotOf = def => ({ w: def.w + 2 * def.m, d: def.d + 2 * def.m });   // the dug hole
const bigness = def => def.w / BUILDINGS.varasto.w;                       // a bigger plot gets bigger tools
function groundJob(def, pick, rnd) {
  const deep = optionOf(def, 'maa', pick, 'sora').size, big = bigness(def);
  const nx = 26, nz = 20, { w, d } = plotOf(def), cell = (w / nx) * (d / nz);
  const h = new Float32Array(nx * nz);           // the surface, 0 = the lawn
  const at = (x, z, reach, fn) => {              // every cell near a point, with a soft edge
    const r = reach * big;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = i / (nx - 1) * w - w / 2, cz = j / (nz - 1) * d - d / 2;   // where the drawn corner is
      const k = 1 - Math.hypot(cx - x, cz - z) / r;
      if (k > 0) fn(j * nx + i, Math.min(1, k * 2));
    }
  };
  const job = {
    kind: 'maa', pick: { y: 0 }, phase: 'kaivu', nx, nz, w, d, h, deep, load: 0, x: 0, z: 0, held: false,
    time: 20, over: false, button: null, moved: 0, events: [], big,
    get hint() {
      return this.phase === 'kaivu' ? 'Kaiva multa pois: vedä sormella' : this.phase === 'sora' ? 'Sora tulee…'
        : 'Haravoi sora tasaiseksi: kasat kuoppiin';
    },
    get meter() {
      return this.phase === 'kaivu' ? { label: 'Kaivettu', value: this.dug() } : { label: 'Tasaisuus', value: this.level() };
    },
    get timer() { return this.phase === 'harava' ? this.time / 20 : null; },
    dug() { let n = 0; for (const v of h) n += clamp(-v / deep, 0, 1); return n / h.length; },
    level() { let e = 0; for (const v of h) e += Math.abs(v); return clamp(1 - e / h.length / 0.05, 0, 1); },
    down(p) { this.held = true; this.x = p.x; this.z = p.z; },
    move(p) {
      if (!this.held) return;
      // A fast finger leaves no gaps: work along the way it went.
      const n = Math.max(1, Math.ceil(Math.hypot(p.x - this.x, p.z - this.z) / 0.12 / big)), x0 = this.x, z0 = this.z;
      this.moved += Math.hypot(p.x - x0, p.z - z0) / big;
      for (let i = 1; i <= n; i++) { this.x = x0 + (p.x - x0) * i / n; this.z = z0 + (p.z - z0) * i / n; this.work(0.02); }
    },
    up() { this.held = false; this.dump(); },
    work(dt) {
      if (this.phase === 'kaivu') {
        at(this.x, this.z, 0.5, (i, k) => { h[i] = Math.max(-deep, h[i] - k * dt * 9 * Math.max(0.2, deep)); });
        if (this.dug() > 0.95) { this.phase = 'sora'; this.wait = 1; this.events.push('sora'); h.fill(-deep); this.tip(); }
      } else if (this.phase === 'harava') {
        const f = 1 - Math.exp(-dt * 22);
        at(this.x, this.z, 0.5, (i, k) => { if (h[i] > 0) { const t = h[i] * k * f; h[i] -= t; this.load += t; } });
        at(this.x, this.z, 0.5, (i, k) => { if (h[i] < 0 && this.load > 0) { const t = Math.min(this.load, -h[i] * k * f); h[i] += t; this.load -= t; } });
        if (this.load > 1.2) this.dump();          // a full rake spills behind it
      }
    },
    // The gravel left in the rake stays where the finger lifts.
    dump() {
      if (this.load <= 0) return;
      let sum = 0; at(this.x, this.z, 0.4, (i, k) => { sum += k; });
      if (!sum) at(clamp(this.x, -w / 2, w / 2), clamp(this.z, -d / 2, d / 2), 0.4, (i, k) => { sum += k; });
      if (!sum) return;
      const x = clamp(this.x, -w / 2, w / 2), z = clamp(this.z, -d / 2, d / 2), load = this.load; this.load = 0;
      sum = 0; at(x, z, 0.4, (i, k) => { sum += k; });
      at(x, z, 0.4, (i, k) => { h[i] += load * k / sum; });
    },
    // The lorry tips the gravel: just enough for a level bed, in heaps.
    tip() {
      const bump = Math.min(0.16, deep * 0.8), heap = new Float32Array(h.length);
      for (let n = 0; n < 5; n++) {
        const x = (rnd() - 0.5) * (w - 0.8 * big), z = (rnd() - 0.5) * (d - 0.8 * big);
        at(x, z, 0.9 + rnd() * 0.4, (i, k) => { heap[i] += k * k; });
      }
      let mean = 0, top = 0;
      for (const v of heap) mean += v; mean /= heap.length;
      for (const v of heap) top = Math.max(top, Math.abs(v - mean));
      for (let i = 0; i < h.length; i++) this.h[i] = (heap[i] - mean) / top * bump * 1.6;
    },
    step(dt) {
      if (this.phase === 'sora' && (this.wait -= dt) <= 0) { this.phase = 'harava'; this.button = 'Valmis'; this.held = false; }
      if (this.held) { this.work(dt); if (this.phase === 'harava' && (this.time -= dt) <= 0) this.press(); }
    },
    press() { if (this.phase === 'harava') { this.dump(); this.over = true; } },
    score() { return this.level(); },
    cell,
  };
  return job;
}

// --- The foundations: hold to pour, let go at the line -------------------------------------------
function pillarSpots(def, pick) {
  const [nx, nz] = optionOf(def, 'perustus', pick, 'pilarit').n, out = [];
  for (let j = nz - 1; j >= 0; j--) for (let i = 0; i < nx; i++) {
    out.push({ x: -def.w / 2 + 0.15 + (def.w - 0.3) * i / (nx - 1), z: -def.d / 2 + 0.15 + (def.d - 0.3) * j / (nz - 1) });
  }
  return out;                                    // the front row (+z) first
}
function pourJob(def, pick, rnd) {
  const spots = pillarSpots(def, pick), hand = Math.min(6, spots.length);
  const fill = spots.map(() => 0), rate = spots.map(() => 0.34 + rnd() * 0.26);
  return {
    kind: 'valu', pick: null, spots, hand, fill, rate, i: 0, held: false, flow: 0, rest: 0, next: 0, over: false, button: null, events: [],
    get hint() { return this.next > 0 ? this.verdict : 'Pidä pohjassa, niin betonia tulee. Päästä irti punaisella viivalla.'; },
    get meter() { return { label: `Pilari ${Math.min(this.i + 1, hand)}/${hand}`, value: clamp(fill[Math.min(this.i, hand - 1)] / 1.15, 0, 1), mark: 1 / 1.15 }; },
    verdict: '',
    down() { if (this.next <= 0) this.held = true; },
    move() {},
    up() { this.held = false; },
    mark(i) { return clamp(1 - Math.max(0, Math.abs(fill[i] - 1) - 0.015) / 0.13, 0, 1); },
    step(dt) {
      if (this.over) return;
      if (this.next > 0) {
        if ((this.next -= dt) <= 0) {
          this.i++; this.rest = 0;
          if (this.i >= hand) {                  // a 9-pillar base: the last ones come out like yours
            const mean = fill.slice(0, hand).reduce((a, v) => a + v, 0) / hand;
            for (let k = hand; k < fill.length; k++) fill[k] = mean;
            this.over = true;
          }
        }
        return;
      }
      // The hose answers at once but runs on a moment after you let go.
      this.flow += ((this.held ? 1 : 0) - this.flow) * (1 - Math.exp(-dt / (this.held ? 0.08 : 0.1)));
      if (this.flow < 0.02 && !this.held) this.flow = 0;
      fill[this.i] = Math.min(1.15, fill[this.i] + this.flow * rate[this.i] * dt);
      this.rest = this.flow || this.held ? 0 : this.rest + dt;
      if ((this.rest > 0.35 && fill[this.i] >= 0.9) || fill[this.i] >= 1.15) {
        const m = this.mark(this.i), low = fill[this.i] < 1;
        this.verdict = m > 0.85 ? 'Tasan viivalla!' : m > 0.4 ? (low ? 'Vähän vajaa' : 'Vähän yli') : (low ? 'Jäi vajaaksi' : 'Valui yli!');
        this.events.push(m > 0.85 ? 'hyva' : 'ok'); this.next = 0.9; this.held = false; this.flow = 0;
      }
    },
    press() {},
    score() { let s = 0; for (let i = 0; i < hand; i++) s += this.mark(i); return s / hand; },
    info() { return { fill: fill.map(v => Math.round(v * 1000) / 1000) }; },
  };
}

// --- The frame: hold to lift the hammer, let go to strike ----------------------------------------
const HIT = 0.62;                                // how far a full swing drives a nail
function nailJob() {
  const n = 5, marks = [];
  return {
    kind: 'naulaus', pick: null, n, i: 0, left: 1, lift: 0, up_: true, held: false, hits: 0, swing: 0, dent: 0, next: 0, marks, over: false, button: null, events: [], last: '',
    get hint() { return this.last || 'Pidä pohjassa, niin vasara nousee. Päästä irti vihreällä.'; },
    get meter() {
      const want = this.want();
      return { label: `Naula ${Math.min(this.i + 1, n)}/${n}`, value: this.lift, band: [clamp(want - 0.09, 0, 1), clamp(want + 0.09, 0, 1)] };
    },
    want() { return Math.min(0.9, this.left / HIT); },   // the lift that drives the nail home
    down() { if (this.next <= 0 && !this.swing && !this.over) { this.held = true; this.lift = 0; this.up_ = true; } },
    move() {},
    up() { if (this.held) { this.held = false; this.swing = 0.09; } },
    step(dt) {
      if (this.over) return;
      if (this.next > 0) {
        if ((this.next -= dt) <= 0) { this.i++; this.left = 1; this.hits = 0; this.dent = 0; this.last = ''; this.lift = 0; if (this.i >= n) this.over = true; }
        return;
      }
      if (this.held) {                           // the arm goes up, and tires down again
        this.lift += (this.up_ ? 1 : -1) * dt * 0.95;
        if (this.lift >= 1) { this.lift = 1; this.up_ = false; }
        if (this.lift <= 0.05 && !this.up_) this.up_ = true;
      }
      if (this.swing > 0 && (this.swing -= dt) <= 0) { this.swing = 0; this.strike(this.lift); this.lift = 0; }
    },
    strike(p) {
      if (p < 0.08) return;                      // a brush of the finger is no blow
      this.hits++;
      const drive = p * HIT, over = drive - this.left;
      this.left = Math.max(0, this.left - drive);
      if (over > 0.09) this.dent = clamp((over - 0.09) * 4, 0.2, 1);
      if (this.left < 0.05) {
        this.left = 0;
        const m = clamp(1 - this.dent * 0.8 - Math.max(0, this.hits - 2) * 0.15, 0, 1);
        marks.push(m); this.next = 0.6; this.last = this.dent ? 'Liian kovaa, puu painui' : m > 0.9 ? 'Pohjaan asti!' : 'Naula on pohjassa';
        this.events.push(this.dent ? 'kolhu' : 'pohja');
      } else { this.last = ''; this.events.push('isku'); }
    },
    press() {},
    score() { return marks.length ? marks.reduce((a, v) => a + v, 0) / n : 0; },
  };
}

// --- The roof trusses: the crane follows the finger, the truss swings under it -------------------
function spacedSpots(len, step) {
  const n = Math.max(1, Math.round(len / step)), out = [];
  for (let i = 0; i <= n; i++) out.push(-len / 2 + len * i / n);
  return out;
}
function craneJob(def, pick) {
  const spots = spacedSpots(def.w, optionOf(def, 'ristikot', pick, 'vali').size), hand = Math.min(4, spots.length);
  const reach = (spots[hand - 1] - spots[0]) / 2, cx = (spots[hand - 1] + spots[0]) / 2, left = cx - reach - 0.4, right = cx + reach + 0.4;
  return {
    kind: 'nosturi', pick: { z: 0 }, spots, hand, cx, reach, placed: [], i: 0, hook: left, aim: left, v: 0, a: 0, av: 0, rope: 1.5, fall: 0, held: false, next: 0, over: false, button: null, events: [], last: '',
    get hint() { return this.last || 'Vedä kattotuoli merkin päälle. Odota, että heilunta laantuu, ja päästä irti.'; },
    get meter() { return { label: `Kattotuoli ${Math.min(this.i + 1, hand)}/${hand}`, value: this.i / hand }; },
    get x() { return this.hook + Math.sin(this.a) * this.rope; },
    down(p) { if (this.next <= 0 && !this.fall) { this.held = true; this.grab = this.aim - p.x; this.last = ''; } },
    move(p) { if (this.held) this.aim = clamp(p.x + this.grab, left, right); },
    up() {
      if (!this.held) return;
      this.held = false;
      // Let go far from the mark: nothing falls, the finger only let go of the crane.
      if (Math.abs(this.x - spots[this.i]) < 0.45) this.fall = 0.001;
      else this.last = 'Vie se merkin päälle';
    },
    step(dt) {
      if (this.over) return;
      if (this.next > 0) {
        if ((this.next -= dt) <= 0) {
          this.i++; this.last = ''; this.hook = this.aim = clamp(spots[Math.min(this.i, hand - 1)] - 1.3, left, right); this.v = this.a = this.av = 0;
          if (this.i >= hand) {                  // the rest go up as straight as yours did
            for (let k = hand; k < spots.length; k++) this.placed.push(spots[k] + (this.placed[k % hand] - spots[k % hand]));
            this.over = true;
          }
        }
        return;
      }
      if (this.fall) {
        this.fall += dt;
        if (this.fall > 0.35) {
          this.fall = 0; const e = Math.abs(this.x - spots[this.i]); this.placed.push(this.x);
          const m = this.mark(this.i); this.last = m > 0.85 ? 'Kohdallaan!' : `${Math.round(e * 100)} cm sivussa`;
          this.events.push(m > 0.85 ? 'hyva' : 'ok'); this.next = 0.9;
        }
        return;
      }
      const a0 = clamp((this.aim - this.hook) * 30 - this.v * 9, -9, 9);
      this.v += a0 * dt; this.hook += this.v * dt;
      this.av += (-9.8 / this.rope * Math.sin(this.a) - a0 / this.rope * Math.cos(this.a) * 0.6 - this.av * 0.9) * dt;
      this.a = clamp(this.a + this.av * dt, -0.8, 0.8);
    },
    mark(i) { return clamp(1 - Math.max(0, Math.abs(this.placed[i] - spots[i]) - 0.03) / 0.25, 0, 1); },
    press() {},
    score() { let s = 0; for (let i = 0; i < hand; i++) s += this.mark(i); return s / hand; },
    info() { return { at: this.placed.map(v => Math.round(v * 1000) / 1000) }; },
  };
}

// --- The roofing: four strips of felt up the slope, or four metal sheets side by side -----------------------
// s is the way up the slope from the eave (0) to the ridge (len). Which sheet lies on top is the
// order they were laid in: that is how a roof leaks.
const SHEETS = 4, LAP = 0.12;
function slopeLen(def) { return Math.hypot(def.d / 2 + def.eave, def.rise * (def.d / 2 + def.eave) / (def.d / 2)); }
// Metal sheets stand from the eave to the ridge (Eero, #691): there `s` runs along the eave from the
// left end instead, and the overlap is sideways.
function roofLeaks(sheets, size, len) {
  const order = sheets.map((s, i) => ({ s, i })).sort((a, b) => a.s - b.s), leaks = [];
  if (order[0].s > 0.04) leaks.push({ s: order[0].s / 2, bad: Math.min(0.4, order[0].s * 2), why: 'raysta' });
  for (let k = 1; k < order.length; k++) {
    const lo = order[k - 1], hi = order[k], lap = lo.s + size - hi.s;
    if (lap < 0) leaks.push({ s: hi.s + lap / 2, bad: Math.min(0.5, 0.35 - lap * 2), why: 'rako' });
    else if (hi.i < lo.i) leaks.push({ s: hi.s, bad: 0.3, why: 'jarjestys' });
    else if (lap < LAP - 0.02) leaks.push({ s: hi.s, bad: (LAP - lap) * 2.2, why: 'limitys' });
  }
  const top = Math.max(...sheets) + size;
  if (top < len - 0.1) leaks.push({ s: (top + len) / 2, bad: Math.min(0.5, 0.2 + (len - top) * 2), why: 'harja' });
  return leaks;
}
// Each strip: pull it until its edge is on the green, then swipe the screws in. Then the ridge cap
// is slid along the ridge and screwed down. Last, water is poured on the roof, and the player sees at
// once whether it holds. A big roof needs more metal sheets: four by hand, and the neighbour goes on.
const LAP_AIM = 0.145, LAP_TOL = 0.045, SCREWS = 6, HEAVY = 0.6;   // HEAVY: the strip moves less than the finger, so a few pixels do not decide
const BATTENS = 5, battenAt = (def, k) => slopeLen(def) * (0.02 + 0.235 * k);
const isMetal = (def, pick) => optionOf(def, 'katto', pick, 'kate').kind === 'pelti';
function sheetSize(def, metal) {
  const len = metal ? def.w + 0.5 : slopeLen(def), n = metal ? Math.max(SHEETS, Math.round(len / 1.1)) : SHEETS;
  return { n, len, size: metal ? (len + (n - 1) * LAP_AIM) / n : (len + (n - 1) * (LAP + 0.04) + 0.06) / n };
}
function roofJob(def, pick) {
  const metal = isMetal(def, pick), edge = def.w / 2 + 0.25, { n, len, size } = sheetSize(def, metal);
  // The part of the roof the camera shows: the sheets laid by hand, or the middle of a long strip.
  const span = Math.min(2 * edge, 4.1), cx = metal ? span / 2 - edge : 0, wide = span - 0.3;
  const along = p => metal ? p.x + edge : p.s, across = p => metal ? p.s : p.x;
  const job = {
    kind: 'katto', pick: { slope: true }, metal, edge, cx, span, slope: slopeLen(def), len, size, sheets: [], phase: 'veto', s: 0, held: false, over: false, button: null, events: [], last: '', water: 0, misses: 0, driven: [], cap: 0,
    // across the strip; a metal sheet's screws go into the battens
    screws: metal ? Array.from({ length: BATTENS }, (_, k) => battenAt(def, k) + 0.045) : Array.from({ length: SCREWS }, (_, i) => wide * ((i + 0.5) / SCREWS - 0.5)),
    capScrews: Array.from({ length: SCREWS }, (_, i) => cx + wide * ((i + 0.5) / SCREWS - 0.5)),
    get hint() {
      if (this.phase === 'vesi') return this.water < 1.5 ? 'Kaadetaan vettä katolle. Pitääkö se?' : this.leaks().length ? 'Vettä menee läpi punaisesta kohdasta!' : 'Tiivis! Ei pisaraakaan läpi.';
      if (this.phase === 'harja') return metal ? 'Harjapelti vielä: työnnä se harjaa pitkin paikalleen' : 'Harjahuopa vielä: vedä se harjaa pitkin paikalleen';
      if (this.phase === 'harjaruuvi') return 'Pyyhkäise harjan ruuvit kiinni';
      if (this.phase === 'ruuvi') return 'Pyyhkäise ruuvien yli, niin ne menevät kiinni';
      return this.last || (metal ? (this.sheets.length ? 'Vedä seuraava pelti edellisen päälle, reuna vihreälle' : 'Pelti tulee pystyyn. Vedä ensimmäinen katon vasempaan reunaan') : this.sheets.length ? 'Vedä seuraava alemman päälle, reuna vihreälle' : 'Aloita alhaalta: vedä kaistale räystäälle');
    },
    get meter() {
      if (this.phase === 'harja') return { label: 'Harja', value: this.cap };
      if (this.phase === 'harjaruuvi') return { label: 'Harja', value: this.driven.filter(Boolean).length / SCREWS };
      const label = `${metal ? 'Pelti' : 'Kaistale'} ${Math.min(this.sheets.length + (this.phase === 'veto' ? 1 : 0), SHEETS)}/${SHEETS}`;
      if (this.phase === 'veto') return { label, value: clamp(0.5 + (metal ? 1 : -1) * this.off() / 0.6, 0, 1), band: [0.5 - LAP_TOL / 0.6, 0.5 + LAP_TOL / 0.6] };
      return { label, value: this.phase === 'vesi' ? 1 : this.driven.filter(Boolean).length / this.screws.length };
    },
    want() { const k = this.sheets.length; return k ? this.sheets[k - 1] + size - LAP_AIM : 0; },
    off() { return this.s - this.want(); },
    fits() { return Math.abs(this.off()) <= LAP_TOL; },
    leaks() { return roofLeaks(this.sheets, size, len).map(l => metal ? { x: l.s - edge, bad: l.bad, why: l.why } : l); },
    down(p) { this.held = true; this.p = p; this.from = this.s; this.at = along(p); this.last = ''; if (this.phase.endsWith('ruuvi')) this.swipe(p, p); },
    move(p) {
      if (!this.held) return;
      if (this.phase.endsWith('ruuvi')) this.swipe(this.p, p);
      else if (this.phase === 'harja') {         // it slides only the way it goes on, and stops at the end by itself
        this.cap = clamp(this.cap + Math.max(0, p.x - this.p.x) / (span * 0.75), 0, 1);
        if (this.cap >= 1) { this.phase = 'harjaruuvi'; this.driven = this.capScrews.map(() => false); this.held = false; this.events.push('kaistale'); }
      } else if (this.phase === 'veto' && this.at != null) {
        const was = this.fits(); this.s = clamp(this.from + (along(p) - this.at) * HEAVY, 0, len + 0.3);
        if (this.fits() && !was) this.events.push('kohdalla');
      }
      this.p = p;
    },
    up() {
      const pulled = this.held && this.phase === 'veto' && Math.abs(this.s - this.from) > 0.02; this.held = false; if (!pulled) return;
      if (this.fits()) { this.s = this.want(); this.lay(); return; }
      this.misses++; this.button = 'Kiinnitä silti';
      if (metal) this.last = !this.sheets.length ? 'Ensimmäinen pelti kuuluu katon reunaan asti' : this.off() > 0 ? 'Limitys jää liian pieneksi, vedä lähemmäs' : 'Meni liikaa päällekkäin, vedä kauemmas';
      else this.last = !this.sheets.length ? 'Alin kaistale kuuluu räystäälle asti' : this.off() > 0 ? 'Limitys jää liian pieneksi, vedä alemmas' : 'Meni liikaa päällekkäin, nosta ylemmäs';
    },
    lay() { this.sheets.push(Math.round(this.s * 1000) / 1000); this.driven = this.screws.map(() => false); this.phase = 'ruuvi'; this.button = null; this.last = ''; this.events.push('kaistale'); },
    swipe(p, to) {
      const cap = this.phase === 'harjaruuvi', way = cap ? (q => q.x) : across; let a = way(p), z = way(to);
      if (a > z) [a, z] = [z, a];
      (cap ? this.capScrews : this.screws).forEach((x, i) => { if (!this.driven[i] && x > a - 0.22 && x < z + 0.22) { this.driven[i] = true; this.events.push('ruuvi'); } });
      if (!this.driven.every(Boolean)) return;
      this.held = false;
      if (cap) { this.phase = 'vesi'; this.events.push('vesi'); } else if (this.sheets.length >= SHEETS) this.finish(); else this.hang();
    },
    hang() { this.phase = 'veto'; this.at = null; this.s = this.from = this.want() + 0.42; },   // a new finger takes the next strip
    // The rest of a long roof, evenly up to its far edge; then the ridge.
    finish() {
      const a = this.sheets[SHEETS - 1], b = len - size;
      for (let k = SHEETS; k < n; k++) this.sheets.push(Math.round((a + (b - a) * (k - SHEETS + 1) / (n - SHEETS)) * 1000) / 1000);
      this.phase = 'harja';
    },
    step(dt) {
      if (this.phase !== 'vesi') return;
      const was = this.water; this.water += dt;
      if (was < 1.5 && this.water >= 1.5) this.events.push(this.leaks().length ? 'vuotaa' : 'tiivis');
      if (this.water > 3.2) this.over = true;
    },
    press() { if (this.phase === 'veto' && this.button) this.lay(); },
    score() { return clamp(1 - this.misses * 0.04 - this.leaks().reduce((a, l) => a + l.bad, 0), 0, 1); },
    info() { return { sheets: this.sheets.slice(), leaks: this.leaks() }; },
  };
  job.hang(); return job;
}

// Plastic that is left out needs no taping.
const needsJob = (def, id, pick) => id !== 'hoyry' || optionOf(def, id, pick, 'puoli').kind !== 'ei';
function makeJob(b) {
  const id = BUILDINGS[b.id].stages[b.at], def = BUILDINGS[b.id], pick = b.stages[id].pick;
  const rnd = seeded(b.at * 977 + (b.seed || 1) * 131 + 7);
  for (let i = 0; i < 4; i++) rnd();
  const kind = id === 'perustus' && isFooting(def, pick) ? 'antura' : stageDef(def, id).job;
  return { maa: groundJob, valu: pourJob, naulaus: nailJob, nosturi: craneJob, katto: roofJob,
    antura: footingJob, routa: boardJob, kerrokset: layerJob, villa: woolJob, teippi: tapeJob, puhallus: blowJob, laudat: claddingJob }[kind](def, pick, rnd, b);
}

// The same `info` a job gives, for work the repair crew did: everything in its place.
function goodInfo(b, stage) {
  const def = BUILDINGS[b.id], pick = b.stages[stage].pick;
  if (stage === 'perustus' && !isFooting(def, pick)) return { fill: pillarSpots(def, pick).map(() => 1) };
  if (stage === 'ristikot') return { at: spacedSpots(def.w, optionOf(def, 'ristikot', pick, 'vali').size) };
  if (stage === 'katto') { const { n, size, len } = sheetSize(def, isMetal(def, pick)), step = isMetal(def, pick) ? (len - size) / (n - 1) : size - LAP_AIM; return { sheets: Array.from({ length: n }, (_, i) => i * step), leaks: [] }; }
  return null;
}
