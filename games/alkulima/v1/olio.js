'use strict';
// A creature's body and its parts. Everything here is in body units: radius 1, +x is forward.
const OSAT = {
  siivila: { nimi: 'Siivilä', len: 0.3, kuvaus: 'Suu, joka syö vihreää levää. Sen pitää osua ruokaan.' },
  leuka: { nimi: 'Leuat', len: 0.3, kuvaus: 'Suu, joka syö lihaa ja puree muita.' },
  siima: { nimi: 'Siima', len: 1.1, kuvaus: 'Lisää vauhtia. Paras takana.' },
  karvat: { nimi: 'Värekarvat', len: 0.2, kuvaus: 'Käännyt nopeammin.' },
  piikki: { nimi: 'Piikki', len: 0.55, kuvaus: 'Pistää siitä kohdasta, johon sen laitat.' },
  myrkky: { nimi: 'Myrkkyrakko', len: 0.22, kuvaus: 'Jättää perääsi myrkkypilviä.' },
};
const ONKO_SUU = k => k === 'siivila' || k === 'leuka';
const KASVU = 1.9; // how much bigger each size is than the one before
const koko = t => 10 * Math.pow(KASVU, t);

function reuna(a) {
  return { x: 1.12 * Math.cos(a), y: 0.86 * Math.sin(a) * (1 + 0.12 * Math.cos(a)) };
}
// A part near the nose or the tail is one; on the side it comes as a pair, and counts as one.
const keskella = a => Math.abs(Math.sin(a)) < 0.26;
function levita(paikat) {
  const out = [];
  for (const p of paikat) {
    if (keskella(p.a)) out.push({ k: p.k, a: Math.cos(p.a) > 0 ? 0 : Math.PI });
    else out.push({ k: p.k, a: p.a }, { k: p.k, a: -p.a });
  }
  return out;
}
function ominaisuudet(osat) {
  let veto = 0, karvat = 0, hyokkays = 0;
  for (const o of osat) {
    if (o.k === 'siima') veto += 0.25 + 0.75 * Math.max(0, -Math.cos(o.a));
    if (o.k === 'karvat') karvat++;
    if (o.k === 'piikki') hyokkays += 1.3;
    if (o.k === 'leuka') hyokkays += 0.9;
  }
  return { vauhti: 4.4 + 3.6 * (1 - Math.exp(-veto * 0.6)) + 0.15 * karvat, kaanto: 3.4 + 1.3 * karvat, hyokkays };
}
function karki(c, o) { // where a part's tip is in the water
  const e = reuna(o.a), m = 1 + OSAT[o.k].len / Math.hypot(e.x, e.y);
  const x = e.x * m * c.r, y = e.y * m * c.r, s = Math.sin(c.h), k = Math.cos(c.h);
  return { x: c.x + x * k - y * s, y: c.y + x * s + y * k };
}

function piirraOsa(g, o, aika, hue, auki) {
  const e = reuna(o.a);
  g.save();
  g.translate(e.x * 0.94, e.y * 0.94);
  g.rotate(Math.atan2(e.y, e.x));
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
  } else {
    g.fillStyle = '#b6e33a'; g.strokeStyle = '#4f6b10'; g.lineWidth = 0.05;
    g.beginPath(); g.arc(0.04, 0, 0.2 + Math.sin(aika * 4) * 0.015, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#6d8f14';
    for (const [x, y] of [[0, -0.07], [0.1, 0.02], [0, 0.09]]) { g.beginPath(); g.arc(x, y, 0.04, 0, 7); g.fill(); }
  }
  g.restore();
}

// c: {osat, hue, vaihe, auki 0..1, valahdys 0..1, vihainen, katse (angle from the nose)}
function piirraOlio(g, c, aika) {
  const t = aika + c.vaihe;
  for (const o of c.osat) piirraOsa(g, o, t, c.hue, c.auki || 0);
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2, e = reuna(a), w = 1 + 0.025 * Math.sin(a * 3 + t * 2.6) + 0.018 * Math.sin(a * 5 - t * 3.4);
    i ? g.lineTo(e.x * w, e.y * w) : g.moveTo(e.x * w, e.y * w);
  }
  g.closePath();
  const v = g.createRadialGradient(0.25, -0.2, 0.05, 0, 0, 1.15);
  v.addColorStop(0, `hsla(${c.hue} 85% 78% / .92)`);
  v.addColorStop(0.6, `hsla(${c.hue} 68% 52% / .85)`);
  v.addColorStop(1, `hsla(${c.hue} 70% 34% / .95)`);
  g.fillStyle = v; g.fill();
  g.lineWidth = 0.08; g.strokeStyle = `hsl(${c.hue} 75% 82%)`; g.stroke();
  // What floats inside: a nucleus and a few bubbles.
  g.fillStyle = `hsla(${c.hue + 40} 60% 30% / .5)`;
  g.beginPath(); g.ellipse(-0.42 + 0.03 * Math.sin(t), 0.05, 0.27, 0.22, 0.4, 0, 7); g.fill();
  g.fillStyle = `hsla(${c.hue} 90% 90% / .35)`;
  for (const [x, y, r] of [[-0.1, 0.48, 0.1], [-0.72, -0.28, 0.08], [0.05, -0.52, 0.07]]) {
    g.beginPath(); g.arc(x + 0.03 * Math.sin(t * 1.3 + r * 50), y, r, 0, 7); g.fill();
  }
  const raps = (t % 4.3) < 0.13 ? 0.12 : 1, kx = Math.cos(c.katse || 0) * 0.08, ky = Math.sin(c.katse || 0) * 0.08;
  for (const s of [-1, 1]) {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0.48, s * 0.33, 0.21 * raps, 0.21, 0, 0, 7); g.fill();
    if (raps === 1) { g.fillStyle = '#14202b'; g.beginPath(); g.arc(0.5 + kx, s * 0.33 + ky, 0.115, 0, 7); g.fill(); }
    if (c.vihainen) { g.strokeStyle = `hsl(${c.hue} 70% 22%)`; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0.66, s * 0.12); g.lineTo(0.7, s * 0.5); g.stroke(); }
  }
  if (c.valahdys > 0) { g.globalAlpha *= c.valahdys; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 0, 1.12, 0.88, 0, 0, 7); g.fill(); }
}
