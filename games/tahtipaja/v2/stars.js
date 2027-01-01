'use strict';
// Tähtipaja v2: the system of each star of the sky (sky.js). A star's number decides everything, so the same star is
// always the same. Number 0 is the player's home, then come the systems of REAL; the planets of most others are invented.
// Real ones have the right number, order and rough warmth of planets; the distances are stretched or squeezed.
// planets: [name, type, distance, mass, more]; like and lum: see `seems` in world.js.
const REAL = [
  { name: 'Proxima Centauri', view: 110, star: { like: 200, lum: 13 }, about: 'Aurinkoa lähin tähti. Sen planeetta b saa valoa melkein kuin Maa, mutta vuosi kestää vain 11 päivää.',
    planets: [['b', 'vesi', 30, 2.1, { water: 0.4 }]] },
  { name: 'TRAPPIST‑1', view: 150, star: { like: 180, lum: 31 }, about: 'Pieni punainen tähti ja seitsemän Maan kokoista planeettaa. Muutamalla voisi olla vettä.',
    planets: [['b', 'kivi', 18, 0.7], ['c', 'kivi', 24.7, 0.7], ['d', 'kivi', 34.8, 0.35], ['e', 'vesi', 45.5, 0.55], ['f', 'vesi', 60, 0.65], ['g', 'vesi', 73, 0.7], ['h', 'kivi', 98, 0.3]] },
  { name: '51 Pegasi', view: 60, star: { like: 2200 }, about: 'Ensimmäinen Auringon kaltainen tähti, jolta löytyi planeetta. Kaasujätti kiertää sen ihan vieressä ja on tulikuuma.',
    planets: [['b', 'kaasu', 10, 5, { warm: 600, ring: 0 }]] },
  { name: 'HR 8799', view: 260, star: { like: 3000 }, about: 'Neljä nuorta kaasujättiä, kaikki Jupiteria painavampia. Ne hehkuvat vielä syntymänsä kuumuutta.',
    planets: [['e', 'kaasu', 38, 6, { warm: 800, ring: 0 }], ['d', 'kaasu', 64, 6, { warm: 850, ring: 0 }], ['c', 'kaasu', 104, 6, { warm: 850, ring: 0 }], ['b', 'kaasu', 170, 5, { warm: 750, ring: 0 }]] },
  { name: 'Kepler‑16', view: 190, star: { m: 1500, like: 1400, lum: 0.9 }, twin: { m: 450, like: 420 }, about: 'Planeetta, jonka taivaalla on kaksi aurinkoa. Siellä on hyytävän kylmä.',
    planets: [['b', 'kaasu', 50, 3]] },
  { name: 'Kepler‑186', view: 180, star: { like: 1000, lum: 7.4 }, about: 'Viisi planeettaa. Uloin niistä oli ensimmäinen löydetty Maan kokoinen planeetta, jolla vesi voisi pysyä sulana.',
    planets: [['b', 'kivi', 18, 1.2], ['c', 'kivi', 25, 1.5], ['d', 'kivi', 36, 1.8], ['e', 'kivi', 50, 1.6], ['f', 'vesi', 118, 1.7, { warm: 80 }]] },
  { name: 'Kepler‑90', view: 250, star: { like: 2400, lum: 12 }, about: 'Kahdeksan planeettaa kuten meillä: pienet sisällä ja isot ulkona, mutta kaikki ainakin yhtä lähellä tähteään kuin Maa Aurinkoa.',
    planets: [['b', 'kivi', 14, 0.9], ['c', 'kivi', 18.5, 0.8], ['i', 'kivi', 24.5, 0.9], ['d', 'kaasu', 40, 1, { ring: 0 }], ['e', 'kaasu', 56, 1, { ring: 0 }], ['f', 'kaasu', 76, 1, { ring: 0 }], ['g', 'kaasu', 105, 3], ['h', 'kaasu', 145, 4]] },
];
// What is known of some of the others. kind: as built in startStar; giant: a planet really found there, its distance in the game.
const FACTS = {
  'Ypsilon Andromedae': ['Ensimmäinen Auringon kaltainen tähti, jolta löytyi monta planeettaa. Nämä kolme kaasujättiä ovat oikeita.', { planets: [['b', 'kaasu', 12, 2, { warm: 300, ring: 0 }], ['c', 'kaasu', 34, 5, { ring: 0 }], ['d', 'kaasu', 92, 5]] }],
  'HL Tauri': ['Vastasyntynyt tähti, jonka ympärillä on oikeasti kiekko pölyä. Siellä syntyy planeettoja juuri nyt!', { kind: 'synty' }],
  'Cygnus X‑1': ['Musta aukko ja sitä kiertävä sininen jättiläistähti. Ensimmäinen taivaalta löydetty musta aukko.', { kind: 'aukko' }],
  'Alfa Centauri': ['Auringon lähimmät naapurit: kaksi tähteä, jotka kiertävät toisiaan. Proxima on niiden pikkusisarus.', { kind: 'kaksoset' }],
  Pohjantähti: ['Näyttää aina pohjoiseen. Koko taivas näyttää kiertävän sen ympäri.'],
  Sirius: ['Yötaivaan kirkkain tähti ja yksi lähimmistä.'],
  Betelgeuse: ['Punainen ylijättiläinen. Jos se olisi Auringon paikalla, se nielaisisi Maan. Joskus se räjähtää supernovana.'],
  Rigel: ['Sininen ylijättiläinen, joka loistaa kymmeniätuhansia kertoja Aurinkoa kirkkaammin.'],
  Antares: ['Skorpionin punainen sydän: ylijättiläinen, johon mahtuisi satoja miljoonia Aurinkoja.'],
  Vega: ['Kesäkolmion kirkkain tähti. Noin 12 000 vuoden päästä se on pohjantähti.'],
  Deneb: ['Joutsenen pyrstö. Yksi kaukaisimmista tähdistä, jotka näkee helposti paljain silmin.'],
  Altair: ['Pyörii niin nopeasti, että se on litistynyt.'],
  Capella: ['Näyttää yhdeltä tähdeltä, mutta siinä on kaksi keltaista jättiläistä vierekkäin.', { kind: 'kaksoset' }],
  Mizar: ['Otavan kauhan varressa. Tarkka silmä näkee vieressä toisen tähden, Alcorin.', { kind: 'kaksoset' }],
  Albireo: ['Joutsenen pää. Kaukoputkella siitä näkee kaksi tähteä, kultaisen ja sinisen.', { kind: 'kaksoset' }],
  Castor: ['Yhdeltä näyttävä tähti, jossa on oikeasti kuusi tähteä. Tässä niistä on kaksi.', { kind: 'kaksoset' }],
  Algol: ['Himmenee joka kolmas päivä, kun toinen tähti kulkee sen editse.', { kind: 'kaksoset' }],
  Arcturus: ['Taivaan pohjoispuolen kirkkain tähti, oranssi jättiläinen. Otavan varsi osoittaa siihen.'],
  Aldebaran: ['Härän punertava silmä, jättiläinen yli 40 kertaa Auringon levyinen.'],
  Spica: ['Kaksi kuumaa sinistä tähteä, jotka kiertävät toisensa neljässä päivässä.', { kind: 'kaksoset' }],
  Regulus: ['Leijonan sydän. Pyörii niin nopeasti, että on melkein hajoamaisillaan.'],
  'μ Cephei': ['Granaattitähti: yksi suurimmista ja punaisimmista tähdistä, jotka näkee paljain silmin.'],
  Pollux: ['Lähin jättiläistähti. Sen kaasujätti on oikea ja nimeltään Thestias.', { giant: 66 }],
  Errai: ['Tästä tulee pohjantähti noin 1 000 vuoden päästä. Sen kaasujätti on oikea.', { giant: 80 }],
  Edasich: ['Ensimmäinen jättiläistähti, jolta löytyi planeetta. Sen kaasujätti on oikea.', { giant: 52 }],
  Hamal: ['Oinaan kirkkain tähti, oranssi jättiläinen. Sen kaasujätti on oikea.', { giant: 48 }],
  Ain: ['Härän toinen silmä. Sen kaasujätti on oikea.', { giant: 76 }],
};
const STARS = 1 + SKY.length;
// What a star is, without building its system: where it is as seen from home (the directions are right, the distances
// squeezed), its name, and its colour as that of a star of mass like. big: how much wider a giant is than its colour tells.
function starInfo(n) {
  if (!n) return { n, x: 0, y: 0, z: 0, name: 'Koti', like: 2000, mag: -2, about: 'Oma maailmasi.' };
  const [name, con, ra, dec, mag, ly, bv] = SKY[n - 1], real = REAL[n - 1], [about, more] = FACTS[name] || [], a = ra * TAU / 360, d = dec * TAU / 360, far = 16 * Math.log(1 + ly);
  const heat = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)), wide = 10 ** ((4.8 - mag + 5 * Math.log10(ly / 32.6)) / 5) * (5770 / heat) ** 2;
  const size = mag > 8 || more?.kind ? 0 : wide > 60 ? 2 : wide > 7 ? 1 : 0, tint = heat < 4100 ? 'Punainen' : heat < 5100 ? 'Oranssi' : heat < 6300 ? 'Keltainen' : heat < 9800 ? 'Valkoinen' : 'Sininen';
  return { n, x: Math.cos(d) * Math.cos(a) * far, y: Math.sin(d) * far, z: -Math.cos(d) * Math.sin(a) * far, name, con, mag, away: ly.toLocaleString('fi') + ' valovuotta', known: !!(real || about), ...more,
    like: real ? real.star.like : clamp(2000 * (heat / 5600) ** 2, 300, 7000), big: [1, 1.6, 2.6][size], own: !(real || more?.giant || more?.planets || more?.kind === 'synty'),
    about: real?.about || about || tint + ' ' + ['tähti', 'jättiläistähti', 'ylijättiläinen'][size] + '.' };
}
function startStar(n) {
  const info = starInfo(n), real = REAL[n - 1] || (info.planets && { view: 170, star: { like: info.like }, planets: info.planets }), R = rng(n * 104729 + 3), w = newWorld(info.kind === 'synty' ? 'synty' : 'tahti');
  const sun = (o, type = 'tahti') => { const b = makeBody(w, type, { m: 2000, name: info.name, ...o }); w.bodies.push(b); return b; };
  const put = (letter, type, a, m, o) => at(w, type, a, R() * TAU, { m, name: info.name + ' ' + letter, seed: R(), hue: R(), ...o });
  if (real) {
    w.view = real.view; sun(real.star);
    if (real.twin) { at(w, 'tahti', 12, 0, { ...real.twin, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); }
    for (const p of real.planets) put(...p);
  } else if (info.kind === 'synty') SCENES.synty.make(w, R, { like: info.like, lum: (info.like / 2000) ** -1.5, name: info.name });
  else {
    // hz: where the Earth would be as warm as here; the brightness is set to fit it
    const hz = 30 + R() * 40, lum = (hz / AU) ** 2 * (info.like / 2000) ** -1.5, hole = info.kind === 'aukko', twin = info.kind === 'kaksoset', apart = Math.max(10, 1.3 * (radius('star', info.like) + radius('star', info.like * 0.6)));
    if (hole) { sun({ m: 3000 }, 'aukko'); at(w, 'tahti', 12, 0, { m: 300, like: 6500, lum, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); } else if (twin) { sun({ m: 1400, like: info.like, lum: lum * 0.7 }); at(w, 'tahti', apart, 0, { m: 800, like: info.like * 0.6, lum, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); } else sun({ like: info.like, big: info.big, lum });
    if (info.giant) { put('b', 'kaasu', info.giant, 5, { ring: 0 }); w.view = 150; return start(w); }
    let a = twin || hole ? apart * 3.5 + 3 + R() * 8 : 13 + R() * 9 + (w.bodies[0].r - 4) * 1.5; const many = 3 + Math.floor(R() * 5);
    for (let i = 0; i < many && a < 270; i++, a *= 1.52 + R() * 0.38) {
      const warm = a / hz, d = R(), type = warm > 1.8 ? d < 0.75 ? 'kaasu' : 'kivi' : warm > 0.7 ? d < 0.6 ? 'vesi' : d < 0.8 ? 'kaasu' : 'kivi' : d < 0.85 ? 'kivi' : 'kaasu';
      const b = put('bcdefghi'[i], type, a, type === 'kaasu' ? 1.2 + R() * 2.6 : 0.4 + R() * 2.2, { ring: type === 'kaasu' && R() < 0.5 ? 1 : 0, tilt: R() * 0.7 });
      const far = Math.min(a * Math.cbrt(b.m / 6000) * 0.27, b.r * 6); if (far > b.r * 1.9 && R() < 0.75) moon(w, b, far, R() * TAU, { name: b.name + ' kuu', hue: R() });
      w.view = clamp(a * 1.5, 110, 260);
    }
  }
  return start(w);
}
