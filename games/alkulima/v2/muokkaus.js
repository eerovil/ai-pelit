'use strict';
// The editor: the creature stands nose up. Its body is pulled into shape, its parts are dragged along the edge,
// and a part in the tray is tapped or dragged on. No tabs, no handles: what the finger lands on is what moves.
let veto = null, valittu = null, muutos = 0, valittuPaikka = -1, lahto = null; // lahto: what the creature could do when the editor opened
const maaraNyt = () => P.paikat.reduce((n, p) => n + (p.s || 1), 0) + (veto && veto.a !== null && !veto.muoto ? veto.s : 0);

function asettelu() {
  const sivu = W > H, ala = parseFloat(getComputedStyle($('safe')).paddingBottom) || 0, n = sivu ? 4 : 5, rivit = Math.ceil(P.loydetyt.length / n);
  const x0 = sivu ? W * 0.56 : 10, rw = (W - x0 - (sivu ? 32 : 10) - (n - 1) * 6) / n, rh = sivu ? 52 : 60;
  const y0 = sivu ? 108 : H - ala - 86 - rivit * (rh + 6), teksti = sivu ? 62 : y0 - 64, mitat = sivu ? 18 : y0 - 28;
  // The longest body with its tail fits between the top and the texts.
  const yla = 62, pohja = sivu ? H - 14 : teksti - 26, R = Math.min(W * (sivu ? 0.11 : 0.235), (pohja - yla) / 4.5);
  return { R, cx: sivu ? W * 0.27 : W / 2 - 12, cy: yla + R * 1.75 + Math.max(0, pohja - yla - R * 4.5) * 0.4, sivu, teksti, mitat, tx: sivu ? (x0 + W - 32) / 2 : W / 2, leveys: sivu ? W - x0 - 32 : W - 20,
    varit: VARIT.map((hue, i) => ({ hue, x: sivu ? W * 0.5 : W - 26, y: yla + 14 + i * 38 })),
    laatat: P.loydetyt.map((k, i) => ({ k, x: x0 + (i % n) * (rw + 6), y: y0 + Math.floor(i / n) * (rh + 6), w: rw, h: rh })) };
}
// The fingers are gone (the page was hidden, a button took over): a part in the air goes back where it was.
function paastaIrti() {
  tatti = null;
  if (veto && veto.muoto) P.keho = veto.ennen;
  else if (veto && !veto.uusi) P.paikat.push({ k: veto.k, a: veto.alku, s: veto.s });
  veto = null; valittuPaikka = -1;
}
function avaaMuokkaus() {
  tallenna();
  tila = 'muokkaus'; tatti = null; veto = null; valittuPaikka = -1; valittu = null; lahto = ominaisuudet(P.osat, P.keho);
  document.body.classList.add('muokkaa'); $('viesti').classList.add('hidden'); neuvo = avaaKohta = 0;
  soi('valinta', 0.4);
}
function muutaKoko(n) {
  const p = !veto && P.paikat[valittuPaikka];
  if (!p || p.s + n < 1 || p.s + n > MAX_S) return;
  if (n > 0 && maaraNyt() >= PAIKKOJA[P.koot]) { muutos = 1; soi('virhe', 0.25); return; }
  p.s += n; soi('pop', 0.35, n > 0 ? 0.9 : 1.4);
}
$('isommaksi').onclick = () => muutaKoko(1);
$('pienemmaksi').onclick = () => muutaKoko(-1);
$('poista').onclick = () => { if (!veto && P.paikat[valittuPaikka]) { P.paikat.splice(valittuPaikka, 1); valittuPaikka = -1; soi('pop', 0.3, 0.7); } };
$('valmis').onclick = () => {
  paastaIrti();
  if (!P.paikat.some(p => ONKO_SUU(p.k))) { muutos = 1; soi('virhe', 0.3); return; }
  paivitaPelaaja(); tallenna(); P.suoja = 2; tila = 'peli'; document.body.classList.remove('muokkaa'); soi('kupla', 0.5);
};
// The creature faces up: its angle 0 is the top of the screen.
const ruudulla = (A, a, m) => { const e = reuna(a, P.keho); return { x: A.cx - e.y * A.R * m, y: A.cy - e.x * A.R * m }; };
const kohdassa = (A, p) => Math.atan2(-(p.x - A.cx) / 0.86, -(p.y - A.cy) / 1.12); // the angle on the body under a finger
// A free spot for a part that is tapped on: its own best place first.
function vapaaKohta(k) {
  const vapaa = a => P.paikat.every(p => Math.abs(Math.abs(kulma(p.a)) - a) > 0.35);
  return [OSAT[k].paikka, 0.7, 1.15, 1.6, 2.05, 2.5, 0, Math.PI].find(vapaa) ?? OSAT[k].paikka;
}
function muokkausAlas(e) {
  if (veto) return;
  const A = asettelu(), p = { x: e.clientX, y: e.clientY };
  const vari = A.varit.find(v => et(v, p) < 19);
  if (vari) { P.hue = vari.hue; soi('valinta', 0.25); return; }
  const l = A.laatat.find(l => p.x > l.x - 3 && p.x < l.x + l.w + 3 && p.y > l.y - 3 && p.y < l.y + l.h + 3);
  if (l) {
    valittu = l.k; valittuPaikka = -1; soi('valinta', 0.25);
    if (maaraNyt() >= PAIKKOJA[P.koot]) { muutos = 1; return; }
    veto = { id: e.pointerId, k: l.k, s: 1, a: null, uusi: true, ...p, x0: p.x, y0: p.y };
    return;
  }
  const a = kohdassa(A, p), r = ruudulla(A, a, 1), reunaan = Math.hypot(p.x - A.cx, p.y - A.cy) - Math.hypot(r.x - A.cx, r.y - A.cy);
  let paras = 38, i = -1;
  // On the body itself the finger means the body; a part is taken by what sticks out.
  if (reunaan > -4) P.paikat.forEach((q, n) => { for (const o of levita([q])) { const d = et(ruudulla(A, o.a, 1 + OSAT[q.k].len * mitta(q.s) * 0.5), p); if (d < paras) { paras = d; i = n; } } });
  if (i >= 0) {
    const [q] = P.paikat.splice(i, 1);
    valittu = q.k; veto = { id: e.pointerId, k: q.k, s: q.s || 1, a: q.a, alku: q.a, ...p, x0: p.x, y0: p.y };
    return;
  }
  valittuPaikka = -1; valittu = null;
  if (reunaan < 30) veto = { id: e.pointerId, muoto: true, a: null, kohta: Math.abs(a) / (Math.PI / 4), ux: Math.sin(-a), uy: -Math.cos(a), ennen: [...P.keho], ...p, x0: p.x, y0: p.y };
}
function muokkausSiirra(e) {
  if (!veto || veto.id !== e.pointerId) return;
  const A = asettelu();
  veto.x = e.clientX; veto.y = e.clientY;
  if (veto.muoto) { // the edge under the finger follows it, and what is beside it comes along a little
    const d = ((veto.x - veto.x0) * veto.ux + (veto.y - veto.y0) * veto.uy) / A.R;
    P.keho = veto.ennen.map((n, i) => Math.max(KEHO_MIN, Math.min(KEHO_MAX, n + d * Math.max(0, 1 - Math.abs(veto.kohta - i) / 1.7))));
    return;
  }
  if (!veto.liikkui && Math.hypot(veto.x - veto.x0, veto.y - veto.y0) < 8) return; // a tap moves nothing
  veto.liikkui = true;
  veto.a = Math.hypot(veto.x - A.cx, veto.y - A.cy) < A.R * 2.2 ? kohdassa(A, veto) : null;
}
function muokkausYlos(e) {
  if (!veto || veto.id !== e.pointerId) return;
  if (e.type === 'pointercancel') return paastaIrti();
  if (veto.muoto) { veto = null; soi('pop', 0.3, 1.1); return; }
  if (veto.uusi && !veto.liikkui) veto.a = vapaaKohta(veto.k); // a tap in the tray puts the part on
  valittuPaikka = -1;
  if (veto.a !== null) { valittuPaikka = P.paikat.push({ k: veto.k, a: veto.a, s: veto.s }) - 1; soi('pop', 0.4, 1.3); }
  veto = null; muutos = 0;
}
function piirraMuokkaus() {
  const A = asettelu(), paikat = veto && !veto.muoto && veto.a !== null ? [...P.paikat, { k: veto.k, a: veto.a, s: veto.s }] : P.paikat, osat = levita(paikat), o = ominaisuudet(osat, P.keho), valittuna = !veto && P.paikat[valittuPaikka];
  muutos = Math.max(0, muutos - 0.02);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const v = g.createRadialGradient(A.cx, A.cy, 10, A.cx, A.cy, Math.max(W, H) * 0.8);
  v.addColorStop(0, '#1d7f8c'); v.addColorStop(1, '#06222f'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(A.cx, A.cy); g.rotate(-Math.PI / 2); g.scale(A.R, A.R); piirraOlio(g, { ...P, osat, katse: 0, auki: 0.4 + 0.3 * Math.sin(aika * 3), valahdys: 0 }, aika); g.restore();
  if (veto && veto.muoto) for (const a of [veto.kohta, -veto.kohta]) { const r = ruudulla(A, a * Math.PI / 4, 1); g.fillStyle = '#fff'; g.beginPath(); g.arc(r.x, r.y, 9, 0, 7); g.fill(); }
  if (valittuna) {
    g.strokeStyle = '#ffd95e'; g.lineWidth = 3;
    for (const q of levita([valittuna])) { const r = ruudulla(A, q.a, 1 + OSAT[q.k].len * mitta(q.s) * 0.4); g.beginPath(); g.arc(r.x, r.y, A.R * 0.3 * mitta(q.s), 0, 7); g.stroke(); }
  }
  // The places: one dot for each, filled when taken.
  const paikkoja = PAIKKOJA[P.koot], kaytossa = maaraNyt(), px = A.sivu ? W * 0.5 + 14 : W - 14, varoitus = muutos > 0;
  g.font = '700 13px system-ui,sans-serif'; g.textAlign = 'right'; g.fillStyle = varoitus ? '#ffb199' : '#fff'; g.fillText(varoitus ? 'Täynnä! Pienennä tai poista osa' : 'Paikkoja', px, 18); g.textAlign = 'center';
  for (let i = 0; i < paikkoja; i++) { g.beginPath(); g.arc(px - 6 - (paikkoja - 1 - i) * 16, 37, 5.5, 0, 7); g.fillStyle = i < kaytossa ? (varoitus ? '#ff8a70' : '#ffd95e') : '#0006'; g.fill(); g.strokeStyle = '#ffffff88'; g.lineWidth = 1.5; g.stroke(); }
  // One line of words, or the chosen part's buttons in its place.
  const suuton = !osat.some(x => ONKO_SUU(x.k));
  $('osanKoko').classList.toggle('hidden', !valittuna);
  if (valittuna) {
    $('osanKoko').style.cssText = `left:${A.tx}px;top:${A.teksti}px`;
    $('osanKokoNyt').textContent = ['', 'pieni', 'keskikoko', 'iso'][valittuna.s];
    $('isommaksi').disabled = valittuna.s >= MAX_S; $('pienemmaksi').disabled = valittuna.s <= 1;
  } else {
    g.font = '700 14px system-ui,sans-serif'; g.fillStyle = suuton ? '#ffb199' : '#fff';
    const rivit = suuton ? ['Tarvitset suun!'] : valittu ? [OSAT[valittu].nimi, OSAT[valittu].kuvaus] : veto && veto.muoto ? ['Pitkä on nopea.', 'Leveä kestää, mutta kääntyy hitaasti.'] : ['Vedä kehosta: muotoile.', 'Vedä osasta: siirrä. Napauta: muuta kokoa.'];
    rivit.forEach((t, i) => g.fillText(t, A.tx, A.teksti + (i - (rivit.length - 1) / 2) * 19, A.leveys));
  }
  // What the creature can do; green or red shows what has changed since the editor opened.
  const kuori = on('kuori') ? 1.4 : 1;
  [['Vauhti', o => (o.vauhti - 3) / 7], ['Kääntyvyys', o => o.kaanto / 11], ['Hyökkäys', o => o.hyokkays / 9], ['Kestävyys', o => (o.kesto * kuori - 0.4) / 1.9]].forEach(([n, osuus], i) => {
    const w = A.leveys / 4 - 10, x = A.tx + (i - 1.5) * (w + 10) - w / 2, r = q => w * Math.max(0.03, Math.min(1, osuus(q))), nyt = r(o), oli = r(lahto);
    g.fillStyle = '#ffffff22'; g.fillRect(x, A.mitat + 9, w, 8); g.fillStyle = '#ffd95e'; g.fillRect(x, A.mitat + 9, Math.min(nyt, oli), 8);
    if (Math.abs(nyt - oli) > 1) { g.fillStyle = nyt > oli ? '#8bf06a' : '#ff6b57'; g.fillRect(x + Math.min(nyt, oli), A.mitat + 9, Math.abs(nyt - oli), 8); }
    g.font = '600 12px system-ui,sans-serif'; g.fillStyle = '#d5f6f5'; g.fillText(n, x + w / 2, A.mitat, w);
  });
  for (const v of A.varit) {
    g.fillStyle = `hsl(${v.hue} 72% 58%)`; g.beginPath(); g.arc(v.x, v.y, v.hue === P.hue ? 13 : 10, 0, 7); g.fill();
    if (v.hue === P.hue) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
  }
  for (const l of A.laatat) {
    g.fillStyle = kaytossa >= paikkoja ? '#124a56' : '#1c7380'; g.beginPath(); g.roundRect(l.x, l.y, l.w, l.h, 14); g.fill();
    g.save(); g.translate(l.x + l.w / 2 - 11, l.y + l.h * 0.38); g.scale(32, 32); g.translate(-1.05, 0); piirraOsa(g, { k: l.k, a: 0 }, aika, 50, 0.5); g.restore();
    g.fillStyle = '#fff'; g.font = '700 12px system-ui,sans-serif'; g.fillText(OSAT[l.k].nimi, l.x + l.w / 2, l.y + l.h - 11, l.w - 6);
  }
  if (veto && !veto.muoto && veto.a === null && veto.liikkui) { g.save(); g.translate(veto.x, veto.y - 30); g.rotate(-Math.PI / 2); g.scale(A.R, A.R); g.translate(-1.05, 0); piirraOsa(g, { k: veto.k, a: 0, s: veto.s }, aika, P.hue, 0.5); g.restore(); }
}
