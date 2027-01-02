'use strict';
const kangas = $('c'), g = kangas.getContext('2d');
const S = window.AiPelitAanet;
S && S.load(['nams', 'pop', 'kupla', 'kuplat', 'osuma', 'onnistui', 'valinta', 'litsahdus', 'virhe', 'suhahdus', 'loiskis', 'naksu']);
const soi = (n, vol, rate) => { try { S && S.play(n, { vol, rate }); } catch (e) {} };

// The numbers that set how hard it is.
const NALKA = [30, 55, 80, 110, 140];      // food for each size
const PAIKKOJA = [3, 5, 7, 9, 11];    // part places at each size
const VALINTOJA = [2, 4, 5, 7, 8]; // choices made by the end of each size: a round shows only some of everything
const VIIMEINEN = 4;                 // full at this size, the creature climbs onto land
const VOIMA = { leuka: 0.9, piikki: 1.3, karsa: 0.55 };
const KESTO = { pelaaja: 8, rauhaisa: 3, peto: 4 };
const PETO_VAUHTI = 0.86, PETO_JAKSAA = 5, PETO_LEPAA = 4;

let W = 360, H = 740, skaala = 2.2, dpr = 1, aika = 0, tila = 'alku';
let P, oliot = [], ruoat = [], pilvet = [], hiput = [], kotelo = null, koteloAika = 3;
let avaaKohta = 0, kerroKohta = 0, kaynyt = false; // the editor opens by itself a moment after growing; has this creature been on land
let kam = { x: 0, y: 0, t: 0 }, tatti = null, pysahdys = 0, punainen = 0, osumaSuunta = 0, neuvo = 0, neuvottu = {};
const satu = (a, b) => a + Math.random() * (b - a), yksi = l => l[Math.floor(Math.random() * l.length)];
const et = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const kulma = a => Math.atan2(Math.sin(a), Math.cos(a));

function mitat() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  kangas.width = W * dpr; kangas.height = H * dpr;
  skaala = 2.1 * Math.sqrt(W * H) / Math.sqrt(360 * 740);
}
addEventListener('resize', mitat); mitat();
const nako = () => Math.hypot(W, H) / 2 / skaala * (P.kauko || 1) * Math.pow(KASVU, kam.t); // from the middle to a corner, in the water

// ---- creatures. alku: the smallest size it lives at; vesi: the only water it lives in
function luoOlio(x, y, t, paikat, lisa) {
  const osat = levita(paikat);
  return Object.assign({ x, y, vx: 0, vy: 0, h: satu(0, 7), t, r: koko(t), osat, ...ominaisuudet(osat), hue: 190, muoto: 1, kuvio: 0, vaihe: satu(0, 9),
    auki: 0, valahdys: 0, suoja: 0, osui: new Map(), hp: 1, max: 1, wx: 0, wy: 0, jahti: 0, lepo: 0, hidas: 0, potku: 0, huuma: 0, saikky: 0, myrkytys: 0, suihkuLepo: 0, sahkoLepo: 0, salama: 0, myrkkyAika: 0, suunta: satu(0, 7) }, lisa);
}
const LAJIT = [
  { n: 'laiduntaja', alku: 0, paino: 4, kuvio: 1, hue: [212, 235], p: [{ k: 'siivila', a: 0 }, { k: 'siima', a: Math.PI }] },
  { n: 'karvapallo', alku: 0, paino: 3, muoto: 0.94, hue: [165, 180], p: [{ k: 'siivila', a: 0 }, { k: 'karvat', a: 1.6 }] },
  { n: 'piikkipallo', alku: 0, paino: 1.5, muoto: 0.92, kuvio: 1, hue: [265, 290], p: [{ k: 'siivila', a: 0 }, { k: 'piikki', a: 0.95 }, { k: 'piikki', a: 1.9 }] },
  { n: 'peto', alku: 0, paino: 1.5, kuvio: 2, hue: [345, 358], peto: true, p: [{ k: 'leuka', a: 0 }, { k: 'siima', a: 2.7 }] },
  { n: 'myrkkyri', alku: 1, paino: 1.4, kuvio: 1, hue: [75, 95], p: [{ k: 'siivila', a: 0 }, { k: 'siima', a: Math.PI }, { k: 'myrkky', a: 2.3 }] },
  { n: 'suihkuri', alku: 1, paino: 1.4, hue: [188, 200], muoto: 0.9, p: [{ k: 'siivila', a: 0 }, { k: 'suihku', a: Math.PI }, { k: 'karvat', a: 2.4 }] },
  { n: 'keihas', alku: 1, paino: 1, muoto: 1.15, kuvio: 2, hue: [315, 335], peto: true, p: [{ k: 'leuka', a: 0.5 }, { k: 'piikki', a: 0 }, { k: 'siima', a: Math.PI }] },
  { n: 'ankerias', alku: 2, paino: 1.1, hue: [225, 240], muoto: 1.25, kuvio: 2, p: [{ k: 'siivila', a: 0 }, { k: 'sahko', a: 1.5 }, { k: 'siima', a: Math.PI }] },
  { n: 'imija', alku: 2, paino: 0.9, hue: [300, 312], peto: true, muoto: 1.1, kuvio: 1, p: [{ k: 'karsa', a: 0 }, { k: 'siima', a: 2.8 }] },
  { n: 'panssari', alku: 3, paino: 1, hue: [18, 26], muoto: 0.9, kuvio: 2, p: [{ k: 'siivila', a: 0 }, { k: 'piikki', a: 0.7 }, { k: 'piikki', a: 1.5 }, { k: 'piikki', a: 2.3 }, { k: 'siima', a: Math.PI }] },
  { n: 'kuningaspeto', alku: 3, paino: 0.9, hue: [0, 8], peto: true, muoto: 1.08, kuvio: 2, p: [{ k: 'leuka', a: 0 }, { k: 'piikki', a: 1.2 }, { k: 'siima', a: 2.7 }, { k: 'siima', a: Math.PI }] },
  // The hot spring: one bursts when it dies, one hunts unharmed over the vents.
  { n: 'kuplari', vesi: 'lahde', alku: 0, paino: 3.5, kuvio: 1, hue: [125, 142], muoto: 0.9, p: [{ k: 'siivila', a: 0 }, { k: 'karvat', a: 2.2 }] },
  { n: 'hehkupeto', vesi: 'lahde', alku: 0, paino: 1.4, kuvio: 2, hue: [8, 18], peto: true, kuuma: true, muoto: 1.1, p: [{ k: 'leuka', a: 0 }, { k: 'karvat', a: 1.6 }, { k: 'siima', a: Math.PI }] },
  // The deep: one that lights the dark, and one whose light looks like food.
  { n: 'lyhty', vesi: 'syvyys', alku: 0, paino: 3.5, hue: [165, 200], hohto: true, p: [{ k: 'siivila', a: 0 }, { k: 'siima', a: Math.PI }, { k: 'siima', a: 2.5 }] },
  { n: 'krotti', vesi: 'syvyys', alku: 0, paino: 1.6, kuvio: 2, hue: [275, 290], peto: true, viehe: true, nako: 0.45, rynnii: 1.5, muoto: 0.95, p: [{ k: 'leuka', a: 0, s: 2 }, { k: 'siima', a: Math.PI }] },
  // The whirlpools: one drifts and is a big meal, one is quick but tires soon.
  { n: 'ajelehtija', vesi: 'virta', alku: 0, paino: 3, kuvio: 1, hue: [245, 262], muoto: 0.88, antaa: 8, p: [{ k: 'siivila', a: 0 }, { k: 'karvat', a: 0.9 }, { k: 'karvat', a: 2.2 }] },
  { n: 'nuoli', vesi: 'virta', alku: 0, paino: 1.5, kuvio: 2, hue: [330, 345], peto: true, rynnii: 1.3, jaksaa: 2.2, muoto: 1.28, p: [{ k: 'leuka', a: 0 }, { k: 'siima', a: Math.PI, s: 2 }] },
  // Under the ice: one behind shields, and one whose bite chills.
  { n: 'kilpikko', vesi: 'jaa', alku: 0, paino: 3, kuvio: 1, hue: [150, 170], muoto: 0.92, p: [{ k: 'siivila', a: 0 }, { k: 'kilpi', a: 1.2 }, { k: 'siima', a: Math.PI }] },
  { n: 'huurrepeto', vesi: 'jaa', alku: 0, paino: 1.5, kuvio: 2, hue: [350, 360], peto: true, kylma: true, p: [{ k: 'leuka', a: 0 }, { k: 'piikki', a: 2.2 }, { k: 'siima', a: Math.PI }] },
  // The weeds: one spiky grazer, and one that waits in the thicket.
  { n: 'lehtio', vesi: 'metsa', alku: 0, paino: 3, kuvio: 2, hue: [48, 60], muoto: 1.05, p: [{ k: 'siivila', a: 0 }, { k: 'piikki', a: 2.4 }, { k: 'siima', a: Math.PI }] },
  { n: 'vaanija', vesi: 'metsa', alku: 0, paino: 1.7, kuvio: 1, hue: [0, 12], peto: true, vaanii: true, nako: 0.6, rynnii: 1.35, jaksaa: 3, p: [{ k: 'leuka', a: 0, s: 2 }, { k: 'siima', a: 2.6 }] },
];
function uusiOlio(x, y, t) {
  const sopii = LAJIT.filter(l => l.alku <= Math.max(0, t) && (!l.vesi || l.vesi === vesiNyt()));
  let s = Math.random() * sopii.reduce((n, l) => n + l.paino, 0);
  const l = sopii.find(l => (s -= l.paino) < 0) || sopii[0];
  const tt = t + satu(-0.1, 0.25), max = KESTO[l.peto ? 'peto' : 'rauhaisa'] * Math.pow(2, tt);
  return luoOlio(x, y, tt, l.p, { muoto: l.muoto || 1, kuvio: l.kuvio || 0, hue: satu(...l.hue), peto: l.peto, laji: l.n, kuuma: l.kuuma, hohto: l.hohto, viehe: l.viehe, antaa: l.antaa, jaksaa: l.jaksaa, kylma: l.kylma, vaanii: l.vaanii, nako: l.nako || 1, rynnii: l.rynnii || 1, hp: max, max });
}
const VARIT = [36, 96, 176, 222, 285, 340];
function uusiPelaaja(suu) {
  P = luoOlio(0, 0, 0, [], { hue: VARIT[0], pelaaja: true, koot: 0, ruoka: 0, tilasto: { leva: 0, liha: 0, kuoriutui: 0, aika: 0 }, paikat: [{ k: suu, a: 0, s: 1 }, { k: 'siima', a: Math.PI, s: 1 }], loydetyt: [suu, 'siima'], muutokset: [], keho: [...KEHO], reitti: arvoReitti() });
  P.h = -Math.PI / 2;
  paivitaPelaaja(); P.hp = P.max;
}
function paivitaPelaaja() {
  P.osat = levita(P.paikat); Object.assign(P, ominaisuudet(P.osat, P.keho));
  const osuus = P.hp / P.max; // a tougher body is not hurt by becoming it
  P.max = KESTO.pelaaja * Math.pow(2, P.koot) * P.kesto * (on('kuori') ? 1.4 : 1); P.hp = P.max * Math.min(1, osuus);
  if (on('kuori')) P.vauhti *= 0.93;
  P.kauko = 1 + 0.14 * suurin(P, 'silma');
}

// ---- keeping the water around the player full
function renkaaseen(min, max) { const a = satu(0, 7), d = satu(min, max); return { x: kam.x + Math.cos(a) * d, y: kam.y + Math.sin(a) * d }; }
function tayta(alussa) {
  const n = nako(), kaukana = o => et(o, kam) > n * 2.3, min = alussa ? n * 0.45 : n * 1.12, max = n * 2;
  oliot = oliot.filter(o => o.pelaaja || (!kaukana(o) && o.t > kam.t - 2.2));
  ruoat = ruoat.filter(r => !kaukana(r) && r.t > kam.t - 1.6);
  const maara = [0, 0, 0, 0];
  for (const o of oliot) if (!o.pelaaja) maara[Math.max(0, Math.min(3, Math.round(o.t) - P.koot + 1))]++;
  const halutaan = [P.koot ? 7 : 0, P.koot ? 11 : 14, 4, 2]; // a size smaller, the same, a size bigger, and the shadows two sizes bigger
  for (let i = 0; i < 4; i++) for (let k = maara[i]; k < halutaan[i]; k++) {
    const t = P.koot + i - 1, p = renkaaseen(alussa && i > 1 ? n * 1.1 : min, max);
    oliot.push(uusiOlio(p.x, p.y, t));
  }
  let levat = 0, lihat = 0;
  for (const r of ruoat) r.liha ? lihat++ : levat++;
  while (levat < 42) {
    const p = renkaaseen(alussa ? n * 0.2 : min, max), m = 3 + Math.floor(satu(0, 5));
    for (let i = 0; i < m; i++) uusiRuoka(p.x + satu(-2, 2) * koko(P.koot), p.y + satu(-2, 2) * koko(P.koot), P.koot, false);
    levat += m;
  }
  for (; lihat < 14; lihat++) { const p = renkaaseen(alussa ? n * 0.3 : min, max); uusiRuoka(p.x, p.y, P.koot, true); }
}
function uusiRuoka(x, y, t, liha) { ruoat.push({ x, y, t, liha, vx: 0, vy: 0, r: koko(t) * satu(0.26, 0.38), vaihe: satu(0, 9) }); }

// ---- one step
function askel(dt) {
  aika += dt; P.tilasto.aika += dt;
  ohjaaPelaaja();
  for (const o of oliot) if (!o.pelaaja) ajattele(o, dt);
  for (const o of oliot) liikuta(o, dt);
  vedenAskel(dt);
  tormaykset();
  syominen(dt); omatAskel(dt); ruoat = ruoat.filter(r => !r.syoty);
  for (const p of pilvet) { p.ika += dt; p.r += p.kasvu * dt; }
  pilvet = pilvet.filter(p => p.ika < 3.2);
  for (const h of hiput) { h.ika += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vx *= 1 - 2 * dt; h.vy *= 1 - 2 * dt; }
  hiput = hiput.filter(h => h.ika < h.kesto);
  for (const o of oliot.filter(o => o.hp <= 0)) kuole(o);
  punainen = Math.max(0, punainen - dt * 1.6);
  if (P.kuollut > 0 && (P.kuollut -= dt) <= 0) kuoriudu();
  if (!P.kuollut) { P.hp = Math.min(P.max, P.hp + P.max * 0.012 * dt); P.t = P.koot + 0.55 * Math.min(1, P.ruoka / NALKA[P.koot]); P.r += (koko(P.t) - P.r) * Math.min(1, dt * 4); }
  const seuraa = Math.min(1, dt * 5);
  kam.x += (P.x + P.vx * 0.25 - kam.x) * seuraa; kam.y += (P.y + P.vy * 0.25 - kam.y) * seuraa;
  kam.t += (P.koot - kam.t) * Math.min(1, dt * 1.3);
  kotelonAskel(dt); if (tila !== 'peli') return;
  tayta();
  if (kerroKohta > 0 && (kerroKohta -= dt) <= 0) { if (neuvo > 0) kerroKohta = 0.5; else kerroVesi(); }
  if ((talteen -= dt) <= 0) tallenna();
  if (avaaKohta > 0 && (avaaKohta -= dt) <= 0) avaaMuokkaus();
}
function ohjaaPelaaja() {
  let x = 0, y = 0;
  if (tatti) { const d = Math.hypot(tatti.dx, tatti.dy); if (d > 6) { const m = Math.min(1, d / 46); x = tatti.dx / d * m; y = tatti.dy / d * m; } }
  P.wx = x; P.wy = y;
  if (x || y) neuvottu.ui = true;
}
const samaMaailma = o => o.t - P.koot < 1.6; // the shadows two sizes up do not touch anyone yet
function ajattele(o, dt) {
  o.lepo -= dt;
  let kohde = null, paras = 1e9, pako = null;
  if (o.peto && o.lepo <= 0) for (const m of oliot) {
    if (m === o || m.peto || m.kuollut || m.suoja > 0 || m.r > o.r * 1.5 || m.r < o.r * 0.3) continue;
    const d = et(o, m) - m.r;
    if (d < o.r * 7 * o.nako * (VEDET[vesiNyt()].nako || 1) * (m.pelaaja && on('haamu') ? 0.5 : 1) * (tiheikossa(m) ? 0.25 : 1) && d < paras) { paras = d; kohde = m; }
  }
  if (!o.peto) for (const m of oliot) {
    if (m === o || m.kuollut || !m.hyokkays || m.r < o.r * 0.6 || (!m.peto && !m.pelaaja) || (m.pelaaja && suurin(P, 'valo'))) continue;
    const d = et(o, m) - m.r;
    if (d < o.r * 3.6 && d < paras) { paras = d; pako = m; }
  }
  let voima = 0.42;
  if (kohde) {
    o.suunta = Math.atan2(kohde.y - o.y, kohde.x - o.x); voima = PETO_VAUHTI * o.rynnii; o.jahti += dt;
    if (o.jahti > (o.jaksaa || PETO_JAKSAA)) { o.jahti = 0; o.lepo = PETO_LEPAA; o.suunta += Math.PI; }
  } else if (pako) { o.suunta = Math.atan2(o.y - pako.y, o.x - pako.x); voima = 0.8; } else {
    o.jahti = Math.max(0, o.jahti - dt); o.suunta += Math.sin(aika * 0.7 + o.vaihe * 5) * dt * 0.9;
  }
  const muu = kohde || pako, valoon = !muu && !o.peto && suurin(P, 'valo');
  if (valoon && !P.kuollut && et(o, P) < P.r * (5 + 2 * valoon)) { o.suunta = Math.atan2(P.y - o.y, P.x - o.x); voima = 0.5; }
  if (o.vaanii && !muu && aukot.length) { // back to the nearest thicket, to wait
    const a = aukot.reduce((a, b) => et(a, o) < et(b, o) ? a : b); o.suunta = Math.atan2(a.y - o.y, a.x - o.x); voima = et(a, o) < a.r * 0.4 ? 0.03 : 0.5;
  }
  if (muu && Math.random() < dt) syoksy(o);
  o.katse = muu ? kulma(Math.atan2(muu.y - o.y, muu.x - o.x) - o.h) : 0;
  o.wx = Math.cos(o.suunta) * voima; o.wy = Math.sin(o.suunta) * voima;
}
function liikuta(o, dt) {
  o.valahdys = Math.max(0, o.valahdys - dt * 4); o.suoja -= dt; o.auki = Math.max(0, o.auki - dt * 4);
  o.hidas -= dt; o.potku -= dt; o.suihkuLepo -= dt; o.sahkoLepo -= dt; o.salama -= dt;
  if (o.kuollut) return;
  const m = Math.hypot(o.wx, o.wy);
  if (o.pelaaja) o.katse = m ? kulma(Math.atan2(o.wy, o.wx) - o.h) : 0;
  let ero = 0;
  if (m > 0.02) { ero = kulma(Math.atan2(o.wy, o.wx) - o.h); o.h += Math.max(-o.kaanto * dt, Math.min(o.kaanto * dt, ero)); }
  // A big creature is not as much faster as it is bigger, or nobody could flee from it.
  const yks = koko(P.koot + (o.pelaaja ? 0 : 0.4 * (o.t - P.koot))), v = o.vauhti * (o.hidas > 0 ? 0.4 : 1) * (vimmassa(o) ? 1.35 : 1) * (o.saikky > 0 ? 1.45 : 1) * yks * m * Math.max(0.3, Math.cos(ero)), k = Math.min(1, dt * (vesiNyt() === 'jaa' ? 1.1 : 3.4)); // ice water is slippery
  o.vx += (Math.cos(o.h) * v - o.vx) * k; o.vy += (Math.sin(o.h) * v - o.vy) * k;
  o.x += o.vx * dt; o.y += o.vy * dt;
  const rakko = suurin(o, 'myrkky');
  if (rakko) {
    o.myrkkyAika -= dt;
    if (o.myrkkyAika <= 0) { o.myrkkyAika = 0.5; pilvet.push({ x: o.x - Math.cos(o.h) * o.r * 1.2, y: o.y - Math.sin(o.h) * o.r * 1.2, r: o.r * 0.5 * mitta(rakko), kasvu: o.r * 0.22 * mitta(rakko), ika: 0, kuka: o, teho: 0.45 * rakko * Math.pow(2, o.t) }); }
  }
}
const suurin = (o, k) => o.osat.reduce((n, p) => p.k === k ? Math.max(n, p.s) : n, 0); // the size of its biggest part of a kind, 0 when it has none
const SUIHKU_LEPO = 2.5, SAHKO_LEPO = 4;
function syoksy(o) { // one push straight ahead; the drag in liikuta() ends it
  if (o.kuollut || o.suihkuLepo > 0 || !suurin(o, 'suihku')) return false;
  o.suihkuLepo = SUIHKU_LEPO / mitta(suurin(o, 'suihku')) / (o.pelaaja && on('tupla') ? 2 : 1);
  if (o.pelaaja && on('potku')) { o.potku = 0.6; o.suoja = Math.max(o.suoja, 0.6); }
  const v = 20 * mitta(suurin(o, 'suihku')) * koko(P.koot);
  o.vx += Math.cos(o.h) * v; o.vy += Math.sin(o.h) * v;
  if (et(o, P) < nako()) { soi('suhahdus', o.pelaaja ? 0.4 : 0.15, 1.3); roiske(o.x - Math.cos(o.h) * o.r, o.y - Math.sin(o.h) * o.r, 190, 8, o.r); }
  return true;
}
function vahingoita(o, kuka, maara, avain) {
  if (o.suoja > 0 || o.kuollut || (o.osui.get(avain) || 0) > aika) return false;
  o.osui.set(avain, aika + 0.5);
  for (const q of o.osat) if (q.k === 'kilpi' && Math.abs(kulma(Math.atan2(kuka.y - o.y, kuka.x - o.x) - o.h - q.a)) < 0.45 + 0.15 * q.s) { maara *= [0, 0.45, 0.25, 0.1][q.s]; break; }
  o.hp -= maara; o.valahdys = 0.8;
  if (kuka === P) o.syyllinen = P;
  if (kuka.kylma) o.hidas = 1.2;
  if (o.pelaaja && on('pako')) P.saikky = 1.5;
  if (o.pelaaja && kuka.osat && on('nahka')) vahingoita(kuka, { x: o.x, y: o.y }, 1.3 * Math.pow(2, o.t), 'nahka');
  if (o.pelaaja) { punainen = 1; osumaSuunta = Math.atan2(kuka.y - o.y, kuka.x - o.x); pysahdys = 0.05; soi('osuma', 0.5); navigator.vibrate && navigator.vibrate(25); }
  return true;
}
function tormaykset() {
  for (let i = 0; i < oliot.length; i++) for (let j = i + 1; j < oliot.length; j++) {
    const a = oliot[i], b = oliot[j];
    if (a.kuollut || b.kuollut || !samaMaailma(a) || !samaMaailma(b)) continue;
    const d = et(a, b) || 0.01, vali = (sade(a, b) + sade(b, a)) * 0.95;
    if (d > vali + (a.r + b.r) * 0.9) continue;
    iske(a, b); iske(b, a);
    if (d < vali) {
      for (const [x, y] of [[a, b], [b, a]]) if (x.pelaaja && on('kylma')) y.hidas = 1.5;
      for (const [x, y] of [[a, b], [b, a]]) if (x.potku > 0 && vahingoita(y, x, 2.4 * Math.pow(2, x.t), 'potku')) { soi('litsahdus', 0.45, 0.8); pysahdys = 0.04; }
      const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, ma = a.r * a.r, mb = b.r * b.r, yli = vali - d;
      a.x -= nx * yli * mb / (ma + mb); a.y -= ny * yli * mb / (ma + mb);
      b.x += nx * yli * ma / (ma + mb); b.y += ny * yli * ma / (ma + mb);
    }
  }
  for (const p of pilvet) for (const o of oliot) {
    if (o !== p.kuka && samaMaailma(p.kuka) && !o.osat.some(x => x.k === 'myrkky') && samaMaailma(o) && et(o, p) < p.r + o.r * 0.6) { if (p.kuka === P && on('tahma')) o.hidas = 1.5; vahingoita(o, p, p.teho, 'myrkky'); }
  }
}
function iske(a, b) {
  const sahko = suurin(a, 'sahko');
  if (sahko && a.sahkoLepo <= 0 && !(b.suoja > 0) && b.r > a.r * 0.5 && et(a, b) < (a.r + b.r) * 1.05 * mitta(sahko)) {
    a.sahkoLepo = SAHKO_LEPO; a.salama = 0.3; a.salamaan = [a, b];
    if (vahingoita(b, a, 1.8 * sahko * Math.pow(2, a.t), 'sahko') && et(a, P) < nako()) soi('naksu', 0.4, 1.4);
    if (a.pelaaja && on('ketju')) for (const o of oliot.filter(o => o !== a && o !== b && !o.kuollut && samaMaailma(o) && et(o, b) < a.r * 7).sort((x, y) => et(x, b) - et(y, b)).slice(0, 2)) { a.salamaan.push(o); vahingoita(o, a, 1.8 * sahko * Math.pow(2, a.t), 'sahko'); }
  }
  for (let i = 0; i < a.osat.length; i++) {
    const o = a.osat[i];
    const voima = o.k === 'siima' && a.pelaaja && on('hanta') ? 0.7 : VOIMA[o.k];
    if (!voima) continue;
    const k = karki(a, o);
    if (et(k, b) > sade(b, k) * 1.02) continue;
    if (o.k === 'leuka') {
      a.auki = 1;
      if (b.r < a.r * 0.62 * mitta(o.s) / mitta(1) && !(b.suoja > 0)) { b.hp = 0; b.nielty = a; return; }
    }
    if (!vahingoita(b, a, voima * o.s * (vimmassa(a) ? 1.8 : 1) * Math.pow(2, a.t), a.vaihe + ':' + i)) continue;
    if (o.k === 'karsa') { a.auki = 1; if (a.pelaaja) syo(1.2 * o.s, k.x, k.y, b.hue, true); else a.hp = Math.min(a.max, a.hp + a.max * 0.05); } else {
      const n = Math.atan2(b.y - a.y, b.x - a.x), v = 5 * koko(P.koot);
      b.vx += Math.cos(n) * v; b.vy += Math.sin(n) * v;
    }
    if (a.pelaaja && o.k === 'piikki' && on('mato')) b.myrkytys = 3;
    if (a.pelaaja && o.k === 'piikki' && on('ahmatti')) syo(1, k.x, k.y, b.hue, true);
    roiske(k.x, k.y, b.hue, 5, a.r);
    if (a.pelaaja) { soi('litsahdus', 0.45, 1.1); pysahdys = 0.035; }
  }
}
function roiske(x, y, hue, n, r) {
  for (let i = 0; i < n; i++) { const a = satu(0, 7), v = satu(1, 5) * r; hiput.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r * satu(0.06, 0.18), hue, ika: 0, kesto: satu(0.4, 0.9) }); }
}
function kuole(o) {
  if (o.kuollut) return;
  if (o.pelaaja && on('henki') && P.henki !== P.koot) { P.henki = P.koot; P.hp = P.max * 0.5; P.suoja = 2.5; soi('kuplat', 0.5); kerro('Toinen henki pelasti sinut!', 2.5); return; }
  roiske(o.x, o.y, o.hue, 14, o.r);
  if (o.pelaaja) {
    o.kuollut = 1.6; o.tilasto.kuoriutui++; avaaKohta = 0; tatti = null; soi('pop', 0.6, 0.7); kerro('Tulit syödyksi! Kuoriudut uudelleen…', 2.2);
    return;
  }
  oliot.splice(oliot.indexOf(o), 1);
  if (o.laji === 'kuplari' && !o.nielty && samaMaailma(o)) { pilvet.push({ x: o.x, y: o.y, r: o.r * 1.2, kasvu: o.r * 1.1, ika: 1.4, kuka: { t: o.t, osat: [] }, teho: 1.2 * Math.pow(2, o.t), kuuma: true }); if (et(o, P) < nako()) soi('pop', 0.5, 0.6); }
  if (on('jano') && (o.syyllinen === P || o.nielty === P || o.myrkytys > 0)) P.huuma = 4;
  if (o.nielty) { if (o.nielty === P) syo(2, o.x, o.y, o.hue, true); return; }
  if (et(o, P) < nako()) soi('pop', 0.4);
  const n = o.antaa || (o.r > P.r * 1.1 ? 6 : 4);
  for (let i = 0; i < n; i++) uusiRuoka(o.x + satu(-0.7, 0.7) * o.r, o.y + satu(-0.7, 0.7) * o.r, P.koot, true);
}
function kuoriudu() {
  let paras = null, pisteet = -1;
  for (let i = 0; i < 40; i++) {
    const a = satu(0, 7), d = satu(8, 20) * koko(P.koot), p = { x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d };
    const s = Math.min(...oliot.filter(o => !o.pelaaja && o.hyokkays).map(o => et(o, p) - o.r), 1e6);
    if (s > pisteet) { pisteet = s; paras = p; }
  }
  Object.assign(P, paras, { kuollut: 0, hp: P.max, suoja: 3, vx: 0, vy: 0 });
  roiske(P.x, P.y, 50, 12, P.r); soi('kuplat', 0.5);
}

// ---- eating and growing
function syominen(dt) {
  for (const r of ruoat) { r.x += r.vx * dt + Math.sin(aika + r.vaihe) * r.r * 0.12 * dt; r.y += r.vy * dt; r.vx *= 1 - 3 * dt; r.vy *= 1 - 3 * dt; }
  for (const o of oliot) {
    if (o.kuollut || !samaMaailma(o)) continue;
    for (const s of o.osat) {
      if (s.k !== 'siivila' && s.k !== 'leuka') continue;
      const k = karki(o, s), liha = s.k === 'leuka';
      for (const r of ruoat) {
        if (r.syoty) continue;
        const d = et(r, k);
        if (d > o.r * (o.pelaaja && on('imu') ? 3 : 1.1) * mitta(s.s) + r.r) continue;
        if (r.liha !== liha && !(o.pelaaja && on('kaikki'))) { if (o.pelaaja && d < o.r * 0.4 && !o.osat.some(x => x.k === (r.liha ? 'leuka' : 'siivila'))) neuvoKerran('vaara' + r.liha, r.liha ? 'Siivilä ei syö lihaa. Etsi vihreää levää.' : 'Leuat eivät syö levää. Etsi lihaa tai pure muita.'); continue; }
        if (o.pelaaja) { o.auki = Math.max(o.auki, 0.7); r.vx += (k.x - r.x) * 9 * dt; r.vy += (k.y - r.y) * 9 * dt; }
        if (d < o.r * 0.34 * mitta(s.s) + r.r) { r.syoty = true; o.auki = 1; if (o.pelaaja) syo(r.liha ? 1.5 : 1, r.x, r.y, r.liha ? 5 : 110, r.liha); }
      }
    }
  }
}
const KASVOIT = ['', 'Kasvoit! Syvyyden varjot ovat nyt kokoisiasi.', 'Kasvoit taas! Täällä joku antaa sähköiskuja.', 'Kasvoit! Nyt liikkeellä on kuningaspetoja.', 'Olet jo iso! Vielä vähän, ja pääset maalle.'];
function syo(n, x, y, hue, liha) {
  if (P.kuollut || P.hp <= 0) return; // eaten in this same step
  soi('nams', 0.35, satu(0.95, 1.2)); roiske(x, y, hue, 4, P.r);
  neuvottu.syo = true; P.tilasto[liha ? 'liha' : 'leva'] += n;
  P.hp = Math.min(P.max, P.hp + P.max * 0.05 * n);
  P.ruoka += n;
  if (P.ruoka < NALKA[P.koot]) return;
  if (P.koot === VIIMEINEN) { P.ruoka = NALKA[VIIMEINEN]; if (!kaynyt) maalle(); return; }
  P.koot++; P.ruoka = 0; paivitaPelaaja(); P.hp = P.max; P.suoja = 3;
  soi('onnistui', 0.3); roiske(P.x, P.y, 50, 24, P.r);
  kerro(KASVOIT[P.koot], 3.5); if (VAIHTUU.includes(P.koot)) kerroKohta = 2.5; avaaKohta = 1.5; koteloAika = Math.min(koteloAika, 5); tallenna();
}

// ---- shells with a new part inside
function kotelonAskel(dt) {
  if (!kotelo) {
    if (P.loydetyt.length - 2 + P.muutokset.length >= VALINTOJA[P.koot]) return;
    if (P.kuollut || (koteloAika -= dt) > 0) return;
    if (!arvoTarjous().length) { koteloAika = 10; return; }
    const p = renkaaseen(nako() * 0.95, nako() * 1.3);
    kotelo = p;
    neuvoKerran('kotelo', 'Seuraa keltaista nuolta: kotelosta saat valita yhden kolmesta.');
    return;
  }
  const r = koko(P.koot);
  if (et(kotelo, kam) > nako() * 4) { kotelo = null; koteloAika = 1; return; }
  if (P.kuollut || et(kotelo, P) > P.r + r * 1.1) return;
  soi('kupla', 0.5); roiske(kotelo.x, kotelo.y, 50, 18, r);
  kotelo = null; koteloAika = 24; tarjolla = arvoTarjous(); naytaValinta();
}

// ---- short texts
function kerro(t, s) { $('viesti').firstElementChild.textContent = t; $('viesti').classList.remove('hidden'); neuvo = s; }
function neuvoKerran(k, t) { if (!neuvottu[k]) { neuvottu[k] = true; kerro(t, 3.5); } }

// ---- drawing
function piirra() {
  const z = skaala / P.kauko / Math.pow(KASVU, kam.t), sx = x => (x - kam.x) * z + W / 2, sy = y => (y - kam.y) * z + H / 2;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const vesi = VEDET[vesiNyt()], savy = vesi.savy, v = g.createLinearGradient(0, 0, 0, H);
  v.addColorStop(0, `hsl(${savy} ${vesi.kylla}% ${28 + kam.t * 2 + (vesi.valo || 0)}%)`); v.addColorStop(1, `hsl(${savy + vesi.ero} ${vesi.kylla + 6}% ${11 + (vesi.valo || 0)}%)`);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  // Three layers of dust; the nearer ones drift past faster.
  for (let l = 0; l < 3; l++) {
    const s = 0.35 + l * 0.3, n = 16 + l * 6;
    g.fillStyle = `rgba(210,255,245,${0.05 + l * 0.05})`;
    for (let i = 0; i < n; i++) {
      const px = (((i * 397.3 + l * 91) - kam.x * z * s + Math.sin(aika * 0.3 + i) * 8) % (W + 80) + W + 80) % (W + 80) - 40;
      const py = (((i * 251.9 + l * 47) - kam.y * z * s + aika * 5 * s) % (H + 80) + H + 80) % (H + 80) - 40;
      g.beginPath(); g.arc(px, py, l === 0 ? 14 + i % 5 * 7 : 1 + (i % 3) * (l * 0.6), 0, 7); g.fill();
    }
  }
  piirraTausta(z); piirraAukot(z, sx, sy, false);
  const nakyy = (o, r) => { const x = sx(o.x), y = sy(o.y), q = r * z; return x > -q && y > -q && x < W + q && y < H + q; };
  const olio = o => {
    if (o.kuollut || !nakyy(o, o.r * 2.4)) return;
    const syva = Math.max(0, Math.min(1, (o.t - kam.t - 1.3) / 0.5));
    g.save(); g.translate(sx(o.x), sy(o.y)); g.rotate(o.h); const k = o.r * z; g.scale(k, k);
    g.globalAlpha = 1 - 0.7 * syva;
    piirraOlio(g, o, aika);
    g.restore();
    if (o.salama > 0) for (let i = 1; i < o.salamaan.length; i++) { const [p, q] = [o.salamaan[i > 1 ? 1 : 0], o.salamaan[i]]; piirraSalama(sx(p.x), sy(p.y), sx(q.x), sy(q.y)); }
    if (syva < 0.5 && !o.pelaaja && o.hp < o.max) palkki(sx(o.x), sy(o.y) - k * 1.35, Math.max(22, k * 1.2), o.hp / o.max);
    if (o.suoja > 0 && !syva) { g.strokeStyle = `rgba(200,250,255,${Math.min(0.7, o.suoja)})`; g.lineWidth = 3; g.beginPath(); g.arc(sx(o.x), sy(o.y), k * 1.6 + Math.sin(aika * 6) * 2, 0, 7); g.stroke(); }
  };
  const jarj = oliot.slice().sort((a, b) => b.t - a.t);
  for (const o of jarj) if (!samaMaailma(o)) olio(o);
  for (const r of ruoat) {
    if (!nakyy(r, r.r * 2)) continue;
    const x = sx(r.x), y = sy(r.y), q = r.r * z * (1 + 0.06 * Math.sin(aika * 3 + r.vaihe));
    if (!r.liha) { piirraLeva(x, y, q, r.vaihe); continue; }
    g.fillStyle = '#ff8f7a'; g.strokeStyle = '#a8382c'; g.lineWidth = Math.max(1, q * 0.18);
    g.beginPath();
    g.ellipse(x, y, q * 1.15, q * 0.8, r.vaihe, 0, 7); g.stroke(); g.fill();
    g.fillStyle = '#ffffff77'; g.beginPath(); g.arc(x - q * 0.3, y - q * 0.3, q * 0.2, 0, 7); g.fill();
  }
  for (const p of pilvet) if (nakyy(p, p.r)) { g.fillStyle = `rgba(${p.kuuma ? '255,150,60' : '190,225,50'},${(p.kuuma ? 0.7 : 0.32) * (1 - p.ika / 3.2)})`; g.beginPath(); g.arc(sx(p.x), sy(p.y), p.r * z, 0, 7); g.fill(); }
  for (const o of jarj) if (samaMaailma(o)) olio(o);
  for (const p of poikaset) { g.save(); g.translate(sx(p.x), sy(p.y)); g.rotate(p.h); g.scale(P.r * 0.34 * z, P.r * 0.34 * z); piirraOlio(g, { osat: [{ k: 'siima', a: Math.PI, s: 1 }], hue: P.hue, vaihe: p.i * 2, muoto: 1, kuvio: 0 }, aika); g.restore(); }
  piirraAukot(z, sx, sy, true);
  if (vesiNyt() === 'syvyys') piirraPimeys(z, sx, sy);
  if (kotelo) piirraKotelo(sx(kotelo.x), sy(kotelo.y), koko(P.koot) * z);
  for (const h of hiput) { g.fillStyle = `hsla(${h.hue} 85% 75% / ${1 - h.ika / h.kesto})`; g.beginPath(); g.arc(sx(h.x), sy(h.y), Math.max(1, h.r * z), 0, 7); g.fill(); }
  if (punainen > 0) {
    const q = P.r * z * 2; g.strokeStyle = `rgba(255,80,60,${punainen})`; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.arc(sx(P.x), sy(P.y), q, osumaSuunta - 0.5, osumaSuunta + 0.5); g.stroke();
  }
  if (tatti && tila === 'peli') {
    const d = Math.hypot(tatti.dx, tatti.dy), m = d > 46 ? 46 / d : 1;
    g.fillStyle = '#ffffff1c'; g.beginPath(); g.arc(tatti.x, tatti.y, 46, 0, 7); g.fill();
    g.fillStyle = '#ffffff4d'; g.beginPath(); g.arc(tatti.x + tatti.dx * m, tatti.y + tatti.dy * m, 20, 0, 7); g.fill();
  }
}
function piirraLeva(x, y, q, vaihe) {
  g.fillStyle = '#6fdc4f'; g.strokeStyle = '#2a7d2a'; g.lineWidth = Math.max(1, q * 0.18); g.beginPath();
  for (let i = 0; i < 3; i++) { const a = vaihe + i * 2.09; g.moveTo(x + Math.cos(a) * q * 0.55 + q * 0.6, y + Math.sin(a) * q * 0.55); g.arc(x + Math.cos(a) * q * 0.55, y + Math.sin(a) * q * 0.55, q * 0.6, 0, 7); }
  g.stroke(); g.fill();
  g.fillStyle = '#ffffff77'; g.beginPath(); g.arc(x - q * 0.3, y - q * 0.3, q * 0.2, 0, 7); g.fill();
}
function piirraSalama(x, y, x2, y2) {
  g.strokeStyle = '#d5f7ff'; g.lineWidth = 3; g.lineJoin = 'round';
  for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(x, y); for (let i = 1; i < 6; i++) g.lineTo(x + (x2 - x) * i / 6 + satu(-9, 9), y + (y2 - y) * i / 6 + satu(-9, 9)); g.lineTo(x2, y2); g.stroke(); }
}
// What grows in the background at each size: threads, rings, algae shells, weeds.
function piirraTausta(z) {
  const k = Math.round(kam.t), n = 7;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const s = 0.5, l = W + 260, kk = H + 260;
    const x = ((i * 431.7 + k * 97 - kam.x * z * s) % l + l) % l - 130, y = ((i * 283.1 + k * 53 - kam.y * z * s) % kk + kk) % kk - 130, q = 34 + (i * 37) % 40;
    g.save(); g.translate(x, y); g.rotate(i * 1.3 + Math.sin(aika * 0.2 + i) * 0.1);
    g.strokeStyle = g.fillStyle = `hsla(${VEDET[vesiNyt()].savy + 15} 60% 65% / .13)`; g.lineWidth = 5; g.beginPath();
    if (k === 0) { g.arc(0, 0, q, 0, 7); g.stroke(); } else if (k === 1) { for (let j = 0; j <= 12; j++) g.lineTo((j - 6) * q / 4, Math.sin(j * 0.9 + aika * 0.5) * 12); g.stroke(); } else if (k === 2) {
      g.ellipse(0, 0, q * 1.4, q * 0.45, 0, 0, 7); for (let j = -3; j <= 3; j++) { g.moveTo(j * q * 0.33, -q * 0.34); g.lineTo(j * q * 0.33, q * 0.34); } g.stroke();
    } else for (let j = -2; j <= 2; j++) { g.beginPath(); g.moveTo(j * 7, q); g.quadraticCurveTo(j * 22 + Math.sin(aika + j) * 6, 0, j * 30, -q * (k === 4 ? 1.9 : 1.2)); g.stroke(); }
    g.restore();
  }
}
function palkki(x, y, l, osuus) { g.fillStyle = '#0007'; g.fillRect(x - l / 2, y, l, 4); g.fillStyle = '#ff7b6b'; g.fillRect(x - l / 2, y, l * Math.max(0, osuus), 4); }
function piirraKotelo(x, y, q) {
  const reunassa = x < 24 || y < 24 || x > W - 24 || y > H - 24, syke = 1 + 0.08 * Math.sin(aika * 5);
  if (reunassa) { // the way to it, at the edge of the screen
    const a = Math.atan2(y - H / 2, x - W / 2), k = Math.min((W / 2 - 26) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - Math.min(92, H * 0.14)) / Math.abs(Math.sin(a) || 1e-6));
    g.save(); g.translate(W / 2 + Math.cos(a) * k, H / 2 + Math.sin(a) * k); g.rotate(a); g.scale(syke, syke);
    g.fillStyle = '#ffd95e'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -11); g.lineTo(-3, 0); g.lineTo(-8, 11); g.fill(); g.restore();
    return;
  }
  const v = g.createRadialGradient(x, y, 0, x, y, q * 2.4);
  v.addColorStop(0, 'rgba(255,225,110,.75)'); v.addColorStop(1, 'rgba(255,225,110,0)');
  g.fillStyle = v; g.beginPath(); g.arc(x, y, q * 2.4 * syke, 0, 7); g.fill();
  g.fillStyle = '#ffe9a3'; g.strokeStyle = '#a9781c'; g.lineWidth = q * 0.1;
  g.beginPath(); g.ellipse(x, y, q * 0.85, q * 0.68, aika * 0.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#7a520c'; g.font = `900 ${q}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y + q * 0.05);
}

// ---- fingers: the stick is born where the thumb lands
kangas.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (tila === 'muokkaus') return muokkausAlas(e);
  if (tila === 'peli' && !tatti && !P.kuollut) tatti = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
});
addEventListener('pointermove', e => {
  if (tila === 'muokkaus') return muokkausSiirra(e);
  // A thumb that stayed down through being eaten or a choice steers again without lifting.
  if (!tatti && tila === 'peli' && !P.kuollut && e.buttons && e.target === kangas) tatti = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  if (!tatti || tatti.id !== e.pointerId) return;
  tatti.dx = e.clientX - tatti.x; tatti.dy = e.clientY - tatti.y;
  // The stick comes along, so turning back is always a short move.
  const d = Math.hypot(tatti.dx, tatti.dy);
  if (d > 60) { const s = (d - 60) / d; tatti.x += tatti.dx * s; tatti.y += tatti.dy * s; tatti.dx -= tatti.dx * s; tatti.dy -= tatti.dy * s; }
});
addEventListener('blur', paastaIrti);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (tila === 'muokkaus') return muokkausYlos(e); if (tatti && tatti.id === e.pointerId) tatti = null; });

// ---- the frame
let ennen = 0, kertyma = 0;
function kehys(nyt) {
  const dt = Math.min(0.1, (nyt - ennen) / 1000 || 0); ennen = nyt;
  if (tila === 'peli') {
    if (pysahdys > 0) pysahdys -= dt;
    else for (kertyma += dt; kertyma >= 1 / 60; kertyma -= 1 / 60) { askel(1 / 60); if (tila !== 'peli') break; }
    if (neuvo > 0 && (neuvo -= dt) <= 0) $('viesti').classList.add('hidden');
    if (neuvo <= 0 && tila === 'peli') {
      if (!neuvottu.ui && aika > 0.6) kerro('Pidä peukalo ruudulla ja vedä: olio ui sinne.', 2);
      else if (neuvottu.ui && !neuvottu.syo) neuvoKerran('ruoka', P.loydetyt[0] === 'leuka' ? 'Syö punaista lihaa. Suun pitää osua.' : 'Syö vihreää levää. Suun pitää osua.');
    }
  }
  if (tila === 'peli') { // the steps above may have ended the round or opened the editor
    $('kasvu').style.width = Math.min(100, P.ruoka / NALKA[P.koot] * 100) + '%';
    $('suihku').classList.toggle('hidden', !P.osat.some(o => o.k === 'suihku')); $('suihku').classList.toggle('lepaa', P.suihkuLepo > 0);
    $('elama').style.width = Math.max(0, P.kuollut ? 0 : P.hp / P.max * 100) + '%';
  } else if (tila === 'alku') { aika += dt; kam.x += dt * 6; }
  if (tila === 'muokkaus') { aika += dt; piirraMuokkaus(); } else if (tila === 'ranta' || tila === 'loppu') { aika += dt; piirraRanta(dt); } else piirra();
  requestAnimationFrame(kehys);
}
function aloita(suu, vanha) {
  uusiPelaaja(suu); if (vanha) palauta(vanha);
  oliot = [P]; ruoat = []; pilvet = []; hiput = []; kam = { x: 0, y: 0, t: P.koot }; kotelo = null; aukot = []; poikaset = []; koteloAika = 8; avaaKohta = 0; kerroKohta = vanha ? 0.5 : 9; kaynyt = !!vanha && vanha.kaynyt;
  tayta(true); P.suoja = 4; tila = 'peli'; neuvottu = vanha ? { ui: true, syo: true } : {}; neuvo = 0; aika = 0;
  for (const k of ['menu', 'loppu', 'viesti']) $(k).classList.add('hidden');
  for (const k of ['hud', 'muokkaa']) $(k).classList.remove('hidden');
  soi('kuplat', 0.5); tallenna();
}
$('levansyoja').onclick = () => aloita('siivila');
$('lihansyoja').onclick = () => aloita('leuka');
$('jatkaPeli').onclick = () => aloita('siivila', lueTallennus());
for (const k of ['uusi', 'uusiOlio']) $(k).onclick = () => naytaMenu(true);
$('muokkaa').onclick = () => { if (tila === 'peli' && !P.kuollut) avaaMuokkaus(); };
$('suihku').addEventListener('pointerdown', e => { e.preventDefault(); if (tila === 'peli') syoksy(P); });
$('jatka').onclick = () => { $('loppu').classList.add('hidden'); tila = 'peli'; P.suoja = 3; for (const k of ['hud', 'muokkaa']) $(k).classList.remove('hidden'); };
uusiPelaaja('siivila'); oliot = [P]; P.kuollut = 1; tayta(true);
naytaMenu(false);
requestAnimationFrame(kehys);
