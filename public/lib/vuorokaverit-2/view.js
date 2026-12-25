// A private room carries pictures only. The next confirmed start belongs to
// the ordinary game. Keep saves, physics and turn messages out of this path.
window.installTurnFriends = ({capture, valid, draw, release, playing, buttons}) => {
  const R = window.AiPelitRooms;
  const controls = buttons.map(id => document.getElementById(id));
  let play = '', received = 0, sent = 0, previous = '', frame = 0, due = 0;
  let pending, timer, roster, finished = '';
  window.AiPelitGameFriends = installGameFriends(() => R.soloSession || R.round,
    () => playing() && !R.watching, () => { if (!R.watching) release(); });

  function send(to, result) {
    if (!R.soloSession || finished === R.soloSession) return;
    const picture = capture();
    const key = JSON.stringify(picture);
    if (!to && !result && previous === key) return;
    if (!to) previous = key;
    R.send({t:'pic', round:R.soloSession, n:++sent, picture, result}, to);
  }
  function stream(now) {
    frame = 0;
    if (!R.streaming) return;
    if (now >= due) {
      due = now + 50;
      send();
    }
    frame = requestAnimationFrame(stream);
  }
  R.on('peers', () => {
    if (R.streaming && !frame) {
      previous = '';
      frame = requestAnimationFrame(stream);
    }
  });
  R.on('hello', id => {
    if (!R.soloSession) return;
    send(id);
    if (!frame) frame = requestAnimationFrame(stream);
  });
  R.on('message', (m, from) => {
    if (!play || !R.watching || from !== R.hostId || m.t !== 'pic' ||
        m.round !== play || !Number.isSafeInteger(m.n) || m.n <= received ||
        !m.picture || !valid(m.picture)) return;
    const terminal = m.picture.round?.phase === 'end' || m.picture.phase === 'done';
    if (terminal !== !!m.result || (terminal && typeof m.result !== 'string')) return;
    received = m.n;
    if (m.result) {
      const result = document.createElement('strong');
      result.textContent = m.result;
      R.extra(result);
      received = Infinity;
    } else draw(m.picture);
  });

  function reset() {
    play = '';
    received = 0;
    if (!pending) return;
    clearTimeout(timer);
    pending = null;
    controls.forEach(b => b.disabled = false);
  }
  R.on('leave', () => { reset(); R.extra(null); }).on('lobby', reset).on('start', s => {
    reset();
    R.extra(null);
    if (R.watchingSolo && R.watching) play = s.round;
  });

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
    // A hidden phone can lose animation frames before the next stream tick.
    flush() { if (R.streaming) send(); },
    start(local) {
      if (pending || R.watching) return;
      const start = () => {
        previous = '';
        sent = due = 0;
        if (local() !== false) R.beginSolo();
      };
      if (!R.soloSession || !R.shareNext()) return start();
      pending = start;
      roster = connected();
      controls.forEach(b => b.disabled = true);
      timer = setTimeout(fallback, 8000);
    },
    finish(result) {
      if (!R.soloSession || finished === R.soloSession) return;
      if (R.streaming) send(null, result);
      finished = R.soloSession;
      R.endSolo();
    },
    room() {
      if (pending) return;
      R.detachSolo();
      R.open();
    }
  };
};
