'use strict';
// The same continuous centre line leads both the hoofprints and the compass.
// Steps are even from the ice to the elk. On the hard crust of a pass the hoof only scratches.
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
  for(const [way,route] of routes.entries()) {
    let next=1.1,step=0;
    for(const {x,z,d,dx,dz,len} of route) while(next<d+len) {
      const side=step%2?.24:-.24;
      prints.push([x+(next-d)*dx+side*dz,z+(next-d)*dz-side*dx,.8,Math.atan2(dx,dz),next,way]);
      next+=1.4;
      step++;
    }
  }

  function art(T,join,box,ball,cone,solid,gfx) {
    // Two halves with round heels and blunt tips that lean together, and the two small dewclaws
    // behind them. The snow the hoof pushed up catches the light on one side.
    const toe=new T.Shape();
    toe.moveTo(-.1,-.26);
    toe.quadraticCurveTo(0,-.46,.1,-.26);
    toe.quadraticCurveTo(.15,.1,.05,.38);
    toe.quadraticCurveTo(0,.44,-.05,.38);
    toe.quadraticCurveTo(-.15,.1,-.1,-.26);
    const half=new T.ShapeGeometry(toe,3), dot=new T.CircleGeometry(1,6);
    const pressed=(color,y,u,v,k)=>[-1,1].flatMap(s=>[[half,color,s*.19+u,y,v,k,k,1,-Math.PI/2,0,s*.12],
      [dot,color,s*.2+u,y,.56+v,.075*k,.1*k,1,-Math.PI/2]]);
    const hoof=join([...pressed('#33415f',.026,0,0,1),...pressed('#e6f1ff',.018,.045,.035,1.13)]);
    // Two pairs of thin white scratches.
    const scratch=join([[-.2,-.05],[-.1,.12],[.12,-.1],[.21,.06]].map(([x,z],i)=>
      [box,'#eefaff',x,.02,z,.045,.012,.62-.1*(i%2),0,.1*(i-1.5)]));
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
    // Meltwater lies in a few uneven patches, not in one round pool.
    const patches=[[-3.6,.2,.62],[-2.35,-.3,.8],[-.75,.25,.7],[.85,-.2,.85],[2.3,.3,.72],[3.7,-.1,.55]].map(([x,z,r],i)=>{
      const shape=new T.Shape(Array.from({length:14},(_,k)=>{
        const a=k*Math.PI/7,q=r*(.78+.2*Math.sin(2*a+i*2)+.13*Math.sin(3*a+i*5));
        return new T.Vector2(x+q*Math.cos(a),-z+.7*q*Math.sin(a));
      }));
      return [new T.ShapeGeometry(shape,1),'#fff',0,.02,0,1,1,1,-Math.PI/2];
    });
    const puddle=join(patches);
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
      // Meltwater under the ice, seen only while the hedge goes down. Light blue: grey looked like shadows left behind.
      const wet=new T.Mesh(puddle,new T.MeshBasicMaterial({color:'#7fc4f2',transparent:true,depthWrite:false}));
      wet.visible=false;
      gfx?.layer(wet,1);
      root.add(wet);
      root.userData={pass,wet,left:[]};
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
      const old=spots.prints;
      if(old) spots.prints=Object.assign(old.filter(([x,z])=>bare(x,z,0,2.35)),{path:old.path});
      if(!batch.length) return;
      // One drawn shape for a trail in the block, whatever its prints are pressed into, in the
      // order the elk made them.
      for(const way of routes.keys()) {
        const own=batch.filter(p=>p[5]===way), ends=[];
        if(!own.length) continue;
        const mesh=new T.Mesh(join(own.map(([x,z,size,a,d])=>{
          const geo=crust(x,z)?scratch:hoof;
          ends.push([d,(ends.at(-1)?.[1]||0)+geo.attributes.position.count]);
          return [geo,'',x,0,z,size,size,size,0,a+Math.PI];
        })),hoofMat);
        Object.assign(mesh.userData,{own:true,way,ends}); // Freed with its ground.
        gfx?.layer(mesh,1);
        place.add(mesh);
        thicket.push(['hoof',mesh]);
      }
    }
    return build;
  }

  // `clear` is how long the way has been free: the last stem is down, or somebody walks through.
  let struck,elapsed=0,clear=0,fresh=false;
  // Behind the thicket the elk's trail comes into sight from the opening outwards.
  function tread(mesh,open) {
    const {way,ends}=mesh.userData, far=struck && struck===Land.passes[way]?clear*9:Infinity;
    mesh.visible=open && ends[0][0]<=far;
    mesh.geometry.setDrawRange(0,ends.findLast(([d])=>d<=far)?.[1]||0);
  }
  // True once, when the last stem of the thicket the player burned is down.
  function opened() {
    if(!fresh || struck && !clear) return false;
    fresh=false;
    return true;
  }
  function crust(x,z) {
    return Land.passes.some(p=>Math.abs(x-(p.x+1)*CELL)<CELL &&
      Math.abs(z-mid(p.z-2)+.32*Math.sin(2*x))<1.46);
  }

  // Each water cell draws the bank along its own dry sides: a snow lip, a pale
  // rim of ice, then open water. Every width comes from the world position of
  // the bank, so neighbouring cells and blocks meet at the same points.
  // A pond's own corner is round over half a cell. A corner of land that sticks into
  // the water is rounded too, by an arc of bank that starts .72 m before the corner:
  // .3 m of snow is just enough for the ice to stay on squares nobody can walk on.
  // Returns the blocks whose unloaded cells may still turn out to be a bank.
  function shore(T,geo,{x0,z0},hash,water) {
    const position=[],color=[],normal=[],index=[],unknown=new Set(), same=geo.userData.same=[]; // [corner, the ground corner it takes its colour from]
    const base=geo.attributes.position.count, S=CELL, R=S/2, Q=.72, ground=geo.attributes.color;
    const tint=c=>new T.Color(c), snow=tint('#e4f1f8'), shade=tint('#a9c8da'), ice=tint('#c4e6f2'),
      shallow=tint('#5d9fc0'), ripple=tint('#6aa9c8'), glaze=tint('#8fc3dc'), C=new T.Color();
    function vertex(x,y,z,c) {
      position.push(x,y,z); color.push(c.r,c.g,c.b); normal.push(0,1,0);
      return base+position.length/3-1;
    }
    const quad=(a,b,c,d)=>index.push(a,b,c,b,d,c);
    const wave=(x,z)=>.5+.5*Math.sin(1.7*x+.9*z+Math.sin(1.3*z-.4*x));
    // The ice one walks on has a bank too, with no open water inside its rim. Water beside it has its own.
    let frozen=false;
    function dry(x,z) {
      const l=Land.tile(x,z);
      if(l==='?') unknown.add(Land.block(x,z));
      return l!=='~' && l!=='?' && !(frozen && l==='=');
    }
    // Clockwise from the north: outward direction, then the corner it starts from.
    const sides=[[0,-1,0,0],[1,0,1,0],[0,1,1,1],[-1,0,0,1]];
    for(let i=x0;i<x0+Land.size;i++) for(let j=z0;j<z0+Land.size;j++) {
      frozen=Land.tile(i,j)==='=';
      if(!frozen && Land.tile(i,j)!=='~' || !['metsa','korpi'].includes(Land.region(i,j))) continue;
      const open=sides.map(([x,z])=>dry(i+x,j+z));
      const strips=[];
      for(let k=0;k<4;k++) {
        const [nx,nz,cx,cz]=sides[k], before=(k+3)%4, after=(k+1)%4, [px,pz]=sides[before];
        const at=(u,d)=>[(i+cx)*S-nz*u-nx*d,(j+cz)*S+nx*u-nz*d];
        const arc=Array.from({length:8},(_,n)=>n*Math.PI/14);
        const land=(a,b)=>dry(i+a[0]+b[0],j+a[1]+b[1]);
        if(open[k] && open[before]) {
          const round=arc.map(a=>d=>at(R-(R-d)*Math.cos(a),R-(R-d)*Math.sin(a)));
          strips.push(round);
          // Outside the arc the square's corner looks like the ground beside it.
          const tone=p=>{
            const u=Math.round((p[0]/S-x0)*3),v=Math.round((p[1]/S-z0)*3);
            const from=(v*(Land.size*3+1)+u)%base;
            same.push([base+position.length/3,from]);
            return C.fromArray(ground.array,from*3);
          };
          const corner=vertex(...lift(at(0,0),.012),tone(at(0,0)));
          const edge=round.map((p,n)=>vertex(...lift(p(0),.012),tone(at(n<4?0:R,n<4?R:0))));
          for(let n=1;n<edge.length;n++) index.push(corner,edge[n-1],edge[n]);
        } else if(!open[k] && !open[before] && land(sides[k],sides[before]))
          strips.push(arc.map(a=>d=>at((Q+d)*Math.sin(a)-Q,(Q+d)*Math.cos(a)-Q)));
        if(open[k]) {
          const end=o=>open[o]?R:land(sides[k],sides[o])?0:Q;
          const from=end(before),to=S-end(after);
          strips.push(Array.from({length:6},(_,n)=>{
            const u=from+(to-from)*n/5;
            return d=>at(u,d);
          }));
        }
      }
      if(strips.length && !frozen) {
        // The blended ground shows through at a bank. Cover it with the same
        // water, sampled where the ground's own corners are. It stops just short of a dry side:
        // on the line itself it would show as a dark thread outside the snow lip.
        const grid=[];
        for(let b=0;b<=3;b++) for(let a=0;a<=3;a++) {
          const x=(i+a/3)*S,z=(j+b/3)*S, inset=(n,low,high)=>!n && open[low]?.05:n===3 && open[high]?-.05:0;
          grid.push(vertex(x+inset(a,3,1),.005,z+inset(b,0,2),C.copy(water).multiplyScalar(.93+.09*hash(Math.round(x*3),Math.round(z*3)))));
        }
        for(let b=0;b<3;b++) for(let a=0;a<3;a++) quad(grid[b*4+a],grid[b*4+a+4],grid[b*4+a+1],grid[b*4+a+5]);
      }
      for(const strip of strips) {
        let last;
        for(const place of strip) {
          const [x,z]=place(0), lip=.3+.12*wave(x,z), rim=lip+.12+.16*wave(z+4,x);
          // The lip bulges out over the ground, so the bank does not follow the grid.
          const out=.05+(frozen?.2:.4)*wave(1.9*z-x,1.6*x);
          const now=[[-out,.018,snow],[0,.016,snow],[lip,.012,shade],[lip,.012,ice],[rim,.012,frozen?glaze:shallow]].map(([d,y,c])=>vertex(...lift(place(d),y),c));
          if(last) for(const n of [0,1,3]) quad(last[n],last[n+1],now[n],now[n+1]);
          last=now;
        }
      }
      const r=hash(i*3,j*5);
      if(!frozen && r>.55) {
        const x=(i+.4+.2*hash(j,i))*S,z=(j+.36+.28*hash(j,i*2))*S,w=.28+.5*hash(i,j*7);
        const [a,b,c,d]=[[-w,0],[0,.045],[0,-.045],[w,0]].map(([u,v])=>vertex(x+u,.016,z+v+.12*u,ripple));
        index.push(a,b,c,b,d,c);
      }
    }
    if(!index.length) return unknown;
    for(const [name,extra] of Object.entries({position,color,normal,uv:Array(position.length/3*2).fill(0)})) {
      const attr=geo.attributes[name];
      geo.setAttribute(name,new T.Float32BufferAttribute([...attr.array,...extra],attr.itemSize));
    }
    geo.setIndex([...geo.index.array,...index]);
    return unknown;
  }
  const lift=([x,z],y)=>[x,y,z];

  // The way is open at once, but what stood there burns stem by stem, from where the fire
  // hit outwards: it catches, its ice drips off and it falls into the meltwater. It is down
  // before a hero can be in it: the nearer one comes, the lower it all is.
  const MELT=2.4, SPREAD=1.2, BURN=.95, STEMS=5;
  let sunk=0,hitX=0;
  const stemX=(pass,s,i)=>(pass.x+1)*CELL+s*(2.35-.21-i*.49);
  function pressed(pass) {
    const near=Math.min(...[game.heroes[0],...game.others||[]].map(h=>
      Math.hypot(Math.max(0,Math.abs(h.x-(pass.x+1)*CELL)-CELL*1.2),Math.max(0,Math.abs(h.z-mid(pass.z))-CELL*.6))));
    return sunk=Math.max(sunk,1-clamp((near-.5)/.9,0,1));
  }
  const smooth=t=>t*t*(3-2*t);
  function show(root,open,burst) {
    const {pass,wet,left}=root.userData, age=open?(pass===struck?elapsed+1e-8:MELT):0;
    root.visible=age<MELT;
    if(!root.visible || !age) return;
    const low=1-pressed(pass), far=Math.abs(hitX-(pass.x+1)*CELL)+2.2;
    if(wet) {
      wet.visible=true;
      wet.material.opacity=.6*Math.min(1,age/1.1)*Math.min(1,(MELT-age)/.9);
    }
    root.children.forEach((wing,w)=>{
      if(wing===wet) return;
      const s=w?1:-1, stems=Array.from({length:STEMS},(_,i)=>{
        const x=stemX(pass,s,i), wait=.04+SPREAD*Math.min(1,Math.abs(x-hitX)/far)*(.9+.1*Math.sin(i*9));
        const burn=clamp((age-wait)/BURN,0,1), up=Math.min(low,1-smooth(clamp((burn-.3)/.7,0,1)));
        // A stem that catches gives a flame, and drops when its ice lets go.
        const said=root.userData.said??={}, k=w*STEMS+i, step=burn>.4?2:burn>0?1:0;
        if(burst && step>(said[k]||0) && burn<.65) {
          if(step===1) burst(x,1.1,mid(pass.z)+.3,4,'#ff9a2e',2);
          else burst(x,.8,mid(pass.z)+.5,4,'#bfe6f7',1);
        }
        said[k]=Math.max(said[k]||0,step);
        left[k]=up;
        return {burn,up,ice:Math.min(low,1-smooth(clamp(burn/.65,0,1)))};
      });
      wing.children.forEach((mesh,part)=>melt(mesh,part,stems));
    });
  }
  // Every stem's corners lie one after another in the shared shape: a burning thicket moves
  // them in a copy of its own, so it costs no drawing more than a whole one.
  function melt(mesh,part,stems) {
    let whole=mesh.userData.whole;
    if(!whole) {
      whole=mesh.userData.whole=mesh.geometry.attributes;
      mesh.geometry=mesh.geometry.clone();
      mesh.userData.own=true;
    }
    const from=whole.position.array, tint=whole.color.array, {position,color}=mesh.geometry.attributes;
    const to=position.array, ink=color.array, count=whole.position.count/STEMS;
    for(let v=0;v<whole.position.count;v++) {
      const i=Math.floor(v/count), {burn,up,ice}=stems[i], n=v*3;
      const cx=.21+i*.49, cy=1.05+.46*Math.sin(i*4+.6);
      if(part) {
        // Snow and icicles draw in to where they hang, and come down with the stem.
        to[n]=cx+(from[n]-cx)*ice;
        to[n+1]=(cy+(from[n+1]-cy)*ice)*up-.2*(1-up);
        to[n+2]=from[n+2]*ice;
        continue;
      }
      to[n]=from[n]+(1-up)*.35*Math.sin(i*5+1);
      to[n+1]=from[n+1]*up-.2*(1-up);
      to[n+2]=from[n+2]*(1+.3*(1-up));
      const glow=Math.sin(Math.PI*Math.min(1,burn/.8)), char=1-.75*clamp(burn*1.4-.4,0,1);
      ink[n]=tint[n]*char+1.5*glow;
      ink[n+1]=tint[n+1]*char+.45*glow;
      ink[n+2]=tint[n+2]*char+.05*glow;
    }
    position.needsUpdate=color.needsUpdate=true;
  }

  let confirmed,tracking,pulse=0,eligible=false;
  const objective=g=>g.area==='maa' && g.chapter===1 && g.q===Q.HIRVI && g.open && g.seek===undefined;
  // A melt nobody saw is over when the player comes back.
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) { struck=null; fresh=false; } });
  function reset() {
    confirmed=struck=tracking=null;
    fresh=false;
    pulse=0;
    eligible=false;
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
      elapsed=sunk=clear=0;
      fresh=!!burn;
      hitX=struck?burn[1]:0;
    }
  }

  // The pieces of trail that come within six metres of an eight-metre square. Making the ground asks
  // thousands of times, and going through every piece each time was half of its work.
  const around=new Map();
  function about(x,z) {
    const u=Math.floor(x/8),v=Math.floor(z/8),key=u+','+v;
    if(!around.has(key)) around.set(key,routes.flat().filter(s=>away(s,8*u+4,8*v+4)<12));
    return around.get(key);
  }
  function away(s,x,z) {
    const t=clamp((x-s.x)*s.dx+(z-s.z)*s.dz,0,s.len);
    return Math.hypot(x-s.x-t*s.dx,z-s.z-t*s.dz);
  }
  // The margin and the radius together are at most six metres.
  function bare(x,z,radius,margin=1.2) {
    if(about(x,z).some(s=>away(s,x,z)<=margin+radius)) return false;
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
    if(elapsed>=MELT || sunk>=1) clear+=dt;
    const playing=mode==='play' && !document.hidden && $('network').hidden && !g.down &&
      $('ai-pelit-back')?.ariaExpanded!=='true' && !WorldLink.waiting;
    const inspecting=!$('lesson').hidden || !$('treasure').hidden;
    const aimed=playing && !inspecting && !g.open && WorldLink.brush();
    pulse=aimed?(eligible?Math.max(0,pulse-dt):.72):0;
    eligible=aimed;
    if(!objective(g) || !confirmed?.open || confirmed.game!==g || g.down ||
       g.foes.some(f=>f.kind==='hirvi' && f.awake)) {
      tracking=null;
      // No arrow points into the fire: it waits for the way through.
      return struck && confirmed?.open?Math.min(1,clear/.3):1;
    }
    if(struck && clear<.3) return clear/.3;
    const danger=warningActive() || Satchel.danger(h) || h.path.danger!==false;
    const paused=!playing || inspecting || danger;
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
  return {routes,prints,art,show,tread,opened,shore,crust,bare,accept,reset,frame,guide,objective,
    // The way is on its way open: what comes next waits for "Risukko suli!".
    get opening(){return fresh;},get pulse(){return pulse;},get elapsed(){return elapsed;}};
})();
