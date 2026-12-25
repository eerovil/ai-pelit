'use strict';
var canvas=$('c'),ctx=canvas.getContext('2d'),W=0,H=0,scale=1,ox=0,oy=0,side=false,rotationGrace=0,parkedAim=false;
function fit() {
  var box=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
  var rotated=W&&((box.width>box.height)!==side);
  W=box.width;H=box.height;side=W>H;
  if(rotated){rotationGrace=performance.now()+1000;if(dragging)dragging.reanchor=true;}
  canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  var h=round?HOLES[round.hole]:HOLES[0];
  var top=side?76:112,bottom=side?46:100;
  scale=Math.min((W-44)/(side?h.h:h.w),(H-top-bottom)/(side?h.w:h.h));
  ox=(W-(side?h.h:h.w)*scale)/2;oy=top+(H-top-bottom-(side?h.w:h.h)*scale)/2;
  askDraw();
}
function P(x,y) { var h=round?HOLES[round.hole]:HOLES[0];return side?[ox+(h.h-y)*scale,oy+x*scale]:[ox+x*scale,oy+y*scale]; }
function worldVector(x,y) {return side?[y,-x]:[x,y];}
function screenVector(x,y) {return side?[-y,x]:[x,y];}
function path(points,fill,stroke,width) {
  ctx.beginPath();points.forEach((p,i)=>{var q=P(...p);i?ctx.lineTo(...q):ctx.moveTo(...q);});
  if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width||1;ctx.stroke();}
}
function rect(r,fill) { path([[r[0],r[1]],[r[0]+r[2],r[1]],[r[0]+r[2],r[1]+r[3]],[r[0],r[1]+r[3]]],fill); }
function circle(x,y,r,fill,stroke,width) {var p=P(x,y);ctx.beginPath();ctx.arc(...p,r*scale,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width||1;ctx.stroke();}}
// The same scattered sand grains every frame.
function grain(i) {var n=Math.sin(i*12.9898)*43758.5453;return n-Math.floor(n);}
function draw() {
  ctx.clearRect(0,0,W,H);
  var h=round?HOLES[round.hole]:HOLES[0];
  rect([-.12,-.12,h.w+.24,h.h+.24],'#897753');
  rect([0,0,h.w,h.h],'#4e9761');
  for(var y=0;y<h.h-.001;y+=.8) rect([0,y,h.w,Math.min(.4,h.h-y)],'#529b65');
  h.sand.forEach(function(r){rect(r,'#dbc58f');for(var i=0;i<30;i++){var x=r[0]+grain(i)*r[2],y=r[1]+grain(i+50)*r[3];circle(x,y,.018,'#b49a60');}});
  h.water.forEach(function(r){rect(r,'#4da5b5');for(var y=r[1]+.2;y<r[1]+r[3];y+=.3)path([[r[0]+.12,y],[r[0]+r[2]-.12,y]],null,'#88cbd2',1);});
  h.slopes.forEach(function(r){rect(r,'#73a866');for(var y=r[1]+.35;y<r[1]+r[3];y+=.6)for(var x=r[0]+.35;x<r[0]+r[2];x+=.6)path([[x-.09,y-.09],[x+.09,y],[x-.09,y+.09]],null,'#bed59b',2);});
  h.walls.forEach(w=>{path([[w[0],w[1]],[w[2],w[3]]],null,'#e5d7a5',8);path([[w[0],w[1]],[w[2],w[3]]],null,'#92835b',2);});
  h.bumpers.forEach(p=>{circle(p[0],p[1]+.04,p[2]+.04,'#376646');circle(...p,'#e5c270','#fbe4a4',3);circle(p[0],p[1],p[2]*.5,'#b68e48');});
  if(h.mill) {
    var m=h.mill,a=(round?round.time:0)*m[3];
    for(var j=0;j<2;j++){var x=Math.cos(a+j*Math.PI/2)*m[2],y=Math.sin(a+j*Math.PI/2)*m[2];path([[m[0]-x,m[1]-y],[m[0]+x,m[1]+y]],null,'#f2d9ad',8);}
    circle(m[0],m[1],.17,'#af7351');
  }
  circle(...h.cup,.23,'#326947');circle(...h.cup,.18,'#132b24');
  var cup=P(...h.cup);ctx.strokeStyle='#fff4d2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cup[0]+2,cup[1]-3);ctx.lineTo(cup[0]+2,cup[1]-29);ctx.stroke();ctx.fillStyle='#f4cb71';ctx.beginPath();ctx.moveTo(cup[0]+3,cup[1]-29);ctx.lineTo(cup[0]+20,cup[1]-23);ctx.lineTo(cup[0]+3,cup[1]-17);ctx.fill();
  var players=round?round.players:[{ball:golfBall(h.tee)}];
  players.forEach(function(p,i){var b=p.ball;if(b.holed||b.water)return;var active=!round||i===round.turn;ctx.globalAlpha=active?1:.35;circle(b.x+.035,b.y+.05,BALL_RADIUS*1.2,'#264936');circle(b.x,b.y,BALL_RADIUS,colors[i],'#ffffff',1);if(active)circle(b.x-.025,b.y-.03,.025,'white');ctx.globalAlpha=1;});
  if(round&&aim&&aim.p>0&&round.phase==='aim') {
    var b=round.players[round.turn].ball,s=shownAim();drawAimLine(b.x,b.y,s.a,s.p);
  }
}
// The aim line alone shows the power (#438): it grows longer, thicker and from pale yellow to red.
function aimLineColor(p) {
  var stops=[[0,[255,242,188]],[.55,[255,198,90]],[1,[238,74,52]]],i=p<=.55?0:1,a=stops[i],b=stops[i+1],t=(p-a[0])/(b[0]-a[0]);
  return 'rgb('+a[1].map((c,k)=>Math.round(c+(b[1][k]-c)*t)).join(',')+')';
}
function aimLineLength(p) { return .35+p*3.1; }
function drawAimLine(x,y,a,power) {
  var p=Math.max(0,Math.min(1,power)),len=aimLineLength(p),v=[Math.cos(a),Math.sin(a)];
  var start=P(x+v[0]*BALL_RADIUS*1.4,y+v[1]*BALL_RADIUS*1.4),end=P(x+v[0]*len,y+v[1]*len);
  var dx=end[0]-start[0],dy=end[1]-start[1],d=Math.hypot(dx,dy)||1,ux=dx/d,uy=dy/d,width=3+p*5,head=8+p*8;
  var tip=[end[0]-ux*head*.6,end[1]-uy*head*.6],color=aimLineColor(p);
  ctx.lineCap='round';
  [['rgba(20,50,36,.45)',width+4],[color,width]].forEach(function(s){
    ctx.strokeStyle=s[0];ctx.lineWidth=s[1];ctx.beginPath();ctx.moveTo(...start);ctx.lineTo(...tip);ctx.stroke();
  });
  ctx.fillStyle=color;ctx.strokeStyle='rgba(20,50,36,.45)';ctx.lineWidth=2;ctx.beginPath();
  ctx.moveTo(end[0]+ux*head*.4,end[1]+uy*head*.4);
  ctx.lineTo(end[0]-ux*head*.7-uy*head*.6,end[1]-uy*head*.7+ux*head*.6);
  ctx.lineTo(end[0]-ux*head*.7+uy*head*.6,end[1]-uy*head*.7-ux*head*.6);
  ctx.closePath();ctx.stroke();ctx.fill();ctx.lineCap='butt';
}
function askDraw() { if(!raf&&!document.hidden) raf=requestAnimationFrame(frame); }
function frame(now) {
  raf=0;var dt=lastFrame?Math.min(.1,(now-lastFrame)/1000):0;lastFrame=now;
  if(round&&['aim','roll','hole'].includes(round.phase)&&(!online||!R.paused)) {
    if(authority()) step(dt);
    if(online&&R.isHost&&now-lastSend>66){sendState();lastSend=now;}
    if(!turnFriends.viewing&&round.phase==='roll'&&S) {if(!rollingSound)rollingSound=S.loop('rullaus',{vol:.08});var b=round.players[round.turn].ball;rollingSound.set({vol:Math.min(.12,Math.hypot(b.vx,b.vy)*.025),rate:.7+Math.hypot(b.vx,b.vy)*.15});}
    else stopSound();
  } else stopSound();
  draw();
  if(!turnFriends.viewing&&round&&['aim','roll','hole'].includes(round.phase)&&(round.phase==='roll'||(round.phase==='hole'&&!online)||HOLES[round.hole].mill||aimGliding())&&(!online||!R.paused)) askDraw();
  else lastFrame=0;
}
function pointer(e) { var r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]; }
function dragAim(e) {
  if(!dragging||e.pointerId!==dragging.id||!canAim())return;
  // A finger may move before the resize observer has seen the turn: an old box would read it as a wild pull.
  var box=canvas.getBoundingClientRect();if(box.width!==W||box.height!==H)fit();
  var p=pointer(e);
  if(dragging.reanchor){dragging.x=p[0];dragging.y=p[1];dragging.base=aim?{a:aim.a,p:aim.p}:null;dragging.reanchor=false;}
  var base=dragging.base?screenVector(Math.cos(dragging.base.a)*dragging.base.p*Math.min(W,H)*.3,Math.sin(dragging.base.a)*dragging.base.p*Math.min(W,H)*.3):[0,0];
  var dx=dragging.x-p[0]+base[0],dy=dragging.y-p[1]+base[1],len=Math.hypot(dx,dy),v=worldVector(dx,dy);
  aim=len?{a:Math.atan2(v[1],v[0]),p:Math.max(MIN_POWER,Math.min(1,len/(Math.min(W,H)*.3))),length:len,st:stamp()}:null;
  if(online)sendAim();
  updateHUD();askDraw();
}
// At most 10 aims a second; the last one of a pull that stops goes out when the gap is over (#537).
var aimTimer=0;
function sendAim() {
  if(!dragging||!online||!canAim())return;
  var wait=dragging.sent+100-performance.now();
  if(wait>0){if(!aimTimer)aimTimer=setTimeout(function(){aimTimer=0;sendAim();},wait);return;}
  aimNow();dragging.sent=performance.now();
}
// The aim as it is now (none: power 0), straight away: the end of a pull that did not shoot.
function aimNow() {
  if(!online||!round||!mine())return;
  if(R.isHost)sendState();else R.send({t:'aim',round:roomRound,seq:round.seq,a:aim?aim.a:0,p:aim?aim.p:0,st:aim&&aim.st||stamp()});
}
canvas.addEventListener('pointerdown',function(e){hideNotice();if(!canAim()||dragging)return;var p=pointer(e);dragging={id:e.pointerId,x:p[0],y:p[1],sent:0,base:parkedAim&&aim?{a:aim.a,p:aim.p}:null};if(!parkedAim)aim=null;parkedAim=false;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',dragAim);
canvas.addEventListener('pointerup',function(e){
  if(!dragging||e.pointerId!==dragging.id)return;
  // A resize preserves the existing world-space aim until the finger next moves.
  if(!aim)dragAim(e);
  var shot=aim;dragging=null;aim=null;
  if(shot&&shot.length>0&&canAim()) {
    if(authority())shoot(shot.a,shot.p,round.seq,round.players[round.turn].id);
    else R.send({t:'shot',round:roomRound,seq:round.seq,a:shot.a,p:shot.p});
  } else aimNow();
  updateHUD();askDraw();
});
canvas.addEventListener('pointercancel',function(){
  dragging=null;
  if(aim&&canAim()&&performance.now()<rotationGrace){parkedAim=true;round.notice='Tähtäys säilyi · vedä säätääksesi, napauta lyödäksesi';}
  else {aim=null;parkedAim=false;}
  if(round&&round.phase==='aim')aimNow();
  updateHUD();askDraw();
});
new ResizeObserver(fit).observe(canvas);
// The shared room library owns its pause screen; wake drawing when it resumes.
var wasPaused=false;
setInterval(function(){if(online&&round){var p=R.paused;if(p!==wasPaused){wasPaused=p;lastFrame=0;askDraw();}}},200);
fit();menu();
