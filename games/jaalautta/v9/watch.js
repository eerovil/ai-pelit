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
  const ids = ['me', 'cpu0', 'cpu1', 'cpu2'];

  function valid(w) {
    if (!numbers(w, times) || !Number.isSafeInteger(w.era) || w.era < 1 ||
        !phases.includes(w.ph) || w.over !== (w.ph === 'over') ||
        w.round !== undefined || (w.phase !== 'active' && !(w.over && w.phase === 'done')) ||
        !(w.eraWin === null || w.eraWin === '' || ids.includes(w.eraWin)) ||
        !(w.winner === null || ids.includes(w.winner) && w.eraWin === w.winner) ||
        (w.over && !w.winner) || (w.ph !== 'erä' && !w.over && w.eraWin !== null)) return false;
    if (world && (w.floe !== world.floe || w.era < world.era ||
        (w.era === world.era && (w.t < world.t || phases.indexOf(w.ph) < phases.indexOf(world.ph))))) return false;
    return w.seals?.length === 4 && list(w.seals, (p, i) =>
      p?.id === ids[i] && p.i === i && p.kind === (i ? 'cpu' : 'me') &&
      typeof p.name === 'string' && validPose(p) &&
      (p.stars === STARS_TO_WIN) === (w.winner === p.id) &&
      (!world || p.stars >= world.seals[i].stars)) && validScene(w);
  }

  function capture() {
    const {ph, eraWin, winner, over} = world;
    return {phase: mode === 'end' ? 'done' : 'active', ...fields(world, times),
      ph, eraWin, winner, over, ...scene(world)};
  }

  const pose = ['x', 'y', 'vx', 'vy', 'face', 'lunges', 'cd', 'lungeT', 'stun',
    'out', 'outX', 'outY', 'teeter', 'mash', 'ta', 'saved', 'stars', 'hit', 'got'];
  function scene(w) {
    const {floe, scale, parts, ring, warn, snow, holes} = w;
    const seals = w.seals.map(s => ({...fields(s, pose), i:s.i, id:s.id, name:s.name,
      kind:s.kind, hat:s.hat, size:s.size, fuse:s.fuse, crushed:s.crushed,
      gotK:s.gotK || '', gotT:s.gotT || 0}));
    return {floe, scale, parts, ring, warn, snow, holes, seals, clock, paused:mode === 'pause'};
  }
  function validPose(s) {
    return numbers(s, pose) && index(s.hat, HATS.length) && index(s.stars, STARS_TO_WIN + 1) &&
      typeof s.crushed === 'boolean' && finite(s.gotT) && (s.gotK === '' || POWERS.includes(s.gotK)) &&
      (s.size === null || finite(s.size?.t) && ['jatti','pikku'].includes(s.size.k)) &&
      (s.fuse === null || finite(s.fuse?.t) && ['ukko','lohk'].includes(s.fuse.k) &&
        (s.fuse.from === null || ids.includes(s.fuse.from)));
  }
  function validScene(w) {
    return Number.isInteger(w.floe) && index(w.floe - 1, FLOES.length) && w.scale === 1 &&
      finite(w.clock) && typeof w.paused === 'boolean' &&
      w.parts?.length === FLOES[w.floe - 1].parts.length &&
      list(w.parts, p => numbers(p, ['x','y','r0']) && p.r?.length === WEDGES &&
        list(p.r, r => finite(r) && r >= 0)) &&
      list(w.warn, b => index(b?.p, w.parts.length) && index(b.i, WEDGES) && finite(b.t)) &&
      list(w.snow, b => numbers(b, ['x','y','vx','vy','r','roll']) && b.r > 0) &&
      list(w.holes, h => numbers(h, ['x','y','r','warn','open']) && h.r > 0) &&
      (w.ring === null || numbers(w.ring, ['x','y','come','open']));
  }

  return installTurnFriends({
    buttons: ['go', 'again', 'toMenu', 'friends'],
    playing: () => !!world && mode !== 'end',
    release() { stick = null; if (me && !net) me.want = me.lunges; },
    capture, valid,
    draw(w) {
      world = w;
      me = w.seals[0];
      clock = w.clock;
      mode = 'watch';
      wake();
    }
  });
}
