'use strict';
// A spectator draws complete frames. Only a confirmed shared start enters netStart's player path.
function installIceFriends() {
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  const numbers = (o, keys) => keys.every(k => finite(o?.[k]));
  const index = (i, length) => Number.isInteger(i) && i >= 0 && i < length;
  const list = (a, check) => Array.isArray(a) && a.every(check);
  const fields = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
  const times = ['era', 't', 'cd', 'pause'];
  const phases = ['count', 'play', 'erä', 'over'];
  const ids = ['me', 'cpu1', 'cpu2', 'cpu3'];

  function valid(w) {
    if (!numbers(w, times) || !Number.isSafeInteger(w.era) || w.era < 1 ||
        !phases.includes(w.ph) || w.over !== (w.ph === 'over') ||
        w.round !== undefined || (w.phase !== 'active' && !(w.over && w.phase === 'done')) ||
        !(w.eraWin === null || ids.includes(w.eraWin)) ||
        !(w.winner === null || ids.includes(w.winner) && w.eraWin === w.winner) ||
        (w.over && !w.winner) || (w.ph !== 'erä' && !w.over && w.eraWin !== null)) return false;
    if (world && (w.board !== world.board || w.era < world.era ||
        (w.era === world.era && (w.t < world.t || phases.indexOf(w.ph) < phases.indexOf(world.ph))))) return false;
    return w.hares?.length === 4 && list(w.hares, (p, i) =>
      p?.id === ids[i] && p.i === i && p.kind === (i ? 'cpu' : 'me') &&
      typeof p.name === 'string' && validPose(p) &&
      (p.wins === WINS_TO) === (w.winner === p.id) &&
      (!world || p.wins >= world.hares[i].wins)) && validScene(w);
  }

  function capture() {
    const {ph, eraWin, winner, over} = world;
    return {phase: mode === 'end' ? 'done' : 'active', ...fields(world, times),
      ph, eraWin, winner, over, ...scene(world)};
  }

  const pose = ['x', 'y', 'fx', 'fy', 'p', 'hopT', 'pts', 'wins', 'best', 'fast',
    'stun', 'hopN', 'bumpN', 'cashN', 'lastCash', 'got'];
  function scene(w) {
    const {board, n, tiles, cash, qbox, balls} = w;
    const hares = w.hares.map(h => ({...fields(h, pose), i:h.i, id:h.id, name:h.name,
      kind:h.kind, col:h.col, gotK:h.gotK}));
    return {board, n, tiles, cash, qbox, balls, hares, pops, puffs};
  }
  function validPose(h) {
    return numbers(h, pose) && index(h.col, COLORS.length) && index(h.wins, WINS_TO + 1) &&
      h.p >= 0 && h.p <= 1 && ['', 'lumi', 'jousi'].includes(h.gotK);
  }
  function validScene(w) {
    const square = p => index(p?.x, w.n) && index(p.y, w.n);
    return Number.isInteger(w.board) && index(w.board - 1, BOARDS.length) && w.n === BOARDS[w.board - 1].n &&
      w.tiles?.length === w.n * w.n && list(w.tiles, k => Number.isInteger(k) && k >= HOLE && k < 4) &&
      w.hares.every(h => square(h) && index(h.fx, w.n) && index(h.fy, w.n)) &&
      (w.cash === null || square(w.cash)) &&
      (w.qbox === null || square(w.qbox) && finite(w.qbox.life)) &&
      list(w.balls, b => numbers(b, ['id','sx','sy','t']) && index(b.to, 4)) &&
      list(w.pops, p => numbers(p, ['x','y','t']) && typeof p.text === 'string' && typeof p.col === 'string') &&
      list(w.puffs, f => numbers(f, ['x','y','z','t']));
  }

  return installTurnFriends({
    buttons: ['go', 'again', 'toMenu', 'friends'],
    playing: () => !!world && mode !== 'end',
    release() { stick = null; flick = -1; },
    capture, valid,
    draw(w) {
      world = w;
      me = w.hares[0];
      pops = w.pops; puffs = w.puffs;
      mode = 'watch';
      wake();
    }
  });
}
