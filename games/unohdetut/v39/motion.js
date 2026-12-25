'use strict';
// Frame-local effects. Keep one instance buffer even in a crowd.
function contactShadows(T,scene,layer) {
  const c=document.createElement('canvas');
  c.width=c.height=64;
  const ctx=c.getContext('2d'), gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(20,18,42,.65)');
  gradient.addColorStop(.58,'rgba(20,18,42,.39)');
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
    const add=(o,width=2.15,length=1.82)=>{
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
      add(b,1.65+r*2.45,1.8+r*2.9);
    }
    batch.visible=batch.count>0;
    batch.instanceMatrix.needsUpdate=true;
    return batch.count;
  };
}
