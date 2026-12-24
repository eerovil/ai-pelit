// Lukumetsä: what each grade practises, and the tasks. The split per grade follows the Finnish
// curriculum (OPS 2014) as Rauma's teacher-training school and Kuopio divide it by grade (#819).
//
// A task is plain JSON, so it can be saved and come back later. Its kind is `m`:
//   m monsters   { q, o: [{t, v}], r: index of the right one }
//   s number line{ q, min, max, step, labels, v, snap, tol }
//   p pot        { q, op, target, tiles: [{t, v}], sol: [indexes] }
//   v scale      { l, r, L: [a, b], R: [c, d], o, x }   left weighs a·x + b, right c·x + d
//   k pairs      { q, target | null (equal values), tiles }
//   a in columns { op, a, b, d: decimals }
// `e` explains the answer and `pic` may draw it.
var Tehtavat = (function () {
  'use strict';
  var EPS = 1e-9;
  function ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(list) { return list[ri(0, list.length - 1)]; }
  function mix(list) {
    list = list.slice();
    for (var i = list.length - 1; i > 0; i--) { var j = ri(0, i), t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }
  function round(v) { return Math.round(v * 1e6) / 1e6; }
  function same(a, b) { return Math.abs(a - b) < EPS; }
  function gcd(a, b) { return b ? gcd(b, a % b) : Math.abs(a); }
  // A number the Finnish way: 12 500, 0,75, −3.
  function n(v) {
    v = round(v);
    var p = String(Math.abs(v)).split('.');
    return (v < 0 ? '−' : '') + p[0].replace(/\B(?=(\d{3})+$)/g, '\u00a0') + (p[1] ? ',' + p[1] : '');
  }
  function par(v) { return v < 0 ? '(' + n(v) + ')' : n(v); }
  function num(v) { return { t: n(v), v: round(v) }; }
  function fr(a, b) { return { t: a + '/' + b, v: a / b }; }
  function low(a, b) { var g = gcd(a, b); return b / g === 1 ? num(a / g) : fr(a / g, b / g); }
  function pct(v) { return { t: n(v) + '\u00a0%', v: v / 100 }; }
  function eur(v) { return { t: n(v) + '\u00a0€', v: v }; }

  // Four options, all different as text and as value; `near` fills up when the likely mistakes run out.
  function options(right, wrong, near, neg) {
    var o = [right];
    function add(w) {
      if (o.length < 4 && isFinite(w.v) && (neg || w.v >= 0) && !o.some(function (q) { return same(q.v, w.v) || q.t === w.t; })) o.push(w);
    }
    mix(wrong).forEach(add);
    for (var k = 1; o.length < 4 && k < 60; k++) { add(near(k)); add(near(-k)); }
    o = mix(o);
    return { o: o, r: o.indexOf(right) };
  }
  function ask(q, right, wrong, e, more) {
    more = more || {};
    var unit = more.unit || 1, f = more.f || num;
    var w = wrong.map(function (x) { return typeof x === 'number' ? f(round(x)) : x; });
    if (typeof right === 'number') right = f(round(right));
    var got = options(right, w, more.near || function (k) { return f(round(right.v + k * unit)); }, more.neg);
    return { m: 'm', q: q, o: got.o, r: got.r, e: e, pic: more.pic };
  }
  function line(q, v, min, max, step, labels, snap, e) {
    return { m: 's', q: q, v: round(v), min: min, max: max, step: step, labels: labels, snap: snap, tol: snap ? step / 2 : (max - min) * 0.05, e: e };
  }
  function pot(q, op, sol, extra, target, e) {
    var all = sol.map(function (t) { return { t: t, s: 1 }; }).concat(extra.map(function (t) { return { t: t }; }));
    all = mix(all);
    var idx = [];
    all.forEach(function (x, i) { if (x.s) idx.push(i); });
    return { m: 'p', q: q, op: op, target: round(target), tiles: all.map(function (x) { return x.t; }), sol: idx, e: e };
  }
  function scale(l, L, r, R, x, e, more) {
    more = more || {};
    var f = more.f || num, right = f(x);
    var got = options(right, (more.wrong || []).map(f), more.near || function (k) { return f(round(x + k * (more.unit || 1))); });
    return { m: 'v', l: l, r: r, L: L, R: R, o: got.o, x: right.v, e: e };
  }
  function pairs(q, target, list) {
    return { m: 'k', q: q, target: target, tiles: mix([].concat.apply([], list)) };
  }
  function some(from, to, count, make) {
    var all = [];
    for (var i = from; i <= to; i++) all.push(i);
    return mix(all).slice(0, count).map(make);
  }
  function col(op, a, b, d) { return { m: 'a', op: op, a: a, b: b, d: d || 0 }; }

  // Four sums in five need a carried or a borrowed ten: that is what the columns are for.
  function hard(make) {
    var easy = Math.random() < 0.2, t = make();
    for (var k = 0; !easy && k < 40 && !steps(t).some(function (s) { return s.carry || s.top; }); k++) t = make();
    return t;
  }

  // ---- shared shapes ----
  function plus(a, b, wrong, more) {
    var up = a <= 10 && b <= 10 && a + b > 10 && a < 10, big = Math.max(a, b), small = Math.min(a, b), e = n(a) + ' + ' + n(b) + ' = ' + n(a + b);
    if (up) e = 'Täytä ensin kymppi: ' + big + ' + ' + (10 - big) + ' = 10. Vielä ' + (small - 10 + big) + ', yhteensä ' + (a + b) + '.';
    else if (a > 10 && b < 10 && a % 10 + b > 10 && a % 10) e = 'Täysiin kymmeniin: ' + a + ' + ' + (10 - a % 10) + ' = ' + (a + 10 - a % 10) + '. Vielä ' + (b - 10 + a % 10) + ', yhteensä ' + (a + b) + '.';
    more = more || {};
    if (a + b <= 20) more.pic = ['ten', up ? big : a, up ? small : b];
    return ask(n(a) + ' + ' + n(b), a + b, wrong || [a + b + 1, a + b - 1, a + b + 2], e, more);
  }
  function minus(a, b, wrong, more) {
    var e = n(a) + ' − ' + n(b) + ' = ' + n(a - b) + ', koska ' + n(a - b) + ' + ' + n(b) + ' = ' + n(a) + '.', o = a % 10;
    if (a < 20 && a > 10 && b < 10 && b > o && o) e = 'Kympin kautta: ' + a + ' − ' + o + ' = 10. Vielä 10 − ' + (b - o) + ' = ' + (a - b) + '.';
    return ask(n(a) + ' − ' + n(b), a - b, wrong || [a - b + 1, a - b - 1, a - b + 2], e, more);
  }
  function times(a, b) {
    var e = a + ' · ' + b + ' = ' + a * b + '.';
    if (a === 9) e = 'Kymmenestä yksi pois: 10 · ' + b + ' − ' + b + ' = ' + 9 * b + '.';
    else if (a > 5 && a < 10) e = 'Pilko osiin: 5 · ' + b + ' = ' + 5 * b + ' ja ' + (a - 5) + ' · ' + b + ' = ' + (a - 5) * b + ', yhteensä ' + a * b + '.';
    return ask(a + ' · ' + b, a * b, [a * b + b, a * b - b, a * b + a, a * b + 1, a + b], e, { pic: ['dots', a, b] });
  }
  function table(list) { return function () { var b = pick(list), a = ri(2, 10); return times(a, b); }; }
  function divide(from, to) {
    var b = ri(from, to), x = ri(2, 10);
    return ask(b * x + ' : ' + b, x, [x + 1, x - 1, x + 2, b], 'Mieti kertolaskua: ' + b + ' · ' + x + ' = ' + b * x + '.');
  }
  function tick(v, min, max, step, f) { return line(f ? f.t : n(v), v, min, max, step, [min, (min + max) / 2, max], true, 'Luku ' + (f ? f.t : n(v)) + ' on tässä.'); }

  // ---- the grades: twelve places each. x mixes every kind the grade has ----
  var G = {};
  G[1] = { name: 'Niitty', places: [
    ['m', 'Yhteenlaskua', 'Aloita isommasta ja jatka siitä: 2 + 6 on sama kuin 6 + 2.', function () { var a = ri(1, 8); return plus(a, ri(1, 10 - a)); }],
    ['k', 'Kymppiparit', 'Kymppiparit ovat kaksi lukua, joista tulee 10. Esimerkiksi 7 ja 3.', function () { return pairs('Etsi parit, joista tulee 10', 10, some(0, 5, 4, function (a) { return [num(a), num(10 - a)]; })); }],
    ['s', 'Luvut 0–10', 'Lukusuoralla luvut ovat järjestyksessä. Keskellä on 5. Luku 6 on yksi hyppy viidestä oikealle.', function () { return tick(ri(1, 9), 0, 10, 1); }],
    ['m', 'Vähennyslaskua', 'Vähennyslaskun voi tarkistaa yhteenlaskulla: 9 − 4 = 5, koska 5 + 4 = 9.', function () { var a = ri(3, 10); return minus(a, ri(1, a - 1)); }],
    ['v', 'Puuttuva luku', 'Vaaka on tasan, kun molemmilla puolilla on yhtä paljon. 6 + □ = 9: □ = 3, koska 6 + 3 = 9.', function () { var s = ri(5, 10), a = ri(1, s - 1); return scale(a + ' + □', [1, a], n(s), [0, s], s - a, a + ' + ' + (s - a) + ' = ' + s + '.'); }],
    ['m', 'Kymmenylitys', 'Täytä ensin kymppi. 8 + 5: ota viidestä 2, niin 8 + 2 = 10. Jäljellä on 3, siis 13.', function () { var a = ri(6, 9); return plus(a, ri(11 - a, 9)); }],
    ['p', 'Kolme lukua', 'Etsi ensin kymppipari. 7 + 3 + 4: seitsemän ja kolme on 10, siis 14.', function () { var a = ri(2, 8), c = ri(1, 9), t = 10 + c; return pot('Tee luku ' + t, '+', [num(a), num(10 - a), num(c)], [num(ri(1, 9)), num(ri(1, 9)), num(ri(1, 9))], t, a + ' + ' + (10 - a) + ' + ' + c + ' = ' + t + '.'); }],
    ['s', 'Luvut 0–20', 'Laske ensin, hyppää sitten. 8 + 5 = 13: hyppää lukuun 13.', function () { var a = ri(4, 12), b = ri(1, 19 - a), q = a + ' + ' + b; return line(q, a + b, 0, 20, 1, [0, 10, 20], true, q + ' = ' + (a + b) + '.'); }],
    ['m', 'Kympin kautta alas', 'Vähennä ensin kymppiin. 13 − 5: 13 − 3 = 10 ja vielä 2 pois, siis 8.', function () { var a = ri(11, 17); return minus(a, ri(a - 9, 9)); }],
    ['v', 'Yhtä paljon', 'Laske ensin se puoli, jolta ei puutu mitään. 5 + □ = 4 + 8: oikealla on 12, siis □ = 7.', function () { var s = ri(8, 18), a = ri(2, s - 2), c = ri(1, s - 1); return scale(a + ' + □', [1, a], c + ' + ' + (s - c), [0, s], s - a, 'Oikealla on ' + s + '. ' + a + ' + ' + (s - a) + ' = ' + s + '.'); }],
    ['m', 'Plussaa ja miinusta', 'Katso merkkiä: + lisää, − ottaa pois. 9 + 4 = 13, mutta 9 − 4 = 5.', function () { var a = ri(5, 14); return Math.random() < 0.5 ? plus(a, ri(2, Math.min(9, 20 - a))) : minus(a + 5, ri(2, 9)); }],
    ['x', 'Niityn juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };
  G[2] = { name: 'Maatila', places: [
    ['m', 'Yli täysien kymmenien', 'Täytä ensin täysi kymmen. 38 + 5: 38 + 2 = 40 ja vielä 3, siis 43.', function () { var a = ri(1, 8) * 10 + ri(5, 9); return plus(a, ri(11 - a % 10, 9), [a + 10, a + 1, a + 12]); }],
    ['k', 'Sataparit', 'Kymppiparit auttavat: 3 + 7 = 10, siis 30 + 70 = 100.', function () { var tens = Math.random() < 0.5; return pairs('Etsi parit, joista tulee 100', 100, some(1, tens ? 5 : 9, 4, function (a) { a *= tens ? 10 : 5; return [num(a), num(100 - a)]; })); }],
    ['s', 'Luvut 0–100', 'Katso ensin kymmenet, sitten ykköset. Keskellä on 50. 65 on 50 ja kolme väliä.', function () { var v = ri(1, 19) * 5; return tick(v, 0, 100, 5); }],
    ['m', 'Kertotaulut 2, 5 ja 10', 'Kertolasku on saman luvun yhteenlaskua: 3 · 5 = 5 + 5 + 5.', table([2, 5, 10])],
    ['m', 'Vähennys sataan asti', 'Vähennä osissa. 52 − 7: 52 − 2 = 50 ja vielä 5 pois, siis 45.', function () { var a = ri(3, 9) * 10 + ri(1, 6), b = Math.random() < 0.6 ? ri(a % 10 + 1, 9) : ri(1, 2) * 10 + ri(1, 9); return minus(a, b, [a - b + 10, a - b - 10, a - b + 1, a - b - 1]); }],
    ['p', 'Tulon tekijät', 'Mieti, minkä lukujen kertolaskusta tulos tulee. 15 = 3 · 5.', function () { var a = ri(2, 5), b = ri(3, 9); return pot('Tee luku ' + a * b, '·', [num(a), num(b)], some(2, 10, 4, num), a * b, a + ' · ' + b + ' = ' + a * b + '.'); }],
    ['v', 'Mikä kerrotaan?', 'Kokeile kertotaulua: mikä kertaa viisi on 35? 7 · 5 = 35, siis 7.', function () { var b = pick([2, 3, 4, 5, 10]), x = ri(2, 10); return scale('□ · ' + b, [b, 0], n(b * x), [0, b * x], x, x + ' · ' + b + ' = ' + b * x + '.'); }],
    ['m', 'Kertotaulut 3 ja 4', 'Nelosen taulu on kakkosen taulu kahdesti: 4 · 6 = 12 + 12.', table([3, 4])],
    ['s', 'Laske ja hyppää', 'Laske kymmenet ja ykköset erikseen. 32 + 45: 70 + 7.', function () { var a = ri(2, 9), b = ri(2, 18 - a), q = a * 5 + ' + ' + b * 5; return line(q, (a + b) * 5, 0, 100, 5, [0, 50, 100], true, q + ' = ' + (a + b) * 5 + '.'); }],
    ['v', 'Täydennä', 'Hyppää ensin täyteen kymmeneen. 47:stä 60:een: 3 ja 10, siis 13.', function () { var s = ri(4, 10) * 10, x = ri(4, 29); return scale(s - x + ' + □', [1, s - x], n(s), [0, s], x, s - x + ' + ' + x + ' = ' + s + '.', { wrong: [x + 10, x - 1, x + 1] }); }],
    ['m', 'Puolet ja tuplat', 'Puolita kymmenet ja ykköset erikseen. Puolet luvusta 46: 20 ja 3, siis 23.', function () { var a = ri(6, 50); return Math.random() < 0.5 ? ask('puolet luvusta ' + 2 * a, a, [a + 1, a - 1, a + 10, a + 5], a + ' + ' + a + ' = ' + 2 * a + ', siis puolet on ' + a + '.') : ask('tuplaa ' + a, 2 * a, [2 * a + 2, 2 * a - 2, 2 * a + 10, 2 * a - 10], a + ' + ' + a + ' = ' + 2 * a + '.'); }],
    ['x', 'Maatilan juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };
  G[3] = { name: 'Lampi', places: [
    ['m', 'Kertotaulut 6 ja 7', 'Pilko tuttuihin osiin. 7 · 6: 5 · 6 = 30 ja 2 · 6 = 12, siis 42.', table([6, 7])],
    ['a', 'Yhteenlasku allekkain', 'Aloita ykkösistä. Jos tulee kymmenen tai enemmän, vie muistinumero 1 seuraavaan sarakkeeseen. 368 + 275: 8 + 5 = 13, kirjoita 3 ja vie 1 muistiin.', function () { return hard(function () { return col('+', ri(125, 589), ri(115, 399)); }); }],
    ['s', 'Luvut 0–1000', 'Keskellä on 500. Mieti, kummalla puolella luku on. 650 on 500 ja kolme väliä.', function () { return tick(ri(1, 19) * 50, 0, 1000, 50); }],
    ['m', 'Kertotaulut 8 ja 9', 'Ysin taulu: kerro kymmenellä ja ota yksi kerta pois. 9 · 7 = 70 − 7.', table([8, 9])],
    ['a', 'Vähennys allekkain', 'Aloita ykkösistä. Jos ylempi numero on pienempi, lainaa kymmenen seuraavasta sarakkeesta. 52 − 38: 12 − 8 = 4 ja 4 − 3 = 1, siis 14.', function () { return hard(function () { return col('−', ri(410, 985), ri(115, 389)); }); }],
    ['p', 'Tulon tekijät', 'Käy kertotauluja läpi: 42 = 6 · 7.', function () { var a = ri(4, 9), b = ri(6, 9); return pot('Tee luku ' + a * b, '·', [num(a), num(b)], some(2, 10, 4, num), a * b, a + ' · ' + b + ' = ' + a * b + '.'); }],
    ['m', 'Jakolasku', 'Jakolasku on kertolasku toisin päin: 56 : 8 = 7, koska 8 · 7 = 56.', function () { return divide(2, 9); }],
    ['v', 'Mikä kerrotaan?', 'Kokeile kertotaulua, tai jaa: 42 : 7 = 6.', function () { var b = ri(6, 9), x = ri(3, 10); return scale('□ · ' + b, [b, 0], n(b * x), [0, b * x], x, x + ' · ' + b + ' = ' + b * x + '.'); }],
    ['a', 'Kertolasku allekkain', 'Kerro ensin ykköset, sitten kymmenet, sitten sadat. Lisää aina muistinumero. 24 · 3: 3 · 4 = 12, kirjoita 2, muistiin 1. 3 · 2 + 1 = 7, siis 72.', function () { return col('·', ri(24, 189), ri(3, 6)); }],
    ['m', 'Pyöristäminen', 'Katso seuraavaa numeroa: 0–4 pyöristää alas, 5–9 ylös. 347 lähimpään kymmeneen on 350.', function () { var u = pick([10, 100]), v = ri(2, 9) * 100 + ri(1, 9) * 10 + ri(1, 9), x = Math.round(v / u) * u; return ask(v + ' lähimpään ' + (u === 10 ? 'kymmeneen' : 'sataan'), x, [x + u, x - u, u === 10 ? Math.round(v / 100) * 100 : Math.round(v / 10) * 10], v % u === u / 2 ? 'Numero 5 pyöristää ylös: ' + n(x) + '.' : n(v) + ' on lähimpänä lukua ' + n(x) + '.', { unit: u }); }],
    ['s', 'Murto- ja desimaaliluvut', 'Kymmenesosa on 1/10 eli 0,1. Puolikas on 5/10 eli 0,5.', function () { var a = ri(1, 9), f = Math.random() < 0.5 ? fr(a, 10) : num(a / 10); return line(f.t, a / 10, 0, 1, 0.1, [0, 1], true, a + '/10 = ' + n(a / 10) + '.'); }],
    ['x', 'Lammen juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };
  G[4] = { name: 'Savanni', places: [
    ['m', 'Isot kertolaskut', 'Kerro ensin ilman nollia ja lisää nollat lopuksi. 6 · 40: 24 ja nolla, siis 240.', function () { var a = ri(3, 9), b = ri(3, 9), z = pick([10, 100]), x = a * b * z; return ask(a + ' · ' + n(b * z), x, [x * 10, x / 10, x + a * z, x - b * z], a + ' · ' + b + ' = ' + a * b + ' ja perään ' + (z === 10 ? 'yksi nolla' : 'kaksi nollaa') + '.', { unit: z }); }],
    ['k', 'Kokonaisen parit', 'Kymppiparit toimivat myös kymmenesosilla: 0,3 + 0,7 = 1.', function () { return Math.random() < 0.6 ? pairs('Etsi parit, joista tulee 1', 1, some(1, 5, 4, function (a) { return [num(a / 10), num((10 - a) / 10)]; })) : pairs('Etsi parit, joista tulee 1', 1, mix([[1, 4], [1, 3], [2, 5], [1, 6], [3, 8], [1, 5]]).slice(0, 4).map(function (f) { return [fr(f[0], f[1]), fr(f[1] - f[0], f[1])]; })); }],
    ['m', 'Jakojäännös', 'Etsi suurin luku, joka mahtuu. 17 : 5: 3 · 5 = 15, ja 2 jää yli.', function () { var b = ri(3, 9), x = ri(2, 9), j = ri(1, b - 1), a = b * x + j, f = function (q, r) { return { t: q + ', jää ' + r, v: q + r / 100 }; }; return ask(a + ' : ' + b, f(x, j), [f(x + 1, j), f(x, j === 1 ? 2 : j - 1), f(x - 1, j), f(x, j + 1)], x + ' · ' + b + ' = ' + x * b + ' ja ' + a + ' − ' + x * b + ' = ' + j + '.', { near: function (k) { return f(x + k, j); } }); }],
    ['a', 'Desimaaliluvut allekkain', 'Pilkut tulevat allekkain. Laske sitten kuten kokonaisluvuilla. 1,5 + 2,7: 5 + 7 = 12, kirjoita 2, muistiin 1. 1 + 2 + 1 = 4, siis 4,2.', function () { return hard(function () { var d = ri(1, 2); return d === 1 ? col('+', ri(125, 689), ri(115, 299), 1) : col('+', ri(1250, 6890), ri(1150, 2990), 2); }); }],
    ['s', 'Luvut 0–10\u00a0000', 'Arvioi ensin: onko luku yli vai alle puolivälin 5\u00a0000? 6\u00a0500 on 5\u00a0000 ja kolme väliä.', function () { return tick(ri(1, 19) * 500, 0, 10000, 500); }],
    ['a', 'Jakolasku paloina', 'Jaa numero kerrallaan vasemmalta. Se mikä jää yli, siirtyy seuraavan numeron eteen kymmeninä. 72 : 3: 7 : 3 on 2, yli jää 1. 12 : 3 = 4, siis 24.', function () { var b = ri(3, 8); return col(':', b * ri(34, 245), b); }],
    ['m', 'Murtoluvut', 'Kun nimittäjät ovat samat, laske vain osoittajat: 2/7 + 3/7 = 5/7.', function () { var d = pick([5, 7, 8, 9]), a = ri(1, d - 2), b = ri(1, d - 1 - a), p = Math.random() < 0.5, s = a + b; return p ? ask(a + '/' + d + ' + ' + b + '/' + d, fr(s, d), [fr(s, 2 * d), fr(s + 1, d), fr(Math.abs(a - b) || s + 2, d)], 'Osoittajat yhteen: ' + a + ' + ' + b + ' = ' + s + '. Nimittäjä ' + d + ' pysyy.', { pic: ['bar', s, d], near: function (k) { return fr(s + k, d); } }) : ask(s + '/' + d + ' − ' + b + '/' + d, fr(a, d), [fr(a + 1, d), fr(s, d), fr(a, 2 * d)], 'Osoittajat: ' + s + ' − ' + b + ' = ' + a + '. Nimittäjä ' + d + ' pysyy.', { pic: ['bar', a, d], near: function (k) { return fr(a + k, d); } }); }],
    ['p', 'Desimaalit pataan', 'Etsi ensin luvut, joista tulee kokonainen: 0,6 + 0,4 = 1.', function () { var a = ri(1, 9), c = ri(2, 19), t = (10 + c) / 10; return pot('Tee luku ' + n(t), '+', [num(a / 10), num((10 - a) / 10), num(c / 10)], [num(ri(1, 9) / 10), num(ri(1, 9) / 10), num(ri(11, 19) / 10)], t, n(a / 10) + ' + ' + n((10 - a) / 10) + ' + ' + n(c / 10) + ' = ' + n(t) + '.'); }],
    ['a', 'Desimaalien vähennys', 'Pilkut allekkain ja aloita oikealta. Lainaa tarvittaessa. 5,2 − 3,8: 12 − 8 = 4 ja 4 − 3 = 1, siis 1,4.', function () { return hard(function () { return col('−', ri(410, 985), ri(115, 389), pick([1, 2])); }); }],
    ['v', 'Kertolasku ensin', 'Laske kertolasku ennen yhteenlaskua: 3 · 4 + □ on 12 + □.', function () { var a = ri(3, 9), b = ri(3, 9), x = ri(3, 15), s = a * b + x; return scale(a + ' · ' + b + ' + □', [1, a * b], n(s), [0, s], x, a + ' · ' + b + ' = ' + a * b + ', ja ' + a * b + ' + ' + x + ' = ' + s + '.'); }],
    ['s', 'Desimaaliluvut 0–2', 'Kymmenesosat ovat yhden kokonaisen jälkeen: 1,3 on kolme väliä ykkösestä.', function () { var a = ri(1, 19); if (a === 10) a = 11; return line(n(a / 10), a / 10, 0, 2, 0.1, [0, 1, 2], true, 'Luku ' + n(a / 10) + ' on tässä.'); }],
    ['x', 'Savannin juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };
  var EQ = [[1, 2], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 10], [3, 10], [7, 10]];
  G[5] = { name: 'Viidakko', places: [
    ['m', 'Isot luvut', 'Laske tuhannet kuin ne olisivat ykkösiä: 40 tuhatta · 3 = 120 tuhatta.', function () { if (Math.random() < 0.5) { var a = ri(2, 9), z = pick([1000, 10000]), b = ri(2, z === 10000 ? Math.min(12, Math.floor(100 / a)) : 12), x = a * b * z; return ask(n(b * z) + ' · ' + a, x, [x * 10, x / 10, x + z, x - b * z], b + ' · ' + a + ' = ' + a * b + ', ja nollat perään.', { unit: z }); } var c = ri(12, 60) * 10000, d = ri(5, 39) * 10000; return ask(n(c) + ' + ' + n(d), c + d, [c + d + 100000, c + d - 10000, c + d / 10], n(c / 1000) + ' tuhatta + ' + n(d / 1000) + ' tuhatta = ' + n((c + d) / 1000) + ' tuhatta.', { unit: 10000 }); }],
    ['s', 'Nollasta miljoonaan', 'Puolivälissä on 500\u00a0000. Yksi väli on 50\u00a0000. 650\u00a0000 on 500\u00a0000 ja kolme väliä.', function () { return tick(ri(1, 19) * 50000, 0, 1000000, 50000); }],
    ['m', 'Laventaminen ja supistaminen', 'Kerro tai jaa osoittaja ja nimittäjä samalla luvulla. Murtoluvun arvo ei muutu. 1/2 = 3/6.', function () { var f = pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5]]), k = ri(2, 5), a = f[0], b = f[1], up = Math.random() < 0.5, big = fr(a * k, b * k), small = fr(a, b), w = up ? [fr(a + k, b + k), fr(a * k, b * k + 1), fr(a * k + 1, b * k)] : [fr(a + 1, b + 1), fr(a, b + 1), fr(a, b * k)]; return ask('yhtä suuri kuin ' + (up ? small : big).t, up ? big : small, w, a + ' · ' + k + ' = ' + a * k + ' ja ' + b + ' · ' + k + ' = ' + b * k + '.', { pic: ['bar', a, b], near: function (j) { return fr(a + Math.abs(j), b + Math.abs(j) + 2); } }); }],
    ['k', 'Sama luku, eri asu', 'Prosentti on sadasosa: 1/4 = 25/100 = 25 % = 0,25.', function () { return pairs('Etsi yhtä suuret', null, mix(EQ).slice(0, 4).map(function (f) { var v = round(f[0] / f[1]); return mix([fr(f[0], f[1]), pct(round(v * 100)), num(v)]).slice(0, 2); })); }],
    ['m', 'Desimaaliluvun kertominen', 'Kerro ensin kuin pilkkua ei olisi. 4 · 0,6: 4 · 6 = 24 kymmenesosaa, siis 2,4.', function () { var a = ri(2, 9), b = ri(2, 19); if (b === 10) b = 12; return ask(a + ' · ' + n(b / 10), a * b / 10, [a * b, a * b / 100, (a * b + a) / 10, (a * b - a) / 10], a + ' · ' + b + ' = ' + a * b + ' kymmenesosaa, siis ' + n(a * b / 10) + '.', { unit: 0.1 }); }],
    ['a', 'Desimaaliluku allekkain', 'Kerro kuten kokonaisluvut. Tuloksessa on yhtä monta desimaalia kuin kerrottavassa. 1,24 · 3: 124 · 3 = 372, siis 3,72.', function () { return col('·', ri(124, 899), ri(3, 9), ri(1, 2)); }],
    ['m', 'Prosentit', '10 % on kymmenesosa. Siitä saat muut: 30 % on kolme kertaa 10 %.', function () { var p = pick([10, 20, 25, 30, 50, 75]), b = ri(1, 12) * 20, x = b * p / 100, h = p % 25 === 0 ? (p === 50 ? '50 % on puolet.' : p === 25 ? '25 % on neljäsosa.' : '75 % on kolme neljäsosaa.') : '10 % on ' + n(b / 10) + '.'; return ask(p + '\u00a0% luvusta ' + b, x, [x * 2, x / 2, b - x, x + b / 10, x + 5], h + ' Siis ' + p + ' % on ' + n(x) + '.', { pic: ['bar', p / 5 / gcd(p / 5, 20), 20 / gcd(p / 5, 20)] }); }],
    ['p', 'Kokoa kokonainen', 'Muuta kaikki samaan muotoon: 1/2 = 50 %, 0,25 = 25 %.', function () { var s = pick([[50, 25, 25], [50, 30, 20], [40, 50, 10], [25, 75], [60, 40], [20, 80], [10, 20, 70]]), as = function (v, i) { return i % 3 === 0 ? pct(v) : i % 3 === 1 ? low(v, 100) : num(v / 100); }, z = ri(0, 2); return pot('Tee tasan 1', '+', s.map(function (v, i) { return as(v, i + z); }), some(1, 9, 6 - s.length, function (v, i) { return as(v * 10, i + z); }), 1, s.join(' % + ') + ' % = 100 % = 1.'); }],
    ['v', 'Yhtälö', 'Ota ensin pois se, mikä on lisätty. 3 · □ + 4 = 19: 3 · □ = 15, siis □ = 5.', function () { var a = ri(2, 6), x = ri(2, 10), b = ri(1, 12), s = a * x + b; return scale(a + ' · □ + ' + b, [a, b], n(s), [0, s], x, s + ' − ' + b + ' = ' + a * x + ', ja ' + a * x + ' : ' + a + ' = ' + x + '.'); }],
    ['m', 'Alennus', 'Laske ensin alennus ja vähennä se hinnasta. 80 €, alennus 25 %: 80 − 20 = 60 €.', function () { var p = pick([10, 20, 25, 50]), h = ri(2, 12) * 20, x = h * (100 - p) / 100; return ask(n(h) + ' €, alennus ' + p + ' %', x, [h * p / 100, h - p, x + h / 10, x - h / 20], 'Alennus on ' + n(h * p / 100) + ' €. ' + n(h) + ' − ' + n(h * p / 100) + ' = ' + n(x) + ' €.', { f: eur, unit: 2 }); }],
    ['s', 'Prosentit ja murtoluvut', 'Puolikas on 50 %. Neljäsosa on 25 %.', function () { var v = ri(1, 19) * 5, f = Math.random() < 0.5 ? pct(v) : low(v, 100); return line(f.t, v / 100, 0, 1, 0.05, [0, 0.5, 1], true, low(v, 100).t + ' = ' + v + ' % = ' + n(v / 100) + '.'); }],
    ['x', 'Viidakon juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };
  G[6] = { name: 'Pohjola', places: [
    ['s', 'Negatiiviset luvut', 'Nollan vasemmalla puolella ovat miinusluvut: −8 on pienempi kuin −3.', function () { var a = ri(-9, 9), b = ri(-9, 9); if (Math.abs(a + b) > 10 || Math.random() < 0.3) return tick(a || -4, -10, 10, 1); var q = n(a) + (b < 0 ? ' − ' + -b : ' + ' + b); return line(q, a + b, -10, 10, 1, [-10, 0, 10], true, q + ' = ' + n(a + b) + '.'); }],
    ['m', 'Laske miinusluvuilla', 'Plus vie lukusuoralla oikealle, miinus vasemmalle. −3 + 5 = 2.', function () { var a = -ri(2, 15), b = ri(2, 18), p = Math.random() < 0.6, x = p ? a + b : a - b; return ask(n(a) + (p ? ' + ' : ' − ') + b, x, [-x, a - b, a + b, x + 1, -a + b], 'Aloita luvusta ' + n(a) + ' ja siirry ' + b + (p ? ' oikealle' : ' vasemmalle') + ': ' + n(x) + '.', { neg: true }); }],
    ['k', 'Nollaparit', 'Vastaluvut kumoavat toisensa: 7 + (−7) = 0.', function () { return pairs('Etsi parit, joista tulee 0', 0, some(1, 12, 4, function (a) { return [num(a), num(-a)]; })); }],
    ['a', 'Desimaaliluvun jakaminen', 'Jaa numero kerrallaan. Kun tulet pilkulle, kirjoita pilkku myös vastaukseen. 7,2 : 3: 7 : 3 on 2, yli jää 1. 12 : 3 = 4, siis 2,4.', function () { var b = ri(3, 9); return col(':', b * ri(34, 185), b, pick([1, 2])); }],
    ['m', 'Laskujärjestys', 'Ensin sulkeet, sitten kerto- ja jakolasku, lopuksi plus ja miinus. 2 + 3 · 4 = 2 + 12 = 14.', function () { var a = ri(3, 12), b = ri(2, 9), c = ri(2, 8); if (Math.random() < 0.5) return ask(a + ' + ' + b + ' · ' + c, a + b * c, [(a + b) * c, a + b + c, a * b + c], 'Kertolasku ensin: ' + b + ' · ' + c + ' = ' + b * c + '. Sitten ' + a + ' + ' + b * c + ' = ' + (a + b * c) + '.'); return ask('(' + a + ' + ' + b + ') · ' + c, (a + b) * c, [a + b * c, a * c + b, (a + b) * c + c], 'Sulkeet ensin: ' + a + ' + ' + b + ' = ' + (a + b) + '. Sitten ' + (a + b) + ' · ' + c + ' = ' + (a + b) * c + '.'); }],
    ['v', 'Tuntematon molemmilla puolilla', 'Ota molemmilta puolilta pois yhtä paljon. Vaaka pysyy tasan. 3 · □ + 2 = □ + 8: 2 · □ = 6, siis □ = 3.', function () { var c = ri(1, 3), a = c + ri(1, 3), x = ri(2, 9), b = ri(1, 9), d = (a - c) * x + b, k = a - c; return scale(a + ' · □ + ' + b, [a, b], (c === 1 ? '□' : c + ' · □') + ' + ' + d, [c, d], x, 'Ota pois ' + (c === 1 ? '□' : c + ' · □') + ' ja ' + b + ': ' + (k === 1 ? '□' : k + ' · □') + ' = ' + (d - b) + ', siis □ = ' + x + '.'); }],
    ['m', 'Erinimiset murtoluvut', 'Lavenna ensin samannimisiksi. 1/2 + 1/3 = 3/6 + 2/6 = 5/6.', function () { var f = pick([[1, 2, 1, 3], [1, 2, 1, 4], [1, 3, 1, 4], [2, 3, 1, 4], [1, 2, 1, 5], [2, 5, 1, 2], [1, 3, 1, 6], [3, 4, 1, 6], [1, 2, 3, 8], [2, 3, 1, 5], [1, 4, 2, 5]]), a = f[0], b = f[1], c = f[2], d = f[3], L = b * d / gcd(b, d), x = a * L / b, y = c * L / d, p = x < y || Math.random() < 0.5, s = p ? x + y : x - y; if (s === 0) { p = true; s = x + y; } return ask(a + '/' + b + (p ? ' + ' : ' − ') + c + '/' + d, low(s, L), [fr(a + c, b + d), fr(s + 1, L), fr(Math.abs(a - c) || 1, L), fr(s, L * 2)], 'Lavenna: ' + x + '/' + L + (p ? ' + ' : ' − ') + y + '/' + L + ' = ' + s + '/' + L + '.', { near: function (k) { return fr(s + k, L); } }); }],
    ['p', 'Plussat ja miinukset', 'Laske plussat ja miinukset erikseen. 8 + 2 − 3: 8 + 2 = 10 ja 10 − 3 = 7.', function () { var a = ri(3, 12), b = -ri(2, 9), c = ri(-6, 6) || 4, t = a + b + c; return pot('Tee luku ' + n(t), '+', [num(a), num(b), num(c)], [num(ri(1, 9)), num(-ri(1, 9)), num(-ri(2, 12))], t, n(a) + ' + ' + par(b) + ' + ' + par(c) + ' = ' + n(t) + '.'); }],
    ['m', 'Montako prosenttia?', 'Vertaa kokonaiseen: 15 luvusta 60 on 15/60 = 1/4 = 25 %.', function () { var p = pick([5, 10, 20, 25, 30, 40, 50, 60, 75, 80]), b = ri(1, 10) * 20, a = b * p / 100, f = low(a, b); return ask('montako % on ' + n(a) + ' luvusta ' + b, pct(p), [pct(p + 10), pct(p * 2), pct(100 - p), pct(p / 2)], n(a) + '/' + b + ' = ' + f.t + ' = ' + p + ' %.', { near: function (k) { return pct(p + 5 * k); } }); }],
    ['a', 'Allekkain kaikin keinoin', 'Katso merkkiä. Plus, miinus ja kerto alkavat oikealta, jako vasemmalta.', function () { var d = ri(0, 2), b = ri(6, 9); return pick([function () { return col('+', ri(2350, 7890), ri(1250, 1990), d); }, function () { return col('−', ri(4100, 9850), ri(1150, 3890), d); }, function () { return col('·', ri(1240, 8990), b, d); }, function () { return col(':', b * ri(134, 985), b, d); }])(); }],
    ['v', 'Jako ja prosentti', 'Tee päinvastoin: jos □ : 4 = 15, niin □ = 15 · 4.', function () { var f = pick([[2, 50], [4, 25], [5, 20], [10, 10]]), s = ri(3, 15), x = s * f[0]; return Math.random() < 0.5 ? scale('□ : ' + f[0], [1 / f[0], 0], n(s), [0, s], x, s + ' · ' + f[0] + ' = ' + x + '.', { wrong: [x + f[0], s + f[0], x - f[0], x * 2] }) : scale(f[1] + ' % · □', [1 / f[0], 0], n(s), [0, s], x, f[1] + ' % on 1/' + f[0] + ', siis ' + s + ' · ' + f[0] + ' = ' + x + '.', { wrong: [x + f[0], s * 2 + 1, x - f[0], x * 2] }); }],
    ['x', 'Revontulten juhla', 'Kaikkea oppimaasi sekaisin. Mieti joka kerta, mikä keino sopii.']
  ] };

  // The kinds one grade's last place goes through in turn.
  function kinds(g) {
    var out = [];
    G[g].places.forEach(function (p) { if (p[0] !== 'x' && out.indexOf(p[0]) < 0) out.push(p[0]); });
    return out;
  }
  function make(g, i, nth) {
    var p = G[g].places[i];
    if (p[0] === 'x') {
      var all = kinds(g), want = all[(nth || 0) % all.length];
      p = pick(G[g].places.filter(function (q) { return q[0] === want; }));
    }
    return p[3]();
  }
  function key(t) {
    if (t.m === 'a') return t.a + t.op + t.b + ',' + t.d;
    if (t.m === 'v') return t.l + '=' + t.r;
    if (t.m === 'm' || t.m === 's') return t.m + t.q;
    return t.m + t.q + t.tiles.map(function (x) { return x.t; }).sort().join(' ');
  }

  // ---- in columns: every digit the player writes, in order ----
  // Columns count from the right (0 = last digit), for ':' from the left.
  // A step: { c: column, x: the digit, say: how to get it, carry: [column, digit], top: {column: text}, work: text }
  function steps(t) {
    var out = [], a = String(t.a).split('').map(Number), b = String(t.b).split('').map(Number), i, c = 0, s;
    if (t.op === ':') {
      var rest = 0, whole = a.length - t.d;
      for (i = 0; i < a.length; i++) {
        s = rest * 10 + a[i];
        var x = Math.floor(s / t.b), left = s % t.b;
        if (out.length || x || i >= whole - 1) out.push({ c: i, x: x, say: x + ' · ' + t.b + ' = ' + x * t.b + (left ? ', yli jää ' + left : '') + '.', work: s + ' − ' + x * t.b + ' = ' + left, now: s });
        rest = left;
      }
      return out;
    }
    a.reverse(); b.reverse();
    var total = t.op === '+' ? t.a + t.b : t.op === '−' ? t.a - t.b : t.a * t.b, len = Math.max(String(total).length, t.d + 1);
    for (i = 0; i < len; i++) {
      var p = a[i] || 0, q = b[i] || 0, st = { c: i }, had = c;
      if (t.op === '−') {
        if (p < q) {
          var j = i + 1;
          st.top = {};
          while (!a[j]) { a[j] = 9; st.top[j] = '9'; j++; }
          a[j]--; st.top[j] = String(a[j]);
          p += 10; st.top[i] = String(p);
          st.say = 'Lainaa kymmenen: ' + p + ' − ' + q + ' = ' + (p - q) + '.';
        } else st.say = p + ' − ' + q + ' = ' + (p - q) + '.';
        st.x = p - q;
      } else {
        s = (t.op === '+' ? p + q : p * t.b) + c;
        st.x = s % 10; c = Math.floor(s / 10);
        if (i >= a.length && (t.op === '·' || i >= b.length)) st.say = 'Muistinumero ' + had + ' tulee alas.';
        else st.say = (t.op === '+' ? p + ' + ' + q : p + ' · ' + t.b) + (had ? ' + ' + had : '') + ' = ' + s + (s > 9 && i < len - 1 ? '. Kirjoita ' + st.x + ', muistiin ' + c + '.' : '.');
        if (c && i < len - 1) st.carry = [i + 1, c];
      }
      out.push(st);
    }
    return out;
  }

  return { GRADES: G, make: make, key: key, kinds: kinds, steps: steps, same: same, n: n };
})();
