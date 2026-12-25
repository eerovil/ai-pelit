// Both sports already have complete room snapshots. Keep the private viewer
// out of their guest loops (local controls, prediction and score handling).
window.installBallFriends = options => {
  const R = window.AiPelitRooms;
  const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  const index = (i, n) => Number.isInteger(i) && i >= 0 && i < n;
  let previous, tracks = [];
  const friends = installTurnFriends({
    ...options,
    valid(s) {
      return s.phase === s.st && Number.isSafeInteger(s.lv) && s.lv > 0 &&
        numbers([s.ck, s.time, s.pt, s.shake], 4) && numbers(s.sc, 2) &&
        s.sc.every(v => Number.isSafeInteger(v) && v >= 0) &&
        Array.isArray(s.tx) && s.tx.every(a => Array.isArray(a) && a.length === 5 &&
          numbers([a[0], a[1], a[4]], 3) && typeof a[2] === 'string' && typeof a[3] === 'string') &&
        Array.isArray(s.p) && numbers(s.b, 5) && options.valid(s, numbers, index);
    },
    draw(s) {
      const reset = !previous || previous.p.length !== s.p.length ||
        (s.st !== previous.st && (s.st === 'serve' || s.st === 'kickoff'));
      const bodies = options.draw(s, reset);
      if (reset) tracks = bodies.map(body => ({
        body, track: AiPelitSulava.track({keys: 'z' in body ? ['x','y','z'] : ['x','y'], extra: 0})
      }));
      for (const {body, track} of tracks) track.push(s.ck, body);
      previous = s;
    }
  });
  function clear() {
    previous = null;
    tracks = [];
    options.release();
  }
  R.on('start', clear).on('lobby', clear).on('leave', clear);
  return Object.assign(friends, {
    release: options.release,
    // Smooth only between received poses. Restore the exact latest values
    // afterwards so a missing packet never advances the match.
    paint(draw) {
      if (!previous) return;
      const saved = tracks.map(({body, track}) => {
        const {x, y, z} = body;
        Object.assign(body, track.at());
        return z === undefined ? {x, y} : {x, y, z};
      });
      draw();
      tracks.forEach(({body}, i) => Object.assign(body, saved[i]));
    }
  });
};
