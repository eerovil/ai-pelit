'use strict';
// Kaupungit kartalle v2 (#1137, #1144). Practice asks one name at a time and teaches where a missed one is.
// The test (koe) gives all fifteen names and says nothing until the player asks to have it checked.
const AVAIN = 'ai-pelit:kaupungit:';
const $ = id => document.getElementById(id);
const lue = (nimi, oletus) => { try { return JSON.parse(localStorage.getItem(AVAIN + nimi)) ?? oletus; } catch (e) { return oletus; } };
const talleta = (nimi, arvo) => { try { localStorage.setItem(AVAIN + nimi, JSON.stringify(arvo)); } catch (e) { /* plays without saves */ } };
const aani = (nimi, vol) => { try { AiPelitAanet.play(nimi, { vol }); } catch (e) { /* silent */ } };
try { AiPelitAanet.load(['naksu', 'onnistui', 'virhe']); } catch (e) { /* silent */ }

// The unfinished round, saved after every move.
// Practice: { taso, vainVaarat: only a test's missed ones, pisteet: dots shown, jono: [{ c, uusi }], tehty, virheet: [names], apu, vaara }
// Test: { koe: true, paikat: { dot: name } }
let kierros = lue('kesken', null);
let valittu = null;   // the name in hand
let sormi = null;     // { id, x, y }: the finger carrying it
let oikein = null;    // the dot just answered right, shown for a moment
let tulos = null;     // the finished round's result
let kello = 0;
let mitat = { s: 1, ox: 0, oy: 0 };

function sekoita(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// New cities are shown two or three at a time and asked at once, then asked again mixed with older ones.
function uusiJono(taso) {
  if (taso === 3) return sekoita(KAIKKI).map(c => ({ c }));
  const uudet = sekoita(TASOT[taso]), vanhat = sekoita(TASOT.slice(0, taso).flat()).slice(0, 3);
  const jono = [uudet.slice(0, 2), uudet.slice(2)].flatMap(osa => [...osa.map(c => ({ c, uusi: true })), ...osa.map(c => ({ c }))]);
  const kertaus = sekoita([...uudet, ...vanhat]);
  if (kertaus[0] === jono.at(-1).c) kertaus.reverse();
  return [...jono, ...kertaus.map(c => ({ c }))];
}

function aloita(uusi) {
  clearTimeout(kello);
  kierros = uusi; tulos = oikein = valittu = sormi = null;
  talleta('kesken', kierros);
  piirra();
}
// A queue of its own is the missed cities of a test.
const harjoittele = (taso, vaarat) =>
  aloita({ taso, vainVaarat: !!vaarat, jono: vaarat || uusiJono(taso), pisteet: taso === 3 ? KAIKKI : TASOT.slice(0, taso + 1).flat(), tehty: 0, virheet: [], apu: false, vaara: null });
const koe = () => aloita({ koe: true, paikat: {} });

const pisteet = () => (kierros.koe ? KAIKKI : kierros.pisteet);
const kysytty = () => kierros.jono[0];

function sijoita(piste) {
  if (kierros.koe) {
    for (const p in kierros.paikat) if (kierros.paikat[p] === valittu) delete kierros.paikat[p];
    kierros.paikat[piste] = valittu;   // a name already there goes back among the others
    valittu = null;
    aani('naksu', 0.4);
  } else if (piste === kysytty().c) {
    const { c } = kierros.jono.shift();
    if (kierros.apu) kierros.jono.splice(2, 0, { c });   // a missed city comes back after two others
    Object.assign(kierros, { tehty: kierros.tehty + 1, apu: false, vaara: null });
    oikein = piste;
    aani('onnistui', 0.25);
    kello = setTimeout(() => { oikein = null; if (!kierros.jono.length) tulos = { tahdet: tahtia(kierros.virheet.length) }; piirra(); }, 800);
    if (!kierros.jono.length) {
      const tahdet = lue('tahdet', {});
      // Practising only the missed ones of a test earns no stars.
      if (!kierros.vainVaarat) talleta('tahdet', { ...tahdet, [kierros.taso]: Math.max(tahdet[kierros.taso] || 0, tahtia(kierros.virheet.length)) });
      talleta('kesken', null);
      return piirra();
    }
  } else {
    if (!kysytty().uusi && !kierros.apu) { kierros.apu = true; kierros.virheet.push(kysytty().c); }
    kierros.vaara = piste;
    aani('virhe', 0.25);
  }
  talleta('kesken', kierros);
  piirra();
}
const tahtia = virheita => (virheita === 0 ? 3 : virheita <= 2 ? 2 : 1);

function tarkista() {
  const vaarat = KAIKKI.filter(c => kierros.paikat[c] !== c);
  tulos = { vaarat, oikeita: KAIKKI.length - vaarat.length };
  talleta('paras', Math.max(lue('paras', 0), tulos.oikeita));
  talleta('kesken', null);
  aani(vaarat.length ? 'naksu' : 'onnistui', 0.3);
  piirra();
}

/* ---- drawing ---- */
const elementti = (html, luokka, teksti) => { const e = document.createElement(html); e.className = luokka; e.textContent = teksti; return e; };
function nappi(teksti, luokka, teko) { const b = elementti('button', luokka, teksti); b.onclick = teko; return b; }
function nimilappu(c, luokka) { const n = elementti('span', 'nimi' + luokka, c); n.dataset.nimi = c; return n; }
const tahtina = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const ruudulla = c => [mitat.ox + KAUPUNGIT[c].x * mitat.s, mitat.oy + KAUPUNGIT[c].y * mitat.s];

$('pohja').innerHTML = `<path class="naapurit" d="${NAAPURIT}"/><path class="suomi" d="${SUOMI}"/><path class="joet" d="${JOET}"/><path class="jarvet" d="${JARVET}"/>`;

function mittaa() {
  const { width, height } = $('kartta').getBoundingClientRect();
  const s = Math.min((height - 8) / 1175, (width - 8) / 655);
  // Room on the right for the names of Lieksa and Joensuu.
  const ox = Math.max(4, Math.min((width - 648 * s) / 2, width - 566 * s - 80));
  mitat = { s, ox, oy: (height - 1175 * s) / 2 };
  $('pohja').setAttribute('transform', `translate(${mitat.ox} ${mitat.oy}) scale(${s})`);
}

// A dot and the name beside it, if any.
function merkki(c, luokka, nimi) {
  const [x, y] = ruudulla(c), { puoli } = KAUPUNGIT[c];
  const [tx, ty, ankkuri] = { oikea: [x + 11, y + 5, 'start'], vasen: [x - 11, y + 5, 'end'], alla: [Math.max(4, x - 50), y + 19, 'start'], ylla: [x + 6, y - 10, 'end'] }[puoli];
  return `<g class="${luokka}" data-c="${c}"><circle cx="${x}" cy="${y}" r="6"/>${
    nimi ? `<text x="${tx}" y="${ty}" text-anchor="${ankkuri}">${nimi}</text>` : ''}</g>`;
}
function merkit() {
  const kohde = sormi && lahin(sormi.x, sormi.y);
  return YMPARISTO.map(([t, x, y]) => `<text class="vesi" x="${mitat.ox + x * mitat.s}" y="${mitat.oy + y * mitat.s}" text-anchor="end">${t}</text>`).join('')
    + pisteet().map(c => {
      let luokka = '';
      if (tulos) luokka = tulos.vaarat?.includes(c) ? 'vaarin' : 'oikein';
      else if (kierros.koe) return merkki(c, c === kohde ? 'kohde' : '', kierros.paikat[c]);
      else if (c === oikein) luokka = 'oikein';
      else if (!oikein && c === kysytty().c && (kysytty().uusi || kierros.apu)) luokka = 'tassa';
      else if (c === kierros.vaara) luokka = 'vaarin';
      return merkki(c, luokka + (c === kohde ? ' kohde' : ''), luokka && c);
    }).join('');
}

function piirraMerkit() {
  $('merkit').innerHTML = merkit();
  $('haamu').hidden = !sormi;
  if (sormi) { $('haamu').textContent = valittu; $('haamu').style.transform = `translate(${sormi.x}px, ${sormi.y}px) translate(-50%, -64px)`; }
}

function piirra() {
  $('valikko').hidden = !!kierros;
  $('peli').hidden = !kierros;
  if (!kierros) { $('haamu').hidden = true; return valikko(); }
  const t = !kierros.koe && kysytty();
  if (t && !oikein) valittu = t.c;
  $('peli').classList.toggle('koe', !!kierros.koe && !tulos);
  $('otsikko').textContent = kierros.koe ? 'Koe' : `${kierros.tehty} / ${kierros.tehty + kierros.jono.length}`;
  const nimet = [];
  let ohje;
  if (tulos && kierros.koe) {
    ohje = tulos.vaarat.length ? `${tulos.oikeita} / 15 oikein. Punaiset olivat väärin.` : '15 / 15, kaikki oikein! Osaat kartan.';
    if (tulos.vaarat.length) nimet.push(nappi('Harjoittele väärät', 'iso', () =>
      harjoittele(3, [true, false].flatMap(uusi => tulos.vaarat.map(c => ({ c, uusi }))))));
    nimet.push(nappi('Uusi koe', tulos.vaarat.length ? '' : 'iso', koe));
  } else if (tulos) {
    const { taso, vainVaarat, virheet } = kierros;
    ohje = (vainVaarat ? '' : tahtina(tulos.tahdet) + ' ')
      + (virheet.length ? `Vaikeimmat: ${[...new Set(virheet)].join(', ')}.` : 'Ei yhtään virhettä!');
    if (taso < 3) nimet.push(nappi(taso === 2 ? 'Kaikki 15' : 'Seuraavat kaupungit', 'iso', () => harjoittele(taso + 1)));
    else nimet.push(nappi('Kokeeseen', 'iso', koe));
    if (!vainVaarat) nimet.push(nappi('Uudestaan', '', () => harjoittele(taso)));
  } else if (kierros.koe) {
    const paikoillaan = Object.values(kierros.paikat), valmis = paikoillaan.length === KAIKKI.length;
    ohje = valmis ? 'Voit vielä siirtää nimiä kartalla.' : 'Vie nimet pisteiden kohdalle.';
    if (valmis) nimet.push(nappi('Tarkista', 'iso', tarkista));
    else for (const c of [...KAIKKI].sort((a, b) => a.localeCompare(b, 'fi'))) {
      nimet.push(nimilappu(c, (c === valittu ? ' valittu' : '') + (paikoillaan.includes(c) ? ' poissa' : '')));
    }
  } else {
    const c = oikein || t.c;
    ohje = oikein ? 'Oikein!' : t.uusi ? `Tässä on ${c}. ${KAUPUNGIT[c].vihje} Vie nimi pisteelle.`
      : kierros.apu ? `${kierros.vaara ? `Se oli ${kierros.vaara}. ` : ''}${c}: ${KAUPUNGIT[c].vihje}` : `Missä on ${c}?`;
    nimet.push(nimilappu(c, ' valittu' + (oikein ? ' poissa' : '')));
  }
  $('ohje').textContent = ohje;
  $('nimet').replaceChildren(...nimet);
  mittaa();
  piirraMerkit();
}

function valikko() {
  const tahdet = lue('tahdet', {}), paras = lue('paras', null);
  const seuraava = [0, 1, 2, 3].find(i => !tahdet[i]) ?? 'koe';
  const rivi = (i, otsikko, teksti, merkinta, teko) => {
    const b = nappi('', 'rivi' + (i === seuraava ? ' seuraava' : ''), teko);
    b.append(elementti('b', '', otsikko), elementti('i', '', merkinta), elementti('small', '', teksti));
    return b;
  };
  $('valikko').replaceChildren(elementti('h1', '', 'Kaupungit kartalle'),
    ...TASOT.map((c, i) => rivi(i, `Harjoitus ${i + 1}`, c.join(', '), tahtina(tahdet[i] || 0), () => harjoittele(i))),
    rivi(3, 'Kaikki 15', 'Kaikki kaupungit sekaisin', tahtina(tahdet[3] || 0), () => harjoittele(3)),
    rivi('koe', 'Koe', 'Vie kaikki nimet paikoilleen ja tarkista lopuksi', paras === null ? '' : `Paras ${paras} / 15`, koe));
}

/* ---- the finger ---- */
// The dot nearest to the finger, when it is near enough to be meant.
function lahin(x, y) {
  const r = $('kartta').getBoundingClientRect();
  if (x > r.right + 8 || y > r.bottom + 8) return null;   // on the names: a tap there only picks one up
  let paras = null, matka = 48;
  for (const c of pisteet()) {
    const [px, py] = ruudulla(c), d = Math.hypot(r.left + px - x, r.top + py - y);
    if (d < matka) { matka = d; paras = c; }
  }
  return paras;
}
$('peli').addEventListener('pointerdown', e => {
  if (sormi || tulos || oikein || e.target.closest('button')) return;
  const nimi = e.target.closest('.nimi'), kartalla = e.target.closest('#kartta');
  if (nimi) valittu = nimi.dataset.nimi;
  else if (!kartalla) return;
  else if (kierros.koe && !valittu) {
    const piste = lahin(e.clientX, e.clientY);
    if (!piste || !kierros.paikat[piste]) return;
    valittu = kierros.paikat[piste];
    delete kierros.paikat[piste];
    talleta('kesken', kierros);
  }
  sormi = { id: e.pointerId, x: e.clientX, y: e.clientY };
  piirra();
});
addEventListener('pointermove', e => {
  if (!sormi || e.pointerId !== sormi.id) return;
  sormi.x = e.clientX; sormi.y = e.clientY;
  piirraMerkit();
});
addEventListener('pointerup', e => {
  if (!sormi || e.pointerId !== sormi.id) return;
  sormi = null;
  const piste = lahin(e.clientX, e.clientY);
  if (piste) sijoita(piste); else piirra();
});
addEventListener('pointercancel', e => { if (sormi && e.pointerId === sormi.id) { sormi = null; piirra(); } });
$('pois').onclick = () => aloita(null);
new ResizeObserver(() => { if (kierros) { mittaa(); piirraMerkit(); } }).observe($('kartta'));

piirra();
