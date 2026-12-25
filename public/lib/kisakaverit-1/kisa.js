// A solo meet stays local until the room confirms the NEXT meet. Use the same
// renderer on both phones, but run neither the meet nor the attempt on a viewer.
window.installMeetFriends = (K, capture, restore, release) => {
  const R = window.AiPelitRooms;
  const go = document.getElementById('go'), multi = document.getElementById('multi');
  const label = go.textContent;
  let play = '', received = 0, sent = 0, next = 0, hostBest, phase, finished;
  let pending = null, timer, roster;
  window.AiPelitGameFriends = installGameFriends(() => R.soloSession || R.round,
    () => !!K.comp && !K.ending && !R.watching, () => { if (!R.watching) release(); });

  const phases = new Set(['wait','ready','run','aim','move','push','spin','inrun','pole','air','fly','land','done']);
  const fields = Object.keys(capture());
  function send(to) {
    if (!(to ? R.soloSession : R.streaming) || K.comp?.mode !== 'solo') return;
    R.send({t:'pic', round:R.soloSession, n:++sent, comp:K.comp,
      ending:K.ending, best:K.best, scene:capture()}, to);
  }
  R.on('hello', send);
  R.on('message', m => {
    const c = m.comp, a = m.scene?.th;
    if (!play || !R.watching || m.t !== 'pic' || m.round !== play ||
        !Number.isSafeInteger(m.n) || m.n <= received || c?.mode !== 'solo' ||
        !Number.isSafeInteger(c.seq) || c.seq < 0 || !Array.isArray(c.order) ||
        !Array.isArray(c.recent) || !Array.isArray(c.throwers) || !c.throwers.length ||
        !c.throwers.every(t => t && Array.isArray(K.F.bar ? t.rec : t.marks)) ||
        (K.F.bar && !Array.isArray(c.heights)) || !m.scene ||
        !fields.every(k => Object.hasOwn(m.scene, k)) ||
        (fields.includes('flash') && !m.scene.flash) ||
        (received && (c.seq < K.comp.seq || (K.ending && !c.over)))) return;
    if (c.over) {
      if (!Number.isFinite(m.ending?.t) || !Array.isArray(m.ending.res) ||
          m.ending.res.length !== c.throwers.length) return;
    } else if (m.ending || a?.seq !== c.seq || !phases.has(a.phase) || !Number.isFinite(a.t) ||
               !a.id || a.id !== K.F.current(c)?.id) return;
    received = m.n;
    K.comp = m.comp;
    K.ending = m.ending;
    hostBest = m.best;
    // The height format also keeps the meet for its best-height calculation.
    if (K.F.bar) K.F.c = K.comp;
    restore(m.scene);
  });

  function reset() {
    play = '';
    received = 0;
    clearTimeout(timer);
    pending = null;
    go.disabled = multi.disabled = false;
    go.textContent = label;
  }
  R.on('lobby', reset).on('leave', reset).on('start', s => {
    reset();
    if (R.watchingSolo && R.watching) {
      play = s.round;
    }
  });

  function local(saved) {
    reset();
    R.beginSolo();
    sent = next = 0;
    K.solo(saved);
  }
  const connected = () => R.members.filter(p => p.on).map(p => p.id).join(',');
  function fallback() {
    if (!pending) return;
    const start = pending;
    reset();
    R.detachSolo();
    start();
  }
  R.on('shareFailed', () => {
    if (!pending) return;
    const ids = connected();
    if (ids === roster || !R.shareNext()) return fallback();
    roster = ids;
  });

  return {
    get best() { return play ? hostBest : K.best; },
    get viewing() { return !!play; },
    frame(now) {
      if (!R.streaming) return;
      const key = K.comp.seq + ':' + (K.ending ? 'podium' : capture().th?.phase);
      if (now < next && phase === key) return;
      phase = key;
      next = now + 1000 / 15;
      send();
    },
    skip() {
      if (play) return;
      K.skip();
      if (R.streaming) send();
    },
    finish() {
      if (R.soloSession && finished !== R.soloSession) {
        finished = R.soloSession;
        R.endSolo();
      }
    },
    start(saved, show) {
      if (pending) return;
      const start = () => { local(saved); show(); };
      if (!R.soloSession || !R.shareNext()) return start();
      pending = start;
      roster = connected();
      go.disabled = multi.disabled = true;
      go.textContent = 'Odotetaan…';
      timer = setTimeout(() => { if (pending === start) fallback(); }, 8000);
    },
    room() {
      if (pending) return;
      R.detachSolo();
      R.open();
    }
  };
};
