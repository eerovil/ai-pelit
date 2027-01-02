// Taksikuski v2: the six shifts. Each has its own town (see makeTown) and brings one new rule, told
// on a card with its sign. goal: euros that open the next shift. All the difficulty is in this file.
'use strict';

const SHIFTS = [
  { name: 'Liikennevalot', sign: ['nopeus', '40'], text: 'Pysähdy punaisiin ja pidä nopeus rajoituksen alla.', time: 180, goal: 25, cars: 7,
    plan: { cols: 3, rows: 3, lights: 'kaikki' } },
  { name: 'Suojatiet', sign: ['suojatie'], text: 'Lähesty suojatietä niin, että voit pysähtyä. Anna tietä sille, joka ylittää tai aikoo ylittää.', time: 210, goal: 30, cars: 8,
    plan: { cols: 4, rows: 3, lights: 'kaikki', zebras: ['0,1,1', '1,0,2', '2,1,1', '1,2,1', '3,0,2', '0,1,2', '2,0,1'] } },
  { name: 'Oikealta tuleva', sign: null, text: 'Risteyksessä ilman merkkejä oikealta tuleva menee ensin. Kun käännyt vasemmalle, väistä myös vastaantulijaa.', time: 240, goal: 40, cars: 12,
    plan: { cols: 4, rows: 4, missing: ['1,0,2', '2,2,1'], zebras: ['0,1,1', '2,1,2', '1,3,1'] } },
  { name: 'Kolmio ja STOP', sign: ['karki'], text: 'Kolmion takaa väistät kaikkia risteäviä. STOP-merkille pysähdytään aina. Keltainen vinoneliö: sinulla on etuajo-oikeus.', time: 270, goal: 40, cars: 13,
    plan: { cols: 4, rows: 4, missing: ['0,2,1'], main: { rows: [1], cols: [2] }, lights: ['2,1'], stops: ['1,1', '2,2'], zebras: ['1,1,1', '0,0,2', '2,2,1'] } },
  { name: 'Yksisuuntaiset', sign: ['kielletty'], text: 'Tämän merkin taakse ei saa ajaa. Koulun luona rajoitus on 30.', time: 270, goal: 45, cars: 14,
    plan: { cols: 5, rows: 4, main: { rows: [1], cols: [] }, lights: ['2,1'], stops: ['3,1'], oneway: { '1,0,2': 1, '1,1,2': 1, '1,2,2': 1, '3,0,2': -1, '3,1,2': -1, '3,2,2': -1 }, slow: ['1,2,1', '2,2,1'], zebras: ['1,2,1', '2,2,1', '0,1,1', '2,0,2'] } },
  { name: 'Ruuhka', sign: ['lapsia'], text: 'Kaikki säännöt, paljon autoja ja väkeä. Paras vuoro jää listalle.', time: 300, goal: 50, cars: 20,
    plan: { cols: 5, rows: 5, missing: ['0,1,1', '3,3,2'], main: { rows: [2], cols: [2] }, lights: ['2,2', '1,1', '3,1'], stops: ['1,2', '2,3'], oneway: { '1,2,2': 1, '1,3,2': 1, '3,1,1': -1 }, slow: ['0,3,1', '1,3,1', '2,3,1'], zebras: ['0,3,1', '2,3,1', '1,2,1', '2,0,2', '3,1,2', '1,1,1', '0,0,2', '4,2,2'] } },
];

// Passengers: what they say when they get in, how much hard braking and bends bother them, how soon
// they get restless, and how big a tip they can give.
const KINDS = [
  { says: ['Päivää! Ajellaan rauhassa.', 'Terve! Kivaa, kun pääsi kyytiin.', 'Hei! Ei tässä kiire ole.'], tender: 1, hurry: 1, tip: 1 },
  { says: ['Juna lähtee kohta, äkkiä mutta sakoitta!', 'Olen myöhässä palaverista!'], tender: 0.6, hurry: 0.72, tip: 1.6, mark: 'kiire' },
  { says: ['Varovasti, sylissä on täytekakku!', 'Aja pehmeästi, kananmunia kyydissä!'], tender: 2, hurry: 1.5, tip: 1.6, mark: 'pehmeästi' },
];
const NAMES = ['Aino', 'Veikko', 'Leena', 'Onni', 'Helmi', 'Tauno', 'Sanna', 'Eetu', 'Kerttu', 'Jussi', 'Maija', 'Pentti'];
