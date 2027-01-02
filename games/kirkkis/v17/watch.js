'use strict';
// Kirkkis v16 (#988): a friend watches a solo round from the player's own view, and plays from the
// next round. The player's phone says only what its own screen shows: anyone behind a wall, outside
// the picture or deep in a bush has no place in the message. The viewer never works that out itself.
// Loaded before the game's own script, whose globals it uses once a round is on.
const soloView = (() => {
  const R = window.AiPelitRooms;
  const here = () => R.joined && R.members.some(m => m.on && m.id === R.hostId);
  let got = null, cast = '', camera = null;

  // ----- The player's phone -----
  // Does any part of p show in the picture? cameraSees(), for names and signs, asks only about the head.
  function pictured(p) {
    const eye = G3D.cam.position, away = Math.atan2(p.y - eye.z, p.x - eye.x) + Math.PI / 2;
    return [0.1, 0.7, 1.25].some(h => [-0.3, 0, 0.3].some(side => {
      const q = { x: p.x + Math.cos(away) * side, y: p.y + Math.sin(away) * side }, s = G3D.project(q.x, q.y, h);
      return s && s.x > -8 && s.x < W + 8 && s.y > -8 && s.y < H + 8 && overLow(q, h);
    }));
  }
  // Steps heard behind a wall show where they are, but outside the picture only which way.
  function heardAt(f) {
    const s = spotOn(f, 0.1);
    return s.a === undefined ? [f.x, f.y, f.t] : [s.a, null, f.t];
  }
  function capture() {
    const blind = phase === 'count' && seeker === player;
    // Nothing is seen before the round's first picture, nor behind shut eyes.
    const dark = blind || !G3D.ok || !shownNow, known = dark ? [player] : shownNow;
    const place = p => {
      if (!known.includes(p) && (dark || inBush(p) || !pictured(p))) return null;
      const g = G3D.rigs.get(p) || {};
      return [p.x, p.y, p.a, known.includes(p) ? 1 : 0, g.go || 0, g.low || 0, g.phase || 0];
    };
    return { phase, map: mapId, mode, s: AiPelitSulava.now(), tm: timer, sl: seekLeft, sk: people.indexOf(seeker), time,
      back: G3D.ready ? G3D.back() : 0, breath: player.breath, winded: player.winded, msg, msgT: Math.max(0, msgT), prints: dark ? [] : prints.map(heardAt),
      who: people.map(p => {
        const at = place(p), heard = p.bt > 0 && (known.includes(p) || p === seeker);
        return { n: p.name, c: p.color, st: p.st, f: at && p.freeze > 0 ? p.freeze : 0, say: heard ? p.bubble : '', bt: heard ? p.bt : 0, at };
      }) };
  }

  // ----- The viewer's phone -----
  const num = (n, lo = -1e7, hi = 1e7) => Number.isFinite(n) && n >= lo && n <= hi;
  const text = (s, n) => typeof s === 'string' && s.length <= n;
  function valid(m) {
    const map = typeof m.map === 'string' && Object.hasOwn(MAPS, m.map) && MAPS[m.map];
    const inside = a => num(a[0], 0, map.w) && num(a[1], 0, map.h);
    return !!map && here() && ['count', 'seek', 'end', 'done'].includes(m.phase) && MODE_IDS.includes(m.mode) &&
      num(m.s) && num(m.tm) && (m.sl === null || num(m.sl)) && num(m.time) && num(m.back, 0, 10) && num(m.breath, 0, 1) &&
      typeof m.winded === 'boolean' && text(m.msg, 200) && num(m.msgT, 0) &&
      Array.isArray(m.prints) && m.prints.length <= 100 && m.prints.every(f => Array.isArray(f) && (f[1] === null ? num(f[0]) : inside(f)) && num(f[2])) &&
      Array.isArray(m.who) && m.who.length === SOLO.length && Number.isInteger(m.sk) && !!m.who[m.sk] && Array.isArray(m.who[0].at) &&
      m.who.every(p => p && text(p.n, 40) && COLORS.includes(p.c) && ['hiding', 'spotted', 'saved', 'caught', 'count', 'seek'].includes(p.st) &&
        num(p.f, 0) && text(p.say, 300) && num(p.bt, 0) &&
        (p.at === null || (Array.isArray(p.at) && p.at.length === 7 && p.at.every(n => num(n)) && inside(p.at))));
  }
  function draw(m) {
    const key = JSON.stringify([m.map, m.mode, m.who.map(p => [p.n, p.c])]);
    if (!got || key !== cast) {
      cast = key; camSnap = true;
      loadMap(m.map); mode = m.mode;
      people = m.who.map((p, i) => person(p.n, p.c, !i));
      player = people[0]; bots = [];
      camera = AiPelitSulava.track({ keys: ['back', 'time'], extra: 0 });
    }
    got = m;
    phase = m.phase; timer = m.tm; seekLeft = m.sl; msg = m.msg; msgT = m.msgT;
    prints = m.prints.map(([x, y, t]) => y === null ? { edge: x, t } : { x, y, t });
    player.breath = m.breath; player.winded = m.winded;
    setIt(people[m.sk]);
    camera.push(m.s, m);
    m.who.forEach((q, i) => {
      const p = people[i], was = p.at;
      p.st = q.st; p.freeze = q.f; p.bubble = q.say; p.bt = q.bt; p.at = q.at;
      if (!q.at) return;
      const [x, y, a, , go, low, stride] = q.at;
      // Someone coming into view stands where they are now, as they are now: no glide from where they were.
      if (!was) { Object.assign(p, { x, y, a }); p.rig = { x, y, go, low, phase: stride }; }
      p.tr[was ? 'push' : 'snap'](m.s, { x, y, a });
    });
  }
  const V = installTurnFriends({ capture, valid, draw, release: () => letGo(), buttons: ['hide', 'seek', 'multi'],
    playing: () => !!R.soloSession && (phase === 'count' || phase === 'seek') });
  R.on('start', () => { got = null; });

  return {
    get viewing() { return V.viewing; },
    get streaming() { return !!R.streaming; },
    // Friends who watched wait for the next round.
    get waiting() { return R.soloSession && R.joined ? R.members.filter(m => m.on && m.id !== R.me) : []; },
    share: V.start, finish: V.finish, room: V.room,
    // One frame of watching: nothing is played here, only the places heard glide.
    frame() {
      if (!here()) got = null;
      if (!got) { phase = 'wait'; return; }
      for (const p of people) if (p.at) Object.assign(p, p.tr.at());
      const c = camera.at(); player.back = c.back; time = c.time;
    },
    // Who stands in the picture, and whose name and sign show.
    figures: () => people.filter(p => p.at),
    shown: () => people.filter(p => p.at && p.at[3]),
  };
})();
