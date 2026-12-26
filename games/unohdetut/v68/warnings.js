// Lay out the existing chapter-one warnings in CSS pixels, after projection.
const FightView=(()=>{
  let previous=new Map(),world,valid,going,sighted,signed,over,edge,pinned,shown=[];
  function cancel() { valid=going=null; }
  function reset() { previous.clear(); signed=false; over=edge=pinned=null; shown=[]; cancel(); }
  function remaining(f) {
    const age=Math.max(0,(performance.now()-game?.stunReceived)/1000 || 0);
    return Math.max(0,f.t-age+(f.resist>0?0:.5*Math.min(age,f.slow||0)));
  }
  function antlers(f,foot,disks,marks,bounds) {
    const seen=!!bounds && FightFrame.shown(bounds.x,bounds.y,0,0);
    // Once shown, the sign stays until the elk is properly back: no blinking at the edge.
    if(f.st!=='stun' && seen && (!signed || FightFrame.shown(bounds.x,bounds.y,14,14))) return;
    const target=G3D.project(f.x,1,f.z);
    if(!target || !foot || ![...target,...foot].every(Number.isFinite)) return;
    const [sx,sy]=target, [hx,hy]=foot;
    const task=$('tasks').getBoundingClientRect();
    const top=FightFrame.top(),bottom=Math.min(.75*H,H-SAFE.b);
    const clear=(x,y,w,h,gap=39)=>FightFrame.shown(x,y,w,h) && y+h<=bottom &&
      (!task.width || x+w<task.left-4 || x-w>task.right+4 || y-h>task.bottom+4) &&
      disks.every(d=>Math.hypot(Math.max(0,Math.abs(x-d.x)-w),Math.max(0,Math.abs(y-d.y)-h))>d.r+gap) &&
      marks.every(m=>Math.abs(x-m.x)>w+17 || Math.abs(y-m.y)>h+17);
    if(bounds) {
      const {x,y,w,h}=bounds;
      // The antlers over a stunned elk. An awake one in plain sight needs no sign.
      const above=Math.max(y-h-19,(LAND?SAFE.t+4:top)+14);
      // From the edge it comes back only when there is room to spare.
      const more=edge===f.life?10:0;
      // Once over the elk it needs only its own place, however the elk lies against the edge.
      const stays=seen && over?.life===f.life && !edge && clear(x,above,17,14,0);
      // A thumb or a button on a part of the elk hides less than a sign far from it.
      const plain=clear(x,y,w+more,h+more,4+more) || seen && clear(x,y,14+more,14+more,4+more);
      const free=f.st==='stun' && (stays || plain && clear(x,above,17+more,14,4+more));
      if(free) { over={life:f.life,t:game.t}; edge=null; }
      // Something passing by for a moment does not send the sign to the edge and back.
      const passing=f.st==='stun' && seen && over?.life===f.life && Math.abs(game.t-over.t)<.4 && FightFrame.shown(x,above,17,14);
      if(free || passing) return {star:true,x,y:above,r:17};
    }
    cx.font='700 13px system-ui,sans-serif';
    const r=Math.max(27,cx.measureText('Hirvi').width/2+5);
    const l=SAFE.l+r,right=W-SAFE.r-r,t=top+27,b=bottom-27;
    if(l>right || t>b) return;
    const dx=sx-hx,dy=sy-hy,len=Math.hypot(dx,dy);
    if(len<1) return;
    // Trace back from the target along the ray, including thumb boundaries.
    const clipped=bounds && (bounds.x-bounds.w<SAFE.l || bounds.x+bounds.w>W-SAFE.r ||
      bounds.y-bounds.h<top || bounds.y+bounds.h>bottom);
    const k=Math.min(clipped?Infinity:1,dx?(dx>0?right-hx:l-hx)/dx:Infinity,dy?(dy>0?b-hy:t-hy)/dy:Infinity);
    const x=clamp(hx+dx*k,l,right),y=clamp(hy+dy*k,t,b);
    // The place it already has wins over one as good elsewhere, so the sign glides.
    const held=pinned && pinned.life===f.life && game.t-pinned.t<.3?pinned:null;
    let best,score=Infinity;
    function tryAt(a,c) {
      const dist=Math.hypot(a-x,c-y)+(held?.8*Math.hypot(a-held.x,c-held.y):0);
      if(dist>=score || !clear(a,c,r,27) || Math.hypot(a-sx,c-sy)<5) return;
      // The name never covers an elk the player already sees.
      if(seen && Math.abs(a-bounds.x)<bounds.w+r && Math.abs(c-bounds.y)<bounds.h+27) return;
      best={star:true,pinned:true,x:a,y:c,r,angle:Math.atan2(sy-c,sx-a)};
      score=dist;
    }
    if(held) tryAt(held.x,held.y);
    for(let i=0;i<=len && i<=score;i+=5) tryAt(x-dx*i/len,y-dy*i/len);
    for(let i=l;i<=right && score>0;i+=6) {tryAt(i,t);tryAt(i,b);}
    for(let i=t;i<=b && score>0;i+=6) {tryAt(l,i);tryAt(right,i);}
    if(best && f.st==='stun') edge=f.life;
    pinned=best && {life:f.life,t:game.t,x:best.x,y:best.y};
    return best;
  }
  function paint({x,y,pinned,angle}) {
    cx.save(); cx.translate(x,y);
    if(pinned) {
      text('Hirvi',0,8,13,'#ffda55','center');
      cx.save(); cx.rotate(angle);
      cx.beginPath(); cx.moveTo(20,-4); cx.lineTo(25,0); cx.lineTo(20,4);
      cx.strokeStyle='#422b21'; cx.lineWidth=3; cx.stroke(); cx.fillStyle='#ffda55'; cx.fill(); cx.restore(); cx.translate(0,-8);
    }
    cx.beginPath();
    for(const d of [-1,1]) {
      cx.moveTo(0,7); cx.lineTo(3*d,1); cx.lineTo(10*d,-2); cx.lineTo(12*d,-7);
      cx.moveTo(6*d,0); cx.lineTo(5*d,-6);
    }
    cx.lineCap='round'; cx.lineWidth=5; cx.strokeStyle='#422b21'; cx.stroke();
    cx.lineWidth=2.5; cx.strokeStyle='#ffda55'; cx.stroke(); cx.restore();
  }
  // An enemy's shot about to reach the hero, on its way right now.
  const shotDue=h=>game.shots.some(s=>!s.mine && s.t>0 && Land.permits(game,s) && FightFrame.landing(game,s,h)<.48);
  // Who shoots from outside the picture? First the one who draws back to throw, then the
  // shot itself, which knows no thrower: it comes from where it is. Only what is real and
  // on its way counts, nothing is guessed. Friends' shots are `mine` too.
  const SPEED={salpa:9,louhi:8};
  const away=(x,z,pad)=>{
    const p=G3D.project(x,1,z);
    return !p || !p.every(Number.isFinite) || p[0]<pad || p[0]>W-pad || p[1]<pad || p[1]>H-pad;
  };
  const throwing=f=>{ const type=KIND[f.kind].ai||f.kind; return type==='halla' || type==='salpa' || type==='louhi' && f.move==='fan'; };
  // Since when each thrower has been just outside the picture.
  let edging=new Map();
  const paths=new WeakMap();
  // Seconds until this shot reaches the hero, or nothing when it flies past or into a wall.
  function coming(s,h,wide) {
    const x=h.x-s.x,z=h.z-s.z,along=x*s.dx+z*s.dz;
    if(!(s.t>0) || along<=0 || along>s.v*s.t+1 || Math.abs(x*s.dz-z*s.dx)>wide) return;
    // How far it can fly is searched once for each news from the world.
    let open=paths.get(s);
    if(open===undefined) {
      const far=Math.min(along+3,s.v*s.t);
      for(open=0;open<far;open+=.5) {
        const a=s.x+s.dx*open,b=s.z+s.dz*open;
        if(solidAt(game,a,b) || s.boundary!==undefined && Land.boundary(a,b)!==s.boundary) break;
      }
      if(open>=far) open=Infinity;
      paths.set(s,open);
    }
    return open>=along-.6?along/s.v:undefined;
  }
  function shooters(h,foot) {
    const list=[];
    if(!foot || !(WorldLink.silence()<.35)) return shown=list;
    // A sign that is up lets go a little later than a new one comes.
    const near=a=>shown.some(o=>Math.abs(Math.atan2(Math.sin(o.angle-a),Math.cos(o.angle-a)))<.5);
    function add(o,due) {
      const x=o.x-h.x,z=o.z-h.z,d=Math.hypot(x,z);
      if(d<.5) return;
      // The way on the screen, also for one behind the camera.
      const step=G3D.project(h.x+x/d,0,h.z+z/d);
      if(!step) return;
      const angle=Math.atan2(step[1]-foot[1],step[0]-foot[0]),old=near(angle);
      if(!away(o.x,o.z,old?14:4)) return;
      const at=due(old,d);
      if(at!==undefined) list.push({angle,due:at,life:o.hp===undefined?null:o.life,thrown:o.hp===undefined});
    }
    for(const f of game.foes) {
      if(f.st!=='wind' || !f.awake || f.hp<=0 || !Land.permits(game,f) || !throwing(f)) continue;
      add(f,(old,d)=>remaining(f)+d/(SPEED[KIND[f.kind].ai||f.kind]||6.5));
    }
    for(const s of game.shots) if(!s.mine && Land.permits(game,s)) add(s,old=>coming(s,h,old?2.2:1.6));
    list.sort((a,b)=>a.due-b.due);
    // Shots from nearly the same way share one sign.
    shown=[];
    for(const o of list) if(shown.length<4 && !near(o.angle)) shown.push(o);
    return shown;
  }
  function markers(h,boss=game.foes.find(f=>KIND[f.kind].boss && f.awake && f.hp>0 && Land.permits(game,f))) {
    const key=[game.generation,game.area,W,H].join();
    if(world!==key) { reset(); world=key; }
    const foot=G3D.project(h.x,0,h.z);
    const marks=[];
    let dodge=false, busy=false; // Busy: somebody is attacking, so small notices wait.
    if(game.down || document.hidden || !$('network').hidden) {
      reset();
      return {marks,dodge};
    }
    const disks=buttons();
    if(stick) disks.push({x:stick.x0,y:stick.y0,r:STICK*1.25},{x:stick.x,y:stick.y,r:22});
    const covering=(x,y,pad)=>disks.filter(b=>Math.hypot(b.x-x,b.y-y)<b.r+pad);
    const pending=[],next=new Map(),hidden=new Map();
    // Leave the elk's strip alone during its fight.
    const upper=boss?.kind==='hirvi' && !LAND?FightFrame.top()+17:SAFE.t+106;
    const throwers=shooters(h,foot);
    for(const f of game.foes) {
      if(game.chapter!==1) break;
      if(!(f.st==='wind' || f.st==='act') || !f.awake || f.hp<=0 ||
         !Land.permits(game,f) || Math.hypot(f.x-h.x,f.z-h.z)>KIND[f.kind].see) continue;
      busy=true;
      if(f.st==='wind' && f.kind!=='hirvi' && f.t<=.48) dodge=true;
      // Its sign is at the picture's edge. The dodge button lights up for it all the same.
      if(throwers.some(o=>o.life!=null && o.life===f.life)) continue;
      const source=G3D.project(f.x,1,f.z);
      if(!foot || !source || !source.every(Number.isFinite)) continue;
      const [sx,sy]=source,id=String(f.life??[f.kind,f.x0,f.z0].join());
      const old=previous.get(id);
      const dx=sx-foot[0],dy=sy-foot[1],k=Math.min(.6,68/(Math.hypot(dx,dy)||1));
      const x=foot[0]+dx*k,y=Math.max(upper,foot[1]+dy*k);
      const blocks=covering(sx,sy,old?.covered?48:40);
      const covered=!!blocks.length;
      // The arrow says one thing: there is an attacker you cannot see, that way. One in plain
      // sight has its own mark on the snow.
      const low=sx>14 && sx<W-14 && sy>FightFrame.bottom()-14 && sy<H-14;
      if(!covered && (low || FightFrame.shown(sx,sy,14,14))) continue;
      // The view leans to one who throws at the very edge. An arrow for a picture or two would only blink.
      if(!covered && throwing(f)) {
        const from=edging.get(id)??game.t;
        hidden.set(id,from);
        if(game.t-from<.15) continue;
      }
      if(!covered) blocks.push(...covering(x,y,old?56:48));
      pending.push({id,x,y,sx,sy,blocks,covered,old,place:FightFrame.place(f)});
    }
    const left=SAFE.l+17,right=W-SAFE.r-17,top=upper,bottom=.75*H-17;
    for(const {angle,thrown} of throwers) {
      // Out from the hero to the edge of the free part. Notices keep their row.
      const dx=Math.cos(angle),dy=Math.sin(angle),high=LAND?top:Math.max(top,SAFE.t+157);
      const near=left+5,far=right-5,x0=clamp(foot[0],near,far),y0=clamp(foot[1],high,bottom);
      const k=Math.min(dx?((dx>0?far:near)-x0)/dx:Infinity,dy?((dy>0?bottom:high)-y0)/dy:Infinity);
      // With little room above or below, it stands beside the hero.
      const x=x0+dx*k+(k<70?(dx<0?-62:62):0),y=y0+dy*k;
      pending.push({id:'shot',x,y,thrown,sx:x+dx,sy:y+dy,blocks:covering(x,y,39),shot:angle,place:1});
    }
    let gap=34;
    const free=(x,y)=>x>=left && x<=right && y>=top && y<=bottom &&
      !covering(x,y,gap+5).length && marks.every(m=>Math.hypot(m.x-x,m.y-y)>=gap);
    // The danger that lands first gets the best place.
    pending.sort((a,b)=>b.place-a.place || a.covered-b.covered || a.id.localeCompare(b.id));
    for(const m of pending) {
      const {id,sx,sy,old,blocks}=m;
      let {x,y}=m;
      if(m.covered || blocks.length || !free(x,y)) {
        // Keep crowded wind-up arrows near the hero.
        const crowded=!m.covered && !blocks.length;
        const base=clamp(crowded?x:sx,left,right);
        const row=crowded?clamp(y,top,bottom):Math.min(bottom,...blocks.map(b=>b.y-b.r-40));
        let found=false;
        if(!crowded && old && free(old.x,old.y) && old.y<=row+8 && Math.abs(old.x-base)<52) {
          x=old.x; y=old.y; found=true;
        }
        // Search along the clear edge, then higher. A high stick may leave
        // only lateral space below that edge.
        function scan(at) {
          for(let i=0;i<=2*Math.ceil(W/17);i++) {
            const px=clamp(base+(i%2?1:-1)*Math.ceil(i/2)*17,left,right);
            if(free(px,at)) { x=px; y=at; return true; }
          }
          return false;
        }
        // A full screen packs the marks closer. It never drops one.
        for(gap of [34,20]) {
          for(let at=row;!found && at>=top;at-=gap) found=scan(at);
          for(let at=top;!found && at<=bottom;at+=gap) found=scan(at);
        }
        gap=34;
        if(!found) { x=base; y=Math.max(top,row); }
        if(!crowded) next.set(id,{x,y,covered:m.covered});
      }
      marks.push({id,x,y,angle:m.shot??Math.atan2(sy-y,sx-x),later:m.place<0,shot:m.shot!==undefined,thrown:m.thrown});
    }
    previous=next; edging=hidden;
    const elk=boss?.kind==='hirvi' && boss;
    const body=elk && G3D.elkBounds(elk);
    if(body && FightFrame.shown(body.x,body.y,0,0)) sighted=elk.life;
    const icon=elk && antlers(elk,foot,disks,marks,body);
    signed=!!icon;
    if(icon) marks.push(icon);
    // Two pictures in a row bring the sign up. After that it stays through the player's
    // own blows, until no more fit into this stun or something else lands first.
    const now=elk && elk.st==='stun' && [elk.life,h.path.worn[0],Saga.kind(h.path)].join();
    const fits=now && met(elk) && !dodge && !shotDue(h) && WorldLink.elkHit(elk,going===now);
    const strike=!!fits && (going===now || valid===now);
    valid=fits?now:null; going=strike?now:null;
    return {marks,dodge,strike,icon,busy};
  }
    // The elk's strip waits until this elk has really been in the picture.
  const met=f=>f.kind!=='hirvi' || sighted!==undefined && sighted===f.life;
  return {markers,reset,cancel,paint,remaining,met};
})();
