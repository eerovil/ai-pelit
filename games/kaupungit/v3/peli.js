'use strict';
// Kartalle! v3 (#1137, #1144). Practice asks one name at a time and teaches where a missed one is.
// The test (koe) gives all the names of a map and says nothing until the player asks to have it checked.
// Finland's cities are dots on one map. Countries are shapes, shown one area of a continent at a time.
const AVAIN = 'ai-pelit:kaupungit:';
const $ = id => document.getElementById(id);
const lue = (nimi, oletus) => { try { return JSON.parse(localStorage.getItem(AVAIN + nimi)) ?? oletus; } catch (e) { return oletus; } };
const talleta = (nimi, arvo) => { try { localStorage.setItem(AVAIN + nimi, JSON.stringify(arvo)); } catch (e) { /* plays without saves */ } };
const aani = (nimi, vol) => { try { AiPelitAanet.play(nimi, { vol }); } catch (e) { /* silent */ } };
try { AiPelitAanet.load(['naksu', 'onnistui', 'virhe']); } catch (e) { /* silent */ }

// The unfinished round, saved after every move (v1 kept its own under 'kesken').
// Practice: { kartta, taso, vainVaarat: only a test's missed ones, pisteet: the cities shown, jono: [{ c, uusi }], tehty, virheet: [places], apu, vaara }
// Test: { kartta, koe: true, alue, paikat: { place: name }, vaarat: missed in the areas before }
let kierros = lue('kesken2', null);
let auki = kierros && kierros.kartta;   // the map whose menu is open
let valittu = null;   // the name in hand
let sormi = null;     // { id, x, y }: the finger carrying it
let oikein = null;    // the place just answered right, shown for a moment
let tulos = null;     // the finished round's result, or the checked area's
let kello = 0;
let mitat = { s: 1, ox: 0, oy: 0 }, piirretty = '', liike = 0;

const MAAT = Object.keys(MAIDEN_NIMET);
const nimi = c => MAIDEN_NIMET[c] || c;
const kartta = () => KARTAT[kierros.kartta];
const suomi = () => kierros.kartta === 'suomi';
// Finland's saves keep their names from v1.
const tallenne = (mika, avain) => (avain === 'suomi' ? mika : `${mika}-${avain}`);
const kaikki = k => k.alueet.flatMap(a => a.kohteet);

function sekoita(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// New places are shown two or three at a time and asked at once, then asked again, mixed with older ones in Finland.
function uusiJono(avain, taso) {
  const k = KARTAT[avain];
  if (taso === k.tasot.length) return sekoita(kaikki(k)).map(c => ({ c }));
  const uudet = sekoita(k.tasot[taso].kohteet), osia = Math.ceil(uudet.length / 3);
  const vanhat = avain === 'suomi' ? sekoita(k.tasot.slice(0, taso).flatMap(t => t.kohteet)).slice(0, 3) : [];
  const jono = Array.from({ length: osia }, (_, i) => uudet.slice(Math.floor(i * uudet.length / osia), Math.floor((i + 1) * uudet.length / osia)))
    .flatMap(osa => [...osa.map(c => ({ c, uusi: true })), ...osa.map(c => ({ c }))]);
  const kertaus = sekoita([...uudet, ...vanhat]);
  if (kertaus[0] === jono.at(-1).c) kertaus.reverse();
  return [...jono, ...kertaus.map(c => ({ c }))];
}

function aloita(uusi) {
  clearTimeout(kello);
  kierros = uusi; tulos = oikein = valittu = sormi = null;
  talleta('kesken2', kierros);
  piirra();
}
// A queue of its own is the missed places of a test.
function harjoittele(avain, taso, vaarat) {
  const { tasot } = KARTAT[avain];
  aloita({ kartta: avain, taso, vainVaarat: !!vaarat, jono: vaarat || uusiJono(avain, taso),
    pisteet: avain === 'suomi' ? tasot.slice(0, taso + 1).flatMap(t => t.kohteet) : null, tehty: 0, virheet: [], apu: false, vaara: null });
}
const koe = avain => aloita({ kartta: avain, koe: true, alue: 0, paikat: {}, vaarat: [] });

const kysytty = () => kierros.jono[0];
const alue = () => (kierros.koe ? kartta().alueet[kierros.alue]
  : kartta().alueet.find(a => a.kohteet.includes(oikein || (tulos ? tulos.viimeinen : kysytty().c))));
const pisteet = () => kierros.pisteet || alue().kohteet;
const tahtia = virheita => (virheita === 0 ? 3 : virheita <= 2 ? 2 : 1);

function sijoita(piste) {
  if (kierros.koe) {
    for (const p in kierros.paikat) if (kierros.paikat[p] === valittu) delete kierros.paikat[p];
    kierros.paikat[piste] = valittu;   // a name already there goes back among the others
    valittu = null;
    aani('naksu', 0.4);
  } else if (piste === kysytty().c) {
    const { c } = kierros.jono.shift();
    if (kierros.apu) kierros.jono.splice(2, 0, { c });   // a missed place comes back after two others
    Object.assign(kierros, { tehty: kierros.tehty + 1, apu: false, vaara: null });
    oikein = piste;
    aani('onnistui', 0.25);
    const tahdet = tahtia(kierros.virheet.length);
    kello = setTimeout(() => { oikein = null; if (!kierros.jono.length) tulos = { tahdet, viimeinen: c }; piirra(); }, 800);
    if (!kierros.jono.length) {
      const avain = tallenne('tahdet', kierros.kartta), ennen = lue(avain, {});
      // Practising only the missed ones of a test earns no stars.
      if (!kierros.vainVaarat) talleta(avain, { ...ennen, [kierros.taso]: Math.max(ennen[kierros.taso] || 0, tahdet) });
      talleta('kesken2', null);
      return piirra();
    }
  } else {
    if (!kysytty().uusi && !kierros.apu) { kierros.apu = true; kierros.virheet.push(kysytty().c); }
    kierros.vaara = piste;
    aani('virhe', 0.25);
  }
  talleta('kesken2', kierros);
  piirra();
}

function tarkista() {
  const vaarat = pisteet().filter(c => kierros.paikat[c] !== c), kaikkiVaarat = [...kierros.vaarat, ...vaarat];
  tulos = { vaarat, kaikkiVaarat, oikeita: pisteet().length - vaarat.length };
  if (kierros.alue + 1 < kartta().alueet.length) {
    tulos.seuraava = { ...kierros, alue: kierros.alue + 1, paikat: {}, vaarat: kaikkiVaarat };
  } else {
    const avain = tallenne('paras', kierros.kartta), maara = kaikki(kartta()).length;
    tulos.yhteensa = `${maara - kaikkiVaarat.length} / ${maara}`;
    talleta(avain, Math.max(lue(avain, 0), maara - kaikkiVaarat.length));
  }
  talleta('kesken2', tulos.seuraava || null);
  aani(vaarat.length ? 'naksu' : 'onnistui', 0.3);
  piirra();
}

/* ---- drawing ---- */
const elementti = (html, luokka, teksti) => { const e = document.createElement(html); e.className = luokka; e.textContent = teksti; return e; };
function nappi(teksti, luokka, teko) { const b = elementti('button', luokka, teksti); b.onclick = teko; return b; }
// The flags are one picture, 14 on a row, in the order of MAIDEN_NIMET.
const LIPPUJA = 14, lipunPaikka = c => { const i = MAAT.indexOf(c); return [i % LIPPUJA, Math.floor(i / LIPPUJA)]; };
// A name as the finger carries it: a country always has its flag.
function taytaNimi(e, c) {
  e.replaceChildren(elementti('span', '', nimi(c)));
  if (!MAIDEN_NIMET[c]) return;
  const lippu = elementti('i', 'lippu', ''), [x, y] = lipunPaikka(c);
  lippu.style.backgroundPosition = `${-32 * x}px ${-24 * y}px`;
  e.prepend(lippu);
}
function nimilappu(c, luokka) { const n = elementti('div', 'nimi' + luokka, ''); taytaNimi(n, c); n.dataset.nimi = c; return n; }
const tahtina = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const paikka = c => (suomi() ? [KAUPUNGIT[c].x, KAUPUNGIT[c].y] : kartta().paikat[c]);
const onPiste = c => suomi() || kartta().paikat[c][2] === 1;   // a city, or a country too small to see
const ruudulla = c => { const [x, y] = paikka(c); return [mitat.ox + x * mitat.s, mitat.oy + y * mitat.s]; };

function piirraPohja() {
  if (piirretty === kierros.kartta) return;
  const { muut, muodot } = kartta();
  $('pohja').innerHTML = suomi()
    ? `<path class="naapurit" d="${NAAPURIT}"/><path class="suomi" d="${SUOMI}"/><path class="joet" d="${JOET}"/><path class="jarvet" d="${JARVET}"/>`
    : `<path class="muut" d="${muut}"/>` + Object.keys(muodot).map(c => `<path data-c="${c}" d="${muodot[c]}"/>`).join('');
  piirretty = kierros.kartta;
}

// Where the map stands on the screen so that the area shown fills it.
function sovitus() {
  const { width, height } = $('kartta').getBoundingClientRect();
  if (suomi()) {
    const s = Math.min((height - 8) / 1175, (width - 8) / 655);
    // Room on the right for the names of Lieksa and Joensuu.
    return { s, ox: Math.max(4, Math.min((width - 648 * s) / 2, width - 566 * s - 80)), oy: (height - 1175 * s) / 2 };
  }
  const [x1, y1, x2, y2] = alue().nakyma, s = Math.min(width / (x2 - x1), height / (y2 - y1));
  return { s, ox: width / 2 - (x1 + x2) / 2 * s, oy: height / 2 - (y1 + y2) / 2 * s };
}
function asetaMitat(uudet) {
  mitat = uudet;
  $('pohja').setAttribute('transform', `translate(${mitat.ox} ${mitat.oy}) scale(${mitat.s})`);
  piirraMerkit();
}
// The map glides from one area to the next, so that one sees where on the continent it goes.
function mittaa(liukuen) {
  cancelAnimationFrame(liike);
  liike = 0;
  const alku = mitat, loppu = sovitus();
  if (!liukuen || Math.abs(alku.s - loppu.s) + Math.abs(alku.ox - loppu.ox) + Math.abs(alku.oy - loppu.oy) < 1) return asetaMitat(loppu);
  const t0 = performance.now();
  const askel = () => {
    const t = Math.min(1, (performance.now() - t0) / 450), k = t * t * (3 - 2 * t);
    liike = t < 1 ? requestAnimationFrame(askel) : 0;
    asetaMitat(Object.fromEntries(['s', 'ox', 'oy'].map(m => [m, alku[m] + (loppu[m] - alku[m]) * k])));
  };
  liike = requestAnimationFrame(askel);
}

// How a place looks now, and whose name stands on it.
function tila(c) {
  if (kierros.koe && !tulos) return ['', kierros.paikat[c]];
  let luokka = '';
  if (tulos) luokka = tulos.vaarat?.includes(c) ? 'vaarin' : 'oikein';
  else if (c === oikein) luokka = 'oikein';
  else if (!oikein && c === kysytty().c && (kysytty().uusi || kierros.apu)) luokka = 'tassa';
  else if (c === kierros.vaara) luokka = 'vaarin';
  return [luokka, luokka && c];
}
function kaupunginMerkki(c, luokka, nimi) {
  const [x, y] = ruudulla(c), { puoli } = KAUPUNGIT[c];
  const [tx, ty, ankkuri] = { oikea: [x + 11, y + 5, 'start'], vasen: [x - 11, y + 5, 'end'], alla: [Math.max(4, x - 50), y + 19, 'start'], ylla: [x + 6, y - 10, 'end'] }[puoli];
  return `<g class="${luokka}" data-c="${c}"><circle cx="${x}" cy="${y}" r="6"/>${
    nimi ? `<text x="${tx}" y="${ty}" text-anchor="${ankkuri}">${nimi}</text>` : ''}</g>`;
}

const kyna = document.createElement('canvas').getContext('2d');
// A long name is cut in two at the space or hyphen nearest its middle.
function riveina(teksti) {
  const kohdat = [...teksti.matchAll(/[ -]/g)].map(m => m.index + 1);
  if (teksti.length < 14 || !kohdat.length) return [teksti];
  const k = kohdat.reduce((a, b) => (Math.abs(b - teksti.length / 2) < Math.abs(a - teksti.length / 2) ? b : a));
  return [teksti.slice(0, k).trim(), teksti.slice(k)];
}
// Each country's name and flag as near to its place as they fit without covering another name or a dot.
function maidenMerkit(maat) {
  const { width, height, left, top } = $('kartta').getBoundingClientRect();
  const varatut = maat.filter(m => onPiste(m.c)).map(m => { const [x, y] = ruudulla(m.c); return [x - 8, y - 8, x + 8, y + 8]; });
  varatut.push([-left, -top, 76 - left, 38 - top]);   // the ‹ Pelit chip
  const osuu = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  kyna.font = '700 13px system-ui, sans-serif';
  let viivat = '', laput = '';
  for (const { c, luokka, nimi: n } of maat) {
    if (!n) continue;
    const [x, y] = ruudulla(c), rivit = riveina(nimi(n)), [lx, ly] = lipunPaikka(n);
    const w = 34 + Math.max(...rivit.map(r => kyna.measureText(r).width)), h = rivit.length * 14 + 8;
    const kohdat = onPiste(c) ? [] : [[x, y]];
    for (let r = 10; r < 250; r += 12) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8;
      kohdat.push([x + Math.cos(a) * (w / 2 + r), y + Math.sin(a) * (h / 2 + r)]);
    }
    const laatikko = ([a, b]) => [a - w / 2, b - h / 2, a + w / 2, b + h / 2];
    const mahtuu = b => b[0] >= 2 && b[1] >= 2 && b[2] <= width - 2 && b[3] <= height - 2 && !varatut.some(v => osuu(b, v));
    const kohta = kohdat.find(k => mahtuu(laatikko(k))) || kohdat[0], [x1, y1] = laatikko(kohta);
    varatut.push(laatikko(kohta));
    if (kohta[0] !== x || kohta[1] !== y) viivat += `<line x1="${x}" y1="${y}" x2="${kohta[0]}" y2="${kohta[1]}"/>`;
    laput += `<g class="lappu ${luokka}" data-lappu="${c}"><rect x="${x1}" y="${y1}" width="${w}" height="${h}" rx="4"/>
      <svg x="${x1 + 3}" y="${y1 + h / 2 - 9}" width="24" height="18" viewBox="${lx * 96} ${ly * 72} 96 72"><image href="liput.webp" width="${96 * LIPPUJA}" height="${72 * Math.ceil(MAAT.length / LIPPUJA)}"/></svg>
      ${rivit.map((r, i) => `<text x="${x1 + 30}" y="${y1 + 15 + i * 14}">${r}</text>`).join('')}</g>`;
  }
  const ympyrat = maat.filter(m => onPiste(m.c)).map(m => { const [x, y] = ruudulla(m.c); return `<g class="${m.luokka}" data-c="${m.c}"><circle cx="${x}" cy="${y}" r="6"/></g>`; });
  return viivat + ympyrat.join('') + laput;
}

function piirraMerkit() {
  const kohde = sormi && lahin(sormi.x, sormi.y);
  const merkit = pisteet().map(c => { const [luokka, n] = tila(c); return { c, luokka: luokka + (c === kohde ? ' kohde' : ''), nimi: n }; });
  if (suomi()) {
    $('merkit').innerHTML = YMPARISTO.map(([t, x, y]) => `<text class="vesi" x="${mitat.ox + x * mitat.s}" y="${mitat.oy + y * mitat.s}" text-anchor="end">${t}</text>`).join('')
      + merkit.map(m => kaupunginMerkki(m.c, m.luokka, m.nimi)).join('');
  } else {
    for (const p of $('pohja').querySelectorAll('[data-c]')) {
      const m = merkit.find(k => k.c === p.dataset.c);
      p.setAttribute('class', m ? 'mukana ' + m.luokka : '');
    }
    $('merkit').innerHTML = maidenMerkit(merkit);
  }
  $('haamu').hidden = !sormi;
  if (sormi) { taytaNimi($('haamu'), valittu); $('haamu').style.transform = `translate(${sormi.x}px, ${sormi.y}px) translate(-50%, -64px)`; }
}

function piirra() {
  $('valikko').hidden = !!kierros;
  $('peli').hidden = !kierros;
  if (!kierros) { cancelAnimationFrame(liike); $('haamu').hidden = true; return auki ? kartanValikko() : paavalikko(); }
  auki = kierros.kartta;
  const t = !kierros.koe && kysytty(), { tasot, alueet } = kartta();
  if (t && !oikein) valittu = t.c;
  $('peli').classList.toggle('koe', !!kierros.koe && !tulos);
  $('otsikko').textContent = !kierros.koe ? `${kierros.tehty} / ${kierros.tehty + kierros.jono.length}`
    : alueet.length > 1 ? `Koe ${kierros.alue + 1} / ${alueet.length}` : 'Koe';
  const nimet = [];
  let ohje;
  if (tulos && kierros.koe) {
    const punaiset = tulos.vaarat.length ? ' Punaiset väärin.' : '';
    ohje = tulos.seuraava ? `${alue().nimi}: ${tulos.oikeita} / ${pisteet().length} oikein.${punaiset}`
      : tulos.kaikkiVaarat.length ? `${alueet.length > 1 ? 'Yhteensä ' : ''}${tulos.yhteensa} oikein.${punaiset}`
        : `${tulos.yhteensa}, kaikki oikein! Osaat kartan.`;
    if (tulos.seuraava) nimet.push(nappi('Seuraava alue', 'iso', () => aloita(tulos.seuraava)));
    else {
      const vaarat = tulos.kaikkiVaarat, { kartta: avain } = kierros;
      if (vaarat.length) nimet.push(nappi('Harjoittele väärät', 'iso', () =>
        harjoittele(avain, tasot.length, [true, false].flatMap(uusi => vaarat.map(c => ({ c, uusi }))))));
      nimet.push(nappi('Uusi koe', vaarat.length ? '' : 'iso', () => koe(avain)));
    }
  } else if (tulos) {
    const { taso, vainVaarat, virheet, kartta: avain } = kierros;
    ohje = (vainVaarat ? '' : tahtina(tulos.tahdet) + ' ')
      + (virheet.length ? `Vaikeimmat: ${[...new Set(virheet)].slice(0, 4).map(nimi).join(', ')}.` : 'Ei yhtään virhettä!');
    if (taso < tasot.length) {
      const teksti = taso + 1 === tasot.length ? `Kaikki ${kaikki(kartta()).length}` : suomi() ? 'Seuraavat kaupungit' : 'Seuraavat maat';
      nimet.push(nappi(teksti, 'iso', () => harjoittele(avain, taso + 1)));
    } else nimet.push(nappi('Kokeeseen', 'iso', () => koe(avain)));
    if (!vainVaarat) nimet.push(nappi('Uudestaan', '', () => harjoittele(avain, taso)));
  } else if (kierros.koe) {
    const paikoillaan = Object.values(kierros.paikat), valmis = paikoillaan.length === pisteet().length;
    ohje = valmis ? 'Voit vielä siirtää nimiä kartalla.' : suomi() ? 'Vie nimet pisteiden kohdalle.' : 'Vie nimet maiden kohdalle.';
    if (valmis) nimet.push(nappi('Tarkista', 'iso', tarkista));
    else for (const c of [...pisteet()].sort((a, b) => nimi(a).localeCompare(nimi(b), 'fi'))) {
      nimet.push(nimilappu(c, (c === valittu ? ' valittu' : '') + (paikoillaan.includes(c) ? ' poissa' : '')));
    }
  } else {
    const c = oikein || t.c, on = MONIKOT.includes(c) ? 'ovat' : 'on', oli = kierros.vaara && `Se oli ${nimi(kierros.vaara)}. `;
    const vihje = suomi() ? KAUPUNGIT[c].vihje : '';
    ohje = oikein ? 'Oikein!' : t.uusi ? `Tässä ${on} ${nimi(c)}. ${vihje} Vie nimi ${suomi() ? 'pisteelle' : 'maan kohdalle'}.`
      : kierros.apu ? (oli || '') + (suomi() ? `${c}: ${vihje}` : `${nimi(c)} ${on} tässä.`) : `Missä ${on} ${nimi(c)}?`;
    nimet.push(nimilappu(c, ' valittu' + (oikein ? ' poissa' : '')));
  }
  $('ohje').textContent = ohje;
  $('nimet').replaceChildren(...nimet);
  const sama = piirretty === kierros.kartta;
  piirraPohja();
  piirraMerkit();
  mittaa(sama);
}

function rivi(otsikko, teksti, merkinta, luokka, teko) {
  const b = nappi('', 'rivi ' + luokka, teko);
  b.append(elementti('b', '', otsikko), elementti('i', '', merkinta), elementti('small', '', teksti));
  return b;
}
function paavalikko() {
  $('valikko').className = 'ruudukko';
  $('valikko').replaceChildren(elementti('h1', '', 'Kartalle!'), ...Object.entries(KARTAT).map(([avain, k]) => {
    const tahdet = Object.values(lue(tallenne('tahdet', avain), {})).reduce((a, b) => a + b, 0);
    return rivi(k.nimi, `${kaikki(k).length} ${avain === 'suomi' ? 'kaupunkia' : 'maata'}`, `★ ${tahdet} / ${3 * (k.tasot.length + 1)}`,
      avain === 'suomi' ? 'levea' : '', () => { auki = avain; piirra(); });
  }));
}
function kartanValikko() {
  const avain = auki, k = KARTAT[avain], maara = kaikki(k).length, kaupungit = avain === 'suomi';
  const tahdet = lue(tallenne('tahdet', avain), {}), paras = lue(tallenne('paras', avain), null);
  const seuraava = [...k.tasot, k].findIndex((_, i) => !tahdet[i]);
  const luokka = i => (i === seuraava ? 'seuraava' : '');
  $('valikko').className = kaupungit ? '' : 'ruudukko';
  $('valikko').replaceChildren(nappi('Kaikki kartat', 'takaisin', () => { auki = null; piirra(); }), elementti('h1', '', k.nimi),
    ...k.tasot.map((t, i) => rivi(t.nimi, kaupungit ? t.kohteet.join(', ') : `${t.kohteet.length} maata`, tahtina(tahdet[i] || 0), luokka(i), () => harjoittele(avain, i))),
    rivi(`Kaikki ${maara}`, 'Kaikki sekaisin', tahtina(tahdet[k.tasot.length] || 0), luokka(k.tasot.length), () => harjoittele(avain, k.tasot.length)),
    rivi('Koe', kaupungit ? 'Vie kaikki nimet paikoilleen ja tarkista lopuksi' : 'Alue kerrallaan', paras === null ? '' : `Paras ${paras} / ${maara}`, luokka(-1), () => koe(avain)));
}

/* ---- the finger ---- */
// The place meant by a finger: a dot near it, the country under it, or one just beside it.
function lahin(x, y) {
  const r = $('kartta').getBoundingClientRect(), mukana = pisteet();
  if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;   // over the names: a dot may glide under them
  let paras = null, matka = suomi() ? 48 : 28;
  for (const c of mukana.filter(onPiste)) {
    const [px, py] = ruudulla(c), d = Math.hypot(r.left + px - x, r.top + py - y);
    if (d < matka) { matka = d; paras = c; }
  }
  if (suomi() || (paras && matka < 10)) return paras;
  const maa = (a, b) => { const c = document.elementFromPoint(a, b)?.closest('#pohja [data-c]')?.dataset.c; return mukana.includes(c) ? c : null; };
  const suoraan = maa(x, y) || paras;
  if (suoraan) return suoraan;
  for (const d of [9, 18]) for (let k = 0; k < 8; k++) {
    const c = maa(x + d * Math.cos(k * Math.PI / 4), y + d * Math.sin(k * Math.PI / 4));
    if (c) return c;
  }
  return null;
}
$('peli').addEventListener('pointerdown', e => {
  if (sormi || tulos || oikein || e.target.closest('button')) return;
  const lappu = e.target.closest('.nimi'), kartalla = e.target.closest('#kartta');
  if (lappu) valittu = lappu.dataset.nimi;
  else if (!kartalla) return;
  else if (kierros.koe && !valittu) {
    const piste = lahin(e.clientX, e.clientY);
    if (!piste || !kierros.paikat[piste]) return;
    valittu = kierros.paikat[piste];
    delete kierros.paikat[piste];
    talleta('kesken2', kierros);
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
// A tray of another height resizes the map in the middle of a glide, which then goes on to the new place.
new ResizeObserver(() => { if (kierros) mittaa(!!liike); }).observe($('kartta'));

piirra();
