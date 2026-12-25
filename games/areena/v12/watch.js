'use strict';
// Spectators draw the host's solo poses without creating a room fighter.
function installArenaFriends() {
  function capture() {
    return {
      phase: state === 'over' ? 'done' : state, stateT, level, soloClock, travel,
      fighters: fighters.map(f => ({pose:pack(f), max:f.max, name:f.name})),
      arrows: arrows.map(a => [a.x, a.y, a.vx, a.vy, fighters.indexOf(a.from), a.life]),
      puffs, texts, shake
    };
  }
  const numbers = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  const effect = p => p && numbers([p.x, p.y, p.t], 3);
  function valid(s) {
    return ['count', 'fight', 'ko', 'done'].includes(s.phase) &&
      Number.isSafeInteger(s.level) && s.level > 0 && numbers([s.stateT, s.shake, s.soloClock, s.travel], 4) &&
      Array.isArray(s.fighters) && s.fighters.length === 2 && s.fighters.every(f =>
        f && typeof f.name === 'string' && Number.isFinite(f.max) && f.max > 0 &&
        numbers(f.pose, 14) && f.pose[2] >= 0 && f.pose[2] <= f.max &&
        Number.isInteger(f.pose[10]) && f.pose[10] >= 0 && f.pose[10] <= 5) &&
      (s.phase === 'ko' || s.phase === 'done') === s.fighters.some(f => f.pose[2] === 0) &&
      Array.isArray(s.arrows) && s.arrows.every(a => numbers(a, 6) && a[5] > 0 && a[5] <= 2 && [0,1].includes(a[4])) &&
      Array.isArray(s.puffs) && s.puffs.every(effect) && Array.isArray(s.texts) &&
      s.texts.every(t => effect(t) && Number.isFinite(t.dy) &&
        typeof t.s === 'string' && typeof t.c === 'string');
  }
  function drawPicture(s) {
    friends.level = s.level;
    state = s.phase;
    stateT = s.stateT;
    travel = s.travel;
    fighters = s.fighters.map(({pose, name, max}, i) => {
      const f = fighter(pose[0], pose[1], name, COLORS[i]);
      f.tr = fighters[i]?.tr || AiPelitSulava.track({keys:['x','y','travel'], jump:65, extra:0});
      f.tr.push(s.soloClock, {x:f.x, y:f.y, travel});
      f.max = max;
      [f.hp, f.fx, f.fy, f.swing, f.side, f.dash, f.flash, f.shot, f.ammo,
        f.swordCd, f.bowCd, f.dashCd] = pose.slice(2);
      f.out = f.hp <= 0;
      return f;
    });
    [me, foe] = fighters;
    arrows = s.arrows.map(([x, y, vx, vy, i, life]) => ({x, y, vx, vy, life, from:fighters[i]}));
    ({puffs, texts, shake} = s);
  }
  const friends = installTurnFriends({
    capture, valid, draw:drawPicture, release:releaseControls, buttons:['go','multi'],
    playing:() => ['count','fight','ko'].includes(state)
  });
  return friends;
}
