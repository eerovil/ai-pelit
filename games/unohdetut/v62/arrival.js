'use strict';
// Coming to a place: its name once things are quiet, and darkened edges on the
// way there by fire. Only this phone's own drawing. Nothing here is sent,
// saved or waited for.
const Arrival=(()=>{
  const WAIT=20, SHOW=2, RISE=.15, FADE=.25;
  const ease=x=>x*x*(3-2*x);
  let seen, pending=null, left=null;
  const threat=h=>Satchel.danger(h) || !!Satchel.boss || warningActive();
  const calm=h=>h.path.danger===false && !threat(h);
  // `region` is where the server says the hero is, not where the phone guesses.
  function accept(g,region,id,alive) {
    if(seen?.game===g && seen.id===id && seen.region===region) return;
    if(msgKind==='region') msgT=0;
    pending=null;
    if(!alive) return;
    seen={game:g,id,region};
    pending={region,time:WAIT};
  }
  // An animal that would wake during two seconds of walking would cut the name off.
  function sleepers(h) {
    return game.foes.some(f=>f.hp>0 && Math.hypot(f.x-h.x,f.z-h.z)<wakeReach(f)+SHOW*HERO.speed);
  }
  function quiet(h) {
    return mode==='play' && !Stage.quiet && !document.hidden && !game.down && !left && !msgT && !Satchel.remainingTask && !WorldLink.waiting &&
      ['lesson','treasure','caption','hint'].every(id=>$(id).hidden) &&
      $('ai-pelit-back')?.ariaExpanded!=='true' && WorldLink.age()<.35 &&
      Land.here(game)===pending.region && calm(h) && !sleepers(h);
  }
  function frame(dt) {
    if(!pending) return;
    if((pending.time-=dt)<=0) { pending=null; return; }
    if(!quiet(game.heroes[0])) return;
    say(AREAS[pending.region].name,SHOW,'region');
    pending=null;
  }

  // The way there. The middle stays clear: the world never stops for a trip,
  // so nothing that can hit the hero may be hidden, not even for a moment.
  const safe=()=>calm(game.heroes[0]) && !game.down && !document.hidden && WorldLink.age()<.35;
  let going=false;
  function leave() { left=safe()?{at:performance.now()}:null; going=!!left; blend=null; }
  function cancel() { left=blend=null; }
  // The last picture before the trip opens into the first one after it. Kept only
  // while the answer is awaited, taken right after the 3D is drawn.
  const OPEN=.3, last=document.createElement('canvas');
  let blend=null, kept=0;
  function keep() {
    if(!going || !WorldLink.waiting || !safe()) { if(!blend) kept=0; return; }
    const from=$('g');
    if(last.width!==from.width || last.height!==from.height) { last.width=from.width; last.height=from.height; }
    last.getContext('2d').drawImage(from,0,0);
    kept=performance.now();
  }
  // The world said yes to the trip this phone asked for.
  function arrived() {
    blend=going && performance.now()-kept<350?{size:W+'x'+H,h:game.heroes[0].hp}:null;
    going=false;
  }
  function open() {
    if(!blend) return;
    const h=game.heroes[0], now=performance.now();
    blend.at??=now;
    const k=1-(now-blend.at)/1000/OPEN;
    if(k<=0 || stick || threat(h) || game.down || h.hp<blend.h || document.hidden || !G3D.ready ||
       WorldLink.age()>=.35 || blend.size!==W+'x'+H) { blend=null; return; }
    cx.save(); cx.globalAlpha=ease(k); cx.drawImage(last,0,0,W,H); cx.restore();
  }
  function strength() {
    if(!left) return 0;
    const age=(performance.now()-left.at)/1000;
    // The server also says danger for one snapshot while the ground of the new
    // place loads. What this phone sees decides once the trip has begun.
    if(age>=RISE+FADE || threat(game.heroes[0]) || game.down) { left=null; return 0; }
    return age<RISE?ease(age/RISE):ease((RISE+FADE-age)/FADE);
  }
  function paint() {
    open();
    const k=strength();
    if(!k) return;
    const at=G3D.project(game.heroes[0].x,1,game.heroes[0].z)||[W/2,H/2], far=Math.hypot(W,H)/2;
    const edge=cx.createRadialGradient(...at,Math.min(W,H)*.3,...at,far);
    edge.addColorStop(0,'rgba(9,14,32,0)'); edge.addColorStop(.55,'rgba(9,14,32,.62)'); edge.addColorStop(1,'rgba(9,14,32,.88)');
    cx.save(); cx.globalAlpha=k; cx.fillStyle=edge; cx.fillRect(0,0,W,H); cx.restore();
  }
  // The opening already says where this is.
  function known() { pending=null; }
  return {accept,known,frame,leave,cancel,paint,keep,arrived,get opening(){return !!blend;},get pending(){return pending?.region;},get strength(){return strength();}};
})();
