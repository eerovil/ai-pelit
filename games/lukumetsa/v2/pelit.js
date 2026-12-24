// Lukumetsä: the six ways to practise. Each is start(box, task, round, api) and returns { step(dt) }
// or nothing. api: miss() notes a mistake, done(ok) ends the task, sound(name), good() the success blip, after(ms, fn).
var Pelit = (function () {
  'use strict';
  var H = Kuvat.html, same = Tehtavat.same;
  function el(parent, cls, inner, tag) {
    var e = document.createElement(tag || 'div');
    if (cls) e.className = cls;
    if (inner !== undefined) e.innerHTML = inner;
    parent.appendChild(e);
    return e;
  }
  function button(parent, text, fn, cls) {
    var b = el(parent, cls || '', H(text), 'button');
    b.type = 'button';
    b.addEventListener('click', function () { fn(b); });
    return b;
  }
  function shake(e) { e.classList.remove('tarisee'); void e.offsetWidth; e.classList.add('tarisee'); }

  // Mörköportti: a monster walks to the gate with a sum; the right cone turns it into a butterfly.
  var WALK = 26;   // seconds to the gate at pace 1
  function monsters(box, t, R, api) {
    var scene = el(box, 'nayttamo'), ctl = el(box, 'ohjaimet valinnat'), S = { at: 0, over: false };
    [4, 26, 52, 80].forEach(function (x) { el(scene, 'puu', Kuvat.TREE).style.left = x + '%'; });
    el(scene, 'portti', Kuvat.GATE);
    var m = el(scene, 'morko keinuu', Kuvat.monster(R.n));
    el(scene, 'kyltti' + (t.q.length > 15 ? ' pitka' : ''), H(t.q));
    function place() { m.style.left = 92 - 66 * S.at + '%'; }
    function end(ok) {
      S.over = true;
      if (!ok) { api.miss(); api.sound('virhe'); return api.after(350, function () { api.done(false); }); }
      var c = el(scene, 'kapy', '🌰');
      c.style.cssText = 'left:60px;bottom:26%;transition:left .3s linear,bottom .3s';
      void c.offsetWidth;
      c.style.left = m.style.left; c.style.bottom = '20%';
      api.sound('suhahdus');
      api.after(300, function () {
        c.remove(); m.classList.add('pois'); api.good();
        var b = el(scene, 'perhonen', '🦋');
        b.style.cssText = 'left:' + m.style.left + ';bottom:24%;transition:all .7s ease-out';
        void b.offsetWidth; b.style.bottom = '80%'; b.style.opacity = 0;
      });
      api.after(950, function () { api.done(true); });
    }
    t.o.forEach(function (o, i) { button(ctl, o.t, function () { if (!S.over) end(i === t.r); }); });
    place();
    S.step = function (dt) {
      if (S.over) return;
      S.at = Math.min(1, S.at + dt / (WALK * R.pace)); place();
      if (S.at >= 1) end(false);
    };
    return S;
  }

  // Sammakkohyppy: slide the leaf along the number line, then jump.
  function frog(box, t, R, api) {
    var scene = el(box, 'nayttamo vesi'), ctl = el(box, 'ohjaimet'), span = t.max - t.min, S = { v: t.min + span / 2, over: false }, held = null;
    var ask = /^[\d\s,/−]+$/.test(t.q) ? 'Hyppää lukuun ' + t.q : t.q;
    el(scene, 'kyltti' + (ask.length > 13 ? ' pitka' : ''), H(ask));
    var line = el(scene, 'suora'), count = Math.round(span / t.step);
    function pos(v) { return (v - t.min) / span * 100 + '%'; }
    for (var i = 0; i <= count; i++) {
      var v = t.min + i * t.step, big = t.labels.some(function (q) { return same(q, v); });
      el(line, big ? 'iso' : '', '', 'i').style.left = pos(v);
    }
    t.labels.forEach(function (q) { el(line, q === t.min ? 'reuna0' : q === t.max ? 'reuna1' : '', Tehtavat.n(q), 'span').style.left = pos(q); });
    var leaf = el(line, 'lehti'), me = el(line, 'sammakko', Kuvat.FROG);
    me.style.left = '0%';
    function place() { leaf.style.left = pos(S.v); }
    function move(e) {
      var b = line.getBoundingClientRect(), v = t.min + Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * span;
      S.v = t.snap ? t.min + Math.round((v - t.min) / t.step) * t.step : v; place();
    }
    scene.addEventListener('pointerdown', function (e) { if (S.over || held !== null) return; held = e.pointerId; try { scene.setPointerCapture(held); } catch (err) { /* gone already */ } move(e); });
    scene.addEventListener('pointermove', function (e) { if (e.pointerId === held && !S.over) move(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { scene.addEventListener(n, function (e) { if (e.pointerId === held) held = null; }); });
    button(ctl, 'Hyppää!', function (b) {
      if (S.over) return;
      S.over = true; b.disabled = true;
      var ok = Math.abs(S.v - t.v) < t.tol, to = pos(S.v);
      if (!ok) api.miss();
      api.sound('boing');
      if (me.animate) me.animate([{ left: '0%', bottom: '14px' }, { bottom: '110px', offset: 0.5 }, { left: to, bottom: '14px' }], { duration: 650, easing: 'ease-in-out' });
      me.style.left = to;
      api.after(650, function () {
        if (ok) { api.good(); el(line, 'oikea', '🌼').style.left = pos(t.v); leaf.style.display = 'none'; }
        else { api.sound('loiskis'); leaf.style.display = 'none'; me.style.bottom = '-34px'; me.style.opacity = 0.5; el(line, 'oikea', '🌼').style.left = pos(t.v); }
      });
      api.after(ok ? 1350 : 1500, function () { api.done(ok); });
    });
    place();
    return S;
  }

  // Lukupata: choose the numbers that make the target. Any right set will do.
  function pot(box, t, R, api) {
    var scene = el(box, 'nayttamo pata'), ctl = el(box, 'ohjaimet'), S = { on: [], over: false };
    var sum = el(scene, 'laskelma');
    el(scene, '', Kuvat.cauldron(Tehtavat.n(t.target)));
    var grid = el(ctl, 'laatat'), tiles = t.tiles.map(function (q, i) {
      return button(grid, q.t, function (b) {
        if (S.over) return;
        var at = S.on.indexOf(i);
        if (at < 0) S.on.push(i); else S.on.splice(at, 1);
        b.classList.toggle('valittu', at < 0); api.sound('naksu'); show();
      });
    });
    var cook = button(ctl, 'Keitä!', function () {
      if (S.over) return;
      S.over = true;
      var got = S.on.reduce(function (a, i) { return t.op === '+' ? a + t.tiles[i].v : a * t.tiles[i].v; }, t.op === '+' ? 0 : 1), ok = same(got, t.target);
      sum.innerHTML += ' = ' + Tehtavat.n(got);
      if (!ok) api.miss();
      if (ok) api.good(); else api.sound('virhe');
      if (!ok) shake(scene);
      api.after(ok ? 900 : 1100, function () { api.done(ok); });
    });
    function show() {
      sum.innerHTML = S.on.length ? S.on.map(function (i, k) { var q = t.tiles[i]; return H(q.v < 0 && k ? '(' + q.t + ')' : q.t); }).join(' ' + t.op + ' ') : H(t.q);
      cook.disabled = S.on.length < 2;
    }
    show(); S.tiles = tiles;
    return S;
  }

  // Vaaka: a wrong weight tips the scale the way it really would, and one may try again.
  function scale(box, t, R, api) {
    var scene = el(box, 'nayttamo vaaka'), ctl = el(box, 'ohjaimet valinnat'), S = { over: false, tries: 0 };
    var msg = el(scene, 'viesti', 'Mikä luku sopii ruutuun?');
    el(scene, 'jalka');
    var beam = el(scene, 'varsi'), l = el(scene, 'kuppi v'), r = el(scene, 'kuppi o');
    function show(o) {
      var put = function (s) { return '<div>' + H(s).replace(/□/g, '<em>' + (o ? H(o.t) : '□') + '</em>') + '</div>'; };
      l.innerHTML = put(t.l); r.innerHTML = put(t.r);
      var d = o ? t.L[0] * o.v + t.L[1] - t.R[0] * o.v - t.R[1] : 0, tip = same(d, 0) ? 0 : d > 0 ? 1 : -1;
      beam.style.transform = 'rotate(' + -7 * tip + 'deg)';
      l.style.transform = 'translateY(' + 16 * tip + 'px)'; r.style.transform = 'translateY(' + -16 * tip + 'px)';
      return tip;
    }
    show(null);
    t.o.forEach(function (o) {
      button(ctl, o.t, function (b) {
        if (S.over || b.disabled) return;
        var tip = show(o);
        if (!tip) { S.over = true; msg.textContent = 'Tasan!'; api.good(); return api.after(1100, function () { api.done(true); }); }
        S.tries++; b.disabled = true; api.miss(); api.sound('tomahdys');
        msg.textContent = tip > 0 ? 'Vasen puoli painaa enemmän.' : 'Oikea puoli painaa enemmän.';
        if (S.tries > 1) { S.over = true; api.after(1100, function () { api.done(false); }); }
      });
    });
    return S;
  }

  // Parit: ten-pairs and their relatives. Eight numbers, four pairs.
  function pairs(box, t, R, api) {
    var scene = el(box, 'nayttamo parit'), S = { over: false, left: 4 }, first = null;
    var msg = el(scene, 'viesti', H(t.q)), grid = el(scene, 'ruudukko');
    var fit = function (a, b) { return t.target === null ? same(a.v, b.v) : same(a.v + b.v, t.target); };
    t.tiles.forEach(function (q) {
      var b = button(grid, q.t, function () {
        if (S.over || b.disabled) return;
        if (!first) { first = { q: q, b: b }; b.classList.add('valittu'); return api.sound('naksu'); }
        var f = first; first = null; f.b.classList.remove('valittu');
        if (f.b === b) return;
        var said = function (x) { return x.v < 0 ? '(' + x.t + ')' : x.t; };
        if (fit(f.q, q)) {
          [f.b, b].forEach(function (e) { e.disabled = true; e.classList.add('loytyi'); });
          msg.innerHTML = H(t.target === null ? f.q.t + ' = ' + q.t : f.q.t + ' + ' + said(q) + ' = ' + Tehtavat.n(t.target));
          api.good();
          if (!--S.left) { S.over = true; api.after(900, function () { api.done(true); }); }
        } else {
          api.miss(); api.sound('virhe'); shake(f.b); shake(b);
          // 1/3 + 3/4 has no short decimal: say only that it is not the pair.
          var sum = Math.round((f.q.v + q.v) * 1e6) / 1e6, neat = same(sum * 100, Math.round(sum * 100));
          msg.innerHTML = H(t.target === null ? f.q.t + ' ja ' + q.t + ' eivät ole yhtä suuret' : f.q.t + ' + ' + said(q) + (neat ? ' = ' + Tehtavat.n(sum) + ', ei ' : ' ei ole ') + Tehtavat.n(t.target));
        }
      });
    });
    return S;
  }

  // Allekkain: one digit at a time, with the carrying and borrowing shown as it happens.
  function columns(box, t, R, api) {
    var scene = el(box, 'nayttamo vihko'), pad = el(box, 'ohjaimet numerot'), steps = Tehtavat.steps(t), S = { at: 0, over: false, steps: steps, tries: 0 };
    var div = t.op === ':', a = String(t.a), b = String(t.b), W = div ? a.length : Math.max(a.length, b.length, steps.length), grid = el(scene, 'sarakkeet'), msg = el(scene, 'viesti');
    grid.style.gridTemplateColumns = 'repeat(' + (W + (div ? 3 : 1)) + ', 40px)';
    var answer = {}, over = {}, topRow = {}, work = [], comma = t.d ? (div ? W - t.d - 1 : t.d) : -1;
    function cell(text, cls) { return el(grid, cls || '', text === undefined ? '' : text, 'span'); }
    function mark(c) { return c === comma ? 'pilkku' : ''; }
    if (div) {
      grid.classList.add('jako');
      cell();
      for (var i = 0; i < W; i++) { answer[i] = cell('', mark(i)); }
      cell(); cell(); cell('', 'tyhja');
      var line = cell('', 'viiva'); line.style.gridColumn = '2 / span ' + W; cell('', 'tyhja'); cell('', 'tyhja'); cell();
      for (i = 0; i < W; i++) cell(a[i], mark(i));
      cell(':'); cell(b);
      // Room for the subtractions under the number, kept from the start so that nothing jumps.
      steps.forEach(function (s) {
        if (s.x) for (var k = 0; k < 2; k++) { var r = []; for (var c = 0; c < W + 3; c++) r.push(cell('', 'lasku')); work.push(r); }
      });
    } else {
      var row = function (s, op, keep) {
        cell(op);
        for (var c = W - 1; c >= 0; c--) { var x = cell(s[s.length - 1 - c], s[s.length - 1 - c] !== undefined && keep !== 0 ? mark(c) : ''); if (!op) topRow[c] = x; }
      };
      cell('', 'muisti');
      for (var c = W - 1; c >= 0; c--) over[c] = cell('', 'muisti');
      row(a, ''); row(b, t.op, t.op === '·' ? 0 : 1);
      cell('', 'viiva').style.gridColumn = '1 / -1';
      cell('');
      for (c = W - 1; c >= 0; c--) answer[c] = cell('', mark(c));
    }
    steps.forEach(function (s) { answer[s.c].classList.add('vastaus'); });
    // Digits into a row of the subtractions, the last one in column c (0 is the number's first digit).
    function put(r, text, c) { text = String(text); for (var k = 0; k < text.length; k++) r[c + 2 - text.length + k].textContent = text[k]; }
    // One step of a long division: the product under the number, what is left under that, and the
    // next digit brought down beside it. A step of zero only brings the next digit down.
    function subtract(s) {
      var y = String(s.x * t.b), next = steps[S.at];
      if (s.x) {
        var r = work[S.row], from = s.c + 2 - String(s.now).length;
        put(r, y, s.c); r[from - 1].textContent = '−';
        for (var k = from; k <= s.c + 1; k++) r[k].classList.add('alle');
        S.row += 2;
        put(work[S.row - 1], s.now - y, s.c);
      }
      if (next && S.row) put(work[S.row - 1], a[next.c], next.c);
    }
    S.row = 0;
    function show() {
      var s = steps[S.at];
      steps.forEach(function (q, k) { answer[q.c].classList.toggle('kohta', k === S.at); });
      if (!s) return;
      if (s.top) Object.keys(s.top).forEach(function (c) { topRow[c].classList.add('yli'); over[c].textContent = s.top[c]; });
      var q = t.op === '−' ? (s.top ? 'Lainattiin kymmenen. ' : '') : '';
      msg.innerHTML = div ? 'Montako kertaa ' + t.b + ' menee lukuun ' + s.now + '?' : q + (S.at ? 'Mikä numero tulee seuraavaksi?' : 'Aloita oikealta, viimeisistä numeroista.');
    }
    function write(ok) {
      var s = steps[S.at];
      answer[s.c].textContent = s.x;
      if (s.carry) over[s.carry[0]].textContent = s.carry[1];
      S.at++; S.tries = 0; show();
      if (div) subtract(s);
      if (!ok || div || s.carry) msg.innerHTML = (ok ? '' : 'Oikein on ' + s.x + '. ') + s.say + (div && steps[S.at] ? ' Montako kertaa ' + t.b + ' menee lukuun ' + steps[S.at].now + '?' : '');
      if (S.at === steps.length) { S.over = true; api.good(); api.after(div ? 2300 : 1500, function () { api.done(true); }); }
    }
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach(function (d) {
      button(pad, d, function () {
        if (S.over) return;
        if (d === steps[S.at].x) { api.sound('naksu'); return write(true); }
        api.miss(); api.sound('virhe'); shake(answer[steps[S.at].c]);
        if (++S.tries > 1) write(false);
        else msg.innerHTML = 'Ei aivan. ' + (div ? 'Kokeile kertotaulua: ' + t.b + ' · ' + d + ' = ' + t.b * d + ', luku on ' + steps[S.at].now + '.' : t.op === '·' ? 'Kerro numerolla ' + t.b + ' ja lisää muistinumero.' : t.op === '+' ? 'Laske sarake ja lisää muistinumero.' : 'Vähennä alempi numero ylemmästä.');
      });
    });
    show();
    return S;
  }
  return { m: monsters, s: frog, p: pot, v: scale, k: pairs, a: columns };
})();
