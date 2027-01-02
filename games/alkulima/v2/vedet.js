'use strict';
// The waters. A creature gets its own route through them; each has its colours, its creatures and its danger.
const VEDET = {
  lahde: { nimi: 'Kuuma lähde', neuvo: 'Varo aukkoja: kun ne kuplivat, kohta purkautuu kuumaa.', savy: 22, kylla: 48, ero: -18 },
  syvyys: { nimi: 'Pimeä syvyys', neuvo: 'Näet vain lähelle. Kaikki, mikä hohtaa, ei ole ruokaa.', savy: 232, kylla: 55, ero: 14, nako: 0.6 },
};
const VAIHTUU = 2; // from this size on the creature lives in the second water of its route
const vesiNyt = () => P.reitti[P.koot < VAIHTUU ? 0 : 1];
const arvoReitti = () => Math.random() < 0.5 ? ['lahde', 'syvyys'] : ['syvyys', 'lahde'];
const kerroVesi = () => kerro(`${VEDET[vesiNyt()].nimi}. ${VEDET[vesiNyt()].neuvo}`, 5);

// Hot vents: quiet, then bubbling as a warning, then a burst that hurts everyone over it, hunters too.
const PURKAUS = { hiljaa: 3, varoitus: 1.5, purkaus: 0.9 };
const KIERTO = PURKAUS.hiljaa + PURKAUS.varoitus + PURKAUS.purkaus;
let aukot = [];
const aukonVaihe = a => a.ika < PURKAUS.hiljaa ? 0 : a.ika < PURKAUS.hiljaa + PURKAUS.varoitus ? 1 : 2;
function vedenAskel(dt) {
  const n = nako();
  aukot = aukot.filter(a => vesiNyt() === 'lahde' && a.t === P.koot && et(a, kam) < n * 2.3);
  for (let i = 0; i < 20 && vesiNyt() === 'lahde' && aukot.length < 7; i++) {
    const p = renkaaseen(n * 1.15, n * 2);
    if (aukot.every(a => et(a, p) > a.r * 3)) aukot.push({ ...p, t: P.koot, r: koko(P.koot) * satu(3, 4.2), ika: satu(0, PURKAUS.hiljaa) });
  }
  for (const a of aukot) {
    const ennen = aukonVaihe(a); a.ika += dt; if (a.ika >= KIERTO) a.ika -= KIERTO;
    const v = aukonVaihe(a);
    if (v === 2 && ennen === 1 && et(a, P) < n) soi('kuplat', 0.35, 0.7);
    if (v && Math.random() < dt * (v === 2 ? 60 : 9)) { const k = satu(0, 7), d = satu(0, a.r * 0.8); hiput.push({ x: a.x + Math.cos(k) * d, y: a.y + Math.sin(k) * d, vx: 0, vy: -a.r * satu(0.5, 1.5), r: a.r * satu(0.05, 0.12), hue: 30, ika: 0, kesto: 0.8 }); }
    if (v === 2) for (const o of oliot) if (!o.kuuma && samaMaailma(o) && et(o, a) < a.r + o.r * 0.3 && vahingoita(o, a, 1.5 * Math.pow(2, P.koot), 'kuuma')) { const k = Math.atan2(o.y - a.y, o.x - a.x), t = 9 * koko(P.koot); o.vx += Math.cos(k) * t; o.vy += Math.sin(k) * t; }
  }
}
function piirraAukot(z, sx, sy) {
  for (const a of aukot) {
    const x = sx(a.x), y = sy(a.y), r = a.r * z, v = aukonVaihe(a);
    if (x < -r * 1.5 || y < -r * 1.5 || x > W + r * 1.5 || y > H + r * 1.5) continue;
    g.fillStyle = '#2b0f0c'; g.strokeStyle = '#8a4a35'; g.lineWidth = Math.max(3, r * 0.12);
    g.beginPath(); g.ellipse(x, y, r * 0.42, r * 0.36, 0, 0, 7); g.fill(); g.stroke();
    if (!v) continue;
    const u = v === 1 ? (a.ika - PURKAUS.hiljaa) / PURKAUS.varoitus : 1;
    if (v === 2) { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(255,240,190,.95)'); s.addColorStop(0.6, 'rgba(255,140,50,.75)'); s.addColorStop(1, 'rgba(255,90,40,.15)'); g.fillStyle = s; } else g.fillStyle = `rgba(255,150,60,${0.08 + 0.22 * u})`;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = `rgba(255,205,120,${0.35 + 0.6 * u})`; g.lineWidth = 3; g.setLineDash(v === 1 ? [7, 7] : []); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]);
  }
}
// The dark lies over the water; only what glows is drawn on top of it.
function piirraPimeys(z, sx, sy) {
  const x = sx(P.x), y = sy(P.y), r = Math.max(W, H) * 0.52, v = g.createRadialGradient(x, y, r * 0.2, x, y, r);
  v.addColorStop(0, 'rgba(3,5,24,0)'); v.addColorStop(0.5, 'rgba(3,5,24,.8)'); v.addColorStop(1, 'rgba(3,5,24,.97)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  for (const o of oliot) {
    if (o.pelaaja || !samaMaailma(o) || !(o.peto || o.hohto)) continue;
    const q = o.r * z, ox = sx(o.x), oy = sy(o.y);
    if (ox < -q * 2 || oy < -q * 2 || ox > W + q * 2 || oy > H + q * 2) continue;
    if (o.viehe) { hohde(ox + Math.cos(o.h) * q * 2.1, oy + Math.sin(o.h) * q * 2.1, q * 0.9, 110); piirraLeva(ox + Math.cos(o.h) * q * 2.1, oy + Math.sin(o.h) * q * 2.1, koko(P.koot) * 0.32 * z, o.vaihe); } else if (o.hohto) hohde(ox, oy, q * 2.4, o.hue);
    else { g.save(); g.translate(ox, oy); g.rotate(o.h); g.fillStyle = `hsl(${o.hue} 95% 70%)`; for (const s of [-1, 1]) { g.beginPath(); g.arc(q * 0.5, s * q * 0.33, Math.max(1.5, q * 0.09), 0, 7); g.fill(); } g.restore(); }
  }
}
function hohde(x, y, r, hue) {
  const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, `hsla(${hue} 90% 70% / .55)`); v.addColorStop(1, `hsla(${hue} 90% 60% / 0)`);
  g.fillStyle = v; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
