'use strict';
// Kotipuuhat: the homes, the tools and everything that sets the money and the pace. Only data.
// x goes right, z toward the camera, metres. A home's floor is 0..w, 0..d.
// solid: [kind, x0, z0, x1, z1, turn]; turn: which way it faces, 0 the camera, 1 right, 2 away, 3 left.
// things: how many of each lie about; stains: how many spots on the floor; child: how many messes it makes in all.
const HOMES = [
  { name: 'Leenan yksiö', who: 'Leena', news: 'Ystävät tulevat kylään, ja täällä on tällaista!', w: 8, d: 7, pay: 40, start: [5, 6.2], wall: '#e8d9c0',
    rooms: [[0, 0, 8, 7, 'puu']], walls: [],
    solid: [['keittio', 0, 0, 2.6, 0.7, 0], ['hylly', 3.6, 0, 5, 0.4, 0], ['sanky', 6, 0, 8, 2.2, 0], ['sohva', 0, 3, 0.9, 5, 1], ['kori', 7.4, 3, 8, 3.6, 0], ['tv', 7.5, 4.4, 8, 5.8, 3], ['kasvi', 0, 6.3, 0.6, 6.9, 0]],
    rugs: [[2, 2.4, 4.6, 4.4, '#b5483f']], things: { muki: 2, kirja: 2, vaate: 2, tyyny: 1 }, stains: 7 },
  { name: 'Mummon mökki', who: 'Mummo', news: 'Tiskikone on pesty, mutta astiat ovat vielä sisällä.', w: 10, d: 8, pay: 65, start: [5.2, 7], wall: '#dfe5cf',
    rooms: [[0, 0, 6.4, 8, 'lauta'], [6.4, 0, 10, 8, 'puu']], walls: [[6.33, 0, 6.47, 2.8], [6.33, 4.2, 6.47, 8]],
    solid: [['keittio', 0, 0, 2.4, 0.7, 0], ['tiskikone', 2.4, 0, 3.1, 0.7, 0], ['takka', 4.2, 0, 5.8, 0.8, 0], ['poyta', 2, 4.4, 4, 5.6, 0], ['kasvi', 0, 7.3, 0.6, 7.9, 0], ['hylly', 6.6, 0, 7.9, 0.4, 0], ['sanky', 8.2, 0, 10, 2.1, 0], ['kori', 9.4, 3, 10, 3.6, 0], ['sohva', 9.1, 4.8, 10, 6.8, 3]],
    rugs: [[1, 1.8, 3.8, 3.4, '#3f6f8f'], [6.9, 3.4, 8.7, 5.8, '#c0762f']], things: { muki: 3, kirja: 2, vaate: 2, tyyny: 2 }, stains: 9, dishes: 7 },
  { name: 'Onnin koti', who: 'Onnin äiti', news: 'Onni, 3 v., auttaa mielellään. Ja sotkee vähän.', w: 11, d: 8, pay: 95, start: [4.6, 7], wall: '#f0dcc8',
    rooms: [[0, 0, 7, 8, 'puu'], [7, 0, 11, 3.4, 'laatta'], [7, 3.4, 11, 8, 'lauta']], walls: [[6.93, 0, 7.07, 1.2], [6.93, 2.5, 7.07, 4.6], [6.93, 5.9, 7.07, 8], [7.07, 3.33, 11, 3.47]],
    solid: [['keittio', 0, 0, 2.6, 0.7, 0], ['tiskikone', 2.6, 0, 3.3, 0.7, 0], ['hylly', 4.6, 0, 6.1, 0.4, 0], ['poyta', 3.4, 2, 5, 3, 0], ['sohva', 0, 4, 0.9, 6.2, 1], ['tv', 6.43, 6.4, 6.93, 7.7, 3], ['pyykki', 7.5, 0, 8.9, 0.7, 0], ['amme', 9.2, 0, 11, 0.9, 0], ['kori', 10.4, 2.6, 11, 3.2, 0], ['sanky', 9.4, 3.47, 11, 5.4, 0], ['laatikko', 7.3, 7.3, 8.3, 7.95, 2]],
    rugs: [[1.8, 4.2, 4.6, 6.2, '#4e8a5a']], things: { muki: 2, kirja: 2, vaate: 3, tyyny: 1, lelu: 4 }, stains: 11, dishes: 8, wash: 4, child: 4 },
  { name: 'Rivitalo', who: 'Virtaset', news: 'Loma loppui, ja laukut on vain tyhjennetty lattialle.', w: 13, d: 9, pay: 130, start: [6.4, 8], wall: '#d9e2ea',
    rooms: [[0, 0, 5, 4.2, 'laatta'], [5, 0, 8, 4.2, 'sini'], [0, 4.2, 8, 9, 'puu'], [8, 0, 13, 9, 'lauta']], walls: [[0, 4.13, 1.6, 4.27], [3, 4.13, 6, 4.27], [7.4, 4.13, 7.93, 4.27], [4.93, 0, 5.07, 4.13], [7.93, 0, 8.07, 5.4], [7.93, 6.8, 8.07, 9]],
    solid: [['keittio', 0, 0, 2.6, 0.7, 0], ['tiskikone', 2.6, 0, 3.3, 0.7, 0], ['poyta', 2.4, 1.8, 4, 2.8, 0], ['pyykki', 5.2, 0, 6.6, 0.7, 0], ['amme', 7, 0, 7.93, 1.9, 0], ['kori', 5.07, 3.4, 5.67, 4, 0], ['hylly', 3.4, 4.27, 5, 4.67, 0], ['sohva', 0, 5.4, 0.9, 7.6, 1], ['tv', 2.2, 8.5, 3.7, 9, 2], ['kasvi', 7.2, 8.3, 7.8, 8.9, 0], ['sanky', 11, 0, 13, 2.2, 0], ['laatikko', 12.2, 5, 13, 6, 3], ['kasvi', 12.3, 8.3, 12.9, 8.9, 0]],
    rugs: [[2, 5.4, 4.6, 7.4, '#8f4a7a'], [9, 2.8, 11.4, 4.8, '#d9a53a']], things: { muki: 3, kirja: 3, vaate: 5, tyyny: 2, lelu: 3 }, stains: 14, dishes: 9, wash: 5, child: 4 },
  { name: 'Maatalo', who: 'Isäntä', news: 'Saappaat jäivät jalkaan. Lattiasta sen näkee.', w: 14, d: 10, pay: 170, start: [6, 9], wall: '#e6d3b3',
    rooms: [[0, 0, 8, 10, 'lauta'], [8, 0, 14, 4.6, 'puu'], [8, 4.6, 14, 10, 'laatta']], walls: [[7.93, 0, 8.07, 1.6], [7.93, 3, 8.07, 6.2], [7.93, 7.6, 8.07, 10], [8.07, 4.53, 14, 4.67]],
    solid: [['keittio', 0, 0, 3, 0.7, 0], ['tiskikone', 3, 0, 3.7, 0.7, 0], ['takka', 5, 0, 6.8, 0.9, 0], ['poyta', 2.6, 2.6, 5.2, 3.8, 0], ['hylly', 0, 2.8, 0.4, 4.4, 1], ['sohva', 0, 6, 0.9, 8.2, 1], ['kasvi', 7.2, 9.2, 7.8, 9.8, 0], ['sanky', 12, 0, 14, 2.2, 0], ['laatikko', 8.4, 0, 9.4, 0.7, 0], ['pyykki', 10, 4.67, 11.6, 5.37, 0], ['amme', 12.2, 4.67, 14, 5.6, 0], ['kori', 13.3, 8.8, 13.9, 9.4, 0]],
    rugs: [[1.6, 5.4, 4.6, 7.8, '#a8412f'], [9.4, 1.6, 11.6, 3.6, '#3f6f8f']], things: { muki: 4, kirja: 3, vaate: 5, tyyny: 2, lelu: 4 }, stains: 24, dishes: 10, wash: 6, child: 5 },
  { name: 'Merenrantahuvila', who: 'Kapteeni', news: 'Sukujuhlat olivat eilen. Kaikki viihtyivät.', w: 17, d: 11, pay: 230, start: [9, 9], wall: '#d3e3e6',
    rooms: [[0, 0, 6, 5, 'laatta'], [0, 5, 6, 11, 'lauta'], [6, 0, 12, 11, 'puu'], [12, 0, 17, 5, 'sini'], [12, 5, 17, 11, 'lauta']], walls: [[5.93, 0, 6.07, 1.8], [5.93, 3.2, 6.07, 7], [5.93, 8.4, 6.07, 11], [0, 4.93, 5.93, 5.07], [11.93, 0, 12.07, 1.8], [11.93, 3.2, 12.07, 7], [11.93, 8.4, 12.07, 11], [12.07, 4.93, 17, 5.07]],
    solid: [['keittio', 0, 0, 3, 0.7, 0], ['tiskikone', 3, 0, 3.7, 0.7, 0], ['poyta', 1.8, 2, 4.2, 3.2, 0], ['sanky', 0, 5.07, 2, 7.2, 0], ['laatikko', 0, 9.9, 0.7, 10.9, 1], ['kasvi', 5.2, 10.2, 5.8, 10.8, 0], ['takka', 8, 0, 9.8, 0.9, 0], ['hylly', 10.2, 0, 11.8, 0.4, 0], ['sohva', 6.07, 4, 6.97, 6.2, 1], ['tv', 11.43, 4.4, 11.93, 6, 3], ['kasvi', 11.2, 10.2, 11.8, 10.8, 0], ['pyykki', 12.6, 0, 14.2, 0.7, 0], ['amme', 15.2, 0, 17, 0.9, 0], ['kori', 16.4, 3.6, 17, 4.2, 0], ['sanky', 15, 5.07, 17, 7.3, 0], ['kasvi', 12.3, 10.2, 12.9, 10.8, 0]],
    rugs: [[7.6, 3.6, 10.6, 6.2, '#b5483f'], [2.6, 7.4, 4.8, 9.4, '#4e8a5a'], [13, 7.8, 15.4, 9.8, '#3f6f8f']], things: { muki: 6, kirja: 4, vaate: 5, tyyny: 3, lelu: 5 }, stains: 24, dishes: 12, wash: 7, child: 5 },
];
// What lies about, where it belongs, and what the place is called.
const THINGS = {
  muki: { place: 'keittio', pic: '☕', to: 'Keittiöön' }, kirja: { place: 'hylly', pic: '📕', to: 'Kirjahyllyyn' }, vaate: { place: 'kori', pic: '👕', to: 'Pyykkikoriin' },
  tyyny: { place: 'sohva', pic: '🛋️', to: 'Sohvalle' }, lelu: { place: 'laatikko', pic: '🧸', to: 'Lelulaatikkoon' },
};
const DISHES = ['lautanen', 'muki', 'lasi', 'lusikka'];
// How a piece of laundry folds. w: the middle's half width, l and r: the flaps' widths, h: half the height.
const WASH = {
  paita: { name: 'Paita', w: 0.42, l: 0.4, r: 0.4, h: 0.55, sleeves: true }, pyyhe: { name: 'Pyyhe', w: 0.42, l: 0.4, r: 0.4, h: 0.62 },
  housut: { name: 'Housut', w: 0.3, l: 0.56, r: 0, h: 0.7 }, liina: { name: 'Liina', w: 0.45, l: 0, r: 0.8, h: 0.45 },
};
// Tools: the dearest one owned of each line is the one in use. w: how wide, pull: how fast it cleans, clean: washes stains under crumbs too.
// cap: how many things fit in the arms, r: how much of a rug (a share of its width) one whack covers.
const SHOP = [
  { id: 'varsi', line: 'imuri', name: 'Varsi-imuri', price: 0, w: 0.5, pull: 6, tell: 'Pieni ja kiltti.' },
  { id: 'imuri', line: 'imuri', name: 'Kunnon imuri', price: 60, w: 0.8, pull: 8, tell: 'Leveämpi suulake.' },
  { id: 'teho', line: 'imuri', name: 'Tehoimuri', price: 320, w: 1.2, pull: 13, tell: 'Yksi veto riittää.' },
  { id: 'moppi', line: 'moppi', name: 'Moppi', price: 0, w: 0.5, pull: 5, tell: 'Vettä ja vähän vaivaa.' },
  { id: 'levea', line: 'moppi', name: 'Leveä moppi', price: 85, w: 0.85, pull: 7, tell: 'Lattia kiiltää nopeammin.' },
  { id: 'hoyry', line: 'moppi', name: 'Höyrymoppi', price: 380, w: 1.1, pull: 11, clean: true, tell: 'Pesee tahrat murujenkin alta.' },
  { id: 'kadet', line: 'kori', name: 'Omat kädet', price: 0, cap: 3, tell: 'Kolme tavaraa kerralla.' },
  { id: 'kori', line: 'kori', name: 'Kantokori', price: 45, cap: 7, tell: 'Seitsemän tavaraa kerralla.' },
  { id: 'piiska', line: 'piiska', name: 'Mattopiiska', price: 0, r: 0.2, tell: 'Mummon vanha.' },
  { id: 'iso', line: 'piiska', name: 'Iso mattopiiska', price: 110, r: 0.31, tell: 'Pöly lentää joka lyönnillä.' },
  { id: 'robotti', line: 'robotti', name: 'Robotti-imuri', price: 210, w: 0.4, pull: 5, tell: 'Imuroi itsekseen, omaan tahtiin.' },
];
// How much each chore counts in a home that has it.
const WEIGHT = { dust: 3, dirt: 2.5, things: 2.5, tops: 1.4, table: 1.2, rugs: 1.6, dishes: 1.4, wash: 1.6 };
// Furniture whose top is wiped by finger: how high the top is, and whether it is dusty or sticky.
const TOPS = { hylly: [1.6, 'tops'], tv: [0.42, 'tops'], takka: [1.24, 'tops'], poyta: [0.765, 'table'] };
const DONE = 0.9, NEARLY = 0.95, BONUS = 0.35;   // the shares for one star and two; everything done gives three and the bonus
const SEEN = 0.12;   // crumbs thinner than this are not drawn as crumbs, so they stop no mop
const WALK = 2.4, REACH = 0.7, BODY = 0.26, CHILD = { every: 32, first: 25, help: 45, speed: 1.1 };
