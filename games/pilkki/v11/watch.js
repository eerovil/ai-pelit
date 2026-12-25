'use strict';
// A spectator sees the sounder's marks, never the pond or the next bite.
// Even a packed school and hundreds of holes fit in one worker message.
function installFishingView() {
  let own, lakeSeed, tracks = [];
  const packHoles = list => list.slice(-200).map(h => [r1(h.x),r1(h.y),+!!h.known]);
  const unpack = (list,by) => list.map(([x,y,known]) => ({x,y,by,known:!!known,drilled:true}));
  function capture() {
    return {
      phase, phaseT, playT, left, seed, zoom, me, myG, myN, myBig, holes:packHoles(holes),
      rivals:rivals.map(r => ({x:r.x,y:r.y,g:r.g,n:r.n,holes:packHoles(r.holes)})),
      spot:{...spot,depth:spot.known ? spot.depth : 12},
      radar, bait, baitOpen, drill, angle:touchAngle() || 0,
      jigD, jigKick, beat, nib, target:!!target, tempo:period(),
      fight:fight && {T:fight.T, burst:fight.burst, fish:{x:fight.fish.x,sp:fight.fish.sp === 'hauki' ? 'hauki' : ''}},
      landed, snapWhy, texts:texts.slice(-12),
      marks:phase === 'ice' || phase === 'drill' ? [] : shownFish().slice(0,1000)
        .map(b => [b.x || 0,b.d,b.size,b.off || 0].map(v => Math.round(v*1000)/1000))
    };
  }
  const numbers = (...a) => a.every(Number.isFinite);
  const position = p => p && numbers(p.x,p.y) && Math.abs(p.x)<500 && Math.abs(p.y)<500;
  const drilled = a => Array.isArray(a) && a.length<=200 &&
    a.every(q => Array.isArray(q) && q.length===3 && numbers(...q));
  function valid(p) {
    return connected() && ['ice','drill','jig','bait','bite','fight','caught','snap','done'].includes(p.phase) &&
      Number.isSafeInteger(p.seed) && (lakeSeed == null || p.seed === lakeSeed) &&
      numbers(p.phaseT,p.playT,p.left,p.zoom,p.myG,p.myN,p.angle,p.drill,p.jigD,p.jigKick,p.beat,p.nib,p.tempo) &&
      p.tempo>0 && position(p.me) && numbers(p.me.tx,p.me.ty,p.me.step) &&
      position(p.spot) && Number.isFinite(p.spot.depth) && p.spot.depth>0 &&
      Object.hasOwn(RADARS,p.radar) && Object.hasOwn(BAITS,p.bait) &&
      drilled(p.holes) && Array.isArray(p.rivals) && p.rivals.length===RIVALS.length &&
      p.rivals.every(r => position(r) && numbers(r.n,r.g) && drilled(r.holes)) &&
      Array.isArray(p.marks) && p.marks.length<=1000 &&
      p.marks.every(a => Array.isArray(a) && a.length===4 && numbers(...a) && a[2]>=0) &&
      Array.isArray(p.texts) && p.texts.every(t => t && typeof t.s==='string' && Number.isFinite(t.t)) &&
      typeof p.snapWhy==='string' && typeof p.target==='boolean' && typeof p.baitOpen==='boolean' &&
      (p.phase==='fight' ? p.fight && p.fight.fish && numbers(p.fight.T,p.fight.burst,p.fight.fish.x) : !p.fight) &&
      (p.phase!=='caught' || p.landed && Object.hasOwn(SPECIES,p.landed.sp) && Number.isFinite(p.landed.g) && p.landed.g>0);
  }
  function release() {
    ice.clear(); ice.moved = false; ice.pinch = null;
    pressed.clear(); holding = 0; touch.id = null;
  }
  function display(p) {
    if (lakeSeed !== p.seed) { lakeSeed = seed = p.seed; lake = makeLake(seed); }
    if (phase !== 'ice' || p.phase !== 'ice') tracks = [];
    if (p.phase === 'ice') [p.me,...p.rivals].forEach((o,i) => {
      if (!tracks[i]) tracks[i] = AiPelitSulava.track({jump:4,extra:0});
      tracks[i].push(p.playT,o);
    });
    ({phase,phaseT,playT,left,myG,myN,myBig,spot,radar,bait,baitOpen,drill,
      angle:augA,jigD,jigKick,beat,nib,target,fight,landed,snapWhy,texts} = p);
    Object.assign(me,{x:p.me.x,y:p.me.y,tx:p.me.tx,ty:p.me.ty,step:p.me.step});
    setZoom(p.zoom);
    holes = unpack(p.holes,'me');
    rivals = p.rivals.map((r,i) => ({...r,name:RIVALS[i],holes:unpack(r.holes,RIVALS[i])}));
    view.tempo = p.tempo;
    view.marks = p.marks.map(([x,d,size,off]) => ({x,d,size,off}));
  }
  const connected = () => R.joined && R.members.some(m => m.id === R.hostId && m.on);
  const view = installTurnFriends({
    buttons:['go','resume','multi'], playing, release, capture, valid, draw:display
  });
  view.position = (i,o) => tracks[i]?.at() || o;
  view.check = () => {
    if (view.viewing && !connected()) phase = 'room';
  };
  R.on('peers',view.check);
  function clear() {
    if (!own) return;
    ({radar,bait,zoom,playT,beat,augA,spot} = own);
    setZoom(zoom);
    own = lakeSeed = null;
    tracks = [];
    resize();
    view.marks = texts = [];
    baitOpen = false;
    target = fight = landed = null;
    jigKick = nib = drill = me.step = 0;
    phase = 'room';
  }
  R.on('leave',clear).on('lobby',clear).on('start',() => {
    clear();
    release();
    if (!view.viewing) return;
    resize();
    own = {radar,bait,zoom,playT,beat,augA,spot};
    phase = 'room';
    net.on = false;
  });
  return view;
}
