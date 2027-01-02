'use strict';
// Tähtipaja v13: what there is outside a star's system, in light years from the Sun, the axes those of sky.js (towards right ascension
// and declination; no drawing here). The stars are real; real too are the galaxies with a name. The Milky Way's own shape and the
// farthest galaxies are made up after what is known of them, and the game says so.
const LY = 63241 * 40, EDGE_LY = 1.3e11;   // LY: a light year in the units of world.js (40 is the Earth's distance). EDGE_LY: as far as one can go
const toward = (ra, dec, far = 1) => { const a = ra * TAU / 360, d = dec * TAU / 360; return { x: Math.cos(d) * Math.cos(a) * far, y: Math.sin(d) * far, z: -Math.cos(d) * Math.sin(a) * far }; };
const long = p => Math.hypot(p.x, p.y, p.z), ramp = (v, a, b) => { const k = clamp(Math.log(v / a) / Math.log(b / a), 0, 1); return k * k * (3 - 2 * k); };   // 0 at a, 1 at b, even by powers of ten
// From far off the stars would be too faint to see: the picture is made brighter, by so many magnitudes, the farther one is from the Sun.
const exposure = far => 4 * Math.log10(1 + far / 900), faint = far => 1 - ramp(far + 1, 2e3, 3e4);   // faint: until the stars are one with the Milky Way
// name, right ascension, declination (degrees), millions of light years, width in thousands of light years, kind (s: spiral, e: round, i: no shape), about
const GALAXIES = `
Linnunrata,266.4,-28.94,0.026,105,s,Kotigalaksimme. Siinä on satoja miljardeja tähtiä. Kuva on piirretty sen tunnetun muodon mukaan.
Suuri Magellanin pilvi,80.9,-69.76,0.16,32,i,Linnunradan seuralainen. Näkyy paljain silmin eteläiseltä pallonpuoliskolta.
Pieni Magellanin pilvi,13.2,-72.8,0.2,19,i,Linnunradan pieni seuralainen.
Andromedan galaksi,10.68,41.27,2.5,152,s,Lähin suuri galaksi ja kaukaisin kohde\\, jonka näkee helposti paljain silmin. Se lähestyy meitä.
Kolmion galaksi,23.46,30.66,2.73,60,s,Paikallisen ryhmän kolmanneksi suurin galaksi.
M32,10.67,40.87,2.49,6,e,Andromedan galaksin seuralainen.
M110,10.09,41.69,2.69,17,e,Andromedan galaksin seuralainen.
Barnardin galaksi,296.24,-14.8,1.63,7,i,Pieni ja epäsäännöllinen naapuri.
IC 10,5.07,59.3,2.2,5,i,Pieni galaksi\\, jossa syntyy paljon tähtiä.
IC 1613,16.2,2.12,2.38,10,i,Pieni naapurigalaksi.
NGC 300,13.72,-37.68,6.1,94,s,
NGC 55,3.72,-39.2,6.5,70,s,
IC 342,56.7,68.1,10.7,75,s,Jää suureksi osaksi Linnunradan pölyn taakse.
M81,148.89,69.07,11.8,90,s,Boden galaksi. Kierteishaarat erottuvat kauniisti.
M82,148.97,69.68,11.9,40,i,Sikarigalaksi. Siinä syntyy tähtiä kymmenen kertaa vauhdikkaammin kuin Linnunradassa.
NGC 253,11.89,-25.29,11.4,90,s,Kuvanveistäjän galaksi.
Centaurus A,201.37,-43.02,12,60,e,Galaksi\\, joka on nielaissut toisen. Sen musta aukko syöksee ulos suihkuja.
M83,204.25,-29.87,14.7,118,s,Eteläinen tuulimyllygalaksi.
M94,192.72,41.12,16,50,s,
M64,194.18,21.68,17,54,s,Mustasilmägalaksi.
NGC 891,35.64,42.35,30,100,s,Näemme sen suoraan sivulta.
M101,210.8,54.35,21,170,s,Tuulimyllygalaksi. Linnunrataa selvästi suurempi.
M106,184.74,47.3,23.7,135,s,
M51,202.47,47.2,28,77,s,Pyörregalaksi. Sen kierteisyys huomattiin ensimmäisenä\\, vuonna 1845.
M63,198.96,42.03,29,98,s,Auringonkukkagalaksi.
M74,24.17,15.78,32,95,s,Katsomme sitä suoraan ylhäältä.
M104,189.998,-11.62,31,50,s,Sombrerogalaksi.
M66,170.06,12.99,31,95,s,
M96,161.69,11.82,31,100,s,
NGC 1300,49.92,-19.41,61,110,s,Sauvagalaksi: haarat lähtevät suoran sauvan päistä.
M77,40.67,-0.01,47,90,s,Sen keskustan musta aukko loistaa.
M49,187.44,8,56,157,e,Neitsyen galaksijoukon kirkkain.
M87,187.71,12.39,54,132,e,Jättiläisgalaksi\\, jonka mustasta aukosta saatiin ensimmäinen kuva vuonna 2019.
M100,185.73,15.82,55,107,s,
NGC 1365,53.4,-36.14,56,200,s,Suuri sauvagalaksi.
NGC 1275,49.95,41.51,237,120,e,Perseuksen galaksijoukon keskellä.
NGC 4889,195.03,27.98,308,240,e,Coman galaksijoukossa. Sen musta aukko on yksi suurimmista tunnetuista.
Hoagin kohde,229.31,21.59,600,120,i,Lähes täydellinen tähtien rengas.
IC 1101,230.23,5.74,1040,400,e,Yksi suurimmista tunnetuista galakseista.
3C 273,187.28,2.05,2440,120,e,Kvasaari: mustaan aukkoon putoava kaasu loistaa kirkkaammin kuin koko galaksi.`
  .trim().split('\n').map((l, i) => { const [name, ra, dec, mly, wide, kind, about] = l.split(/(?<!\\),/), R = rng(i + 90), t = R() * TAU, y = R() * 2 - 1, s = Math.sqrt(1 - y * y);
    return { ...toward(+ra, +dec, mly * 1e6), name, wide: wide * 1e3, kind, about: (about || 'Kierteisgalaksi.').replaceAll('\\', ''), axis: i ? { x: Math.cos(t) * s, y, z: Math.sin(t) * s } : toward(192.86, 27.13), tone: R() }; }), NAMED = GALAXIES.length;
// The axis of a galaxy whose long side lies pa degrees from north towards east, and which looks q times as wide the other way: a disc seen so much from the side.
function tilted(ra, dec, pa, q) {
  const r = toward(ra, dec), n = toward(ra, dec + 90), e = toward(ra + 90, 0), a = pa * TAU / 360, c = Math.sqrt(Math.max(0, (q * q - 0.04) / 0.96)), s = Math.sqrt(1 - c * c), o = {};
  for (const k of ['x', 'y', 'z']) o[k] = r[k] * c + (e[k] * Math.cos(a) - n[k] * Math.sin(a)) * s; return o;
}
for (const t of TILTS.split(' ')) { const [i, pa, q] = t.split(':').map(Number), g = GALAXIES[i], l = long(g); g.axis = tilted(Math.atan2(-g.z, g.x) * 360 / TAU, Math.asin(g.y / l) * 360 / TAU, pa, q); }
// Those of galaxies2.js.
{ const B = Uint8Array.from(atob(MANY_GALAXIES), ch => ch.charCodeAt(0)), ABOUT = ['Kierteisgalaksi.', 'Pyöreä galaksi, täynnä vanhoja tähtiä.', 'Muodoton galaksi.', 'Linssigalaksi: kiekko, jossa ei ole haaroja.'];
  for (let i = 0; i < B.length; i += 12) {
    const [a, b, c, d, e, f, w, pa, q, n0, n1, what] = B.subarray(i, i + 12), ra = (a + b * 256) / 65536 * 360, dec = (c + d * 256) / 65535 * 180 - 90, n = n0 + n1 * 256 + (what & 3) * 65536, list = what >> 2 & 3, kind = what >> 4;
    const name = !list && MESSIER[n] ? 'M' + MESSIER[n] : ['NGC ', 'IC ', 'UGC ', 'PGC '][list] + n;
    GALAXIES.push({ ...toward(ra, dec, 2000 ** ((e + f * 256) / 65535) * 1e6), name, wide: 600 ** (w / 255) * 1e3, kind: 'seie'[kind], about: ABOUT[kind] + ' Oikea galaksi luettelosta. Etäisyys on arvio.', axis: tilted(ra, dec, pa / 255 * 180, q / 255), tone: (i * 0.618 + 0.3) % 1, listed: true });
  } }
// The Milky Way's shape: soft lumps of light, [x, y, z, width, r, g, b] each, its middle at 0, its disc flat in z; the Sun is at x = -26000.
// Four arms trail behind as it turns, a bar in the middle. The same shape serves as every spiral galaxy that one comes near; the round (e)
// and the shapeless (i) have one each. Where the stars themselves are, see crowd in galaxy.js: it follows the same shapes.
function lumps(count, kind) {
  const R = rng(26), bell = () => R() + R() + R() - 1.5, out = [], knots = kind === 's' ? [] : Array.from({ length: 9 }, () => [bell() * 22000, bell() * 15000, 5000 + R() * 8000]);
  while (kind !== 's' && out.length < count) {
    const e = kind === 'e', r = e ? 50000 * R() ** 2.2 : 0, h = R() * 2 - 1, t = R() * TAU, s = Math.sqrt(1 - h * h), [kx, ky, k] = R() < 0.55 ? knots[Math.floor(R() * 9)] : [0, 0, 26000];
    if (e) out.push([Math.cos(t) * s * r, Math.sin(t) * s * r, h * r * 0.75, 700 + r * 0.13, ...[1, 0.78, 0.52].map(v => v * (0.05 + 1.05 * Math.exp(-r / 9000)))]);
    else out.push([kx + bell() * k, ky + bell() * k, bell() * 7000, 700 + R() * 900, ...(R() < 0.06 ? [1.1, 0.4, 0.55] : mixed([0.55, 0.7, 1.1], [0.85, 0.82, 0.85], R())).map(v => v * 0.5)]);
  }
  while (out.length < count) {
    const q = R(); let x, y, z, w, tone;
    if (q < 0.2) { x = bell() * 9500; y = bell() * 3400; const t = 0.5; [x, y] = [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]; z = bell() * 1900; w = 900; tone = [1, 0.78, 0.5]; }
    else {
      const arm = q < 0.78, r = arm ? 9000 + 41000 * R() ** 1.25 : 4000 + 42000 * R(), t = arm ? -0.21 + Math.floor(R() * 4) * TAU / 4 + Math.log(r / 10000) / 0.23 : R() * TAU, off = arm ? 2400 : 0;
      x = Math.cos(t) * r + bell() * off; y = Math.sin(t) * r + bell() * off; z = bell() * 700; w = 400 + R() * 700;
      tone = arm ? R() < 0.07 ? [1.3, 0.45, 0.6] : mixed([0.55, 0.7, 1.15], [0.85, 0.85, 1], R()) : [0.62, 0.55, 0.5]; const k = Math.exp(-r / 30000) * 1.25; tone = tone.map(v => v * k);
    }
    if (Math.hypot(x + 26000, y, z) > 1500) out.push([x, y, z, w, ...tone]);
  }
  return out;
}
// The farthest galaxies: threads between knots, as in the real web of them; one ball of them for each scale, so that there are some about wherever one is.
function webs(count) {
  // Nearer than that the real ones of galaxies2.js are there.
  const R = rng(46), out = [], ball = r => { for (;;) { const p = [0, 0, 0].map(() => R() * 2 - 1); if (Math.hypot(...p) < 1) return p.map(v => v * r); } };
  for (const r of [8e8, 3e9, 1.15e10, 4.6e10]) {
    const knots = Array.from({ length: 70 }, () => ball(r)), threads = []; for (const a of knots) for (const b of [...knots].sort((p, q) => Math.hypot(...a.map((v, i) => v - p[i])) - Math.hypot(...a.map((v, i) => v - q[i]))).slice(1, 4)) threads.push([a, b]);
    for (let i = 0; i < count / 4; i++) { const [a, b] = threads[Math.floor(R() * threads.length)], k = R() + (R() < 0.5 ? 0 : Math.round(R()) - R()), s = r * 0.035; const p = a.map((v, j) => v + (b[j] - v) * clamp(k, 0, 1) + (R() + R() - 1) * s); if (Math.hypot(...p) < r && Math.hypot(...p) > 2e8) out.push([...p, r]); }
  }
  return out;
}
// What one sees at each scale, when no star is picked: [as far as, in light years, its name, about].
const SCALES = [
  [150, 'Tähtitaivas', 'Oikeat tähdet ja tähtikuviot. Napauta tähteä ja lennä sen luo. Renkaalla merkityillä on planeettoja.'],
  [2e4, 'Auringon naapurusto', 'Kaikki silmin näkyvät tähdet oikeilla etäisyyksillään. Tähtikuviot hajoavat, sillä niiden tähdet ovat eri etäisyyksillä.'],
  [4e5, 'Linnunrata', 'Kotigalaksimme ja sen sadat miljardit tähdet, piirrettynä tunnetun muodon mukaan. Napauta mitä kohtaa tahansa: siellä on tähti, jonne voit lentää.'],
  [3e7, 'Naapurigalaksit', 'Nimetyt galaksit ovat oikeilla paikoillaan. Napauta galaksia, lennä sen luo ja siitä sisään, mihin tahansa tähteen.'],
  [1.2e10, 'Galaksien verkko', 'Galaksit ovat rihmoina ja ryppäinä tyhjän ympärillä. 5 000 lähintä ja suurinta ovat oikeita, kauimmaiset on arvottu oikean näköisesti.'],
  [Infinity, 'Näkyvä maailmankaikkeus', 'Kauempaa valo ei ole ehtinyt tänne: reunalle on 46 miljardia valovuotta. Mitä sen takana on, sitä ei tiedä kukaan.'],
];
function distance(ly) {   // in words
  const f = (n, d = n < 10 ? 1 : 0) => NUMBERS.format(+(n >= 1000 ? n.toPrecision(3) : n.toFixed(d)));
  return ly < 0.1 ? f(ly * 63241) + ' au' : ly < 1e6 ? f(ly) + ' valovuotta' : ly < 1e9 ? f(ly / 1e6) + ' milj. valovuotta' : f(ly / 1e9) + ' mrd. valovuotta';
}
