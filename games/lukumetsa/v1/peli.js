// Lukumetsä: the screens, the clock and the sounds.
var Peli = (function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, H = Kuvat.html, save = Harjoittelu.save;
  var NAMES = { m: 'Mörköportti', s: 'Sammakkohyppy', p: 'Lukupata', v: 'Vaaka', k: 'Parit', a: 'Allekkain', x: 'Juhla' };
  var ICONS = { m: '👾', s: '🐸', p: '🍲', v: '⚖️', k: '👯', a: '📝', x: '🎉' };
  var R = null, S = null, waiting = [], shown = '';
  AiPelitAanet.load(['naksu', 'onnistui', 'virhe', 'suhahdus', 'boing', 'loiskis', 'tomahdys', 'mitali']);
  function sound(name) { AiPelitAanet.play(name, { vol: 0.45 }); }

  function show(id) {
    shown = id;
    ['luokat', 'kartta', 'peli'].forEach(function (s) { $(s).hidden = s !== id; });
    $('kortti').hidden = true;
  }
  // A second tap of a double tap must not press what has just appeared under the finger.
  var settling = 0;
  function settle() {
    clearTimeout(settling);
    document.body.style.pointerEvents = 'none';
    settling = setTimeout(function () { document.body.style.pointerEvents = ''; }, 350);
  }
  function card(inner, low) { settle(); $('kortinsisus').innerHTML = inner; $('kortti').classList.toggle('alhaalla', !!low); $('kortti').hidden = false; }
  function on(id, fn) { $(id).addEventListener('click', function () { settle(); fn(); }); }
  function starText(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }

  function grades() {
    stop(); show('luokat');
    $('luokkanapit').innerHTML = '';
    for (var g = 1; g <= 6; g++) (function (g) {
      var b = document.createElement('button');
      b.type = 'button'; b.dataset.luokka = g;
      b.innerHTML = g + '.<small>' + Tehtavat.GRADES[g].name + '</small>';
      b.addEventListener('click', function () { save.grade = g; Harjoittelu.store(); settle(); map(); });
      $('luokkanapit').appendChild(b);
    })(g);
  }
  function map() {
    stop();
    var g = save.grade, home = 0, box = $('paikat'), next = -1;
    show('kartta'); box.innerHTML = '';
    Tehtavat.GRADES[g].places.forEach(function (p, i) {
      var got = save.stars[g][i], open = Harjoittelu.open(g, i), a = Kuvat.animal(g, i), b = document.createElement('button');
      if (got) home++; else if (open && next < 0) next = i;
      b.type = 'button'; b.dataset.paikka = i; b.disabled = !open;
      b.className = got ? 'auki' : next === i ? 'sumussa nyt' : 'sumussa';
      b.innerHTML = '<span class="elain">' + (got ? a.pic : open ? ICONS[p[0]] : '🌫️') + '</span><span class="nimi">' + p[1] + '</span>' + (got ? '<span class="tahdet">' + starText(got) + '</span>' : '');
      b.addEventListener('click', function () { begin(i); });
      box.appendChild(b);
    });
    $('vaihda').textContent = g + '. luokka ▾';
    $('saalis').textContent = '🐾 ' + home + '/12';
  }
  // A place opens with its method: one worked example, in words a pupil knows from school.
  function begin(i) {
    var p = Tehtavat.GRADES[save.grade].places[i];
    card('<div class="iso">' + ICONS[p[0]] + '</div><h2>' + p[1] + '</h2><p>' + H(p[2].replace(/ ([+−·:]) (?=\d)/g, '\u00a0$1\u00a0')) + '</p><button id="aloita" type="button">Aloita</button><button id="takaisin" class="toka" type="button">Takaisin</button>');
    on('aloita', function () { R = Harjoittelu.start(save.grade, i); play(); });
    on('takaisin', function () { $('kortti').hidden = true; });
  }

  function stop() { waiting = []; S = null; R = null; $('alue').innerHTML = ''; }
  function play() {
    waiting = [];
    show('peli');
    var box = $('alue'), round = R;
    box.innerHTML = '';
    $('edistys').firstChild.style.width = R.done / R.need * 100 + '%';
    $('putki').textContent = R.run > 1 ? '🔥 ' + R.run : '';
    var ended = false;
    S = Pelit[R.t.m](box, R.t, R, {
      sound: sound,
      good: function () { AiPelitAanet.play('onnistui', { vol: 0.3 }); },
      after: function (ms, fn) { waiting.push({ left: ms / 1000, fn: fn }); },
      miss: function () { Harjoittelu.miss(round); $('putki').textContent = ''; },
      done: function (ok) { if (ended) return; ended = true; if (ok) forward(); else explain(); }
    });
  }
  function right(t) {
    if (t.m === 'm') return t.q + (/^[a-zäö]|€/.test(t.q) ? ': ' : ' = ') + t.o[t.r].t;
    if (t.m === 'v') return '□ = ' + Tehtavat.n(t.x);
    return t.q;
  }
  function explain() {
    var t = R.t;
    card('<p class="oikein">' + H(right(t)) + '</p>' + Kuvat.figure(t.pic) + (t.e === right(t) ? '' : '<p>' + H(t.e) + '</p>') + '<button id="jatka" type="button">Selvä!</button>', true);
    on('jatka', forward);
  }
  function forward() {
    if (!R) return;
    if (Harjoittelu.over(R)) return end();
    play();
  }
  function end() {
    var g = R.g, i = R.i, got = Harjoittelu.finish(R), a = Kuvat.animal(g, i), all = save.stars[g].every(Boolean), more = i < 11;
    stop(); map(); sound('mitali');
    card('<div class="iso">' + a.pic + '</div><h2>' + a.name + (got.first ? ' löysi kotiin!' : ' ilahtui!') + '</h2><div class="tahdet">' + starText(got.stars) + '</div>' +
      (all && !more ? '<p>Koko ' + g + '. luokan sumu on poissa!</p>' : got.stars < 3 ? '<p>Vaikeat laskut tulevat vielä uudestaan. Niin ne jäävät mieleen.</p>' : '<p>Hienosti laskettu!</p>') +
      (more ? '<button id="seuraava" type="button">Seuraava paikka</button>' : '') + '<button id="karttaan" class="toka" type="button">Kartalle</button>');
    if (more) on('seuraava', function () { begin(i + 1); });
    on('karttaan', function () { $('kortti').hidden = true; });
  }

  // The clock: waits and the walking monster stand still while a card is up or the page is hidden.
  function step(dt) {
    if (!S || !$('kortti').hidden) return;
    if (S.step) S.step(dt);
    var due = [];
    waiting = waiting.filter(function (w) { w.left -= dt; if (w.left <= 0) due.push(w); return w.left > 0; });
    due.forEach(function (w) { w.fn(); });
  }
  var last = 0;
  function frame(now) {
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (api.auto && !document.hidden) step(dt);
    requestAnimationFrame(frame);
  }
  on('vaihda', grades);
  on('kartalle', function () { Harjoittelu.quit(); map(); });
  var api = { auto: true, step: step, get round() { return R; }, get scene() { return S; }, get screen() { return shown; }, names: NAMES };

  R = save.grade ? Harjoittelu.resume() : null;
  if (R) { save.grade = R.g; play(); } else if (save.grade) map(); else grades();
  requestAnimationFrame(frame);
  return api;
})();
