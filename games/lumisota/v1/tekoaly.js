'use strict';
// The computer's yard. It plays by the player's own rules, sees no further through the snowfall and never gets extra snow: the levels differ in
// how often it thinks, how many collectors it wants and how big its first attack is.
const LEVELS = {
  helppo:    { name: 'Helppo', every: 7, collectors: 4, first: 4, grow: 1, houses: ['paja', 'maki', 'kaakao'], calm: 200, rest: 90, dares: 0 },
  normaali:  { name: 'Normaali', every: 4, collectors: 6, first: 8, grow: 3, houses: ['paja', 'kaakao', 'maki', 'ukko'], calm: 170, rest: 50, dares: 0.9 },
  vaikea:    { name: 'Vaikea', every: 0.8, collectors: 11, first: 14, grow: 5, houses: ['paja', 'kaakao', 'maki', 'kaakao', 'ukko'], calm: 120, rest: 20, dares: 1.1, counters: true },
};
const newMind = level => ({ ...LEVELS[level], level, next: 3, wave: LEVELS[level].first, away: [] });

function think(S, M, side) {
  if (S.over || S.t < M.next) return;
  M.next = S.t + M.every;
  const me = S.sides[side], mine = S.kids.filter(u => u.side === side), troops = mine.filter(u => u.kind !== 'keraaja');
  const fort = S.houses.find(h => h.side === side && h.kind === 'linna'), foes = S.kids.filter(u => u.side !== side && sees(S, side, u));
  // Houses in the order of the list, a lost one again; one that is next is saved up for.
  const have = S.houses.filter(h => h.side === side).map(h => h.kind), houses = have.length, missing = M.houses.find(k => { const i = have.indexOf(k); if (i < 0) return true; have.splice(i, 1); return false; });
  const collectors = mine.length - troops.length + queued(S, side, 'keraaja');
  if (collectors < Math.min(M.collectors, 5)) train(S, side, 'keraaja');
  else if (missing && (missing === 'paja' || collectors >= 5)) {
    if (me.snow >= HOUSES[missing].cost) { const p = site(S, side, missing); if (p) build(S, side, missing, p.x, p.y); }
  } else if (collectors < M.collectors && troops.length >= collectors - 4) train(S, side, 'keraaja');
  if (!missing || me.snow > HOUSES[missing].cost + 20 || troops.length < 3 * houses) train(S, side, choose(S, M, side, foes));
  // An attack on the yard calls everyone home; otherwise wait until the group is big enough, and go.
  const near = foes.filter(u => u.kind !== 'keraaja' && S.houses.some(h => h.side === side && far(u, h) < (h === fort ? 13 : 8)));
  M.away = M.away.filter(id => troops.some(u => u.id === id));
  if (near.length) {
    const home = troops.filter(u => !M.away.includes(u.id) || far(u, fort) < 16);
    send(S, side, home.map(u => u.id), near[0].x, near[0].y, 0, false);
  } else if (M.away.length) {
    if (M.away.length < M.wave * 0.3) { const [x, y] = turned(side, RALLY); send(S, side, M.away, x, y); M.away = []; M.calm = S.t + M.rest; }
    else attack(S, M, side, troops.filter(u => M.away.includes(u.id) && !u.order));
  } else if (S.t > M.calm && troops.length >= Math.min(M.wave, cap(S, side) - 1)
    && (troops.length >= foes.filter(u => u.kind !== 'keraaja').length * M.dares + (M.dares && 3) || S.t > DINNER - 90)) {
    M.away = troops.map(u => u.id); M.wave = troops.length + M.grow;
    attack(S, M, side, troops);
  } else {   // the rest gather before the fort
    const [x, y] = turned(side, RALLY), astray = troops.filter(u => !u.order && Math.hypot(u.x - x, u.y - y) > 6);
    if (astray.length) send(S, side, astray.map(u => u.id), x, y);
  }
}
// Where a house goes: a cocoa hut beside the nearest snow with no door by it, a snowman before the fort, the rest round it.
function site(S, side, kind) {
  const fort = S.houses.find(h => h.side === side && h.kind === 'linna'), own = S.houses.filter(h => h.side === side), [rx, ry] = turned(side, RALLY);
  const pile = S.piles.filter(p => own.every(h => far(h, p) > 5 || h.kind !== 'kaakao')).sort((a, b) => far(a, fort) - far(b, fort))[0];
  const [x, y, r] = kind === 'kaakao' && pile ? [pile.x, pile.y, 4] : kind === 'ukko' ? [rx, ry, 4] : [fort.x, fort.y, YARD];
  let best = null;
  for (let i = 0; i < 40; i++) {
    const a = random(S) * 6.283, p = { x: x + Math.cos(a) * r * (0.5 + random(S) / 2), y: y + Math.sin(a) * r * (0.5 + random(S) / 2) };
    if (!whyNotHere(S, side, kind, p.x, p.y) && (kind !== 'kaakao' || !best || far(p, fort) < far(best, fort))) best = p;
  }
  return best;
}
function attack(S, M, side, group) {
  if (!group.length) return;
  const [x, y] = turned(1 - side, FORT);   // everyone knows where the neighbour's fort is
  const to = [...S.sides[side].houses, { x, y }].sort((a, b) => far(a, group[0]) - far(b, group[0]))[0];
  send(S, side, group.map(u => u.id), to.x, to.y + (side ? -2.5 : 2.5));
}
function choose(S, M, side, foes) {
  const can = TROOPS.filter(k => ready(S, side, KIDS[k].from).length);
  if (!can.length) return 'heittaja';
  if (M.counters) {
    const many = k => foes.filter(u => u.kind === k).length, most = [...TROOPS].sort((a, b) => many(b) - many(a))[0];
    const answer = can.find(k => KIDS[k].beats === most);
    if (answer && many(most) > 2 && random(S) < 0.6) return answer;
  }
  return can[Math.floor(random(S) * can.length)];
}
