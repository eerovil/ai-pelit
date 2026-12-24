'use strict';
// Each phone owns its climb. Only the host advances the shared route clock independently.
// Nothing in a room replaces the solo climb, even when the page is hidden or reloaded.
const climbRoom = (() => {
  const R = AiPelitRooms;
  let round = null, solo, players, hostTime, received, elapsed, nextSend, news;
  const active = () => round !== null;
  const celebrating = () => active() && news.length > 0;
  const clock = () => hostTime + (R.paused ? 0 : clamp(AiPelitSulava.now() - received, 0, 0.15));
  const present = () => [...players.values()].filter(p => !p.away);
  const finished = () => present().filter(p => p.done).length;
  const extra = ['ground', 'stun', 'climbT', 'cdx', 'cdy', 'cdz', 'on', 'calm', 'air', 'face'];
  function sample() {
    const pos = packGame(game);
    for (const k of extra) pos[k] = game[k];
    pos.face = G3D.face ?? game.yaw + Math.PI;
    return { pos, stamp: elapsed, fit: outfit?.id };
  }
  function accept(p, s) {
    if (!s || !Number.isFinite(s.stamp) || !unpackGame(s.pos)) return;
    const g = s.pos;
    if (typeof g.ground !== 'boolean' || !extra.slice(1).every(k => Number.isFinite(g[k])) ||
        !Number.isInteger(g.on) || g.on < -1 || g.on >= WORLD.things.length) return;
    if (p.spot && s.stamp <= p.spot.stamp) return;
    if (g.won && (g.won < 0 || g.won > g.t + 1 || g.y < TOP - 0.1 || !g.ground ||
        WORLD.things[g.on]?.rest !== STRETCHES.length)) return;
    if (R.isHost && g.t > game.t + 1) return;
    // Forward only the known fields. One oversized guest packet must not crowd out the room.
    const pos = Object.fromEntries([...KEEP, ...extra].map(k => [k, g[k]]));
    const fit = typeof s.fit === 'string' && s.fit.length <= 64 ? s.fit : 'haalari';
    p.spot = { pos, fit, stamp: s.stamp };
    if (p.id !== R.me) p.track.push(s.stamp, pos);
    if (!p.done && g.won > 0) {
      p.done = true;
      news.push({ name: p.name, t: 3 });
      sfx('onnistui', p.id === R.me ? 0.3 : 0.08);
    }
  }
  function leave() {
    if (!active()) return;
    game = solo;
    round = players = last = null;
    taught = !!load('osattu', false);
    showMenu(false);
  }
  function finish(names) {
    leave();
    sfx('voitto', 0.3);
    R.backToRoom('🎉 Kaikki perillä! ' + names.join(', '), 'win');
  }
  function broadcast(to) {
    const list = present();
    if (!R.paused && list.every(p => p.done)) {
      const names = list.map(p => p.name);
      R.deliver({ t: 'summit', round, names });
      R.endRound();
      finish(names);
      return;
    }
    R.send({ t: 'climb', round, time: game.t,
      rows: list.map(p => ({ id: p.id, spot: p.spot, done: p.done })) }, to);
  }
  R.on('start', s => {
    if (s.over) { leave(); return; }
    hush();
    if (!active()) solo = game;
    round = s.round;
    players = new Map(s.players.map(p => [p.id, { ...p, track: AiPelitSulava.track({
      keys: ['x', 'y', 'z', 'vx', 'vy', 'vz', 'climbT', 'face', 't'], jump: 7
    }) }]));
    news = [];
    elapsed = nextSend = 0;
    hostTime = s.host ? 0 : null;
    play(true);
    const offset = (s.players.findIndex(p => p.id === R.me) - (s.players.length - 1) / 2) * 1.6;
    game.x += WORLD.route[0].cos * offset;
    game.z -= WORLD.route[0].sin * offset;
  });
  R.on('message', (m, from) => {
    if (!R.isHost && m.t === 'summit' && m.round === R.round) return finish(m.names);
    if (!active() || m.round !== round) return;
    if (R.isHost) {
      const p = players.get(from);
      if (p && !p.away && m.t === 'spot') accept(p, m.spot);
      return;
    }
    if (m.t !== 'climb') return;
    const first = hostTime === null;
    hostTime = m.time;
    received = AiPelitSulava.now();
    for (const p of players.values()) p.away = true;
    for (const row of m.rows) {
      const p = players.get(row.id);
      p.away = false;
      accept(p, row.spot);
      p.done = row.done;
      if (first && p.id === R.me && p.spot) {
        for (const k of [...KEEP, ...extra]) if (k !== 'face') game[k] = p.spot.pos[k];
        elapsed = p.spot.stamp;
      }
    }
  });
  R.on('hello', id => { if (active() && R.isHost) broadcast(id); });
  R.on('continue', ids => {
    if (!active()) return;
    for (const id of ids) if (players.has(id)) players.get(id).away = true;
    broadcast();
  });
  R.on('back', id => { if (active() && players.has(id)) players.get(id).away = false; });
  for (const event of ['lobby', 'menu', 'leave']) R.on(event, leave);

  function advance(dt) {
    if (!active()) return dt;
    if (R.paused || hostTime === null || (!R.isHost && AiPelitSulava.now() - received > 0.5)) {
      letGo(); acc = game.want = 0; game.held = false;
      return 0;
    }
    if (!R.isHost) {
      // Correct platform phase without simulating a burst of missed jumps after a stall.
      // Carry a standing climber by the same displacement as in a normal physics step.
      // Stop extrapolating at the same horizon as the platform clock. Gradual drift
      // correction alone would let a rider run ahead during a host stall.
      dt = Math.min(dt, Math.max(0, hostTime + 0.15 - game.t - acc));
      const error = clock() - game.t - dt;
      const shift = Math.abs(error) > 0.15 ? error : clamp(error, -dt * 0.2, dt * 0.2);
      if (Math.abs(shift) > 0.15) last = null;
      movePlatform(game, Math.max(0, game.t + shift));
    }
    elapsed += dt;
    if (news.length && (news[0].t -= dt) <= 0) news.shift();
    return dt;
  }
  function send() {
    if (!active() || R.paused || hostTime === null) return;
    const me = players.get(R.me);
    if (elapsed < nextSend && !(game.won && !me.reported)) return;
    me.reported = !!game.won;
    nextSend = elapsed + 0.08;
    const spot = sample();
    if (R.isHost) {
      accept(players.get(R.me), spot);
      broadcast();
    } else R.send({ t: 'spot', round, spot });
  }
  function friends() {
    if (!active()) return [];
    return present().filter(p => p.id !== R.me && p.spot).map(p => {
      if (R.paused && p.draw) return p.draw;
      const v = { ...p.spot.pos, ...p.track.at(), id: p.id, name: p.name, fit: p.spot.fit };
      if (v.ground && WORLD.things[v.on]?.m) {
        const o = { ...WORLD.things[v.on] };
        placeThing(o, v.t);
        const { x, y, z } = o;
        placeThing(o, game.t);
        v.x += o.x - x; v.y += o.y - y; v.z += o.z - z;
      }
      return p.draw = v;
    });
  }
  function hud(g) {
    if (!active()) return;
    for (const p of friends()) {
      const pt = G3D.project(p.x, p.y + 2.45, p.z);
      if (!pt || pt[1] < SAFE_T + 64 || Math.hypot(p.x-g.x, p.y-g.y, p.z-g.z) > 35) continue;
      text(p.name, pt[0], pt[1], 14, '#97faff');
    }
    text('Perillä ' + finished() + '/' + present().length, W - SAFE_R - 12, SAFE_T + 28, 15, '#fff', 'right');
    if (celebrating()) text('★ ' + news[0].name + ' perillä!', W / 2, SAFE_T + 72, 17, '#ffe14a');
  }
  document.getElementById('multi').onclick = () => R.open();
  return { active, advance, send, friends, hud, finished, clock, celebrating };
})();
