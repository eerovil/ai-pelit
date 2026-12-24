'use strict';
// Kirjastoapulainen: the rules, in plain numbers and without a picture. A round `g` is plain JSON,
// so it is saved as it is. Metres; x to the right, z toward the camera; angle 0 faces +z.
const STEP = 1 / 60, TAU = Math.PI * 2, ROOM_W = 14, ROOM_D = 20, BODY = 0.3, SPEED = 3.8, CARRY = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(R, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- The shelves, one for each kind of book ----
const GENRES = [
  { name: 'Eläimet', icon: '🐾', color: '#3f9a4a', titles: ['Siilin talviunet', 'Kettu ja sen pennut', 'Lehmien elämää', 'Pöllöt ja haukat', 'Koiran hoito-opas', 'Hevosten rodut', 'Suomen sammakot'] },
  { name: 'Sadut', icon: '🏰', color: '#e0609a', titles: ['Prinsessa ja lohikäärme', 'Olipa kerran peikko', 'Noidan taikasauva', 'Keijujen valtakunta', 'Lentävä taikamatto', 'Jättiläisen linna', 'Tontun kolme toivetta'] },
  { name: 'Avaruus', icon: '🚀', color: '#3566c9', titles: ['Matka Marsiin', 'Saturnuksen renkaat', 'Astronautin päiväkirja', 'Kuun kraatterit', 'Mustat aukot', 'Rakettien historia', 'Planeetat tutuiksi'] },
  { name: 'Ruoka', icon: '🍰', color: '#e88a2a', titles: ['Sata keittoa', 'Mummon pullat', 'Helppoja iltapaloja', 'Kakkuja juhliin', 'Suuri lettukirja', 'Perunaruokia', 'Pizzaa kotiuunissa'] },
  { name: 'Urheilu', icon: '⚽', color: '#d8423a', titles: ['Jalkapallon säännöt', 'Hiihtäjän harjoitukset', 'Jääkiekon tähdet', 'Uinnin alkeet', 'Pesäpallokesä', 'Luistelun taito', 'Ensimmäinen maraton'] },
  { name: 'Salapoliisit', icon: '🔍', color: '#7a4fc0', titles: ['Kadonnut timantti', 'Etsivä Virtasen juttu', 'Kuka vei kruunun?', 'Varas kiikarissa', 'Salapoliisin käsikirja', 'Kartanon arvoitus', 'Sormenjälki ikkunassa'] },
];
const SHELF_W = 4.4, SHELF_D = 0.7, SHELF_H = 1.5;
const SHELVES = GENRES.map((_, i) => ({ x: i % 2 ? 8.3 : 1.3, z: 6.6 + Math.floor(i / 2) * 3 }));

// ---- The alphabet: the writers' names, in the order of a Finnish library ----
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÅÄÖ';
const NAMES = ['Aalto', 'Berg', 'Eskola', 'Forsman', 'Granlund', 'Heikkilä', 'Isoaho', 'Järvinen', 'Kallio', 'Laine', 'Mäkinen', 'Niemi', 'Oksanen', 'Peltonen', 'Rantanen', 'Salo', 'Toivonen', 'Uusitalo', 'Virtanen', 'Ylinen', 'Åberg', 'Äijälä', 'Öhman'];
const SAME = [['Kallio', 'Karhu', 'Kettunen', 'Kivinen', 'Koivu', 'Kukkonen', 'Kylmänen', 'Käki', 'Köngäs'], ['Laine', 'Lehto', 'Lintunen', 'Louhi', 'Lumme', 'Lyytinen', 'Lähde', 'Löfgren'], ['Salo', 'Seppä', 'Sillanpää', 'Sorsa', 'Suominen', 'Syrjä', 'Särki', 'Söderholm']];
const abcKey = name => [...name.toUpperCase()].map(l => String.fromCharCode(65 + ABC.indexOf(l))).join('');
const byAbc = (a, b) => (abcKey(a) < abcKey(b) ? -1 : 1);

// ---- The week. am, pm: books; row: how many books stand in the row whose right gap the player
// picks (0: any place on the right shelf will do); letters: how much of the name the label shows;
// same: every name begins alike; plain: the card tells only the book's name ----
const DAYS = [
  { name: 'Maanantai', am: 3, pm: 3, row: 0, letters: 3, owner: 'aaro', icon: '🧦', what: 'sukka', gen: 'sukan', food: 'Makaronilaatikkoa', dish: '🍝', news: 'Vie kirjat oikeisiin hyllyihin.' },
  { name: 'Tiistai', am: 4, pm: 3, row: 3, letters: 1, owner: 'aino', icon: '👓', what: 'silmälasit', gen: 'silmälasit', food: 'Kalakeittoa', dish: '🍲', news: 'Uutta: kirjat aakkosjärjestykseen.' },
  { name: 'Keskiviikko', am: 4, pm: 4, row: 4, letters: 3, owner: 'elli', icon: '🧸', what: 'nalle', gen: 'nallen', food: 'Lihapullia', dish: '🧆', news: 'Kirjan selässä on nyt kolme kirjainta.' },
  { name: 'Torstai', am: 5, pm: 4, row: 4, letters: 3, plain: true, owner: 'leena', icon: '🔑', what: 'avaimet', gen: 'avaimet', food: 'Hernekeittoa ja pannukakkua', dish: '🥞', news: 'Uutta: päättele hylly kirjan nimestä.' },
  { name: 'Perjantai', am: 5, pm: 5, row: 4, letters: 3, plain: true, same: true, owner: 'vilho', icon: '🐹', what: 'hamsteri', gen: 'hamsterin', food: 'Pizzaa', dish: '🍕', news: 'Jokin on karannut kirjastoon!', runs: true },
];
const PEOPLE = {
  leena: { name: 'Johtaja Leena', at: [3.2, 15.3, 0], look: { skin: '#f0c8a0', hair: '#8a3b1e', top: '#7a3fa0', bottom: '#33304a', shoe: '#222222' }, size: 0.9 },
  olli: { name: 'Olli', at: [11.9, 15, 1.5], look: { skin: '#c98e62', hair: '#1f1712', top: '#2f8f86', bottom: '#5a4a3a', shoe: '#3a2a1a' }, size: 0.92 },
  aaro: { name: 'Aaro', at: [3.4, 18.5, 0.5], look: { skin: '#f3cfa8', hair: '#d9a441', top: '#f0b429', bottom: '#2f5aa8', shoe: '#c0392b' }, size: 0.66 },
  aino: { name: 'Aino-mummo', at: [11.9, 16.9, -1.2], look: { skin: '#f3d3b8', hair: '#dcdce2', top: '#c95f86', bottom: '#5d5470', shoe: '#4a3a3a' }, size: 0.82 },
  elli: { name: 'Elli', at: [9, 18.7, 0.8], look: { skin: '#a8714a', hair: '#2a1a12', top: '#58b56a', bottom: '#d8508c', shoe: '#ffffff' }, size: 0.6 },
  vilho: { name: 'Vilho', at: [7.6, 2.1, Math.PI], look: { skin: '#f0c8a0', hair: '#6b4a2b', top: '#4a78c8', bottom: '#3c3c44', shoe: '#222222' }, size: 0.72 },
};
const LOST = {
  aaro: ['Minun sukkani on hävinnyt! Varpaita palelee!', 'Sukka! Nyt varpaat lämpenevät. Kiitos!'],
  aino: ['Voi voi, silmälasini ovat hukassa. En näe lukea.', 'Siinähän ne! Nyt näen taas lukea. Kiitos, kultaseni!'],
  elli: ['Nalle on kadonnut. Se ei osaa vielä lukea opasteita!', 'Nalle! Se kertoi, että sillä oli jännää. Kiitos!'],
  leena: ['Nyt on noloa: olen hukannut kirjaston avaimet.', 'Avaimet! Pääsemme sittenkin kotiin. Kiitos!'],
  vilho: ['Hamsterini Pulla karkasi repusta! Se on nopea.', 'Pulla! Pysy nyt repussa. Kiitos avusta!'],
};
// Where a lost thing can be. box: [x0, z0, x1, z1]; clue: what Olli remembers.
const PLACES = [
  { id: 'sohva', name: 'Sohva', box: [13, 16.8, 13.8, 19], clue: 'Siinä paikassa on pehmeä istua.' },
  { id: 'teltta', name: 'Lukuteltta', box: [9.9, 17.9, 11.3, 19.3], clue: 'Siellä sisällä on hämärää ja mukava lukea.' },
  { id: 'kasvi', name: 'Viherkasvi', box: [5.3, 0.3, 6.1, 1.1], clue: 'Sen vieressä kasvaa jotain vihreää.' },
  { id: 'akvaario', name: 'Akvaario', box: [6.6, 0.25, 8.4, 0.95], clue: 'Kalat näkivät kaiken, mutta ne eivät puhu.' },
  { id: 'pallo', name: 'Karttapallo', box: [6.7, 9.6, 7.3, 10.2], clue: 'Siihen mahtuu koko maailma.' },
  { id: 'naulakko', name: 'Naulakko', box: [0.15, 17.2, 0.7, 19.2], clue: 'Siellä takit odottavat kotiinlähtöä.' },
  { id: 'tulostin', name: 'Tulostin', box: [12.7, 14.5, 13.7, 15.2], clue: 'Siitä tulee ulos paperia.' },
  { id: 'laatikot', name: 'Pahvilaatikot', box: [0.2, 14, 1.1, 15.3], clue: 'Uudet kirjat tulivat niissä.' },
  { id: 'jaakaappi', name: 'Jääkaappi', box: [0.2, 0.2, 1, 0.95], clue: 'Siellä on kylmä ja joku syö eväitä vieressä.' },
  { id: 'kori', name: 'Paperikori', box: [8.2, 3.5, 8.65, 3.95], clue: 'Sinne heitetään ryppyisiä papereita.' },
];
const CART = [6.5, 15, 7.5, 15.7], DOOR = [6.3, ROOM_D, 7.7, ROOM_D + 0.2];
const MEET = { table: [10.4, 1.6, 12.6, 2.7], chair: [11.5, 3.3, Math.PI] }, LUNCH = { table: [1.5, 1.7, 3.3, 2.7], chair: [2.4, 3.3, Math.PI] };
const WALLS = [[0, 4.4, 3.3, 4.55], [4.95, 0, 5.1, 4.55], [8.9, 0, 9.05, 4.55], [10.7, 4.4, ROOM_W, 4.55]];
const DESK = [1.6, 16, 4.8, 16.7];
const SOLID = [...SHELVES.map(s => [s.x, s.z, s.x + SHELF_W, s.z + SHELF_D]), ...PLACES.map(p => p.box), ...WALLS, CART, MEET.table, LUNCH.table, DESK, [1.2, 0.15, 3.2, 0.75]];
const boxDist = (x, z, b) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));

// ---- A day ----
// aamu: shelve, kokous: the meeting, etsi: search, vie: give it back, lounas, ip: shelve again,
// lahto: to the door, koti: the walk home, valmis.
const PHASES = ['aamu', 'kokous', 'etsi', 'vie', 'lounas', 'ip', 'lahto', 'koti', 'valmis'];
function newDay(day, seed) {
  const R = rng(seed), D = DAYS[day], books = [], titles = GENRES.map(q => shuffle(R, q.titles));
  for (const [part, n] of [['karry', D.am], ['tulee', D.pm]]) {
    const kinds = shuffle(R, GENRES.map((_, i) => i));
    for (let k = 0; k < n; k++) {
      const genre = kinds[k], pool = shuffle(R, D.same ? SAME[Math.floor(R() * SAME.length)] : NAMES).slice(0, D.row + 1).sort(byAbc);
      const own = Math.floor(R() * pool.length), author = pool[own];
      books.push({ genre, title: titles[genre].pop(), author, row: pool.filter(q => q !== author), at: part, missed: false });
    }
  }
  return { v: 1, day, seed, phase: 'aamu', x: 7, z: 18.4, a: Math.PI, vx: 0, vz: 0, t: 0, books, pick: 0, place: Math.floor(R() * PLACES.length), ran: false, tried: [], miss: 0, sit: null, way: 0, fx: [] };
}
const label = (g, name) => name.slice(0, DAYS[g.day].letters).toUpperCase();
const gapOf = b => b.row.filter(q => byAbc(q, b.author) < 0).length;
const held = g => g.books.filter(b => b.at === 'kasi');
const onCart = g => g.books.filter(b => b.at === 'karry');
const active = g => held(g)[g.pick] || null;
const starsFor = miss => (miss <= 1 ? 3 : miss <= 4 ? 2 : 1);
const shelving = g => g.phase === 'aamu' || g.phase === 'ip';
// Where a person is now: the ones the meeting needs sit round its table.
function personAt(g, id) {
  if (g.phase === 'kokous') {
    if (id === 'leena') return [11.5, 1.05, 0, true];
    if (id === 'olli') return [9.85, 2.15, Math.PI / 2, true];
    if (id === DAYS[g.day].owner) return [13.15, 2.15, -Math.PI / 2, true];
  }
  return [...PEOPLE[id].at, false];
}

// ---- What the button does here ----
function actionOf(g) {
  if (g.sit) return null;
  const { x, z } = g;
  if (shelving(g)) {
    const h = held(g);
    if (h.length < CARRY && onCart(g).length && boxDist(x, z, CART) < 1.1) return { k: 'ota', label: 'Ota kirjoja' };
    if (h.length) {
      let best = null, far = 1.25;
      SHELVES.forEach((s, i) => {
        const d = boxDist(x, z, [s.x, s.z, s.x + SHELF_W, s.z + SHELF_D]) * (z < s.z ? 1.6 : 1);   // the front of a shelf wins over the back of the next
        if (d < far) { far = d; best = i; }
      });
      if (best !== null) return { k: 'hylly', i: best, label: 'Hyllytä' };
    }
  }
  if (g.phase === 'kokous' && Math.hypot(x - MEET.chair[0], z - MEET.chair[1]) < 1.3) return { k: 'istu', label: 'Istu' };
  if (g.phase === 'lounas' && Math.hypot(x - LUNCH.chair[0], z - LUNCH.chair[1]) < 1.3) return { k: 'istu', label: 'Syömään' };
  if (g.phase === 'etsi') {
    let best = null, far = 1;
    PLACES.forEach((p, i) => { const d = boxDist(x, z, p.box); if (d < far && !g.tried.includes(i)) { far = d; best = i; } });
    if (best !== null) return { k: 'kurkista', i: best, label: 'Kurkista' };
  }
  if (g.phase === 'vie') { const [px, pz] = personAt(g, DAYS[g.day].owner); if (Math.hypot(x - px, z - pz) < 1.6) return { k: 'anna', label: 'Anna' }; }
  if (g.phase === 'lahto' && boxDist(x, z, DOOR) < 1.4) return { k: 'lahde', label: 'Kotiin' };
  return null;
}
function act(g) {
  const a = actionOf(g);
  if (!a) return null;
  if (a.k === 'ota') { for (const b of onCart(g).slice(0, CARRY - held(g).length)) b.at = 'kasi'; g.fx.push(['ota']); }
  if (a.k === 'hylly') {
    const b = active(g);
    if (b.genre !== a.i) { g.miss++; b.missed = true; g.fx.push(['vaara', b]); }
    else if (DAYS[g.day].row) g.fx.push(['rivi', b]);
    else put(g, b);
  }
  if (a.k === 'istu') { g.sit = g.phase; g.vx = g.vz = 0; g.fx.push([g.phase === 'kokous' ? 'puhe' : 'syo']); }
  if (a.k === 'kurkista') look_(g, a.i);
  if (a.k === 'anna') { g.phase = 'lounas'; g.fx.push(['kiitos']); }
  if (a.k === 'lahde') { g.phase = 'koti'; g.way = 0; g.fx.push(['ulos']); }
  return a;
}
// The gap the player picked in the row of the open shelf.
function placeAt(g, b, gap) {
  if (b.at !== 'kasi' || !shelving(g)) return false;
  if (gap === gapOf(b)) { put(g, b); return true; }
  g.miss++; b.missed = true; g.fx.push(['aakkoset', b]);
  return false;
}
function put(g, b) {
  b.at = 'hylly'; g.pick = clamp(g.pick, 0, Math.max(0, held(g).length - 1)); g.fx.push(['hyllyssa', b]);
  if (held(g).length || onCart(g).length) return;
  g.phase = g.phase === 'aamu' ? 'kokous' : 'lahto'; g.fx.push(['vaihe']);
}
function look_(g, i) {
  if (i !== g.place) {
    g.tried.push(i);
    const p = PLACES[g.place].box, d = Math.hypot((p[0] + p[2]) / 2 - g.x, (p[1] + p[3]) / 2 - g.z);
    g.fx.push(['tyhja', d < 5 ? 'Polttaa!' : d < 10 ? 'Lämpenee…' : 'Kylmää!']);
  } else if (DAYS[g.day].runs && !g.ran) {
    // The hamster runs once, to one of the three farthest places.
    const far = PLACES.map((p, k) => [boxDist(g.x, g.z, p.box), k]).sort((a, b) => b[0] - a[0]);
    g.ran = true; g.tried = [i]; g.place = far[g.seed % 3][1]; g.fx.push(['karkasi']);
  } else { g.phase = 'vie'; g.fx.push(['loytyi']); }
}
// The meeting or the lunch is over.
function getUp(g) {
  if (g.sit === 'kokous') g.phase = 'etsi';
  else if (g.sit === 'lounas') { g.phase = 'ip'; for (const b of g.books) if (b.at === 'tulee') b.at = 'karry'; }
  else return;
  const c = g.sit === 'kokous' ? MEET.chair : LUNCH.chair;
  g.sit = null; g.x = c[0]; g.z = c[1] + 0.4; g.fx.push(['vaihe']);
}

// ---- One step ----
const HOME = [[7, 23.4], [20, 23.4], [20, 21.6]];
function step(g, mx, mz) {
  g.t += STEP;
  if (g.sit || g.phase === 'valmis') return;
  if (g.phase === 'koti') {
    const [tx, tz] = HOME[g.way], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), v = 3.6;
    if (d < v * STEP) { g.x = tx; g.z = tz; if (++g.way >= HOME.length) { g.vx = g.vz = 0; g.phase = 'valmis'; g.fx.push(['valmis']); } return; }
    g.vx = dx / d * v; g.vz = dz / d * v; g.x += g.vx * STEP; g.z += g.vz * STEP; g.a = Math.atan2(dx, dz);
    return;
  }
  const k = 1 - Math.exp(-14 * STEP);
  g.vx += (mx * SPEED - g.vx) * k; g.vz += (mz * SPEED - g.vz) * k;
  if (Math.hypot(g.vx, g.vz) < 0.02) g.vx = g.vz = 0;
  if (Math.hypot(mx, mz) > 0.1) g.a = Math.atan2(mx, mz);
  g.x += g.vx * STEP; g.z += g.vz * STEP;
  for (let turn = 0; turn < 2; turn++) {
    for (const b of SOLID) push(g, b);
    for (const id in PEOPLE) { const [px, pz] = personAt(g, id), dx = g.x - px, dz = g.z - pz, d = Math.hypot(dx, dz), r = BODY + 0.28; if (d < r) { g.x = d ? px + dx / d * r : px + r; g.z = d ? pz + dz / d * r : pz; } }
    g.x = clamp(g.x, BODY, ROOM_W - BODY); g.z = clamp(g.z, BODY, ROOM_D - BODY);
  }
}
function push(g, b) {
  const nx = clamp(g.x, b[0], b[2]), nz = clamp(g.z, b[1], b[3]), dx = g.x - nx, dz = g.z - nz, d = Math.hypot(dx, dz);
  if (d >= BODY) return;
  if (d > 0) { g.x = nx + dx / d * BODY; g.z = nz + dz / d * BODY; return; }
  const out = [[g.x - b[0], -1, 0], [b[2] - g.x, 1, 0], [g.z - b[1], 0, -1], [b[3] - g.z, 0, 1]].sort((p, q) => p[0] - q[0])[0];
  if (out[1]) g.x = out[1] < 0 ? b[0] - BODY : b[2] + BODY; else g.z = out[2] < 0 ? b[1] - BODY : b[3] + BODY;
}

// ---- What the screen tells ----
// Where the arrow points, or null. The first book of the week shows its shelf, the rest are the game.
function target(g) {
  if (shelving(g)) {
    if (!held(g).length) return [7, 15.35];
    const first = g.day === 0 && g.phase === 'aamu' && !g.books.some(b => b.at === 'hylly') && active(g);
    if (first) { const s = SHELVES[first.genre]; return [s.x + SHELF_W / 2, s.z + SHELF_D]; }
  }
  if (g.phase === 'kokous') return MEET.chair.slice(0, 2);
  if (g.phase === 'lounas') return LUNCH.chair.slice(0, 2);
  if (g.phase === 'vie') return personAt(g, DAYS[g.day].owner).slice(0, 2);
  if (g.phase === 'lahto') return [7, ROOM_D - 0.3];
  return null;
}
function task(g) {
  const D = DAYS[g.day], who = PEOPLE[D.owner].name;
  if (shelving(g)) return held(g).length ? 'Vie kirja oikeaan hyllyyn' : 'Hae kirjoja kärrystä';
  return { kokous: 'Mene kokoukseen', etsi: 'Etsi: ' + D.what, vie: 'Vie löytö: ' + who, lounas: 'Mene lounaalle', lahto: 'Työt tehty, lähde kotiin', koti: 'Kotimatkalla', valmis: '' }[g.phase];
}
function clock(g) {
  const part = g.books.filter((_, i) => (i < DAYS[g.day].am) === (g.phase === 'aamu')), done = part.filter(b => b.at === 'hylly').length / part.length;
  const m = { aamu: 480 + 110 * done, kokous: 600, etsi: 630 + Math.min(9, g.tried.length) * 5, vie: 680, lounas: 690, ip: 735 + 205 * done, lahto: 960, koti: 970, valmis: 990 }[g.phase];
  return Math.floor(m / 60) + '.' + String(Math.floor(m / 5) * 5 % 60).padStart(2, '0');
}

// ---- Saving a day under way ----
const packGame = g => ({ ...g, fx: [], sit: null, vx: 0, vz: 0 });
function unpackGame(s) {
  const whole = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  try {
    if (!s || s.v !== 1 || !whole(s.day, DAYS.length) || !PHASES.includes(s.phase) || s.phase === 'valmis' || !whole(s.place, PLACES.length) || !whole(s.pick, CARRY) || !whole(s.way, HOME.length) || !whole(s.miss, 1e6)) return null;
    if (![s.x, s.z, s.a, s.t, s.seed].every(Number.isFinite) || !Array.isArray(s.tried) || !s.tried.every(i => whole(i, PLACES.length))) return null;
    const D = DAYS[s.day];
    if (!Array.isArray(s.books) || s.books.length !== D.am + D.pm) return null;
    for (const b of s.books) if (!whole(b.genre, GENRES.length) || typeof b.title !== 'string' || !['karry', 'tulee', 'kasi', 'hylly'].includes(b.at) || !Array.isArray(b.row) || b.row.length !== D.row || ![b.author, ...b.row].every(q => typeof q === 'string' && q)) return null;
    if (shelving(s) && !s.books.some(b => b.at === 'karry' || b.at === 'kasi')) return null;   // nothing left to do: no way on
    return { ...packGame(s), books: s.books.map(b => ({ ...b })), tried: s.tried.slice() };
  } catch (e) { return null; }
}
