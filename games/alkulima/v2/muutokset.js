'use strict';
// A shell offers three things and the player keeps one: a part for the body, or a change that is simply on from then on.
// vaatii: offered only to a creature that has found this part.
const MUUTOKSET = {
  kuori: { nimi: 'Paksu nahka', kuvaus: 'Kestät paljon enemmän, mutta uit vähän hitaammin.' },
  imu: { nimi: 'Pyörre', kuvaus: 'Ruoka virtaa suuhusi kauempaa.' },
  haamu: { nimi: 'Lasikeho', kuvaus: 'Pedot huomaavat sinut vasta läheltä.' },
  nahka: { nimi: 'Nokkosnahka', kuvaus: 'Joka puree sinua, saa itse osuman.' },
  parvi: { nimi: 'Pikkuparvi', kuvaus: 'Kolme poikasta ui mukanasi ja tuo sinulle ruokaa.' },
  vimma: { nimi: 'Vimma', kuvaus: 'Kun elämä on vähissä, uit ja isket paljon kovempaa.' },
  tahma: { nimi: 'Tahmea myrkky', kuvaus: 'Myrkkysi myös hidastaa.', vaatii: 'myrkky' },
  ketju: { nimi: 'Ketjusalama', kuvaus: 'Sähkösi hyppää vielä kahteen muuhun.', vaatii: 'sahko' },
  potku: { nimi: 'Rynnäkkö', kuvaus: 'Suihkulla syöksyessäsi olet suojassa ja rusennat muita.', vaatii: 'suihku' },
  ahmatti: { nimi: 'Ahneet piikit', kuvaus: 'Jokainen piikkisi osuma on myös suupala.', vaatii: 'piikki' },
};
const on = k => P.muutokset.includes(k);
const vimmassa = o => o.pelaaja && on('vimma') && o.hp < o.max / 3;
let tarjolla = [], poikaset = [];

function arvoTarjous() {
  const sekoita = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const osat = sekoita(Object.keys(OSAT).filter(k => !P.loydetyt.includes(k) && (OSAT[k].alku || 0) <= P.koot));
  const muut = sekoita(Object.keys(MUUTOKSET).filter(k => !on(k) && (!MUUTOKSET[k].vaatii || P.loydetyt.includes(MUUTOKSET[k].vaatii))));
  // A mix when there is one: the first is a part, the second a change, the third whichever.
  const eka = [...osat.splice(0, 1), ...muut.splice(0, 1)];
  return sekoita([...eka, ...sekoita([...osat, ...muut]).slice(0, 3 - eka.length)]);
}
function naytaValinta() {
  tila = 'valinta'; tatti = null;
  $('kortit').replaceChildren(...tarjolla.map(k => {
    const b = document.createElement('button'), osa = OSAT[k], t = osa || MUUTOKSET[k];
    b.className = 'valinta' + (osa ? ' osa' : ''); b.dataset.k = k;
    for (const [e, s] of [['small', osa ? 'Osa kehoon' : 'Muutos'], ['b', t.nimi], ['span', t.kuvaus]]) { const x = document.createElement(e); x.textContent = s; b.append(x); }
    b.onclick = () => valitse(k);
    return b;
  }));
  $('tarjous').classList.remove('hidden'); $('viesti').classList.add('hidden'); neuvo = 0;
}
function valitse(k) {
  if (tila !== 'valinta' || !tarjolla.includes(k)) return;
  tarjolla = []; $('tarjous').classList.add('hidden');
  tila = 'peli'; P.suoja = Math.max(P.suoja, 2); soi('onnistui', 0.3, 1.2);
  if (OSAT[k]) { P.loydetyt.push(k); avaaMuokkaus(); } else { P.muutokset.push(k); paivitaPelaaja(); kerro(MUUTOKSET[k].nimi + '! ' + MUUTOKSET[k].kuvaus, 3.5); tallenna(); }
}

// The little ones circle the player and dart to food it can eat.
function parvenAskel(dt) {
  if (!on('parvi') || P.kuollut) { poikaset = []; return; }
  while (poikaset.length < 3) poikaset.push({ x: P.x, y: P.y, h: 0, i: poikaset.length });
  const syotava = r => !r.syoty && P.osat.some(o => o.k === (r.liha ? 'leuka' : 'siivila') || (r.liha && o.k === 'karsa'));
  for (const p of poikaset) {
    let kohde = null, paras = P.r * 6;
    for (const r of ruoat) { const d = et(r, p); if (d < paras && et(r, P) < P.r * 7 && syotava(r)) { paras = d; kohde = r; } }
    const a = aika * 1.4 + p.i * 2.1, m = kohde || { x: P.x + Math.cos(a) * P.r * 2.2, y: P.y + Math.sin(a) * P.r * 2.2 };
    const d = et(m, p) || 1, v = Math.min(d / dt, 7.5 * koko(P.koot) * Math.min(1, d / P.r + 0.2));
    p.h = Math.atan2(m.y - p.y, m.x - p.x); p.x += (m.x - p.x) / d * v * dt; p.y += (m.y - p.y) / d * v * dt;
    if (kohde && et(kohde, p) < P.r * 0.3 + kohde.r) { kohde.syoty = true; syo(0.5, kohde.x, kohde.y, kohde.liha ? 5 : 110, kohde.liha); }
  }
}
