// Lay out the existing chapter-one warnings in CSS pixels, after projection.
const FightView=(()=>{
  let previous=new Map(),world,stunMarked=false;
  function reset() { previous.clear(); stunMarked=false; }
  function markers(h) {
    const key=[game.generation,game.area,W,H].join();
    if(world!==key) { reset(); world=key; }
    const foot=G3D.project(h.x,0,h.z);
    const marks=[];
    let dodge=false;
    if(game.chapter!==1 || game.down || document.hidden || !$('network').hidden) {
      reset();
      return {marks,dodge};
    }
    const disks=buttons();
    if(stick) disks.push({x:stick.x0,y:stick.y0,r:STICK*1.25},{x:stick.x,y:stick.y,r:22});
    const covering=(x,y,pad)=>disks.filter(b=>Math.hypot(b.x-x,b.y-y)<b.r+pad);
    const pending=[],next=new Map();
    for(const f of game.foes) {
      const star=f.kind==='hirvi' && f.st==='stun';
      if(!(star || f.st==='wind' || f.st==='act') || !f.awake || f.hp<=0 ||
         !Land.permits(game,f) || (!star && Math.hypot(f.x-h.x,f.z-h.z)>KIND[f.kind].see)) continue;
      if(f.st==='wind' && f.kind!=='hirvi' && f.t<=.48) dodge=true;
      const source=G3D.project(f.x,1,f.z);
      if(!foot || !source || !source.every(Number.isFinite)) continue;
      const [sx,sy]=source,id=String(f.life??[f.kind,f.x0,f.z0].join());
      const old=previous.get(id);
      const dx=sx-foot[0],dy=sy-foot[1],k=Math.min(.6,68/(Math.hypot(dx,dy)||1));
      const x=foot[0]+dx*k,y=Math.max(SAFE.t+106,foot[1]+dy*k);
      const blocks=covering(sx,sy,old?.covered?48:40);
      const crown=star && G3D.project(f.x,3.8,f.z);
      const covered=!!blocks.length || (star && (sy>H-25 || sy<25 || sx<25 || sx>W-25 ||
        !crown || crown[1]<25));
      if(!covered && f.st!=='wind') continue;
      if(!covered) blocks.push(...covering(x,y,old?56:48));
      pending.push({id,x,y,sx,sy,star,blocks,covered,old});
    }
    const left=SAFE.l+17,right=W-SAFE.r-17,top=SAFE.t+106,bottom=.75*H-17;
    const free=(x,y)=>x>=left && x<=right && y>=top && y<=bottom &&
      !covering(x,y,39).length && marks.every(m=>Math.hypot(m.x-x,m.y-y)>=34);
    pending.sort((a,b)=>a.star-b.star || a.covered-b.covered || a.id.localeCompare(b.id));
    for(const m of pending) {
      const {id,sx,sy,old,blocks}=m;
      let {x,y}=m;
      if(m.covered || blocks.length || !free(x,y)) {
        // Separate visible wind-ups beside the hero, not along the controls.
        const crowded=!m.covered && !blocks.length;
        const base=clamp(crowded?x:sx,left,right);
        // A clipped elk can be on any edge. Anchor its cue to that edge,
        // below the stun meter, even when no button covers the elk.
        const meterBottom=LAND?(base<SAFE.l+290?133:106):212;
        const limit=m.star?Math.min(bottom,SAFE.t+meterBottom):top;
        const row=crowded?clamp(y,limit,bottom):
          Math.min(m.star?clamp(sy,limit,bottom):bottom,...blocks.map(b=>b.y-b.r-40));
        let found=false;
        if(!crowded && old && free(old.x,old.y) && old.y<=row+8 && Math.abs(old.x-base)<52 &&
           (!m.star || (old.y>=limit && old.y>=row-8))) {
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
        for(let at=row;!found && at>=limit;at-=34) found=scan(at);
        for(let at=limit;!found && at<=bottom;at+=34) found=scan(at);
        if(!found) continue;
        if(!crowded) next.set(id,{x,y,covered:m.covered});
      }
      marks.push({id,x,y,star:m.star,angle:Math.atan2(sy-y,sx-x)});
    }
    stunMarked=marks.some(m=>m.star);
    previous=next;
    return {marks,dodge};
  }
  return {markers,reset,get stunMarked(){return stunMarked;}};
})();
