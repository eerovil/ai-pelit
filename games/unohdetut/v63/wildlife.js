'use strict';
// Now and then a hare bolts or birds take off when the hero comes near (#1011). Only a picture on
// this phone: nothing is sent, nothing can touch them. Each is a part of the same drawn shape as the
// footprints of its piece of forest, so it adds no drawing. It starts hidden inside a tree and
// goes on until it is inside another one or out of the picture.
function Wildlife(T, join, peb, hash) {
  const bit=new T.OctahedronGeometry(1), flat=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).rotateY(Math.PI/4);
  // Both look towards +z. Their brown and blue-grey are no colour of an enemy or a warning.
  const HARE=join([[peb,'#8f7460',0,.24,0,.15,.16,.27,-.1],[peb,'#a08470',0,.4,.26,.1,.1,.13],[bit,'#7f6553',.09,.17,-.17,.09,.15,.15],[bit,'#7f6553',-.09,.17,-.17,.09,.15,.15],
    [bit,'#f2f6fb',0,.3,-.29,.07],...[-1,1].map(d=>[bit,'#6d5648',d*.055,.58,.17,.035,.17,.05,-.45,0,d*-.12])]);
  const BIRD=join([[bit,'#53617f',0,0,0,.09,.08,.2],[bit,'#dfe6f2',0,-.03,.07,.07,.06,.1]]);
  // A wing is a flat piece that flaps; it is moved apart from the body.
  const WING=join([[bit,'#3d4966',.2,0,-.02,.2,.012,.1]]);
  const M=new T.Matrix4(), W=new T.Matrix4(), E=new T.Euler(), Q=new T.Quaternion(), ONE=new T.Vector3(1,1,1), BIG=new T.Vector3(1.5,1.5,1.5), at=new T.Vector3(), N=new T.Matrix3();
  const pieces={hare:[HARE],birds:[0,1,2].flatMap(()=>[BIRD,WING,WING])};
  let run=null;

  const cell=v=>Math.floor(v/CELL), tile=(x,z)=>Land.tile(cell(x),cell(z));
  // From one tree straight to another over open ground, away from anything the player looks for.
  function open(a,b,inside,things) {
    const d=Math.hypot(b.x-a.x,b.z-a.z);
    for(let s=0;s<=d;s+=.4) {
      const x=a.x+(b.x-a.x)*s/d,z=a.z+(b.z-a.z)*s/d;
      if(!inside({x,z}) || things.some(([u,v])=>Math.hypot(u-x,v-z)<2)) return false;
      if(!'.,wsk'.includes(tile(x,z)) && !(tile(x,z)==='#' && Math.min(s,d-s)<1.7)) return false;
      if(!ElkTrail.bare(x,z,.5)) return false;
      for(const u of [-CELL,0,CELL]) for(const v of [-CELL,0,CELL]) if('RFXB'.includes(tile(x+u,z+v))) return false;
    }
    return true;
  }
  // What lives in this piece of forest, if it has a place to hide. The hare's way lies within the
  // bounds of the footprints, so wherever it is in the picture the shape is drawn anyway.
  function plan(spots,box,high) {
    const inside=p=>p.x>box.min.x && p.x<box.max.x && p.z>box.min.z && p.z<box.max.z;
    const trees=['spruce','broad','stout'].flatMap(k=>(spots[k]||[]).filter(([,,s,,tall])=>s>.72 && tall>.82)
      // Behind the trunk, where the boughs reach over it.
      .map(([x,z,,,tall])=>({x,z:z-.75,top:high(k)*tall,r:hash(x*1.7,z)}))).filter(inside).sort((a,b)=>a.r-b.r);
    const things=Object.entries(spots).flatMap(([k,all])=>['prints','sprig','grass','spruce','broad','stout','low'].includes(k)?[]:all);
    if(!trees.length) return null;
    const from=trees[0];
    if(hash(from.x,from.z*1.3)<.7) for(const a of trees) for(const b of trees) {
      const d=Math.hypot(a.x-b.x,a.z-b.z);
      if(d<5 || d>13 || !open(a,b,inside,things)) continue;
      // The tracks come from the far tree and end where the hare rests.
      const prints=[],dx=(a.x-b.x)/d,dz=(a.z-b.z)/d,turn=Math.atan2(dx,dz);
      for(let s=1.5;s<d-1.1;s+=.95+.4*hash(s,d)) for(const [u,v,w] of [[-.13,.2,.13],[.13,.24,.13],[.03,-.12,.09],[-.04,-.36,.09]]) {
        const side=u+.16*(hash(d,s)-.5);
        prints.push([b.x+dx*(s+v)+dz*side,.016,b.z+dz*(s+v)-dx*side,w,1,w*2,0,turn,0]);
      }
      return {kind:'hare',a,b,d,prints};
    }
    const a=trees.find(t=>[[0,1],[1,0],[-1,0]].some(([u,v])=>'.,'.includes(tile(t.x+u*CELL,t.z+.75+v*CELL))));
    return a?{kind:'birds',a,prints:[]}:null;
  }

  // Moves one piece of the animal by M, or folds it away when there is none.
  function put(o,k,matrix) {
    const w=o.userData.piece.animal,g=pieces[w.kind][k],n=g.attributes.position.count,geo=o.geometry;
    let i=w.from;
    for(let j=0;j<k;j++) i+=pieces[w.kind][j].attributes.position.count;
    if(matrix) N.getNormalMatrix(matrix);
    for(const [name,change] of [['position',matrix],['normal',matrix && N]]) {
      const from=g.attributes[name],to=geo.attributes[name];
      for(let j=0;j<n;j++) {
        if(!change) { if(name==='position') to.setXYZ(i+j,w.a.x,-1,w.a.z); continue; }
        at.fromBufferAttribute(from,j);
        if(name==='position') at.applyMatrix4(change); else at.applyMatrix3(change).normalize();
        to.setXYZ(i+j,at.x,at.y,at.z);
      }
      to.needsUpdate=true;
    }
  }
  function fold(o) { pieces[o.userData.piece.animal.kind].forEach((_,k)=>put(o,k)); o.frustumCulled=true; }
  function stop() { if(run) fold(run.o); run=null; }

  const alive=f=>f.hp>0;
  // A tree right before the hero turns see-through and would show what hides in it.
  const seen=(p,h)=>p.z>h.z-.5 && p.z<h.z+9 && Math.abs(p.x-h.x)<2.6;
  function starts(w,g,h,look) {
    const {a,b}=w,d=Math.hypot(a.x-h.x,a.z-h.z);
    if(d<3.2 || d>7.5 || seen(a,h) || !look(a.x,1,a.z,0)) return false;
    if(!b) return look(a.x,.4*a.top+.4,a.z+.75,-25);
    // Away from the hero, and never across the way in front.
    const len=w.d,t=Math.max(0,Math.min(len,((h.x-a.x)*(b.x-a.x)+(h.z-a.z)*(b.z-a.z))/len));
    if(Math.hypot(a.x+(b.x-a.x)*t/len-h.x,a.z+(b.z-a.z)*t/len-h.z)<2.5) return false;
    return !seen(b,h) && look((a.x+b.x)/2,0,(a.z+b.z)/2,0);
  }
  function frame(g,h,chunks,dt,calm,look) {
    const threat=g.foes.some(f=>alive(f) && f.awake && Math.hypot(f.x-h.x,f.z-h.z)<30) || g.shots.some(s=>!s.mine);
    if(run && (threat || g.down || ![...chunks.values()].some(c=>c.place===run.o.parent))) stop();
    if(!run && calm && !threat && !g.down && !g.foes.some(f=>alive(f) && Math.hypot(f.x-h.x,f.z-h.z)<14))
      for(const {place} of chunks.values()) {
        const o=place.userData.wild,w=o?.userData.piece.animal;
        if(!w || w.done || !o.visible || !starts(w,g,h,look)) continue;
        w.done=true; o.frustumCulled=false;
        // Across the picture, on the tree's side of the hero.
        run={o,w,t:0,side:Math.sign(h.x-w.a.x)||1,up:w.a.z<h.z};
        break;
      }
    if(!run) return;
    const {o,w}=run,{a,b}=w;
    run.t+=dt; o.visible=true;
    if(b) {
      const s=run.t*6.5,u=s/w.d,hop=s/1.25%1;
      if(u>=1) return stop();
      M.compose(at.set(a.x+(b.x-a.x)*u,.34*Math.sin(Math.PI*hop),a.z+(b.z-a.z)*u),Q.setFromEuler(E.set(.45*(hop-.5),Math.atan2(b.x-a.x,b.z-a.z),0)),ONE);
      return put(o,0,M);
    }
    let left=0;
    for(let i=0;i<3;i++) {
      const t=Math.max(0,run.t-.13*i),v=4.3+.5*i,turn=run.side*(run.up?1.5+.25*i:1.1-.3*i);
      const x=a.x+Math.sin(turn)*v*t+.12*(i-1),z=a.z+.75+Math.cos(turn)*v*t,y=.4*a.top+1.5*(1-Math.exp(-t))+.08*Math.sin(9*t);
      const out=t>.4 && !look(x,y,z,30);
      if(!out) left++;
      M.compose(at.set(x,y,z),Q.setFromEuler(E.set(-.2,turn,0,'YXZ')),BIG);
      if(t && !out) put(o,i*3,M); else put(o,i*3);
      for(const d of [0,1]) {
        W.makeRotationZ(.75*Math.sin(26*run.t+i)).premultiply(d?flip:same).premultiply(M);
        if(t && !out) put(o,i*3+1+d,W); else put(o,i*3+1+d);
      }
    }
    if(!left) stop();
  }
  const same=new T.Matrix4(), flip=new T.Matrix4().makeRotationY(Math.PI);
  return {plan,frame,fold,flat,parts:w=>pieces[w.kind].map(g=>[g,'',w.a.x,0,w.a.z]),get running() { return run && {kind:run.w.kind,t:run.t}; }};
}
