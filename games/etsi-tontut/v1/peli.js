// Etsi tontut: the round, the turns, the hints, the saves and the screens. No clock anywhere:
// nothing is lost by being slow, and a tap beside an elf costs nothing. The page draws only when
// something happens.
var Peli = (function () {
  'use strict';
  // Eight elves a round; nine for three teams, so that every team gets as many turns.
  function perRound(players) { return players === 3 ? 9 : 8; }
  var DEPTH = { helppo: 44, vaikea: 56 };        // how much of the elf stays behind the edge
  var TAP = 34;                                  // a tap this many px beside an elf still finds it
  var DRIFT = 40;                                // a shaky finger may move this far, in px
  var ROUND_KEY = 'ai-pelit:etsi-tontut:kierros', SAVE_KEY = 'ai-pelit:etsi-tontut:tallenne';
  var NAMES = ['Eino', 'Martta', 'Tilda', 'Topi', 'Urho', 'Helmi', 'Lumi', 'Nuutti', 'Otso'];
  var TEAMS = [
    { name: 'Punaiset', color: '#c22f38' }, { name: 'Vihreät', color: '#27784a' },
    { name: 'Siniset', color: '#2f66a8' }, { name: 'Keltaiset', color: '#94690a' }
  ];
  // Something to talk about after each place, so the old ones have stories to tell.
  var TALK = [
    'Millainen joulukuusi teillä oli, kun olit lapsi?', 'Mikä on paras joululahja, jonka olet saanut?', 'Mikä jouluruoka ei saa puuttua pöydästä?',
    'Kuka teillä kävi joulupukkina?', 'Mikä joululaulu tuo joulun mieleen?', 'Mitä jouluaattona tehtiin, kun olit pieni?',
    'Mikä joulukoriste on sinulle rakkain?', 'Millainen on ollut lumisin joulusi?', 'Minkä lahjan olet itse tehnyt jollekulle?',
    'Mikä jouluna on ennen ollut toisin kuin nyt?', 'Kenen kanssa haluaisit syödä riisipuuroa?', 'Mitä tonttu tekisi teidän kotonanne yöllä?'
  ];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('kuva'), S = null, save = null, layout = null;

  function read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (err) { return null; } }
  function write(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (err) { /* private mode: play on */ } }
  function place() { return Kuvat.PLACES[S.place]; }

  // ---- saves ----
  function loadSave() {
    var v = read(SAVE_KEY) || {};
    save = {
      done: v.done && typeof v.done === 'object' ? v.done : {}, used: v.used && typeof v.used === 'object' ? v.used : {},
      hard: v.hard === true, players: v.players >= 1 && v.players <= 4 ? Math.floor(v.players) : 1, talk: v.talk >= 0 ? Math.floor(v.talk) : 0
    };
  }
  function validRound(v) {
    return !!v && !!Kuvat.PLACES[v.place] && v.players >= 1 && v.players <= 4 && v.turn >= 0 && v.turn < v.players &&
      Array.isArray(v.points) && v.points.length === v.players && Array.isArray(v.elves) && v.elves.length === perRound(v.players) &&
      v.elves.every(function (f) { return f && Kuvat.PLACES[v.place].rooms[f.room] && Kuvat.PLACES[v.place].rooms[f.room].spots[f.spot]; });
  }

  // ---- the round ----
  function pick(id) {
    // As many elves in each room (a ninth in either), first in the spots the last round of this place left empty.
    var used = Array.isArray(save.used[id]) ? save.used[id] : [], out = [], odd = Math.random() < 0.5 ? 0 : 1, half = perRound(save.players) / 2;
    [0, 1].forEach(function (room) {
      var all = Kuvat.PLACES.filter(function (q) { return q.id === id; })[0].rooms[room].spots.map(function (_, i) { return { i: i, late: used.indexOf(room + ':' + i) >= 0 ? 1 : 0, r: Math.random() }; });
      all.sort(function (a, b) { return a.late - b.late || a.r - b.r; });
      all.slice(0, room === odd ? Math.ceil(half) : Math.floor(half)).forEach(function (q) { out.push({ room: room, spot: q.i, by: -1 }); });
    });
    save.used[id] = out.map(function (f) { return f.room + ':' + f.spot; });
    return out;
  }
  function start(index) {
    var id = Kuvat.PLACES[index].id, points = [];
    for (var i = 0; i < save.players; i++) points.push(0);
    S = { place: index, hard: save.hard, players: save.players, turn: 0, points: points, elves: pick(id), hint: 0, target: -1, over: false, talk: save.talk };
    save.talk = (save.talk + 1) % TALK.length;
    write(SAVE_KEY, save); write(ROUND_KEY, S);
    showRound();
    say(S.players > 1 ? TEAMS[0].name + ' etsivät ensin.' : 'Etsi ' + S.elves.length + ' tonttua ja napauta!');
  }
  function left() { return S.elves.filter(function (f) { return f.by < 0; }).length; }
  function found(i) {
    var f = S.elves[i], points = S.hint ? 1 : 2, who = S.turn;
    f.by = who; S.points[who] += points;
    S.hint = 0; S.target = -1;
    if (S.players > 1) S.turn = (S.turn + 1) % S.players;
    if (!left()) { S.over = true; save.done[place().id] = (save.done[place().id] || 0) + 1; write(SAVE_KEY, save); }
    write(ROUND_KEY, S);
    drawElves(i); drawBar();
    chime(S.over);
    say(S.players < 2 || S.over ? NAMES[i] + ' löytyi!' : 'Löytyi, +' + points + '! Nyt ' + TEAMS[S.turn].name.toLowerCase() + '.');
    if (S.over) { clearTimeout(found.t); found.t = setTimeout(showEnd, 1500); }
  }
  function hint() {
    if (!S || S.over) return;
    if (S.target < 0) {
      var open = S.elves.map(function (f, i) { return f.by < 0 ? i : -1; }).filter(function (i) { return i >= 0; });
      S.target = open[Math.floor(Math.random() * open.length)];
    }
    S.hint = Math.min(2, S.hint + 1);
    write(ROUND_KEY, S); drawElves(-1); drawBar();
    say(S.hint === 1 ? 'Joku piileskelee renkaan sisällä.' : 'Tuossa se on!');
  }

  // ---- where an elf is ----
  function spotOf(f) { var s = place().rooms[f.room].spots[f.spot]; return { x: s[0], y: s[1], kind: s[2], s: s[3] }; }
  function shown(f) {            // the middle of what is seen, in room units, and its half height
    var q = spotOf(f), h = (116 - DEPTH[S.hard ? 'vaikea' : 'helppo']) * q.s / 2, a = { up: 0, down: 180, right: 55, left: -55 }[q.kind] * Math.PI / 180;
    return { x: q.x + Math.sin(a) * h, y: q.y - Math.cos(a) * h, h: h };
  }
  function elfSvg(f, i, fresh) {
    var q = spotOf(f), look = i % 4;
    if (f.by >= 0) {
      var m = shown(f), y = Math.max(q.kind === 'up' ? q.y + 14 : m.y + 50, 120);
      return '<g class="loytynyt" transform="translate(' + m.x + ' ' + y + ') scale(' + Math.max(0.8, q.s) + ')"><g' + (fresh ? ' class="hyppy"' : '') + '>' +
        '<circle cx="0" cy="-56" r="66" fill="#ffe9a6" opacity=".72"/><circle cx="0" cy="-56" r="66" fill="none" stroke="' + (S.players > 1 ? TEAMS[f.by].color : '#e0a526') + '" stroke-width="7"/>' +
        Kuvat.elf(look, true, S.hard ? (f.spot + f.room + i) % 4 : 0) + '</g></g>';
    }
    var d = DEPTH[S.hard ? 'vaikea' : 'helppo'], turn = { up: '', down: ' rotate(180)', right: '', left: ' scale(-1 1)' }[q.kind], side = q.kind === 'right' || q.kind === 'left';
    return '<g transform="translate(' + q.x + ' ' + q.y + ') scale(' + q.s + ')' + turn + '"><g clip-path="url(#leikkaa-' + (side ? 'side' : 'up') + ')">' +
      '<g transform="' + (side ? 'rotate(55) ' : '') + 'translate(0 ' + d + ')">' + Kuvat.elf(look, false, S.hard ? (f.spot + f.room + i) % 4 : 0) + '</g></g></g>';
  }
  function ring(f) {
    var m = shown(f), wide = S.hint === 1, rad = wide ? 125 : 62, off = wide ? (f.spot % 2 ? 48 : -48) : 0;
    var x = Math.min(600 - rad * 0.8, Math.max(rad * 0.8, m.x + off)), y = Math.min(500 - rad * 0.8, Math.max(rad * 0.8, m.y - off * 0.5));
    return '<circle class="vihje" cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="#fff" fill-opacity=".14" stroke="#fff" stroke-width="16"/><circle cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="none" stroke="#e0a526" stroke-width="8"/>';
  }

  // ---- drawing ----
  function drawPlace() {
    svg.innerHTML = Kuvat.DEFS + place().rooms.map(function (room, i) {
      return '<g id="huone' + i + '" clip-path="url(#huone)">' + room.art() + '<g id="tontut' + i + '"></g></g>';
    }).join('') + '<path id="raja" stroke="#f3e6cc" stroke-width="8"/>';
    fit(true);
  }
  function drawElves(fresh) {
    [0, 1].forEach(function (room) {
      // The found ones first, so one never covers an elf still hiding.
      var order = S.elves.map(function (f, i) { return { f: f, i: i }; }).filter(function (q) { return q.f.room === room; });
      order.sort(function (a, b) { return (b.f.by >= 0) - (a.f.by >= 0) || (a.i === fresh) - (b.i === fresh); });
      $('tontut' + room).innerHTML = order.map(function (q) { return elfSvg(q.f, q.i, q.i === fresh); }).join('') +
        (S.target >= 0 && S.elves[S.target].room === room ? ring(S.elves[S.target]) : '');
    });
  }
  function drawBar() {
    var all = S.elves.length, n = all - left();
    $('paikka').textContent = place().name;
    $('maara').textContent = n + ' / ' + all;
    $('vihje').textContent = S.hint ? 'Näytä' : 'Vihje';
    $('vihje').disabled = S.over || S.hint === 2;
    $('joukkueet').innerHTML = S.players < 2 ? '' : S.points.map(function (v, i) {
      return '<span class="' + (i === S.turn && !S.over ? 'nyt' : '') + '" style="background:' + TEAMS[i].color + '"><b>' + v + '</b></span>';
    }).join('');
    document.body.classList.toggle('vuorot', S.players > 1);
  }
  function fit(force) {
    if (!S || $('peli').hidden) return;
    var box = $('ala').getBoundingClientRect(), wide = box.width > box.height * 1.15;
    if (!box.width || !box.height) return;
    var w = wide ? 1200 : 600, h = wide ? 500 : 1000, k = Math.min(box.width / w, box.height / h), key = [box.width, box.height].join();
    if (!force && layout && layout.key === key) return;
    layout = { key: key, wide: wide, k: k };
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.style.width = w * k + 'px'; svg.style.height = h * k + 'px';
    $('huone1').setAttribute('transform', wide ? 'translate(600 0)' : 'translate(0 500)');
    $('raja').setAttribute('d', wide ? 'M600 0V500' : 'M0 500H600');
  }
  function showRound() {
    clearTimeout(found.t);
    $('valikko').hidden = true; $('loppu').hidden = true; $('peli').hidden = false;
    drawPlace(); drawElves(-1); drawBar(); fit(true);
  }
  function showEnd() {
    if (!S || !S.over) return;
    var best = Math.max.apply(null, S.points), top = S.points.filter(function (v) { return v === best; }).length;
    $('loppuotsikko').textContent = 'Kaikki tontut löytyivät!';
    $('tulos').innerHTML = S.players < 2 ? '' : S.points.map(function (v, i) {
      return '<div class="rivi" style="background:' + TEAMS[i].color + '"><span>' + (v === best ? '★ ' : '') + TEAMS[i].name + '</span><b>' + v + '</b></div>';
    }).join('') + (top > 1 ? '<p>Tasapeli!</p>' : '');
    $('juttu').textContent = TALK[S.talk % TALK.length] || TALK[0];
    $('seuraava').textContent = 'Seuraava: ' + Kuvat.PLACES[(S.place + 1) % Kuvat.PLACES.length].name;
    $('loppu').hidden = false;
  }
  function showMenu() {
    clearTimeout(found.t);
    S = null; layout = null; svg.innerHTML = '';
    write(ROUND_KEY, null);
    $('peli').hidden = true; $('loppu').hidden = true; $('valikko').hidden = false;
    $('viesti').textContent = '';
    drawMenu();
  }
  function drawMenu() {
    $('paikat').innerHTML = Kuvat.PLACES.map(function (q, i) {
      var n = save.done[q.id] || 0;
      return '<button type="button" data-paikka="' + i + '"><i>' + q.icon + '</i><span>' + q.name + '</span><em>' + (n ? '✓' : '') + '</em></button>';
    }).join('');
    document.querySelectorAll('[data-pelaajat]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.pelaajat === save.players)); });
    document.querySelectorAll('[data-taso]').forEach(function (b) { b.setAttribute('aria-pressed', String((b.dataset.taso === 'vaikea') === save.hard)); });
    $('selitys').textContent = save.players > 1 ? 'Etsikää vuorotellen yksi tonttu. Ilman vihjettä saa 2 pistettä, vihjeellä 1.' : 'Etsikää tontut yhdessä samasta kuvasta. Ei kelloa, ei kiirettä.';
  }
  function say(text) {
    $('viesti').textContent = text;
  }

  // ---- sound: a soft music box, made here ----
  var ac = null;
  function bell(hz, when, vol) {
    [1, 2.76].forEach(function (k, i) {
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
      o.frequency.value = hz * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol / (i ? 6 : 1), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (i ? 0.35 : 1));
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 1.1);
    });
  }
  function chime(all) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state !== 'running') ac.resume();
      // All found: the chorus of Kulkuset (J. Pierpont 1857, free to use).
      var E = 659.3, G = 784, C = 523.3, D = 587.3;
      if (all) [[E, 0], [E, 1], [E, 2], [E, 4], [E, 5], [E, 6], [E, 8], [G, 9], [C, 10], [D, 11.5], [E, 12]].forEach(function (n) { bell(n[0], 0.25 + n[1] * 0.21, 0.1); });
      else [784, 988, 1175].forEach(function (hz, i) { bell(hz, i * 0.09, 0.09); });
    } catch (err) { /* no sound, same game */ }
  }

  // ---- touches: judged where the finger came down, when it lifts ----
  var fingers = {};
  function tap(x, y) {
    if (!S || S.over) return -1;
    var box = svg.getBoundingClientRect(), k = layout.k, best = -1, bestD = Infinity;
    S.elves.forEach(function (f, i) {
      var m = shown(f), px = box.left + (m.x + (f.room && layout.wide ? 600 : 0)) * k, py = box.top + (m.y + (f.room && !layout.wide ? 500 : 0)) * k;
      var d = Math.hypot(x - px, y - py) - m.h * k;
      if (d < bestD && d <= (f.by < 0 ? TAP : 0)) { best = i; bestD = d; }
    });
    // A second tap on an elf already found is a shaky finger, not a search.
    if (best >= 0 && S.elves[best].by < 0) { found(best); return best; }
    if (best < 0) say('Ei tonttua siinä. Etsi rauhassa!');
    return -1;
  }
  svg.addEventListener('pointerdown', function (ev) { fingers[ev.pointerId] = { x: ev.clientX, y: ev.clientY, far: 0 }; });
  window.addEventListener('pointermove', function (ev) {
    var f = fingers[ev.pointerId];
    if (f) f.far = Math.max(f.far, Math.hypot(ev.clientX - f.x, ev.clientY - f.y));
  });
  window.addEventListener('pointerup', function (ev) {
    var f = fingers[ev.pointerId];
    delete fingers[ev.pointerId];
    if (f && Math.max(f.far, Math.hypot(ev.clientX - f.x, ev.clientY - f.y)) <= DRIFT) tap(f.x, f.y);
  });
  window.addEventListener('pointercancel', function (ev) { delete fingers[ev.pointerId]; });

  $('paikat').addEventListener('click', function (ev) { var b = ev.target.closest('[data-paikka]'); if (b) start(+b.dataset.paikka); });
  $('valinnat').addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.pelaajat) save.players = +b.dataset.pelaajat; else save.hard = b.dataset.taso === 'vaikea';
    write(SAVE_KEY, save); drawMenu();
  });
  $('vihje').addEventListener('click', hint);
  $('valikkoon').addEventListener('click', showMenu);
  $('lopusta').addEventListener('click', showMenu);
  $('seuraava').addEventListener('click', function () { if (S && S.over) start((S.place + 1) % Kuvat.PLACES.length); });
  new ResizeObserver(function () { fit(false); }).observe($('ala'));

  loadSave();
  S = read(ROUND_KEY);
  if (validRound(S)) { showRound(); if (S.over) showEnd(); else say('Peli jatkuu!'); } else showMenu();

  return { get state() { return S; }, get save() { return save; }, get layout() { return layout; }, shown: shown, start: start, showRound: showRound };
})();
