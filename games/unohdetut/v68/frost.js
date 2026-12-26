'use strict';
// The frost spirit, its ice spike, and how a spirit or a stump goes to pieces.
// Looks only: every pose reads the server's clocks and none of them waits.
function FrostPictures(T,{scene,pool,join,box,ball,cone,rod,peb,solid,fireMat,ease}) {
  // A slightly larger copy turned inside out leaves a dark edge round the
  // figure from every side, without a second draw.
  const inked=(parts,color,w)=>[...parts,...parts.map(([geo,,x,y,z,sx=1,sy=sx,sz=sx,...turn])=>
    [geo,color,x,y,z,-(sx+w),sy+w,sz+w,...turn])];
  const ink='#060419', glow=new T.Color(.9,3.4,3.6);
  const body=join([...inked([
    [cone,'#b9d3ee',0,.98,0,.42,1.15,.36],
    [ball,'#d9ebfb',0,1.17,0,.36,.2,.28],
    [ball,'#eef8ff',0,1.55,-.03,.41,.4,.4],
    [cone,'#eef8ff',0,1.89,-.2,.22,.5,.22,-.62]],ink,.055),
    [ball,'#151231',0,1.5,.16,.31,.29,.27],
    ...[-1,1].map(s=>[ball,glow,s*.135,1.53,.41,.105,.095,.06])]);
  // Points of unequal length, so the turning hem never looks the same twice.
  const hem=join(inked(Array.from({length:7},(_,i)=>{
    const a=i*Math.PI*2/7,l=.5+.24*(i*3%7)/6;
    return [cone,i%2?'#9dbfe4':'#c6dcf3',.3*Math.sin(a),-.12-l/2,.27*Math.cos(a),.17,l,.13,Math.PI,a];
  }),ink,.045));
  const arm=join([...inked([[cone,'#cfe3f6',0,-.3,0,.17,.68,.15]],ink,.045),
    ...[-1,0,1].map(s=>[cone,'#7fe9ff',s*.075,-.72,.02,.04,.24,.04,Math.PI,0,s*.25])]);
  const point=new T.OctahedronGeometry(1);
  // A dark spike shows on snow, its pale rim on water. The trail is part of the shape.
  const dart=join([...inked([[point,'#3a1178',0,0,.05,.17,.13,.62]],'#f1ecff',.06),
    [point,'#ffffff',0,.14,.12,.07,.05,.34],
    ...[-1,1].map(s=>[cone,'#5b2bb0',s*.17,0,-.36,.06,.44,.06,-Math.PI/2,-s*.3]),
    [cone,'#e9e2ff',0,-.03,-.95,.1,1.15,.05,-Math.PI/2],
    [cone,'#7a4fd0',0,-.07,-.88,.16,.95,.03,-Math.PI/2]]);
  function dress(b) {
    const part=geo=>{ const m=new T.Mesh(geo,solid); b.userData.body.add(m); return m; };
    const arms=[-1,1].map(s=>{ const m=part(arm); m.position.set(s*.37,1.2,.02); return m; });
    const skirt=part(hem),ice=new T.Mesh(dart,fireMat);
    skirt.position.y=.72;
    ice.visible=false;
    b.userData.body.add(ice);
    b.userData.frost={arms,skirt,ice,released:9};
  }
  // Only a throw the server reports opens the arms. A stun or a blow lowers them.
  function threw(beasts,x,z) {
    let near=1.2,who;
    for(const b of beasts.values()) {
      const d=Math.hypot(b.position.x-x,b.position.z-z);
      if(b.userData.frost && !b.userData.fall && d<near) { near=d; who=b; }
    }
    if(who) who.userData.frost.released=0;
  }
  function pose(u,f,t,dt,wind,mix) {
    const s=u.frost,beat=t*2.6+f.x0,stun=f.st==='stun';
    s.released+=dt;
    const push=stun?0:1-ease((s.released-.12)/.32);
    s.arms.forEach((o,i)=>{
      const side=i?1:-1;
      // Hanging arms stir in turn. Gathering lifts both, the throw drives them forward.
      const lift=stun?.15:push?-1.55*push-.2:-.42-.22*Math.sin(beat+i*2)-2.1*wind;
      o.rotation.x+=(lift-o.rotation.x)*(push?Math.min(1,mix*1.6):mix);
      o.rotation.z+=(side*(stun?.75:.38+.08*Math.sin(beat*.7+i)-.62*Math.max(wind,push))-o.rotation.z)*mix;
    });
    s.skirt.rotation.y=.35*Math.sin(beat*.55);
    s.skirt.rotation.x=.09*Math.sin(beat);
    s.skirt.scale.set(1+.07*Math.sin(beat*1.3),1+.1*Math.sin(beat*1.7),1+.07*Math.cos(beat*1.3));
    u.body.rotation.z=.06*Math.sin(beat*.8);
    if(push) u.body.rotation.x+=(.34*push-u.body.rotation.x)*mix;
    s.ice.visible=wind>.04;
    if(s.ice.visible) {
      s.ice.position.set(0,1.75+.75*wind,.5);
      s.ice.scale.set(1.15*wind,1.15*wind,.75*wind);
      s.ice.rotation.set(-.35*(1-wind),0,t*9);
    }
  }
  // ---- Going to pieces ----
  const GROUPS=14,EACH=7,LAST=.8;
  const ice=['#e6f5ff','#bfe2fb','#6d9fe6','#ffffff','#4b7fd0','#d4ecff','#3f6fc2'];
  const wood=['#7a5a45','#5f4535','#c9a877','#6a5040','#8a6a50','#523a2c','#5f7d4c'];
  const bits=new T.InstancedMesh(peb,new T.MeshLambertMaterial({emissive:'#ffffff',emissiveIntensity:.06}),GROUPS*EACH);
  bits.frustumCulled=false; bits.count=0; bits.visible=false;
  for(let i=0;i<GROUPS*EACH;i++) bits.setColorAt(i,new T.Color('#fff'));
  scene.add(bits);
  const colors=[ice,wood].map(row=>row.map(c=>new T.Color(c)));
  const M=new T.Matrix4(),P=new T.Vector3(),Q=new T.Quaternion(),E=new T.Euler(),S=new T.Vector3();
  const breaks=kind=>kind==='halla' || kind==='kanto';
  // Every piece is worked out from the body's own fall, so nothing outlives it.
  function crumble(falls) {
    let n=0;
    for(const fall of falls.slice(-GROUPS)) {
      const t=fall.age-(fall.flight?.24:0),stump=fall.kind==='kanto';
      if(t<=0) continue;
      for(let i=0;i<EACH;i++) {
        const a=fall.a+i*2.4,k=(i*5%7)/6;
        const high=(stump?.5+1.1*k:.45+1.25*k), up=stump?1.1:1.7, g=15;
        const land=(up+Math.sqrt(up*up+2*g*(high-.1)))/g,at=Math.min(t,land);
        const far=(stump?.42:.16)+(stump?1.5:1.9)*(.25+.95*(i*3%7)/6)*at;
        const y=Math.max(.08,high+up*at-g*at*at/2);
        // Ice sinks into a flat pool. Wood lies still, then goes under the snow.
        const end=ease((t-.5)/(LAST-.5)),size=(stump?.3:.23)*(.75+.5*(1-k));
        const wide=size*(stump?1:1+.6*Math.min(1,end*2))*(1-end*end);
        P.set(fall.x+Math.sin(a)*far*fall.scale,y-(stump?.3*end:0),fall.z+Math.cos(a)*far*fall.scale);
        E.set(at*(5+i),a+at*3,t<land?at*4:Math.PI/2*(i%2));
        S.set(wide,Math.max(.001,size*(stump?2.1:1.7)*(1-end)),wide*.8);
        if(!stump && end>0) E.set(0,a,0);
        bits.setMatrixAt(n,M.compose(P,Q.setFromEuler(E),S.multiplyScalar(fall.scale)));
        bits.setColorAt(n++,colors[+stump][i]);
      }
    }
    bits.count=n; bits.visible=n>0;
    if(n) bits.instanceMatrix.needsUpdate=bits.instanceColor.needsUpdate=true;
  }
  // ---- The elk becomes the forest it came from ----
  const MOUND=44,mound=new T.InstancedMesh(peb,bits.material,MOUND);
  mound.frustumCulled=false; mound.visible=false;
  const mossy=['#4d6a44','#55714a','#7f9a60','#5b4636','#3c5a41','#ffffff','#f1f7ff','#ffffff'].map(c=>new T.Color(c));
  for(let i=0;i<MOUND;i++) mound.setColorAt(i,mossy[i<26?i%5:5+i%3]);
  scene.add(mound);
  function overgrow(fall) {
    const t=fall?fall.age-(fall.flight?.24:0):0;
    mound.visible=t>ELK.moss;
    if(!mound.visible) return;
    const s=elkStages(t,ease),sin=Math.sin(fall.a),cos=Math.cos(fall.a);
    for(let i=0;i<MOUND;i++) {
      // Tufts where the body lay, then snow from above. Both go into the ground.
      const snow=i>=26,k=snow?(i-25.5)/18:(i+.5)/26,turn=i*2.4,out=Math.sqrt(k);
      const x=.95*out*Math.sin(turn),z=1.75*out*Math.cos(turn),grow=snow?s.snow:s.moss;
      const high=(1-.75*k)*(snow?.78:.62)*(1-s.sink)*(snow?1:grow)+(snow?1.4*(1-grow):0);
      const size=(snow?.4:.36)*(.8+.4*(i*7%5)/4)*grow;
      P.set(fall.x+(x*cos+z*sin)*fall.scale,high-.12*s.sink,fall.z+(z*cos-x*sin)*fall.scale);
      E.set(0,turn,0);
      S.set(size*1.25,Math.max(.001,size*.72*(1-s.sink)),size).multiplyScalar(fall.scale);
      mound.setMatrixAt(i,M.compose(P,Q.setFromEuler(E),S));
    }
    mound.instanceMatrix.needsUpdate=true;
  }
  return {overgrow,body,dart,dress,threw,pose,breaks,crumble,LAST,info:()=>bits.count/EACH};
}

// Which enemy shots ended between two snapshots, and where. The world sends no
// event for it. The two lists are compared before any local arrow is mixed in.
function ShotEnds() {
  let past;
  const drawn=new WeakSet();
  const close=(a,b,by)=>Math.abs(a-b)<=by;
  return {
    drew(shots) { for(const s of shots) drawn.add(s); },
    forget() { past=null; },
    accept(t,shots,hero) {
      const next=shots.filter(s=>!s.mine && !s.type), before=past, ended=[];
      const dt=before?t-before.t:0;
      if(before && !dt) return ended;
      past={t,shots:next};
      if(!before || dt<0 || dt>.35) return ended;
      const left=next.slice();
      for(const s of before.shots) {
        const go=s.v*Math.min(dt,s.t);
        const i=left.findIndex(o=>o.kind===s.kind && o.chapter===s.chapter && close(o.v,s.v,.01) &&
          close(o.dx,s.dx,.02) && close(o.dz,s.dz,.02) && close(o.t,s.t-dt,.08) &&
          Math.hypot(o.x-s.x-s.dx*go,o.z-s.z-s.dz*go)<.5);
        if(i>=0) { if(drawn.has(s)) drawn.add(left[i]); left.splice(i,1); continue; }
        // Past the edge of what the world sends, a shot may still be flying.
        if(drawn.has(s) && Math.hypot(s.x-hero.x,s.z-hero.z)<30) ended.push({x:s.x+s.dx*go/2,z:s.z+s.dz*go/2});
      }
      return ended;
    }
  };
}
