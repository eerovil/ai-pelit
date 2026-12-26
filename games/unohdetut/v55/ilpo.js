'use strict';
// Local staging only. No animation owns a quest transition or an item.
const IlpoScene=(()=>{
  let accepted, flight, handoff, conversation, night, press;
  const engraving='bold 22px Georgia,serif';
  function playerName() {
    try { return localStorage.getItem('ai-pelit:_pelaaja:nimi')?.trim() || ''; }
    catch { return ''; }
  }
  function discovery(g) {
    return g.chapter===1 && g.q===Q.MIEKKA && !g.sword && Land.here(g)==='kyla';
  }
  const inspecting=()=>mode==='talk' && talkTo==='paja' && discovery(game);
  function lower() {
    if(inspecting()) { const from=raised(game.heroes[0]); if(from) handoff={age:0,from}; }
    conversation=null;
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
    accepted=flight=handoff=conversation=null;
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
    $('talk').hidden=true; talkTo=null; mode='play'; conversation=null; letGo();
  }
  function check() {
    const h=game.heroes[0];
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
      cards(NAME_FOUND,()=>{
        if(Land.here(game)!=='kyla') say('Palaa Hiljalan pajalle.',3);
        WorldLink.choose('elkName');
      });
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
      night.age=clamp(night.age+(lineAt?-dt:dt)*1.8,0,1);
      $('card').classList.toggle('morning',lineAt>0);
    }
    if(mode!=='talk' || $('speech').hidden || Land.here(game)!=='kyla') conversation=null;
    else {
      const s=SPOTS.find(s=>s.id===talkTo && ['lyyli','martta','onni','ilpo'].includes(s.id));
      if(!s || !spotThere(s,villageStep(game))) { conversation=null; return; }
      if(conversation?.id!==s.id) conversation={id:s.id,age:0,x:s.x*CELL,z:s.z*CELL};
      const line=lines[lineAt];
      const speaker=line && !line[1].startsWith('(')?line[0]:'';
      if(conversation.speaker!==speaker) Object.assign(conversation,{speaker,beat:0});
      conversation.age+=dt;
      conversation.beat+=dt;
    }
  }
  function glint(x,y) {
    cx.save(); cx.translate(x,y);
    cx.fillStyle='#fffbcd'; cx.shadowColor='#ffb620'; cx.shadowBlur=9;
    const r=10+3*Math.sin(game.t*5);
    cx.beginPath();
    for(let i=0;i<4;i++){cx.lineTo(r,0);cx.lineTo(2,2);cx.rotate(Math.PI/2);}
    cx.closePath();cx.fill();cx.restore();
  }
  // Held just above the hero's head, clear of the speech, so both can be seen.
  function raised(h) {
    const head=G3D.project(h.x,2.25,h.z);
    if(!head) return null;
    const top=SAFE.t+14, floor=Math.min(head[1],$('speech').getBoundingClientRect().top)-6;
    // The tilted sword is about 300 wide and 130 high before scaling.
    const scale=Math.min(.67,(floor-top)/130);
    if(!(scale>.2)) return null;
    return {x:clamp(head[0],SAFE.l+10+155*scale,W-SAFE.r-10-155*scale),y:floor-65*scale,scale};
  }
  function inspect(h) {
    const k=handoff?handoff.age/.45:0;
    const at=handoff?.from??raised(h);
    if(!at) return;
    const end=G3D.hand?.() || G3D.project(h.x,1,h.z) || [W/2,H/2];
    const size=at.scale*(1-.86*k);
    cx.save();
    cx.translate(at.x*(1-k)+end[0]*k,at.y*(1-k)+end[1]*k);
    cx.rotate(-.16+k*.98); cx.scale(size,size); cx.translate(116*k,0);
    cx.shadowColor='#11213a';cx.shadowBlur=15;
    const steel=cx.createLinearGradient(0,-17,0,17);
    ['#93b7d6','#fff','#ddeefa','#89a9c5'].forEach((c,i)=>steel.addColorStop(i/3,c));
    cx.fillStyle=steel;cx.strokeStyle='#293644';cx.lineWidth=2;
    cx.beginPath();cx.moveTo(-92,-16);cx.lineTo(123,-16);cx.lineTo(153,0);
    cx.lineTo(123,16);cx.lineTo(-92,16);cx.closePath();cx.fill();cx.stroke();
    cx.fillStyle='#5a3b28';cx.fillRect(-148,-8,58,16);cx.strokeRect(-148,-8,58,16);
    cx.shadowBlur=0;cx.fillStyle='#e7b650';
    cx.fillRect(-101,-41,15,82);cx.strokeRect(-101,-41,15,82);
    for(let i=-146;i<-103;i+=9) cx.fillRect(i,-7,2,14);
    cx.font=engraving;cx.textAlign='center';cx.textBaseline='middle';
    cx.fillStyle='#31465c';
    const name=playerName();
    cx.fillText(cx.measureText(name).width>0?name:'◇  ◆  ◇',16,1,193);
    cx.restore();
  }
  // The name waits while the falling elk is in the picture. The body's own
  // removal ends the wait, so it cannot last longer than the fall.
  function falling() {
    const body=!flight.age && G3D.elkFall?.(flight.life), p=body && G3D.project(body.x,.6,body.z);
    return !!p && p[0]>=0 && p[0]<W && p[1]>=0 && p[1]<H;
  }
  function overlay(dt,h) {
    if(inspecting() || handoff) inspect(h);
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
    get pair(){return conversation;},get handing(){return !!handoff;},get naming(){return !!flight;},
    get door(){return !inspecting() && !handoff;},
    get dusk(){return guarded() && lines===THE_END?night?.age||0:0;}};
})();
