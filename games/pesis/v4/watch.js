'use strict';
// Use the room's compact field description, without handing any position
// to this phone. Only received samples move the ball, even during a pitch.
function installPesisFriends() {
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const index = (n, max) => count(n) && n < max;
  const player = n => n === -1 || index(n, 18);
  const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  const flag = n => n === 0 || n === 1;
  function valid(s) {
    return s.phase === s.st && (s.st !== 'done' || s.inn === 1) && ['ready','pitch','play','dead','change','done'].includes(s.st) &&
      count(s.lv) && s.lv > 0 && flag(s.inn) && s.bt === s.inn &&
      numbers([s.ck,s.stT,s.camera], 3) && count(s.pl) &&
      numbers(s.sc, 2) && s.sc.every(count) && index(s.o, 10) && index(s.tr, TRIES + 1) &&
      player(s.ba) && (s.ba === -1 || Math.floor(s.ba / 9) === s.bt) &&
      (s.pn === null ? s.st !== 'pitch' :
        numbers(s.pn, 4) && count(s.pn[0]) && s.pn[1] > Z0 && flag(s.pn[3])) &&
      numbers(s.b, 5) && player(s.b[3]) && flag(s.b[4]) &&
      Array.isArray(s.p) && s.p.length === 18 && s.p.every(q => numbers(q, 8) &&
        (q[4] === -1 || q[4] === 0) && index(q[5], 4) && count(q[6]) && count(q[7])) &&
      Array.isArray(s.r) && s.r.every(q => numbers(q, 4) && index(q[0], 18) &&
        Math.floor(q[0] / 9) === s.bt && index(q[1], 4) && flag(q[2]) && flag(q[3])) &&
      Array.isArray(s.ev) && s.ev.every(e => Array.isArray(e) && e.length === 8 &&
        count(e[0]) && numbers([e[1],e[2],e[6],e[7]], 4) &&
        [3,4,5].every(i => typeof e[i] === 'string'));
  }
  function drawPicture(s) {
    if (!players.length) {
      first = myTeam = 0;
      ctrls = [];
      newGame([ROOM_LEVEL, s.lv]);
      for (const p of players) p.tr = AiPelitSulava.track({keys:['x','y'], jump:6, extra:0});
      ballTr = AiPelitSulava.track({keys:['x','y','z'], jump:6, extra:0});
    }
    friends.level = s.lv;
    friends.camera = s.camera;
    applySnapshot(s);
    // Keep the latest exact poses between draws. Highlight the host's
    // player separately from the controller used for batting and throwing.
    players.forEach((p,i) => {
      [p.x,p.y] = s.p[i];
      p.highlight = s.p[i][4] === 0;
    });
    [ball.x,ball.y,ball.z] = s.b;
  }
  const friends = installTurnFriends({
    buttons:['go','resume','multi'], valid, draw:drawPicture,
    capture:() => ({...snapshot(), phase:state, lv:level, camera:camY}),
    playing:() => players.length && !['menu','room','done'].includes(state),
    release:() => { buttons = []; }
  });
  let active = false;
  function clear() {
    if (!active) return;
    active = false;
    state = 'room';
    players = runners = events = [];
    ball = pitch = ballTr = lp = null;
    creditedRuns = 0;
  }
  R.on('leave', clear).on('lobby', clear).on('start', () => {
    clear();
    if (!friends.viewing) return;
    active = true;
    menu.classList.add('hidden');
    state = 'room';
    players = [];
    buttons = [];
  });
  return friends;
}
