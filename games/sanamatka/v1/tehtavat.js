// Sanamatka v1 (#823): the tasks on the screen: the teaching cards and the four games.
'use strict';

const $ = id => document.getElementById(id);
function el(tag, cls, text, on) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  if (on) e.addEventListener('click', on);
  return e;
}
const TRAVELLER = '<svg viewBox="0 0 40 60"><path d="M9 20h8v20H9q-4 0-4-5v-9q0-6 4-6z" fill="#e2574c"/><path d="M15 42l-2 15M25 42l3 15" stroke="#34495e" stroke-width="6" stroke-linecap="round"/>'
  + '<rect x="11" y="20" width="18" height="25" rx="8" fill="#2d8fd5"/><path d="M26 26l7 8" stroke="#2d8fd5" stroke-width="5" stroke-linecap="round"/><circle cx="21" cy="12" r="9" fill="#f6c9a0"/>'
  + '<path d="M11 11Q12 1 22 2q9 1 8 8z" fill="#f2b705"/><path d="M27 9l8 2" stroke="#d99a00" stroke-width="3" stroke-linecap="round"/><circle cx="25" cy="13" r="1.4" fill="#333"/><path d="M23 17q2 1.5 4 0" stroke="#a5532f" stroke-width="1.2" fill="none"/></svg>';
function traveller() { const e = el('div', 'matkaaja'); e.innerHTML = TRAVELLER; return e; }
// A picture is an emoji, or a colour as a paint spot.
function picture(pic) {
  const e = el('span', 'kuva');
  if (pic[0] === '#') { e.classList.add('vari'); e.style.background = pic; } else e.textContent = pic;
  if ([...pic].length > 3) e.classList.add('monta');
  return e;
}

let round = null, book = null, trip = loadTrip();
let turnNo = 0, frame = 0, flow = 0;   // turnNo: a late timer of an earlier task does nothing
const later = (ms, f) => { const n = turnNo; setTimeout(() => { if (n === turnNo) f(); }, ms); };
const say = (text, failed) => Puhe.say(text, round.g, failed);
function speaker(text, label = '') {
  const b = el('button', 'kaiutin', '🔊' + label, () => say(text()));
  b.setAttribute('aria-label', 'Kuuntele');
  if (!Puhe.can()) b.hidden = true;
  return b;
}

function stopTask() { turnNo++; cancelAnimationFrame(frame); $('paneeli').hidden = true; Puhe.hush(); }
function nextTask() {
  stopTask();
  const t = round.tasks[round.at], kehote = $('kehote'), kentta = $('kentta');
  kehote.replaceChildren(); kentta.replaceChildren();
  $('kierros').dataset.k = t.k;
  document.querySelector('#palkki i').style.width = `${Math.round(round.at / round.tasks.length * 100)}%`;
  ({ opi: taskCard, saanto: taskRule, n: taskCatch, l: taskBridge, j: taskTalk, k: taskSpell })[t.k](t, kehote, kentta);
  if (t.again || t.old) kehote.prepend(el('small', 'kertaa', t.again ? 'Vielä kerran!' : 'Muistatko vielä?'));
}
function done(right) {
  const over = answer(round, book, right);
  saveTrip(trip);
  if (over) { stopTask(); write(ROUND, null); showEnd(); } else { saveRound(round); nextTask(); }
}
// A miss: the right answer, what it means and why, then on with the round.
function explain(en, fi, why, right = false) {
  sound('virhe');
  const p = $('paneeli');
  p.replaceChildren(el('b', '', right ? 'Valmis, mutta kertaa tämä:' : 'Ei ihan. Oikein on:'));
  const line = el('p', 'oikein', en + ' ');
  line.lang = 'en'; line.append(speaker(() => en));
  p.append(line, el('p', '', fi));
  if (why) p.append(el('p', 'miksi', '💡 ' + why));
  p.append(el('button', 'iso', 'Jatka', () => { sound('naksu'); done(false); }));
  p.hidden = false;
  say(en);
}
function praise() {
  sound('onnistui', { vol: 0.3, rate: 1 + Math.min(flow, 6) * 0.04 });
  $('kentta').append(el('div', 'kehu', ['Hienoa!', 'Oikein!', 'Upeaa!', 'Juuri niin!'][flow % 4]));
}

// --- Opi: a word with its picture, and the stop's rule with a model sentence ---
function skipCards() {
  while (round.tasks[round.at].k === 'opi') { if (answer(round, book, true)) break; }
  saveTrip(trip); saveRound(round); nextTask();
}
function taskCard(t, kehote, kentta) {
  const w = itemOf(round.g, t), card = el('div', 'kortti');
  kehote.append(el('h2', '', 'Uusi sana'));
  if (w.pic) card.append(picture(w.pic));
  const en = el('b', 'en', w.en); en.lang = 'en';
  card.append(en, el('span', 'fi', w.fi), speaker(() => w.en, ' Kuuntele'));
  const row = el('div', 'napit');
  row.append(el('button', 'pieni', 'Osaan jo nämä', skipCards), el('button', 'iso', 'Selvä!', () => { sound('naksu'); done(true); }));
  kentta.append(card, row);
  say(w.en);
}
function taskRule(t, kehote, kentta) {
  const stop = STOPS[round.g][t.s], model = stop.sentences[0], card = el('div', 'kortti saanto');
  kehote.append(el('h2', '', stop.topic));
  const en = el('b', 'en', model.en); en.lang = 'en';
  card.append(el('p', '', '💡 ' + stop.rule), en, el('span', 'fi', model.fi), speaker(() => model.en, ' Kuuntele'));
  const row = el('div', 'napit');
  row.append(el('button', 'iso', 'Selvä!', () => { sound('naksu'); done(true); }));
  kentta.append(card, row);
  say(model.en);
}

// --- Nappaa: catch the balloon that carries the word that was said ---
function taskCatch(t, kehote, kentta) {
  const w = itemOf(round.g, t), stop = STOPS[round.g][t.s], rev = !!t.rev;
  const ask = rev ? '' : stop.ask.replace('#', w.en);
  const line = el('div', 'kysymys');
  kehote.append(el('h2', '', rev ? 'Mikä tämä on englanniksi?' : 'Nappaa oikea ilmapallo!'), line);
  if (rev) { if (w.pic) line.append(picture(w.pic)); line.append(el('b', '', w.fi)); } else {
    const en = el('b', 'en', ask); en.lang = 'en';
    line.append(speaker(() => ask), en);
    const show = () => { en.textContent = ask; en.classList.remove('piilo'); };
    if (say(ask, show) && round.g >= 3) {   // from grade 3 up the ear goes first
      en.textContent = 'Kuuntele…'; en.classList.add('piilo');
      later(3000, show);
    }
  }
  const items = shuffle([w, ...others(round.g, t)]), speed = Math.min(110, 45 + 8 * flow), born = performance.now();
  let over = false;
  const balloons = items.map((o, i) => {
    const b = el('button', 'pallo p' + i);
    if (rev) { const s = el('span', 'teksti', o.en); s.lang = 'en'; b.append(s); } else if (o.pic) b.append(picture(o.pic)); else b.append(el('span', 'teksti', o.fi));
    b.dataset.en = o.en;
    // Not click: the balloon moves on under the finger.
    b.addEventListener('pointerdown', () => {
      if (over || performance.now() - born < 250) return;
      over = true;
      if (o === w) {
        b.classList.add('puhki'); sound('pop'); praise(); flow++;
        if (rev) say(w.en);
        later(rev ? 1100 : 800, () => done(true));
      } else { flow = 0; b.classList.add('vaara'); explain(w.en, w.fi, `${o.en} = ${o.fi}`); }
    });
    kentta.append(b);
    return b;
  });
  let past = 0, before = 0;
  const move = now => {
    const W = kentta.clientWidth, H = kentta.clientHeight, lanes = W > H * 1.3 ? 4 : 2;
    if (before && !over) past += Math.min(50, now - before) / 1000 * speed;
    before = now;
    const bw = Math.min(150, W / lanes - 14), bh = Math.min(bw * 1.1, H * (lanes === 4 ? 0.62 : 0.44)), way = Math.max(H + bh, 2 * bh + 24);
    balloons.forEach((b, i) => {
      const lane = i % lanes, phase = lanes === 4 ? [0.45, 0.95, 0.7, 1.2][i] : [0.36, 0.6, 0.86, 1.1][i];
      const y = H - ((phase * way + past) % way), x = (lane + 0.5) * W / lanes - bw / 2 + Math.sin(now / 900 + i * 2) * 5;
      b.style.width = bw + 'px'; b.style.height = bh + 'px';
      b.style.transform = `translate(${x}px,${y}px)`;
    });
    frame = requestAnimationFrame(move);
  };
  move(performance.now());
}

// --- Sanasilta: the words in order lay the planks of a bridge ---
function taskBridge(t, kehote, kentta) {
  const x = itemOf(round.g, t), young = round.g < 3, n = x.orders[0].length, placed = [];
  kehote.append(el('h2', '', 'Rakenna silta: sanat järjestykseen'), el('p', 'suomi', x.fi));
  if (young) { const m = el('p', 'malli'); m.lang = 'en'; m.append(speaker(() => x.en), el('span', '', x.en)); kehote.append(m); say(x.en); }
  const built = el('p', 'lause', '…'), river = el('div', 'joki'), walker = traveller(), tray = el('div', 'laatat');
  built.lang = 'en'; tray.lang = 'en';
  const planks = x.orders[0].map(() => { const p = el('i', 'lankku'); river.append(p); return p; });
  river.style.setProperty('--n', n + 2);
  river.append(walker, el('span', 'maali', STOPS[round.g][t.s].icon));
  let misses = 0, slips = 0, over = false;
  const step = () => { walker.style.left = `${(placed.length + 0.5) / (n + 2) * 100}%`; };
  const next = () => x.orders.filter(o => placed.every((w, i) => o[i] === w)).map(o => o[placed.length]);
  for (const word of shuffle([...x.orders[0], ...(x.extra ? [x.extra] : [])])) {
    const b = el('button', 'laatta', word, () => {
      if (over || b.disabled) return;
      if (next().includes(word)) {
        planks[placed.length].classList.add('on'); placed.push(word); slips = 0;
        b.disabled = true; tray.querySelectorAll('.vihje').forEach(e => e.classList.remove('vihje'));
        built.textContent = placed.join(' ') + ' …'; step();
        if (placed.length < n) { sound('askel', { rate: 1 + placed.length * 0.03 }); if (young) say(word); return; }
        over = true;
        const text = x.texts[x.orders.findIndex(o => o.every((w, i) => w === placed[i]))];
        built.textContent = text; placed.push(''); step();
        if (misses) { flow = 0; explain(text, x.fi, STOPS[round.g][t.s].rule, true); return; }
        praise(); flow++;
        later(say(text) ? 2300 : 1300, () => done(true));
      } else {
        misses++; slips++; sound('loiskis');
        const p = planks[placed.length]; p.classList.remove('roiske'); void p.offsetWidth; p.classList.add('roiske');
        b.classList.remove('vaara'); void b.offsetWidth; b.classList.add('vaara');
        if (slips >= 2) { const want = next(), hint = [...tray.children].find(e => !e.disabled && want.includes(e.textContent)); if (hint) hint.classList.add('vihje'); }
      }
    });
    tray.append(b);
  }
  step();
  kentta.append(river, built, tray);
}

// --- Juttele: pick the reply that fits ---
const FOLK = ['👩‍🦰', '👨‍🦱', '👵', '🧔', '👧', '👴', '👩‍🦱'];
function taskTalk(t, kehote, kentta) {
  const x = itemOf(round.g, t), young = round.g < 3;
  kehote.append(el('h2', '', 'Mitä vastaat?'));
  const talk = el('div', 'puhuja'), bubble = el('div', 'kupla'), en = el('b', 'en', x.en), fi = el('span', 'fi', x.fi);
  en.lang = 'en';
  bubble.append(en, speaker(() => x.en));
  if (young) bubble.append(fi); else {
    const help = el('button', 'pieni', 'Suomeksi?', () => help.replaceWith(fi));
    bubble.append(help);
  }
  talk.append(el('span', 'naama', FOLK[(t.s * 3 + t.i) % FOLK.length]), bubble);
  const replies = el('div', 'vastaukset'); replies.lang = 'en';
  const hint = el('small', 'ohje', young && Puhe.can() ? 'Napauta: kuulet vastauksen. Napauta uudestaan: sanot sen.' : '');
  let over = false, picked = null;
  for (const text of shuffle([x.right, ...x.wrong])) {
    const b = el('button', 'vastaus', text, () => {
      if (over) return;
      if (young && picked !== b && say(text)) {   // little ones hear a reply before they say it
        if (picked) picked.classList.remove('valittu');
        picked = b; b.classList.add('valittu'); return;
      }
      over = true;
      if (text === x.right) {
        b.classList.add('hyva'); fi.remove(); praise(); flow++;
        later(say(text) ? 2000 : 1100, () => done(true));
      } else { flow = 0; b.classList.add('vaara'); explain(x.right, `Kysymys: ${x.fi}`, x.why); }
    });
    replies.append(b);
  }
  kentta.append(talk, replies, hint);
  say(x.en);
}

// --- Kirjainjahti: catch the letters in order ---
function taskSpell(t, kehote, kentta) {
  const w = itemOf(round.g, t), word = w.spell, line = el('div', 'kysymys'), slots = el('div', 'kolot'), grid = el('div', 'kirjaimet');
  if (w.pic) line.append(picture(w.pic));
  line.append(el('b', '', w.fi), speaker(() => word));
  kehote.append(el('h2', '', 'Nappaa kirjaimet järjestyksessä'), line);
  const cells = [...word].map(() => { const c = el('i', '', ''); slots.append(c); return c; });
  let at = 0, misses = 0, slips = 0, over = false;
  lettersOf(word).forEach((c, i) => {
    const b = el('button', 'kirjain', c, () => {
      if (over || b.disabled) return;
      if (c === word[at]) {
        cells[at++].textContent = c; b.disabled = true; slips = 0; sound('valinta', { rate: 1 + at * 0.05 });
        grid.querySelectorAll('.vihje').forEach(e => e.classList.remove('vihje'));
        if (at < word.length) return;
        over = true;
        if (misses > 1) { flow = 0; explain(w.en, w.fi, '', true); return; }   // one slip of the finger is fine
        praise(); flow++;
        later(say(w.en) ? 1500 : 1100, () => done(true));
      } else {
        misses++; slips++; sound('virhe');
        b.classList.remove('vaara'); void b.offsetWidth; b.classList.add('vaara');
        if (slips >= 2) { const hint = [...grid.children].find(e => !e.disabled && e.textContent === word[at]); if (hint) hint.classList.add('vihje'); }
      }
    });
    b.style.setProperty('--d', `${-i * 0.37}s`);
    grid.append(b);
  });
  slots.lang = grid.lang = 'en';
  kentta.append(slots, grid);
  say(word);
}
