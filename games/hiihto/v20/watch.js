'use strict';
// The terrain and weather are fixed by level and style. Traffic and snow are not.
function installWinterFriends() {
  let home = null;
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  const numbers = (o, keys) => keys.every(k => finite(o?.[k]));
  const list = (a, check) => Array.isArray(a) && a.every(check);
  const phases = ['count', 'race', 'done'];
  const roads = [undefined, 'edge', 'off', 'walk', 'skison', 'clog', 'on', 'done'];
  const pose = ['z','v','lane','x','lastKick','t','fallT','invT','slipT','sameT','kickAnim','side','grip','drag','clog'];
  function capture() {
    return {phase:mode, level, style, clock, countT, lat:cam.lat, passes, falls,
      stars:result?.stars ?? null,
      skier:{...P, o:outfit?.id || null}, snow, popups, bubbles,
      traffic:npcs.filter(s => s.z >= P.z - 30 && s.z <= P.z + 170)};
  }
  function valid(w) {
    const p = w.skier;
    if (!phases.includes(w.phase) || !Number.isSafeInteger(w.level) || w.level < 1 ||
        !['perinteinen','luistelu'].includes(w.style) || !numbers(w, ['clock','countT','lat','passes','falls']) ||
        !numbers(p, pose) || p.style !== w.style || !roads.includes(p.road) ||
        typeof p.vMode !== 'boolean' || typeof p.hold !== 'boolean' ||
        !(p.o === null || typeof p.o === 'string') ||
        !Number.isInteger(p.wax) || !waxList(w.style)[p.wax]) return false;
    if (w.phase === 'done' ? !Number.isInteger(w.stars) || w.stars < 0 || w.stars > 3 : w.stars !== null) return false;
    if (mode !== 'netwait' && (w.level !== level || w.style !== style || w.clock < clock ||
        p.t < P.t || phases.indexOf(w.phase) < phases.indexOf(mode))) return false;
    return w.snow?.length === 70 && list(w.snow, s => Array.isArray(s) && s.length === 3 &&
      s.every(finite) && s[2] >= 0.5 && s[2] <= 1.5) &&
      list(w.traffic, s => numbers(s, ['z','x','ph','v']) &&
        ['mummo','vasta','luistelija'].includes(s.kind) &&
        typeof s.coat === 'string' && typeof s.hat === 'string') &&
      list(w.bubbles, b => finite(b?.t) && typeof b.text === 'string' && numbers(b.o,['x','z'])) &&
      list(w.popups, p => finite(p?.t) && typeof p.text === 'string' && typeof p.col === 'string');
  }
  function drawView(w) {
    if (mode === 'netwait') {
      style = w.style;
      level = w.level;
      buildCourse(level);
    }
    mode = w.phase;
    clock = w.clock;
    countT = w.countT;
    cam.lat = w.lat;
    passes = w.passes;
    falls = w.falls;
    // Keep the skier's object identity for the 3D rig.
    Object.assign(P, {road:undefined}, w.skier);
    npcs = w.traffic;
    snow = w.snow;
    bubbles = w.bubbles;
    popups = w.popups;
  }
  function release() {
    touches.clear();
    asuTap = friendsTap = null;
  }
  function restore() {
    if (!home) return;
    level = home.level;
    style = home.style;
    home = null;
    newRace();
  }
  const friends = installTurnFriends({
    buttons:[], capture, valid, draw:drawView, release,
    playing:() => !!net || mode === 'race' || mode === 'count'
  });
  RM.on('leave', restore).on('lobby', restore).on('start', () => {
    if (!friends.viewing) { release(); return restore(); }
    home = {level, style};
    release();
    mode = 'netwait';
  });
  return friends;
}
