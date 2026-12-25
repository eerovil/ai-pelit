'use strict';
const R = AiPelitRooms, S = AiPelitAanet, el = id => document.getElementById(id);
// The room's own colours in its order, a shade darker under white text.
const COLORS = ['#dc4d42','#2f7fd6','#2b7d42','#c98a00','#9a5cc6','#d8569b','#12908e','#7a5a3a'];
const DOWN = 135;       // how far below its spot a hidden critter is, % of its height (the crown too)
const BEST = 'ai-pelit:myyrajahti:paras';
S.load(['osuma','boing','onnistui','virhe','ruoho','pop','kello','valinta','voitto']);
window.AiPelitTausta?.select(['../musiikki-7/loikka', .65], {});
const cue = (name, vol, rate = 1) => S.play(name, {vol, rate});

let best = 0;
try { best = Number(localStorage.getItem(BEST)) || 0; } catch {}

// The round on this phone, or null: {online, round, players, me, garden, clock, score, ref (the
// host's or the lone player's referee), down {n: when it was hit here}, taken {n: player id}}.
let G = null, room = null, over = false, last = 0, frameId = 0;
const holes = [];

for (let i = 0; i < HOLES; i++) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  cell.innerHTML = '<div class="hole"><div class="mask"><div class="critter"></div></div><b>ÄLÄ LYÖ!</b></div>';
  el('field').append(cell);
  holes.push({cell, box: cell.firstChild, critter: cell.querySelector('.critter'), shown: null, y: null, dizzy: false});
}
el('hammer').innerHTML = HAMMER;
el('guide').innerHTML = [['mole','+10','Myyrä'],['gold','+30','Kultamyyrä'],['hedgehog','−20','ÄLÄ LYÖ!']]
  .map(([k, p, t]) => `<div>${ART[k]}${p}<small>${t}</small></div>`).join('');

function layout() {
  const c = holes[0].cell.getBoundingClientRect();
  if (c.width) document.querySelector('main').style.setProperty('--s', Math.floor(Math.min(c.width * .96, c.height * .86)) + 'px');
}
new ResizeObserver(layout).observe(el('field'));

function show(id) {
  for (const s of ['play','menu','end']) el(s).hidden = s !== id && !(id === 'end' && s === 'play');
  document.body.classList.toggle('plain', id === 'play' || !!G?.online); // no 🏆 chip over the holes
}

function home() {
  clearTimeout(G?.timeout);
  G = room = null;
  clearField(); // a round cut short leaves its animals up
  over = false;
  show('menu');
  el('best').textContent = best ? 'Oma ennätys: ' + best + ' p' : '';
}

// ---- A round ----
function play(players, me, seed, online, host, round) {
  const garden = makeGarden(seed, players.length);
  for (const c of garden.filter(c => c.kind === 'hedgehog').slice(0, 3)) c.early = true; // says ÄLÄ LYÖ!
  G = {online, host, round, players, me, seed, garden, clock: -COUNTDOWN, score: {}, down: {}, taken: {},
    ref: host ? new Referee(garden, players.map(p => p.id), online ? DECIDE : 0) : null,
    next: 0, huti: -1e9, hits: 0, sent: 0, done: false, count: null};
  for (const p of players) G.score[p.id] = 0;
  const mine = Math.max(0, players.findIndex(p => p.id === me));
  document.querySelector('main').style.setProperty('--mine', COLORS[mine]);
  el('names').hidden = !online;
  el('names').replaceChildren(...players.map((p, i) => {
    const tag = document.createElement('span'), name = document.createElement('i'), pts = document.createElement('b');
    tag.style.background = COLORS[i];
    tag.classList.toggle('me', p.id === me);
    name.textContent = p.name || 'Pelaaja';
    tag.append(name, pts);
    p.tag = pts;
    return tag;
  }));
  show('play');
  layout();
  scores();
  last = performance.now();
  cancelAnimationFrame(frameId);
  frameId = requestAnimationFrame(frame);
}

function solo() {
  clearTimeout(G?.timeout);
  R.beginSolo();
  play([{id: 'solo', name: ''}], 'solo', Math.floor(Math.random() * 2 ** 32), false, true, R.soloSession);
}

function connectedIds() {
  return R.members.filter(p => p.on).map(p => p.id).join(',');
}

// Keep one deadline even if the room rejects a changed roster several times.
function replay() {
  if (R.sharing) return;
  const result = G;
  result.roster = connectedIds();
  if (!R.shareNext()) return solo();
  result.timeout ??= setTimeout(() => {
    if (G !== result) return;
    R.detachSolo();
    solo();
  }, 8000);
}

function frame(now) {
  if (!G || G.done) return;
  const dt = Math.min(250, Math.max(0, now - last));
  last = now;
  if (!G.preview && !(G.online && R.paused)) step(dt);
  if (!G || G.done) return;
  draw();
  frameId = requestAnimationFrame(frame);
}

function step(dt) {
  G.clock += dt;
  if (!G.ref) return;
  for (const got of G.ref.settle(G.clock)) award(got);
  G.sent += dt;
  if (G.online && G.sent >= 2000) sync();
  if (!G.online && G.sent >= 100 && R.streaming) sync();
  // The last blows of the other phones are still on their way when the time runs out.
  if (G.clock >= ROUND + (G.online ? 700 : LATE)) finish();
}

function award(got) {
  if (G.online) R.send({t: 'got', round: G.round, ms: G.clock, ...got, score: G.ref.score[got.id]});
  taken(got, G.ref.score[got.id]);
}

// Somebody got a critter: the host's word, on every phone.
function taken({n, id, pts}, score) {
  if (G.taken[n]) return;
  const tried = n in G.down, c = G.garden[n], i = G.players.findIndex(p => p.id === id);
  G.taken[n] = id;
  G.down[n] ??= G.clock;
  G.score[id] = score;
  scores();
  if (id === G.me) {
    if (c.kind !== 'hedgehog') G.hits++;
    else ouch();
    float(c.hole, c.kind !== 'hedgehog' ? '+' + pts : pts ? '−' + -pts : 'Voi siiliä!', c.kind === 'hedgehog' ? '#fff' : '#ffe14d');
  } else float(c.hole, tried ? G.players[i].name + ' ehti!' : G.players[i].name, '#fff', COLORS[i]);
}

// The whole screen blinks red on the phone that hit a hedgehog.
function ouch() {
  const p = el('play');
  p.classList.remove('ouch');
  void p.offsetWidth;
  p.classList.add('ouch');
}

function float(hole, text, color, back) {
  const f = document.createElement('div');
  f.className = back ? 'float small' : 'float';
  f.textContent = text;
  f.style.color = color;
  if (back) f.style.textShadow = `0 0 3px ${back},0 0 5px ${back},0 0 7px ${back},0 1px 2px #000`;
  f.onanimationend = () => f.remove();
  holes[hole].box.append(f);
}

function strike(hole) {
  if (!G || G.done || R.watching || G.clock < 0 || (G.online && R.paused) || G.clock - G.huti < HUTI) return;
  const c = G.garden.find(c => c.hole === hole && G.clock >= c.t && G.clock <= c.t + c.up + LATE);
  const miss = !c && G.clock < ROUND;
  hammer(hole, miss);
  if (!G.online) G.blow = {hole, miss, ms:G.clock};
  if (miss) {
    G.huti = G.clock;
    cue('ruoho', .5);
    if (!G.online && R.streaming) sync();
  }
  if (!c || c.n in G.down) return;
  G.down[c.n] = G.clock;
  if (c.kind === 'hedgehog') cue('virhe', .25);
  else {
    cue('osuma', .6);
    if (c.kind === 'gold') cue('onnistui', .3);
    else cue('boing', .16, 1.2);
  }
  const react = G.clock - c.t;
  if (!G.ref) R.send({t: 'hit', round: G.round, n: c.n, react});
  else if (G.ref.claim(G.me, c.n, react, G.clock) && !G.online)
    for (const got of G.ref.settle(G.clock)) award(got);
  if (!G.online && R.streaming) sync();
}

function hammer(hole, miss) {
  const h = el('hammer'), a = holes[hole].box.getBoundingClientRect(), f = el('field').getBoundingClientRect();
  h.style.transform = `translate(${a.left - f.left + a.width * .22}px,${a.top - f.top - a.height * .22}px)`;
  h.className = '';
  void h.offsetWidth;
  h.className = miss ? 'hit huti' : 'hit';
  h.style.visibility = 'visible';
  h.gone = performance.now() + (miss ? HUTI : 260);
}

// ---- Drawing ----
function text(node, value) { if (node.textContent !== value) node.textContent = value; }

function scores() {
  text(el('points'), String(G.score[G.me] ?? 0));
  if (G.online) for (const p of G.players) text(p.tag, String(G.score[p.id]));
}

function draw() {
  const ms = G.clock, left = Math.max(0, Math.ceil((ROUND - Math.max(0, ms)) / 1000));
  text(el('time'), '⏱ ' + left);
  el('time').className = left <= 10 ? 'low' : '';
  const count = ms < 0 ? String(Math.ceil(-ms / 1000)) : ms < 600 ? 'Nyt!' : ms >= ROUND ? 'Aika!' : '';
  if (count !== G.count) {
    G.count = count;
    text(el('big'), count);
    if (count) cue(ms < 0 ? 'valinta' : 'kello', .3);
  }
  while (G.next < G.garden.length && G.garden[G.next].t <= ms) {
    const c = G.garden[G.next++], h = holes[c.hole];
    if (ms > c.t + c.up && !(G.down[c.n] + 340 > ms)) continue;
    h.shown = c;
    h.critter.innerHTML = ART[c.kind];
    cue('pop', .1, .9 + c.hole / 40);
  }
  for (const h of holes) {
    const c = h.shown, hit = c && G.down[c.n];
    const up = !c ? 0 : hit === undefined ? height(c, ms) : Math.max(0, Math.min(.8, 1 - (ms - hit - 180) / 160));
    const y = Math.round(DOWN - up * DOWN), dizzy = !!c && hit !== undefined;
    if (y !== h.y) h.critter.style.transform = `translateY(${h.y = y}%)`;
    const no = up > 0 && c.kind === 'hedgehog' && !dizzy;
    h.box.classList.toggle('no', no);
    h.box.classList.toggle('tell', no && !!c.early);
    if (dizzy !== h.dizzy) h.critter.classList.toggle('dizzy', h.dizzy = dizzy);
  }
  if (el('hammer').gone < performance.now()) el('hammer').style.visibility = 'hidden';
}

function clearField() {
  el('play').classList.remove('ouch');
  for (const h of holes) {
    h.box.classList.remove('no', 'tell');
    h.shown = null;
    h.y = DOWN;
    h.critter.style.transform = `translateY(${DOWN}%)`;
    for (const f of h.box.querySelectorAll('.float')) f.remove();
  }
  el('hammer').style.visibility = 'hidden';
  text(el('big'), '');
}

// ---- The end ----
function finish() {
  for (const got of G.ref.settle(G.clock, true)) award(got);
  const result = {t: 'end', round: G.round, players: G.players.map(({id, name}) => ({id, name, score: G.ref.score[id]}))};
  if (G.online) {
    R.deliver(result);
    R.endRound();
    return friendsEnd(result);
  }
  G.done = true;
  clearField();
  R.endSolo();
  const score = G.ref.score.solo, record = score > best, moles = G.garden.filter(c => c.kind !== 'hedgehog').length;
  if (record) {
    best = score;
    try { localStorage.setItem(BEST, String(best)); } catch {}
  }
  cue(record ? 'voitto' : 'kello', .4);
  text(el('title'), record ? '🏆 Uusi ennätys!' : 'Aika loppui!');
  text(el('result'), score + ' p');
  text(el('detail'), `Osumat: ${G.hits} / ${moles} myyrää` + (record ? '' : ` · Ennätys ${best} p`));
  el('ranks').replaceChildren();
  text(el('again'), 'Uudestaan');
  el('home').hidden = false;
  show('end');
  if (score > 0) AiPelitScores.submit(score);
}

function friendsEnd(m) {
  if (G?.done) return;
  const rows = m.players.map((p, i) => ({...p, color: COLORS[i]})).sort((a, b) => b.score - a.score);
  const place = p => 1 + rows.filter(q => q.score > p.score).length;
  const mine = rows.find(p => p.id === R.me), first = rows.filter(p => place(p) === 1);
  const won = !!mine && place(mine) === 1;
  const title = first.length > 1 ? 'Tasapeli kärjessä!' : won ? '🏆 Sinä voitit!' : '🏆 ' + first[0].name + ' voitti!';
  if (over || !G) return R.backToRoom(title, won ? 'win' : 'lose');
  G.done = true;
  G.title = title;
  G.won = won;
  clearField();
  cue(won ? 'voitto' : 'kello', .4);
  text(el('title'), title);
  text(el('result'), '');
  text(el('detail'), '');
  el('ranks').className = rows.length > 4 ? 'many' : '';
  el('ranks').replaceChildren(...rows.map(p => {
    const li = document.createElement('li'), name = document.createElement('i');
    li.style.background = p.color;
    li.classList.toggle('me', p === mine);
    name.textContent = p.name || 'Pelaaja';
    li.append(place(p) + '.', name, p.score + ' p');
    return li;
  }));
  text(el('again'), 'Takaisin huoneeseen');
  el('home').hidden = true;
  show('end');
}

// ---- The room ----
function state() {
  if (!G.online) return {t:'s', round:G.round, seq:G.seq = (G.seq || 0) + 1,
    seed:G.seed, ms:G.clock, points:G.score.solo, down:G.down, blow:G.blow};
  return {t: 'state', round: G.round, ms: G.clock, seed: G.seed, players: G.players.map(({id, name}) => ({id, name})),
    score: G.ref.score, taken: G.ref.taken};
}

function sync() {
  G.sent = 0;
  R.send(state());
}

// The host's clock. A message is always a little old, so only a clear lead over it is a fault.
function follow(ms) {
  if (ms > G.clock) G.clock = ms;
  else if (ms < G.clock - 250) {
    G.clock = ms;
    // Back in time: critters that had already come up here come up again when it is their turn.
    G.next = G.garden.findIndex(c => c.t > ms);
    if (G.next < 0) G.next = G.garden.length;
  }
}

// Only the host advances this clock. Every view repairs missed blows, including zero-point hits.
function watchGarden(m) {
  if (m.t !== 's' || !Number.isSafeInteger(m.seq) || m.seq <= (G?.seq || 0) ||
      !Number.isInteger(m.seed) || (G && G.seed !== m.seed) ||
      !Number.isFinite(m.ms) || m.ms < (G?.clock ?? -COUNTDOWN) ||
      !Number.isSafeInteger(m.points) || m.points < 0 ||
      !m.down || typeof m.down !== 'object' || Array.isArray(m.down)) return;
  const garden = G?.garden ?? makeGarden(m.seed, 1);
  const taken = {};
  let hits = 0;
  for (const [n, time] of Object.entries(m.down)) {
    const c = garden[n];
    if (!c || String(c.n) !== n || !Number.isFinite(time) || time < c.t ||
        time > c.t + c.up + LATE || time > m.ms) return;
    taken[n] = 'solo';
    if (c.kind !== 'hedgehog') hits++;
  }
  const blow = m.blow;
  if (blow && (!Number.isInteger(blow.hole) || !holes[blow.hole] ||
      !Number.isFinite(blow.ms) || blow.ms > m.ms)) return;
  if (!G) {
    play([{id:'solo', name:''}], 'solo', m.seed, false, false, m.round);
    G.preview = true;
  }
  if (blow && blow.ms !== G.blow?.ms && m.ms - blow.ms < (blow.miss ? HUTI : 260))
    hammer(blow.hole, blow.miss);
  Object.assign(G, {seq:m.seq, clock:m.ms, score:{solo:m.points}, down:m.down, hits, taken, blow});
  scores();
  draw();
}

R.on('start', s => {
  home();
  el('menu').hidden = true;
  room = {...s, preview:R.watchingSolo && R.watching};
  over = !!s.over;
  if (!s.host || over) return;
  play(s.players.map(({id, name}) => ({id, name})), R.me, Math.floor(Math.random() * 2 ** 32), true, true, s.round);
  sync();
});

R.on('message', (m, from) => {
  if (!room || m.round !== room.round) return;
  if (G?.ref) {
    if (m.t === 'hit' && !G.done) G.ref.claim(from, m.n, m.react, G.clock);
    return;
  }
  if (room.preview) return watchGarden(m);
  if (m.t === 'end') return friendsEnd(m);
  if (over || G?.done) return;
  if (m.t === 'state') {
    if (!G) play(m.players, R.me, m.seed, true, false, m.round);
    follow(m.ms);
    G.score = m.score;
    for (const n in m.taken) if (!G.taken[n]) {
      G.taken[n] = m.taken[n];
      G.down[n] ??= m.ms;
      if (m.taken[n] === G.me && G.garden[n].kind !== 'hedgehog') G.hits++;
    }
    scores();
  } else if (m.t === 'got' && G) {
    follow(m.ms);
    taken(m, m.score);
  }
});

R.on('hello', id => { if (G?.ref && (G.online || R.streaming) && !G.done) R.send(state(), id); });
R.on('shareFailed', () => {
  if (!G?.done || G.online) return;
  // Retry only when the connected roster changed, under the original deadline.
  if (G.roster !== connectedIds()) replay();
});
for (const event of ['menu','leave','lobby']) R.on(event, () => {
  if (!R.soloSession) home();
});

// ---- Touches ----
el('field').addEventListener('pointerdown', e => {
  e.preventDefault();
  const f = el('field').getBoundingClientRect(), wide = innerWidth > innerHeight, cols = wide ? 4 : 3, rows = wide ? 3 : 4;
  const x = Math.min(cols - 1, Math.floor((e.clientX - f.left) / f.width * cols));
  const y = Math.min(rows - 1, Math.floor((e.clientY - f.top) / f.height * rows));
  strike(Math.max(0, y) * cols + Math.max(0, x));
});
el('solo').onclick = solo;
el('multi').onclick = () => R.open();
el('home').onclick = () => { R.detachSolo(); home(); };
el('again').onclick = () => G.online ? R.backToRoom(G.title, G.won ? 'win' : 'lose') : replay();
home();
