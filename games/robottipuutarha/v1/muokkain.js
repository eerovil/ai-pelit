// The program on the screen: the blocks as buttons, the cursor where the next block goes, and
// every edit. A list is named 'm', 'A' or 'B', and a list inside a block by its place: 'm.2.b' is
// the inside of the third block of the main list. A block is its list and its number: 'm.2'.
const Muokkain = (() => {
  'use strict';
  const RAJA = 60; // blocks in one program
  const el = document.getElementById('ohjelma');
  let p = Kieli.lue(''), omat = 0, lukittu = false, kohta = { lista: 'm', i: 0 }, valittu = null, vanhat = [], muuttui = () => {};
  const nuoli = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const KUVA = {
    e: nuoli('M12 20V5M5 11l7-7 7 7'),
    '<': nuoli('M19 20v-7a5 5 0 0 0-5-5H5M10 3L5 8l5 5'),
    '>': nuoli('M5 20v-7a5 5 0 0 1 5-5h9M14 3l5 5-5 5'),
    p: '🥕', w: '💧', A: 'A', B: 'B', n: '🔁', '?': '❓', '@': '⏳', '=': 'x=', '+': 'x+',
  };
  const NIMI = {
    e: 'Eteen', '<': 'Vasen', '>': 'Oikea', p: 'Poimi', w: 'Kastele', A: 'Oma A', B: 'Oma B',
    n: 'Toista', '?': 'Jos', '@': 'Kunnes', '=': 'Aseta', '+': 'Lisää',
  };
  const merkki = (b) => (b.c === '=' ? 'x=' + b.n : b.c === '+' ? 'x' + (b.n < 0 ? '−' : '+') + Math.abs(b.n) : KUVA[b.c]);

  function lista(nimi, prog) {
    return nimi.split('.').slice(1).reduce((x, o) => x[o], (prog || p)[nimi.split('.')[0]]);
  }
  const osat = (polku) => { const k = polku.lastIndexOf('.'); return { lista: polku.slice(0, k), i: +polku.slice(k + 1) }; };
  const pala = (polku) => { const o = osat(polku); return lista(o.lista)[o.i]; };

  // --- drawing ---
  function piirraLista(l, nimi, tyhja, elava) {
    const kursori = elava && !lukittu && kohta.lista === nimi ? kohta.i : -1, K = '<span class="kohdistin"></span>';
    return '<div class="lista" data-lista="' + nimi + '">' + (elava && !lukittu ? '<button type="button" class="alku" aria-label="Alkuun">▸</button>' : '') +
      (kursori === 0 ? K : '') +
      l.map((b, i) => piirraPala(b, nimi + '.' + i, elava) + (kursori === i + 1 ? K : '')).join('') +
      (l.length ? '' : '<em>' + tyhja + '</em>') +
      // After a block with an inside there is no free row to tap, so the list's end gets a button.
      (elava && !lukittu && l.length && l[l.length - 1].b && kursori !== l.length ? '<button type="button" class="loppu">jatka tästä</button>' : '') + '</div>';
  }
  function piirraPala(b, polku, elava) {
    const v = elava && valittu === polku ? ' valittu' : '', d = '" data-pala="' + polku + '" class="';
    if (!b.b) return '<button type="button" aria-label="' + NIMI[b.c] + d + 'pala c-' + laji(b.c) + v + '">' + merkki(b) + '</button>';
    const otsikko = b.c === 'n' ? '🔁 Toista <b>' + b.n + '</b> kertaa' : b.c === '@' ? '⏳ Toista, kunnes <b>' + Kieli.EHDOT[b.q].fi + '</b>' : '❓ Jos <b>' + Kieli.EHDOT[b.q].fi + '</b>';
    return '<div class="lohko c-' + laji(b.c) + '"><button type="button' + d + 'otsikko' + v + '">' + otsikko + '</button>' +
      piirraLista(b.b, polku + '.b', 'tähän palikoita', elava) +
      (b.e ? '<div class="muuten">Muuten</div>' + piirraLista(b.e, polku + '.e', 'ei tehdä mitään', elava) : '') + '</div>';
  }
  const laji = (c) => ({ e: 'liike', '<': 'liike', '>': 'liike', p: 'teko', w: 'teko', A: 'oma', B: 'oma', n: 'toisto', '@': 'toisto', '?': 'jos', '=': 'x', '+': 'x' })[c];
  function html(prog, omia, elava) {
    return '<div class="osa">' + (omia ? '<h3>Ohjelma</h3>' : '') + piirraLista(prog.m, 'm', 'Napauta alta palikoita tähän', elava) + '</div>' +
      ['A', 'B'].slice(0, omia).map((k) => '<div class="osa oma"><h3>Oma komento ' + k + '</h3>' + piirraLista(prog[k], k, 'tähän ' + k + ':n palikat', elava) + '</div>').join('');
  }
  function piirra() {
    el.innerHTML = html(p, omat, true);
    el.classList.toggle('lukittu', lukittu);
    const k = el.querySelector('.valittu, .kohdistin');
    if (k) nakyviin(k);
  }
  // Scrolls only the program, never the page.
  function nakyviin(n) {
    const a = n.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (a.top < b.top) el.scrollTop -= b.top - a.top + 8;
    else if (a.bottom > b.bottom) el.scrollTop += a.bottom - b.bottom + 8;
  }
  function korosta(polku, luokka) {
    el.querySelectorAll('.ajossa, .virhe').forEach((n) => n.classList.remove('ajossa', 'virhe'));
    const n = polku && el.querySelector('[data-pala="' + polku + '"]');
    if (n) { n.classList.add(luokka); nakyviin(n); }
  }

  // --- editing ---
  function muokkaa(teko) {
    if (lukittu) return false;
    const ennen = Kieli.kirjoita(p);
    vanhat.push({ ennen, kohta: { ...kohta } });
    if (teko() === false) { vanhat.pop(); return false; }
    if (vanhat.length > 100) vanhat.shift();
    piirra(); muuttui();
    return true;
  }
  // Why a block cannot go where the cursor is, or '' when it can.
  function este(c) {
    if (Kieli.koko(p) >= RAJA) return 'Ohjelma on täynnä. Keksitkö lyhyemmän tavan?';
    const missa = kohta.lista[0];
    if ((c === 'A' || c === 'B') && missa !== 'm' && (missa === c || missa === 'A')) return 'Oma komento ei voi kutsua itseään: se ei loppuisi koskaan.';
    return '';
  }
  function lisaa(c, ehdot) {
    return !este(c) && muokkaa(() => {
      const b = { c };
      if (c === 'n') { b.n = 3; b.b = []; }
      if (c === '@' || c === '?') { b.q = ehdot[0]; b.b = []; }
      if (c === '?') b.e = [];
      if (c === '=' || c === '+') b.n = 1;
      lista(kohta.lista).splice(kohta.i, 0, b);
      const uusi = kohta.lista + '.' + kohta.i;
      if (b.b) { kohta = { lista: uusi + '.b', i: 0 }; valittu = uusi; } else { kohta = { lista: kohta.lista, i: kohta.i + 1 }; valittu = c === '=' || c === '+' ? uusi : null; }
    });
  }
  function poista() {
    return !!valittu && muokkaa(() => {
      const o = osat(valittu);
      lista(o.lista).splice(o.i, 1);
      kohta = { lista: o.lista, i: o.i }; valittu = null;
    });
  }
  // One place earlier or later. A neighbour with an inside is entered, and past the end of an inside
  // the block comes out, so a step already placed can be put in a repeat or taken out of it.
  function siirra(d) {
    return !!valittu && muokkaa(() => {
      const o = osat(valittu), l = lista(o.lista), b = l[o.i], viereinen = l[o.i + d];
      let minne = o.lista, i = o.i + d;
      if (viereinen && viereinen.b) {
        minne = o.lista + '.' + (d > 0 ? o.i : o.i - 1) + (d < 0 && viereinen.e ? '.e' : '.b');
        i = d > 0 ? 0 : (viereinen.e || viereinen.b).length;
      } else if (!viereinen) {
        const k = o.lista.lastIndexOf('.');
        if (k < 0) return false;
        const ulko = osat(o.lista.slice(0, k)), haara = o.lista.slice(k + 1), emo = pala(o.lista.slice(0, k));
        if (d > 0 && haara === 'b' && emo.e) { minne = o.lista.slice(0, k) + '.e'; i = 0; }
        else if (d < 0 && haara === 'e') { minne = o.lista.slice(0, k) + '.b'; i = emo.b.length; }
        else { minne = ulko.lista; i = d > 0 ? ulko.i + 1 : ulko.i; }
      }
      l.splice(o.i, 1);
      lista(minne).splice(i, 0, b);
      valittu = minne + '.' + i; kohta = { lista: minne, i: i + 1 };
      return true;
    });
  }
  // The next number a block may take: repeats 2-9 (and x), set 0-9, add -2, -1, 1, 2.
  function luku(d, onX) {
    return !!valittu && muokkaa(() => {
      const b = pala(valittu), arvot = b.c === 'n' ? (onX ? ['x'] : []).concat([2, 3, 4, 5, 6, 7, 8, 9]) : b.c === '=' ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [-2, -1, 1, 2];
      const j = arvot.indexOf(b.n) + d;
      if (j < 0 || j >= arvot.length) return false;
      b.n = arvot[j];
      return true;
    });
  }
  const ehto = (q) => !!valittu && muokkaa(() => { pala(valittu).q = q; });
  // Back to the program the puzzle started from (empty, or the broken one of a bug hunt).
  const tyhjenna = (alku) => muokkaa(() => {
    if (Kieli.kirjoita(p) === alku) return false;
    p = Kieli.lue(alku); kohta = { lista: 'm', i: p.m.length }; valittu = null;
    return true;
  });
  function kumoa() {
    if (lukittu || !vanhat.length) return false;
    const v = vanhat.pop();
    p = Kieli.lue(v.ennen); kohta = v.kohta; valittu = null;
    piirra(); muuttui();
    return true;
  }
  el.addEventListener('click', (e) => {
    if (lukittu) return;
    const b = e.target.closest('[data-pala]'), l = e.target.closest('.lista');
    if (b) {
      const polku = b.dataset.pala, o = osat(polku);
      if (valittu === polku && kohta.lista === o.lista && kohta.i === o.i + 1) valittu = null;
      else { valittu = polku; kohta = { lista: o.lista, i: o.i + 1 }; }
    } else if (l) {
      valittu = null;
      kohta = { lista: l.dataset.lista, i: e.target.closest('.alku') ? 0 : lista(l.dataset.lista).length };
    } else return;
    piirra(); muuttui(true);
  });

  function aseta(prog, omia, lukossa) {
    p = prog; omat = omia; lukittu = lukossa; valittu = null; vanhat = [];
    kohta = { lista: 'm', i: p.m.length };
    piirra(); el.scrollTop = 0;
  }
  return {
    KUVA, NIMI, laji, html, este, lisaa, poista, siirra, luku, ehto, tyhjenna, kumoa, korosta, aseta, piirra,
    lukitse(on) { lukittu = on; if (on) valittu = null; piirra(); },
    kun(f) { muuttui = f; },
    get ohjelma() { return p; },
    get valittu() { return valittu && { polku: valittu, pala: pala(valittu) }; },
    get kohta() { return { ...kohta }; },
    get voiKumota() { return vanhat.length > 0; },
  };
})();
