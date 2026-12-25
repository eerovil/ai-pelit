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
      m.setPosition(o.position.x,.035,o.position.z);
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

// Keep the attack's root aimed at its target. The visible rig can finish
// turning underneath it, without delaying movement or the simulation.
function fightPose(T,model,h,face) {
  const aim=h.dodge && (h.dx || h.dz)?Math.atan2(h.dx,h.dz):h.a;
  const striking=h.swing>0 || h.draw>0 || h.wordT>0;
  face(model,aim,false,h.swing>.18);
  if(!model.turnRig) {
    const pivot=model.turnRig=new T.Group();
    for(const child of [...model.children]) pivot.add(child);
    model.add(pivot);
  }
  if(striking && Number.isFinite(aim)) model.rotation.y=aim;
  model.turnRig.rotation.y=model.facing.yaw-model.rotation.y;
}

// Interruptions and missing snapshots must recover from the last drawn
// angle. Keep the quick wind-up, then follow the moving gait more gently.
function recoverStrike(m,h,dt) {
  const active=h.swing>.18 || h.draw>0 || h.wordT>.2;
  m.recover=active?.14:Math.max(0,(m.recover||0)-dt);
  return !active && m.recover>0;
}

// Neck and shoulders follow opposite forelegs. Keep a little movement
// after each foot plants, but none left over when standing still.
function animalStep(u,elk,wind,gone,dt,mix) {
  const speed=Math.min(1,gone/Math.max(.001,dt*3));
  u.pace=(u.pace||0)+(speed-(u.pace||0))*mix;
  const sway=Math.sin(u.walk)*u.pace;
  const nod=Math.sin(2*u.walk-.7)*u.pace;
  const head=u.neck.rotation;
  head.x+=((elk?.34:.24)*wind+.13*nod-head.x)*mix;
  head.y+=(-.16*sway-head.y)*mix;
  head.z+=(-.09*sway-head.z)*mix;
  if(!elk) u.body.rotation.z+=(.12*sway-u.body.rotation.z)*mix;
  for(let i=0;i<u.legs.length;i++) {
    const leg=u.legs[i];
    const bend=(i<2?1:-1)*wind;
    leg.position.y+=((elk?1.6:.5)-(elk?.27:.14)*wind-leg.position.y)*mix;
    leg.rotation.z+=((i%2?1:-1)*(elk?.21:.48)*wind-leg.rotation.z)*mix;
    leg.rotation.x+=.38*bend*mix;
  }
}

function fallPose(b,dt,ease,winter,hot,solid,beasts) {
  const u=b.userData, fall=u.fall, t=fall.age;
  const elk=fall.kind==='hirvi', wolf=u.neck && !elk;
  if(t>=(elk?1.16:wolf?.62:.48)) return false;
  // Once another enemy enters the fallen silhouette, retire it for
  // good. Do not let a body flash back into view after the pack passes.
  for(const other of beasts.values()) {
    if(!other.visible || other.userData.fall) continue;
    const clearance=(elk?2.8:1.25)*fall.scale+other.userData.radius*other.scale.x;
    if(Math.hypot(other.position.x-fall.x,other.position.z-fall.z)<clearance) return false;
  }
  const tip=ease(t/(elk?.66:.28));
  const sink=elk?ease((t-.78)/.38):wolf?ease((t-.37)/.25):ease((t-.28)/.2);
  b.visible=true;
  b.rotation.set(-.27*(1-tip),fall.a,1.48*tip,'YXZ');
  if(elk || wolf) {
    // Roll about the ribs. The hooves fold under the chest first.
    const shift=(elk?1.63:.45)*Math.sin(1.48*tip)*fall.scale;
    b.position.x=fall.x+Math.cos(fall.a)*shift;
    b.position.z=fall.z-Math.sin(fall.a)*shift;
    b.position.y=fall.scale*((elk?.52:.19)*tip-(elk?2.45:.64)*sink);
    u.weight=1-sink;
    u.neck.rotation.x+=(.33-u.neck.rotation.x)*tip;
    if(elk) {
      u.body.position.y=-.45*Math.sin(Math.PI*tip);
      u.legs.forEach((leg,i)=>leg.rotation.x+=((i<2?-.83:.84)-leg.rotation.x)*tip);
    } else winter.limp(u,t);
  } else {
    b.position.y=.36*tip+.24*Math.sin(Math.PI*tip)-.35*sink;
    b.scale.setScalar(fall.scale*(1-sink));
  }
  u.body.material=t<.045?hot:solid;
  if(u.neck) u.neck.material=u.body.material;
  fall.age+=dt;
  return true;
}
