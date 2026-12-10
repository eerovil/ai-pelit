'use strict';
// Raksa v1 (#691): the buildings, their stages and choices, and what a year of weather does to
// them. Plain numbers only, so tests can play it without 3D. The numbers are simplified for play;
// the order of the work and the causes of damage follow real Finnish building practice.

// Each stage: one or two groups of options (the choice) and a job done by hand (jobs.js).
// An option's `v` is what it is worth against the weather, `cost` is euros.
const STAGES = {
  maa: {
    title: 'Pohjatyöt', job: 'maa',
    fact: 'Märkä maa liikkuu pakkasessa ja kostuttaa talon. Sora päästää veden läpi, ja salaoja vie sen pois.',
    groups: {
      sora: { title: 'Soraa', options: [
        { name: '10 cm', cost: 60, v: 0.2, size: 0.1 },
        { name: '20 cm', cost: 110, v: 0.6, size: 0.2 },
        { name: '40 cm', cost: 190, v: 1.0, size: 0.4 },
      ] },
      oja: { title: 'Salaoja', options: [
        { name: 'Ei salaojaa', cost: 0, v: 0 },
        { name: 'Salaojaputki', cost: 80, v: 0.5 },
      ] },
    },
  },
  perustus: {
    title: 'Perustus', job: 'valu',
    fact: 'Pilarit kantavat koko painon. Routa yltää täällä talvella noin metrin syvyyteen ja nostaa sen, mikä jää jäätyvään maahan.',
    groups: {
      pilarit: { title: 'Pilareita', options: [
        { name: '4', cost: 80, v: 0.8, n: [2, 2] },
        { name: '6', cost: 120, v: 1.15, n: [3, 2] },
        { name: '9', cost: 180, v: 1.5, n: [3, 3] },
      ] },
      syvyys: { title: 'Syvyys', options: [
        { name: '30 cm', cost: 0, v: 0.25, size: 0.3 },
        { name: '70 cm', cost: 60, v: 0.65, size: 0.7 },
        { name: '120 cm', cost: 130, v: 1.05, size: 1.2 },
      ] },
    },
  },
  runko: {
    title: 'Runko', job: 'naulaus',
    fact: 'Suorakulmio painuu tuulessa vinoon, mutta kolmio ei. Siksi runko jäykistetään vinolaudoilla tai levyllä.',
    groups: {
      tolpat: { title: 'Tolppien väli', options: [
        { name: '120 cm', cost: 90, v: 0.85, size: 1.2 },
        { name: '60 cm', cost: 140, v: 1.0, size: 0.6 },
        { name: '40 cm', cost: 200, v: 1.1, size: 0.4 },
      ] },
      tuki: { title: 'Jäykistys', options: [
        { name: 'Ei mitään', cost: 0, v: 0.55 },
        { name: 'Vinolaudat', cost: 30, v: 1.15 },
        { name: 'Levytys', cost: 110, v: 1.45 },
      ] },
    },
  },
  ristikot: {
    title: 'Kattotuolit', job: 'nosturi',
    fact: 'Kuutiometri vanhaa lunta painaa yli 300 kiloa. Kattotuolit vievät painon seinille, ja väli ratkaisee, paljonko yksi kantaa.',
    groups: {
      vali: { title: 'Kattotuolien väli', options: [
        { name: '120 cm', cost: 120, v: 0.8, size: 1.2 },
        { name: '90 cm', cost: 160, v: 1.15, size: 0.9 },
        { name: '60 cm', cost: 230, v: 1.5, size: 0.6 },
      ] },
    },
  },
  katto: {
    title: 'Vesikatto', job: 'katto',
    fact: 'Huopa laitetaan vaakaan alhaalta ylös, jotta vesi valuu saumojen yli. Pelti tulee pystyyn räystäältä harjalle. Pellin alapinta hikoilee, ja aluskate ottaa pisarat kiinni.',
    groups: {
      kate: { title: 'Kate', options: [
        { name: 'Huopa', cost: 130, v: 0, kind: 'huopa' },
        { name: 'Pelti', cost: 200, v: 0.15, kind: 'pelti' },
      ] },
      alus: { title: 'Aluskate', options: [
        { name: 'Ei aluskatetta', cost: 0, v: 0 },
        { name: 'Aluskate ja tuuletusrako', cost: 60, v: 0.45 },
      ] },
    },
  },
  routa: {
    title: 'Routaeristys', job: 'routa',
    fact: 'Lämmin talo ei aina ehdi sulattaa maata anturan vierestä. Maahan haudatut eristelevyt pitävät pakkasen loitolla, mutta vain, jos niiden väliin ei jää rakoja.',
    groups: {
      paksuus: { title: 'Levyn paksuus', options: [
        { name: '5 cm', cost: 40, v: 0.4, size: 0.05 },
        { name: '10 cm', cost: 80, v: 0.7, size: 0.1 },
        { name: '15 cm', cost: 130, v: 0.95, size: 0.15 },
      ] },
      leveys: { title: 'Kaistan leveys', options: [
        { name: '80 cm', cost: 20, v: 0, size: 0.8, rows: 2 },
        { name: '120 cm', cost: 50, v: 0.25, size: 1.2, rows: 3 },
      ] },
    },
  },
  lattia: {
    title: 'Lattia', job: 'kerrokset',
    fact: 'Lattian alta puhaltaa kylmä. Tuulensuojalevy pitää tuulen poissa villasta, ja ilmansulkupaperi estää vedon huoneeseen.',
    layers: [
      { name: 'Tuulensuojalevy', short: 'levy', color: '#8d9a86', why: 'Alimmaksi tuulensuojalevy: se kannattaa villan ja pitää tuulen poissa.' },
      { name: 'Villa', short: 'villa', color: '#e9c65c', why: 'Nyt villa: levy on jo sen alla kannattamassa.' },
      { name: 'Ilmansulkupaperi', short: 'paperi', color: '#b58a5e', why: 'Villan päälle ilmansulkupaperi, ettei lattiasta vedä.' },
      { name: 'Lattialaudat', short: 'laudat', color: '#dcb57c', why: 'Laudat tulevat viimeisenä, kaiken päälle.' },
    ],
    groups: {
      eriste: { title: 'Villaa lattiassa', options: [
        { name: '10 cm', cost: 50, v: 0.8, size: 0.1 },
        { name: '15 cm', cost: 80, v: 1.12, size: 0.15 },
        { name: '20 cm', cost: 120, v: 1.4, size: 0.2 },
      ] },
    },
  },
  seina: {
    title: 'Seinäeristys', job: 'villa',
    fact: 'Villa lämmittää vain, kun ilma sen sisällä seisoo. Raosta lämpö karkaa, ja tuuli vie sen villan läpi, jos tuulensuoja puuttuu.',
    groups: {
      villa: { title: 'Villaa seinässä', options: [
        { name: '5 cm', cost: 40, v: 0.7, size: 0.05 },
        { name: '10 cm', cost: 80, v: 1.12, size: 0.1 },
        { name: '15 cm', cost: 130, v: 1.4, size: 0.15 },
      ] },
      tuuli: { title: 'Tuulensuoja', options: [
        { name: 'Ei mitään', cost: 0, v: 0.75 },
        { name: 'Tuulensuojalevy', cost: 60, v: 1 },
      ] },
    },
  },
  hoyry: {
    title: 'Höyrynsulku', job: 'teippi',
    fact: 'Sisäilman kosteus pyrkii seinään. Muovi lämpimällä puolella pysäyttää sen. Kylmällä puolella kosteus jää villaan ja tiivistyy vedeksi.',
    groups: {
      puoli: { title: 'Mihin muovi tulee', options: [
        { name: 'Ei muovia', cost: 0, v: 0.6, kind: 'ei' },
        { name: 'Villan ulko\u00adpuolelle', cost: 40, v: 0.5, kind: 'ulko' },
        { name: 'Villan sisä\u00adpuolelle', cost: 40, v: 1.35, kind: 'sisa' },
      ] },
    },
  },
  ylapohja: {
    title: 'Yläpohja', job: 'puhallus',
    fact: 'Lämmin ilma nousee ylös. Siksi yläpohjaan tulee villaa enemmän kuin seiniin, ja sen pitää olla tasainen: ohut kohta vuotaa lämpöä.',
    groups: {
      villa: { title: 'Puhallusvillaa', options: [
        { name: '20 cm', cost: 40, v: 0.7, size: 0.2 },
        { name: '35 cm', cost: 80, v: 1.12, size: 0.35 },
        { name: '50 cm', cost: 120, v: 1.4, size: 0.5 },
      ] },
    },
  },
  ulkovuori: {
    title: 'Ulkoverhous', job: 'laudat',
    fact: 'Sade pääsee aina vähän lautojen taakse. Rimojen tekemä tuuletusrako päästää ilman kulkemaan, ja seinä kuivuu.',
    groups: {
      rako: { title: 'Tuuletusrako', options: [
        { name: 'Laudat suoraan kiinni', cost: 0, v: 0.6 },
        { name: 'Rimat ja rako', cost: 50, v: 1.3 },
      ] },
      vari: { title: 'Väri', options: [
        { name: 'Punainen', cost: 90, v: 0, color: '#a5382c' },
        { name: 'Keltainen', cost: 90, v: 0, color: '#e3b23c' },
        { name: 'Sininen', cost: 90, v: 0, color: '#5d86a6' },
      ] },
    },
  },
};

// What the bigger buildings do their own way.
const MOKKI = {
  perustus: { ...STAGES.perustus,
    fact: 'Pilarit riittävät kevyelle mökille, kun niitä on tarpeeksi. Antura on yhtenäinen betonijalka koko seinän alla. Routa yltää täällä noin metrin syvyyteen.',
    groups: {
      pilarit: { title: 'Perustus', options: [
        { name: '6 pilaria', cost: 120, v: 0.85, n: [3, 2] },
        { name: '9 pilaria', cost: 180, v: 1.15, n: [3, 3] },
        { name: 'Antura', cost: 260, v: 1.5, size: 0.4, bars: 2 },
      ] },
      syvyys: STAGES.perustus.groups.syvyys,
    } },
};
const TALO = {
  perustus: { title: 'Perustus', job: 'antura',
    fact: 'Antura jakaa talon painon maalle. Betoni kestää puristusta mutta ei vetoa: teräkset pitävät sen koossa, kun maa elää.',
    groups: {
      antura: { title: 'Anturan leveys', options: [
        { name: '40 cm', cost: 130, v: 0.8, size: 0.4 },
        { name: '60 cm', cost: 180, v: 1.0, size: 0.6 },
        { name: '80 cm', cost: 240, v: 1.2, size: 0.8 },
      ] },
      teras: { title: 'Raudoitus', options: [
        { name: 'Ei terästä', cost: 0, v: 0.6, bars: 0 },
        { name: '2 tankoa', cost: 40, v: 1.1, bars: 2 },
        { name: '4 tankoa', cost: 70, v: 1.3, bars: 4 },
      ] },
    } },
  lattia: { title: 'Maanvarainen laatta', job: 'kerrokset',
    fact: 'Laatta valetaan eristelevyjen päälle. Levyt pitävät kylmän ja maan kosteuden alhaalla, ja teräsverkko hillitsee betonin halkeilua.',
    layers: [
      { name: 'Eristelevyt', short: 'eriste', color: '#e9eef2', why: 'Ensin eristelevyt soran päälle: kylmä ja kosteus jäävät alle.' },
      { name: 'Teräsverkko', short: 'verkko', color: '#8c5a3c', why: 'Teräsverkko eristeen päälle, ennen betonia.' },
      { name: 'Betoni', short: 'betoni', color: '#b9b9b4', why: 'Betoni valetaan verkon päälle, jotta teräs jää sen sisään.' },
      { name: 'Lattialaatat', short: 'laatat', color: '#d9c7ad', why: 'Laatat tulevat viimeisenä, kovettuneen betonin päälle.' },
    ],
    groups: {
      eriste: { title: 'Eristettä laatan alla', options: [
        { name: '10 cm', cost: 50, v: 0.75, size: 0.1 },
        { name: '20 cm', cost: 90, v: 1.12, size: 0.2 },
        { name: '30 cm', cost: 140, v: 1.4, size: 0.3 },
      ] },
    } },
  seina: { ...STAGES.seina, groups: {
    villa: { title: 'Villaa seinässä', options: [
      { name: '10 cm', cost: 60, v: 0.75, size: 0.1 },
      { name: '20 cm', cost: 110, v: 1.12, size: 0.2 },
      { name: '30 cm', cost: 170, v: 1.4, size: 0.3 },
    ] },
    tuuli: STAGES.seina.groups.tuuli,
  } },
};

// w along x (the ridge's way), d along z, h the walls' height, rise the ridge above the walls,
// m the dug margin round it. `price` turns the list prices into this size of building's; `warm`
// is a building people live in: it has windows, wool and the warmth star.
const BUILDINGS = {
  varasto: { title: 'Pihavarasto', w: 3.6, d: 2.4, h: 2.0, rise: 0.8, eave: 0.3, m: 0.5, price: 1, budget: 1000,
    stages: ['maa', 'perustus', 'runko', 'ristikot', 'katto'] },
  mokki: { title: 'Kesämökki', w: 5.2, d: 3.8, h: 2.2, rise: 1.3, eave: 0.4, m: 0.6, price: 10, budget: 15000, warm: true, own: MOKKI,
    stages: ['maa', 'perustus', 'lattia', 'runko', 'ristikot', 'katto', 'seina', 'ulkovuori'] },
  talo: { title: 'Omakotitalo', w: 7.2, d: 5.2, h: 2.4, rise: 1.7, eave: 0.5, m: 1.2, price: 60, budget: 108000, warm: true, own: TALO,
    stages: ['maa', 'perustus', 'routa', 'lattia', 'runko', 'ristikot', 'katto', 'seina', 'hoyry', 'ylapohja', 'ulkovuori'] },
};
// A stage as this building does it, and what an option costs here.
const stageDef = (def, id) => (def.own && def.own[id]) || STAGES[id];
const optionOf = (def, id, pick, group) => stageDef(def, id).groups[group].options[pick[group]];
const priceOf = (def, option) => option.cost * def.price;

const Q_FIX = 60;        // redoing a stage's hand work, and the least any repair costs (times the price)
const Q_FIXED = 0.9;     // how well the repair crew does it
const UPGRADE = 1.5;     // an upgrade after the fact costs this much more than its difference
const NEAT = 0.75;       // the mean hand work that earns the third star

function newBuild(id) {
  return { id, money: BUILDINGS[id].budget, at: 0, stages: {} };
}
function copyBuild(b) { return JSON.parse(JSON.stringify(b)); }

// The picked option of a group; before its stage is done, null.
function picked(b, stage, group) {
  const s = b.stages[stage];
  return s ? optionOf(BUILDINGS[b.id], stage, s.pick, group) || null : null;
}
function pickCost(def, stage, pick) {
  let sum = 0;
  for (const g in stageDef(def, stage).groups) sum += priceOf(def, optionOf(def, stage, pick, g));
  return sum;
}
function cheapest(def, stage) {
  let sum = 0;
  for (const g in stageDef(def, stage).groups) sum += Math.min(...stageDef(def, stage).groups[g].options.map(o => priceOf(def, o)));
  return sum;
}
// What may be spent on the stage in hand: the money less the cheapest way through the rest, so a
// building can always be finished.
function spendable(b) {
  const list = BUILDINGS[b.id].stages;
  let rest = 0;
  for (let i = b.at + 1; i < list.length; i++) rest += cheapest(BUILDINGS[b.id], list[i]);
  return b.money - rest;
}
function payStage(b, pick) {
  const stage = BUILDINGS[b.id].stages[b.at], cost = pickCost(BUILDINGS[b.id], stage, pick);
  if (cost > spendable(b)) return false;
  b.money -= cost;
  b.stages[stage] = { pick: { ...pick }, q: null };
  return true;
}
// The hand work is done: q is 0..1 (`own` keeps it: bought repairs never earn the third star), info is what the weather needs to know (the roof's leaks...).
function finishStage(b, q, info) {
  const stage = BUILDINGS[b.id].stages[b.at];
  b.stages[stage].q = b.stages[stage].own = Math.max(0, Math.min(1, q));
  if (info) b.stages[stage].info = info;
  b.at++;
}

// --- The weather ---------------------------------------------------------------------------------
// The same year every time: the result depends on the building, never on luck.
const YEAR = [
  { id: 'sade', title: 'Syyssateet', time: 6 },
  { id: 'myrsky', title: 'Syysmyrsky', time: 5 },
  { id: 'pakkanen', title: 'Kova pakkanen', time: 6 },
  { id: 'lumi', title: 'Lumitalvi', time: 7 },
  { id: 'kevat', title: 'Kevään sulamisvedet', time: 5 },
];
const YEAR_TIME = YEAR.reduce((a, p) => a + p.time, 0);

// How much water the roofing lets through: the leaks the water test showed, not how neatly it was laid.
const roofLeak = b => ((b.stages.katto.info || {}).leaks || []).reduce((a, l) => a + l.bad, 0);
// How well the building stands up to each thing: 1 or more holds. Only what this building has.
function strengths(b) {
  const def = BUILDINGS[b.id], has = id => def.stages.includes(id), v = (s, g) => picked(b, s, g).v, q = s => b.stages[s].q;
  const ground = v('maa', 'sora') * 0.35 + v('maa', 'oja') * 0.3;
  const out = {
    vuoto: roofLeak(b) ? 1 + v('katto', 'alus') - roofLeak(b) : 2,
    hiki: picked(b, 'katto', 'kate').kind === 'pelti' && !b.stages.katto.pick.alus ? 0.6 : 2,
    tuuli: v('runko', 'tolpat') * v('runko', 'tuki') * (0.7 + 0.3 * q('runko')),
    vino: q('perustus') / 0.45,
    lumi: v('ristikot', 'vali') * (0.75 + 0.25 * q('ristikot')),
    kosteus: (v('maa', 'sora') + v('maa', 'oja')) / 0.7,
  };
  if (has('routa')) out.routaeriste = (v('routa', 'paksuus') + v('routa', 'leveys')) * (0.6 + 0.4 * q('routa')) + ground;
  else out.routa = v('perustus', 'syvyys') + ground;
  if (def.own === TALO) out.halkeama = v('perustus', 'antura') * v('perustus', 'teras') * (0.7 + 0.3 * q('maa'));
  else out.vajoaa = v('perustus', 'pilarit') * (0.7 + 0.3 * q('maa'));
  if (has('lattia')) out.lattia = v('lattia', 'eriste') * (0.7 + 0.3 * q('lattia'));
  if (has('seina')) out.seina = v('seina', 'villa') * v('seina', 'tuuli') * (0.6 + 0.4 * q('seina'));
  if (has('hoyry')) out.home = v('hoyry', 'puoli') * (0.55 + 0.45 * q('hoyry'));
  if (has('ylapohja')) out.ylapohja = v('ylapohja', 'villa') * (0.6 + 0.4 * q('ylapohja'));
  if (has('ulkovuori')) out.laho = v('ulkovuori', 'rako') * (0.75 + 0.25 * q('ulkovuori'));
  return out;
}
// Each thing that can go wrong: when, which star it costs, why, and what mends it.
const FAULTS = {
  vuoto: { phase: 'sade', star: 'kuiva', stage: 'katto', hand: true, upgrade: ['alus'],
    title: 'Katto vuotaa', why: 'Vesi pääsi katteen saumoista sisään.' },
  hiki: { phase: 'pakkanen', star: 'kuiva', stage: 'katto', upgrade: ['alus'],
    title: 'Pelti hikoilee', why: 'Kostea ilma tiivistyi kylmän pellin alapintaan ja tippui sisään. Aluskate olisi ottanut pisarat kiinni.' },
  tuuli: { phase: 'myrsky', star: 'luja', stage: 'runko', hand: true, upgrade: ['tuki', 'tolpat'],
    title: 'Runko kallistui', why: 'Tuuli työnsi seinät vinoon, koska runko ei ollut tarpeeksi jäykkä.' },
  routa: { phase: 'pakkanen', star: 'luja', stage: 'perustus', upgrade: ['syvyys'],
    title: 'Routa nosti nurkkaa', why: 'Maa perustuksen alla jäätyi ja laajeni. Perustuksen pitää yltää roudan alle, tai maan pitää olla kuivaa soraa.' },
  vajoaa: { phase: 'kevat', star: 'luja', stage: 'perustus', upgrade: ['pilarit'],
    title: 'Nurkka vajosi', why: 'Liian paljon painoa liian harvalla pilarilla, ja pehmeä maa antoi periksi.' },
  vino: { phase: 'lumi', star: 'luja', stage: 'perustus', hand: true, upgrade: [],
    title: 'Ovi jumittaa', why: 'Perustuksen yläpinta jäi epätasaiseksi, joten runko vääntyi.' },
  lumi: { phase: 'lumi', star: 'luja', stage: 'ristikot', hand: true, upgrade: ['vali'],
    title: 'Katto notkahti', why: 'Lumi painoi enemmän kuin kattotuolit jaksoivat kantaa.' },
  kosteus: { phase: 'kevat', star: 'kuiva', stage: 'maa', upgrade: ['oja', 'sora'],
    title: 'Alapohja kostui', why: 'Sulamisvesi jäi seisomaan rakennuksen alle, koska se ei päässyt pois.' },
  laho: { phase: 'sade', star: 'kuiva', stage: 'ulkovuori', hand: true, upgrade: ['rako'],
    title: 'Seinä ei kuivu', why: 'Sadevesi jäi lautojen taakse. Tuuletusraossa ilma olisi kuivannut sen.' },
  routaeriste: { phase: 'pakkanen', star: 'luja', stage: 'routa', hand: true, upgrade: ['paksuus', 'leveys'],
    title: 'Routa nosti nurkkaa', why: 'Pakkanen pääsi anturan alle, ja maa laajeni. Eristelevyjen pitää olla riittävän paksut ja tiiviisti vierekkäin.' },
  lattia: { phase: 'pakkanen', star: 'lammin', stage: 'lattia', hand: true, upgrade: ['eriste'],
    title: 'Lattia on jääkylmä', why: 'Lämpö karkasi lattian läpi, koska eristettä oli liian vähän tai kerrokset jäivät vajaiksi.' },
  seina: { phase: 'pakkanen', star: 'lammin', stage: 'seina', hand: true, upgrade: ['tuuli', 'villa'],
    title: 'Seinistä vetää', why: 'Villaa oli liian vähän, siihen jäi rakoja tai tuuli puhalsi sen läpi.' },
  ylapohja: { phase: 'lumi', star: 'lammin', stage: 'ylapohja', hand: true, upgrade: ['villa'],
    title: 'Lämpö karkaa katosta', why: 'Lumi suli katolla ja jäätyi räystäälle puikoiksi: yläpohjassa on liian vähän villaa tai ohuita kohtia.' },
  halkeama: { phase: 'kevat', star: 'luja', stage: 'perustus', upgrade: ['teras', 'antura'],
    title: 'Perustus halkesi', why: 'Maa painui toisesta päästä, ja antura murtui. Teräkset ja leveämpi antura olisivat pitäneet sen koossa.' },
  home: { phase: 'kevat', star: 'kuiva', stage: 'hoyry', hand: true, upgrade: ['puoli'],
    title: 'Seinään tuli hometta', why: 'Sisäilman kosteus pääsi villaan ja tiivistyi siellä. Muovin paikka on villan lämpimällä puolella, saumat teipattuina.' },
};
// What the year does: the faults, in the order they happen. sev is 0..1, how bad it looks.
function runYear(b) {
  const s = strengths(b), out = [];
  for (const p of YEAR) for (const id in FAULTS) {
    if (FAULTS[id].phase === p.id && s[id] != null && s[id] < 1) out.push({ id, sev: Math.max(0.25, Math.min(1, (1 - s[id]) * 2)) });
  }
  return out;
}
function neatness(b) {
  const list = BUILDINGS[b.id].stages;
  return list.reduce((a, s) => a + b.stages[s].own, 0) / list.length;
}
// The shed is judged on strength, dryness and neat work; a home on warmth instead of neatness.
function starsOf(b) {
  const f = runYear(b), ok = star => !f.some(x => FAULTS[x.id].star === star);
  return BUILDINGS[b.id].warm ? { luja: ok('luja'), lammin: ok('lammin'), kuiva: ok('kuiva') } : { luja: ok('luja'), kuiva: ok('kuiva'), siisti: neatness(b) >= NEAT };
}
const starCount = st => Object.values(st).filter(Boolean).length;

// The cheapest set of changes that mends a fault: the hand work done again, better parts, or both.
// Every way is tried. { cost, text, after, holds } with the building as it would be.
function repairOf(b, id) {
  const f = FAULTS[id], def = BUILDINGS[b.id], st = stageDef(def, f.stage), had = b.stages[f.stage];
  const parts = f.upgrade.reduce((all, g) => all.flatMap(way => st.groups[g].options.slice(had.pick[g]).map((o, i) => ({ ...way, [g]: had.pick[g] + i }))), [{}]);
  let best = null;
  for (const again of f.hand && (had.q < Q_FIXED || id === 'vuoto') ? [false, true] : [false]) for (const way of parts) {
    const after = copyBuild(b), s = after.stages[f.stage], did = again ? ['työ uusiksi'] : [];
    let cost = again ? Q_FIX * def.price : 0;
    if (again) s.q = Math.max(had.q, Q_FIXED);
    for (const g of f.upgrade) if (way[g] !== had.pick[g]) {
      const opts = st.groups[g].options; s.pick[g] = way[g];
      cost += Math.max(Q_FIX, Math.round((opts[way[g]].cost - opts[had.pick[g]].cost) * UPGRADE / 10) * 10) * def.price;
      did.push(st.groups[g].title.toLowerCase() + ': ' + opts[way[g]].name.toLowerCase());
    }
    // New work and new parts stand where they should; on the roof only new work does.
    if (again || f.stage !== 'katto') { const info = goodInfo(after, f.stage); if (info) s.info = info; }
    const holds = strengths(after)[id] >= 1;
    if (best && (best.holds && !holds || best.holds === holds && best.cost <= cost)) continue;
    best = { cost, text: did.join(', '), after, holds };
  }
  return best;
}
function repair(b, id) {
  const r = repairOf(b, id);
  if (!r.holds || r.cost > b.money) return false;
  b.stages = r.after.stages;
  b.money -= r.cost;
  return true;
}
