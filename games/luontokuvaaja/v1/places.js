'use strict';
// Luontokuvaaja v1: the places and their animals, as plain data. Metres and seconds.
// body: 'quad' four legs, 'bird', 'fish' (anything that swims), 'seal'. Shapes are in animals.js.
// r: how big it looks (half its longest side). shy: from how far it notices someone who sneaks; standing
// still it is 0.65 of that, which must stay under 11 x r, where the animal is large enough for three stars.
// move: 'walk', 'fly' (from perch to perch), 'swim' (free under water), 'whale' (at sea).
// special: the moment worth waiting for. tip: what the album says before it is caught.
const ANIMALS = {
  hirvi: { name: 'Hirvi', body: 'quad', r: 1.5, tall: 2.1, shy: 20, speed: 1.1, run: 9, n: 2, special: 'karjaisu', moment: 'Hirvi mylvii', tip: 'Odota, että hirvi nostaa päänsä ja mylvii.', call: [140, 90, 0.9], fact: 'Hirvi ui hyvin ja voi sukeltaa järven pohjaan syömään.' },
  karhu: { name: 'Karhu', body: 'quad', r: 1.1, tall: 1.2, shy: 17, speed: 0.9, run: 9, n: 1, special: 'pystyyn', moment: 'Karhu nousi pystyyn', tip: 'Odota, että karhu nousee takajaloilleen.', call: [95, 60, 0.8], fact: 'Karhu nousee pystyyn nähdäkseen ja haistaakseen kauemmas.' },
  kettu: { name: 'Kettu', body: 'quad', r: 0.6, tall: 0.5, shy: 10, speed: 1.3, run: 9, n: 2, special: 'loikka', moment: 'Kettu loikkaa', tip: 'Odota, että kettu loikkaa myyrän perään.', call: [620, 380, 0.25], fact: 'Kettu kuulee myyrän heinikon ja lumen alta.' },
  kurki: { name: 'Kurki', body: 'bird', r: 0.7, tall: 1.2, shy: 12, speed: 0.7, run: 8, n: 2, move: 'fly', special: 'tanssi', moment: 'Kurki tanssii', tip: 'Odota, että kurki levittää siipensä ja tanssii.', call: [480, 560, 0.7], fact: 'Kurkipari tanssii yhdessä keväällä.' },

  leijona: { name: 'Leijona', body: 'quad', r: 1.15, tall: 1.2, shy: 17, speed: 0.9, run: 10, n: 2, special: 'karjaisu', moment: 'Leijona karjuu', tip: 'Odota, että leijona karjuu.', call: [120, 70, 1.2], fact: 'Leijonan karjunta kuuluu jopa kahdeksan kilometrin päähän.' },
  norsu: { name: 'Norsu', body: 'quad', r: 2.1, tall: 3, shy: 24, speed: 0.9, run: 7, n: 2, special: 'karsa', moment: 'Norsu nosti kärsänsä', tip: 'Odota, että norsu nostaa kärsänsä ilmaan.', call: [300, 420, 0.8], fact: 'Norsun kärsässä ei ole yhtään luuta.' },
  kirahvi: { name: 'Kirahvi', body: 'quad', r: 2.2, tall: 4.4, shy: 26, speed: 1.1, run: 9, n: 2, special: 'kumarrus', moment: 'Kirahvi kumartuu', tip: 'Odota, että kirahvi kumartuu aivan maahan asti.', call: [90, 80, 0.5], fact: 'Kirahvin kaulassa on seitsemän nikamaa, yhtä monta kuin sinulla.' },
  seepra: { name: 'Seepra', body: 'quad', r: 1.15, tall: 1.5, shy: 17, speed: 1.1, run: 11, n: 3, special: 'pystyyn', moment: 'Seepra nousi takajaloilleen', tip: 'Odota, että seepra nousee takajaloilleen.', call: [700, 420, 0.35], fact: 'Jokaisen seepran raidat ovat erilaiset.' },

  jaguaari: { name: 'Jaguaari', body: 'quad', r: 1, tall: 0.9, shy: 15, speed: 0.9, run: 10, n: 1, special: 'karjaisu', moment: 'Jaguaari karjuu', tip: 'Odota, että jaguaari näyttää hampaansa.', call: [110, 75, 0.6], fact: 'Jaguaari ui mielellään ja saalistaa jopa kaimaaneja.' },
  tukaani: { name: 'Tukaani', body: 'bird', r: 0.36, tall: 0.55, shy: 6.3, speed: 0.5, run: 7, n: 3, move: 'fly', perch: 2.2, special: 'tanssi', moment: 'Tukaani levitti siipensä', tip: 'Odota, että tukaani levittää siipensä.', call: [340, 300, 0.18], fact: 'Tukaanin iso nokka on kevyt, ja se viilentää lintua.' },
  kaimaani: { name: 'Kaimaani', body: 'quad', r: 1.2, tall: 0.45, shy: 14, speed: 0.5, run: 5, n: 2, special: 'karjaisu', moment: 'Kaimaani avasi kitansa', tip: 'Odota, että kaimaani avaa kitansa.', call: [70, 50, 0.7], fact: 'Kaimaani viilentää itseään pitämällä kitaansa auki.' },
  muurahaiskarhu: { name: 'Muurahaiskarhu', body: 'quad', r: 1.15, tall: 1, shy: 14, speed: 0.8, run: 6, n: 2, special: 'pystyyn', moment: 'Muurahaiskarhu nousi pystyyn', tip: 'Odota, että muurahaiskarhu nousee pystyyn kädet levällään.', call: [200, 150, 0.4], fact: 'Muurahaiskarhu syö jopa 30 000 muurahaista päivässä.' },

  kameli: { name: 'Dromedaari', body: 'quad', r: 1.6, tall: 2.2, shy: 20, speed: 0.9, run: 8, n: 2, special: 'karjaisu', moment: 'Dromedaari mylvii', tip: 'Odota, että dromedaari mylvii suu auki.', call: [160, 110, 1], fact: 'Kyttyrässä on rasvaa, ei vettä.' },
  fennekki: { name: 'Fennekki', body: 'quad', r: 0.42, tall: 0.4, shy: 7.5, speed: 1.2, run: 9, n: 3, special: 'loikka', moment: 'Fennekki loikkaa', tip: 'Odota, että fennekki loikkaa ilmaan.', call: [900, 700, 0.15], fact: 'Fennekki on maailman pienin kettu, ja isot korvat viilentävät sitä.' },
  strutsi: { name: 'Strutsi', body: 'bird', r: 1.15, tall: 2.3, shy: 19, speed: 1.2, run: 13, n: 2, special: 'tanssi', moment: 'Strutsi tanssii', tip: 'Odota, että strutsi levittää siipensä ja tanssii.', call: [110, 90, 0.6], fact: 'Strutsi on maailman nopein kahdella jalalla juoksija.' },
  gaselli: { name: 'Gaselli', body: 'quad', r: 0.75, tall: 0.95, shy: 13, speed: 1.1, run: 13, n: 3, special: 'loikka', moment: 'Gaselli pomppaa', tip: 'Odota, että gaselli pomppaa korkealle.', call: [420, 360, 0.2], fact: 'Gaselli saa kaiken vetensä kasveista eikä juo juuri koskaan.' },

  kilpikonna: { name: 'Merikilpikonna', body: 'fish', r: 0.75, tall: 0.5, shy: 9, speed: 0.6, run: 3.6, n: 2, move: 'swim', special: 'voltti', moment: 'Kilpikonna kääntyi selälleen', tip: 'Odota, että kilpikonna pyörähtää ympäri.', call: [180, 220, 0.5], fact: 'Merikilpikonna palaa munimaan rannalle, jolla se itse kuoriutui.' },
  vuokkokala: { name: 'Vuokkokala', body: 'fish', r: 0.17, tall: 0.2, shy: 2.8, speed: 0.35, run: 2.4, n: 4, move: 'swim', low: 0.75, range: 2, special: 'voltti', moment: 'Vuokkokala tekee kuperkeikan', tip: 'Odota, että vuokkokala pyörähtää.', call: [1000, 1300, 0.08], fact: 'Merivuokko polttaa muita kaloja mutta ei vuokkokalaa.' },
  hai: { name: 'Riuttahai', body: 'fish', r: 1.05, tall: 0.6, shy: 12, speed: 1, run: 5, n: 2, move: 'swim', special: 'karjaisu', moment: 'Hai avasi kitansa', tip: 'Odota, että hai avaa kitansa.', call: [60, 45, 0.8], fact: 'Riuttahai on ujo ja väistää sukeltajaa.' },
  rausku: { name: 'Paholaisrausku', body: 'fish', r: 1.5, tall: 0.6, shy: 15, speed: 1, run: 4.5, n: 1, move: 'swim', special: 'voltti', moment: 'Rausku tekee voltin', tip: 'Odota, että paholaisrausku tekee voltin.', call: [85, 120, 1], fact: 'Paholaisrausku on vaaraton: se syö pientä planktonia.' },

  pingviini: { name: 'Keisaripingviini', body: 'bird', r: 0.6, tall: 1.15, shy: 10, speed: 0.5, run: 2.6, n: 5, special: 'tanssi', moment: 'Pingviini räpyttelee', tip: 'Odota, että pingviini levittää siipensä.', call: [380, 300, 0.5], fact: 'Pingviini-isä lämmittää munaa jalkojensa päällä koko talven.' },
  hylje: { name: 'Weddellinhylje', body: 'seal', r: 1.2, tall: 0.6, shy: 13, speed: 0.3, run: 2.2, n: 3, special: 'karjaisu', moment: 'Hylje haukottelee', tip: 'Odota, että hylje nostaa päänsä ja haukottelee.', call: [520, 160, 0.9], fact: 'Weddellinhylje voi sukeltaa yli tunnin yhdellä henkäyksellä.' },
  liitaja: { name: 'Jättiläisalbatrossi', body: 'bird', r: 0.75, tall: 0.85, shy: 12.5, speed: 0.5, run: 9, n: 2, move: 'fly', special: 'tanssi', moment: 'Albatrossi levitti siipensä', tip: 'Odota, että albatrossi levittää valtavat siipensä.', call: [260, 420, 0.5], fact: 'Albatrossin siipien väli on yli kolme metriä, lintujen suurin.' },
  valas: { name: 'Ryhävalas', body: 'fish', r: 4.6, tall: 2, shy: 0, speed: 1.3, run: 2, n: 1, move: 'whale', special: 'hyppy', moment: 'Valas hyppää', tip: 'Katso merelle ja odota, että valas hyppää.', call: [110, 230, 1.6], fact: 'Ryhävalaan laulu voi kestää puoli tuntia.' },
};

// ground: [low, high, steep or second tone]. hills: how high the land rolls. pond: water [x, z, radius].
// plants: [kind, how many, smallest and largest size]. grass: patches of cover to hide in.
const PLACES = [
  { id: 'metsa', name: 'Suomen metsä', animals: ['hirvi', 'kurki', 'kettu', 'karhu'], ground: ['#8b9166', '#7d935f', '#9a9a68'], hills: 2.2, pond: [13, -21, 12], water: '#4f86a8',
    sky: '#f4d9b8', zenith: '#6fa3d8', fog: [30, 120], sun: ['#ffd9a0', 2.5, [-14, 15, -8]], hemi: ['#fff2e0', '#6a7a4c', 1.7], plants: [['kuusi', 85, 0.8, 1.5], ['koivu', 60, 0.8, 1.3], ['kivi', 20, 0.5, 1.6], ['pensas', 45, 0.6, 1.1]], grass: ['#a9b25a', 9], step: 'ruoho', air: 'forest' },
  { id: 'savanni', name: 'Savanni', animals: ['seepra', 'kirahvi', 'norsu', 'leijona'], ground: ['#c3ab80', '#d6c194', '#c9b286'], hills: 1.4, pond: [-15, -20, 9], water: '#7d9a8c',
    sky: '#ffe0a8', zenith: '#6fb2e4', fog: [45, 190], sun: ['#ffdf9a', 2.9, [12, 17, -10]], hemi: ['#fff0d0', '#a07c42', 1.7], plants: [['akaasia', 20, 0.9, 1.5], ['kivi', 16, 0.6, 1.9], ['keko', 9, 0.8, 1.6], ['pensas', 22, 0.6, 1.1]], tint: { pensas: '#c9c070' }, grass: ['#e2c368', 14], step: 'ruoho', air: 'tuuli' },
  { id: 'sademetsa', name: 'Sademetsä', animals: ['tukaani', 'kaimaani', 'muurahaiskarhu', 'jaguaari'], ground: ['#7f7052', '#6f8a5c', '#7d835c'], hills: 2.6, pond: [0, -22, 11], water: '#5d7a4e',
    sky: '#bfe0c0', zenith: '#7cc0a0', fog: [16, 75], sun: ['#fff2b8', 2.2, [8, 20, 6]], hemi: ['#e6ffe0', '#3f5a30', 1.9], plants: [['jattipuu', 48, 0.8, 1.4], ['saniainen', 110, 0.7, 1.5], ['palmu', 24, 0.7, 1.2], ['kivi', 12, 0.5, 1.3]], grass: ['#5fa044', 11], step: 'ruoho', air: 'forest' },
  { id: 'aavikko', name: 'Aavikko', animals: ['kameli', 'gaselli', 'strutsi', 'fennekki'], ground: ['#dcbd92', '#eed7b0', '#e2c69c'], hills: 5, pond: [17, -15, 6], water: '#4fa6b0',
    sky: '#ffe6c0', zenith: '#4f9be0', fog: [50, 200], sun: ['#fff0c8', 3, [-10, 19, 8]], hemi: ['#fff4e0', '#c08a50', 1.6], plants: [['palmu', 12, 0.9, 1.4], ['kivi', 30, 0.7, 2.6], ['risu', 34, 0.6, 1.3]], grass: ['#c8b262', 8], step: 'hiekka', air: 'tuuli' },
  { id: 'riutta', name: 'Koralliriutta', animals: ['vuokkokala', 'kilpikonna', 'hai', 'rausku'], under: 11, ground: ['#b9b596', '#d2cba8', '#9fb09a'], hills: 2.6, water: '#8fe4f0',
    sky: '#2f9fc4', zenith: '#8fe8f4', fog: [8, 52], sun: ['#dffcff', 2.3, [3, 20, 4]], hemi: ['#c0f4ff', '#4f8a90', 2], plants: [['aivokoralli', 80, 0.5, 1.6], ['sarvikoralli', 120, 0.6, 1.6], ['viuhka', 80, 0.6, 1.6], ['putki', 60, 0.6, 1.4], ['kivi', 16, 0.8, 2.4]], grass: ['#3f9f72', 9], step: 'kupla', air: 'kuplat' },
  { id: 'etelamanner', name: 'Etelämanner', animals: ['pingviini', 'hylje', 'liitaja', 'valas'], sea: -20, ground: ['#b8d4e6', '#f4fbff', '#dcecf6'], hills: 1.8, water: '#2f6f94',
    sky: '#d6ecfa', zenith: '#5f9fdc', fog: [45, 190], sun: ['#fff4e0', 2.4, [-12, 12, 9]], hemi: ['#ffffff', '#a8c8dc', 1.7], plants: [['jaa', 34, 0.7, 2.4], ['kivi', 18, 0.5, 1.5], ['jaavuori', 9, 0.8, 1.8]], tint: { kivi: '#8a90a0' }, step: 'lumi', air: 'tuuli' },
];
