'use strict';
// The twelve courses. A course is drawn from left to right with a pen: every call goes on from
// where the last one ended. Lengths in metres. `par` is the time (s) for the clock star.
function pen() {
  const t = { x: 0, y: 0, lines: [[[-14, 3], [-14, 0], [0, 0]]], loops: [], water: [], items: [], checks: [], finish: 0, finishY: 0 };
  const line = () => t.lines[t.lines.length - 1];
  const to = (x, y) => { t.x = x; t.y = y; line().push([x, y]); };
  const curve = (w, f, n = Math.max(6, Math.ceil(w * 2))) => {
    const x = t.x, y = t.y;
    for (let i = 1; i <= n; i++) to(x + w * i / n, y + f(i / n));
  };
  const p = {
    t,
    flat: w => (to(t.x + w, t.y), p),
    slope: (w, h) => (to(t.x + w, t.y + h), p),
    rise: (w, h) => (curve(w, u => h * (1 - Math.cos(Math.PI * u)) / 2), p),   // a soft S up or down
    hill: (w, h) => (curve(w, u => h * (1 - Math.cos(2 * Math.PI * u)) / 2), p),
    kick: (w, h) => (curve(w, u => h * u * u), p),                             // a ramp, steepest at its lip
    land: (w, h) => (curve(w, u => -h * (1 - (1 - u) * (1 - u))), p),          // down, soft at the foot
    step: h => (to(t.x + (h > 0 ? 0.5 * h : 0.04), t.y + h), p),               // a ledge up or an edge down
    log: r => {
      const first = line().length;
      curve(2 * r, u => r * Math.sin(Math.PI * u), 8);
      // Mark the end point of each wooden segment with the same sound identity.
      for (const point of line().slice(first)) point.wood = first;
      return p;
    },
    // Water between two banks; the far one is `h` higher or lower.
    gap: (w, h = 0) => {
      const x0 = t.x, y = Math.min(t.y, t.y + h) - 1.8;
      line().push([x0, y - 3]);
      t.lines.push([[x0 + w, y - 3]]);
      to(x0 + w, t.y + h);
      t.water.push({ x0: x0, x1: x0 + w, y });
      return p;
    },
    loop: r => { t.loops.push({ x: t.x + r + 1, y: t.y, r }); return p.flat(2 * r + 2); },
    // A roof over the next `w` metres, its underside `h` above the pen.
    roof: (w, h, lead = 0) => {
      const x = t.x + lead, y = t.y + h;
      t.lines.unshift([[x, y + 1.2], [x, y], [x + w, y], [x + w, y + 1.2], [x, y + 1.2]]);
      return p;
    },
    // A sausage, `dx` metres on from the pen and `h` above it.
    item: (dx = 0, h = 0.8) => (t.items.push([t.x + dx, t.y + h]), p),
    check: () => (p.flat(2), t.checks.push([t.x, t.y]), p.flat(5)),
    end: () => { p.flat(4); t.finish = t.x; t.finishY = t.y; p.flat(14); line().push([t.x, t.y + 3]); return t; },
  };
  return p;
}

const COURSES = [
  { name: 'Mökkitie', look: 'kesa', par: 24, hint: 'Pidä kaasua. Nojaa eteen, jos keula nousee.', make: p => p
    .flat(12).item().hill(12, 1).item(0).hill(14, 1.6).item(-7, 2.6).flat(6).rise(12, 2.5).item().flat(6).rise(12, -2.5).item().hill(10, 0.8).flat(6)
    .check().hill(16, 2.2).item(-8, 3.1).flat(8).rise(10, -2).flat(4).item().rise(14, 3).hill(9, .7).item().hill(9, .7).flat(5) },
  { name: 'Töyssypelto', look: 'kesa', par: 31, hint: 'Ilmassa voit kallistaa pyörää. Laskeudu molemmille renkaille.', make: p => p
    .flat(12).item().hill(5, 0.5).hill(5, 0.6).hill(5, 0.7).item().flat(8).kick(6, 0.8).item(3, 0.9).land(8, 0.8).flat(8)
    .check().hill(10, .9).hill(10, .9).item(-5, 1.8).hill(10, .9).item().flat(8).rise(8, 2).flat(5).kick(6, .4).item(3, .9).land(14, 2.4).flat(8)
    .check().hill(4, .4).hill(4, .45).hill(4, .5).item().flat(8).kick(6, 1.3).item(4, 1).step(-1.3).flat(14).hill(10, 1.8).item(-5, 2.7).flat(5) },
  { name: 'Ojan yli', look: 'kesa', par: 21, hint: 'Ota vauhtia: ojaan ei saa pudota.', make: p => p
    .flat(16).item().kick(5, 0.9).item(1.6, 1.4).gap(3.2, -0.3).land(6, 0.6).flat(12)
    .check().flat(12).kick(6, 1.3).item(2.5, 1.7).gap(5, -0.5).land(7, 0.8).item(2).flat(10)
    .check().flat(14).kick(6, 1.4).item(3.5, 2).gap(7, -0.6).land(8, 0.8).item(1).flat(4) },
  { name: 'Tukkitie', look: 'metsa', par: 24, hint: 'Nosta keula tukin yli: nojaa taakse ja kaasuta.', make: p => p
    .flat(12).log(.3).flat(5).item(-2.5).log(.35).flat(5).log(.4).flat(4).item(0)
    .check().rise(10, 3).log(.3).flat(3).log(.3).item(1.5).flat(4).rise(10, -3).flat(6)
    .check().step(.4).flat(5).item(-2).step(.45).flat(6).log(.4).flat(5).item(0).step(-.9).flat(8).item(-3) },
  { name: 'Silmukka', look: 'metsa', par: 22, hint: 'Pidä kaasu pohjassa silmukassa.', make: p => p
    .flat(26).item(3.6, 4.4).loop(2.6).flat(12).item()
    .check().rise(10, 3).flat(4).rise(12, -3).flat(16).item(4, 5.2).loop(3).flat(6).kick(5, 1).item(3, 1.3).land(8, 1).flat(6).item() },
  { name: 'Kallioportaat', look: 'kallio', par: 26, hint: 'Hiljaa hyvä tulee: jarru pohjassa pyörä peruuttaa.', make: p => p
    .flat(10).step(.45).flat(4).item(-2).step(.5).flat(4).step(.55).flat(5).item(-2)
    .check().slope(8, 5).flat(4).item(-1).step(-1).flat(4).step(-1.2).flat(4).item(-2).step(-1.4).flat(7)
    .check().slope(7, 5.5).flat(3).step(.5).flat(4).item(-1).land(9, 5).flat(8).item(-3) },
  { name: 'Matala luola', look: 'luola', par: 25, hint: 'Varo kattoa: älä nosta keulaa.', make: p => p
    .flat(10).roof(14, 2.3, 1).flat(16).item(-7, .6).hill(8, .8).item(-4, 1.4).roof(12, 2.6, 4).flat(6).log(.25).flat(5).log(.3).flat(6)
    .check().rise(8, -3).roof(10, 2.2, 1).flat(5).item(0, .6).flat(7).kick(4, .8).item(2, .8).gap(3.2, -.2).land(5, .6).flat(6).roof(8, 2.2).flat(9).item(-4, .6)
    .check().rise(9, 4).flat(3).step(.5).flat(3.5).step(.55).flat(5).item(-1) },
  { name: 'Laiturit', look: 'meri', par: 29, hint: 'Laiturit ovat lyhyitä. Laskeudu suorassa.', make: p => p
    .flat(14).kick(4, .6).gap(3).flat(6).item(-3).gap(2.2, -.25).flat(6).gap(2.4, -.25).flat(7).item(-3).gap(3, -.5).flat(8)
    .check().flat(4).step(.55).flat(3).step(.55).flat(10).kick(5, 1).item(3, 1.2).gap(5.5, -.6).flat(9).step(.4).flat(6).item(-2).gap(3, -.6).flat(6).gap(2.4, -.2).flat(8)
    .check().flat(12).kick(5, 1.9).item(4, 2).gap(8, -1).flat(13).item(-3) },
  { name: 'Jyrkänne', look: 'kallio', par: 31, hint: 'Nojaa eteen jyrkässä ylämäessä.', make: p => p
    .flat(14).rise(12, 7).flat(4).item(-1).land(10, 6).flat(8).slope(7, 6).item(1).flat(5)
    .check().step(-1.5).flat(5).step(-1.8).item(4).flat(8).kick(5, 1.6).item(2, 1.2).step(-2.6).flat(12)
    .check().flat(6).rise(10, 8).flat(3).log(.35).flat(4).item(-1).land(14, 9).flat(6).hill(6, 1.2).item(-3, 2).flat(4) },
  { name: 'Yösaha', look: 'yo', par: 30, hint: 'Tukkeja, rakoja ja askelmia peräkkäin.', make: p => p
    .flat(10).log(.4).flat(2.5).log(.4).flat(2.5).log(.45).item(1.5).flat(6).step(.5).flat(4).gap(2.2, -.3).flat(5).item(-2)
    .check().flat(4).step(.55).flat(3).step(.55).flat(3).item(-1).gap(2.6, -.8).flat(5).log(.45).flat(6).item(-2)
    .check().slope(6, 4.5).flat(2.5).log(.35).flat(4).item(-1).gap(4, -2.5).flat(8).kick(4, 1).item(2.4, 1).gap(4.5, -.8).flat(10) },
  { name: 'Tuplasilmukka', look: 'yo', par: 42, hint: 'Vauhti ei saa loppua kesken.', make: p => p
    .flat(28).item(4, 5.2).loop(3).flat(3).loop(2.4).flat(10).item(-3)
    .check().rise(10, 5).flat(4).item().land(14, 5).flat(6).item(4.4, 6).loop(3.4).flat(3).kick(5, 1.2).item(3, 1.6).gap(6, -.6).land(8, .8).flat(8)
    .check().step(.5).flat(4).log(.4).flat(22).loop(2.6).item(-3.6, 4.4).flat(2).kick(5, 1.3).item(3, 1.6).gap(6.5, -.6).flat(10) },
  { name: 'Kuninkaan kivet', look: 'talvi', par: 46, hint: 'Kaikki opittu yhdellä radalla.', make: p => p
    .flat(10).step(.45).flat(3.5).step(.5).flat(3.5).step(.55).flat(4).item(-2).gap(2.4, -.3).flat(4).gap(2.6, -.4).flat(6).item(-3)
    .check().slope(7, 6).flat(3).item(-1).step(-1.6).flat(4).step(-1.8).flat(6).item(-3).roof(9, 2.2, 1).log(.35).flat(4).log(.35).flat(6)
    .check().flat(20).item(4, 5.2).loop(3).flat(2).kick(6, 1.6).item(4, 1.9).gap(8.5, -1).flat(10)
    .check().rise(10, 8).flat(2.5).log(.4).flat(3).item(-1).gap(3.5, -1.5).flat(4).item(-2).step(-2).flat(7).kick(4, 1).gap(5, .2).flat(6).item(-3) },
];

function buildCourse(n) {
  const c = COURSES[n], t = c.make(pen()).end();
  return { ...c, ...t, n, ground: makeGround(t.lines, t.loops, t.water) };
}
