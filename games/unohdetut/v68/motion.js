'use strict';
// Frame-local effects. Keep one instance buffer even in a crowd.
function contactShadows(T,scene,layer) {
  const c=document.createElement('canvas');
  c.width=c.height=64;
  const ctx=c.getContext('2d'), gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(20,18,42,.88)');
  gradient.addColorStop(.42,'rgba(20,18,42,.48)');
  gradient.addColorStop(1,'rgba(24,22,44,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,64,64);
  const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const mat=new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false});
  const m=new T.Matrix4();
  const scale=new T.Vector3();
  let batch;
  return (enabled,hero,friends,folk,helpers,beasts)=>{
    if(!enabled) {
      if(batch) batch.visible=false;
      return 0;
    }
    const size=1+friends.length+folk.length+helpers.length+beasts.size;
    if(!batch || batch.instanceMatrix.count<size) {
      if(batch) { scene.remove(batch); batch.dispose(); }
      batch=layer(new T.InstancedMesh(geo,mat,Math.max(64,size*2)),1);
      batch.frustumCulled=false;
      scene.add(batch);
    }
    batch.count=0;
    const add=(o,width=1.76,length=1.48)=>{
      if(!o.visible) return;
      const s=o.scale.x;
      m.makeRotationY(o.facing?.yaw||0).scale(scale.set(width*s,1,length*s));
      m.setPosition(o.position.x,o.position.y>0 && o.position.y<.074?.005+Math.max(.03,o.position.y):.035,o.position.z);
      batch.setMatrixAt(batch.count++,m);
    };
    add(hero);
    for(const o of friends) add(o);
    for(const o of folk) add(o);
    for(const {actor} of helpers) add(actor);
    for(const b of beasts.values()){
      const r=b.userData.radius;
      const weight=b.userData.weight??1;
      add(b,(.84+r*2.15)*weight,(1.18+r*2.82)*weight);
    }
    batch.visible=batch.count>0;
    batch.instanceMatrix.needsUpdate=true;
    return batch.count;
  };
}

// Blend only the drawn heading. The simulation aims immediately.
function fightPose(model,h,face) {
  const aim=h.dodge && (h.dx || h.dz)?Math.atan2(h.dx,h.dz):h.a;
  face(model,aim,false,h.swing>.18);
}

// Interruptions and missing snapshots must recover from the last drawn
// angle. Keep the quick wind-up, then follow the moving gait more gently.
function recoverStrike(m,h,dt) {
  const active=h.swing>.18 || h.draw>0 || h.wordT>.2;
  // A sword's strike comes home all the way at one pace.
  m.recover=active?(h.swing>.18 && Saga.kind(h.path||h)===1?.26:.14):Math.max(0,(m.recover||0)-dt);
  return !active && m.recover>0;
}

// Neck and shoulders follow opposite forelegs. Keep a little movement
// after each foot plants, but none left over when standing still.
function animalStep(u,f,wind,gone,dt,mix,gallop,dazed,land) {
  const elk=f.kind==='hirvi', wolf=f.kind==='susi';
  const lock=elk && f.move==='charge' && (gallop || f.st==='wind' && (f.lane || f.t<=.35*(f.half?.78:1)));
  u.land=land;
  const speed=Math.min(1,gone/Math.max(.001,dt*3));
  u.pace=(u.pace||0)+(speed-(u.pace||0))*mix;
  const sway=Math.sin(u.walk)*u.pace;
  const nod=gallop?Math.sin(u.bound-.7):Math.sin(2*u.walk-.7)*u.pace;
  const head=u.neck.rotation;
  const fall=wolf?u.stumble||0:0, side=f.x0>f.z0?1:-1;
  const dip=elk?(lock?.61:dazed?.41*dazed:.32*wind):.24*wind+.23*land+.42*fall;
  head.x+=(dip+.13*nod-head.x)*mix;
  head.y+=(-.16*sway-head.y)*mix;
  head.z+=(-.09*sway-head.z)*mix;
  if(!elk) u.body.rotation.z+=(.12*sway+side*fall*(.5+.1*Math.sin(f.t*21))-u.body.rotation.z)*mix;
  // It tips over at the hips, so that the legs stay in their sockets.
  if(wolf) u.body.position.x=.5*Math.sin(u.body.rotation.z);
  for(let i=0;i<u.legs.length;i++) {
    const leg=u.legs[i];
    const front=i<2, knee=leg.userData.knee;
    if(elk && !front) continue;
    const bend=(front?1:-1)*wind;
    const tuck=wolf?(front?.28:-.85)*wind:0;
    const plant=front?-.6*land:.35*land;
    const reach=wolf && gallop?(front?-.35:.28):0;
    const fold=knee?.72*dazed:0;
    const launch=wolf && gallop && leapTime(f)-f.t<.11;
    const swing=launch?(front?-1.12:1):leg.userData.swing+.38*bend+tuck+plant+reach-fold+
      fall*(front?((i?1:-1)===side?.95:-.55):.3);
    leg.rotation.x+=(swing-leg.rotation.x)*mix;
    if(knee) knee.rotation.x+=(2*fold-knee.rotation.x)*mix;
    const height=(elk?1.6:.5)-(elk?.27:.14)*wind-(front?.14:.05)*land;
    leg.position.y+=(height-leg.position.y)*mix;
    if(knee) leg.position.y-=1.56*(1-Math.cos(knee.rotation.x/2))*mix;
    leg.rotation.z+=((i%2?1:-1)*(elk?.21:.48)*wind-leg.rotation.z)*mix;
  }
  if(elk) {
    // Limit the transformed muzzle, including the body's pitch and recoil.
    const neck=u.neck,body=u.body;
    neck.position.z+=(1.01-neck.position.z)*mix;
    neck.updateMatrix(); body.updateMatrix();
    // The rump moves forward as the chest drops. Follow its hip sockets,
    // keeping each hind hoof planted at its standing point during stun.
    u.plant=(u.plant||0)+(dazed-(u.plant||0))*mix;
    for(let i=2;i<4;i++) {
      const leg=u.legs[i], x=i===2?-.45:.45;
      const rest=leg.userData.rest;
      const hip=leg.position.copy(rest).applyMatrix4(body.matrix);
      hip.lerp(rest,1-u.plant);
      hip.y-=.27*wind;
      const dz=hip.z+1, dx=x-hip.x;
      const length=Math.hypot(hip.y,dz);
      leg.scale.y=1+(Math.hypot(length,dx)/1.6-1)*u.plant;
      const stride=leg.userData.stride||0;
      leg.userData.stride=stride+(leg.userData.swing-.38*wind-stride)*mix;
      leg.rotation.x=leg.userData.stride+Math.atan2(dz,hip.y);
      leg.rotation.z=Math.atan2(dx,length)+(i===2?-1:1)*.21*wind;
    }
    const nose=u.tip??=neck.position.clone();
    const depth=()=>{
      let tip=-Infinity;
      for(const x of [-.2,.2]) for(const y of [.65,.99])
        tip=Math.max(tip,nose.set(x,y,1.49).applyMatrix4(neck.matrix).applyMatrix4(body.matrix).z);
      return tip;
    };
    u.nose=depth();
    if(lock && u.nose>KIND.hirvi.r+.7) {
      neck.position.z-=(u.nose-KIND.hirvi.r-.7)/body.matrix.elements[10];
      neck.updateMatrix(); u.nose=depth();
    }
  }
}

// The elk goes down in turns: forelegs, hind legs, a heavy lean to one side with
// the legs folded under it, a still moment, then moss and snow in its place. Seconds from the last blow.
const ELK={down:1.14,moss:1.65,end:2.55};
function elkStages(t,ease) {
  const part=(from,time)=>ease((t-from)/time);
  return {front:part(0,.44),hind:part(.32,.44),lie:part(.68,.46),moss:part(ELK.moss,.36),snow:part(1.95,.3),sink:part(2.2,.35)};
}
function elkDown(b,t,ease) {
  const u=b.userData,fall=u.fall,{body,neck}=u,s=elkStages(t,ease);
  const from=fall.from??={y:body.position.y,x:body.rotation.x,z:body.position.z};
  const a=fall.a,lean=.5*s.lie,shift=.5*Math.sin(lean)*fall.scale;
  b.visible=s.moss<1;
  b.rotation.set(0,a,lean,'YXZ');
  b.position.set(fall.x+Math.cos(a)*shift,fall.scale*(.12*s.lie-2.7*s.moss**2),fall.z-Math.sin(a)*shift);
  u.weight=1-s.moss;
  // Each pair of legs lets its own end of the trunk down.
  const low=1.22,ends=(s.front+s.hind)/2;
  body.scale.y=1;
  body.position.y=from.y*(1-s.front)-low*ends;
  body.rotation.x=from.x*(1-s.front)+.42*(s.front-s.hind);
  body.position.z=from.z*(1-s.front)-.5*(s.front-s.hind);
  body.rotation.z*=1-s.front;
  neck.rotation.x+=(.5*(s.front-s.hind)+.8*s.lie-neck.rotation.x)*s.front;
  neck.rotation.y*=1-s.front; neck.rotation.z+=(.35*s.lie-neck.rotation.z)*s.front;
  body.updateMatrix();
  u.legs.forEach((leg,i)=>{
    const front=i<2,side=i%2?1:-1,go=front?s.front:s.hind;
    leg.position.copy(leg.userData.rest).applyMatrix4(body.matrix);
    // The hoof stays on the ground while the joint above it comes down.
    const bend=Math.acos(Math.max(.1,Math.min(1,leg.position.y/1.6)));
    const turn=front?-bend:-.85*bend-.2*s.lie;
    leg.rotation.x+=(turn-leg.rotation.x)*go;
    leg.rotation.z+=(side*.22*(1-s.lie)-leg.rotation.z)*go;
    leg.scale.y+=(1-leg.scale.y)*go;
    const knee=leg.userData.knee;
    if(knee) knee.rotation.x+=(2*bend-knee.rotation.x)*go;
  });
}
const fallTime=fall=>({hirvi:ELK.end,halla:.8,kanto:.8})[fall.kind]||(fall.wolf?.62:.48);
function fallPose(b,dt,ease,winter,hot,solid,beasts,people=[]) {
  const u=b.userData, fall=u.fall, t=Math.max(0,fall.age-(fall.flight?.24:0));
  const elk=fall.kind==='hirvi', wolf=u.neck && !elk;
  if(t>=fallTime(fall)) return false;
  // Once another enemy enters the fallen silhouette, retire it for
  // good. Do not let a body flash back into view after the pack passes.
  if(!fall.flight || t>0) for(const other of beasts.values()) {
    if(!other.visible || other.userData.fall) continue;
    const clearance=(elk?2.8:1.25)*fall.scale+other.userData.radius*other.scale.x;
    if(Math.hypot(other.position.x-fall.x,other.position.z-fall.z)<clearance) {
      if(!elk) return false;
      // The elk is seen to go down first. Then it goes straight to moss, once.
      if(!fall.broken && t>=ELK.down) { fall.broken=true; fall.age=Math.max(fall.age,ELK.moss+(fall.flight?.24:0)); }
    }
  }
  // Somebody standing behind the fallen elk is not kept hidden by it.
  if(elk && !fall.broken && t>=ELK.down && people.some(o=>Math.abs(o.x-fall.x)<2.4*fall.scale && fall.z-o.z>-.4 && fall.z-o.z<3.4*fall.scale)) {
    fall.broken=true; fall.age=Math.max(fall.age,ELK.moss+(fall.flight?.24:0));
  }
  if(fall.kind==='halla' || fall.kind==='kanto') {
    // A thrown body comes down whole. Then only its pieces are drawn.
    b.visible=!!fall.flight && t<=0;
    if(b.visible) {
      const w=ease(fall.age/.24);
      b.position.set(fall.flight[0]*(1-w)+fall.x*w,.8*Math.sin(Math.PI*w),fall.flight[1]*(1-w)+fall.z*w);
    }
    fall.age+=dt;
    return true;
  }
  if(elk) {
    elkDown(b,Math.max(0,fall.age-(fall.flight?.24:0)),ease);
  } else {
    const tip=ease(t/.28);
    const sink=wolf?ease((t-.37)/.25):ease((t-.28)/.2);
    b.visible=true;
    b.rotation.set(-.27*(1-tip),fall.a,1.48*tip,'YXZ');
    if(wolf) {
      // Roll about the ribs. The hooves fold under the chest first.
      const shift=.45*Math.sin(1.48*tip)*fall.scale;
      b.position.x=fall.x+Math.cos(fall.a)*shift;
      b.position.z=fall.z-Math.sin(fall.a)*shift;
      b.position.y=fall.scale*(.19*tip-.64*sink);
      u.weight=1-sink;
      u.neck.rotation.x+=(.33-u.neck.rotation.x)*tip;
      winter.limp(u,t);
    } else {
      b.position.y=.36*tip+.24*Math.sin(Math.PI*tip)-.35*sink;
      b.scale.setScalar(fall.scale*(1-sink));
    }
  }
  if(fall.flight) {
    const w=ease(fall.age/.24);
    b.position.x=fall.flight[0]*(1-w)+fall.x*w;
    b.position.z=fall.flight[1]*(1-w)+fall.z*w;
    b.position.y+=.8*Math.sin(Math.PI*w);
  }
  u.body.material=t<.045?hot:solid;
  if(u.neck) u.neck.material=u.body.material;
  fall.age+=dt;
  return true;
}

// The server identifies the victim and cue, but sends no attack vector.
// Match the projectile from the last picture, then the closest matching
// swing. Without a cue, use the nearest hero or oppose the animal's facing.
function impactDirection(g,shots,x,z,cue,yaw) {
  if(cue!=null) {
    const shot=shots.find(s=>s.mine && s.cue===cue && Math.hypot(s.x-x,s.z-z)<3);
    if(shot && (shot.dx || shot.dz)) {
      const d=Math.hypot(shot.dx,shot.dz);
      return {dx:shot.dx/d,dz:shot.dz/d};
    }
  }
  let score=Infinity, dx=-Math.sin(yaw), dz=-Math.cos(yaw);
  for(const h of [...g.heroes,...(g.others||[])]) {
    const d=Math.hypot(x-h.x,z-h.z);
    const rank=d+(cue!=null && h.swingId===cue && h.swing>0 ? -5 : 0);
    if(d>.001 && rank<score) {
      score=rank;
      dx=(x-h.x)/d;
      dz=(z-h.z)/d;
    }
  }
  return {dx,dz};
}

function dodgePose(left,ease) {
  const phase=1-left/HERO.dodge;
  if(!left) return {leap:0,plant:0};
  const leap=ease((phase-.15)/.31)*(1-ease((phase-.49)/.29));
  const plant=ease(phase/.1)*(1-ease((phase-.14)/.16))+
    ease((phase-.65)/.16)*(1-ease((phase-.84)/.16));
  return {leap,plant};
}

function drawRecoil(b,f,dt,ease,hot,solid) {
  const u=b.userData, c=u.contact;
  if(!c) return;
  const kick=c.force*(1-ease((c.age-.045)/.19));
  u.body.material=c.age<.055?hot:solid;
  // Keep an attacking creature pointed down its warning lane.
  if(!['wind','act','stun'].includes(f.st)) {
    b.rotateX(-.42*kick);
    b.rotateZ(.18*kick);
    b.position.y+=.16*kick;
  }
  c.age+=dt;
  if(u.neck) {
    // A quick impulse, then settle. The next frame starts at f.x,f.z again.
    const pulse=ease(c.age/.065)*(1-ease((c.age-.065)/.175));
    const travel=(f.kind==='hirvi'?.115:.34)*pulse*Math.sqrt(c.force);
    b.position.x+=c.dx*travel;
    b.position.z+=c.dz*travel;
  }
  if(c.age>=.24) { u.contact=null; u.body.material=solid; }
  if(u.neck) u.neck.material=u.body.material;
}
