'use strict';
// The waters. Each creature gets its own route through three of them; each has its colours, its creatures and its own places.
// kohteita, koko: how many places there are around the player and how big; tapa: what one does, a step at a time.
const VEDET = {
  lahde: { nimi: 'Kuuma lähde', neuvo: 'Varo aukkoja: kun ne kuplivat, kohta purkautuu kuumaa.', savy: 22, kylla: 48, ero: -18, kohteita: 7, koko: [3, 4.2], tapa: purkaudu },
  syvyys: { nimi: 'Pimeä syvyys', neuvo: 'Näet vain lähelle. Kaikki, mikä hohtaa, ei ole ruokaa.', savy: 232, kylla: 55, ero: 14, nako: 0.6 },
  virta: { nimi: 'Pyörrevirta', neuvo: 'Pyörteet imevät ruokaa, ja sinutkin. Keskellä sattuu.', savy: 196, kylla: 62, ero: 20, kohteita: 5, koko: [5, 7], tapa: ime },
  jaa: { nimi: 'Jään alla', neuvo: 'Täällä liu’ut pitkään. Jäälohkareet kohmettavat.', savy: 205, kylla: 34, ero: 12, valo: 14, kohteita: 8, koko: [1.8, 3.4], tapa: kohmeta },
  metsa: { nimi: 'Levämetsä', neuvo: 'Tiheikössä pedot eivät näe sinua. Siellä voi kyllä vaania joku.', savy: 128, kylla: 42, ero: 18, kohteita: 9, koko: [3, 4.6], tapa: hidasta },
};
const VAIHTUU = [2, 4]; // at these sizes the creature comes to the next water of its route
const vesiNyt = () => P.reitti[VAIHTUU.filter(k => P.koot >= k).length];
const sekoita = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const arvoReitti = () => sekoita(Object.keys(VEDET)).slice(0, VAIHTUU.length + 1);
const kerroVesi = () => kerro(`${VEDET[vesiNyt()].nimi}. ${VEDET[vesiNyt()].neuvo}`, 5);

let aukot = []; // the places of this water
const kotonaan = o => o.kuuma || (o.pelaaja && on('koti'));
function vedenAskel(dt) {
  const n = nako(), vesi = vesiNyt(), v = VEDET[vesi];
  aukot = aukot.filter(a => a.vesi === vesi && a.t === P.koot && et(a, kam) < n * 2.3);
  for (let i = 0; i < 20 && aukot.length < (v.kohteita || 0); i++) {
    const p = renkaaseen(n * 1.15, n * 2);
    if (aukot.every(a => et(a, p) > a.r * 3)) aukot.push({ ...p, vesi, t: P.koot, r: koko(P.koot) * satu(...v.koko), ika: satu(0, PURKAUS.hiljaa), siemen: satu(0, 9) });
  }
  for (const a of aukot) v.tapa(a, dt, n);
}
// Hot vents: quiet, then bubbling as a warning, then a burst that hurts everyone over it, hunters too.
const PURKAUS = { hiljaa: 3, varoitus: 1.5, purkaus: 0.9 };
const aukonVaihe = a => a.ika < PURKAUS.hiljaa ? 0 : a.ika < PURKAUS.hiljaa + PURKAUS.varoitus ? 1 : 2;
function purkaudu(a, dt, n) {
  const ennen = aukonVaihe(a); a.ika = (a.ika + dt) % (PURKAUS.hiljaa + PURKAUS.varoitus + PURKAUS.purkaus);
  const v = aukonVaihe(a);
  if (v === 2 && ennen === 1 && et(a, P) < n) soi('kuplat', 0.35, 0.7);
  if (v && Math.random() < dt * (v === 2 ? 60 : 9)) { const k = satu(0, 7), d = satu(0, a.r * 0.8); hiput.push({ x: a.x + Math.cos(k) * d, y: a.y + Math.sin(k) * d, vx: 0, vy: -a.r * satu(0.5, 1.5), r: a.r * satu(0.05, 0.12), hue: 30, ika: 0, kesto: 0.8 }); }
  if (v === 2) for (const o of oliot) if (!kotonaan(o) && samaMaailma(o) && et(o, a) < a.r + o.r * 0.3 && vahingoita(o, a, 1.5 * Math.pow(2, P.koot), 'kuuma')) tyonna(o, a, 9);
}
function tyonna(o, a, v) { const k = Math.atan2(o.y - a.y, o.x - a.x); o.vx += Math.cos(k) * v * koko(P.koot); o.vy += Math.sin(k) * v * koko(P.koot); }
// A whirlpool draws in and around whatever is over it, and its eye hurts. Anyone who swims straight out gets out.
function ime(a, dt) {
  const veda = (o, voima) => {
    const d = et(o, a) || 1; if (d > a.r) return false;
    const u = voima * koko(P.koot) * (1 - 0.5 * d / a.r) * dt, x = (a.x - o.x) / d, y = (a.y - o.y) / d;
    o.x += (x * 0.6 - y * 0.8) * u; o.y += (y * 0.6 + x * 0.8) * u;
    return d < a.r * 0.2;
  };
  for (const o of oliot) if (samaMaailma(o) && !o.kuollut && !kotonaan(o) && veda(o, 4.2)) vahingoita(o, a, 0.9 * Math.pow(2, P.koot), 'pyorre');
  for (const r of ruoat) if (et(r, a) > a.r * 0.35) veda(r, 2);
}
// Ice: solid, and whoever touches it is stiff with cold for a moment.
function kohmeta(a) {
  for (const q of kotelo ? [...ruoat, kotelo] : ruoat) if (et(q, a) < a.r) { const d = et(q, a) || 1; q.x = a.x + (q.x - a.x) / d * a.r * 1.05; q.y = a.y + (q.y - a.y) / d * a.r * 1.05; }
  for (const o of oliot) {
    const d = et(o, a) || 1, yli = a.r * 0.92 + sade(o, a) - d;
    if (yli <= 0 || !samaMaailma(o) || o.kuollut) continue;
    const x = (o.x - a.x) / d, y = (o.y - a.y) / d, v = o.vx * x + o.vy * y;
    o.x += x * yli; o.y += y * yli; if (v < 0) { o.vx -= 1.6 * v * x; o.vy -= 1.6 * v * y; }
    if (!kotonaan(o)) o.hidas = Math.max(o.hidas, 0.8);
  }
}
const tiheikossa = o => aukot.find(a => a.vesi === 'metsa' && et(a, o) < a.r * 0.9);
function hidasta(a, dt) { for (const o of oliot) if (samaMaailma(o) && !kotonaan(o) && et(a, o) < a.r * 0.9) { o.vx *= 1 - 1.2 * dt; o.vy *= 1 - 1.2 * dt; } }

const ruudussa = (x, y, r) => x > -r && y > -r && x < W + r && y < H + r;
function piirraAukot(z, sx, sy, paalla) {
  for (const a of aukot) {
    const x = sx(a.x), y = sy(a.y), r = a.r * z;
    if ((a.vesi === 'metsa') !== paalla || !ruudussa(x, y, r * 1.5)) continue;
    g.save(); g.translate(x, y); PIIRROS[a.vesi](a, r); g.restore();
  }
}
const ympyra = r => { g.beginPath(); g.arc(0, 0, r, 0, 7); };
const PIIRROS = {
  lahde(a, r) {
    const v = aukonVaihe(a), u = v === 1 ? (a.ika - PURKAUS.hiljaa) / PURKAUS.varoitus : 1;
    g.fillStyle = '#2b0f0c'; g.strokeStyle = '#8a4a35'; g.lineWidth = Math.max(3, r * 0.12);
    g.beginPath(); g.ellipse(0, 0, r * 0.42, r * 0.36, 0, 0, 7); g.fill(); g.stroke();
    if (!v) return;
    if (v === 2) { const s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, 'rgba(255,240,190,.95)'); s.addColorStop(0.6, 'rgba(255,140,50,.75)'); s.addColorStop(1, 'rgba(255,90,40,.15)'); g.fillStyle = s; } else g.fillStyle = `rgba(255,150,60,${0.08 + 0.22 * u})`;
    ympyra(r); g.fill();
    g.strokeStyle = `rgba(255,205,120,${0.35 + 0.6 * u})`; g.lineWidth = 3; g.setLineDash(v === 1 ? [7, 7] : []); ympyra(r); g.stroke(); g.setLineDash([]);
  },
  virta(a, r) {
    const s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, 'rgba(2,20,45,.95)'); s.addColorStop(0.22, 'rgba(6,50,90,.7)'); s.addColorStop(1, 'rgba(120,220,255,0)');
    g.fillStyle = s; ympyra(r); g.fill();
    g.rotate(aika * 1.6 + a.siemen); g.strokeStyle = 'rgba(215,248,255,.5)'; g.lineWidth = Math.max(2, r * 0.03); g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { g.beginPath(); for (let i = 0; i <= 14; i++) { const q = r * (0.16 + 0.8 * i / 14), b = k * Math.PI / 2 - i * 0.2; g.lineTo(Math.cos(b) * q, Math.sin(b) * q); } g.stroke(); }
  },
  jaa(a, r) {
    g.rotate(a.siemen); const kulmat = [...Array(7).keys()].map(i => { const b = i / 7 * Math.PI * 2, q = r * (0.93 + 0.1 * Math.sin(i * 2.7 + a.siemen)); return [Math.cos(b) * q, Math.sin(b) * q]; });
    g.fillStyle = '#d9f3ff'; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineJoin = 'round';
    g.beginPath(); for (const k of kulmat) g.lineTo(...k); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#a5d9f0'; g.beginPath(); for (const i of [0, 1, 2, 3]) g.lineTo(...kulmat[i]); g.lineTo(-r * 0.1, r * 0.1); g.closePath(); g.fill();
    g.strokeStyle = '#ffffffaa'; g.lineWidth = 2; g.beginPath(); for (const i of [0, 3, 5]) { g.moveTo(-r * 0.1, r * 0.1); g.lineTo(...kulmat[i]); } g.stroke();
  },
  metsa(a, r) { // drawn over the creatures: what is in there is hard to see, unless it is you
    g.globalAlpha = et(a, P) < a.r ? 0.4 : 0.93; g.lineCap = 'round';
    g.fillStyle = '#1d5229cc'; ympyra(r * 0.95); g.fill();
    for (let i = 0; i < 40; i++) {
      const b = i * 2.4 + a.siemen, q = r * Math.sqrt(i / 40) * 0.86, x = Math.cos(b) * q, y = Math.sin(b) * q, k = b + Math.sin(aika * 1.1 + i) * 0.25, l = r * 0.3;
      g.strokeStyle = ['#2f7d3a', '#3f9a45', '#256a35'][i % 3]; g.lineWidth = Math.max(3, r * 0.13); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(k) * l * 0.6, y + Math.sin(k) * l * 0.6, x + Math.cos(k + 0.5) * l, y + Math.sin(k + 0.5) * l); g.stroke();
    }
  },
};
// The dark lies over the water; only what glows is drawn on top of it.
function piirraPimeys(z, sx, sy) {
  const x = sx(P.x), y = sy(P.y), r = Math.max(W, H) * 0.52 * (1 + 0.22 * suurin(P, 'valo') + (on('koti') ? 0.25 : 0)), v = g.createRadialGradient(x, y, r * 0.2, x, y, r);
  v.addColorStop(0, 'rgba(3,5,24,0)'); v.addColorStop(0.5, 'rgba(3,5,24,.8)'); v.addColorStop(1, 'rgba(3,5,24,.97)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  for (const o of oliot) {
    if (o.pelaaja || !samaMaailma(o) || !(o.peto || o.hohto)) continue;
    const q = o.r * z, ox = sx(o.x), oy = sy(o.y);
    if (!ruudussa(ox, oy, q * 2)) continue;
    if (o.viehe) { hohde(ox + Math.cos(o.h) * q * 2.1, oy + Math.sin(o.h) * q * 2.1, q * 0.9, 110); piirraLeva(ox + Math.cos(o.h) * q * 2.1, oy + Math.sin(o.h) * q * 2.1, koko(P.koot) * 0.32 * z, o.vaihe); } else if (o.hohto) hohde(ox, oy, q * 2.4, o.hue);
    else { g.save(); g.translate(ox, oy); g.rotate(o.h); g.fillStyle = `hsl(${o.hue} 95% 70%)`; for (const s of [-1, 1]) { g.beginPath(); g.arc(q * 0.5, s * q * 0.33, Math.max(1.5, q * 0.09), 0, 7); g.fill(); } g.restore(); }
  }
}
function hohde(x, y, r, hue) {
  const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, `hsla(${hue} 90% 70% / .55)`); v.addColorStop(1, `hsla(${hue} 90% 60% / 0)`);
  g.fillStyle = v; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
