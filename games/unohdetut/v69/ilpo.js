'use strict';
// Local staging only. No animation owns a quest transition or an item.
const IlpoScene=(()=>{
  let accepted, flight, handoff, night, press, shown;
  const engraving='bold 22px Georgia,serif';
  function playerName() {
    try { return localStorage.getItem('ai-pelit:_pelaaja:nimi')?.trim() || ''; }
    catch { return ''; }
  }
  function discovery(g) {
    return g.chapter===1 && (swordless(g) || g.q===Q.MIEKKA) && !g.sword && Land.here(g)==='kyla';
  }
  const inspecting=()=>mode==='talk' && talkTo==='paja' && discovery(game);
  function lower() {
    if(inspecting()) handoff={age:0};
  }
  function guarded() {
    return mode==='card' && (lines===NAME_FOUND || lines===THE_END);
  }
  function interrupt() {
    if(!guarded()) return;
    if(lines===THE_END && night) night.index=lineAt;
    $('card').hidden=true;
    $('card').classList.remove('storyNight','morning');
    mode='play'; afterCard=null; press=null;
    letGo();
  }
  function reset() {
    interrupt();
    if(mode==='talk' && villageTalk()) cancelTalk();
    accepted=flight=handoff=null;
    // Keep only the reading position until a fresh village snapshot arrives.
    if(night) night.age=0;
  }
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) reset(); });
  function accept(before,resetPose,arrival) {
    const h=game.heroes[0], region=Land.here(game);
    if(resetPose || document.hidden || !accepted || accepted.region!==region ||
       region!==arrival || accepted.id!==h.id || accepted.down || h.hp<=0) reset();
    if(accepted && before.chapter===1 && before.q===Q.HIRVI && game.chapter===1 &&
       game.q===Q.ILPO && region==='korpi' && h.path.elkName && !accepted.pending &&
       game.fx.some(e=>e[0]==='name')) {
      const falls=game.fx.filter(e=>e[0]==='fell' && e[3]==='hirvi');
      flight={life:falls.length===1?falls[0][4]:null,age:0};
      sfx('voitto',.25);
    }
    if(document.hidden) return;
    accepted={region,id:h.id,down:game.down,pending:h.path.elkName};
    if(!h.path.elkName) flight=null;
  }
  function ending() { night={age:0,index:0,key:game.key,id:game.heroes[0].id}; }
  function safe() {
    const h=game.heroes[0];
    return accepted && accepted.region===Land.here(game) && !stick && !foeClose() && Satchel.safeWorld(h);
  }
  function villageTalk() {
    return SPOTS.some(s=>s.id===talkTo && s.area==='kyla');
  }
  function cancelTalk() {
    $('talk').hidden=true; talkTo=null; mode='play'; letGo();
  }
  function check() {
    const h=game.heroes[0];
    Deal.check();
    if(night && (game.key!==night.key || h.id!==night.id || game.chapter!==1 || game.q!==Q.LOPPU ||
       Land.here(game)!=='kyla' || game.down || h.hp<=0)) night=null;
    if(accepted && (game.down || h.hp<=0 || Land.here(game)!==accepted.region)) {
      flight=handoff=night=null;
    }
    const pending=accepted?.pending && h.path.elkName;
    if(guarded() && (!safe() || !(lines===NAME_FOUND?pending:night))) interrupt();
    if(mode==='talk' && villageTalk() &&
       (game.down || h.path.danger || Satchel.danger(h) || foeClose() ||
        Land.here(game)!=='kyla' || spotNear(game,h)?.id!==talkTo)) {
      cancelTalk();
    }
    if(mode!=='play' || flight || !(night || pending) || !safe()) return;
    press=null;
    if(pending) {
      msgT=0;
      // The task in the corner says where to go next.
      cards(NAME_FOUND,()=>WorldLink.choose('elkName'));
    } else {
      cards(THE_END,()=>{night=null;});
      lineAt=night.index;
      $('cardText').textContent=lines[lineAt];
      $('card').classList.add('storyNight');
    }
  }
  $('card').addEventListener('pointerdown',e=>{ if(guarded()) press=e.pointerId; });
  $('card').addEventListener('pointercancel',()=>{press=null;});
  function release(e) {
    if(!guarded()) return true;
    const valid=press===e.pointerId;
    press=null;
    check();
    return valid && guarded();
  }
  function frame(dt) {
    if(!game || mode==='menu') return;
    if(mode!=='play' || !G3D.ready || G3D.failed) flight=null;
    check();
    if(handoff && ((handoff.age+=dt)>=.45 || mode!=='play' || foeClose() || Satchel.danger(game.heroes[0]))) handoff=null;
    if(mode==='card' && lines===THE_END && night) {
      night.age=clamp(night.age+(lineAt?-dt:dt)*6,0,1);
      $('card').classList.toggle('morning',lineAt>0);
      // Each line looks at a place of its own, with a short dip to dark between.
      if(shown!==lineAt) $('card').animate([{backgroundColor:'#060b19'},{backgroundColor:'#060b19',offset:.25},{}],420);
      shown=lineAt;
    } else shown=null;
  }
  function glint(x,y) {
    cx.save(); cx.translate(x,y);
    cx.fillStyle='#fffbcd'; cx.shadowColor='#ffb620'; cx.shadowBlur=9;
    const r=10+3*Math.sin(game.t*5);
    cx.beginPath();
    for(let i=0;i<4;i++){cx.lineTo(r,0);cx.lineTo(2,2);cx.rotate(Math.PI/2);}
    cx.closePath();cx.fill();cx.restore();
  }
  // The name waits while the falling elk is in the picture. The body's own
  // removal ends the wait, so it cannot last longer than the fall.
  function falling() {
    const body=!flight.age && G3D.elkFall?.(flight.life), p=body && G3D.project(body.x,.6,body.z);
    return !!p && p[0]>=0 && p[0]<W && p[1]>=0 && p[1]<H;
  }
  function overlay(dt,h) {
    const p=G3D.guard?.();
    if(p && p[0]>12 && p[0]<W-12 && p[1]>SAFE.t+65 && p[1]<H-60) {
      glint(...p);
      if(lastStoryArrow?.drop && game.seek===undefined) lastStoryArrow=null;
    }
    if(!flight || falling()) return;
    const at=G3D.project(h.x,2.5,h.z);
    if(!at || (flight.age+=dt)>=1.1) {flight=null;return;}
    const k=flight.age/1.1;
    cx.save();cx.font=engraving;cx.textAlign='center';cx.textBaseline='middle';
    const edge=cx.measureText('Ilpo').width/2+4;
    cx.translate(clamp(at[0],SAFE.l+edge,W-SAFE.r-edge),
      clamp(at[1]-12-34*(1-(1-k)**2),SAFE.t+130,H-SAFE.b-16));
    cx.globalAlpha=Math.min(1,k*8,(1-k)*6);
    cx.lineWidth=4;cx.strokeStyle='#482c1c';cx.strokeText('Ilpo',0,0);
    cx.fillStyle='#ffe085';cx.shadowBlur=9;cx.shadowColor='#ffac32';cx.fillText('Ilpo',0,0);cx.restore();
  }
  return {playerName,discovery,lower,accept,reset,ending,release,frame,check,overlay,
    get handing(){return !!handoff;},get inspecting(){return inspecting();},
    get lift(){return handoff?handoff.age/.45:inspecting()?0:null;},
    get shot(){return guarded() && lines===THE_END && night?lineAt:-1;},get naming(){return !!flight;},
    get door(){return !inspecting() && !handoff;},
    get dusk(){return guarded() && lines===THE_END?night?.age||0:0;}};
})();
