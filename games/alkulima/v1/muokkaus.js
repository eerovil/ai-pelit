'use strict';
// The editor: the creature stands nose up, and parts are dragged from the tray onto its edge.
let veto = null, valittu = null, muutos = 0;
const maaraNyt = () => P.paikat.length + (veto && veto.uusi && veto.a !== null ? 1 : 0);

function asettelu() {
  const sivu = W > H, ala = parseFloat(getComputedStyle($('safe')).paddingBottom) || 0, R = Math.min(W, H) * (sivu ? 0.19 : 0.17), n = 3;
  const x0 = sivu ? W * 0.56 : 12, rw = Math.min(112, (W - x0 - 12 - (sivu ? 20 : 0) - 16) / n), rh = sivu ? 52 : 58;
  const y0 = sivu ? 92 : H - ala - 3 * rh - 16 - 92;
  const cx = sivu ? W * 0.3 : W / 2, cy = sivu ? H * 0.46 : Math.min(H * 0.33, y0 - 76 - R * 2.25); // the tail stays clear of the texts
  const vx = sivu ? W * 0.5 : W - 28;
  return { R, cx, cy, sivu, varit: VARIT.map((hue, i) => ({ hue, x: vx, y: Math.max(66, cy - 90) + i * 36 })), laatat: Object.keys(OSAT).map((k, i) => ({ k, x: (sivu ? x0 : (W - n * rw - 16) / 2) + (i % n) * (rw + 8), y: y0 + Math.floor(i / n) * (rh + 8), w: rw, h: rh })) };
}
// The fingers are gone (the page was hidden, a button took over): a part in the air goes back where it was.
function paastaIrti() {
  tatti = null;
  if (veto && !veto.uusi) P.paikat.push({ k: veto.k, a: veto.alku });
  veto = null;
}
function avaaMuokkaus() {
  tallenna();
  tila = 'muokkaus'; tatti = null; veto = null; valittu = P.loydetyt[P.loydetyt.length - 1];
  document.body.classList.add('muokkaa'); $('muokkaa').classList.remove('uusi'); $('viesti').classList.add('hidden'); neuvo = avaaKohta = 0;
  soi('valinta', 0.4);
}
$('valmis').onclick = () => {
  paastaIrti();
  if (!P.paikat.some(p => ONKO_SUU(p.k))) { muutos = 1; soi('virhe', 0.3); return; }
  paivitaPelaaja(); tallenna(); P.suoja = 2; tila = 'peli'; document.body.classList.remove('muokkaa'); soi('kupla', 0.5);
};
// The creature faces up: its angle 0 is the top of the screen.
const ruudulla = (A, a, m) => { const e = reuna(a); return { x: A.cx - e.y * A.R * m, y: A.cy - e.x * A.R * m }; };
function muokkausAlas(e) {
  if (veto) return;
  const A = asettelu(), p = { x: e.clientX, y: e.clientY };
  const vari = A.varit.find(v => et(v, p) < 18);
  if (vari) { P.hue = vari.hue; soi('valinta', 0.25); return; }
  const l = A.laatat.find(l => p.x > l.x && p.x < l.x + l.w && p.y > l.y && p.y < l.y + l.h);
  if (l && P.loydetyt.includes(l.k)) {
    valittu = l.k; soi('valinta', 0.25);
    if (P.paikat.length >= PAIKKOJA[P.koot]) { muutos = 1; return; }
    veto = { id: e.pointerId, k: l.k, a: null, uusi: true, ...p };
    return;
  }
  let paras = 34, i = -1;
  P.paikat.forEach((q, n) => { for (const o of levita([q])) { const d = et(ruudulla(A, o.a, 1 + OSAT[q.k].len * 0.5), p); if (d < paras) { paras = d; i = n; } } });
  if (i < 0) return;
  const [q] = P.paikat.splice(i, 1);
  valittu = q.k; veto = { id: e.pointerId, k: q.k, a: q.a, alku: q.a, ...p };
}
function muokkausSiirra(e) {
  if (!veto || veto.id !== e.pointerId) return;
  const A = asettelu(), dx = e.clientX - A.cx, dy = e.clientY - A.cy;
  veto.x = e.clientX; veto.y = e.clientY;
  veto.a = Math.hypot(dx, dy) < A.R * 2.2 ? Math.atan2(-dx / 0.86, -dy / 1.12) : null;
}
function muokkausYlos(e) {
  if (!veto || veto.id !== e.pointerId) return;
  if (e.type === 'pointercancel') return paastaIrti();
  if (veto.a !== null) { P.paikat.push({ k: veto.k, a: veto.a }); soi('pop', 0.4, 1.3); }
  veto = null; muutos = 0;
}
function piirraMuokkaus() {
  const A = asettelu(), paikat = veto && veto.a !== null ? [...P.paikat, { k: veto.k, a: veto.a }] : P.paikat, osat = levita(paikat), o = ominaisuudet(osat);
  muutos = Math.max(0, muutos - 0.02);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const v = g.createRadialGradient(A.cx, A.cy, 10, A.cx, A.cy, Math.max(W, H) * 0.8);
  v.addColorStop(0, '#1d7f8c'); v.addColorStop(1, '#06222f'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = '#ffffff33'; g.lineWidth = 2; g.setLineDash([5, 7]); g.beginPath(); g.ellipse(A.cx, A.cy, A.R * 1.5, A.R * 1.75, 0, 0, 7); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#bdeff0'; g.font = '700 12px system-ui,sans-serif'; g.fillText('▲ eteenpäin', A.cx, A.cy - A.R * 1.75 - 12);
  g.save(); g.translate(A.cx, A.cy); g.rotate(-Math.PI / 2); g.scale(A.R, A.R); piirraOlio(g, { ...P, osat, katse: 0, auki: 0.4 + 0.3 * Math.sin(aika * 3), valahdys: 0 }, aika); g.restore();
  const suuton = !osat.some(x => ONKO_SUU(x.k)), taynna = maaraNyt() >= PAIKKOJA[P.koot];
  const y = A.sivu ? H - 22 : A.laatat[0].y - 62;
  g.font = '800 15px system-ui,sans-serif'; g.fillStyle = suuton || (taynna && muutos > 0) ? '#ffb199' : '#fff';
  g.fillText(suuton ? 'Tarvitset suun!' : `Osia ${paikat.length}/${PAIKKOJA[P.koot]}` + (taynna ? ' · vedä osa pois kehosta' : ''), A.cx, y);
  const tx = A.sivu ? A.laatat[1].x + A.laatat[1].w / 2 : W / 2;
  if (valittu) { g.font = '600 13px system-ui,sans-serif'; g.fillStyle = '#d5f6f5'; g.fillText(OSAT[valittu].kuvaus, tx, A.sivu ? 76 : y + 22, W * (A.sivu ? 0.42 : 0.94)); }
  const mitat = [['Vauhti', (o.vauhti - 4) / 4.2], ['Kääntyvyys', o.kaanto / 11], ['Hyökkäys', o.hyokkays / 7]];
  mitat.forEach(([n, a], i) => {
    const w = A.sivu ? 84 : 92, x = tx + (i - 1) * (w + 12) - w / 2, yy = A.sivu ? 36 : y + 40;
    g.fillStyle = '#ffffff22'; g.fillRect(x, yy + 9, w, 5); g.fillStyle = '#ffd95e'; g.fillRect(x, yy + 9, w * Math.max(0.03, Math.min(1, a)), 5);
    g.font = '600 11px system-ui,sans-serif'; g.fillStyle = '#d5f6f5'; g.fillText(n, x + w / 2, yy);
  });
  for (const v of A.varit) {
    g.fillStyle = `hsl(${v.hue} 72% 58%)`; g.beginPath(); g.arc(v.x, v.y, v.hue === P.hue ? 13 : 10, 0, 7); g.fill();
    if (v.hue === P.hue) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
  }
  for (const l of A.laatat) {
    const on = P.loydetyt.includes(l.k);
    g.fillStyle = on ? (valittu === l.k ? '#2a8f99' : '#17606d') : '#0d3643'; g.beginPath(); g.roundRect(l.x, l.y, l.w, l.h, 14); g.fill();
    if (on) { g.save(); g.translate(l.x + l.w / 2 - 14, l.y + l.h * 0.36); g.scale(27, 27); g.translate(-1.05, 0); piirraOsa(g, { k: l.k, a: 0 }, aika, 50, 0.5); g.restore(); }
    g.fillStyle = on ? '#fff' : '#5f8b95'; g.font = on ? '700 12px system-ui,sans-serif' : '900 24px system-ui,sans-serif';
    g.fillText(on ? OSAT[l.k].nimi : '?', l.x + l.w / 2, on ? l.y + l.h - 11 : l.y + l.h / 2);
  }
  if (veto && veto.a === null) { g.save(); g.translate(veto.x, veto.y - 30); g.rotate(-Math.PI / 2); g.scale(A.R, A.R); g.translate(-1.05, 0); piirraOsa(g, { k: veto.k, a: 0 }, aika, P.hue, 0.5); g.restore(); }
}
