// Pukin reki: the puzzle itself, with nothing about the screen. A level is a picture of one full
// sleigh, a letter for each present ('.' is not part of the sleigh), and the kinds of some of them.
// Any other way to fill the sleigh that keeps the rules is as good.
var Logiikka = (function () {
  'use strict';
  function normal(cells) {
    var mx = Math.min.apply(null, cells.map(function (c) { return c[0]; })), my = Math.min.apply(null, cells.map(function (c) { return c[1]; }));
    return cells.map(function (c) { return [c[0] - mx, c[1] - my]; }).sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
  }
  function turned(cells) { return normal(cells.map(function (c) { return [-c[1], c[0]]; })); }
  // The different ways round, from the given one on (1, 2 or 4 of them).
  function turns(cells) {
    var out = [normal(cells)], seen = [String(out[0])];
    for (var i = 0; i < 3; i++) {
      var next = turned(out[out.length - 1]);
      if (seen.indexOf(String(next)) >= 0) break;
      out.push(next); seen.push(String(next));
    }
    return out;
  }

  function level(rows, kinds) {
    var h = rows.length, w = rows[0].length, open = [], by = {}, names = [];
    rows.forEach(function (row, y) {
      for (var x = 0; x < w; x++) {
        var c = row[x];
        open.push(c !== '.');
        if (c === '.') continue;
        if (!by[c]) { by[c] = []; names.push(c); }
        by[c].push([x, y]);
      }
    });
    names.sort();
    var L = { w: w, h: h, open: open, answer: [] };
    L.pieces = names.map(function (c, i) {
      var all = turns(by[c]), k = all.length;
      // Shown the wrong way round to begin with, always the same way.
      var first = (i * 3 + 1) % k, ways = all.slice(first).concat(all.slice(0, first));
      L.answer.push({ r: (k - first) % k, x: Math.min.apply(null, by[c].map(function (q) { return q[0]; })), y: Math.min.apply(null, by[c].map(function (q) { return q[1]; })) });
      return { ways: ways, kind: (kinds || {})[c] || '' };
    });
    return L;
  }
  function cellsOf(L, i, p) { return L.pieces[i].ways[p.r].map(function (c) { return [c[0] + p.x, c[1] + p.y]; }); }
  // Which present is in each square; null when one is outside the sleigh or on another.
  function board(L, places) {
    var at = L.open.map(function (o) { return o ? -1 : -2; });
    for (var i = 0; i < places.length; i++) {
      if (!places[i]) continue;
      var cells = cellsOf(L, i, places[i]);
      for (var j = 0; j < cells.length; j++) {
        var x = cells[j][0], y = cells[j][1];
        if (x < 0 || y < 0 || x >= L.w || y >= L.h || at[y * L.w + x] !== -1) return null;
        at[y * L.w + x] = i;
      }
    }
    return at;
  }
  // The rules broken now: [{ rule, piece }].
  function broken(L, places, at) {
    var out = [];
    at = at || board(L, places);
    L.pieces.forEach(function (p, i) {
      if (!places[i] || !p.kind) return;
      var cells = cellsOf(L, i, places[i]);
      if (p.kind === 'lasi' && cells.some(function (c) { var up = c[1] ? at[(c[1] - 1) * L.w + c[0]] : -2; return up >= 0 && up !== i; })) out.push({ rule: 'lasi', piece: i });
      if (p.kind === 'raskas' && !cells.some(function (c) { return c[1] === L.h - 1; })) out.push({ rule: 'raskas', piece: i });
      if (p.kind === 'koira' && cells.some(function (c) {
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function (d) {
          var x = c[0] + d[0], y = c[1] + d[1], o = x < 0 || y < 0 || x >= L.w || y >= L.h ? -2 : at[y * L.w + x];
          return o >= 0 && L.pieces[o].kind === 'kinkku';
        });
      })) out.push({ rule: 'koira', piece: i });
    });
    return out;
  }
  function done(L, places) {
    var at = board(L, places);
    return !!at && at.indexOf(-1) < 0 && !broken(L, places, at).length;
  }

  // Fill the rest around the presents already in place. Stops after `most` answers or `limit`
  // steps: { answers, steps, first, gaveUp }.
  function solve(L, places, most, limit) {
    var now = L.pieces.map(function (_, i) { return places && places[i] || null; }), at = board(L, now);
    var res = { answers: 0, steps: 0, first: null, gaveUp: false }, W = L.w;
    if (!at || broken(L, now, at).length) return res;
    var small = Math.min.apply(null, L.pieces.map(function (p) { return p.ways[0].length; }));
    function pockets() {          // a hole smaller than the smallest present can never be filled
      var seen = at.map(function (v) { return v !== -1; });
      for (var s = 0; s < at.length; s++) {
        if (seen[s]) continue;
        var stack = [s], n = 0; seen[s] = true;
        while (stack.length) {
          var c = stack.pop(), x = c % W; n++;
          if (x && !seen[c - 1]) { seen[c - 1] = true; stack.push(c - 1); }
          if (x < W - 1 && !seen[c + 1]) { seen[c + 1] = true; stack.push(c + 1); }
          if (c >= W && !seen[c - W]) { seen[c - W] = true; stack.push(c - W); }
          if (c + W < at.length && !seen[c + W]) { seen[c + W] = true; stack.push(c + W); }
        }
        if (n < small) return true;
      }
      return false;
    }
    (function step() {
      var hole = at.indexOf(-1);
      if (hole < 0) { res.answers++; if (!res.first) res.first = now.slice(); return; }
      var hx = hole % W, hy = (hole - hx) / W;
      for (var i = 0; i < now.length; i++) {
        if (now[i]) continue;
        for (var r = 0; r < L.pieces[i].ways.length; r++) {
          var cells = L.pieces[i].ways[r], x0 = hx - cells[0][0], ok = true, j;
          for (j = 0; ok && j < cells.length; j++) {
            var x = x0 + cells[j][0], y = hy + cells[j][1];
            ok = x >= 0 && x < W && y < L.h && at[y * W + x] === -1;
          }
          if (!ok) continue;
          if (++res.steps > limit) { res.gaveUp = true; return; }
          now[i] = { r: r, x: x0, y: hy };
          cells.forEach(function (c) { at[(hy + c[1]) * W + x0 + c[0]] = i; });
          if (!broken(L, now, at).length && !pockets()) step();
          cells.forEach(function (c) { at[(hy + c[1]) * W + x0 + c[0]] = -1; });
          now[i] = null;
          if (res.answers >= most || res.gaveUp) return;
        }
      }
    })();
    return res;
  }
  return { level: level, cellsOf: cellsOf, board: board, broken: broken, done: done, solve: solve, turns: turns };
})();
