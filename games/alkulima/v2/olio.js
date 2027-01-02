'use strict';
const $ = id => document.getElementById(id);
// A creature's body and its parts. Everything here is in body units: radius 1, +x is forward.
// alku: the size at which the part is first found; paikka: where it goes when it is tapped on.
const OSAT = {
  siivila: { nimi: 'Siivilä', paikka: 0, len: 0.3, kuvaus: 'Suu, joka syö vihreää levää. Sen pitää osua ruokaan.' },
  leuka: { nimi: 'Leuat', paikka: 0, len: 0.3, kuvaus: 'Suu, joka syö lihaa ja puree muita.' },
  siima: { nimi: 'Siima', paikka: Math.PI, len: 1.1, kuvaus: 'Lisää vauhtia. Paras takana.' },
  karvat: { nimi: 'Värekarvat', paikka: 1.6, len: 0.2, kuvaus: 'Käännyt nopeammin.' },
  piikki: { nimi: 'Piikki', paikka: 0.7, len: 0.55, kuvaus: 'Pistää siitä kohdasta, johon sen laitat.' },
  kilpi: { nimi: 'Kilpi', paikka: 0.9, len: 0.14, kuvaus: 'Torjuu iskut siltä puolelta, jolla se on.' },
  myrkky: { nimi: 'Myrkkyrakko', paikka: 2.5, len: 0.22, kuvaus: 'Jättää perääsi myrkkypilviä.', alku: 1 },
  suihku: { nimi: 'Suihku', paikka: Math.PI, len: 0.2, kuvaus: 'Saat napin, josta syöksyt eteenpäin.', alku: 1 },
  valo: { nimi: 'Lyhty', paikka: 0.5, len: 0.4, kuvaus: 'Rauhalliset oliot uivat valoasi kohti. Valaisee myös pimeän.', alku: 1 },
  silma: { nimi: 'Tähystin', paikka: 1.2, len: 0.35, kuvaus: 'Näet kauemmas joka suuntaan.', alku: 1 },
  sahko: { nimi: 'Sähkö', paikka: 1.9, len: 0.2, kuvaus: 'Iskee itsestään siihen, joka koskee. Latautuu hetken.', alku: 2 },
  lonkero: { nimi: 'Lonkero', paikka: 0.5, len: 0.8, kuvaus: 'Kiskoo edessään olevia luoksesi.', alku: 2 },
  karsa: { nimi: 'Imukärsä', paikka: 0, len: 0.65, kuvaus: 'Suu, joka imee ravintoa elävistä olioista.', alku: 2 },
};
const ONKO_SUU = k => k === 'siivila' || k === 'leuka' || k === 'karsa';
const KASVU = 1.9; // how much bigger each size is than the one before
const koko = t => 10 * Math.pow(KASVU, t);

// keho: how far the edge is pulled at the nose, the front side, the side, the back side and the tail; 1 is the plain egg.
const KEHO = [1, 1, 1, 1, 1], KEHO_MIN = 0.6, KEHO_MAX = 1.5;
function venytys(keho, a) {
  if (!keho) return 1;
  const t = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (Math.PI / 4), i = Math.min(3, Math.floor(t)), u = (1 - Math.cos((t - i) * Math.PI)) / 2;
  return keho[i] + (keho[i + 1] - keho[i]) * u;
}
function reuna(a, keho) {
  const v = venytys(keho, a);
  return { x: 1.12 * Math.cos(a) * v, y: 0.86 * Math.sin(a) * (1 + 0.12 * Math.cos(a)) * v };
}
// How far a creature's edge is from its middle towards a point in the water. The others count as round.
function sade(c, p) {
  if (!c.keho) return c.r;
  const k = Math.atan2(p.y - c.y, p.x - c.x) - c.h, e = reuna(Math.atan2(Math.sin(k) / 0.86, Math.cos(k) / 1.12), c.keho);
  return c.r * Math.hypot(e.x, e.y);
}
// A part's size s is 1, 2 or 3: that many times the strength, and that many places taken.
const MAX_S = 3, mitta = s => 1 + 0.28 * ((s || 1) - 1);
// A part near the nose or the tail is one; on the side it comes as a pair, and counts as one.
const keskella = a => Math.abs(Math.sin(a)) < 0.26;
function levita(paikat) {
  const out = [];
  for (const p of paikat) {
    if (keskella(p.a)) out.push({ k: p.k, s: p.s || 1, a: Math.cos(p.a) > 0 ? 0 : Math.PI });
    else out.push({ k: p.k, s: p.s || 1, a: p.a }, { k: p.k, s: p.s || 1, a: -p.a });
  }
  return out;
}
function ominaisuudet(osat, keho = KEHO) {
  let veto = 0, karvat = 0, hyokkays = 0;
  for (const o of osat) {
    if (o.k === 'siima') veto += o.s * (0.25 + 0.75 * Math.max(0, -Math.cos(o.a)));
    if (o.k === 'karvat') karvat += o.s;
    if (o.k === 'piikki') hyokkays += 1.3 * o.s;
    if (o.k === 'leuka' || o.k === 'sahko') hyokkays += 0.9 * o.s;
    if (o.k === 'karsa') hyokkays += 0.6 * o.s;
  }
  // Long is fast, wide is tough, and a big body turns slowly.
  const pituus = (keho[0] + keho[4]) / 2, leveys = (keho[1] + keho[2] + keho[3]) / 3;
  return { vauhti: (4.4 + 3.6 * (1 - Math.exp(-veto * 0.6)) + 0.15 * karvat) * Math.pow(pituus / leveys, 0.45), kaanto: (3.4 + 1.3 * karvat) / (leveys * Math.sqrt(pituus)), kesto: leveys * Math.sqrt(pituus), hyokkays };
}
// muoto: 1 is the plain egg, more is longer and thinner.
function karki(c, o) { // where a part's tip is in the water
  const e = reuna(o.a, c.keho), m = 1 + OSAT[o.k].len * mitta(o.s) / Math.hypot(e.x, e.y);
  const x = e.x * m * c.r * c.muoto, y = e.y * m * c.r / c.muoto, s = Math.sin(c.h), k = Math.cos(c.h);
  return { x: c.x + x * k - y * s, y: c.y + x * s + y * k };
}

function piirraOsa(g, o, aika, hue, auki, keho) {
  const e = reuna(o.a, keho), koko = mitta(o.s);
  g.save();
  g.translate(e.x * 0.94, e.y * 0.94);
  g.rotate(Math.atan2(e.y, e.x));
  g.scale(o.k === 'siima' ? 1 : koko, o.k === 'siima' ? koko * koko : koko); // a strong tail is thicker, not longer
  g.lineCap = g.lineJoin = 'round';
  if (o.k === 'siima') {
    g.lineWidth = 0.13; g.strokeStyle = `hsl(${hue} 60% 78%)`;
    g.beginPath(); g.moveTo(-0.05, 0);
    for (let i = 1; i <= 12; i++) g.lineTo(i * 0.1, Math.sin(aika * 11 - i * 0.62) * 0.022 * i);
    g.stroke();
  } else if (o.k === 'karvat') {
    g.lineWidth = 0.05; g.strokeStyle = `hsl(${hue} 70% 85%)`;
    g.beginPath();
    for (let i = -3; i <= 3; i++) { g.moveTo(0, i * 0.11); g.lineTo(0.24, i * 0.13 + Math.sin(aika * 13 + i * 0.8) * 0.09); }
    g.stroke();
  } else if (o.k === 'piikki') {
    g.fillStyle = '#fff3d6'; g.strokeStyle = '#8a6a3c'; g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(-0.06, -0.17); g.quadraticCurveTo(0.2, -0.07, 0.6, 0); g.quadraticCurveTo(0.2, 0.07, -0.06, 0.17); g.closePath(); g.fill(); g.stroke();
  } else if (o.k === 'leuka') {
    g.fillStyle = '#ffb27a'; g.strokeStyle = '#7c2f1c'; g.lineWidth = 0.05;
    for (const s of [-1, 1]) {
      g.save(); g.rotate(s * (0.12 + auki * 0.5));
      g.beginPath(); g.moveTo(-0.1, s * 0.05); g.quadraticCurveTo(0.14, s * 0.44, 0.46, s * 0.05); g.quadraticCurveTo(0.2, s * 0.16, -0.1, s * 0.05); g.fill(); g.stroke();
      g.restore();
    }
  } else if (o.k === 'siivila') {
    g.strokeStyle = '#b9ff9a'; g.lineWidth = 0.07;
    g.beginPath();
    for (let i = -2; i <= 2; i++) { g.moveTo(0, i * 0.07); g.quadraticCurveTo(0.16, i * 0.16, 0.33, i * (0.1 + auki * 0.07) + Math.sin(aika * 7 + i) * 0.03); }
    g.stroke();
    g.fillStyle = '#3d7a35'; g.beginPath(); g.ellipse(0, 0, 0.09, 0.2, 0, 0, 7); g.fill();
  } else if (o.k === 'karsa') {
    g.strokeStyle = '#f7a8d8'; g.lineWidth = 0.15; g.beginPath(); g.moveTo(-0.05, 0); g.lineTo(0.5 + auki * 0.1, Math.sin(aika * 5) * 0.04); g.stroke();
    g.strokeStyle = '#8c2f6b'; g.lineWidth = 0.05; g.beginPath(); g.arc(0.56 + auki * 0.1, Math.sin(aika * 5) * 0.04, 0.1, 0, 7); g.stroke();
  } else if (o.k === 'kilpi') {
    g.fillStyle = '#c99a5b'; g.strokeStyle = '#5f3f1c'; g.lineWidth = 0.05;
    g.beginPath(); g.ellipse(0.02, 0, 0.15, 0.46, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); for (const y of [-0.2, 0, 0.2]) { g.moveTo(-0.08, y); g.lineTo(0.14, y); } g.stroke();
  } else if (o.k === 'valo') {
    g.strokeStyle = `hsl(${hue} 60% 78%)`; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.05, 0); g.quadraticCurveTo(0.2, 0.12, 0.36, 0); g.stroke();
    g.fillStyle = '#fff6b055'; g.beginPath(); g.arc(0.42, 0, 0.27 + 0.03 * Math.sin(aika * 4), 0, 7); g.fill();
    g.fillStyle = '#fff3a0'; g.strokeStyle = '#d99a1c'; g.lineWidth = 0.04; g.beginPath(); g.arc(0.42, 0, 0.13, 0, 7); g.fill(); g.stroke();
  } else if (o.k === 'silma') {
    g.strokeStyle = `hsl(${hue} 60% 78%)`; g.lineWidth = 0.1; g.beginPath(); g.moveTo(-0.05, 0); g.lineTo(0.22, 0); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0.3, 0, 0.17, 0, 7); g.fill(); g.fillStyle = '#14202b'; g.beginPath(); g.arc(0.35, 0.04 * Math.sin(aika * 2), 0.09, 0, 7); g.fill();
  } else if (o.k === 'lonkero') {
    const y = i => Math.sin(aika * 4 - i * 0.7) * 0.03 * i;
    g.strokeStyle = '#d9739b'; g.lineWidth = 0.17; g.beginPath(); g.moveTo(-0.05, 0); for (let i = 1; i <= 8; i++) g.lineTo(i * 0.1, y(i)); g.stroke();
    g.fillStyle = '#ffd3e2'; for (let i = 1; i <= 8; i += 2) { g.beginPath(); g.arc(i * 0.1, y(i), 0.045, 0, 7); g.fill(); }
  } else if (o.k === 'suihku') {
    g.fillStyle = '#8fd6e8'; g.strokeStyle = '#1f6077'; g.lineWidth = 0.05;
    g.beginPath(); g.moveTo(-0.08, -0.13); g.lineTo(0.22, -0.21); g.lineTo(0.22, 0.21); g.lineTo(-0.08, 0.13); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#12394a'; g.beginPath(); g.ellipse(0.22, 0, 0.05, 0.16, 0, 0, 7); g.fill();
  } else if (o.k === 'sahko') {
    g.fillStyle = '#3f4fd0'; g.strokeStyle = '#c9f4ff'; g.lineWidth = 0.05;
    g.beginPath(); g.arc(0.05, 0, 0.18, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0.02, -0.11); g.lineTo(0.09, -0.02); g.lineTo(0.02, 0.01); g.lineTo(0.09, 0.11); g.stroke();
  } else {
    g.fillStyle = '#b6e33a'; g.strokeStyle = '#4f6b10'; g.lineWidth = 0.05;
    g.beginPath(); g.arc(0.04, 0, 0.2 + Math.sin(aika * 4) * 0.015, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#6d8f14';
    for (const [x, y] of [[0, -0.07], [0.1, 0.02], [0, 0.09]]) { g.beginPath(); g.arc(x, y, 0.04, 0, 7); g.fill(); }
  }
  g.restore();
}

// c: {osat, hue, vaihe, muoto, kuvio, auki 0..1, valahdys 0..1, peto, katse (angle from the nose)}
function piirraOlio(g, c, aika) {
  const t = aika + c.vaihe;
  g.scale(c.muoto, 1 / c.muoto);
  for (const o of c.osat) piirraOsa(g, o, t, c.hue, c.auki || 0, c.keho);
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2, e = reuna(a, c.keho), w = 1 + 0.025 * Math.sin(a * 3 + t * 2.6) + 0.018 * Math.sin(a * 5 - t * 3.4);
    i ? g.lineTo(e.x * w, e.y * w) : g.moveTo(e.x * w, e.y * w);
  }
  g.closePath();
  const v = g.createRadialGradient(0.25, -0.2, 0.05, 0, 0, 1.15);
  v.addColorStop(0, `hsla(${c.hue} 90% 80% / .95)`);
  v.addColorStop(0.6, `hsla(${c.hue} 80% 56% / .9)`);
  v.addColorStop(1, `hsla(${c.hue} 72% 38% / .95)`);
  g.fillStyle = v; g.fill();
  g.lineWidth = 0.08; g.strokeStyle = `hsl(${c.hue} 75% 82%)`; g.stroke();
  // The pattern of its kind, on its back.
  g.fillStyle = g.strokeStyle = `hsla(${c.hue + 25} 80% 88% / .4)`; g.lineWidth = 0.1;
  for (let i = 0; i < 3 && c.kuvio; i++) {
    const x = -0.72 + i * 0.3, y = 0.42 + i * 0.09;
    for (const s of [-1, 1]) {
      g.beginPath();
      if (c.kuvio === 1) { g.arc(x, s * y * 0.8, 0.09, 0, 7); g.fill(); } else { g.moveTo(x, s * y * 0.35); g.lineTo(x - 0.06, s * y * 1.2); g.stroke(); }
    }
  }
  // What floats inside: a nucleus and a few bubbles.
  g.fillStyle = `hsla(${c.hue + 40} 60% 30% / .5)`;
  g.beginPath(); g.ellipse(-0.42 + 0.03 * Math.sin(t), 0.05, 0.27, 0.22, 0.4, 0, 7); g.fill();
  g.fillStyle = `hsla(${c.hue} 90% 90% / .35)`;
  for (const [x, y, r] of [[-0.1, 0.48, 0.1], [-0.72, -0.28, 0.08], [0.05, -0.52, 0.07]]) {
    g.beginPath(); g.arc(x + 0.03 * Math.sin(t * 1.3 + r * 50), y, r, 0, 7); g.fill();
  }
  const sx = c.keho ? Math.min(1.15, c.keho[0]) : 1, sy = c.keho ? Math.min(1.15, c.keho[1]) : 1; // the eyes stay on a body of any shape
  const raps = (t % 4.3) < 0.13 ? 0.12 : 1, kx = Math.cos(c.katse || 0) * 0.08, ky = Math.sin(c.katse || 0) * 0.08;
  for (const s of [-1, 1]) {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0.48 * sx, s * 0.33 * sy, 0.21 * raps, 0.21, 0, 0, 7); g.fill();
    if (raps === 1) { g.fillStyle = '#14202b'; g.beginPath(); g.arc(0.5 * sx + kx, s * 0.33 * sy + ky, 0.115, 0, 7); g.fill(); }
    if (c.peto) { g.strokeStyle = `hsl(${c.hue} 70% 22%)`; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.66, s * 0.12); g.lineTo(0.7, s * 0.5); g.stroke(); }
  }
  if (c.valahdys > 0) { g.globalAlpha *= c.valahdys; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 1.12, 0.88, 0, 0, 7); g.fill(); }
}
