// The local race keeps all four lanes. A viewer paints the host's lanes directly,
// without the ordinary room's player assignment, extrapolation or score handling.
window.installRaceFriends = (capture, restore, start, carrying) => {
  const R = window.AiPelitRooms;
  const go = document.getElementById('go'), multi = document.getElementById('multi');
  const label = go.textContent;
  let play = '', received = 0, sent = 0, next = 0, phase, pending = null, timer, roster;
  window.AiPelitGameFriends = installGameFriends(() => R.soloSession || R.round,
    () => !!capture().race && !R.watching, () => {});

  const lanes = ['a', 'me', 'b', 'c'];
  const numbers = ['x','y','v','vy','foot','stum','hits','down','ph','card'];
  if (carrying) numbers.push('s','drops','downT','holdT');
  const finite = n => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;
  function validRunner(r, i) {
    return r?.id === lanes[i] && r.kind === (i === 1 ? 'me' : 'cpu') &&
      typeof r.name === 'string' && typeof r.color === 'string' &&
      (r.asu === null || typeof r.asu === 'string') && (!carrying || r.wife === i) &&
      Number.isInteger(r.card) && r.card >= 0 && r.card <= 2 && numbers.every(k => finite(r[k])) && (r.fin === null || finite(r.fin));
  }
  function valid({race:r, flash, warn, texts}) {
    if (r?.mode !== 'solo' || !['cd','false','run','done'].includes(r.phase) ||
        !finite(r.clock) || !finite(r.cdT) || !finite(r.fsT) || !finite(r.doneT) ||
        !Array.isArray(r.runners) || r.runners.length !== 4 || !r.runners.every(validRunner) ||
        !finite(warn) || !lanes.slice(0, carrying ? 4 : 3).every((_, i) => finite(flash?.[i+1])) ||
        !Array.isArray(texts) || !texts.every(t => finite(t?.t) && typeof t.s === 'string')) return false;
    if (!carrying && (![100,200,400].includes(r.dist) || typeof r.hurdles !== 'boolean')) return false;
    if (r.phase === 'false' ? !r.runners.some(p => p.id === r.fs?.id && p.card && p.card === r.fs.card)
                            : r.fs !== null) return false;
    if (r.phase !== 'done') return r.results === null;
    return Array.isArray(r.results) && r.results.length === 4 &&
      Number.isInteger(r.mine) && r.results[r.mine]?.id === 'me' &&
      r.runners.every(p => r.results.some(row => row?.id === p.id && row.name === p.name &&
        row.color === p.color && row.dq === (p.card >= 2) &&
        (!carrying || (row.drops === p.drops && row.est === (!row.dq && p.fin === null))) &&
        (carrying && row.est ? finite(row.fin) : row.fin === p.fin)));
  }

  function send(to) {
    if (!(to ? R.soloSession : R.streaming)) return;
    const scene = capture();
    if (scene.race?.mode !== 'solo') return;
    // Leave out prediction tracks, future CPU actions and the starter's gun time.
    const {runners, gunAt, ...state} = scene.race;
    state.runners = runners.map(({tr, ai, ...pose}) => pose);
    R.send({t:'race', round:R.soloSession, n:++sent, ...scene, race:state}, to);
  }
  R.on('hello', send);
  R.on('message', (m, from) => {
    if (!play || !R.watching || from !== R.hostId || m.t !== 'race' || m.round !== play ||
        !Number.isSafeInteger(m.n) || m.n <= received || !valid(m)) return;
    const old = capture().race;
    if (old && (old.clock > m.race.clock ||
        (old.phase === 'run' && !['run','done'].includes(m.race.phase)) ||
        old.runners.some((p,i) => p.card > m.race.runners[i].card) || (old.phase === 'done' && m.race.phase !== 'done'))) return;
    received = m.n;
    restore(m);
  });

  function reset() {
    clearTimeout(timer);
    play = '';
    received = 0;
    pending = null;
    go.disabled = multi.disabled = false;
    go.textContent = label;
  }
  R.on('lobby', reset).on('leave', reset).on('start', s => {
    reset();
    if (R.watchingSolo && R.watching) play = s.round;
  });

  function local() {
    reset();
    R.beginSolo();
    sent = next = 0;
    start();
  }
  function fallback() {
    if (!pending) return;
    R.detachSolo();
    local();
  }
  const connected = () => R.members.filter(p => p.on).map(p => p.id).join(',');
  R.on('shareFailed', () => {
    if (!pending) return;
    const ids = connected();
    if (ids === roster || !R.shareNext()) return fallback();
    roster = ids;
  });

  return {
    frame(now) {
      if (!R.streaming) return;
      const current = capture().race?.phase;
      if (now < next && current === phase) return;
      phase = current;
      next = now + 1000 / 15;
      send();
    },
    finish() {
      if (R.soloSession && R.soloPhase !== 'results') R.endSolo();
    },
    start() {
      if (pending) return;
      if (!R.soloSession || !R.shareNext()) return local();
      roster = connected();
      const request = pending = {};
      go.disabled = multi.disabled = true;
      go.textContent = 'Odotetaan…';
      timer = setTimeout(() => { if (pending === request) fallback(); }, 8000);
    },
    room() {
      if (pending) return;
      R.detachSolo();
      R.open();
    }
  };
};
