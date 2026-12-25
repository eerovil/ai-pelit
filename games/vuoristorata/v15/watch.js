// A preview borrows the rider's view, never their level selection or unlocked courses.
function watchRide() {
  let own, track, level, last;
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  function capture() {
    const {mode, level, car, count, crashFrom, crashWhy, crashT} = game;
    return {phase:mode === 'done' ? 'done' : 'active', mode, level, count, look:outfit?.id || null,
      car:{...car, took:[...car.took]},
      crash:mode === 'crash' ? {s:crashFrom.s, v:crashFrom.v, why:crashWhy, t:crashT} : null};
  }
  function valid(w) {
    const c = w.car, f = w.crash;
    if (!['count','ride','crash','done'].includes(w.mode) || w.round !== undefined ||
        w.phase !== (w.mode === 'done' ? 'done' : 'active') ||
        !Number.isSafeInteger(w.level) || w.level < 1 || !finite(w.count) ||
        !(w.look === null || typeof w.look === 'string' && outfitOf(w.look)) ||
        !c || !['s','v','energy','t','over','gv','gs','check','warn'].every(k => finite(c[k])) ||
        c.t < 0 || c.energy < 0 || c.energy > 1 || c.warn < 0 || c.warn > 1 ||
        typeof c.boost !== 'boolean' || typeof c.brake !== 'boolean' ||
        (w.mode === 'done' ? !finite(c.fin) || c.fin !== c.t : c.fin !== null)) return false;
    if (last && (w.level !== last.level || c.t < last.car.t ||
        w.mode === 'count' && (last.mode !== 'count' || w.count > last.count))) return false;
    if (w.mode === 'crash' ? !f || !['loop','air','side'].includes(f.why) ||
        !finite(f.t) || f.t < 0 || f.t > CRASH_WAIT || f.s !== c.s || f.v !== c.v : f !== null) return false;
    if (level !== w.level) { track = makeLevel(w.level); level = w.level; }
    return c.s >= 0 && c.s < track.len && c.check >= 0 && c.check < track.len &&
      Array.isArray(c.took) && c.took.every(i => Number.isInteger(i) && i >= 0 && i < track.pickups.length) &&
      new Set(c.took).size === c.took.length;
  }

  function restore() {
    if (!own) return;
    Object.assign(game, own.game);
    outfit = own.outfit;
    own = last = track = level = null;
    window.dispatchEvent(new Event('asu'));
    window.dispatchEvent(new Event('rata'));
    $('odota').classList.add('hidden');
    show('menu');
  }
  const friends = installTurnFriends({
    buttons:['aja','uudestaan','seuraava','valikkoon','kaverit','edel','seur'],
    playing:() => !['menu','done'].includes(game.mode),
    release:releaseControls, capture, valid,
    draw(w) {
      const first = !last;
      const crashed = w.mode === 'crash' && last?.mode !== 'crash';
      last = w;
      game.mode = w.mode; game.count = w.count; game.level = level; game.track = track;
      game.car = {...w.car, took:new Set(w.car.took)};
      if (w.crash) {
        game.crashFrom = w.crash; game.crashWhy = w.crash.why; game.crashT = w.crash.t;
        if (crashed) crashNotice(w.crash.why);
      } else $('toast').classList.add('hidden');
      if (first) {
        window.dispatchEvent(new Event('rata'));
        $('odota').classList.add('hidden');
        show(null);
        $('ohjaimet').classList.add('hidden');
      }
      if ((outfit?.id || null) !== w.look) {
        outfit = outfitOf(w.look);
        window.dispatchEvent(new Event('asu'));
      }
      lastHud = ''; hud();
    }
  });
  RM.on('leave', restore).on('lobby', restore).on('start', () => {
    restore();
    releaseControls();
    if (!friends.viewing) return;
    own = {game:{...game}, outfit};
    game.mode = 'netwait';
    show(null);
    $('ohjaimet').classList.add('hidden');
    $('odota').classList.remove('hidden');
  });
  return friends;
}
