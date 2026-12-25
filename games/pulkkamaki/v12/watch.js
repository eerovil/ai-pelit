'use strict';
// The spectator needs exact poses, including spins between scoring events.
// Leave out computer plans, collision history and the local event handlers.
function installWinterFriends() {
  let watching = false;
  const phases = ['count', 'run', 'done'];
  const ids = ['me','cpu0','cpu1','cpu2'];
  const pose = ['s','x','y','v','yaw','vy','vxb','airT','steer','flip','spin','roll','tilt',
    'grabT','points','streak','fallT','t'];
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  const numbers = (o, keys) => keys.every(k => finite(o?.[k]));
  function capture() {
    return {phase:mode === 'end' ? 'done' : mode, hill:hill.n, countT, runT, endT, lateT,
      tutorial, steered:teach.steered, swiped:teach.swiped,
      order:result?.rows.map(r => r.id) || null,
      view:camView, chase:V3?.cam || null, sceneTime:V3?.t || 0,
      sleds:sleds.map(({cpu, hitWait, onEvent, outfit, ...s}) => ({...s, o:outfit.id}))};
  }
  function validSled(s, i) {
    return s?.id === ids[i] && typeof s.name === 'string' && typeof s.o === 'string' &&
      numbers(s, pose) && (s.pushT === undefined || finite(s.pushT)) &&
      ['air','grab','fin'].every(k => typeof s[k] === 'boolean') &&
      Array.isArray(s.gifts) && s.gifts.every(Number.isSafeInteger) &&
      Array.isArray(s.jump) && s.jump.every(j => finite(j?.pts) && [...TRICK_IDS,'grab'].includes(j.type)) &&
      (s.trick === null || TRICK_IDS.includes(s.trick?.type) && finite(s.trick.t)) &&
      (s.pop === null || typeof s.pop?.text === 'string' && finite(s.pop.t) && (s.pop.bad === true || finite(s.pop.pts))) &&
      (!me || (s.t >= sleds[i].t && (!sleds[i].fin || s.fin)));
  }
  function valid(w) {
    if (['tutorial','steered','swiped'].some(k => typeof w[k] !== 'boolean')) return false;
    if (w.phase === 'done') {
      if (!Array.isArray(w.order) || w.order.length !== 4 || !ids.every(id => w.order.includes(id))) return false;
    } else if (w.order !== null) return false;
    return phases.includes(w.phase) && Number.isInteger(w.hill) && !!HILLS[w.hill-1] &&
      numbers(w, ['countT','runT','endT','lateT','sceneTime']) && ['fp','back'].includes(w.view) &&
      (w.chase === null || Array.isArray(w.chase) && w.chase.length === 3 && w.chase.every(finite)) &&
      (!me || (hill.n === w.hill && w.runT >= runT && phases.indexOf(w.phase) >= phases.indexOf(mode))) &&
      Array.isArray(w.sleds) && w.sleds.length === ids.length && w.sleds.every(validSled) &&
      (!w.order || w.sleds[0].fin && w.sleds.slice().sort((a,b) => b.points-a.points).every((s,i) => s.id === w.order[i]));
  }
  function draw(w) {
    if (hill.n !== w.hill) hill = buildHill(w.hill);
    mode = w.phase;
    countT = w.countT;
    runT = w.runT;
    endT = w.endT;
    lateT = w.lateT;
    sleds = w.sleds.map(s => ({...s, outfit:outfitOf(s.o)}));
    me = sleds[0];
    me.lesson = {tutorial:w.tutorial, steered:w.steered, swiped:w.swiped};
    me.view = w.view;
    me.chase = w.chase;
    me.sceneTime = w.sceneTime;
    wake();
  }
  function release() {
    pointers.clear();
    steerFinger = null;
    if (me && me.grab) setGrab(me, false, hill);
  }
  function restore() {
    if (!watching) return;
    watching = false;
    if (V3) V3.view = camView;
    lateT = endT = 0;
    showMenu();
  }
  const friends = installTurnFriends({
    buttons:['go','again','friends','toMenu'], capture, valid, draw, release,
    playing:() => !!me && mode !== 'end'
  });
  RM.on('leave', restore).on('lobby', restore).on('start', () => {
    if (!friends.viewing) { release(); return restore(); }
    watching = true;
    hideAll();
    me = null;
    sleds = [];
    mode = 'netwait';
    wake();
  });
  return friends;
}
