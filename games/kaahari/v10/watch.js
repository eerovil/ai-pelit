// The room stream owns delivery and replay. No kart on this phone is a driver.
function watchKarts() {
  const pose = ['x','y','a','v','z','yaw','spinA','spin','drift','dTime','boost','shield','fruit','prog','lap','s'];
  const numbers = (o, keys) => keys.every(k => Number.isFinite(o?.[k]) && Math.abs(o[k]) <= Number.MAX_SAFE_INTEGER);
  const scene = ['t','cdT','camA','msgT'];
  const phases = ['cd','run','done','over'];
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
  const objects = a => a.map(({x,y,t}) => ({x,y,t}));

  function capture() {
    // The host keeps driving for 2.5 seconds after crossing the line.
    const {phase, tr, msg, karts, crates, fruits, bombs, tnts, sparks} = race;
    return {phase:phase === 'over' ? 'done' : 'active', ph:phase, tr, msg, ...pick(race, scene),
      karts:karts.map(k => ({...pick(k, pose), id:k.id, name:k.name, item:k.item, fin:k.fin})),
      crates:objects(crates), fruits:objects(fruits), bombs:objects(bombs), tnts:objects(tnts), sparks:objects(sparks)};
  }

  function valid(w) {
    const track = TRACKS[w.tr];
    if (!Number.isInteger(w.tr) || !track || !phases.includes(w.ph) || w.round !== undefined ||
        w.phase !== (w.ph === 'over' ? 'done' : 'active') || !numbers(w, scene) ||
        w.t < 0 || w.cdT < 0 || typeof w.msg !== 'string') return false;
    if (race?.mode === 'watch' && (w.tr !== race.tr || w.t < race.t ||
        phases.indexOf(w.ph) < phases.indexOf(race.phase) || w.cdT < race.cdT)) return false;
    if (!Array.isArray(w.karts) || w.karts.length !== KARTS || !w.karts.every((k,i) =>
        numbers(k, pose) && k.id === (i ? 'b'+i : 'me') && typeof k.name === 'string' &&
        (k.item === null || typeof k.item === 'string' && Object.hasOwn(ITEMS,k.item)) &&
        Number.isInteger(k.lap) && k.lap >= 0 && k.lap <= LAPS && [-1,0,1].includes(k.drift) &&
        (k.fin === null || Number.isFinite(k.fin) && k.fin >= 0))) return false;
    return (w.karts[0].fin !== null) === (w.ph === 'done' || w.ph === 'over') &&
      w.crates?.length === track.crates.length * 4 && w.fruits?.length === track.fruit.length * 5 &&
      [w.crates,w.fruits,w.bombs,w.tnts,w.sparks].every(a =>
        Array.isArray(a) && a.every(o => numbers(o, ['x','y','t'])));
  }

  return installTurnFriends({
    buttons:['go','multi'], playing:() => !!race && race.phase !== 'over',
    release() { fingers.clear(); syncInput(); input.steer = 0; },
    capture, valid,
    draw(w) {
      if (T !== TRACKS[w.tr] || race?.mode !== 'watch') {
        T = TRACKS[w.tr]; paintTrack(T); scenery = plantScenery(T); skyRows = null;
      }
      race = {...w, mode:'watch', phase:w.ph};
      race.karts.forEach((k,i) => { k.color = COLORS[i % COLORS.length]; k.i = i; });
      me = race.karts[0];
    }
  });
}
