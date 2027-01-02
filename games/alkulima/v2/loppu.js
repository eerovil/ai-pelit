'use strict';
// The save, the start menu, and the end: the creature climbs onto land.
const AVAIN = 'ai-pelit:alkulima:olio2', VANHA = 'ai-pelit:alkulima:olio'; // the first version cannot read this one's saves
let talteen = 10, ranta = 0;

function tallenna() {
  talteen = 10;
  if (!P.paikat.some(p => ONKO_SUU(p.k))) return; // halfway in the editor: the save from before it stays
  const { koot, ruoka, paikat, loydetyt, hue, tilasto, keho, muutokset, reitti, valintoja, henki } = P;
  try { localStorage.setItem(AVAIN, JSON.stringify({ koot, ruoka, paikat, loydetyt, hue, tilasto, kaynyt, keho, muutokset, reitti, valintoja, henki })); } catch (e) {}
}
// The saved creature, or null when there is none or it is not whole.
function lueTallennus() {
  try {
    const v = JSON.parse(localStorage.getItem(AVAIN) ?? localStorage.getItem(VANHA)), osa = k => Object.hasOwn(OSAT, k), luku = n => Number.isFinite(n) && n >= 0;
    const ehja = Number.isInteger(v.koot) && v.koot >= 0 && v.koot <= VIIMEINEN && luku(v.ruoka) && luku(v.hue) && v.loydetyt.every(osa)
      && v.paikat.every(p => osa(p.k) && Number.isFinite(p.a)) && v.paikat.some(p => ONKO_SUU(p.k)) && ['leva', 'liha', 'kuoriutui', 'aika'].every(k => luku(v.tilasto[k]));
    if (!ehja) return null;
    // A save from the first version has none of these, and a broken one starts them afresh.
    const lista = (l, n, f) => Array.isArray(l) && (!n || l.length === n) && l.every(f);
    if (!lista(v.keho, 5, n => n >= KEHO_MIN && n <= KEHO_MAX)) v.keho = [...KEHO];
    if (!lista(v.muutokset, 0, k => Object.hasOwn(MUUTOKSET, k))) v.muutokset = [];
    if (!lista(v.reitti, VAIHTUU.length + 1, k => Object.hasOwn(VEDET, k))) v.reitti = arvoReitti();
    if (!luku(v.valintoja)) v.valintoja = 0; // parts found in the first version were not choices
    for (const p of v.paikat) if (!(p.s >= 1 && p.s <= MAX_S && Number.isInteger(p.s))) p.s = 1;
    return v;
  } catch (e) { return null; }
}
function palauta({ koot, ruoka, paikat, loydetyt, hue, tilasto, keho, muutokset, reitti, valintoja, henki }) {
  Object.assign(P, { koot, ruoka, paikat, loydetyt, hue, tilasto, keho, muutokset, reitti, valintoja, henki, t: koot, r: koko(koot) });
  paivitaPelaaja(); P.hp = P.max;
}
function naytaMenu(uusi) {
  const vanha = !uusi && lueTallennus();
  tila = 'alku';
  for (const k of ['loppu', 'hud', 'muokkaa', 'suihku', 'viesti', 'tarjous']) $(k).classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('jatkot').classList.toggle('hidden', !vanha); $('alut').classList.toggle('hidden', !!vanha);
}
for (const t of ['pagehide', 'visibilitychange']) addEventListener(t, () => { paastaIrti(); if (tila === 'peli' || tila === 'muokkaus' || tila === 'valinta') tallenna(); });

function maalle() {
  tila = 'ranta'; ranta = 0; tatti = null; tallenna();
  for (const k of ['hud', 'muokkaa', 'suihku', 'viesti']) $(k).classList.add('hidden');
  soi('loiskis', 0.4);
}
function naytaLoppu() {
  const s = P.tilasto, osuus = s.liha / ((s.liha + s.leva) || 1), min = Math.max(1, Math.round(s.aika / 60));
  $('laji').textContent = osuus > 0.8 ? 'Lihansyöjä nousi maalle!' : osuus < 0.2 ? 'Kasvinsyöjä nousi maalle!' : 'Kaikkiruokainen nousi maalle!';
  $('tilasto').textContent = `Matka kesti ${min} min. ` + (s.kuoriutui ? `Kuoriuduit uudelleen ${s.kuoriutui} ${s.kuoriutui === 1 ? 'kerran' : 'kertaa'}.` : 'Kukaan ei syönyt sinua kertaakaan!');
  kaynyt = true; tallenna();
  tila = 'loppu'; $('loppu').classList.remove('hidden');
  soi('onnistui', 0.3);
}
const RANTA_KESTO = 7;
function piirraRanta(dt) {
  const ennen = ranta; ranta += dt;
  const u = Math.min(1, ranta / (RANTA_KESTO - 1.5)), R = Math.min(W, H) * 0.13, pinta = H * 0.66, maa = x => pinta + (0.42 - x / W) * Math.min(H * 0.34, W * 0.4);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const v = g.createLinearGradient(0, 0, 0, H * 0.7);
  v.addColorStop(0, '#63b7e6'); v.addColorStop(1, '#ffe3ae'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff6c9'; g.beginPath(); g.arc(W * 0.76, H * 0.2, R * 0.8, 0, 7); g.fill();
  g.fillStyle = '#7fae7a'; g.beginPath(); g.moveTo(W * 0.3, pinta); g.quadraticCurveTo(W * 0.7, pinta - H * 0.3, W * 1.1, pinta - H * 0.1); g.lineTo(W, H); g.lineTo(W * 0.3, H); g.fill();
  g.fillStyle = '#e8cd92'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, maa(x)); g.lineTo(W, H); g.fill();
  g.strokeStyle = '#4c9a47'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const x = W * (0.72 + i * 0.035), y = maa(x); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - 14, x + 7 * Math.sin(aika * 1.5 + i), y - 20 - i % 3 * 8); g.stroke(); }
  // It walks out of the water on legs it has just grown.
  const x = W * (0.02 + 0.56 * u), jalat = Math.max(0, Math.min(1, (u - 0.25) / 0.2)), askelta = u < 1 ? aika * 11 : 0, y = maa(x) - R * (0.75 + 0.75 * jalat) - Math.abs(Math.sin(askelta)) * R * 0.08;
  g.strokeStyle = `hsl(${P.hue} 60% 42%)`; g.lineWidth = R * 0.2;
  for (const [i, dx] of [-0.5, -0.1, 0.25, 0.6].entries()) {
    const a = Math.sin(askelta + i * 1.9), jx = x + (dx + a * 0.22) * R;
    g.beginPath(); g.moveTo(x + dx * R, y + R * 0.5); g.lineTo(jx, y + R * 0.6 + (maa(jx) - y - R * 0.6) * jalat - Math.max(0, a) * R * 0.1); g.stroke();
  }
  g.save(); g.translate(x, y); g.rotate(-0.12); g.scale(R, R); piirraOlio(g, { ...P, katse: -0.4, auki: 0.3, valahdys: 0 }, aika); g.restore();
  // The water lies between its surface and the sand, over the creature while it is still in there.
  g.fillStyle = 'rgba(38,132,160,.62)'; g.beginPath(); g.moveTo(0, maa(0));
  for (let q = 0; q <= W * 0.42; q += 6) g.lineTo(q, pinta + Math.sin(q * 0.05 + aika * 2) * 3);
  g.lineTo(W * 0.42, pinta); g.fill();
  if (ennen < RANTA_KESTO && ranta >= RANTA_KESTO) naytaLoppu();
}
