'use strict';
// Unpack only a complete pose. No room role, input prediction or saved
// walk belongs to this phone until a confirmed shared start.
function installWalkView() {
  let pose = null;
  const tracks = new Map();
  const row = (a, n) => Array.isArray(a) && a.length === n;
  const nums = (a, n) => row(a, n) && a.every(Number.isFinite);
  function valid(m) {
    if (!connected() || (pose && (pose.seed !== m.sd || pose.level !== m.lv)) ||
        !Number.isInteger(m.lv) || !LEVELS[m.lv-1] || !Number.isSafeInteger(m.sd) ||
        !['count','play','over'].includes(m.ph) ||
        m.phase !== (m.ph === 'over' ? 'done' : m.ph) ||
        !nums([m.tt,m.cd,m.he,m.pn], 4) || !Number.isInteger(m.he) ||
        typeof m.fit !== 'string' || typeof m.sm !== 'string') return false;
    const people = soloPeople(m.lv), w = newWalk(m.lv, m.sd, people);
    const dog = i => Number.isInteger(i) && i >= 0 && i < w.dogs.length;
    if (m.he < 0 || m.he > w.max || !nums(m.k,14) ||
        !row(m.who, w.dogs.length+1) || !people.every((p,i) => {
          const a = m.who[i];
          return row(a,3) && a[0] === p.id && a[1] === p.name && a[2] === p.cpu;
        }) ||
        !row(m.d,w.dogs.length) || !m.d.every(a => row(a,20) &&
          nums(a.slice(0,18),18) && typeof a[18] === 'string' &&
          Array.isArray(a[19]) && a[19].every(q => nums(q,3) && w.posts[q[0]])) ||
        !row(m.hg,w.hogs.length) || !m.hg.every(a => a === 0 || nums(a,2)) ||
        !row(m.ch,w.choc.length) || !m.ch.every(n => [0,1,2].includes(n)) ||
        ![0,1].includes(m.hm) || /[^01]/.test(m.sm) || m.sm.length !== w.smells.length ||
        !row(m.sq,w.squirrels.length) || !m.sq.every(a => row(a,2) && (a[0] === -1 || dog(a[0])) && Number.isFinite(a[1])) ||
        !row(m.pa,w.passers.length) || !m.pa.every(a => row(a,2) && Number.isFinite(a[0]) && Array.isArray(a[1]) && a[1].every(dog)) ||
        !Array.isArray(m.po) || !m.po.every(a => nums(a,3)) ||
        !row(m.tw,Object.keys(w.twist).length) || !m.tw.every(a => nums(a,2))) return false;
    unpackWalk(w,m);
    m.pose = w;
    return true;
  }
  const connected = () => RM.joined && RM.members.some(m => m.id === RM.hostId && m.on);
  const view = installTurnFriends({
    buttons:['go','again','friends','toMenu'], playing, release:letGo, valid,
    capture:() => ({...packWalk(world), fit:outfit?.id || '', phase:world.ph === 'over' ? 'done' : world.ph}),
    draw(m) {
      if (!world || world.ph !== m.ph || world.walker.falls !== m.k[8]) tracks.clear();
      world = pose = m.pose;
      for (const o of figures(world)) {
        if (!tracks.has(o.id)) tracks.set(o.id, SU.track({
          keys:['x','y','face'], angles:['face'], jump:3, extra:0
        }));
        tracks.get(o.id).push(world.t,{x:o.x,y:o.y,face:o.face % (2*Math.PI)});
      }
      me = world.walker;
      view.fit = m.fit;
      mode = 'watch';
      wake();
    }
  });
  view.check = () => {
    if (!connected()) world = me = null;
    if (world) for (const o of figures(world)) o.draw = tracks.get(o.id).at();
  };
  RM.on('peers',() => { if (view.viewing) view.check(); });
  function clear() {
    if (mode !== 'watch' && !pose) return;
    tracks.clear();
    world = me = pose = null;
    mode = 'menu';
    wake();
  }
  RM.on('leave',clear).on('lobby',clear).on('start',() => {
    clear();
    if (!view.viewing) return;
    hideAll();
    letGo();
    world = me = net = result = seen = null;
    pops = [];
    mode = 'watch';
    wake();
  });
  return view;
}
