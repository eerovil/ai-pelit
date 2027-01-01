'use strict';
// Each city: its place on kartta.js's map in km, the side its name stands on, and how to remember it.
const KAUPUNGIT = {
  Helsinki: { x: 301, y: 1119, puoli: 'oikea', vihje: 'Etelärannikolla, Suomenlahden rannalla.' },
  Turku: { x: 156, y: 1080, puoli: 'ylla', vihje: 'Lounaisrannikolla, saariston reunalla.' },
  Tampere: { x: 243, y: 969, puoli: 'vasen', vihje: 'Kahden järven, Näsijärven ja Pyhäjärven, välissä.' },
  Oulu: { x: 343, y: 581, puoli: 'oikea', vihje: 'Perämeren rannalla, Oulujoen suulla.' },
  Rovaniemi: { x: 359, y: 416, puoli: 'vasen', vihje: 'Lapissa, Kemijoen varrella.' },
  Vaasa: { x: 144, y: 784, puoli: 'vasen', vihje: 'Länsirannikolla, Pohjanlahden kapeimmassa kohdassa.' },
  Kokkola: { x: 225, y: 707, puoli: 'vasen', vihje: 'Länsirannikolla, Vaasan ja Oulun välissä.' },
  Kemi: { x: 304, y: 500, puoli: 'vasen', vihje: 'Perämeren pohjukassa, Kemijoen suulla.' },
  Jyväskylä: { x: 350, y: 890, puoli: 'vasen', vihje: 'Keski-Suomessa, pitkän Päijänteen pohjoispäässä.' },
  Kuopio: { x: 449, y: 818, puoli: 'vasen', vihje: 'Savossa, Kallaveden rannalla.' },
  Joensuu: { x: 556, y: 848, puoli: 'oikea', vihje: 'Idässä, Pielisjoen suulla. Lieksasta etelään.' },
  Lieksa: { x: 566, y: 767, puoli: 'oikea', vihje: 'Idässä, Pielisen itärannalla. Joensuusta pohjoiseen.' },
  Kajaani: { x: 450, y: 670, puoli: 'oikea', vihje: 'Oulujärven kaakkoispuolella.' },
  Kemijärvi: { x: 434, y: 393, puoli: 'oikea', vihje: 'Lapissa, Rovaniemestä itään.' },
  Maarianhamina: { x: 24, y: 1108, puoli: 'alla', vihje: 'Ahvenanmaalla, saarella lounaassa.' },
};
const KAIKKI = Object.keys(KAUPUNGIT);
const TASOT = [KAIKKI.slice(0, 5), KAIKKI.slice(5, 10), KAIKKI.slice(10)];   // one practice each, then all
// Names of the surroundings, each ending at its point.
const YMPARISTO = [['Perämeri', 260, 600], ['Pohjanlahti', 112, 930], ['Suomenlahti', 530, 1166], ['Ruotsi', 110, 480], ['Venäjä', 650, 1040]];
