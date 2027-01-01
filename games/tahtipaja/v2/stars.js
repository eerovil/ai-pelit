'use strict';
// Tähtipaja v2: the stars of the map and the system each one has. A star's number decides everything, so the same
// star is always the same. Number 0 is the player's home, then come real systems, then invented ones.
// Real ones have the right number, order and rough warmth of planets; the distances are stretched or squeezed.
// planets: [name, type, distance, mass, more]; like and lum: see `seems` in world.js.
const REAL = [
  { name: 'Proxima Centauri', away: '4,2 valovuotta', view: 110, star: { like: 200, lum: 13 }, about: 'Aurinkoa lähin tähti. Sen planeetta b saa valoa melkein kuin Maa, mutta vuosi kestää vain 11 päivää.',
    planets: [['b', 'vesi', 30, 2.1, { water: 0.4 }]] },
  { name: 'TRAPPIST‑1', away: '41 valovuotta', view: 150, star: { like: 180, lum: 31 }, about: 'Pieni punainen tähti ja seitsemän Maan kokoista planeettaa. Muutamalla voisi olla vettä.',
    planets: [['b', 'kivi', 18, 0.7], ['c', 'kivi', 24.7, 0.7], ['d', 'kivi', 34.8, 0.35], ['e', 'vesi', 45.5, 0.55], ['f', 'vesi', 60, 0.65], ['g', 'vesi', 73, 0.7], ['h', 'kivi', 98, 0.3]] },
  { name: '51 Pegasi', away: '50 valovuotta', view: 60, star: { like: 2200 }, about: 'Ensimmäinen Auringon kaltainen tähti, jolta löytyi planeetta. Kaasujätti kiertää sen ihan vieressä ja on tulikuuma.',
    planets: [['b', 'kaasu', 10, 5, { warm: 600, ring: 0 }]] },
  { name: 'HR 8799', away: '133 valovuotta', view: 260, star: { like: 3000 }, about: 'Neljä nuorta kaasujättiä, kaikki Jupiteria painavampia. Ne hehkuvat vielä syntymänsä kuumuutta.',
    planets: [['e', 'kaasu', 38, 6, { warm: 800, ring: 0 }], ['d', 'kaasu', 64, 6, { warm: 850, ring: 0 }], ['c', 'kaasu', 104, 6, { warm: 850, ring: 0 }], ['b', 'kaasu', 170, 5, { warm: 750, ring: 0 }]] },
  { name: 'Kepler‑16', away: '245 valovuotta', view: 190, star: { m: 1500, like: 1400, lum: 0.9 }, twin: { m: 450, like: 420 }, about: 'Planeetta, jonka taivaalla on kaksi aurinkoa. Siellä on hyytävän kylmä.',
    planets: [['b', 'kaasu', 50, 3]] },
  { name: 'Kepler‑186', away: '580 valovuotta', view: 180, star: { like: 1000, lum: 7.4 }, about: 'Viisi planeettaa. Uloin niistä oli ensimmäinen löydetty Maan kokoinen planeetta, jolla vesi voisi pysyä sulana.',
    planets: [['b', 'kivi', 18, 1.2], ['c', 'kivi', 25, 1.5], ['d', 'kivi', 36, 1.8], ['e', 'kivi', 50, 1.6], ['f', 'vesi', 118, 1.7, { warm: 80 }]] },
  { name: 'Kepler‑90', away: '2 800 valovuotta', view: 250, star: { like: 2400, lum: 12 }, about: 'Kahdeksan planeettaa kuten meillä: pienet sisällä ja isot ulkona, mutta kaikki ainakin yhtä lähellä tähteään kuin Maa Aurinkoa.',
    planets: [['b', 'kivi', 14, 0.9], ['c', 'kivi', 18.5, 0.8], ['i', 'kivi', 24.5, 0.9], ['d', 'kaasu', 40, 1, { ring: 0 }], ['e', 'kaasu', 56, 1, { ring: 0 }], ['f', 'kaasu', 76, 1, { ring: 0 }], ['g', 'kaasu', 105, 3], ['h', 'kaasu', 145, 4]] },
];
const FIRST = ['Ilma', 'Kuu', 'Pohjan', 'Revon', 'Taivaan', 'Hopea', 'Halla', 'Usva', 'Kulta', 'Tuli', 'Routa', 'Aalto', 'Kide', 'Sumu', 'Yö', 'Meri', 'Lumi', 'Sini', 'Tyyni', 'Vaski'];
const LAST = ['linna', 'saari', 'ranta', 'harju', 'valo', 'pesä', 'vuo', 'lehto', 'kukka', 'portti', 'solki', 'silta', 'mäki', 'niemi', 'kivi'];
const STARS = 1 + REAL.length + 240;
// What a star is, without building its system: where it is on the map, its name and its colour (as a star of mass like).
function starInfo(n) {
  const real = REAL[n - 1], R = rng(n * 7919 + 11), k = n - 1 - REAL.length, turn = n * 2.39996, far = !n ? 0 : real ? 9 + n * 6 : 12 + 100 * Math.sqrt((k + 1) / 240), d = R();
  const at = { x: Math.cos(turn) * far, y: (R() - 0.5) * (4 + far * 0.18), z: Math.sin(turn) * far };
  if (!n) return { n, ...at, name: 'Koti', like: 2000, about: 'Oma maailmasi.' };
  if (real) return { n, ...at, name: real.name, like: real.star.like, away: real.away, about: real.about };
  const kind = d < 0.05 ? 'aukko' : d < 0.13 ? 'synty' : d < 0.27 ? 'kaksoset' : 'tahti', h = R(), like = h < 0.4 ? 200 + R() * 600 : h < 0.8 ? 1200 + R() * 1600 : 3200 + R() * 4000;
  return { n, ...at, name: FIRST[k % 20] + LAST[(k + Math.floor(k / 60)) % 15], kind, like, about: 'Keksitty tähti. Kukaan ei ole vielä käynyt katsomassa, mitä siellä on.' };
}
function startStar(n) {
  const info = starInfo(n), real = REAL[n - 1], R = rng(n * 104729 + 3), w = newWorld(info.kind === 'synty' ? 'synty' : 'tahti');
  const sun = (o, type = 'tahti') => { const b = makeBody(w, type, { m: 2000, name: info.name, ...o }); w.bodies.push(b); return b; };
  const put = (letter, type, a, m, o) => at(w, type, a, R() * TAU, { m, name: info.name + ' ' + letter, seed: R(), hue: R(), ...o });
  if (real) {
    w.view = real.view; sun(real.star);
    if (real.twin) { at(w, 'tahti', 12, 0, { ...real.twin, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); }
    for (const p of real.planets) put(...p);
  } else if (info.kind === 'synty') SCENES.synty.make(w, R, { like: info.like, lum: (info.like / 2000) ** -1.5, name: info.name });
  else {
    // hz: where the Earth would be as warm as here; the brightness is set to fit it
    const hz = 30 + R() * 40, lum = (hz / AU) ** 2 * (info.like / 2000) ** -1.5, hole = info.kind === 'aukko', twin = info.kind === 'kaksoset';
    if (hole) sun({ m: 3000 }, 'aukko'); else if (twin) { sun({ m: 1400, like: info.like, lum: lum * 0.7 }); at(w, 'tahti', 10, 0, { m: 800, like: info.like * 0.6, lum, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); } else sun({ like: info.like, lum });
    let a = twin ? 36 + R() * 8 : 13 + R() * 9; const many = 3 + Math.floor(R() * 5);
    for (let i = 0; i < many && a < 270; i++, a *= 1.52 + R() * 0.38) {
      const warm = a / hz, d = R(), type = warm > 1.8 ? d < 0.75 ? 'kaasu' : 'kivi' : warm > 0.7 ? d < 0.6 ? 'vesi' : d < 0.8 ? 'kaasu' : 'kivi' : d < 0.85 ? 'kivi' : 'kaasu';
      const b = put('bcdefghi'[i], type, a, type === 'kaasu' ? 1.2 + R() * 2.6 : 0.4 + R() * 2.2, { ring: type === 'kaasu' && R() < 0.5 ? 1 : 0, tilt: R() * 0.7 });
      const far = Math.min(a * Math.cbrt(b.m / 6000) * 0.27, b.r * 6); if (far > b.r * 1.9 && R() < 0.75) moon(w, b, far, R() * TAU, { name: b.name + ' kuu', hue: R() });
      w.view = clamp(a * 1.5, 110, 260);
    }
  }
  return start(w);
}
