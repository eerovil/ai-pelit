// Places on an endlessly deep sheet of paper. The same file runs on the phone and in the rooms
// Worker (rooms/paperi.js), so both agree on what a stroke is.
//
// The paper lies in a square that is cut in four, again and again. A cell is one of those squares:
// its level `l` (how many cuts deep) and its column and row there, `x` and `y`, whole numbers as
// BigInt, so they never run out of precision. Its path is the same thing as text, one digit 0-3 per
// cut: every cell inside it has a path that begins with its own.
//
// A stroke lives in one cell, its home: the smallest one at least as large as the stroke, around its
// middle. So it reaches out of its home by half a cell at most. Its points and width are whole
// numbers, UNIT to the home's side.
//
// What lies on top: `z` is the level the stroke was drawn at (one more for each doubling of the
// zoom), and `y` its layer, z..z+RAISE. Strokes are drawn in the order of layer, then arrival. So
// one drawn more than RAISE doublings deeper is always on top of it, whichever came first.
'use strict';
globalThis.Geo = (() => {
  const UNIT = 8192;
  const WIDE = 181 / 256; // the paper's width when its height is 1, an A4; a whole cell edge from level 8 on
  const DEEP = 2000; // the deepest level drawn at, about 10^600 times
  const SEE = 8; // strokes whose home is this much deeper than the view are 2-4 px, the smallest shown
  const RAISE = 3;
  const COLOURS = 12;
  const POINTS = 400;
  const SCALE = 512; // a cell of the view's own level is 512-1024 CSS px wide

  const pow = (n) => 2 ** n;

  function path(l, x, y) {
    if (!l) return '';
    const a = x.toString(2).padStart(l, '0'), b = y.toString(2).padStart(l, '0');
    let out = '';
    for (let i = 0; i < l; i++) out += (b[i] === '1' ? 2 : 0) + (a[i] === '1' ? 1 : 0);
    return out;
  }
  function cell(p) {
    if (!p) return { l: 0, x: 0n, y: 0n };
    let a = '0b', b = '0b';
    for (const d of p) { a += d & 1; b += d >> 1; }
    return { l: p.length, x: BigInt(a), y: BigInt(b) };
  }
  // big / 2^bits as an ordinary number, for a big too large for one.
  function ratio(big, bits) {
    return bits <= 60 ? Number(big) / pow(bits) : Number(big >> BigInt(bits - 60)) / pow(60);
  }

  // The cells to look in at level `l` for a view of the cells `offs` ([dx, dy]) around the cell `at`.
  function cellsFor(at, offs, l) {
    const { l: v, x, y } = cell(at), size = 1n << BigInt(v), out = [];
    const inside = offs.map(([dx, dy]) => [x + BigInt(dx), y + BigInt(dy)])
      .filter(([a, b]) => a >= 0n && b >= 0n && a < size && b < size);
    if (l >= v) return inside.map(([a, b]) => path(v, a, b));
    if (!inside.length) return out;
    // Larger strokes: every cell the view touches, and their neighbours.
    const k = BigInt(v - l), top = (1n << BigInt(l)) - 1n;
    const least = (i) => inside.reduce((m, c) => (c[i] < m ? c[i] : m), inside[0][i]);
    const most = (i) => inside.reduce((m, c) => (c[i] > m ? c[i] : m), inside[0][i]);
    for (let b = (least(1) >> k) - 1n; b <= (most(1) >> k) + 1n; b++) {
      for (let a = (least(0) >> k) - 1n; a <= (most(0) >> k) + 1n; a++) {
        if (a >= 0n && b >= 0n && a <= top && b <= top) out.push(path(l, a, b));
      }
    }
    return out;
  }

  // Points [x, y, x, y…] as steps from the one before, which are shorter to send and store.
  const pack = (pts) => pts.map((n, i) => (i < 2 ? n : n - pts[i - 2]));
  function unpack(d) {
    const out = d.slice();
    for (let i = 2; i < out.length; i++) out[i] += out[i - 2];
    return out;
  }

  const whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
  const isPath = (p) => typeof p === 'string' && p.length <= DEEP + 10 && /^[0-3]*$/.test(p);
  const isKey = (k) => typeof k === 'string' && /^[a-z0-9]{12}$/.test(k);
  // Whether a stroke from the network is one the game could have made. The limits on z keep a
  // changed page from putting a huge stroke on top of everything by calling it a tiny one.
  function valid(s) {
    if (!s || !isKey(s.k) || !isPath(s.p) || !whole(s.z, 0, DEEP) || !whole(s.y, s.z, s.z + RAISE)) return false;
    if (s.p.length < s.z - 3 || s.p.length > s.z + 10) return false;
    if (!whole(s.c, 0, COLOURS - 1) || !whole(s.w, 1, 2 * UNIT)) return false;
    if (!Array.isArray(s.d) || s.d.length < 2 || s.d.length > 2 * POINTS || s.d.length % 2) return false;
    return s.d.every(Number.isInteger) && unpack(s.d).every((n) => n >= -UNIT && n <= 2 * UNIT);
  }

  // A glint marks where something was drawn deep: the cell its drawer was looking at. '' = none.
  const glint = (p, z) => (Math.min(p.length, z) > RAISE ? p.slice(0, Math.min(p.length, z)) : '');

  // The cell at the middle of a stroke, 4 levels inside its home, for a glint to point at.
  function middle(p, d) {
    const pts = unpack(d), mid = [0, 1].map((i) => {
      const all = pts.filter((_, n) => n % 2 === i);
      return Math.max(0, Math.min(15, Math.floor((Math.min(...all) + Math.max(...all)) / 2 / UNIT * 16)));
    });
    for (let b = 8; b; b >>= 1) p += (mid[1] & b ? 2 : 0) + (mid[0] & b ? 1 : 0);
    return p;
  }

  // ---- The view: the point at the middle of the screen is `fx, fy` (0..1) inside the cell
  // `l, x, y`, and that cell is `s` px wide.
  const view = (s) => settle({ l: 0, x: 0n, y: 0n, fx: WIDE / 2, fy: 0.5, s });

  function settle(v) {
    carry(v);
    while (v.s >= 2 * SCALE && v.l < DEEP) {
      const a = v.fx >= 0.5, b = v.fy >= 0.5;
      v.l++; v.s /= 2;
      v.x = 2n * v.x + (a ? 1n : 0n); v.y = 2n * v.y + (b ? 1n : 0n);
      v.fx = 2 * v.fx - (a ? 1 : 0); v.fy = 2 * v.fy - (b ? 1 : 0);
    }
    if (v.s >= 2 * SCALE) v.s = 2 * SCALE - 1;
    while (v.s < SCALE && v.l > 0) {
      v.l--; v.s *= 2;
      v.fx = (v.fx + Number(v.x & 1n)) / 2; v.fy = (v.fy + Number(v.y & 1n)) / 2;
      v.x >>= 1n; v.y >>= 1n;
    }
    // The middle of the screen stays on the paper.
    const last = 1 - 2 ** -40, size = 1n << BigInt(v.l);
    if (v.x < 0n) { v.x = 0n; v.fx = 0; }
    if (v.y < 0n) { v.y = 0n; v.fy = 0; }
    if (v.y >= size) { v.y = size - 1n; v.fy = last; }
    if (v.l >= 8) {
      const edge = (181n << BigInt(v.l)) >> 8n;
      if (v.x >= edge) { v.x = edge - 1n; v.fx = last; }
    } else {
      const at = Math.min((Number(v.x) + v.fx) / pow(v.l), WIDE * last) * pow(v.l);
      v.x = BigInt(Math.floor(at)); v.fx = at - Math.floor(at);
    }
    return v;
  }
  function carry(v) {
    const a = Math.floor(v.fx), b = Math.floor(v.fy);
    v.x += BigInt(a); v.y += BigInt(b);
    v.fx -= a; v.fy -= b;
  }
  function pan(v, dx, dy) { // the paper moves by dx, dy px
    v.fx -= dx / v.s; v.fy -= dy / v.s;
    return settle(v);
  }
  // Zooms by `f` keeping still what is at px, py from the middle of the screen.
  function zoom(v, f, px, py, least) {
    if (!v.l) f = Math.max(f, least / v.s);
    v.fx += px / v.s - px / (v.s * f); v.fy += py / v.s - py / (v.s * f);
    v.s *= f;
    settle(v);
    if (!v.l && v.s < least) v.s = least;
    return v;
  }
  // Where a cell's corner is, in px from the middle of the screen, and how wide the cell is.
  // Good while the cell is at most about 2^40 px wide; past that use within().
  function place(v, c) {
    const d = c.l - v.l;
    if (d >= 0) {
      const n = BigInt(d);
      return { x: (ratio(c.x - (v.x << n), d) - v.fx) * v.s, y: (ratio(c.y - (v.y << n), d) - v.fy) * v.s, w: d > 1000 ? 0 : v.s / pow(d) };
    }
    const n = BigInt(-d);
    return { x: (Number((c.x << n) - v.x) - v.fx) * v.s, y: (Number((c.y << n) - v.y) - v.fy) * v.s, w: v.s * pow(-d) };
  }
  // The middle of the screen inside a cell far larger than the screen, in the cell's own width.
  function within(v, c) {
    const d = v.l - c.l, n = BigInt(d);
    return [ratio(v.x - (c.x << n), d), ratio(v.y - (c.y << n), d)];
  }
  // The paper's edges, in px from the middle of the screen, never further than `far`.
  function edges(v, far) {
    const near = (n) => Math.max(-far, Math.min(far, n)), size = 1n << BigInt(v.l);
    const right = v.l >= 8 ? Number(((181n << BigInt(v.l)) >> 8n) - v.x) : WIDE * pow(v.l) - Number(v.x);
    return [near(-(Number(v.x) + v.fx) * v.s), near(-(Number(v.y) + v.fy) * v.s),
      near((right - v.fx) * v.s), near((Number(size - v.y) - v.fy) * v.s)];
  }

  // A finished stroke's home and numbers, from points given in the widths of the cell `from`
  // (measured from its corner) and a width in the same measure.
  function home(from, pts, wide) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
    }
    const size = Math.max(x1 - x0, y1 - y0) + wide;
    const l = Math.max(0, from.l + Math.max(-3, Math.min(10, Math.floor(-Math.log2(size)))));
    const d = l - from.l, top = (1n << BigInt(l)) - 1n;
    const fit = (n) => (n < 0n ? 0n : n > top ? top : n);
    let hx, hy, sx, sy; // the home, and its corner seen from `from`
    if (d >= 0) {
      const n = BigInt(d);
      hx = fit((from.x << n) + BigInt(Math.floor((x0 + x1) / 2 * pow(d))));
      hy = fit((from.y << n) + BigInt(Math.floor((y0 + y1) / 2 * pow(d))));
      sx = Number(hx - (from.x << n)) / pow(d); sy = Number(hy - (from.y << n)) / pow(d);
    } else {
      const n = BigInt(-d);
      hx = fit((from.x + BigInt(Math.floor((x0 + x1) / 2))) >> n);
      hy = fit((from.y + BigInt(Math.floor((y0 + y1) / 2))) >> n);
      sx = Number((hx << n) - from.x); sy = Number((hy << n) - from.y);
    }
    const k = pow(d) * UNIT, out = [];
    for (let i = 0; i < pts.length; i += 2) {
      const a = Math.round((pts[i] - sx) * k), b = Math.round((pts[i + 1] - sy) * k), n = out.length;
      if (n && out[n - 2] === a && out[n - 1] === b) continue;
      out.push(a, b);
    }
    return { p: path(l, hx, hy), w: Math.max(1, Math.round(wide * k)), pts: out };
  }

  // How far a point is from a line through `pts`, squared.
  function away(pts, x, y) {
    let best = Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const ax = pts[i], ay = pts[i + 1], j = Math.min(i + 2, pts.length - 2);
      const dx = pts[j] - ax, dy = pts[j + 1] - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      best = Math.min(best, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
    }
    return best;
  }

  return { UNIT, WIDE, DEEP, SEE, RAISE, COLOURS, POINTS, SCALE, path, cell, cellsFor, pack, unpack, isPath, isKey,
    valid, glint, middle, view, settle, pan, zoom, place, within, edges, home, away };
})();
