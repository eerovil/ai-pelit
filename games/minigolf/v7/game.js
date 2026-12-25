'use strict';
var R=window.AiPelitRooms, S=window.AiPelitAanet;
var round=null, online=false, roomRound=0, roomHost='', aim=null, dragging=null;
var colors=['#fff5d8','#f3b765','#8bc8ff','#e7a3d3','#b2e077','#c4b0ff'];
var raf=0,lastFrame=0,accumulator=0,lastSend=0,rollingSound=null,lastNoise=0;
var $=id=>document.getElementById(id);
var noticeTimer=0,lastNotice='',hiddenNotice='',askName=false;
var PAR=HOLES.reduce((n,h)=>n+h.par,0);
var MIN_POWER=.10;
function load(key,fallback) { try { var x=localStorage.getItem('ai-pelit:minigolf:'+key); return x===null?fallback:JSON.parse(x); } catch(e) { return fallback; } }
function save(key,v) { try { localStorage.setItem('ai-pelit:minigolf:'+key,JSON.stringify(v)); } catch(e) {} }
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function total(p) { return p.scores.reduce((n,x)=>n+(x||0),0); }
function relative(n) { return n===0?'par':n>0?'+'+n:String(n).replace('-','−'); }
function sound(name,vol) {
  const cue = {puu:'default', osuma:'bank', naksu:'cup'}[name];
  if (cue && window.AiPelitTausta?.effect(cue, { vol: cue === 'bank' ? 0.7 : 1 })) return;
  if(S) S.play(name,{vol:vol===undefined?.25:vol}); }
if(S) S.load(['puu','osuma','hiekka','loiskis','naksu','onnistui','rullaus']);
function stopSound() { if(rollingSound) rollingSound.stop(); rollingSound=null; }
// The aim of the player on turn, as another phone hears it (#537): 10 times a second at uneven gaps,
// so it is drawn through lib/sulava-1 a moment late, gliding between the spots it heard. One track
// per turn (seq) and player; the aiming phone's own line never goes through it. No guess past the
// newest spot (extra 0): a finger that stops sends nothing more, and a guessed line would stay overshot.
var aimTrack=null,aimKey='',aimHeard=0,aimLast={};
function stamp() { return window.AiPelitSulava?AiPelitSulava.now():null; }
function heardAim(a) {
  if(!window.AiPelitSulava||!online||!round||round.phase!=='aim'||mine()||!a||!(a.p>0)) {aimTrack=null;aimKey='';return;}
  var key=round.seq+':'+round.players[round.turn].id,st=Number.isFinite(a.st)?a.st:null,n=aimTrack?aimTrack.size():0;
  if(!aimTrack||key!==aimKey) {aimTrack=AiPelitSulava.track({keys:['a','p'],angles:['a'],extra:0});aimKey=key;aimTrack.snap(st,a);n=-1;}
  else aimTrack.push(st,a);
  // A state sent again for another reason (a notice ending) repeats the aim: only a new one wakes the glide.
  if(n!==aimTrack.size()||a.a!==aimLast.a||a.p!==aimLast.p) aimHeard=performance.now();
  aimLast={a:a.a,p:a.p};
}
// What the aim line draws: the glide for another player's aim, the aim itself otherwise.
// Frames run only while the glide can still move: the longest delay (0.25 s) after the newest aim, with room for the drawn moment to catch up.
function aimGliding() { return !!(aimTrack&&aim&&aim.p>0&&round&&round.phase==='aim'&&performance.now()-aimHeard<600); }
function shownAim() { var s=aimTrack&&aim&&!mine()?aimTrack.at():null; return s?{a:s.a,p:s.p}:aim; }
function keepRound() { if(round&&!online&&!turnFriends.viewing) save('kierros',round); }
function mine() { return round&&(!online||round.players[round.turn].id===R.me); }
function authority() { return !turnFriends.viewing&&(!online||R.isHost); }
function canAim() { return !turnFriends.viewing&&round&&round.phase==='aim'&&mine()&&(!online||!R.paused); }
function nextId(ring,id) { var i=ring.indexOf(id);return ring[(i+1+ring.length)%ring.length]; }
function roomRotation(players) {
  var ids=players.map(p=>p.id),saved=load('aloittaja:'+R.code,null);
  var old=saved&&Array.isArray(saved.ring)?saved.ring.filter((id,i,a)=>typeof id==='string'&&a.indexOf(id)===i):[];
  var ring=old.filter(id=>ids.includes(id));ids.forEach(id=>{if(!ring.includes(id))ring.push(id);});
  return {ring:ring,starter:saved&&ring.includes(saved.next)?saved.next:ring[0]};
}
function keepNextStarter(r) {
  if(online&&R&&R.code&&r.rotation&&r.rotation.length) save('aloittaja:'+R.code,{ring:r.rotation,next:nextId(r.rotation,r.starterId)});
}
function fresh(players,rotation) {
  var ring=rotation&&rotation.ring||players.map(p=>p.id),starter=rotation&&rotation.starter||ring[0];
  var turn=Math.max(0,players.findIndex(p=>p.id===starter));
  return {hole:0,turn:turn,starterId:players[turn].id,rotation:ring,seq:0,phase:'aim',time:0,shotTime:0,
    players:players.map(p=>({id:p.id,name:p.name,scores:[],ball:golfBall(HOLES[0].tee),strokes:0})),notice:'Reikä 1/9 · Suora · Par 2'};
}
function newRound() {
  online=false; roomRound=0; round=fresh([{id:'solo',name:'Sinä'}]);
  aim=dragging=null; accumulator=0; keepRound(); showPlay();
}
function validSave(s) {
  return s&&Number.isInteger(s.hole)&&s.hole>=0&&s.hole<9&&['aim','roll','hole','end'].includes(s.phase)
    &&Array.isArray(s.players)&&s.players.length===1&&s.players[0]?.ball
    &&[s.players[0].ball.x,s.players[0].ball.y,s.players[0].ball.vx,s.players[0].ball.vy,s.time,s.shotTime,s.seq,s.players[0].strokes].every(Number.isFinite)
    &&s.turn===0
    &&Array.isArray(s.players[0].scores)&&s.players[0].scores.every(n=>Number.isInteger(n)&&n>=1&&n<=7);
}
function resumeRound() {
  var s=load('kierros',null); if(!validSave(s)||s.phase==='end') return false;
  online=false; round=s; aim=dragging=null; accumulator=0;
  showPlay();
}
function menu() {
  stopSound(); if(R&&!R.watchingSolo)R.extra(null); aim=dragging=aimTrack=null; round=null; online=false;
  $('menu').style.display='flex'; $('card').style.display='none';
  $('hud').classList.add('hidden'); $('bottom').classList.add('hidden'); $('notice').textContent='';
  var best=load('paras',null); $('best').textContent=Number.isFinite(best)?'Paras: '+best+' lyöntiä ('+relative(best-PAR)+')':'Radan par on '+PAR+'.';
  var s=load('kierros',null); $('resume').classList.toggle('hidden',!validSave(s)||s.phase==='end');
  if(validSave(s)) $('resume').textContent='Jatka kierrosta · reikä '+(s.hole+1);
  if(window.AiPelitScores) AiPelitScores.list('minigolf').then(function(data){
    if(round)return;
    $('menuBoard').replaceChildren(...(data.rows||[]).slice(0,10).map(row=>AiPelitScores.row('minigolf',row,false)));
  }).catch(function(){});
  askDraw();
}
function showPlay() {
  $('menu').style.display='none'; $('card').style.display='none';
  $('hud').classList.remove('hidden'); $('bottom').classList.remove('hidden');
  updateHUD(); askDraw();
}
function updateHUD() {
  if(!round) return;
  var h=HOLES[round.hole],p=round.players[round.turn];
  $('hud').replaceChildren(); var strong=document.createElement('strong'); strong.textContent=h.name;
  $('hud').append(strong,document.createTextNode('Reikä '+(round.hole+1)+'/9 · Par '+h.par+' · Lyönnit '+p.strokes));
  if(online) {
    var who=document.createElement('div');who.id='who';
    round.players.forEach(function(q,i){
      var row=document.createElement('span'),dot=document.createElement('i'),name=document.createElement('b');
      row.className=i===round.turn?'on':'';dot.style.background=colors[i];name.textContent=q.name;row.append(dot,name);who.append(row);
    });
    $('hud').append(who);
  }
  $('hint').textContent=round.phase==='roll'?'Pallo vierii…':online?(mine()?'Sinun vuorosi · vedä ja päästä irti':p.name+' lyö'):'Vedä taaksepäin ja päästä irti';
  if(round.notice!==hiddenNotice)hiddenNotice='';
  $('notice').textContent=hiddenNotice?'':round.notice||'';
  if(round.notice&&round.notice!==lastNotice){
    clearTimeout(noticeTimer);lastNotice=round.notice;var held=round;
    noticeTimer=setTimeout(function(){if(round===held){round.notice='';lastNotice='';$('notice').textContent='';sendState();}},1500);
  }
}
// A touch hides the notice on this phone only; the host's timer still ends it for the room.
function hideNotice() { if(round&&round.notice){hiddenNotice=round.notice;$('notice').textContent='';} }
var banks=0; // Room-only, never part of a saved round.
function sendState(to) { if(online&&R.isHost&&round) R.send({t:'state',round:roomRound,state:round,aim:aim,banks:banks},to); }
function finishRecord() {
  if(!round||round.phase!=='end') return;
  if(online&&!R.once(roomRound)) return;
  var p=online?round.players.find(p=>p.id===R.me):round.players[0]; if(!p) return;
  var score=total(p);
  if(online) {
    var records=load('kaverit',{rounds:0,best:null});
    save('kaverit',{rounds:(records.rounds||0)+1,best:records.best===null?score:Math.min(records.best,score)});
    return;
  }
  var best=load('paras',null);
  // Solo progress and room results are intentionally separate.
  if(best===null||score<best) save('paras',score);
  var holes=load('reiat',[]); if(!Array.isArray(holes)) holes=[];
  p.scores.forEach((n,i)=>{holes[i]=Number.isFinite(holes[i])?Math.min(holes[i],n):n;}); save('reiat',holes);
  // The first score asks for a nickname: put off until the card is under it (see showCard).
  if(window.AiPelitScores) askName=AiPelitScores.submit(score,true)===true;
}
function showCard() {
  stopSound(); $('card').style.display='flex'; $('menu').style.display='none';
  $('hud').classList.add('hidden'); $('bottom').classList.add('hidden'); $('notice').textContent='';
  var end=round.phase==='end';
  $('cardTag').textContent=end?'Yhdeksän reikää pelattu':'Reikä '+(round.hole+1)+'/9';
  $('cardTitle').textContent=end?'Kierros pelattu!':HOLES[round.hole].name;
  var mineP=round.players.find(p=>p.id===(online?R.me:'solo'))||round.players[0];
  var parSoFar=HOLES.slice(0,round.hole+1).reduce((n,h)=>n+h.par,0);
  $('summary').textContent=total(mineP)+' lyöntiä · '+relative(total(mineP)-parSoFar)+(end&&!online&&total(mineP)===load('paras',null)?' · Oma ennätys!':'');
  $('cardNames').textContent=online?round.players.map((p,i)=>(i+1)+': '+p.name).join(' · '):'';
  var table=$('scoreRows'); table.replaceChildren();
  var caption=document.createElement('caption'); caption.textContent=online?'Pelaajat numerojärjestyksessä':'Tuloskortti'; table.append(caption);
  var head=table.createTHead().insertRow();
  var bests=load('reiat',[]);if(!Array.isArray(bests))bests=[];
  var bestOf=i=>Number.isFinite(bests[i])?bests[i]:'–',extra=online?[]:['Ennätys'];
  ['Reikä','Par',...round.players.map((p,i)=>online?String(i+1):'Sinä'),...extra].forEach(s=>{var th=document.createElement('th');th.textContent=s;head.append(th);});
  var body=table.createTBody();
  HOLES.forEach((h,i)=>{var row=body.insertRow(); [String(i+1),h.par,...round.players.map(p=>p.scores[i]||'–'),...(online?[]:[bestOf(i)])].forEach(s=>row.insertCell().textContent=s);});
  var foot=table.createTFoot().insertRow(); ['Yht.',PAR,...round.players.map(total),...(online?[]:[HOLES.every((h,i)=>Number.isFinite(bests[i]))?HOLES.reduce((n,h,i)=>n+bests[i],0):'–'])].forEach(s=>foot.insertCell().textContent=s);
  if(online&&end) {
    var details=document.createElement('details'),label=document.createElement('summary');
    label.textContent='Tuloskortti · '+total(mineP)+' lyöntiä';details.append(label);
    var names=document.createElement('p');names.textContent=$('cardNames').textContent;details.append(names);
    var copy=table.cloneNode(true);copy.removeAttribute('id');copy.style.cssText='width:100%;text-align:center;font-size:13px';details.append(copy);
    R.extra(details);
  }
  $('next').textContent=end?(online?'Takaisin huoneeseen':'Pelaa uudestaan'):(authority()?'Seuraava reikä':'Odotetaan huoneen tekijää');
  $('next').disabled=!end&&!authority(); $('toMenu').classList.toggle('hidden',online||!end);
  $('board').replaceChildren();
  if(end&&window.AiPelitScores) AiPelitScores.list('minigolf').then(function(data){ if(!round||round.phase!=='end')return; $('board').replaceChildren(); (data.rows||[]).slice(0,10).forEach(row=>$('board').append(AiPelitScores.row('minigolf',row,false))); }).catch(function(){});
  if(askName){askName=false;AiPelitScores.prompt();}
  askDraw();
}
function nextHole() {
  if(!round||round.phase!=='hole'||!authority()) return;
  round.hole++;
  if(online) { round.starterId=nextId(round.rotation,round.starterId);round.turn=round.players.findIndex(p=>p.id===round.starterId);keepNextStarter(round); }
  else { round.turn=0;round.starterId=round.players[0].id; }
  round.seq++; round.phase='aim'; round.shotTime=0;
  round.players.forEach(p=>{p.strokes=0;p.ball=golfBall(HOLES[round.hole].tee);});
  round.notice='Reikä '+(round.hole+1)+'/9 · '+HOLES[round.hole].name+' · Par '+HOLES[round.hole].par;
  keepRound(); showPlay(); sendState();
}
function advance() {
  aim=dragging=null; round.seq++;
  if(round.players.every(p=>p.scores[round.hole]!==undefined)) {
    round.phase=round.hole===8?'end':'hole';
    if(round.phase==='end') {
      finishRecord(); keepRound();
      if(!online) turnFriends.finish('Tulos: '+total(round.players[0])+' lyöntiä');
      if(online) { R.deliver({t:'result',round:roomRound,state:round}); R.endRound(); }
    } else {round.holeTime=0;keepRound();}
    if(online||round.phase==='end')showCard();else {updateHUD();askDraw();}
    sendState(); return;
  }
  for(var i=1;i<=round.players.length;i++) { var k=(round.turn+i)%round.players.length;
    if(round.players[k].scores[round.hole]===undefined) {round.turn=k;break;}
  }
  round.phase='aim'; keepRound(); updateHUD(); sendState(); askDraw();
}
function settle() {
  var p=round.players[round.turn],b=p.ball;
  if(b.water) {
    p.strokes=Math.min(7,p.strokes+1); p.ball=golfBall(round.origin); round.notice='Veteen · yksi rangaistuslyönti'; sound('loiskis');
  } else if(b.holed) {
    p.scores[round.hole]=p.strokes;
    var d=p.strokes-HOLES[round.hole].par;
    round.notice=p.strokes===1?'Yhdellä reikään!':d===0?'Par!':d===-1?'Birdie!':d===1?'Bogi':relative(d);
    sound('naksu',.2); sound('onnistui',.2);
    // Per-hole progress is earned now, even if this round is never finished.
    if(!online) { var records=load('reiat',[]); if(!Array.isArray(records)) records=[];
      records[round.hole]=Math.min(records[round.hole]||7,p.strokes);save('reiat',records); }
  }
  if(p.scores[round.hole]===undefined&&p.strokes>=6) { p.scores[round.hole]=7; round.notice='Lyöntiraja · reiän tulos 7'; }
  stopSound(); advance();
}
function shoot(a,p,seq,id) {
  if(!round||round.phase!=='aim'||!authority()||(online&&R.paused)||seq!==round.seq||id!==round.players[round.turn].id) return false;
  if(!Number.isFinite(a)||!Number.isFinite(p)||p<=0||p>1) return false;
  p=Math.max(MIN_POWER,p);
  var player=round.players[round.turn],b=player.ball;
  round.origin=[b.x,b.y]; player.strokes++; b.vx=Math.cos(a)*p*MAX_SPEED; b.vy=Math.sin(a)*p*MAX_SPEED;
  round.phase='roll'; round.shotTime=0; round.notice=''; aim=dragging=aimTrack=null;
  sound('puu'); keepRound(); updateHUD(); sendState(); askDraw(); return true;
}
function step(dt) {
  if(!round||!authority()||(online&&R.paused))return;
  if(round.phase==='hole'&&!online){round.holeTime=(round.holeTime||0)+dt;if(round.holeTime>=1.2)nextHole();return;}
  if(!['aim','roll'].includes(round.phase))return;
  accumulator+=dt;
  while(accumulator>=FIXED_DT) {
    accumulator-=FIXED_DT; round.time+=FIXED_DT;
    if(round.phase==='roll') {
      round.shotTime+=FIXED_DT;
      var b=round.players[round.turn].ball,e=golfStep(b,HOLES[round.hole],FIXED_DT,round.time);
      if(e&&round.time-lastNoise>.08) { if(e==='wall') { banks++; sound('osuma',.16); } if(e==='sand')sound('hiekka',.16);lastNoise=round.time; }
      if(round.shotTime>25) b.vx=b.vy=0;
      if(!b.vx&&!b.vy) {settle();break;}
    }
  }
}
// The host's own events play its sounds; a guest hears them from the state it is sent.
function hearState(was,now,count) {
  if(Number.isInteger(count)&&count>banks) {
    banks=count;
    if(was&&was.hole===now.hole) sound('osuma',.16);
  }
  if(!was||was.hole!==now.hole) return;
  if(was.phase==='aim'&&now.phase==='roll') sound('puu');
  var a=was.players[was.turn],b=now.players[was.turn];
  if(a&&b&&b.ball.holed&&!a.ball.holed) {sound('naksu',.2);sound('onnistui',.2);}
  if(now.notice!==was.notice&&/^Veteen/.test(now.notice||'')) sound('loiskis');
}
function receive(m,from) {
  if(!online||!m||m.round!==roomRound) return;
  if(R.isHost) {
    if(!round) return;
    if(m.t==='shot') shoot(m.a,m.p,m.seq,from);
    if(m.t==='aim'&&round.phase==='aim'&&from===round.players[round.turn].id&&m.seq===round.seq&&Number.isFinite(m.a)&&Number.isFinite(m.p)) {
      aim={a:m.a,p:m.p>0?Math.max(MIN_POWER,Math.min(1,m.p)):0,st:Number.isFinite(m.st)?m.st:null};heardAim(aim);sendState();updateHUD();askDraw();
    }
  } else if(from===roomHost&&(m.t==='state'||m.t==='result')&&m.state) {
    var ownAim=dragging&&mine()?aim:null;
    var was=round;round=clone(m.state);hearState(was,round,m.banks); aim=ownAim&&mine()&&round.phase==='aim'?ownAim:m.aim||null; accumulator=0; heardAim(aim);
    if(round.phase!=='aim'||!mine())dragging=null;
    if(round.phase==='end') {finishRecord();showCard();}
    else if(round.phase==='hole') showCard(); else showPlay();
  }
}
if(R) {
  R.turns(id=>!!(round&&online&&round.phase==='aim'&&round.players[round.turn].id===id));
  R.on('start',s=>{
    if(turnFriends.viewing) {
      round=null; online=false;
      $('menu').style.display='none';
      $('notice').textContent='Odotetaan rataa…';
      return;
    }
    R.extra(null);online=true;banks=0;roomRound=s.round;roomHost=R.hostId;round=null;aim=dragging=aimTrack=null;accumulator=0; stopSound();
    if(R.isHost) { round=fresh(s.players,roomRotation(s.players));keepNextStarter(round);showPlay();sendState(); }
    else { $('menu').style.display='none';$('card').style.display='none';$('notice').textContent='Odotetaan rataa…'; }

  });
  R.on('message',receive);
  R.on('hello',id=>sendState(id));
  R.on('skip',function(ids) {
    if(!online||!R.isHost||!round||round.phase!=='aim'||!ids.includes(round.players[round.turn].id))return;
    round.players[round.turn].scores[round.hole]=7;round.notice='Vuoro ohitettu · tulos 7';advance();
  });
  R.on('lobby',menu); R.on('menu',menu);
  R.on('leave',menu);
}
$('play').onclick=()=>turnFriends.start(newRound); $('resume').onclick=()=>turnFriends.start(resumeRound);
$('friends').onclick=()=>turnFriends.room(); $('scores').onclick=()=>AiPelitScores.open();
$('toMenu').onclick=()=>{R.detachSolo();menu();};
$('next').onclick=function() {
  if(!round) return;
  if(round.phase==='hole') nextHole();
  else if(round.phase==='end') {if(online) R.backToRoom('Kierros pelattu','win');else turnFriends.start(newRound);}
};
document.addEventListener('visibilitychange',function(){
  if(turnFriends.viewing){askDraw();return;}
  var pulling=dragging&&online&&round&&round.phase==='aim';
  aim=dragging=null; if(pulling)aimNow(); if(document.hidden){keepRound();stopSound();}else{lastFrame=0;askDraw();}
});
window.addEventListener('pagehide',keepRound);

const turnFriends=installTurnFriends({
  buttons:['next','toMenu','play','resume','friends'],
  playing:()=>!!round&&round.phase!=='end',
  capture:()=>({round,aim,banks}),
  valid:({round:r,aim:a,banks:b})=>validSave(r)&&r.turn===0&&Number.isFinite(b)
    &&r.players[0].scores.length===r.hole+Number(['hole','end'].includes(r.phase))
    &&(r.phase!=='roll'||(Array.isArray(r.origin)&&r.origin.length===2&&r.origin.every(Number.isFinite)))
    &&(a===null||[a?.a,a?.p].every(Number.isFinite)),
  draw(p) {
    round=p.round; aim=p.aim; banks=p.banks;
    showPlay();
  },
  release() { dragging=aim=null; aimNow(); askDraw(); }
});
