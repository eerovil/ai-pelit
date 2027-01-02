'use strict';
// Tähtipaja v13: the system of each star of the sky (sky.js). A star's number decides everything, so the same star is
// always the same. Number 0 is the player's home, then come the systems of REAL. No planet is invented (the owner's wish): a star
// has the planets NASA's Exoplanet Archive knew on 2027-01-01, or one that is seriously suspected and told to be so; the rest stand alone.
// Distances, masses, sizes and light are true, 40 being the Earth's distance (see world.js).
// planets: [name, type, distance, mass, more]; L and R: the star's light and width beside the Sun's; like: see `seems` in world.js.
const REAL = [
  { name: 'Proxima Centauri', star: { m: 244, like: 200, L: 0.0015, R: 0.154 }, about: 'Aurinkoa lähin tähti. Sen planeetta b saa valoa melkein kuin Maa, mutta vuosi kestää vain 11 päivää.',
    planets: [['d', 'kivi', 1.15, 0.52], ['b', 'vesi', 1.94, 2.1, { water: 0.4 }]] },
  { name: 'TRAPPIST‑1', star: { m: 180, like: 180, L: 0.00055, R: 0.119 }, about: 'Pieni punainen tähti ja seitsemän Maan kokoista planeettaa. Muutamalla voisi olla vettä.',
    planets: [['b', 'kivi', 0.46, 2.7], ['c', 'kivi', 0.63, 2.6], ['d', 'kivi', 0.89, 0.78], ['e', 'vesi', 1.17, 1.4], ['f', 'vesi', 1.54, 2.1], ['g', 'vesi', 1.87, 2.6], ['h', 'kivi', 2.48, 0.65]] },
  { name: '51 Pegasi', star: { m: 2140, like: 2200, L: 1.37, R: 1.15 }, about: 'Ensimmäinen Auringon kaltainen tähti, jolta löytyi planeetta. Kaasujätti kiertää sen ihan vieressä ja on tulikuuma.',
    planets: [['b', 'kaasu', 2.08, 2.4, { hot: 1000, ring: 0, big: 1.5 }]] },
  { name: 'HR 8799', star: { m: 3000, like: 3000, L: 4.92, R: 1.44 }, about: 'Neljä nuorta kaasujättiä, kaikki Jupiteria painavampia. Ne hehkuvat vielä syntymänsä kuumuutta.',
    planets: [['e', 'kaasu', 656, 40, { hot: 880, ring: 0 }], ['d', 'kaasu', 960, 38, { hot: 1030, ring: 0 }], ['c', 'kaasu', 1520, 38, { hot: 930, ring: 0 }], ['b', 'kaasu', 2720, 25, { hot: 930, ring: 0 }]] },
  { name: 'Kepler‑16', star: { m: 1380, like: 1400, L: 0.148, R: 0.649 }, twin: { m: 406, like: 420, L: 0.0057, R: 0.226 }, apart: 9, about: 'Planeetta, jonka taivaalla on kaksi aurinkoa. Siellä on hyytävän kylmä.',
    planets: [['b', 'kaasu', 28.2, 1.33]] },
  { name: 'Kepler‑186', star: { m: 956, like: 1000, L: 0.055, R: 0.523 }, about: 'Viisi planeettaa. Uloin niistä oli ensimmäinen löydetty Maan kokoinen planeetta, jolla vesi voisi pysyä sulana.',
    planets: [['b', 'kivi', 1.37, 2.5], ['c', 'kivi', 1.8, 4.2], ['d', 'kivi', 3.12, 5], ['e', 'kivi', 4.4, 4.3], ['f', 'vesi', 17.3, 3.4, { warm: 80 }]] },
  { name: 'Kepler‑90', star: { m: 2400, like: 2400, L: 1.86, R: 1.2 }, about: 'Kahdeksan planeettaa kuten meillä: pienet sisällä ja isot ulkona, mutta kaikki ainakin yhtä lähellä tähteään kuin Maa Aurinkoa.',
    planets: [['b', 'kivi', 2.96, 4.5], ['c', 'kivi', 3.56, 3.6], ['i', 'kivi', 4.8, 4.6], ['d', 'kaasu', 12.8, 0.108, { ring: 0 }], ['e', 'kaasu', 16.8, 0.095, { ring: 0 }], ['f', 'kaasu', 19.2, 0.109, { ring: 0 }], ['g', 'kaasu', 28.7, 0.19, { big: 1.9 }], ['h', 'kaasu', 38.8, 2.56]] },
];
// What is known of some of the others. kind: as built in startStar; flat: how high it is beside its width; ly: a better distance than the catalogue's; giants: gas planets [letter, distance,
// mass, °C]; m: the star's mass; R: its width beside the Sun's, where the brightness does not tell it; apart and twin: the other star's distance and [mass, like, R];
// far: a second pair of stars, far outside the first. Capella L's width and light are guesses from its mass and type.
const FACTS = {
  'Ypsilon Andromedae': ['Ensimmäinen Auringon kaltainen tähti, jolta löytyi monta planeettaa. Niitä on kolme, kaikki kaasujättejä.', { giants: [['b', 2.37, 2.75, 1250], ['c', 33.1, 56, 130], ['d', 100.5, 41, -40]], m: 2600 }],
  'HL Tauri': ['Vastasyntynyt tähti, jonka ympärillä on oikeasti kiekko pölyä. Siellä syntyy planeettoja juuri nyt!', { kind: 'synty' }],
  'Cygnus X‑1': ['Musta aukko ja sitä kiertävä sininen jättiläistähti. Ensimmäinen taivaalta löydetty musta aukko.', { kind: 'aukko' }],
  'Alfa Centauri': ['Auringon lähimmät naapurit: kaksi tähteä, jotka kiertävät toisiaan. Proxima on niiden pikkusisarus. Toisen luona on ehkä nähty kaasujätti, mutta se ei ole varmaa.', { kind: 'kaksoset', giants: [['b', 66, 1.5, -48]], m: 2160, R: 1.22, apart: 940, twin: [1820, 1700, 0.86] }],
  Pohjantähti: ['Näyttää aina pohjoiseen. Koko taivas näyttää kiertävän sen ympäri.'],
  Sirius: ['Yötaivaan kirkkain tähti ja yksi lähimmistä.'],
  Betelgeuse: ['Punainen ylijättiläinen. Jos se olisi Auringon paikalla, se nielaisisi Maan. Joskus se räjähtää supernovana.', { R: 760 }],
  Rigel: ['Sininen ylijättiläinen, joka loistaa kymmeniätuhansia kertoja Aurinkoa kirkkaammin.', { R: 79 }],
  Antares: ['Skorpionin punainen sydän: ylijättiläinen, johon mahtuisi satoja miljoonia Aurinkoja.', { R: 680 }],
  Vega: ['Kesäkolmion kirkkain tähti. Noin 12 000 vuoden päästä se on pohjantähti. Ihan sen vieressä on ehkä tulikuuma planeetta, mutta se ei ole varmaa.', { giants: [['b', 1.82, 0.28, 2900]], m: 4200 }],
  Deneb: ['Joutsenen pyrstö. Yksi kaukaisimmista tähdistä, jotka näkee helposti paljain silmin.', { R: 200 }],
  Altair: ['Pyörii ympäri yhdeksässä tunnissa, niin nopeasti, että se on litistynyt.', { R: 2.03, flat: 0.8 }],
  Capella: ['Näyttää yhdeltä tähdeltä, mutta siinä on kaksi keltaista jättiläistä vierekkäin. Hyvin kaukana niitä kiertää kaksi pientä punaista tähteä, Capella H ja L: etsi ne taivaalta ja napauta.', { kind: 'kaksoset', m: 5140, R: 12, apart: 30, twin: [4960, 2100, 8.8], far: { at: 400000, apart: 1600, H: { m: 1140, like: 870, R: 0.54, L: 0.05 }, L: { m: 1060, like: 670, R: 0.5, L: 0.02 } } }],
  Mizar: ['Otavan kauhan varressa. Tarkka silmä näkee vieressä toisen tähden, Alcorin.', { kind: 'kaksoset', m: 4400, R: 2.4, apart: 10, twin: [4400, 4500, 2.4] }],
  Albireo: ['Joutsenen pää. Kaukoputkella siitä näkee kaksi tähteä, kultaisen ja sinisen. Oikeasti ne ovat vielä paljon kauempana toisistaan.', { kind: 'kaksoset', m: 7600, R: 69, apart: 2400, twin: [7400, 7000, 2.7] }],
  Castor: ['Yhdeltä näyttävä tähti, jossa on oikeasti kuusi tähteä. Tässä niistä on kaksi.', { kind: 'kaksoset', m: 4740, R: 2.1, apart: 4.8, twin: [780, 600, 0.4] }],
  Algol: ['Himmenee joka kolmas päivä, kun toinen tähti kulkee sen editse.', { kind: 'kaksoset', m: 6340, R: 2.7, apart: 2.5, twin: [1400, 1300, 3.5] }],
  Mira: ['Ihmetähti. Se sykkii: noin 11 kuukauden välein se kirkastuu niin, että sen näkee hyvin, ja välillä se katoaa silmistä kokonaan. Kirkkaimmillaan se on punainen jättiläinen, yli 300 kertaa Auringon levyinen.', { m: 2400, R: 330, like: 540 }],
  'η Carinae': ['1840-luvulla se melkein räjähti ja oli hetken taivaan toiseksi kirkkain tähti. Siinä on oikeasti kaksi jättiläistähteä kaasupilven sisällä. Tässä on isompi, eikä sen kokoa tiedetä tarkasti.', { R: 240, like: 7000, ly: 7500 }],
  Arcturus: ['Taivaan pohjoispuolen kirkkain tähti, oranssi jättiläinen. Otavan varsi osoittaa siihen.'],
  Aldebaran: ['Härän punertava silmä, jättiläinen yli 40 kertaa Auringon levyinen. Sillä on ehkä kaasujätti, mutta se ei ole varmaa.', { giants: [['b', 58.4, 25.9, 810]], m: 2260, R: 45 }],
  Spica: ['Kaksi kuumaa sinistä tähteä, jotka kiertävät toisensa neljässä päivässä.', { kind: 'kaksoset', m: 7800, R: 7.5, apart: 5.1, twin: [7800, 7000, 3.7] }],
  Regulus: ['Leijonan sydän. Pyörii niin nopeasti, että on litistynyt.', { R: 4.2, flat: 0.77 }],
  'μ Cephei': ['Granaattitähti: yksi suurimmista ja punaisimmista tähdistä, jotka näkee paljain silmin.', { R: 1000 }],
  Pollux: ['Lähin jättiläistähti. Sitä kiertää kaasujätti nimeltä Thestias.', { giants: [['b', 65.6, 9.2, 280]], m: 4000 }],
  Errai: ['Tästä tulee pohjantähti noin 1 000 vuoden päästä. Sitä kiertää kaasujätti.', { giants: [['b', 79, 37.6, 80]], m: 2520 }],
  Edasich: ['Ensimmäinen jättiläistähti, jolta löytyi planeetta. Nyt niitä tunnetaan kaksi, toinen lähellä ja toinen kaukana.', { giants: [['b', 58.1, 47.3, 350], ['c', 776, 62.4, -100]], m: 3080 }],
  Hamal: ['Oinaan kirkkain tähti, oranssi jättiläinen. Sitä kiertää kaasujätti.', { giants: [['b', 48, 7.2, 470]], m: 3000 }],
  Ain: ['Härän toinen silmä. Sitä kiertää kaasujätti.', { giants: [['b', 75.1, 28.8, 330]], m: 5140 }],
  Muscida: ['Ison karhun kuono. Keltaista jättiläistä kiertää kaasujätti.', { giants: [['b', 147.6, 14.6, 200]], m: 5440 }],
  Kochab: ['Pienen karhun oranssi jättiläinen. Sitä kiertää kuuma kaasujätti.', { giants: [['b', 56, 24.4, 770]], m: 2800 }],
  Mirach: ['Punainen jättiläinen. Sen seuralainen painaa noin 28 Jupiteria.', { giants: [['b', 81.2, 113, 920]], m: 4980 }],
  'κ Andromedae': ['Nuori ja kuuma tähti. Sen hehkuva seuralainen on iso planeetta tai melkein tähti, ja siitä on otettu kuva.', { giants: [['b', 2200, 69.2, 1500]], m: 5540 }],
  'τ Geminorum': ['Oranssi jättiläinen. Sen seuralainen painaa noin 20 Jupiteria.', { giants: [['b', 46.8, 82.4, 740]], m: 4600 }],
  Algieba: ['Leijonan harja. Kaksi jättiläistähteä, joista kirkkaampaa kiertää kaasujätti. Tässä on niistä kirkkaampi.', { giants: [['b', 47.6, 35.1, 810]], m: 2460 }],
  Rasalas: ['Leijonan pää. Oranssia jättiläistä kiertää kaasujätti.', { giants: [['b', 44, 9.6, 430]], m: 3000 }],
  'τ Bootis': ['Kaasujätti kiertää tätä tähteä niin lähellä, että vuosi kestää siellä vain kolme päivää.', { giants: [['b', 1.96, 23.8, 1400]], m: 2640 }],
  Minelauva: ['Punainen jättiläinen. Sen seuralainen painaa noin 16 Jupiteria.', { giants: [['b', 53.2, 63.3, 970]], m: 2800 }],
};
const NUMBERS = new Intl.NumberFormat('fi'), FAINT = Uint8Array.from(atob(MANY), ch => ch.charCodeAt(0)), STARS = 1 + SKY.length + FAINT.length / 12;
// A line like those of SKY for a star of stars2.js, and whether its distance is only an estimate.
function faintStar(i) {
  const [a, b, c, d, e, f, mag, bv, con, n0, n1, n2] = FAINT.subarray(i * 12, i * 12 + 12), what = n2 >> 4, id = n0 + n1 * 256 + (n2 & 15) * 65536, ly = Math.exp((e + f * 256) / 65535 * Math.log(20000)), of = ' ' + OF[con & 127];
  const name = what === 0 ? OWN[id] : what === 1 ? 'αβγδεζηθικλμνξοπρστυφχψω'[Math.floor(id / 10)] + ['', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'][id % 10] + of : what === 2 ? id + of : ['HR ', 'HIP ', 'HD '][what - 3] + id;
  return [name, con & 127, (a + b * 256) / 65536 * 360, (c + d * 256) / 65535 * 180 - 90, mag / 25 - 2, ly < 100 ? Math.round(ly * 10) / 10 : Math.round(ly), bv / 85 - 0.5, con > 127];
}
// What a star is, without building its system: where it is (light years from home), its brightness as seen from home (mag) and from a set
// distance (abs), its name, its colour as that of a star of mass like, and its width R beside the Sun's.
function starInfo(n) {
  if (typeof n === 'string') return madeStar(n);
  if (!n) return { n, x: 0, y: 0, z: 0, name: 'Koti', like: 2000, mag: -2, abs: 4.8, about: 'Oma maailmasi.' };
  const [name, , ra, dec, mag, off, bv, guessed] = SKY[n - 1] || faintStar(n - 1 - SKY.length), real = REAL[n - 1], [about, more] = FACTS[name] || [], ly = more?.ly || off, unsure = guessed && !more?.ly;
  const heat = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62)), wide = 10 ** ((4.8 - mag + 5 * Math.log10(ly / 32.6)) / 5) * (5770 / heat) ** 2;
  const size = mag > 8 || more?.kind ? 0 : wide > 60 ? 2 : wide > 7 ? 1 : 0, R = more?.R || wide, tint = heat < 4100 ? 'Punainen' : heat < 5100 ? 'Oranssi' : heat < 6300 ? 'Keltainen' : heat < 9800 ? 'Valkoinen' : 'Sininen';
  return { n, ...toward(ra, dec, ly), name, mag, abs: mag - 5 * Math.log10(ly / 32.616), away: (unsure ? 'noin ' : '') + NUMBERS.format(ly) + ' valovuotta', known: !!(real || about), ...more,
    like: real ? real.star.like : more?.like || clamp(2000 * (heat / 5600) ** 2, 300, 7000), R, worlds: !!(real || more?.giants || more?.kind === 'synty'),
    about: real?.about || about || tint + ' ' + ['tähti', 'jättiläistähti', 'ylijättiläinen'][size] + '.' + (unsure ? ' Etäisyyttä ei ole saatu mitattua: se on arvio kirkkaudesta.' : '') };
}
function startStar(n) {
  const info = starInfo(n), real = REAL[n - 1], R = rng(info.made ? info.seed ^ 77 : n * 104729 + 3), w = newWorld(info.kind === 'synty' ? 'synty' : 'tahti');
  const shine = ({ L, R, ...o }) => ({ ...o, big: R / Math.cbrt(o.like / 2000), lum: L / (o.like / 2000) ** 1.5 }), heat = like => Math.sqrt(like / 2000);   // heat: of the surface, beside the Sun's
  const sun = (o, type = 'tahti') => w.bodies.push(makeBody(w, type, { m: 2000, name: info.name, ...o }));
  const put = (letter, type, a, m, { hot, ...more } = {}) => {
    const big = type === 'kaasu' && m > 1.5 ? 1.1 * Math.cbrt(4 / m) : 1;   // a gas giant heavier than Jupiter is no wider
    const o = { m, big, name: info.name + ' ' + letter, seed: R(), hue: R(), ...more }, turn = R() * TAU;
    if (info.kind === 'kaksoset') moon(w, w.bodies[0], a, turn, o, type); else at(w, type, a, turn, o);
    const p = w.bodies.at(-1); if (a ** 1.5 / Math.sqrt(w.bodies[0].m) < 0.35) p.lock = w.bodies[0].id;   // round in under a month or so: one side is always towards the star
    if (hot != null) { p.warm = 0; p.warm = hot - warmth(w, p); } w.view = Math.min(EDGE, a * 3.8 + w.bodies[0].r * 4);
  };
  const pair = (apart, o) => { at(w, 'tahti', apart, 0, { ...o, name: info.name + ' B' }); for (const b of w.bodies) rounds(w, b); w.view = Math.min(EDGE, apart * 4 + w.bodies[0].r * 4); };
  if (info.hole) fillCentre(w, info, R, shine);
  else if (real) {
    sun(shine(real.star)); if (real.twin) pair(real.apart, shine(real.twin));
    for (const p of real.planets) put(...p);
  } else if (info.kind === 'synty') SCENES.synty.make(w, R, { like: info.like, lum: (info.like / 2000) ** -1.5, name: info.name });
  else if (info.kind === 'aukko') { sun({ m: 20000 }, 'aukko'); pair(9.8, shine({ m: 7800, like: 6500, R: 22, L: 4e5 })); }
  else {
    sun(shine({ m: info.m || 2000, like: info.like, R: info.R, L: info.R ** 2 * heat(info.like) ** 4, flat: info.flat })); w.view = Math.max(110, w.bodies[0].r * 8);   // room to build planets of one's own
    if (info.twin) { const [m, like, R] = info.twin; pair(info.apart, shine({ m, like, R, L: R ** 2 * heat(like) ** 4 })); }
    if (info.far) {   // one finds it in the sky, a little over the level of the others
      const { H, L, ...o } = info.far, [h, l] = [H, L].map(shine), y = -0.3 * o.at; at(w, 'tahti', Math.sqrt(o.at ** 2 - y * y), 4.3, { ...h, y, far: true, name: info.name + ' H' });
      moon(w, w.bodies.at(-1), o.apart, 1, { ...l, far: true, name: info.name + ' L' }, 'tahti');
    }
    for (const [letter, a, m, hot] of info.giants || []) put(letter, 'kaasu', a, m, { ring: 0, hot });
    for (const p of info.planets || []) put(...p);
  }
  return start(w);
}
