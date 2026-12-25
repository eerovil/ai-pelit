'use strict';

function raceSummary(rows) {
  return (rows[0].fin === null ? 'Aika loppui! ' : '🏆 ') + rows.map((r,i) =>
    (i + 1) + '. ' + (r.id === 'me' ? 'Pelaaja' : r.name) + ' ' +
    (r.fin === null ? '–' : fmt(r.fin))).join(' · ');
}

function installRaceFriends() {
  const pose = ['x','y','z','vx','vy','vz','ph','stun','fall','best','heading'];
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  function capture() {
    return {phase:race.phase, course:course.id, clock:race.clock, cdT:race.cdT,
      firstFin:race.firstFin, late:race.late, camY, chase:window.K3D?.chase || null,
      texts, outfit:outfit?.id || '', order:race.results?.map(r => r.id) || null,
      runners:race.runners.map(r => ({
        id:r.id, name:r.name, cp:r.cp, fin:r.fin,
        ...Object.fromEntries(pose.map(key => [key, r[key] ?? 0]))
      }))};
  }
  function valid(p) {
    const track = RADAT.find(c => c.id === p.course);
    if (!track || !['cd','run','done'].includes(p.phase) || !finite(p.clock) ||
        p.clock < 0 || p.clock > track.limit + 1 || !finite(p.cdT) || p.cdT < 0 ||
        p.cdT > 3.1 || (p.phase === 'cd' && (p.clock || p.cdT >= 3)) ||
        (p.firstFin !== null && (!finite(p.firstFin) || p.firstFin < 0 || p.firstFin > p.clock)) ||
        p.late !== 30 || typeof p.outfit !== 'string' || !finite(p.camY) ||
        !(p.chase === null || Array.isArray(p.chase) && p.chase.length === 2 && p.chase.every(finite)) ||
        !Array.isArray(p.texts) || !p.texts.every(t => typeof t?.s === 'string' &&
          finite(t.t) && t.t >= 0 && t.t < 1.2 && (t.col === undefined || typeof t.col === 'string'))) return false;
    if (race && (track !== course || p.clock < race.clock ||
        (race.firstFin !== null && p.firstFin !== race.firstFin) || p.cdT < race.cdT ||
        (race.phase === 'run' && p.phase === 'cd'))) return false;
    if (!Array.isArray(p.runners) || p.runners.length !== 8 ||
        !p.runners.every((r,i) => r?.id === (i ? 'b'+(i-1) : 'me') && typeof r.name === 'string' &&
          pose.every(key => finite(r[key])) && Number.isInteger(r.cp) && r.cp >= 0 && r.cp < track.cps.length &&
          r.stun >= 0 && r.fall >= 0 && r.ph >= 0 &&
          (r.fin === null || finite(r.fin) && r.fin >= 0 && r.fin <= p.clock + 0.005) &&
          (!race || race.runners[i].fin === null || r.fin === race.runners[i].fin))) return false;
    if ((p.firstFin !== null) !== p.runners.some(r => r.fin !== null) ||
        (p.phase === 'done') !== over(p, track.limit, [p.runners[0]])) return false;
    if (p.phase !== 'done') return p.order === null;
    const sorted = p.runners.slice().sort((a,b) => ahead(a,b) ? -1 : ahead(b,a) ? 1 : 0);
    return Array.isArray(p.order) && p.order.length === 8 && sorted.every((r,i) => r.id === p.order[i]);
  }
  function display(p) {
    if (!race) {
      useCourse(p.course, true);
      race = {mode:'watch', runners:p.runners.map(() => ({}))};
    }
    Object.assign(race, {phase:p.phase, clock:p.clock, cdT:p.cdT, firstFin:p.firstFin,
      late:p.late, chase:p.chase});
    // The 3D renderer keys the models by runner object.
    p.runners.forEach((r,i) => {
      const target = race.runners[i];
      for (const key of pose) target[key] = r[key];
      Object.assign(target, {id:r.id, name:r.name, cp:r.cp, fin:r.fin, bot:i !== 0,
        color:COLORS[i], kind:i ? 'cpu' : 'me', o:i ? '' : p.outfit});
    });
    me = race.runners[0];
    camY = p.camY;
    texts = p.texts;
  }
  function release() {
    stick = null;
    keys = {};
    setStick();
    jumpFlash = 0;
    if (me) me.jq = 0;
  }
  const friends = installTurnFriends({
    buttons:['go','multi','course-prev','course-next','asu'], capture, valid, draw:display, release,
    playing:() => !!race && race.phase !== 'done'
  });
  function clearView() {
    if (race?.mode !== 'watch') return;
    useCourse(load('rata','main'), true);
    texts = [];
    camY = 0;
  }
  R.on('leave', clearView).on('lobby', clearView).on('start', () => {
    clearView();
    release();
    if (!friends.viewing) return;
    race = me = null;
    texts = [];
    menu.classList.add('hidden');
  });
  return friends;
}
