// The screens, the saves and running a program step by step on the garden.
const Peli = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id), { ALUEET, ALKU } = Tasot, { canvas } = Piirto;
  const AVAIN = 'ai-pelit:robottipuutarha:tallenne', SEURAAVAAN = 5; // solved puzzles that open the next area
  const S = lataa();
  let alue = 0;       // the area shown on the map
  let T = null;       // the open puzzle: { a, i, id, def, laji, gardens, demo, alku, yritys, vihje }
  let V = null;       // the garden as it is drawn now
  let ajo = null;     // the run going on
  let viesti = '';    // what the last run said, until the next edit
  let valinta = null; // the square picked in a predict puzzle
  let kello = 0;

  AiPelitAanet.load(['naksu', 'pop', 'loiskis', 'virhe', 'onnistui', 'voitto', 'valinta']);
  const aani = (n, vol, rate) => AiPelitAanet.play(n, { vol, rate: rate || 1 });

  // --- saves ---
  function lataa() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(AVAIN)); } catch { /* a broken save starts clean */ }
    const olio = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
    s = olio(s);
    const out = { luokka: s.luokka in ALKU ? +s.luokka : 0, tahdet: {}, ohj: {}, esim: {} };
    Object.entries(olio(s.tahdet)).forEach(([k, v]) => { if (v === 1 || v === 2 || v === 3) out.tahdet[k] = v; });
    Object.entries(olio(s.ohj)).forEach(([k, v]) => { try { if (typeof v === 'string') { Kieli.lue(v); out.ohj[k] = v; } } catch { /* unreadable program */ } });
    Object.keys(olio(s.esim)).forEach((k) => { out.esim[k] = 1; });
    return out;
  }
  function tallenna() { try { localStorage.setItem(AVAIN, JSON.stringify(S)); } catch { /* a full or closed store */ } }
  const tunnus = (a, i) => (a + 1) + '.' + (i + 1);
  const tahdet = (a, i) => S.tahdet[tunnus(a, i)] || 0;
  const tehty = (a) => ALUEET[a].tasot.filter((_, i) => tahdet(a, i)).length;
  const alueAuki = (a) => a <= (ALKU[S.luokka] || 0) || tehty(a) > 0 || (a > 0 && tehty(a - 1) >= SEURAAVAAN);
  const auki = (a, i) => alueAuki(a) && (i === 0 || !!tahdet(a, i) || !!tahdet(a, i - 1));
  const tahtina = (n) => '<span class="tahdet">' + '★'.repeat(n) + '<i>' + '★'.repeat(3 - n) + '</i></span>';

  // --- screens ---
  function nayta(id) { ['luokat', 'kartta', 'peli'].forEach((x) => { $(x).hidden = x !== id; }); }
  function luokat() {
    lopeta(); T = null;
    $('luokkanapit').innerHTML = Object.keys(ALKU).map((l) => '<button type="button" data-luokka="' + l + '">' + l + '.</button>').join('');
    nayta('luokat');
  }
  function kartta(a) {
    lopeta(); T = null; kortti('');
    if (a !== undefined) alue = a;
    const A = ALUEET[alue], kaikki = ALUEET.reduce((n, x) => n + x.tasot.length, 0);
    $('vaihda').textContent = S.luokka + '. luokka';
    $('saalis').textContent = '★ ' + Object.values(S.tahdet).reduce((x, y) => x + y, 0) + ' / ' + kaikki * 3;
    $('alueet').innerHTML = ALUEET.map((x, i) => '<button type="button" data-alue="' + i + '" class="' + (i === alue ? 'nyt ' : '') + (alueAuki(i) ? '' : 'kiinni') + '"><b>' + (alueAuki(i) ? i + 1 : '🔒') + '</b>' + x.lyhyt + '</button>').join('');
    const on = alueAuki(alue);
    $('alue').innerHTML = '<div class="kuvaus"><h2>' + (alue + 1) + '. ' + A.nimi + '</h2><p>' + A.kerro + '</p>' +
      (on ? '<button type="button" id="esimerkki">▶ Katso esimerkki</button>' : '<p class="kiinnitieto">🔒 Alue aukeaa, kun olet ratkaissut ' + SEURAAVAAN + ' tehtävää alueelta ' + alue + '.</p>') + '</div>' +
      '<div class="tasot">' + A.tasot.map((t, i) => '<button type="button" data-taso="' + i + '"' + (auki(alue, i) ? '' : ' disabled') + '><b>' + (i + 1) + '</b><small>' +
        { k: 'Ohjelmoi', v: '🐞 Virhe', e: '👀 Ennusta' }[t.l] + '</small>' + tahtina(tahdet(alue, i)) + '</button>').join('') + '</div>';
    nayta('kartta');
  }
  function kortti(html) {
    $('kortinsisus').innerHTML = html;
    $('kortti').hidden = !html;
  }

  // --- a puzzle ---
  function avaa(a, i, demo) {
    lopeta(); kortti('');
    const A = ALUEET[a], def = demo ? Object.assign({ l: 'd' }, A.esim, { g: [A.esim.g] }) : A.tasot[i], id = tunnus(a, i);
    alue = a; viesti = ''; valinta = null;
    T = { a, i, id, def, demo: !!demo, alku: def.a || '', yritys: 0, vihje: 0, nro: 0 };
    const lukossa = demo || def.l === 'e', text = lukossa ? def.r : S.ohj[id] === undefined ? T.alku : S.ohj[id];
    const omat = A.palat.includes('A') && !lukossa ? def.omat || 1 : ['A', 'B'].filter((k) => text.includes('|' + k + '=')).length;
    nayta('peli');
    $('peli').classList.toggle('lukossa', !!lukossa);
    $('otsikko').textContent = demo ? 'Esimerkki' : id;
    $('paletti').innerHTML = lukossa ? '' : [...A.palat].concat(omat > 1 ? ['B'] : []).map((c) => '<button type="button" data-lisaa="' + c + '" class="c-' + Muokkain.laji(c) + '"><i>' + Muokkain.KUVA[c] + '</i>' + Muokkain.NIMI[c] + '</button>').join('');
    Muokkain.aseta(Kieli.lue(text), omat, lukossa);
    puutarha(0); paivita();
  }
  const ehdot = () => T.def.q || ALUEET[T.a].q || '';
  const onX = () => ALUEET[T.a].palat.includes('=');

  // Shows garden n as it is before a run.
  function puutarha(n) {
    T.nro = n;
    const g = Kieli.puutarha(T.def.g[n]);
    V = { g, r: g.r, k: g.k, d: g.d, kulma: g.d * Math.PI / 2, x: /[x+\-]|=\d/.test(Kieli.kirjoita(Muokkain.ohjelma)) || onX() && !T.demo ? 0 : null, rikki: false, valittu: valinta, merkki: null };
    piirra();
  }
  function piirra() { if (V && !$('peli').hidden) Piirto.piirra(V); }

  function paivita() {
    const v = Muokkain.valittu, e = T.def.l === 'e', kay = !!ajo;
    $('puutarhat').innerHTML = T.def.g.length < 2 ? '' : T.def.g.map((_, n) => '<button type="button" data-puutarha="' + n + '" class="' + (n === T.nro ? 'nyt' : '') + (ajo && n < ajo.nro ? ' ok' : '') + '" aria-label="Puutarha ' + (n + 1) + '">' + (n + 1) + '</button>').join('');
    let k;
    if (kay) k = '<p id="tila"></p><button type="button" id="nopeus">' + (ajo.nopea ? '▶ Hitaammin' : '⏩ Nopeammin') + '</button>';
    else if (v) {
      const c = v.pala.c;
      k = '<div class="tyokalut"><button type="button" data-teko="vasen" aria-label="Siirrä aiemmaksi">◀</button><button type="button" data-teko="oikea" aria-label="Siirrä myöhemmäksi">▶</button>' +
        ('n=+'.includes(c) ? '<button type="button" data-teko="vahemman" aria-label="Pienempi luku">−</button><output>' + (c === '+' && v.pala.n > 0 ? '+' : '') + v.pala.n + '</output><button type="button" data-teko="enemman" aria-label="Suurempi luku">+</button>' : '') +
        ('?@'.includes(c) && ehdot().length > 1 ? '<button type="button" data-teko="ehto" class="leve">Vaihda ehto</button>' : '') +
        '<button type="button" data-teko="poista" class="poista">Poista</button></div>';
    } else k = '<p' + (viesti ? ' class="viesti"' : '') + '>' + (viesti || T.def.t) + '</p>';
    $('kaista').innerHTML = k;
    $('aja').innerHTML = kay ? '■ Seis' : e ? '👆 Valitse ruutu' : '▶ Aja';
    $('aja').disabled = e && !kay;
    ['kumoa', 'alkuun'].forEach((n) => { $(n).hidden = T.demo || e; });
    $('kumoa').disabled = kay || !Muokkain.voiKumota;
    $('alkuun').disabled = kay || Kieli.kirjoita(Muokkain.ohjelma) === T.alku;
    $('vihje').hidden = T.demo;
    $('vihje').disabled = kay;
    $('vihje').classList.toggle('apu', !kay && T.yritys >= 2 && !T.vihje);
    $('python').disabled = kay;
    $('paletti').classList.toggle('himmea', kay);
  }
  Muokkain.kun((vainKohta) => {
    if (!vainKohta) {
      S.ohj[T.id] = Kieli.kirjoita(Muokkain.ohjelma); tallenna();
      viesti = ''; Muokkain.korosta(null);
      puutarha(T.nro);
    }
    paivita();
  });

  // --- running ---
  const KESTO = { e: 0.36, '<': 0.3, '>': 0.3, p: 0.36, w: 0.42, '=': 0.36, '+': 0.36 };
  function aja() {
    if (ajo || !$('kortti').hidden) return;
    if (!Kieli.koko(Muokkain.ohjelma)) { viesti = 'Ohjelma on tyhjä. Napauta palikoita alhaalta.'; paivita(); return; }
    viesti = '';
    Muokkain.lukitse(true);
    ajo = { nro: 0, nopea: false };
    alkaa(0); paivita(); kaynnista();
  }
  function alkaa(nro) {
    ajo.nro = nro; puutarha(nro);
    ajo.tulos = Kieli.aja(Muokkain.ohjelma, T.def.g[nro]);
    // A program that never ends is watched for a while only.
    ajo.jalki = ajo.tulos.virhe === 'loputon' ? ajo.tulos.jalki.slice(0, 48) : ajo.tulos.jalki;
    ajo.n = -1; ajo.t = 0; ajo.odota = 0.35;
  }
  function lopeta() {
    cancelAnimationFrame(kello); kello = 0; ajo = null;
  }
  function kaynnista() {
    let ennen = 0;
    const silmukka = (nyt) => {
      kello = 0;
      if (!ajo || !api.auto) return;
      askel(ennen ? Math.min(0.05, (nyt - ennen) / 1000) : 0); ennen = nyt;
      if (ajo) kello = requestAnimationFrame(silmukka);
    };
    kello = requestAnimationFrame(silmukka);
  }
  function askel(dt) {
    if (!ajo) return;
    dt *= (ajo.nopea ? 4 : 1) * (ajo.n > 80 ? 4 : ajo.n > 40 ? 2 : 1);
    while (ajo && dt > 0) {
      const osa = Math.min(dt, ajo.odota);
      ajo.odota -= osa; dt -= osa; ajo.t += osa;
      if (ajo.odota > 1e-9) break;
      seuraava();
    }
    if (!ajo) return;
    const s = ajo.jalki[ajo.n];
    if (s && !s.virhe) {
      const f = Math.min(1, ajo.t / ajo.kesto), m = f * f * (3 - 2 * f);
      V.r = ajo.a.r + (s.r - ajo.a.r) * m; V.k = ajo.a.k + (s.k - ajo.a.k) * m;
      V.kulma = ajo.a.kulma + (s.t === '<' ? -1 : s.t === '>' ? 1 : 0) * m * Math.PI / 2;
    }
    piirra();
  }
  // Settles the step that ended and starts the next one, or ends the garden.
  function seuraava() {
    const s = ajo.jalki[ajo.n];
    if (s) {
      if (s.muutos !== undefined) { const c = V.g.s[s.muutos]; if (s.t === 'p') c.p--; else c.kuiva = 0; }
      V.r = s.r; V.k = s.k; V.kulma = s.d * Math.PI / 2;
      if (s.virhe && s.virhe !== 'loputon') { epaonnistui(s); return; }
    }
    if (ajo.n + 1 >= ajo.jalki.length) { puutarhaLoppui(); return; }
    const n = ajo.jalki[++ajo.n];
    ajo.a = { r: V.r, k: V.k, kulma: V.kulma };
    ajo.t = 0; ajo.kesto = ajo.odota = n.virhe ? 0.45 : KESTO[n.t] || 0.26;
    if (V.x !== null) V.x = n.x;
    Muokkain.korosta(n.paikka, 'ajossa');
    if (n.virhe) return;
    if (n.t === 'e') aani('naksu', 0.22, 0.7); else if (n.t === '<' || n.t === '>') aani('naksu', 0.22, 1.3);
    else if (n.t === 'p') aani('pop', 0.5); else if (n.t === 'w') aani('loiskis', 0.3, 1.3);
    const tila = $('tila');
    if (tila) tila.textContent = n.t === 'n' ? 'Kierros ' + n.kierros + ' / ' + n.kaikki : n.on !== undefined ? 'Onko totta: ' + Kieli.EHDOT[etsi(n.paikka).q].fi + '? ' + (n.on ? 'Kyllä.' : 'Ei.') : n.t === '=' || n.t === '+' ? 'x on nyt ' + n.x : Muokkain.NIMI[n.t];
  }
  function etsi(polku) {
    return polku.split('.').slice(1).reduce((x, o) => x[o], Muokkain.ohjelma[polku[0]]);
  }
  const VIRHEET = {
    este: 'Pysähdys: edessä on este, eikä robotti pääse eteenpäin.',
    poimi: 'Pysähdys: tässä ruudussa ei ole poimittavaa.',
    kastele: 'Pysähdys: tässä ruudussa ei ole kuivaa kasvia.',
    loputon: 'Ohjelma ei lopu koskaan! Kunnes-ehto ei toteudu.',
  };
  function puutarhaLoppui() {
    const R = ajo.tulos;
    if (R.virhe) { epaonnistui(ajo.jalki[ajo.n]); return; }
    if (T.demo) { loppu(); esimerkinJalkeen(); return; }
    if (T.def.l === 'e') { ennustus(R); return; }
    if (!R.ok) {
      const j = R.jai, mita = [j.porkkanat && (j.porkkanat === 1 ? 'yksi porkkana' : j.porkkanat + ' porkkanaa'), j.kuivat && (j.kuivat === 1 ? 'yksi kuiva kasvi' : j.kuivat + ' kuivaa kasvia')].filter(Boolean);
      epaonnistui(null, 'Ohjelma loppui, mutta ' + (mita.length ? 'jäljellä on ' + mita.join(' ja ') + '.' : 'robotti ei ole lipulla.'));
      return;
    }
    if (ajo.nro + 1 < T.def.g.length) { aani('onnistui', 0.25); alkaa(ajo.nro + 1); ajo.odota = 0.6; paivita(); return; }
    voitto();
  }
  function loppu() { lopeta(); Muokkain.lukitse(T.demo || T.def.l === 'e'); }
  function epaonnistui(s, teksti) {
    const g = T.def.g.length > 1 ? 'Puutarha ' + (ajo.nro + 1) + '. ' : '';
    loppu(); T.yritys++;
    viesti = g + (teksti || VIRHEET[ajoVirhe(s)]);
    V.rikki = true; aani('virhe', 0.3); piirra(); paivita();
    if (s) Muokkain.korosta(s.paikka, 'virhe');
  }
  const ajoVirhe = (s) => (s && s.virhe) || 'loputon';
  function kirjaa(n) {
    S.tahdet[T.id] = Math.max(S.tahdet[T.id] || 0, n); tallenna();
    aani('voitto', 0.45);
  }
  function voitto() {
    const koko = Kieli.koko(Muokkain.ohjelma), raja = Kieli.koko(Kieli.lue(T.def.r)), n = koko <= raja ? 3 : koko <= raja + 2 ? 2 : 1;
    loppu(); kirjaa(n); paivita();
    voittokortti(n, T.def.g.length > 1 ? 'Ohjelma toimii joka puutarhassa!' : 'Ohjelma toimii!', n === 3 ? 'Ohjelmassa on ' + koko + ' palikkaa. Hienosti tiivistetty!' : 'Ohjelmassa on ' + koko + ' palikkaa. Kolmeen tähteen saa käyttää enintään ' + raja + '.');
  }
  function ennustus(R) {
    const v = valinta, oikein = v.r === R.r && v.k === R.k;
    loppu(); T.yritys++;
    if (oikein) { const n = Math.max(1, 4 - T.yritys); kirjaa(n); paivita(); voittokortti(n, 'Oikein ennustettu!', 'Luit ohjelmaa kuin robotti.'); return; }
    V.merkki = v; V.valittu = null; valinta = null;
    viesti = 'Robotti pysähtyi muualle. Kulje ohjelma uudelleen läpi ja valitse ruutu.';
    aani('virhe', 0.3); piirra(); paivita();
  }
  function voittokortti(n, otsikko, teksti) {
    const viimeinen = T.i + 1 >= ALUEET[T.a].tasot.length, jatko = !viimeinen || (T.a + 1 < ALUEET.length && alueAuki(T.a + 1));
    kortti('<h2>' + otsikko + '</h2>' + tahtina(n) + '<p>' + teksti + '</p>' +
      (viimeinen && !jatko ? '<p>' + (T.a + 1 < ALUEET.length ? 'Alue on läpi.' : 'Koko puutarha kukoistaa. Olet mestariohjelmoija!') + '</p>' : '') +
      '<div class="valinnat">' + (jatko ? '<button type="button" class="iso" data-kortti="seuraava">' + (viimeinen ? 'Seuraava alue' : 'Seuraava') + '</button>' : '') +
      (T.def.l !== 'e' ? '<button type="button" data-kortti="kiinni">' + (n < 3 ? 'Lyhennä ohjelmaa' : 'Katso ohjelmaa') + '</button><button type="button" data-kortti="python">Näytä Pythonina</button>' : '') +
      '<button type="button"' + (jatko ? '' : ' class="iso"') + ' data-kortti="kartta">Kartta</button></div>');
  }
  function esimerkinJalkeen() {
    S.esim[T.a] = 1; tallenna(); paivita();
    kortti('<h2>' + ALUEET[T.a].nimi + '</h2><p>' + ALUEET[T.a].kerro + '</p><div class="valinnat"><button type="button" class="iso" data-kortti="kokeile">Kokeile itse</button><button type="button" data-kortti="uudelleen">Katso uudelleen</button></div>');
  }
  function vihje() {
    const p = Kieli.lue(T.def.r);
    let lisa = '';
    if (T.vihje && T.def.l === 'k') {
      // The start of the stored answer: half of its blocks, or an only block without its inside.
      const alkuosa = (l) => (l.length === 1 ? l.map((b) => Object.assign({}, b, b.b && { b: [] }, b.e && { e: [] })) : l.slice(0, Math.ceil(l.length / 2)));
      const osa = { m: alkuosa(p.m), A: alkuosa(p.A), B: alkuosa(p.B) };
      lisa = '<p>Näin ohjelma voi alkaa:</p><div class="malli">' + Muokkain.html(osa, p.B.length ? 2 : p.A.length ? 1 : 0, false) + '</div>';
    }
    T.vihje++;
    kortti('<h2>💡 Vihje</h2><p>' + T.def.i + '</p>' + lisa + (T.vihje === 1 && T.def.l === 'k' ? '<p class="pieni">Jos tarvitset lisää apua, avaa vihje uudelleen.</p>' : '') + '<div class="valinnat"><button type="button" class="iso" data-kortti="kiinni">Selvä</button></div>');
    paivita();
  }
  function python() {
    const t = Kieli.python(Muokkain.ohjelma) || '# Ohjelma on vielä tyhjä.';
    kortti('<h2>Sama Python-koodina</h2><pre></pre><p class="pieni">Näin ohjelmoijat kirjoittavat saman. Sisennys kertoo, mikä on toiston tai ehdon sisällä.</p><div class="valinnat"><button type="button" class="iso" data-kortti="kiinni">Takaisin</button></div>');
    $('kortinsisus').querySelector('pre').textContent = t;
  }
  function pelaa(a, i) { avaa(a, i, i === 0 && !S.esim[a] && !tahdet(a, 0)); }

  // --- taps ---
  const napista = (id, f) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) f(b); });
  napista('luokkanapit', (b) => { S.luokka = +b.dataset.luokka; tallenna(); aani('valinta', 0.3); kartta(ALKU[S.luokka]); });
  napista('kartta', (b) => {
    const d = b.dataset;
    aani('valinta', 0.3);
    if (b.id === 'vaihda') luokat();
    else if (b.id === 'esimerkki') avaa(alue, 0, true);
    else if (d.alue) kartta(+d.alue);
    else if (d.taso) pelaa(alue, +d.taso);
  });
  napista('peli', (b) => {
    const d = b.dataset;
    if (b.id === 'kartalle') kartta();
    else if (b.id === 'aja') { if (ajo) { loppu(); valinta = null; puutarha(T.nro); Muokkain.korosta(null); paivita(); } else aja(); }
    else if (b.id === 'nopeus') { ajo.nopea = !ajo.nopea; b.textContent = ajo.nopea ? '▶ Hitaammin' : '⏩ Nopeammin'; }
    else if (d.puutarha && !ajo) { viesti = ''; puutarha(+d.puutarha); Muokkain.korosta(null); paivita(); }
    else if (ajo) return;
    else if (d.lisaa) {
      const este = Muokkain.este(d.lisaa);
      if (este) { Muokkain.piirra(); viesti = este; aani('virhe', 0.2); paivita(); } else { Muokkain.lisaa(d.lisaa, ehdot()); aani('naksu', 0.35); }
    } else if (b.id === 'kumoa') Muokkain.kumoa();
    else if (b.id === 'alkuun') Muokkain.tyhjenna(T.alku);
    else if (b.id === 'vihje') vihje();
    else if (b.id === 'python') python();
    else if (d.teko === 'poista') Muokkain.poista();
    else if (d.teko === 'vasen' || d.teko === 'oikea') Muokkain.siirra(d.teko === 'vasen' ? -1 : 1);
    else if (d.teko === 'vahemman' || d.teko === 'enemman') Muokkain.luku(d.teko === 'vahemman' ? -1 : 1, onX());
    else if (d.teko === 'ehto') kortti('<h2>Mikä ehto?</h2><div class="valinnat">' + [...ehdot()].map((q) => '<button type="button" data-ehto="' + q + '"' + (Muokkain.valittu.pala.q === q ? ' class="iso"' : '') + '>' + Kieli.EHDOT[q].fi + '</button>').join('') + '</div>');
  });
  napista('kortti', (b) => {
    const k = b.dataset.kortti;
    aani('valinta', 0.3);
    if (b.dataset.ehto) { kortti(''); Muokkain.ehto(b.dataset.ehto); return; }
    if (k === 'python') { python(); return; }
    kortti('');
    if (k === 'kartta') kartta();
    else if (k === 'kokeile') avaa(T.a, 0);
    else if (k === 'uudelleen') { avaa(T.a, 0, true); aja(); }
    else if (k === 'seuraava') { if (T.i + 1 < ALUEET[T.a].tasot.length) pelaa(T.a, T.i + 1); else kartta(T.a + 1); }
    else { puutarha(T.nro); Muokkain.korosta(null); paivita(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!T || T.demo || T.def.l !== 'e' || ajo) return;
    const r = Piirto.ruutu(e.clientX, e.clientY);
    if (!r || V.g.s[r.r * V.g.w + r.k].este) return;
    valinta = r; aja();
  });
  new ResizeObserver(piirra).observe(canvas);

  const api = {
    auto: true, step: askel, avaa, kartta, auki, alueAuki,
    get taso() { return T; }, get nakyma() { return V; }, get ajo() { return ajo; }, get viesti() { return viesti; }, get tallenne() { return S; },
  };
  // The map opens at the first unfinished area from the grade's own on.
  if (S.luokka) kartta(Math.max(0, ALUEET.findIndex((A, a) => a >= ALKU[S.luokka] && alueAuki(a) && tehty(a) < A.tasot.length)));
  else luokat();
  return api;
})();
