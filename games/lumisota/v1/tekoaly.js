'use strict';
// The computer's yard. It plays by the player's own rules and never gets extra snow: the levels differ in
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
  const fort = S.houses.find(h => h.side === side && h.kind === 'linna'), foes = S.kids.filter(u => u.side !== side);
  // Houses in the order of the list, a lost one again; one that is next is saved up for.
  const have = S.houses.filter(h => h.side === side).map(h => h.kind), houses = have.length, missing = M.houses.find(k => { const i = have.indexOf(k); if (i < 0) return true; have.splice(i, 1); return false; });
  const collectors = mine.length - troops.length + queued(S, side, 'keraaja');
  if (collectors < Math.min(M.collectors, 5)) train(S, side, 'keraaja');
  else if (missing && (missing === 'paja' || collectors >= 5)) {
    const plot = me.plots.findIndex(p => !houseOn(S, p));
    if (plot >= 0) build(S, side, plot, missing);
  } else if (collectors < M.collectors && troops.length >= collectors - 4) train(S, side, 'keraaja');
  if (!missing || me.snow > HOUSES[missing].cost + 20 || troops.length < 3 * houses) train(S, side, choose(S, M, side, foes));
  // An attack on the yard calls everyone home; otherwise wait until the group is big enough, and go.
  const near = foes.filter(u => u.kind !== 'keraaja' && far(u, fort) < 11);
  M.away = M.away.filter(id => troops.some(u => u.id === id));
  if (near.length) {
    const home = troops.filter(u => !M.away.includes(u.id) || far(u, fort) < 14);
    send(S, side, home.map(u => u.id), near[0].x, near[0].y, 0, false);
  } else if (M.away.length) {
    if (M.away.length < M.wave * 0.3) { const [x, y] = turned(side, PLACES.rally); send(S, side, M.away, x, y); M.away = []; M.calm = S.t + M.rest; }
    else attack(S, M, side, troops.filter(u => M.away.includes(u.id) && !u.order));
  } else if (S.t > M.calm && troops.length >= Math.min(M.wave, cap(S, side) - 1)
    && (troops.length >= foes.filter(u => u.kind !== 'keraaja').length * M.dares + (M.dares && 3) || S.t > DINNER - 90)) {
    M.away = troops.map(u => u.id); M.wave = troops.length + M.grow;
    attack(S, M, side, troops);
  }
}
function attack(S, M, side, group) {
  if (!group.length) return;
  const to = S.houses.filter(h => h.side !== side).sort((a, b) => far(a, group[0]) - far(b, group[0]))[0];
  if (to) send(S, side, group.map(u => u.id), to.x, to.y + (side ? -2.5 : 2.5));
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
