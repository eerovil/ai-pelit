'use strict';
// Keep the session across automatic missions, retries and chapters. Only
// a deliberate switch hands the next round to the regular room game.
const cityView = (() => {
  const panel = $('together'), caption = $('watchCaption'), button = $('switchCity');
  const connected = () => RM.joined && RM.members.some(p => p.on && p.id === RM.hostId);
  const release = () => {
    stick = webPtr = lookPtr = pullPtr = aimTurn = webAt = pullQ = null;
    jumpQ = false;
  };
  const choices = NET_MODES.map(m => {
    const b = document.createElement('button');
    b.id = 'share-' + m.key;
    b.className = 'big';
    b.textContent = m.name;
    b.onclick = () => {
      if (!RM.streaming || RM.sharing) return panel.close();
      citySaveFailed = false;
      if (world.story) {
        try { JSON.parse(localStorage.getItem(KEY + 'tarina')); }
        catch (_) { citySaveFailed = true; }
        if (!citySaveFailed) saveStoryRound();
      } else {
        saveRound();
        save('tehtavat', world.done);
      }
      if (citySaveFailed) return alert('Tallennus ei onnistunut. Yritä uudelleen.');
      netMode = m.key;
      view.start(() => { panel.close(); });
    };
    $('cityModes').append(b);
    return b.id;
  });
  button.onclick = () => {
    if (!RM.streaming) return;
    release(); panel.showModal();
  };
  $('cancelCity').onclick = () => panel.close();
  panel.oncancel = e => { if (RM.sharing) e.preventDefault(); };

  const xyz = ['x','y','z'];
  const take = (o, keys) => Object.fromEntries(keys.map(k => [k,o[k]]));
  const bodyKeys = [...xyz,'yaw','vx','vy','vz','nx','nz'];
  const opponent = k => take(k, [...bodyKeys,'type','id','caught','ct','box','falling','hp','hitT']);
  const visible = id => $(id).hidden ? '' : $(id).textContent;
  function description() {
    if (mode === 'end') return [visible('endTitle'),visible('endNote')];
    if (mode === 'card') return [visible('cardTitle'),visible('cardLines')];
    if (mode === 'cut') return [visible('cutTitle'),$('cutLine').hidden ? '' :
      visible('cutWho') + ' · ' + visible('cutText')];
    return panel.open ? ['Tauko'] : [];
  }
  function capture() {
    const h = world.hero, scene = mode === 'cut' && view.scene;
    const w = take(world, ['t','flag','goal','gt','done','got','kind','story','ct','lim','radio','seq','part','chDone']);
    w.hero = {...take(h, bodyKeys), st:h.st, stride:L3D.stride ?? 0, flip:L3D.flip ?? -1, anchor:h.anchor && take(h.anchor,xyz)};
    w.crooks = world.crooks.map(opponent);
    w.gone = (world.gone || []).map(opponent);
    const camera = {yaw:cam.yaw,pitch:cam.pitch,distance:L3D.distance ?? 7,aim:L3D.aim ?? 0};
    return {phase:mode, w, camera, aiming:!!pullPtr, fit:outfit?.id || '',
      miss:missFx, caught:catchFx && {id:catchFx.k.id,t:catchFx.t},
      caption:description().filter(Boolean).join('\n'),
      shot:scene ? {cam:scene.cam,look:scene.look,actors:scene.actors.map(({o,...a}) => a)} : null,
      shotTime:mode === 'cut' ? cut.t : 0, shotId:mode === 'cut' ? cut.i : -1};
  }

  const finite = n => Number.isFinite(n) && Math.abs(n) < 1e8;
  const nums = (o, keys) => keys.every(k => finite(o?.[k]));
  const point = a => Array.isArray(a) && a.length === 3 && a.every(finite);
  const moving = [...xyz,'yaw'];
  const pose = o => nums(o,moving) && Math.abs(o.yaw) < 10000;
  const list = (a,n) => Array.isArray(a) && a.length <= n;
  const enemy = k => pose(k) && Number.isSafeInteger(k.id) && k.id > 0 && Object.hasOwn(CROOK_MID,k.type) &&
    (!types.has(k.id) || types.get(k.id) === k.type) &&
    typeof k.caught === 'boolean' && finite(k.ct) &&
    (k.type !== 'rosvo' || nums(k,['vx','vz'])) &&
    (!['apu','putoava'].includes(k.type) || (nums(k,['nx','nz']) && !!CITY[k.box]));
  const types = new Map();
  function valid(s) {
    const {w,camera,phase,shot} = s, h = w?.hero;
    return connected() && ['play','cut','card','end'].includes(phase) &&
      typeof s.caption === 'string' && s.caption.length <= 2048 && typeof s.aiming === 'boolean' && typeof s.fit === 'string' && s.fit.length <= 64 &&
      nums(s,['shotId','shotTime']) && nums(camera,['yaw','pitch','distance','aim']) &&
      Math.abs(camera.yaw) < 10000 && camera.distance >= 0 && camera.distance < 30 &&
      nums(w,['t','goal','gt','done','ct','lim','seq']) && (w.goal === -1 || !!CITY[w.goal]) &&
      (w.kind === null || [...KINDS,'pelasta','pakenevat','putoava','boss','pommit','paketti'].includes(w.kind)) &&
      (!w.story || (Number.isInteger(w.story.ch) && STORY[w.story.ch] && Number.isInteger(w.story.step))) &&
      typeof w.chDone === 'boolean' && Number.isInteger(w.done) && Number.isInteger(w.goal) &&
      (!w.radio || (typeof w.radio.who === 'string' && typeof w.radio.text === 'string' && finite(w.radio.t))) &&
      (!w.got || typeof w.got.kind === 'string' && nums(w.got,['show','t'])) && (!w.part || typeof w.part.kind === 'string' && finite(w.part.show)) &&
      (!w.flag || nums(w.flag,xyz)) && pose(h) && nums(h,[...bodyKeys,'stride','flip']) &&
      ['air','ground','wall','pull','swing'].includes(h.st) &&
      (h.anchor ? nums(h.anchor,xyz) : !['swing','pull'].includes(h.st)) &&
      list(w.crooks,3) && list(w.gone,100) && [...w.crooks,...w.gone].every(enemy) &&
      new Set([...w.crooks,...w.gone].map(k => k.id)).size === w.crooks.length + w.gone.length &&
      (!s.miss || nums(s.miss,[...xyz,'t'])) && (!s.caught || nums(s.caught,['id','t'])) &&
      (phase === 'cut' ? point(shot?.cam) && point(shot.look) && list(shot.actors,4) &&
        shot.actors.every(a => pose(a) && !a.o && (a.id === 'kopteri' ? a.heli === true :
          !a.heli && ['kallio','sankari','varjo'].includes(a.id) && /^#[a-f0-9]{6}$/i.test(a.col))) : !shot);
  }

  // All tracks see the same stamps and arrival times. Rebuild together
  // whenever a mission, shot or set of actors changes.
  let picture, identity, drawnAt;
  const tracks = new Map();
  function draw(s) {
    const w = s.w, people = [...w.crooks,...w.gone];
    types.clear();
    for (const k of people) types.set(k.id,k.type);
    const key = JSON.stringify([s.phase,s.shotId,w.story,w.goal,w.kind,w.done,w.hero.st,w.got?.kind,w.part?.kind,w.radio?.text,
      w.hero.anchor,w.hero.flip >= 0,people.map(k => [k.id,k.caught])]);
    if (key !== identity) { tracks.clear(); drawnAt = null; }
    identity = key;
    picture = s;
    world = w;
    const now = SU.now(), stamp = w.t + s.shotTime;
    function add(id, obj, keys, angles = []) {
      if (!tracks.has(id)) tracks.set(id,SU.track({keys,angles,extra:0}));
      const tr = tracks.get(id);
      tr.target = obj;
      tr.latest = take(obj,keys);
      tr[stamp > tr.stamp ? 'push' : 'snap'](stamp,obj,now);
      tr.stamp = stamp;
    }
    if (w.got) add('got',w.got,['show']);
    if (w.part) add('part',w.part,['show']);
    if (w.radio) add('radio',w.radio,['t']);
    add('hero', w.hero,[...bodyKeys,'stride','flip'],['yaw']);
    add('camera', s.camera,['yaw','pitch','distance','aim'],['yaw']);
    add('clock', w,['t','gt','ct']);
    for (const k of people) add(k.id,k,[...moving,'ct'],['yaw']);
    if (s.shot) {
      add('eye',s.shot.cam,[0,1,2]);
      add('look',s.shot.look,[0,1,2]);
      for (const a of s.shot.actors) {
        if (a.id === 'sankari') a.o = outfitOf(s.fit);
        add(a.id,a,moving,['yaw']);
      }
    }
    caption.textContent = s.caption;
    caption.hidden = !s.caption;
    view.aiming = s.aiming;
    missFx = s.miss;
    const k = people.find(p => p.id === s.caught?.id);
    catchFx = k ? {k,t:s.caught.t} : null;
  }
  const view = installTurnFriends({
    buttons:[...choices,'cancelCity','switchCity','quit','next','toMenu','cardGo','cardAlt'],
    capture,valid,draw,release,playing:() => !!world && mode !== 'end'
  });
  function clear() {
    tracks.clear(); types.clear();
    picture = identity = world = drawnAt = missFx = catchFx = null;
    caption.hidden = true;
  }
  RM.on('start', () => {
    panel.close(); button.hidden = true;
    if (!view.viewing) {
      caption.hidden = true;
      tracks.clear(); picture = identity = missFx = catchFx = null;
      return;
    }
    clear(); hideAll(); release(); mode = 'watch';
    document.body.classList.remove('playing');
  });
  RM.on('leave', () => { if (mode === 'watch') { clear(); showMenu(); } });
  RM.on('peers', () => { if (view.viewing && !connected()) clear(); });
  view.frame = () => {
    button.hidden = !RM.streaming || !['play','end','card'].includes(mode);
    if (!view.viewing) {
      if (panel.open && !RM.streaming && !RM.sharing) panel.close();
      return panel.open;
    }
    if (!connected()) clear();
    cx.setTransform(DPR,0,0,DPR,0,0);
    cx.clearRect(0,0,W,H);
    if (!picture) {
      cx.fillStyle = '#081830'; cx.fillRect(0,0,W,H);
      shadowText('Odotetaan sankaria…',W/2,H/2,18,'#fff','center',800);
      return true;
    }
    const now = SU.now();
    for (const tr of tracks.values()) {
      const sample = tr.at(now);
      Object.assign(tr.target, tr.time >= tr.stamp ? tr.latest : sample);
    }
    const {shot,phase,fit,camera,aiming} = picture;
    cam.yaw = camera.yaw; cam.pitch = camera.pitch;
    const h = world.hero, time = Math.min(tracks.get('hero').time,tracks.get('hero').stamp);
    const dt = drawnAt == null ? 0.1 : clamp(time - drawnAt,0,0.1);
    drawnAt = time;
    const heroes = shot ? [] : [{id:'me',col:'#1fb5a8',o:outfitOf(fit),h}];
    L3D.draw?.({w:world,hero:h,heroes,cam:camera,aiming,playing:phase === 'play',cut:shot,clock:time},dt);
    if (phase === 'play') {
      const top = SAFE_T + 22;
      shadowText('↑ ' + Math.round(h.y) + ' m',W-SAFE_R-14,top,16,'#e8f4ff','right',800);
      drawGoal(world,top); drawRadio(world,top); drawAim(h);
    }
    return true;
  };
  return view;
})();
requestAnimationFrame(frame);
