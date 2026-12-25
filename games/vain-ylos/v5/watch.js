'use strict';
// The summit stays watchable because the climber may stay there or walk on.
const climbView = (() => {
  const R = AiPelitRooms;
  const keys = ['x','y','z','t','vx','vy','vz','yaw','pitch','face','climbT','back','stride'];
  const track = AiPelitSulava.track({keys, angles:['yaw','face'], extra:0, jump:7});
  let picture, climber;
  const connected = () => R.joined && R.members.some(p => p.on && p.id === R.hostId);
  const view = installTurnFriends({
    buttons:['multi','jatka','alusta','uudestaan','jaa','asu'],
    release:letGo, playing:() => mode === 'play',
    capture() {
      const {pos, fit} = climbRoom.sample();
      pos.stride = G3D.stride ?? 0;
      pos.back = G3D.back ?? 5;
      return {phase:mode, pos, fit:fit || "haalari", note, record:bestH};
    },
    valid({phase,pos,fit,note,record}) {
      return connected() && ['menu','play','end'].includes(phase) && !!unpackGame(pos) &&
        [...KEEP,...keys,'cdx','cdy','cdz','stun'].every(k => Number.isFinite(pos[k]) && Math.abs(pos[k]) < 1e9) &&
        Math.abs(pos.yaw) < 10 && Math.abs(pos.face) < 1e4 && Number.isInteger(pos.step) &&
        pos.step >= -1 && pos.step < WORLD.route.length && typeof pos.ground === 'boolean' &&
        Number.isInteger(pos.on) && pos.on >= -1 && pos.on < WORLD.things.length &&
        typeof fit === 'string' && fit.length <= 64 && Number.isFinite(record) &&
        (!note || (typeof note.big === 'string' && typeof note.small === 'string' && Number.isFinite(note.t)));
    },
    draw(s) {
      const snap = !picture || picture.phase !== s.phase || picture.pos.t >= s.pos.t ||
        picture.pos.ground !== s.pos.ground || picture.pos.on !== s.pos.on || picture.pos.falls !== s.pos.falls || s.pos.climbT > picture.pos.climbT;
      const support = WORLD.things[s.pos.on];
      if (s.pos.ground && support?.m) {
        placeThing(support,s.pos.t);
        for (const axis of ['x','y','z']) s.pos[axis] -= support[axis];
      }
      track[snap ? 'snap' : 'push'](s.pos.t, s.pos);
      picture = s;
      climber ||= {};
      Object.assign(climber, s.pos);
      note = s.note;
    }
  });
  function clear() {
    picture = climber = null;
    track.reset();
  }
  R.on('start', () => {
    clear();
    if (!view.viewing) return;
    hideAll(); letGo(); hush(); mode = 'watch'; $('tauko').hidden = true;
  });
  R.on('peers', () => { if (view.viewing && !connected()) clear(); });
  R.on('leave', () => { if (mode === 'watch') showMenu(false); });
  $('multi').onclick = () => {
    if (!R.streaming) return view.room();
    if (!save('kiipeily', packGame(game)) ||
        (bestH && !save('paras-korkeus', Math.round(bestH * 100) / 100)) ||
        (bestT && !save('paras-aika', Math.round(bestT * 100) / 100))) return alert('Tallennus ei onnistunut. Yritä uudelleen.');
    view.start(() => {});
  };
  view.replay = () => {
    if (R.streaming) return $('multi').onclick();
    play(true); R.beginSolo();
  };
  view.frame = () => {
    if (!view.viewing) {
      const again = R.streaming ? 'Pelaa yhdessä' : 'Kiipeä uudestaan';
      if ($('uudestaan').textContent !== again) $('uudestaan').textContent = again;
      const label = R.streaming ? '👥 Tallenna ja pelaa yhdessä' : '👥 Pelaa kavereiden kanssa';
      if ($('multi').textContent !== label) $('multi').textContent = label;
      return false;
    }
    if (!connected()) clear();
    cx.setTransform(DPR,0,0,DPR,0,0); cx.clearRect(0,0,W,H);
    if (!picture) {
      cx.fillStyle = '#10285a'; cx.fillRect(0,0,W,H);
      text('Odotetaan kiipeilijää…', W/2,H/2,18);
      return true;
    }
    const sample = track.at();
    Object.assign(climber, track.time >= picture.pos.t ? picture.pos : sample);
    const support = WORLD.things[climber.on];
    if (climber.ground && support?.m) {
      placeThing(support,climber.t);
      for (const axis of ['x','y','z']) climber[axis] += support[axis];
    }
    G3D.draw(climber, climber, climber.t, false, AiPelitOutfits.get(picture.fit));
    drawHUD(climber, picture.record);
    if (picture.phase === 'end') {
      text('Aika ' + clockOf(climber.won) + ' · Putoamisia ' + climber.falls, W/2,H/2+32,16);
    }
    if (picture.phase !== 'play') text(picture.phase === 'end' ? 'Huipulla!' : 'Tauko', W/2,H/2,28);
    return true;
  };
  view.current = () => climber;
  return view;
})();
requestAnimationFrame(frame);
