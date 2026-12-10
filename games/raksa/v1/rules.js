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
};

// w along x (the ridge's way), d along z, h the walls' height, rise the ridge above the walls.
const BUILDINGS = {
  varasto: { title: 'Pihavarasto', w: 3.6, d: 2.4, h: 2.0, rise: 0.8, eave: 0.3, budget: 1000,
    stages: ['maa', 'perustus', 'runko', 'ristikot', 'katto'] },
};

const Q_FIX = 60;        // redoing a stage's hand work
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
  return s ? STAGES[stage].groups[group].options[s.pick[group]] : null;
}
function pickCost(stage, pick) {
  let sum = 0;
  for (const g in STAGES[stage].groups) sum += STAGES[stage].groups[g].options[pick[g]].cost;
  return sum;
}
function cheapest(stage) {
  let sum = 0;
  for (const g in STAGES[stage].groups) sum += Math.min(...STAGES[stage].groups[g].options.map(o => o.cost));
  return sum;
}
// What may be spent on the stage in hand: the money less the cheapest way through the rest, so a
// building can always be finished.
function spendable(b) {
  const list = BUILDINGS[b.id].stages;
  let rest = 0;
  for (let i = b.at + 1; i < list.length; i++) rest += cheapest(list[i]);
  return b.money - rest;
}
function payStage(b, pick) {
  const stage = BUILDINGS[b.id].stages[b.at], cost = pickCost(stage, pick);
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

// How well the building stands up to each thing: 1 or more holds.
function strengths(b) {
  const v = (s, g) => picked(b, s, g).v, q = s => b.stages[s].q;
  const soil = picked(b, 'maa', 'sora').v, drain = v('maa', 'oja');
  const roof = b.stages.katto, metal = picked(b, 'katto', 'kate').kind === 'pelti';
  return {
    vuoto: 1 + 0.15 - Math.max(0, (1 - q('katto')) * 1.2 - v('katto', 'alus')),
    hiki: metal && !roof.pick.alus ? 0.6 : 2,
    tuuli: v('runko', 'tolpat') * v('runko', 'tuki') * (0.7 + 0.3 * q('runko')),
    routa: v('perustus', 'syvyys') + soil * 0.35 + drain * 0.3,
    vajoaa: v('perustus', 'pilarit') * (0.7 + 0.3 * q('maa')),
    vino: q('perustus') / 0.45,
    lumi: v('ristikot', 'vali') * (0.75 + 0.25 * q('ristikot')),
    kosteus: (soil + drain) / 0.7,
  };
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
    title: 'Routa nosti nurkkaa', why: 'Maa pilarin alla jäätyi ja laajeni. Pilarin pitää yltää roudan alle, tai maan pitää olla kuivaa soraa.' },
  vajoaa: { phase: 'kevat', star: 'luja', stage: 'perustus', upgrade: ['pilarit'],
    title: 'Nurkka vajosi', why: 'Liian paljon painoa liian harvalla pilarilla, ja pehmeä maa antoi periksi.' },
  vino: { phase: 'lumi', star: 'luja', stage: 'perustus', hand: true, upgrade: [],
    title: 'Ovi jumittaa', why: 'Pilarit jäivät eri korkeuksille, joten runko vääntyi.' },
  lumi: { phase: 'lumi', star: 'luja', stage: 'ristikot', hand: true, upgrade: ['vali'],
    title: 'Katto notkahti', why: 'Lumi painoi enemmän kuin kattotuolit jaksoivat kantaa.' },
  kosteus: { phase: 'kevat', star: 'kuiva', stage: 'maa', upgrade: ['oja', 'sora'],
    title: 'Alapohja kostui', why: 'Sulamisvesi jäi seisomaan rakennuksen alle, koska se ei päässyt pois.' },
};
// What the year does: the faults, in the order they happen. sev is 0..1, how bad it looks.
function runYear(b) {
  const s = strengths(b), out = [];
  for (const p of YEAR) for (const id in FAULTS) {
    if (FAULTS[id].phase === p.id && s[id] < 1) out.push({ id, sev: Math.max(0.25, Math.min(1, (1 - s[id]) * 2)) });
  }
  return out;
}
function neatness(b) {
  const list = BUILDINGS[b.id].stages;
  return list.reduce((a, s) => a + b.stages[s].own, 0) / list.length;
}
function starsOf(b) {
  const f = runYear(b);
  return { luja: !f.some(x => FAULTS[x.id].star === 'luja'), kuiva: !f.some(x => FAULTS[x.id].star === 'kuiva'),
    siisti: neatness(b) >= NEAT };
}
const starCount = st => Object.values(st).filter(Boolean).length;

// The cheapest set of changes that mends a fault: first the hand work when it was poor, then
// better parts, until it holds. { cost, text, after } with the building as it would be.
function repairOf(b, id) {
  const f = FAULTS[id], after = copyBuild(b), s = after.stages[f.stage], did = [];
  let cost = 0;
  const holds = () => strengths(after)[id] >= 1;
  // `hand`: this fault comes from the stage's own hand work too.
  if (f.hand && s.q < Q_FIXED && !holds()) {
    const was = s.q; s.q = Q_FIXED;
    if (holds() || was < 0.6) { cost += Q_FIX; did.push('työ uusiksi'); if (f.stage === 'katto') s.info = goodInfo(after, 'katto'); } else s.q = was;
  }
  for (const g of f.upgrade) {
    const opts = STAGES[f.stage].groups[g].options;
    const from = s.pick[g];
    while (!holds() && s.pick[g] < opts.length - 1) s.pick[g]++;
    if (s.pick[g] !== from) {
      cost += Math.round((opts[s.pick[g]].cost - opts[from].cost) * UPGRADE / 10) * 10;
      did.push(STAGES[f.stage].groups[g].title.toLowerCase() + ': ' + opts[s.pick[g]].name.toLowerCase());
    }
  }
  if (f.stage !== 'katto') { const i = goodInfo(after, f.stage); if (i) s.info = i; }   // new parts stand where they should
  return { cost, text: did.join(', '), after, holds: holds() };
}
function repair(b, id) {
  const r = repairOf(b, id);
  if (!r.holds || r.cost > b.money) return false;
  b.stages = r.after.stages;
  b.money -= r.cost;
  return true;
}
