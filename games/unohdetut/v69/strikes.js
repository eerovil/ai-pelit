'use strict';
// The sword's three strikes: the body's poses, a friend's strike between two news, and the
// arc that the blade leaves. Looks only: nothing here decides what a strike hits or when.
const Strikes = (() => {
  // Age, then turn, lean, arm forward, arm across, elbow, wrist, free arm, step.
  const KEYS=[
    [[.05,.45,-.05,-2.35,.95,-.55,1.75,-.9,.1],[.1,-.05,.2,-1.55,.15,-.1,2.55,.1,1],[.15,-.6,.3,-.95,-.95,-.05,2.7,.8,1],[.24,-.68,.28,-.8,-1.1,-.15,2.5,.7,.9]],
    [[.05,-.7,.2,-.85,-1.15,-.3,2.3,.6,.1],[.1,0,.12,-1.4,-.2,-.08,2.6,.1,-1],[.15,.55,-.02,-1.95,.95,-.05,2.65,-.7,-1],[.24,.62,-.05,-2.1,1.05,-.25,2.3,-.7,-.9]],
    [[.05,.5,-.22,-2.9,.55,-.7,1.6,-2.4,.2],[.1,.05,.25,-1.75,.05,-.08,2.5,-1.5,1.35],[.16,-.45,.5,-.75,-.6,0,2.8,.5,1.5],[.26,-.45,.46,-.7,-.6,-.05,2.7,.6,1.4]]];
  function pose(combo,age) {
    const keys=KEYS[combo]||KEYS[0];
    let i=0; while(i<keys.length-1 && age>keys[i+1][0]) i++;
    const a=keys[i],b=keys[Math.min(i+1,keys.length-1)],k=b===a?0:clamp((age-a[0])/(b[0]-a[0]),0,1);
    return a.map((v,n)=>v+(b[n]-v)*k);
  }
  // The world tells of a friend ten times a second, and a strike is over in three of those. So
  // the friend's body plays each new strike by its own clock: from the start, once, only
  // forward. A strike already under way when the friend comes into view is not played.
  function friend(body,o,dt) {
    const kind=Saga.kind(o), c=body.strike;
    if(!c || c.kind!==kind || kind!==1 || o.hp<=0 || o.dodge>0) {
      body.strike={kind,id:o.swingId,left:0};
      return kind===1?{...o,swing:0}:o;
    }
    if(c.id!==o.swingId) Object.assign(c,{id:o.swingId,combo:o.combo,left:o.swing>0?HERO.hit-.04:0});
    else c.left=Math.max(0,c.left-dt);
    return {...o,swing:c.left,combo:c.combo??o.combo};
  }

  const SPAN=12, CUT=4, POINTS=(SPAN-1)*CUT+1, INDEXES=(POINTS-1)*12;
  function arcs(T,scene) {
    const RIM=new T.Color('#7a2400'), WARM=new T.Color('#ff9b0a'), HOT=new T.Color('#ff4a18');
    // Four points across the blade's way: a dark edge, then the lit sheet narrowing to its tail.
    function sheet(ribbons) {
      const geo=new T.BufferGeometry(), index=[];
      const at=new T.BufferAttribute(new Float32Array(ribbons*POINTS*12),3), tint=new T.BufferAttribute(new Float32Array(ribbons*POINTS*16),4);
      for(let r=0;r<ribbons;r++) for(let i=0;i<POINTS-1;i++) for(const k of [0,2]) {
        const n=(r*POINTS+i)*4+k;
        index.push(n,n+1,n+4,n+1,n+5,n+4);
      }
      geo.setAttribute('position',at); geo.setAttribute('color',tint); geo.setIndex(index);
      const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,vertexColors:true}));
      mesh.material.forceSinglePass=true; mesh.frustumCulled=false; mesh.visible=false;
      scene.add(mesh);
      return {mesh,geo,at,tint};
    }
    function follow(r,h,blade,t) {
      const age=HERO.hit-h.swing, all=r.samples;
      if(r.id!==h.swingId || r.combo!==h.combo || age<r.age || !blade.visible || h.swing<=0) all.length=0;
      Object.assign(r,{id:h.swingId,combo:h.combo,age});
      if(blade.visible && age>.055 && age<.2) all.push({tip:blade.localToWorld(new T.Vector3(0,1.14,0)),base:blade.localToWorld(new T.Vector3(0,.21,0)),t});
      while(all.length>SPAN || all.length && t-all[0].t>.15) all.shift();
      return all.length>1;
    }
    // A fast blade moves far between two pictures: a curve through its places, not straight cuts.
    const bend=(a,b,c,d,k)=>.5*(2*b+(c-a)*k+(2*a-5*b+4*c-d)*k*k+(3*b-a-3*c+d)*k*k*k);
    const tip=new T.Vector3(), base=new T.Vector3();
    function paint(s,slot,r,alpha) {
      const all=r.samples, last=all.length-1, count=last*CUT+1, third=r.combo===2, lit=third?HOT:WARM, deep=third?.95:.62;
      // The points past the end repeat the last one, so every ribbon has the same length in the sheet.
      for(let i=0;i<POINTS;i++) {
        const j=Math.min(i,count-1), n=Math.min(last-1,Math.floor(j/CUT)), k=j/CUT-n;
        const four=[all[Math.max(0,n-1)],all[n],all[n+1],all[Math.min(last,n+2)]];
        for(const [v,part] of [[tip,'tip'],[base,'base']]) {
          const [a,b,c,d]=four.map(o=>o[part]);
          v.set(bend(a.x,b.x,c.x,d.x,k),bend(a.y,b.y,c.y,d.y,k),bend(a.z,b.z,c.z,d.z,k));
        }
        const wide=((j+.6)/(count-.4))**(third?.45:1);
        [0,.13,.13,deep].forEach((part,m)=>{
          const p=(slot*POINTS+i)*4+m, q=part*wide, c=m<2?RIM:lit;
          s.at.setXYZ(p,tip.x+(base.x-tip.x)*q,tip.y+(base.y-tip.y)*q,tip.z+(base.z-tip.z)*q);
          s.tint.setXYZW(p,c.r,c.g,c.b,alpha);
        });
      }
      s.at.needsUpdate=s.tint.needsUpdate=true;
      return (count-1)*12;
    }
    const fade=h=>.96*clamp((.3-HERO.hit+h.swing)/.1,0,1), fresh=()=>({samples:[]});
    // The skill effects copy the hero's own arc, so the friends' arcs are a sheet of their own.
    const mine=sheet(1), theirs=sheet(4), own=fresh();
    return {
      trail:mine.mesh,
      hero(h,blade,t) {
        const on=follow(own,h,blade,t) && Saga.kind(h.path)===1;
        mine.mesh.visible=on;
        if(!on) return;
        mine.mesh.material.opacity=fade(h);
        mine.geo.setDrawRange(0,paint(mine,0,own,1));
      },
      // The four nearest friends who strike, in one draw, and none at all when nobody does.
      friends(bodies,h,t) {
        const near=o=>Math.hypot(o.position.x-h.x,o.position.z-h.z);
        const on=bodies.filter(f=>{
          if(f.visible && f.drawn?.swing>0 && f.strike?.kind===1 && f.blade) return follow(f.ribbon??=fresh(),f.drawn,f.blade,t);
          f.ribbon=undefined;
        }).sort((a,b)=>near(a)-near(b)).slice(0,4);
        on.forEach((f,i)=>paint(theirs,i,f.ribbon,fade(f.drawn)));
        theirs.mesh.visible=on.length>0;
        theirs.geo.setDrawRange(0,on.length*INDEXES);
      },
      sweep:()=>own.samples,
      cut() { own.samples.length=0; },
      clear(bodies) {
        this.cut();
        for(const f of bodies) f.strike=f.ribbon=undefined;
      }
    };
  }
  return {pose,friend,arcs};
})();
