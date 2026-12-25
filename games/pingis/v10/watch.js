'use strict';
// A spectator arriving between launches needs the ball where it is now.
// Never put these poses into a live flight or let the viewer judge the rally.
function installPingisFriends() {
  const R = AiPelitRooms;
  const xyz = ['x', 'y', 'z'];
  const batKeys = [...xyz, 'vx', 'swing'];
  const track = keys => AiPelitSulava.track({keys, extra:0});
  const tracks = [track(batKeys), track(batKeys), track(xyz)];
  let picture, paused;
  function capture() {
    if (mode === 'paused' && paused) return paused;
    const st = scene();
    const pose = {
      lv:level, wait:game.wait, phase:mode === 'end' ? 'done' : mode, ck:AiPelitSulava.now(),
      sc:game.sc, sv:game.sv, ph:game.ph, r:game.r, first:game.first,
      bats:bats.map(({x,y,z,vx,swing}) => ({x,y,z,vx,swing})),
      ball:st.ball && {x:st.ball.x,y:st.ball.y,z:st.ball.z}, moving:st.moving,
      outfits:st.outfits.map(o => o && o.id), banner
    };
    paused = mode === 'paused' ? pose : null;
    return pose;
  }
  const numbers = (o, keys) => keys.every(k => Number.isFinite(o?.[k]));
  const pair = a => Array.isArray(a) && a.length === 2;
  const count = n => Number.isSafeInteger(n) && n >= 0;
  function valid(s) {
    return ['play','paused','done'].includes(s.phase) &&
      ['serve','play','point','over'].includes(s.ph) && numbers(s, ['ck','wait']) && Number.isInteger(s.lv) && !!LEVELS[s.lv] &&
      count(s.r) && pair(s.sc) && s.sc.every(count) && [0,1].includes(s.first) &&
      s.sv === serverAt(s.sc, s.first) && (winnerOf(s.sc) >= 0) === (s.ph === 'over') &&
      (s.phase !== 'done' || s.ph === 'over') &&
      pair(s.bats) && s.bats.every(b => numbers(b, batKeys)) &&
      (numbers(s.ball, xyz) || (s.ball === null && ['point','over'].includes(s.ph))) &&
      typeof s.moving === 'boolean' &&
      pair(s.outfits) && s.outfits.every(o => o === null || typeof o === 'string') &&
      (s.banner === null || (typeof s.banner?.text === 'string' &&
        Number.isFinite(s.banner.t) && typeof s.banner.good === 'boolean'));
  }
  function draw(s) {
    const snap = !picture || picture.r !== s.r || picture.ph !== s.ph || picture.phase !== s.phase;
    [...s.bats, s.ball].forEach((pose,i) => {
      if (pose) tracks[i][snap ? 'snap' : 'push'](s.ck, pose);
    });
    picture = s;
    mode = s.phase === 'paused' ? 'watchPause' : 'watch';
    game = {wait:s.wait, sc:s.sc, sv:s.sv, ph:s.ph, r:s.r, winner:winnerOf(s.sc)};
    bats = s.bats;
    banner = s.banner?.good ? {...s.banner, text:'Piste: ' + names[0]} : s.banner;
    wake();
  }
  const friends = installTurnFriends({
    buttons:['go','again','friends','toMenu'], capture, valid, draw,
    release:() => { finger = null; }, playing:() => !!game && !game.over && mode !== 'end'
  });
  friends.resume = () => { paused = null; };
  function clear() {
    if (mode !== 'watch' && mode !== 'watchPause' && !picture) return;
    picture = game = bats = banner = null;
    mode = 'netwait';
    tracks.forEach(t => t.reset());
    if (V3) V3.past.length = 0;
  }
  R.on('lobby', clear).on('leave', clear).on('start', s => {
    clear();
    if (!friends.viewing) return;
    hideAll();
    game = net = bats = banner = finger = null;
    names = [s.players[0]?.name || 'Kaveri', 'Kone'];
    view = 0;
    mode = 'netwait';
    wake();
  });
  friends.scene = () => ({
    view:0, menu:false, moving:picture.moving,
    outfits:picture.outfits.map(outfitOf),
    bats:[tracks[0].at(), tracks[1].at()],
    ball:picture.ball && tracks[2].at()
  });
  return friends;
}
