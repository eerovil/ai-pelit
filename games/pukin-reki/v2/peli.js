// Pukin reki: the screens, the touches, the hint, the saves. No clock: nothing is lost by thinking,
// and the page draws only when something happens.
var Peli = (function () {
  'use strict';
  var TAP = 14;          // a finger that moves less than this many px taps, and turns the present
  var SNAP = 0.8;        // a present let go this many squares from a place it fits goes there
  var ROUND_KEY = 'ai-pelit:pukin-reki:kierros', SAVE_KEY = 'ai-pelit:pukin-reki:tallenne';
  var RULES = {
    lasi: ['ei mitään päälle', 'Lasin päällä ei saa olla mitään.'],
    raskas: ['pohjalle', 'Painavan paketin pitää koskea reen pohjaa.'],
    koira: ['ei kinkun viereen', 'Koira ei saa olla kinkun vieressä!']
  };
  var LEVELS = [];
  TASOT.forEach(function (part, p) { part.levels.forEach(function (v, i) { LEVELS.push({ part: p, nr: i + 1, rows: v.rows, kinds: v.kinds }); }); });
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('kuva'), S = null, L = null, save = null, G = null, held = null, leaving = 0;

  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; } }
  function write(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (err) { /* private mode: play on */ } }

  // ---- the round: S = { level, ways: [way round], at: [null | {r, x, y}], order: [placed, oldest first], hints } ----
  function open(index) { L = Logiikka.level(LEVELS[index].rows, LEVELS[index].kinds); }
  function start(index) {
    open(index);
    S = { level: index, ways: L.pieces.map(function () { return 0; }), at: L.pieces.map(function () { return null; }), order: [], hints: 0 };
    write(ROUND_KEY, S); showRound();
  }
  function restore() {
    var v = read(ROUND_KEY);
    if (!v || typeof v !== 'object' || !LEVELS[v.level]) return false;
    open(v.level);
    var n = L.pieces.length, whole = function (q) { return Math.floor(q) === q; };
    var ok = Array.isArray(v.ways) && v.ways.length === n && Array.isArray(v.at) && v.at.length === n && Array.isArray(v.order) && v.hints >= 0 &&
      v.ways.every(function (r, i) { return whole(r) && !!L.pieces[i].ways[r]; }) &&
      v.at.every(function (p, i) { return p === null || (!!p && whole(p.r) && !!L.pieces[i].ways[p.r] && whole(p.x) && whole(p.y)); }) &&
      v.order.length === v.at.filter(Boolean).length && v.order.every(function (i, k) { return !!v.at[i] && v.order.indexOf(i) === k; });
    if (!ok || !Logiikka.board(L, v.at)) return false;
    S = v; showRound();
    return true;
  }
  function put(i, place) {
    S.order = S.order.filter(function (q) { return q !== i; });
    S.at[i] = place;
    if (place) { S.order.push(i); S.ways[i] = place.r; }
  }
  // After a change: save, draw, and say what is wrong or that the sleigh is full.
  function settle(text) {
    write(ROUND_KEY, S); draw();
    var bad = Logiikka.broken(L, S.at);
    if (Logiikka.done(L, S.at)) return finish();
    if (bad.length) say(RULES[bad[0].rule][1], true); else say(text);
  }
  function finish() {
    var key = S.level, clean = !S.hints;
    if (!save.done[key] || clean) save.done[key] = clean ? 2 : 1;
    write(SAVE_KEY, save); write(ROUND_KEY, null);
    say('Reki on täynnä, matkaan!');
    S.over = true; buttons(); sound('win');
    $('kaikki').classList.add('lahtee');
    clearTimeout(leaving); leaving = setTimeout(showEnd, 1500);
  }

  function hint() {
    if (!S || S.over || held) return;
    var none = !S.order.length, found = none ? null : Logiikka.solve(L, S.at, 1, 400000).first, back = 0;
    S.hints++;
    if (!none && !found) {
      // A dead end: take back the latest presents until the sleigh can be filled again.
      while (S.order.length && !found) {
        put(S.order[S.order.length - 1], null); back++;
        found = S.order.length ? Logiikka.solve(L, S.at, 1, 400000).first : L.answer;
      }
      sound('back');
      return settle('Niin reki ei täyty. ' + (back > 1 ? 'Otin ' + back + ' pakettia pois.' : 'Otin yhden paketin pois.'));
    }
    found = found || L.answer;
    // The biggest one left: it settles the most.
    var next = -1;
    S.at.forEach(function (p, i) { if (!p && (next < 0 || L.pieces[i].ways[0].length > L.pieces[next].ways[0].length)) next = i; });
    if (next < 0) return;
    put(next, { r: found[next].r, x: found[next].x, y: found[next].y });
    sound('put'); settle('Tämä paketti sopii tähän.');
  }

  // ---- where things are on the screen, in px of the picture ----
  function fit() {
    var box = $('ala').getBoundingClientRect(), w = box.width, h = box.height, n = L.pieces.length;
    if (!w || !h) return false;
    var wide = w > h * 1.15, c, tray;
    if (wide) {
      c = Math.floor(Math.min((w - 440) / L.w, (h - 46) / L.h, 70));
      G = { c: c, x: Math.round((w - 400 - L.w * c) / 2), y: Math.round((h - 30 - L.h * c) / 2) };
      tray = { x: w - 400, y: 56, w: 390, h: h - 62 };
    } else {
      c = Math.floor(Math.min((w - 36) / L.w, (h * 0.63 - 44) / L.h, 70));
      G = { c: c, x: Math.round((w - L.w * c) / 2), y: 12 };
      tray = { x: 6, y: L.h * c + 48, w: w - 12, h: h - L.h * c - 52 };
    }
    // As many columns as give the biggest squares for the longest present left lying.
    var best = 0;
    for (var cols = 2; cols <= n; cols++) {
      var rows = Math.ceil(n / cols), size = Math.min(tray.w / cols, tray.h / rows);
      if (size > best) { best = size; G.cols = cols; G.rows = rows; }
    }
    G.w = w; G.h = h; G.tray = tray;
    return true;
  }
  function span(cells) { return [Math.max.apply(null, cells.map(function (q) { return q[0]; })) + 1, Math.max.apply(null, cells.map(function (q) { return q[1]; })) + 1]; }
  function slot(i) {
    var w = G.tray.w / G.cols, h = G.tray.h / G.rows;
    return { x: G.tray.x + i % G.cols * w, y: G.tray.y + Math.floor(i / G.cols) * h, w: w, h: h };
  }
  // Where present i lies, and how big its squares are there.
  function spot(i) {
    var p = S.at[i];
    if (p) return { x: G.x + p.x * G.c, y: G.y + p.y * G.c, c: G.c };
    // The same size whichever way round it is, so a turn never makes it jump.
    var q = slot(i), s = span(L.pieces[i].ways[S.ways[i]]), c = Math.min((Math.min(q.w, q.h) - 6) / Math.max(s[0], s[1]), G.c * 0.75);
    return { x: q.x + (q.w - s[0] * c) / 2, y: q.y + (q.h - s[1] * c) / 2, c: c };
  }
  function move(i, at) { $('p' + i).setAttribute('transform', 'translate(' + at.x + ' ' + at.y + ') scale(' + at.c / 100 + ')'); }

  // ---- drawing ----
  function draw() {
    if (!S || !fit()) return;
    svg.setAttribute('viewBox', '0 0 ' + G.w + ' ' + G.h);
    svg.style.width = G.w + 'px'; svg.style.height = G.h + 'px';
    var bad = Logiikka.broken(L, S.at).map(function (b) { return b.piece; }), T = G.tray;
    svg.innerHTML = Kuvat.DEFS + Kuvat.backdrop(G.w, G.h) +
      '<rect x="' + T.x + '" y="' + T.y + '" width="' + T.w + '" height="' + T.h + '" rx="16" fill="#eaf2fb"/>' +
      '<g id="kaikki"><g transform="translate(' + G.x + ' ' + G.y + ')">' + Kuvat.sleigh(L, G.c) + '</g>' +
      L.pieces.map(function (p, i) { return '<g id="p' + i + '">' + picture(i, bad.indexOf(i) >= 0) + '</g>'; }).join('') + '</g>';
    L.pieces.forEach(function (_, i) { move(i, spot(i)); });
    buttons();
  }
  function picture(i, bad) {
    var cells = L.pieces[i].ways[S.ways[i]], s = span(cells);
    return Kuvat.present(cells, L.pieces[i].kind, i, Math.max(1, 27 / (spot(i).c * 0.95))) + (bad ? '<rect x="-4" y="-4" width="' + (s[0] * 100 + 8) + '" height="' + (s[1] * 100 + 8) + '" rx="14" fill="none" stroke="#ff2a2a" stroke-width="14" stroke-dasharray="34 20"/>' : '');
  }
  function buttons() {
    var v = LEVELS[S.level];
    $('ylos').textContent = TASOT[v.part].name + ' ' + v.nr + '/' + TASOT[v.part].levels.length;
    $('vihje').disabled = !!S.over; $('tyhjenna').disabled = !!S.over || !S.order.length;
  }
  function say(text, bad) {
    var box = $('viesti'), kinds = L.pieces.map(function (p) { return p.kind; });
    box.classList.toggle('virhe', !!bad);
    if (text) { box.textContent = text; return; }
    // Nothing to say: the rules of this sleigh.
    box.innerHTML = '<div>' + (Object.keys(RULES).filter(function (k) { return kinds.indexOf(k) >= 0; }).map(function (k) {
      return '<span>' + Kuvat.icon(k) + RULES[k][0] + (k === 'koira' ? Kuvat.icon('kinkku') : '') + '</span>';
    }).join('') || 'Napautus kääntää paketin. Vedä se rekeen.') + '</div>';
  }
  function showRound() {
    window.AiPelitTausta?.allowMusic(true);
    clearTimeout(leaving); held = null;
    $('valikko').hidden = true; $('loppu').hidden = true; $('peli').hidden = false;
    say(''); draw();
    var bad = Logiikka.broken(L, S.at);
    if (bad.length) say(RULES[bad[0].rule][1], true);
  }
  function showEnd() {
    if (!S || !S.over) return;
    $('tulos').textContent = S.hints ? 'Vihjeitä: ' + S.hints : 'Aivan ilman vihjeitä!';
    $('loppu').hidden = false;
  }
  function showMenu() {
    window.AiPelitTausta?.allowMusic(true);
    clearTimeout(leaving); S = null; held = null; svg.innerHTML = ''; write(ROUND_KEY, null);
    $('peli').hidden = true; $('loppu').hidden = true; $('valikko').hidden = false;
    var i = 0;
    $('luvut').innerHTML = TASOT.map(function (part) {
      return '<div><h2>' + part.name + '</h2><div class="tasot">' + part.levels.map(function (_, k) {
        var d = save.done[i];
        return '<button type="button" data-taso="' + i++ + '" class="' + (d === 2 ? 'puhdas' : d ? 'tehty' : '') + '" aria-label="' + part.name + ' ' + (k + 1) + (d ? ', valmis' : '') + '">' + (d === 2 ? '★' : d ? '✓' : k + 1) + '</button>';
      }).join('') + '</div></div>';
    }).join('');
  }

  // ---- touches: one present at a time ----
  function point(ev) { var b = svg.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; }
  function under(q) {
    var x = Math.floor((q.x - G.x) / G.c), y = Math.floor((q.y - G.y) / G.c);
    if (x >= 0 && y >= 0 && x < L.w && y < L.h) return Math.max(-1, Logiikka.board(L, S.at)[y * L.w + x]);
    for (var i = 0; i < L.pieces.length; i++) {
      var s = slot(i);
      if (!S.at[i] && q.x >= s.x && q.x < s.x + s.w && q.y >= s.y && q.y < s.y + s.h) return i;
    }
    return -1;
  }
  // The held present: full size, the finger on the same part of it, lifted clear of the finger.
  function heldAt() {
    var lift = held.touch ? G.c * 1.1 : 0;
    return { x: held.now.x - held.gx * G.c, y: held.now.y - held.gy * G.c - lift, c: G.c };
  }
  function nearest(i, at) {
    var x = (at.x - G.x) / G.c, y = (at.y - G.y) / G.c, best = null, bestD = SNAP, was = S.at[i];
    S.at[i] = null;
    for (var dy = 0; dy < 2; dy++) for (var dx = 0; dx < 2; dx++) {
      var p = { r: S.ways[i], x: Math.floor(x) + dx, y: Math.floor(y) + dy }, d = Math.hypot(p.x - x, p.y - y);
      S.at[i] = p;
      if (d <= bestD && Logiikka.board(L, S.at)) { best = p; bestD = d; }
    }
    S.at[i] = was;
    return best;
  }
  svg.addEventListener('pointerdown', function (ev) {
    if (!S || S.over || held || !G) return;
    var q = point(ev), i = under(q);
    if (i < 0) return;
    window.AiPelitTausta?.effect('wrap');
    var at = spot(i);
    held = { id: ev.pointerId, i: i, from: q, now: q, far: 0, touch: ev.pointerType !== 'mouse', gx: (q.x - at.x) / at.c, gy: (q.y - at.y) / at.c };
    var g = $('p' + i); g.parentNode.appendChild(g);
  });
  window.addEventListener('pointermove', function (ev) {
    if (!held || ev.pointerId !== held.id) return;
    held.now = point(ev);
    held.far = Math.max(held.far, Math.hypot(held.now.x - held.from.x, held.now.y - held.from.y));
    if (held.far > TAP) {
      if (!held.up) { window.AiPelitTausta?.effect('slide'); held.up = true; $('p' + held.i).innerHTML = Kuvat.present(L.pieces[held.i].ways[S.ways[held.i]], L.pieces[held.i].kind, held.i); }
      move(held.i, heldAt());
    }
  });
  window.addEventListener('pointerup', function (ev) {
    if (!held || ev.pointerId !== held.id) return;
    held.now = point(ev);
    var i = held.i, tap = Math.max(held.far, Math.hypot(held.now.x - held.from.x, held.now.y - held.from.y)) <= TAP, at = heldAt(), finger = held.now;
    held = null;
    if (tap) {
      if (S.at[i]) { put(i, null); sound('back'); return settle(''); }
      S.ways[i] = (S.ways[i] + 1) % L.pieces[i].ways.length; sound('turn');
      return settle(L.pieces[i].ways.length < 2 ? 'Tämä on samanlainen joka päin.' : '');
    }
    var p = nearest(i, at), T = G.tray;
    if (p) { put(i, p); sound('put'); return settle(''); }
    // Let go over the snow: out of the sleigh. Anywhere else: back where it was.
    if (finger.x >= T.x && finger.x <= T.x + T.w && finger.y >= T.y && finger.y <= T.y + T.h) { put(i, null); return settle(''); }
    sound('back'); settle('Se ei mahdu siihen.');
  });
  window.addEventListener('pointercancel', function (ev) { if (held && ev.pointerId === held.id) { held = null; draw(); } });

  // ---- sound: a soft music box, made here ----
  var ac = null;
  function bell(hz, when, vol, long) {
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + long + 0.05);
  }
  function sound(name) {
    if (name === 'win') window.AiPelitTausta?.allowMusic(false);
    else if (window.AiPelitTausta?.effect(name)) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      // A full sleigh: the chorus of Kulkuset (J. Pierpont 1857, free to use).
      var E = 659.3, G5 = 784, C = 523.3, D = 587.3;
      if (name === 'win') [[E, 0], [E, 1], [E, 2], [E, 4], [E, 5], [E, 6], [E, 8], [G5, 9], [C, 10], [D, 11.5], [E, 12]].forEach(function (n) { bell(n[0], 0.1 + n[1] * 0.2, 0.1, 0.9); });
      else if (name === 'put') { bell(196, 0, 0.12, 0.18); bell(784, 0.03, 0.05, 0.4); } else if (name === 'turn') bell(988, 0, 0.04, 0.12); else bell(262, 0, 0.07, 0.2);
    } catch (err) { /* no sound, same game */ }
  }

  // ---- buttons: pressed when the finger lifts on them. Right after a drag the browser may leave a
  // tap's click out, so clicks count only for those who press without a finger, and the click that
  // follows a handled tap is dropped: by then another screen may be under it. ----
  var pressed = null, tapped = -1e9;
  function press(b) {
    if (b.disabled) return;
    if (b.dataset.taso) start(+b.dataset.taso);
    else if (b.id === 'vihje') hint();
    else if (b.id === 'tyhjenna') empty();
    else if (b.id === 'seuraava') start((S.level + 1) % LEVELS.length);
    else if (b.id === 'valikkoon' || b.id === 'lopusta') showMenu();
  }
  function empty() {
    if (!S || S.over || held) return;
    S.at = S.at.map(function () { return null; }); S.order = []; settle('');
  }
  ['peli', 'valikko', 'loppu'].forEach(function (id) {
    $(id).addEventListener('pointerdown', function (ev) { var b = ev.target.closest('button'); if (b) pressed = { b: b, id: ev.pointerId }; });
    $(id).addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b && ev.timeStamp - tapped > 500) press(b); });
  });
  window.addEventListener('pointerup', function (ev) {
    if (!pressed || ev.pointerId !== pressed.id) return;
    var b = pressed.b, r = b.getBoundingClientRect();
    pressed = null; tapped = ev.timeStamp;
    if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) press(b);
  });
  window.addEventListener('pointercancel', function (ev) { if (pressed && ev.pointerId === pressed.id) pressed = null; });

  // Turning the phone keeps the round; a present in the hand goes back first.
  new ResizeObserver(function () { if (S && !S.over && !$('peli').hidden) { held = null; draw(); } }).observe($('ala'));

  var v = read(SAVE_KEY), d = v && typeof v === 'object' && v.done && typeof v.done === 'object' ? v.done : {};
  save = { done: {} };
  LEVELS.forEach(function (_, i) { if (d[i] === 1 || d[i] === 2) save.done[i] = d[i]; });
  if (!restore()) showMenu();
  return {
    LEVELS: LEVELS,
    get state() { return S; }, get puzzle() { return L; }, get layout() { return G; }, spot: function (i) { return spot(i); }, get save() { return save; }
  };
})();
