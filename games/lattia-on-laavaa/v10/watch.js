'use strict';

function lavaSummary(r) {
  const title = r.won ? 'Voitto!' : 'Laavaan!';
  return title + ' ' + r.rows.map(row =>
    (row.me ? 'Pelaaja' : row.name) + ' ' + (row.t === null ? '–' : fmt(row.t))).join(' · ');
}

function installLavaFriends() {
  const pose = ['x','y','z','vx','vy','vz','face','climbT','climbX','climbY','climbZ',
    'cd','dash','stun','pushedAt','outRt','fellX','fellZ','shoves'];
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  const point = a => Array.isArray(a) && a.length === 3 && a.every(finite);
  const id = i => i ? 'cpu' + i : 'me';
  function capture() {
    return {phase:mode === 'end' ? 'done' : world.ph, level:world.level, seed:world.seed,
      rt:world.rt, sceneTime:clock, chase:window.L3D?.chase || null, soloWon, wonT,
      rows:result?.rows || null,
      kids:world.kids.map(k => ({
        id:k.id, name:k.name, o:k.o, ground:k.ground, out:k.out,
        ...Object.fromEntries(pose.map(key => [key, k[key]]))
      }))};
  }
  function valid(p) {
    if (!Number.isInteger(p.level) || !ROOMS[p.level-1] ||
        !Number.isInteger(p.seed) || p.seed < 0 || p.seed >= 1e9 ||
        !finite(p.rt) || p.rt < -COUNT || p.rt > 86400 ||
        !finite(p.sceneTime) || p.sceneTime < 0 || !finite(p.wonT) || p.wonT < 0 || typeof p.soloWon !== 'boolean' ||
        (p.chase !== null && !(typeof p.chase?.land === 'boolean' &&
          point(p.chase.eye) && point(p.chase.target)))) return false;
    if (world && (world.level !== p.level || world.seed !== p.seed || p.rt < world.rt ||
        p.sceneTime < world.sceneTime || (soloWon && !p.soloWon))) return false;
    if (!Array.isArray(p.kids) || p.kids.length !== FILL_TO ||
        !p.kids.every((k,i) => k?.id === id(i) && typeof k.name === 'string' &&
          typeof k.o === 'string' && typeof k.out === 'boolean' && typeof k.ground === 'boolean' &&
          pose.every(key => finite(k[key])) && (!k.out || k.outRt >= 0 && k.outRt <= p.rt) &&
          (!world?.kids[i].out || k.out && k.outRt === world.kids[i].outRt))) return false;
    if (p.soloWon && !p.kids.slice(1).every(k => k.out)) return false;
    // The result is fixed on the fall, even if another kid falls during the delay.
    if (!p.kids[0].out) {
      return p.rows === null && p.phase === (p.rt < 0 ? 'count' : 'play');
    }
    return ['play','done'].includes(p.phase) && Array.isArray(p.rows) && p.rows.length === FILL_TO &&
      p.rows.every((row,i) => {
        const k = p.kids.find(k => k.id === row?.id);
        if (!k || row.name !== k.name || row.me !== (k.id === 'me') ||
            p.rows.findIndex(r => r?.id === k.id) !== i) return false;
        const t = k.out && k.outRt <= p.kids[0].outRt ? k.outRt : null;
        return row.t === t && (!i || (p.rows[i-1].t ?? Infinity) >= (t ?? Infinity));
      });
  }
  function display(p) {
    const first = !world;
    if (first) world = newWorld(p.level, [], p.seed);
    Object.assign(world, {rt:p.rt, ph:p.phase, sceneTime:p.sceneTime, chase:p.chase,
      kids:p.kids.map((k,i) => ({...k, i, col:i, kind:i ? 'cpu' : 'me'}))});
    me = world.kids[0];
    soloWon = p.soloWon;
    wonT = p.wonT;
    mode = 'watch';
    if (first) window.L3D?.build?.(world);
  }
  function release() {
    stick = jumpPtr = null;
    shoveFlash = 0;
    if (me) { me.jump = false; me.buf = me.ix = me.iz = 0; }
  }
  const friends = installTurnFriends({
    buttons:['go','again','friends','toMenu'], capture, valid, draw:display, release,
    playing:() => mode === 'play' || mode === 'netplay'
  });
  function clear() {
    if (!net && (mode === 'watch' || mode === 'netwait')) showMenu();
  }
  RM.on('leave', clear).on('lobby', clear).on('start', () => {
    release();
    if (!friends.viewing) return;
    hideAll();
    world = me = result = net = null;
    mode = 'netwait';
  });
  return friends;
}
