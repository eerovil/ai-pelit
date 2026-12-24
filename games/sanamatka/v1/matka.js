// Sanamatka v1 (#823): saves, and a round as plain data: which tasks, what a miss does, the stars.
// A task is { k, s, i }: k = opi (a word card), saanto (the rule card), n (Nappaa), l (Sanasilta),
// j (Juttele) or k (Kirjainjahti); s = the stop, i = the item. `rev` turns Nappaa round (Finnish to
// English), `again` marks a second try in the same round and `old` one from an earlier round.
'use strict';

const SAVE = 'ai-pelit:sanamatka:matka', ROUND = 'ai-pelit:sanamatka:kierros';
const FINAL = 5;   // the sixth stop of each grade: a mix of the whole grade
const LISTS = { n: 'words', k: 'words', l: 'sentences', j: 'talks' };
const itemOf = (g, t) => STOPS[g][t.s][LISTS[t.k] || 'words'][t.i];
const keyOf = t => `${t.k}.${t.s}.${t.i}`;
function taskOf(g, key) {
  const [k, s, i] = String(key).split('.'), t = { k, s: +s, i: +i };
  return LISTS[k] && STOPS[g][t.s] && itemOf(g, t) ? t : null;
}

const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
const write = (key, v) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* full or blocked: the game goes on */ } };

const list = v => (Array.isArray(v) ? v : []);
function loadTrip() {
  const raw = read(SAVE) || {}, trip = { grade: GRADES.some(g => g.n === raw.grade) ? raw.grade : 0, g: {} };
  for (const { n } of GRADES) {
    const was = (raw.g && raw.g[n]) || {};
    trip.g[n] = {
      stars: Array.from({ length: FINAL + 1 }, (_, i) => Math.max(0, Math.min(3, Math.floor(Number(list(was.stars)[i])) || 0))),
      seen: list(was.seen).filter(k => taskOf(n, 'n.' + k)),
      box: list(was.box).filter(k => taskOf(n, k)),
    };
  }
  return trip;
}
const saveTrip = trip => write(SAVE, trip);
function loadRound() {
  const r = read(ROUND);
  if (!r || !STOPS[r.g] || !(r.stop >= 0 && r.stop <= FINAL) || !Array.isArray(r.tasks) || !Array.isArray(r.missed)) return null;
  const good = t => t && STOPS[r.g][t.s] && (t.k === 'saanto' || (['opi', 'n', 'l', 'j', 'k'].includes(t.k) && itemOf(r.g, t)));
  const ok = r.tasks.every(good) && Number.isInteger(r.at) && r.at >= 0 && r.at < r.tasks.length && r.missed.every(k => taskOf(r.g, k)) && r.total > 0;
  return ok ? r : null;
}
const saveRound = r => write(ROUND, r);

function shuffle(a, rnd = Math.random) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
const openStop = (book, s) => s === 0 || book.stars[s - 1] > 0;
const currentStop = book => { const i = book.stars.findIndex(x => !x); return i < 0 ? FINAL : i; };

function buildRound(g, stop, book, rnd = Math.random) {
  const last = stop === FINAL, from = last ? [0, 1, 2, 3, 4] : [stop], stops = STOPS[g];
  const all = k => shuffle(from.flatMap(s => stops[s][LISTS[k]].map((_, i) => ({ k, s, i }))), rnd);
  const seen = t => book.seen.includes(`${t.s}.${t.i}`);
  // Words not met yet come first at a stop; the last stop asks for the ones already met.
  const words = all('n').sort((a, b) => (last ? seen(b) - seen(a) : seen(a) - seen(b))).slice(0, last ? 8 : g < 3 ? 6 : 7);
  const cards = words.filter(t => !seen(t)).map(t => ({ ...t, k: 'opi' }));
  const catches = words.map((t, n) => ({ ...t, rev: g >= 3 && n % 2 === 1 }));
  const half = Math.ceil(cards.length / 2), tasks = [];
  if (cards.length > 3) {
    const early = new Set(cards.slice(0, half).map(t => `${t.s}.${t.i}`)), isEarly = t => early.has(`${t.s}.${t.i}`) || seen(t);
    tasks.push(...cards.slice(0, half), ...catches.filter(isEarly), ...cards.slice(half), ...catches.filter(t => !isEarly(t)));
  } else tasks.push(...cards, ...catches);
  if (!last) tasks.push({ k: 'saanto', s: stop, i: 0 });
  tasks.push(...all('l').slice(0, 3), ...all('j').slice(0, 3));
  if (g >= 3) tasks.push(...shuffle(words, rnd).filter(t => itemOf(g, t).spell).slice(0, 3).map(t => ({ ...t, k: 'k' })));
  // What was missed on earlier rounds comes back, at most every third task.
  const mine = new Set(tasks.map(keyOf)), old = shuffle(book.box.filter(k => !mine.has(k)), rnd).slice(0, 3);
  let at = tasks.findIndex(t => t.k !== 'opi') + 2;
  for (const key of old) { tasks.splice(Math.min(at, tasks.length), 0, { ...taskOf(g, key), old: true }); at += 4; }
  return { g, stop, tasks, at: 0, missed: [], total: tasks.filter(t => LISTS[t.k]).length, wrong: 0, again: 0 };
}

// The answer to the round's current task. A miss comes back about three tasks later, at most twice
// each and eight times a round, so a round ends however it goes.
function answer(r, book, right) {
  const t = r.tasks[r.at];
  if (LISTS[t.k]) {
    const key = keyOf(t), box = book.box.indexOf(key);
    if (!right) {
      if (!t.again) r.wrong++;
      if (!r.missed.includes(key)) r.missed.push(key);
      if (box < 0) book.box.push(key);
      if ((t.again || 0) < 2 && r.again < 8) {
        r.again++;
        r.tasks.splice(Math.min(r.at + 4, r.tasks.length), 0, { ...t, again: (t.again || 0) + 1 });
      }
    } else if (box >= 0 && !r.missed.includes(key)) book.box.splice(box, 1);
  } else if (t.k === 'opi' && !book.seen.includes(`${t.s}.${t.i}`)) book.seen.push(`${t.s}.${t.i}`);
  r.at++;
  return r.at >= r.tasks.length;
}
const starsOf = r => (r.wrong <= 1 ? 3 : r.wrong <= r.total * 0.3 ? 2 : 1);

// Three wrong words for a Nappaa round: other words of the stop (of the grade when it runs out),
// never one that means, reads or looks the same. Pictures go with pictures.
function others(g, t, rnd = Math.random) {
  const w = itemOf(g, t), out = [], near = STOPS[g][t.s].words, far = STOPS[g].flatMap(s => s.words);
  const same = (a, b) => a.en === b.en || a.fi === b.fi || (a.pic && a.pic === b.pic);
  for (const pool of [near, far]) for (const o of shuffle(pool, rnd)) {
    if (out.length < 3 && !!o.pic === !!w.pic && ![w, ...out].some(x => same(x, o))) out.push(o);
  }
  return out;
}
// Letters to pick from: the word's own and three that are not in it.
function lettersOf(word, rnd = Math.random) {
  return shuffle([...word, ...shuffle([...'abcdefghiklmnoprstuvwy'].filter(c => !word.toLowerCase().includes(c)), rnd).slice(0, 3)], rnd);
}
