// Lay out the existing chapter-one warnings in CSS pixels, after projection.
const FightView=(()=>{
  let previous=new Map(),world,valid;
  function cancel() { valid=null; }
  function reset() { previous.clear(); cancel(); }
  function remaining(f) {
    const age=Math.max(0,(performance.now()-game?.stunReceived)/1000 || 0);
    return Math.max(0,f.t-age+(f.resist>0?0:.5*Math.min(age,f.slow||0)));
  }
  function antlers(f,foot,disks,marks) {
    const target=G3D.project(f.x,1,f.z);
    if(!target || !foot || ![...target,...foot].every(Number.isFinite)) return;
    const [sx,sy]=target, [hx,hy]=foot;
    const task=$('tasks').getBoundingClientRect();
    const top=SAFE.t+(LAND?52:194),bottom=Math.min(.75*H,H-SAFE.b);
    const clear=(x,y,w,h)=>x-w>=SAFE.l && x+w<=W-SAFE.r && y-h>=top && y+h<=bottom &&
      (!LAND || x-w>SAFE.l+276 || x+w<SAFE.l+74 || y-h>SAFE.t+116) &&
      (!task.width || x+w<task.left-4 || x-w>task.right+4 || y-h>task.bottom+4) &&
      disks.every(d=>Math.hypot(Math.max(0,Math.abs(x-d.x)-w),Math.max(0,Math.abs(y-d.y)-h))>d.r+39) &&
      marks.every(m=>Math.abs(x-m.x)>w+17 || Math.abs(y-m.y)>h+17);
    const bounds=G3D.elkBounds(f);
    if(bounds) {
      const {x,y,w,h}=bounds;
      if(clear(x,y,w+4,h+4) && clear(x,y-h-19,17,14)) return {star:true,x,y:y-h-19,r:17};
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
    let best,score=Infinity;
    function tryAt(a,c) {
      const dist=Math.hypot(a-x,c-y);
      if(dist>=score || !clear(a,c,r,27) || Math.hypot(a-sx,c-sy)<5) return;
      best={star:true,pinned:true,x:a,y:c,r,angle:Math.atan2(sy-c,sx-a)};
      score=dist;
    }
    for(let i=0;i<=len && i<=score;i+=5) tryAt(x-dx*i/len,y-dy*i/len);
    for(let i=l;i<=right && score>0;i+=6) {tryAt(i,t);tryAt(i,b);}
    for(let i=t;i<=b && score>0;i+=6) {tryAt(l,i);tryAt(right,i);}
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
  function markers(h,boss=game.foes.find(f=>KIND[f.kind].boss && f.awake && f.hp>0 && Land.permits(game,f))) {
    const key=[game.generation,game.area,W,H].join();
    if(world!==key) { reset(); world=key; }
    const foot=G3D.project(h.x,0,h.z);
    const marks=[];
    let dodge=false;
    if(game.down || document.hidden || !$('network').hidden) {
      reset();
      return {marks,dodge};
    }
    const disks=buttons();
    if(stick) disks.push({x:stick.x0,y:stick.y0,r:STICK*1.25},{x:stick.x,y:stick.y,r:22});
    const covering=(x,y,pad)=>disks.filter(b=>Math.hypot(b.x-x,b.y-y)<b.r+pad);
    const pending=[],next=new Map();
    for(const f of game.foes) {
      if(game.chapter!==1) break;
      if(!(f.st==='wind' || f.st==='act') || !f.awake || f.hp<=0 ||
         !Land.permits(game,f) || Math.hypot(f.x-h.x,f.z-h.z)>KIND[f.kind].see) continue;
      if(f.st==='wind' && f.kind!=='hirvi' && f.t<=.48) dodge=true;
      const source=G3D.project(f.x,1,f.z);
      if(!foot || !source || !source.every(Number.isFinite)) continue;
      const [sx,sy]=source,id=String(f.life??[f.kind,f.x0,f.z0].join());
      const old=previous.get(id);
      const dx=sx-foot[0],dy=sy-foot[1],k=Math.min(.6,68/(Math.hypot(dx,dy)||1));
      const x=foot[0]+dx*k,y=Math.max(SAFE.t+106,foot[1]+dy*k);
      const blocks=covering(sx,sy,old?.covered?48:40);
      const covered=!!blocks.length;
      if(!covered && f.st!=='wind') continue;
      if(!covered) blocks.push(...covering(x,y,old?56:48));
      pending.push({id,x,y,sx,sy,blocks,covered,old});
    }
    const left=SAFE.l+17,right=W-SAFE.r-17,top=SAFE.t+106,bottom=.75*H-17;
    const free=(x,y)=>x>=left && x<=right && y>=top && y<=bottom &&
      !covering(x,y,39).length && marks.every(m=>Math.hypot(m.x-x,m.y-y)>=34);
    pending.sort((a,b)=>a.covered-b.covered || a.id.localeCompare(b.id));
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
        for(let at=row;!found && at>=top;at-=34) found=scan(at);
        for(let at=top;!found && at<=bottom;at+=34) found=scan(at);
        if(!found) continue;
        if(!crowded) next.set(id,{x,y,covered:m.covered});
      }
      marks.push({id,x,y,angle:Math.atan2(sy-y,sx-x)});
    }
    previous=next;
    const elk=boss?.kind==='hirvi' && boss.st==='stun' && boss;
    const icon=elk && antlers(elk,foot,disks,marks);
    if(icon) marks.push(icon);
    const candidate=icon && !icon.pinned && WorldLink.elkHit(elk)
      ? [elk.life,h.path.worn[0],Saga.kind(h.path),game.rev].join() : null;
    const strike=!!candidate && valid===candidate;
    valid=candidate;
    return {marks,dodge,strike,icon};
  }
  return {markers,reset,cancel,paint,remaining};
})();
