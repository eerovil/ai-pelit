'use strict';
// The fight's clear part of the screen, how far the view leans to show the elk or prey(),
// and which danger lands first. Looks only: nothing here reaches the rules.
const FightFrame=(()=>{
  const speed=6;
  let lean={x:0,z:0}, wide=1, moving=false, order=new Map(), aim=null;
  // The boss strip owns the row above top() whether or not it is showing.
  const top=()=>SAFE.t+(LAND?56:116);
  const bottom=()=>.75*H;
  // Straight edges [nx,ny,c]: a point is inside while nx*x+ny*y>=c.
  function edges(low=bottom()) {
    const right=LAND?Math.min(...buttons().filter(b=>b.id!=='dodge').map(b=>b.x-b.r)):W-SAFE.r;
    const list=[[1,0,SAFE.l],[-1,0,-right],[0,1,top()],[0,-1,-low]];
    // Sideways the bars fill the top left corner. One slanted edge keeps the area convex.
    // Upright the thumb buttons fill the bottom right one, so it is cut the same way.
    if(LAND) list.push([.4,.92,.4*(SAFE.l+276)+.92*(SAFE.t+116)]);
    else for(const b of buttons()) list.push([-.4,-.92,b.r-.4*b.x-.92*b.y]);
    return list;
  }
  function clear(x,y,w=0,h=0,low) {
    return edges(low).every(([a,b,c])=>a*x+b*y-Math.abs(a)*w-Math.abs(b)*h>=c);
  }

  // Nothing drawn on top covers it. Sideways this reaches higher than the area
  // the view aims for: the top edge is free between the bars and the buttons.
  function shown(x,y,w,h) {
    if(!LAND) return clear(x,y,w,h);
    return x-w>=SAFE.l && x+w<=W-SAFE.r && y-h>=SAFE.t+4 && y+h<=bottom() &&
      (x-w>SAFE.l+276 || y-h>SAFE.t+116) && (x+w<W-SAFE.r-214 || y-h>SAFE.t+56);
  }

  // A screen edge is a plane through the camera, so each limit is a straight
  // line for the lean as well: ax*x + az*z >= -room.
  function limits(cam,lines,p,pad=0,side=0) {
    const P=cam.projectionMatrix.elements,V=cam.matrixWorldInverse.elements;
    const view=[0,1,2].map(i=>V[i]*p[0]+V[i+4]*p[1]+V[i+8]*p[2]+V[i+12]);
    return lines.map(([nx,ny,c])=>{
      const a=nx*P[0]*W/2,b=-ny*P[5]*H/2;
      const d=c+pad+(ny?0:side)-nx*W/2-ny*H/2;
      const n=[0,2].map(i=>a*V[i*4]+b*V[i*4+1]+d*V[i*4+2]);
      const size=Math.hypot(...n);
      return {x:-n[0]/size,z:-n[1]/size,room:(a*view[0]+b*view[1]+d*view[2])/size};
    });
  }
  const miss=(l,o)=>-l.room-l.x*o.x-l.z*o.z;
  function elkBody(f,at=f) {
    if(f.kind!=='hirvi') return [[-.7,0],[.7,0],[0,1.6]].map(([d,y])=>[at.x+d,y,at.z]);
    const size=Math.hypot(f.dx,f.dz)||1,dx=f.dx/size,dz=f.dz/size;
    return [[1.9,.3],[1.9,3],[-1.7,.3],[-1.7,2.7]].map(([d,y])=>[at.x+dx*d,y,at.z+dz*d]);
  }
  // Something visible without the lean stays visible. What is still coming
  // leaves the lean time to go back before it enters the picture.
  function guard(cam,lines,screen,p) {
    const near=limits(cam,lines,p),far=limits(cam,screen,p);
    return [...near.map(l=>({...l,calm:p[3],room:l.room>=0?l.room:-.75*l.room})),
      ...far.map(l=>({...l,calm:p[3],room:.75*Math.abs(l.room)}))];
  }
  function watched(g,h,elk) {
    const points=[];
    for(const f of [...g.foes,...g.shots]) {
      const shot=f.hp===undefined;
      if(f===elk || f.mine || !shot && (f.hp<=0 || !f.awake || !Land.permits(g,f))) continue;
      const x=h.x-f.x,z=h.z-f.z;
      // A shot that has flown past is no danger any more.
      if(Math.hypot(x,z)>20 || shot && x*f.dx+z*f.dz<-.6) continue;
      const calm=!shot && f.st!=='wind' && f.st!=='act';
      points.push([f.x,.8,f.z,calm]);
      if(calm) continue;
      const along=x*f.dx+z*f.dz-3;
      if(along>0) points.push([f.x+f.dx*along,.1,f.z+f.dz*along]);
    }
    return points;
  }
  // A charge can carry the elk further than the view reaches. The view widens
  // for it then, and narrows slowly once the elk is near again.
  // Sideways the corners already reach far: any wider would show past the built map.
  const most=()=>LAND?1.2:1.5;
  function widen(elk,far,left,dt) {
    const away=elk && (elk.st==='stun' || elk.st==='act' && far>6);
    const goal=away && left>.05?most():away || elk && far>9?wide:1;
    wide+=(goal-wide)*(1-Math.exp(-(goal>wide?5:1.5)*dt));
    if(Math.abs(goal-wide)<.002) wide=goal;
  }
  // The view eases towards its aim, so a new aim every second picture looks the
  // same and costs a slow phone half. A new state or a jump gets a new one at once.
  function aimed(elk) {
    const old=aim; aim=null;
    return old && old.id===(elk.life??elk) && old.st===elk.st && old.move===elk.move && !old.lane===!elk.lane &&
      Math.hypot(elk.x-old.x,elk.z-old.z)<.5 && old;
  }
  // In the first forest the view leans for two more, when the elk is not about: one who is about
  // to throw, and a wolf that has run into a tree, while there is still time to go and hit it.
  let wanted;
  function prey(g,h) {
    const old=wanted; wanted=null;
    if(g.chapter!==1 || h.hp<=0 || g.down || !(WorldLink.silence()<.35)) return null;
    let best=Infinity;
    for(const f of g.foes) {
      if(f.hp<=0 || !f.awake || !Land.permits(g,f)) continue;
      const d=Math.hypot(f.x-h.x,f.z-h.z), left=FightView.remaining(f);
      const throws=f.st==='wind' && (KIND[f.kind].ai||f.kind)==='halla' && d<10;
      if(!throws && !(f.kind==='susi' && f.st==='stun' && d-HERO.reach<HERO.speed*(left-.15))) continue;
      // The one it already leans for wins over another as good.
      const rank=(throws?0:100)+d-(old===f.life?3:0);
      if(rank<best) { best=rank; wanted=f; }
    }
    const found=wanted; wanted=found?.life;
    return found;
  }
  function follow(cam,g,h,elk,hold,reset,dt) {
    if(reset) { lean.x=lean.z=0; wide=1; moving=false; aim=null; return lean; }
    if(hold) return lean;
    if(elk?.kind!=='hirvi') widen(null,0,0,dt);
    if(!elk && !lean.x && !lean.z) return lean;
    const lines=edges(),screen=[[1,0,0],[-1,0,-W],[0,1,0],[0,-1,-H]];
    const hero=[...limits(cam,lines,[h.x,0,h.z],16,14),...limits(cam,lines,[h.x,2.1,h.z],16,14)];
    const others=watched(g,h,elk).flatMap(p=>guard(cam,lines,screen,p));
    // An animal that appears out of nowhere turns the view fast, a warning at once.
    for(const l of others) if(l.calm) l.room+=Math.max(0,miss(l,lean)-18*dt);
    const hard=[...others,...hero];
    const goal={x:0,z:0};
    if(elk) {
      const old=aimed(elk);
      const fit=(pad,at)=>at.flatMap(p=>elkBody(elk,p)).flatMap(p=>limits(cam,lines,p,pad));
      const solve=(...at)=>{
        const o={...lean},body=fit(16,at),all=[...body,...hard];
        for(let i=0;i<24;i++) {
          const {x,z}=o;
          for(const l of all) {
            const d=miss(l,o);
            if(d>0) { o.x+=l.x*d; o.z+=l.z*d; }
          }
          // Settled: more rounds change nothing.
          if(Math.abs(o.x-x)+Math.abs(o.z-z)<.0005) break;
        }
        return [o,Math.max(0,...body.map(l=>miss(l,o)))];
      };
      const crash=elk.lane?.wall && (elk.st==='wind' || elk.st==='act') && elk.lane;
      const rests=(...at)=>!moving && fit(4,at).every(l=>miss(l,lean)<=0);
      let o=old?old.o:{...lean},left=old?old.left:0;
      // Go a little further than needed, then rest: small steps don't move the view.
      // A resting view is the usual one, and costs a slow phone next to nothing.
      if(!old && !(crash?rests(elk,crash):rests(elk))) {
        let ends=[elk]; [o,left]=solve(elk);
        // A locked charge into a tree: frame the crash too when both ends fit.
        if(crash) {
          const both=solve(elk,crash);
          if(both[1]<.05) { [o,left]=both; ends=[elk,crash]; }
        }
        if(crash && rests(...ends)) { o={...lean}; left=0; }
      }
      if(!old) aim={id:elk.life??elk,st:elk.st,move:elk.move,lane:elk.lane,x:elk.x,z:elk.z,o,left};
      moving=Math.hypot(o.x-lean.x,o.z-lean.z)>.05;
      if(elk.kind==='hirvi') widen(elk,Math.hypot(elk.x-h.x,elk.z-h.z),left,dt);
      // Too far to fit: come back towards the hero, and the antlers point the way.
      const k=clamp((7+12*(most()-wide)-left)/4,0,1);
      goal.x=o.x*k; goal.z=o.z*k;
    }
    const dx=goal.x-lean.x,dz=goal.z-lean.z,d=Math.hypot(dx,dz);
    if(d>.0001) {
      const step=Math.min((elk?.st==='stun'?2:1)*speed*dt,d<.01?d:d*(1-Math.exp(-9*dt)));
      lean.x+=dx/d*step; lean.z+=dz/d*step;
    }
    // The hero and the warnings win over a smooth ride.
    for(let i=0;i<6;i++) for(const l of hard) {
      const m=miss(l,lean);
      if(m>1e-6 && l.room>=0) { lean.x+=l.x*m; lean.z+=l.z*m; }
    }
    // Only the nine map blocks around the hero are built.
    // Upwards the picture reaches furthest, so the wider view leans no further there.
    const size=Math.hypot(lean.x,lean.z)||1;
    let k=Math.min(1,(LAND?4:7.5*(1+(wide-1)*clamp(1+lean.z/size,0,1)))/size);
    for(const l of hard) if(l.room>=0 && miss(l,lean)>.001) k=Math.min(k,l.room/(l.room+miss(l,lean)));
    lean.x*=k; lean.z*=k;
    return lean;
  }

  // Seconds until this danger could touch the hero where the hero stands.
  function landing(g,f,h) {
    const x=h.x-f.x,z=h.z-f.z,d=Math.hypot(x,z);
    const wait=f.st==='wind'?Math.max(0,f.t):0;
    const type=KIND[f.kind]?.ai||f.kind;
    if(f.hp===undefined) return path(f.v,.6,f.t*f.v);
    if(f.move==='stomp' && KIND[f.kind].boss) return wait+(d<STOMP+.4?0:10);
    if(type==='kanto') return wait+(d<SLAM+.4?0:10);
    if(type==='halla') return f.st==='wind'?wait+d/6.5:null;
    if(type==='hirvi') return wait+path(14,2.2,elkPath(g,f).length);
    if(type==='susi') return wait+path(11,1.1,11*(f.st==='act'?Math.max(0,f.t):leapTime(f)));
    return null;
    function path(v,reach,length) {
      const along=x*f.dx+z*f.dz,side=Math.abs(x*f.dz-z*f.dx);
      const hits=along>-.5 && side<reach && along-reach<=length;
      return Math.max(0,along-reach)/v+(hits?0:10);
    }
  }
  // Only the elk's own fight is sorted. One danger alone, and any danger whose
  // moment is unknown, look as they always have.
  function rank(g,h) {
    order=new Map();
    if(g.chapter!==1 || !g.foes.some(f=>f.kind==='hirvi' && f.awake && f.hp>0)) return;
    const due=[];
    for(const f of g.foes)
      if(f.awake && f.hp>0 && (f.st==='wind' || f.st==='act') && Land.permits(g,f) &&
         Math.hypot(f.x-h.x,f.z-h.z)<KIND[f.kind].see) due.push(f);
    for(const s of g.shots) if(!s.mine) due.push(s);
    if(due.length<2) return;
    const timed=due.map(f=>[f,landing(g,f,h)]).filter(([,t])=>t!==null);
    if(timed.length<2) return;
    const first=Math.min(...timed.map(([,t])=>t));
    for(const [f,t] of timed) order.set(f.life??f,t<=first+.05?1:-1);
  }
  const place=f=>order.get(f.life??f)||0;
  // First at least as strong as a warning about to land, later ones at 60 %.
  const strength=(f,opacity)=>place(f)>0?Math.max(.42,opacity):place(f)<0?.6*opacity:opacity;
  return {top,bottom,edges,clear,shown,prey,follow,watched,rank,landing,place,strength,get lean(){return {...lean};},get wide(){return wide;}};
})();
