// A solo meet stays local until the room confirms the NEXT meet. Use the same
// renderer on both phones, but run neither the meet nor the attempt on a viewer.
window.installMeetFriends = (K, capture, restore, release) => {
  const R = window.AiPelitRooms;
  const go = document.getElementById('go'), multi = document.getElementById('multi');
  const label = go.textContent;
  let play = '', received = 0, sent = 0, next = 0, ownBest;
  let pending = null, timer, roster;
  window.AiPelitGameFriends = installGameFriends(() => K.comp, () => !!K.comp && !K.ending, release);

  function send(to) {
    if (!R.streaming || K.comp?.mode !== 'solo') return;
    R.send({t:'meet', round:R.streaming, n:++sent, comp:K.comp,
      ending:K.ending, best:K.best, scene:capture()}, to);
  }
  R.on('hello', send);
  R.on('message', m => {
    if (!play || !R.watching || m.t !== 'meet' || m.round !== play ||
        !Number.isSafeInteger(m.n) || m.n <= received || m.comp?.mode !== 'solo' ||
        !Array.isArray(m.comp.throwers) || !m.scene ||
        (received && m.comp.seq < K.comp.seq) ||
        (m.comp.over ? !m.ending : m.scene.th?.seq !== m.comp.seq)) return;
    received = m.n;
    K.comp = m.comp;
    K.ending = m.ending;
    K.best = m.best;
    // The height format also keeps the meet for its best-height calculation.
    if (K.F.bar) K.F.c = K.comp;
    restore(m.scene);
  });

  function reset() {
    if (play) K.best = ownBest;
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
      ownBest = K.best;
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
    get viewing() { return !!play; },
    frame(now) {
      if (!R.streaming || now < next) return;
      next = now + 1000 / 15;
      send();
    },
    finish() {
      if (R.soloSession) R.endSolo();
    },
    start(saved, show) {
      if (pending) return;
      const start = () => { local(saved); show(); };
      if (!R.soloSession || !R.shareNext()) return start();
      pending = start;
      roster = connected();
      go.disabled = multi.disabled = true;
      go.textContent = 'Odotetaan…';
      timer = setTimeout(fallback, 8000);
    },
    room() {
      R.detachSolo();
      R.open();
    }
  };
};
