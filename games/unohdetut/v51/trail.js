'use strict';
// The same continuous centre line leads both the hoofprints and the compass.
// Distances include unprinted stretches, especially the hard crust in each pass.
const ElkTrail=(()=>{
  const bends=[
    [[8.5,-36],[8,-37],[8.8,-39],[9.8,-41],[9.6,-43],[7,-45],[5,-47],[5.3,-48.5],
      [7.6,-50.5],[7.8,-52],[6.5,-53.6],[7,-55],[8.5,-56.5],[9,-58],[9,-60.4]],
    [[29.5,-36],[29,-39],[26.7,-41.8],[24,-43.5],[20.6,-46],[21,-48],[23.6,-52],
      [25,-55.7],[23,-57.8],[19,-60.5],[15,-62],[12,-62]]
  ];
  const routes=Land.passes.map(({x,z},i)=>{
    const points=[[x+.5,z],[x+.5,z-2],...bends[i]].map(([u,v])=>({x:mid(u),z:mid(v)}));
    const line=[];
    let d=0;
    function add(x,z) {
      const prev=line.at(-1);
      if(prev) d+=Math.hypot(x-prev.x,z-prev.z);
      line.push({x,z,d});
    }
    add(points[0].x,points[0].z);
    // Round each corner inside the neighbouring open cells.
    for(let j=1;j<points.length-1;j++) {
      const a=points[j-1],b=points[j],c=points[j+1];
      for(let k=0;k<=4;k++) {
        const t=k/4,u=.23*(1-t)**2,v=.23*t*t;
        add(b.x+u*(a.x-b.x)+v*(c.x-b.x),b.z+u*(a.z-b.z)+v*(c.z-b.z));
      }
    }
    add(points.at(-1).x,points.at(-1).z);
    return line.slice(1).map((b,j)=>{
      const a=line[j],len=b.d-a.d;
      return {...a,len,dx:(b.x-a.x)/len,dz:(b.z-a.z)/len};
    });
  });
  const prints=[];
  for(const route of routes) {
    let next=2.1,step=0;
    for(const {x,z,d,dx,dz,len} of route) while(next<d+len) {
      const side=step%2?.28:-.28;
      prints.push([x+(next-d)*dx+side*dz,z+(next-d)*dz-side*dx,step?1:1.4,Math.atan2(dx,dz)]);
      next+=step===1?5.8:step%6===5?3.9:step%2?1.64:1.12;
      step++;
    }
  }

  function art(T,join,box,ball,cone,solid,gfx) {
    // Two rounded heels taper towards the animal's direction of travel.
    const toe=new T.Shape();
    toe.moveTo(0,-.37);
    toe.quadraticCurveTo(.26,.16,.11,.34);
    toe.quadraticCurveTo(-.09,.49,-.13,.24);
    toe.quadraticCurveTo(-.17,-.05,0,-.37);
    const half=new T.ShapeGeometry(toe,5);
    const hoof=join([-1,1].map(s=>[half,'#332637',s*.176,.026,0,1,1,1,-Math.PI/2,0,-s*.145]));
    const hoofMat=solid.clone(); // Layer offsets must never reach the terrain.
    const pieces=[[],[],[]];
    for(let i=0;i<5;i++) {
      const x=.21+i*.49,y=1.28+.46*Math.sin(i*4+.6),z=.28*Math.cos(i*3);
      pieces[0].push([box,'#57332a',x-.19,y/2,z,.17,y+.25,.18,0,0,-.39],
        [box,'#824529',x-.19,y-.18,z,.12,.87,.13,0,0,.8],
        [box,'#633422',x,y-.35,z,.12,1.3,.14,.4,0,-1.1]);
      const lean=i%2?1:-1;
      pieces[0].push([box,'#653623',x,.65,.42,.13,1.64,.15,.17,0,lean*.93],
        [box,'#924b2c',x+lean*.42,.63,.54,.093,.82,.11,0,0,-lean*.74]);
      pieces[1].push([ball,'#e1f3ff',x-lean*.55,1.13,.53,.27,.15,.22],[ball,'#f5fcff',x,y,z,.48,.23,.39],
        [ball,'#dbedff',x-.39,y-.01,z,.3,.16,.29]);
      pieces[2].push([cone,'#389ffd',x,y-.47,.71,.157,1.1,.157,Math.PI],
        [cone,'#bdecff',x-.21,y-.36,.68,.088,.67,.088,Math.PI]);
    }
    const parts=pieces.map(join);
    function hedge(pass) {
      const root=new T.Group();
      root.position.set((pass.x+1)*CELL,0,mid(pass.z));
      for(const s of [-1,1]) {
        const wing=new T.Group();
        wing.position.x=s*2.35;
        wing.scale.x=-s;
        for(const part of parts) wing.add(new T.Mesh(part,solid));
        root.add(wing);
      }
      root.userData.pass=pass;
      return root;
    }
    function build(block,place,spots,thicket) {
      const owns=(x,z)=>Land.block(x,z)===block.key;
      for(const pass of Land.passes) if(owns(pass.x,pass.z)) {
        const root=hedge(pass);
        place.add(root);
        thicket.push(['hedge',root]);
      }
      const batch=prints.filter(([x,z])=>owns(Math.floor(x/CELL),Math.floor(z/CELL)));
      for(const key of ['prints','straw','twig','rose']) if(spots[key])
        spots[key]=spots[key].filter(([x,z])=>bare(x,z,0,key==='prints'?2.35:1.2));
      if(!batch.length) return;
      const mesh=new T.InstancedMesh(hoof,hoofMat,batch.length);
      const pose=new T.Object3D();
      batch.forEach(([x,z,size,a],i)=>{
        pose.position.set(x,0,z);
        pose.rotation.y=a;
        pose.scale.setScalar(size);
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
      });
      gfx?.layer(mesh,1);
      place.add(mesh);
      thicket.push(['hoof',mesh]);
    }
    return build;
  }

  let struck,elapsed=0;
  function crust(x,z) {
    return Land.passes.some(p=>Math.abs(x-(p.x+1)*CELL)<CELL &&
      Math.abs(z-mid(p.z-2)+.32*Math.sin(2*x))<1.46);
  }

  // A water cell owns its corners even when the adjoining bank is in another
  // block. Append facets to the indexed ground so no new draw call is needed.
  function shore(T,geo,{x0,z0},hash) {
    const position=[],color=[],normal=[],index=[];
    const dark=new T.Color('#2e5a76'),light=new T.Color('#537896'),snow=new T.Color('#aec6d1');
    function wedge(x,z,u,v,c) {
      const start=geo.attributes.position.count+position.length/3;
      position.push(x,.009,z,x+u,.009,z,x,.009,z+v);
      for(let j=0;j<3;j++) {
        const tint=j===0?snow:c;
        color.push(tint.r,tint.g,tint.b);
        normal.push(0,1,0);
      }
      index.push(start,start+(u*v>0?2:1),start+(u*v>0?1:2));
    }
    const bank=(x,z)=>'.,#o'.includes(Land.tile(x,z));
    for(let i=x0;i<x0+Land.size;i++) for(let j=z0;j<z0+Land.size;j++) {
      if(Land.tile(i,j)!=='~' || !['metsa','korpi'].includes(Land.region(i,j))) continue;
      for(const a of [-1,1]) for(const b of [-1,1]) {
        const h=bank(i+a,j),v=bank(i,j+b);
        if(!h && !v) continue;
        // Stagger the short shelves along straight banks instead of mirroring them.
        if(h!==v && (h?b:a)<0) continue;
        const x=mid(i)+a*CELL/2,z=mid(j)+b*CELL/2,r=hash(x,z);
        const depth=hash(i+3*a,j+5*b),span=.38+.84*r;
        const u=h && v?.91+.33*r:h?.12+.61*depth:span;
        const w=h && v?1.24-.32*r:v?.15+.62*depth:span;
        wedge(x,z,-a*u,-b*w,h && v?light:depth>.91?snow:depth>.52?light:dark);
      }
    }
    if(!index.length) return;
    for(const [name,extra] of Object.entries({position,color,normal,uv:Array(position.length/3*2).fill(0)})) {
      const attr=geo.attributes[name];
      geo.setAttribute(name,new T.Float32BufferAttribute([...attr.array,...extra],attr.itemSize));
    }
    geo.setIndex([...geo.index.array,...index]);
  }
  function show(root,open) {
    const t=open?(root.userData.pass===struck?Math.min(1,(elapsed+1e-8)/.4):1):0;
    root.visible=t<1;
    if(!root.visible) return;
    for(const wing of root.children) {
      wing.rotation.z=Math.sign(wing.position.x)*t*t*1.72;
      wing.children[1].scale.y=1-t;
      wing.children[2].position.y=-2.3*t*t;
    }
  }

  let confirmed,title=false,tracking,pulse=0,eligible=false;
  const objective=g=>g.area==='maa' && g.chapter===1 && g.q===Q.HIRVI && g.open && g.seek===undefined;
  function reset() {
    confirmed=struck=tracking=null;
    pulse=0;
    title=eligible=false;
  }
  function accept(g,region,id) {
    const old=confirmed;
    const live=old && old.game===g && old.id===id && old.generation===g.generation && !g.down;
    if(!live) reset();
    confirmed={game:g,id,generation:g.generation,region,open:g.open};
    const opened=live && old.open===false && g.open;
    let burn;
    g.fx=g.fx.filter(e=>{
      if(e[0]!=='burn') return true;
      if(!opened || burn || !melts(g.area,{x:e[1],z:e[2]})) return false;
      burn=e;
      return true;
    });
    if(opened) {
      struck=burn && Land.passes.find(p=>Math.hypot((p.x+1)*CELL-burn[1],mid(p.z)-burn[2])<4.5);
      elapsed=0;
    }
    if(!objective(g) || region!=='korpi') title=false;
    if(live && old.region!==region && objective(g) && region==='korpi') title=true;
  }

  function bare(x,z,radius,margin=1.2) {
    if(nearest({x,z}).distance<=margin+radius) return false;
    return !crust(x,z) && (!radius || !Land.passes.some(p=>
      Math.abs(x-(p.x+1)*CELL)<CELL+radius && Math.abs(z-mid(p.z-2))<1.78+radius));
  }
  function nearest(h) {
    let best;
    for(const route of routes) for(const s of route) {
      const x=h.x-s.x,z=h.z-s.z;
      const t=clamp(x*s.dx+z*s.dz,0,s.len);
      const distance=Math.hypot(x-t*s.dx,z-t*s.dz);
      if(!best || distance<best.distance) best={route,distance,d:s.d+t};
    }
    return best;
  }
  function guide(h,dt,paused,width) {
    const p=nearest(h);
    const end=p.route.at(-1);
    // Acquire close to a print. Leaving the corridor can't count as progress,
    // even when moving in the right direction on a parallel path.
    if(p.distance>=width || p.d<1 || p.d>=end.d+end.len-.1) {
      tracking=null;
      return 1;
    }
    const last=tracking;
    if(!last || last.route!==p.route || Math.hypot(h.x-last.x,h.z-last.z)>dt*HERO.dodgeV+.35 ||
        Math.abs(p.d-last.d)>dt*HERO.dodgeV+.55) {
      tracking=p.distance<2.8?{...p,x:h.x,z:h.z,furthest:p.d,still:3,alpha:1}:null;
      return 1;
    }
    if(paused) {
      if(Math.hypot(h.x-last.x,h.z-last.z)>.15) tracking=null;
      return tracking?.alpha??1;
    }
    if(p.distance<2.8 && last.distance<2.8 && p.d>last.furthest+.32) {
      last.furthest=p.d;
      last.still=0;
    } else last.still+=dt;
    if(p.distance>=2.8 || last.distance>=2.8) last.furthest=Math.max(last.furthest,p.d);
    Object.assign(last,p,{x:h.x,z:h.z});
    last.alpha=last.still>=3-1e-8?1:Math.max(0,last.alpha-dt*3);
    return last.alpha;
  }

  function frame(g,h,dt) {
    elapsed+=dt;
    const playing=mode==='play' && !document.hidden && $('network').hidden && !g.down &&
      $('ai-pelit-back')?.ariaExpanded!=='true' && !WorldLink.waiting;
    const inspecting=!$('lesson').hidden || !$('treasure').hidden;
    const aimed=playing && !inspecting && !g.open && WorldLink.brush();
    pulse=aimed?(eligible?Math.max(0,pulse-dt):.72):0;
    eligible=aimed;
    if(!objective(g) || !confirmed?.open || confirmed.game!==g || g.down ||
       g.foes.some(f=>f.kind==='hirvi' && f.awake)) {
      title=false;
      tracking=null;
      return 1;
    }
    const danger=warningActive() || Satchel.danger(h) || h.path.danger!==false;
    if(danger) title=false;
    const paused=!playing || inspecting || danger;
    if(!paused) {
      if(!Satchel.remainingTask && title && !msgT && Land.here(g)==='korpi') {
        say(AREAS.korpi.name,2,'place');
        title=false;
      }
    }
    const x=Math.floor(h.x/CELL),z=Math.floor(h.z/CELL);
    if(!g.ground?.has(Land.block(x,z)) || h.path.danger===undefined || !G3D.ready) {
      tracking=null;
      return 1;
    }
    const a=G3D.project(h.x,0,h.z),b=G3D.project(h.x+1,0,h.z);
    const width=a && b && W/Math.abs(b[0]-a[0]);
    if(!Number.isFinite(width) || !width) { tracking=null; return 1; }
    return guide(h,dt,paused,width);
  }
  return {routes,prints,art,show,shore,crust,bare,accept,reset,frame,guide,objective,
    get pulse(){return pulse;},get elapsed(){return elapsed;}};
})();
