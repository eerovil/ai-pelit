// Sanamatka v1 (#823): the grades, the map of one grade, the end of a round, and the start.
'use strict';

const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const total = n => trip.g[n].stars.reduce((a, b) => a + b, 0);
let noteTimer = 0;
function note(text) {
  const v = $('viesti'); v.textContent = text; v.hidden = false;
  clearTimeout(noteTimer); noteTimer = setTimeout(() => { v.hidden = true; }, 2200);
}
function show(id, grade) {
  for (const s of document.querySelectorAll('.ruutu')) s.hidden = s.id !== id;
  scenery(grade ? gradeInfo(grade) : { sky: ['#7cc8f2', '#e8f7ff'], land: ['#7cc67a', '#4f9d63'], icon: '🌍' });
}
// Sky, clouds and three rows of hills in the country's colours, with its landmark far away.
function scenery({ sky, land, icon }) {
  const t = $('tausta');
  t.style.background = `linear-gradient(${sky[0]},${sky[1]} 70%)`;
  t.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 72Q18 58 38 70T76 66T100 70V100H0z" fill="${land[0]}" opacity=".45"/>`
    + `<path d="M0 82Q25 70 50 81T100 78V100H0z" fill="${land[0]}"/><path d="M0 92Q30 84 60 92T100 89V100H0z" fill="${land[1]}"/></svg><i class="pilvi a"></i><i class="pilvi b"></i><i class="pilvi c"></i>`;
  t.append(el('span', 'maamerkki', icon));
}

function showGrades() {
  show('luokat');
  const box = $('luokat'), grid = el('div', 'ruudukko');
  for (const g of GRADES) {
    const b = el('button', 'luokka', undefined, () => { sound('naksu'); trip.grade = g.n; saveTrip(trip); showMap(); });
    b.dataset.n = g.n; b.style.background = `linear-gradient(${g.sky[0]},${g.sky[1]} 55%,${g.land[0]} 56%)`;
    b.append(el('b', '', `${g.n}. luokka`), el('span', 'iso-kuva', g.icon), el('span', 'paikka', g.place), el('small', '', `★ ${total(g.n)}/18`));
    grid.append(b);
  }
  const head = el('div', 'otsikko');
  head.append(el('h1', '', 'Sanamatka'), el('p', '', 'Opi englantia matkalla maailman ympäri. Valitse luokkasi!'));
  box.replaceChildren(head, grid);
}

function showMap() {
  const n = trip.grade, g = gradeInfo(n), mine = trip.g[n], now = currentStop(mine), kept = loadRound(), box = $('kartta');
  show('kartta', n);
  const head = el('div', 'otsikko');
  head.append(el('h1', '', `${n}. luokka: ${g.place}`), el('button', 'pieni', '🌍 Luokat', () => { sound('naksu'); showGrades(); }));
  const area = el('div', 'polku');
  area.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="pysty" d="M27 92C27 82 73 86 73 75S27 70 27 59S73 53 73 42S27 36 27 25S73 20 73 9"/><path class="vaaka" d="M8 68C16 68 17 32 25 32S34 68 42 68S51 32 59 32S68 68 76 68S85 32 92 32"/></svg>';
  for (let s = 0; s <= FINAL; s++) {
    const last = s === FINAL, stop = last ? { place: 'Kertaus', icon: '🏁', souvenir: '🏆', topic: 'Koko matkan sanat' } : STOPS[n][s];
    const stars = mine.stars[s], open = openStop(mine, s);
    const b = el('button', `pysakki s${s}${stars ? ' kayty' : ''}${open ? '' : ' lukossa'}`, undefined, () => {
      if (!open) { sound('virhe'); note('Käy ensin edellisessä paikassa.'); return; }
      sound('valinta'); startRound(n, s);
    });
    b.append(el('span', 'ympyra', open ? stop.icon : '🔒'), el('b', '', stop.place), el('small', '', stars ? starText(stars) : stop.topic));
    if (stars) b.append(el('span', 'muisto', stop.souvenir));
    if (s === now) b.append(traveller());
    area.append(b);
  }
  box.replaceChildren(head, area);
  if (kept) box.append(el('button', 'iso jatka', `Jatka: ${gradeInfo(kept.g).place}, ${kept.stop === FINAL ? 'Kertaus' : STOPS[kept.g][kept.stop].place}`, () => {
    sound('naksu'); round = kept; trip.grade = kept.g; saveTrip(trip); play();
  }));
}

function startRound(n, s) { round = buildRound(n, s, trip.g[n]); saveRound(round); play(); }
function play() { book = trip.g[round.g]; flow = 0; show('kierros', round.g); nextTask(); }

function showEnd() {
  const { g, stop } = round, stars = starsOf(round), mine = trip.g[g], first = !mine.stars[stop], last = stop === FINAL, box = $('loppu');
  mine.stars[stop] = Math.max(mine.stars[stop], stars); saveTrip(trip);
  show('loppu', g); sound(last ? 'voitto' : 'mitali');
  const here = last ? { place: 'Kertaus', souvenir: '🏆' } : STOPS[g][stop], card = el('div', 'kortti');
  card.append(el('h1', '', last ? 'Matka perillä!' : `${here.place} on käyty!`), el('div', 'tahdet', starText(stars)), el('div', 'saalis', here.souvenir));
  card.append(el('p', '', last ? `Osaat jo paljon ${g}. luokan englantia.` : first ? 'Sait matkamuiston, ja seuraava paikka aukesi.' : 'Hyvä, että kertasit!'));
  if (round.missed.length) {
    const ul = el('ul', 'kerrattavat');
    for (const key of round.missed) { const x = itemOf(g, taskOf(g, key)), li = el('li'), en = el('b', '', x.right || x.en); en.lang = 'en'; li.append(en, ` – ${x.right ? x.en : x.fi}`); ul.append(li); }
    card.append(el('h3', '', 'Nämä kerrataan seuraavalla kerralla'), ul);
  }
  const row = el('div', 'napit');
  row.append(el('button', 'pieni', 'Uudestaan', () => { sound('naksu'); startRound(g, stop); }), el('button', 'iso', 'Jatka matkaa', () => { sound('naksu'); showMap(); }));
  box.replaceChildren(card, row);
}

$('pois').addEventListener('click', () => { stopTask(); sound('naksu'); showMap(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Puhe.hush(); });
if (trip.grade) showMap(); else showGrades();
