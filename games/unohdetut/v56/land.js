'use strict';
// Coordinates on the old maps remain the durable addresses of fires and rests.
// Outdoors the actors, projectiles, terrain and camera all use metres from Hiljala.
const Land=(()=>{
  // Stable ids are stored with the hero. All positions are outdoor cells.
  const sites=[
    {id:'oak',kind:'stranger',x:-8,z:-8,text:'Aava: Lue lännen riimu minulle.'},
    {id:'verse',kind:'rune',x:-17,z:-18,text:'Riimu: Ensin katosi äidin ääni.'},
    {id:'cache',kind:'loot',x:-6,z:-25,text:'Kätköstä kaksi juomaa!',potions:2},
    {id:'ash',kind:'camp',x:23,z:-10,text:'Savuleiri! Varo väijytystä.',enemies:['susi','susi']},
    {id:'tower',kind:'rare',x:28,z:-23,text:'Raunion jättikanto herää!',enemies:['kanto']},
    {id:'ice',kind:'light',x:58,z:-18,text:'Jäävalo kätki juoman!',potions:1},
    {id:'elkTrail',kind:'rune',x:-14,z:-49,text:'Hirven jäljissä kasvaa sammalta.'},
    {id:'fir',kind:'loot',x:-10,z:-56,text:'Kuusen oksalla riippuu kinnas.'},
    {id:'drum',kind:'light',x:18,z:-61,text:'Rummun kumina tuntuu maassa.'},
    {id:'coal',kind:'rune',x:25,z:-56,text:'Hiiltä hangella. Kenen ahjosta?'},
    {id:'flint',kind:'loot',x:28,z:-42,text:'Tuluskivi on vielä lämmin.'},
    {id:'ridge',kind:'rune',x:-16,z:-26,text:'Joku kirjoitti nimesi kallioon.'},
    {id:'net',kind:'rune',x:39,z:-30,text:'Verkon painoihin on kaiverrettu nimi.'},
    {id:'float',kind:'loot',x:42,z:-32,text:'Kohojen alla on rohto.',potions:1},
    {id:'hook',kind:'rune',x:39,z:-12,text:'Ruosteinen koukku. Siinä on vieläkin suomu.'},
    {id:'mast',kind:'camp',x:64,z:-26,text:'Hylyn masto narisee.',enemies:['rapu','usva']},
    {id:'bell',kind:'rare',x:59,z:-30,text:'Kello kumahtaa jään alla!',enemies:['uppo']},
    {id:'skate',kind:'light',x:61,z:-20,text:'Luistinten jäljet loppuvat tähän.'},
    {id:'line',kind:'rune',x:54,z:-28,text:'Siima johtaa pohjoiseen.'},
    {id:'pole',kind:'loot',x:57,z:-34,text:'Jään alta pilkistää sauva.'},
    {id:'songIce',kind:'light',x:45,z:-29,text:'Jää laulaa matalalta.'},
    {id:'oar',kind:'rune',x:54,z:-16,text:'Airoon on veistetty pääskynen.'},
    {id:'bow',kind:'loot',x:41,z:-26,text:'Veneen keulassa on lyhty.'},
    {id:'sail',kind:'light',x:48,z:-27,text:'Valkoinen purje häviää lumeen.'},
    {id:'shoal',kind:'pack',x:61,z:-20,text:'Rapuja nousee avannosta!',enemies:['rapu','rapu']},
    {id:'hunt',kind:'pack',x:16,z:-8,text:'Susilauma hyökkää!',enemies:['susi','susi']}
  ];
  const size=12, origins={}, index=new Map();
  function register(n,entry) {
    Chapters.atlas.set(n,entry);
    if(entry.sites) sites.push(...entry.sites);
    for(const [local,[x,z,w,h]] of Object.entries(entry.land)) {
      const area=Chapters.id(n,local);
      origins[area]=[x,z];
      if(n<=2) continue; // The founding regions also own the connecting ribbons below.
      if(!(w>0 && h>0)) throw Error('Missing land bounds');
      for(let i=Math.floor(x/size);i<=Math.floor((x+w-1)/size);i++)
        for(let j=Math.floor(z/size);j<=Math.floor((z+h-1)/size);j++) {
          const key=i+':'+j;
          if(!index.has(key)) index.set(key,[]);
          index.get(key).push({x,z,w,h,n,area});
        }
    }
  }
  for(const [n,c] of Chapters.atlas) register(n,c);
  const outside=id=>Object.hasOwn(origins,id);
  const point=({area,x,z})=>({x:x+origins[area][0]*CELL,z:z+origins[area][1]*CELL});
  function region(x,z) {
    const plot=index.get(block(x,z))?.find(p=>x>=p.x && z>=p.z && x<p.x+p.w && z<p.z+p.h);
    if(plot) return plot.area;
    if(x>=36) return z<-35?'2:selka':'2:saari';
    return z<-33?'korpi':z<0 || x>19 || x<0?'metsa':'kyla';
  }
  const chapter=id=>id.includes(':')?Number(id.split(':')[0]):1;
  function needed(key) {
    const list=new Set([1]);
    if(Number(key.split(':')[0])>=3) list.add(2);
    for(const p of index.get(key)||[]) list.add(p.n);
    return list;
  }
  const here=g=>g.area==='maa'?region(Math.floor(g.heroes[0].x/CELL),Math.floor(g.heroes[0].z/CELL)):g.area;
  const block=(x,z)=>Math.floor(x/size)+':'+Math.floor(z/size);
  const around=(h,r=1)=>{
    const x=Math.floor(h.x/CELL/size),z=Math.floor(h.z/CELL/size),keys=[];
    for(let i=-r;i<=r;i++) for(let j=-r;j<=r;j++) keys.push((x+i)+':'+(z+j));
    return keys;
  };
  // Paint winding ribbons between waypoints, leaving the story clearings intact.
  const paths=[
    ['.',3, 8,2, 8,-3, -4,-6, -12,-14, -9,-22, 3,-24, 8,-29],
    [',',1, 8,1, 8,-3, -4,-6, -12,-14, -9,-22, 3,-24, 8,-29],
    ['.',3, 11,-4, 20,-7, 24,-15, 16,-23, 9,-26],
    [',',1, 11,-4, 20,-7, 24,-15, 16,-23, 9,-26],
    ['.',3, 16,13, 24,10, 32,2, 29,-7, 24,-15],
    [',',1, 16,13, 24,10, 32,2, 29,-7, 24,-15],
    ['=',1.7, -13,-13, -19,-19, -16,-26, -6,-29, 8,-28, 17,-29, 27,-24, 31,-15, 29,-7],
    ['.',2, 9,-39, -5,-42, -14,-49, -10,-56, 4,-62],
    [',',1, 9,-39, -5,-42, -14,-49, -10,-56, 4,-62],
    ['.',3, 10,-44, 21,-48, 25,-56, 18,-61, 11,-62],
    [',',1, 10,-44, 21,-48, 25,-56, 18,-61, 11,-62],
    ['.',2, 19,-45, 28,-42, 30,-34, 27,-24],
    ['.',2, 29,-7, 35,-10, 41,-13, 49,-17],
    ['=',1, 29,-7, 35,-10, 41,-13, 49,-17],
    ['=',1, 28,-23, 35,-24, 41,-26, 47,-23],
    ['.',2, 46,-20, 54,-16, 61,-20, 64,-26, 59,-30, 52,-26],
    ['.',2, 43,-25, 39,-30, 42,-32, 47,-27],
    ['=',1, 54,-28, 57,-35, 54,-40, 49,-43],
    ['.',2, 50,-45, 58,-46, 62,-52, 55,-57, 48,-53],
  ];
  paths.push(['=',.8,48,-53,47,-56,47,-57],['=',.8,55,-56,55,-57]);
  const marks=new Map();
  function mark(x,z,c) {
    const key=block(x,z);
    if(!marks.has(key)) marks.set(key,new Map());
    marks.get(key).set(x+','+z,c);
  }
  for(const [letter,r,...v] of paths) for(let i=2;i<v.length;i+=2) {
    const dx=v[i]-v[i-2],dz=v[i+1]-v[i-1],len=Math.ceil(Math.hypot(dx,dz)*2);
    for(let j=0;j<=len;j++) {
      const x=v[i-2]+dx*j/len,z=v[i-1]+dz*j/len;
      for(let a=Math.ceil(x-r);a<=x+r;a++) for(let b=Math.ceil(z-r);b<=z+r;b++)
        if(Math.hypot(a-x,b-z)<=r) mark(a,b,letter);
    }
  }
  const ribbon=(x,z)=>marks.get(block(x,z))?.has(x+','+z) || false;
  for(const [x,z,c] of [[-10,-12,'w'],[-11,-20,'s'],[22,-12,'w'],[21,-18,'k'],
    [30,-18,'s'],[16,-61,'w'],[18,-62,'w'],[-11,-48,'k'],[22,-51,'s'],[59,-20,'r'],[61,-28,'a'],[58,-47,'u']]) mark(x,z,c);
  // A rocky gorge borders the river. Leave only the two-cell thicket pass
  // and a second pass on the eastern ridge. Both melt for the same hero.
  for(let x=-21;x<=33;x++) {
    for(let z=-35;z<=-33;z++) mark(x,z,'o');
  }
  const passes=[8,29].map(x=>({x,z:-33}));
  const brush=passes.flatMap(({x,z})=>[[x,z],[x+1,z]]);
  for(const [x,row] of brush) for(let z=row-3;z<=row+2;z++) mark(x,z,z===row?'X':',');
  for(let z=-26;z<-17;z++) for(const x of [-21,-20,-14]) mark(x,z,'o');
  // Break the long straight charge down the centre of the bog.
  mark(8,-59,'#');
  // Plant after the ribbons, in outdoor coordinates. Retain the old floor
  // under each new tree for checking saves made before this pass.
  const groves=[
    [6,-1],[7,-2],[10,-1],[10,-2],[11,-2],
    [6,-5],[7,-6],[6,-6],[7,-7],[10,-5],[11,-5],[12,-6],
    [9,-11],[10,-11],[9,-12],[12,-12],
    [1,-13],[1,-17],[6,-18],[6,-19],[10,-16],[11,-18],[12,-18],
    [2,-21],[3,-22],[2,-22],[6,-24],[7,-24],[6,-23],
    [10,-24],[11,-24],[10,-23],[13,-21],[14,-21],[15,-24],
    [-2,-8],[-1,-8],[1,-7],[2,-7],[3,-3],[4,-3],[0,-4],
    [13,-4],[14,-4],[15,-5],[18,-9],[19,-9],[18,-5],[19,-5]
  ];
  const floor=new Map();
  for(const [x,z] of groves) {
    const old=marks.get(block(x,z))?.get(x+','+z) ?? AREAS.metsa.map[z-origins.metsa[1]]?.[x-origins.metsa[0]];
    if(old!=='.' && old!==',') throw Error('Occupied spruce site');
    floor.set(x+','+z,old);
    mark(x,z,'#');
  }
  function planted(x,z) {
    return floor.has(x+','+z);
  }
  function restore(g) {
    if(g.rest.area!=='metsa') return true;
    const {x,z}=point(g.rest), r=HERO.r, [u,v]=origins.metsa;
    const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);
    if(!groves.some(([a,b])=>Math.hypot(x-clamp(x,a*CELL,(a+1)*CELL),
                                         z-clamp(z,b*CELL,(b+1)*CELL))<r)) return true;
    const world={...g,area:'maa',client:7};
    if(fits(world,x,z,r)) return true;
    if(!fits({...world,prior:true},x,z,r)) return false;
    // Project on the exposed edges and rounded corners of the union.
    // Test in both coordinate systems, after the metres round-trip.
    let best, distance=Infinity;
    function offer(a,b) {
      const rest={area:'metsa',x:a-u*CELL,z:b-v*CELL};
      const pt=point(rest),d=Math.hypot(pt.x-x,pt.z-z);
      if(d>=distance || region(Math.floor(a/CELL),Math.floor(b/CELL))!=='metsa' ||
         !fits(world,pt.x,pt.z,r) || !fits({area:'metsa'},rest.x,rest.z,r)) return;
      best=rest; distance=d;
    }
    const pad=r+.00001;
    for(let i=cx-3;i<=cx+3;i++) for(let j=cz-3;j<=cz+3;j++) {
      const a=i*CELL,b=j*CELL,dx=x-a,dz=z-b,len=Math.hypot(dx,dz);
      if(len) offer(a+dx*pad/len,b+dz*pad/len);
      for(const sign of [-1,1]) {
        offer(a+sign*pad,z);
        offer(x,b+sign*pad);
        offer(a+sign*pad,b+pad);
        offer(a+sign*pad,b-pad);
      }
    }
    if(!best) return false;
    g.rest=best;
    return true;
  }
  const cache=new Map();
  function make(key) {
    const [i,j]=key.split(':').map(Number),x0=i*size,z0=j*size;
    const rows=[],spawns=[],patch=marks.get(key);
    for(let z=z0;z<z0+size;z++) {
      let row='';
      for(let x=x0;x<x0+size;x++) {
        const id=region(x,z),[u,v]=origins[id],a=AREAS[id];
        const raw=a?.map[z-v]?.[x-u];
        const edit=patch?.get(x+','+z);
        let c=raw || (x>=34 || x>=22 && z>=-5 || x<0 && z<-37?'~':'#');
        if(c==='G' && id!=='2:saari' && id!=='2:selka') c=',';
        if(edit && chapter(id)<=2 && '#~.,oX'.includes(c)) c=edit;
        if(!a) c='?';
        if((x===36 || z===-36 && x>=36) && '.,='.includes(c)) c=x===36?'L':'K';
        const kind=(a?.chapter?Chapters.get(a.chapter).letters:LETTER)?.[c];
        if(kind) spawns.push({kind,x:mid(x),z:mid(z),chapter:a.chapter||1});
        row+=c;
      }
      rows.push(row);
    }
    for(const s of sites) if(s.kind!=='pack' && block(s.x,s.z)===key)
      s.enemies?.forEach((kind,i)=>spawns.push({kind,x:mid(s.x+i),z:mid(s.z),chapter:chapter(region(s.x,s.z))}));
    return {key,x0,z0,rows,spawns,missing:rows.some(r=>r.includes('?'))};
  }
  function get(key) {
    if(cache.get(key)?.missing && [...needed(key)].every(n=>Chapters.loaded.has(n))) cache.delete(key);
    if(!cache.has(key)) cache.set(key,make(key));
    return cache.get(key);
  }
  function tile(x,z) {
    const b=get(block(x,z));
    return b.rows[z-b.z0][x-b.x0];
  }
  // The elk's charge looks further than the blocks being drawn. The phone keeps
  // a few spare ones, or every picture would build the same blocks again.
  function trim(keys,spare=0) {
    const old=[...cache.keys()].filter(k=>!keys.has(k));
    for(const k of old.slice(0,Math.max(0,old.length-spare))) cache.delete(k);
  }
  const markers=new Map();
  function cells(c) {
    const key=c+!!AREAS['2:saari'];
    if(markers.has(key)) return markers.get(key);
    if(c==='X') return brush;
    const out=[];
    for(const id of Object.keys(AREAS)) if(outside(id) && chapter(id)<=2) {
      const [u,v]=origins[id];
      for(const [x,z] of cellsOf(id,c)) out.push([x+u,z+v,id,x,z]);
    }
    markers.set(key,out);
    return out;
  }
  function local(g,x,z) {
    const area=region(x,z),[u,v]=origins[area];
    return restAt({...g,area},x-u,z-v);
  }
  function fires(g,h) {
    const out=cells('F');
    const id=here(g);
    if(chapter(id)<=2) return out;
    const [u,v]=origins[id];
    return cellsOf(id,'F').map(([x,z])=>[x+u,z+v,id,x,z]);
  }
  function enterWorld(g) {
    if(!outside(g.area)) return;
    const h=g.heroes[0];
    Object.assign(h,point({area:g.area,x:h.x,z:h.z}));
    g.area='maa';
    g.foes=[];
  }
  // A shared creature and its projectiles stay on the side where it spawned.
  function boundary(x,z) {
    const id=region(Math.floor(x/CELL),Math.floor(z/CELL));
    return chapter(id)<3 ? 0 : id==='3:maki' || id==='4:laituri' || id==='5:mylly' || Chapters.halls.includes(id)?id:chapter(id);
  }
  function entry(n) {
    const [x,z]=Chapters.atlas.get(n).entry;
    return {x:mid(x),z:mid(z)};
  }
  function crossing(g,x,z) {
    const n=g.chapter+1;
    if(!g.client || !g.first || !g.sampo || n>(g.through||5) || !Chapters.atlas.get(n)?.entry ||
       g.q!==Chapters.get(g.chapter)?.last) return false;
    const edge=entry(n);
    return mid(z)===edge.z && (mid(x)===edge.x || mid(x)===edge.x+CELL);
  }
  // The southernmost forest wolf shares the village gate with unarmed heroes.
  const [wolfX,wolfZ]=cellsOf('metsa','w').at(-1);
  const gateWolf=f=>f.kind==='susi' && f.x0===mid(wolfX+origins.metsa[0]) && f.z0===mid(wolfZ+origins.metsa[1]);
  function blocked(g,c,x,z) {
    if(g.prior && planted(x,z)) c=floor.get(x+','+z);
    if(g.gateWolf && region(x,z)==='kyla') return true;
    if(g.boundary!==undefined && boundary(mid(x),mid(z))!==g.boundary) return true;
    if(c==='?' || g.ground && !g.ground.has(block(x,z))) return true;
    if(index.has(block(x,z)) && !Chapters.unlocked(g,region(x,z)) && (g.client || g.session) && !crossing(g,x,z)) return true;
    if(c==='L') return !(g.chapter>=2);
    if(c==='K') return !(g.chapter>2 || g.chapter===2 && g.q>=2);
    if(!g.sword && g.heroes?.length===1 && g.client && region(x,z)!=='kyla') return true;
    return c==='X'?!g.open:SOLID.includes(c);
  }
  function permits(g,o) {
    if(g?.area!=='maa') return true;
    const id=region(Math.floor(o.x/CELL),Math.floor(o.z/CELL));
    if(o.kind==='velka' && !Chapters.get(4).canFace(g)) return false;
    if((o.kind==='ahneus' || o.kind==='salpa' || o.kind==='nielu') && (g.origin ?? here(g))!==id) return false;
    if(chapter(id)>2) return Chapters.unlocked(g,id);
    if(id==='kyla') return true;
    if(!g.sword) return false;
    if(id==='korpi') return g.open;
    if(id==='2:saari') return g.chapter>=2;
    if(id==='2:selka') return g.chapter>2 || g.chapter===2 && g.q>=2;
    return id==='metsa';
  }
  // The destination may be behind a wood or across the bay. Cache the
  // walking directions until a quest, an obstacle or the target changes.
  let routeKey,steps,queue,cursor;
  function guide(g,goal) {
    if(!goal || g.area!=='maa') return goal;
    const h=g.heroes[0],x=Math.floor(h.x/CELL),z=Math.floor(h.z/CELL);
    if(goal.direct && (here(g)==="11:selka" || here(g)==="13:lehto")) return goal;
    // Route to the near bank while the middle chapter is still unloaded.
    if(g.chapter>=4 && !Chapters.loaded.has(3)) {
      const from=chapter(region(x,z)),to=chapter(region(Math.floor(goal.x/CELL),Math.floor(goal.z/CELL)));
      if(from<=2 && to>=4) goal={x:mid(47),z:mid(-56)};
      if(from>=4 && to<=2) goal={x:mid(51),z:mid(-107)};
    }
    if(g.chapter>=5 && !Chapters.loaded.has(4)) {
      const from=chapter(region(x,z)),to=chapter(region(Math.floor(goal.x/CELL),Math.floor(goal.z/CELL)));
      if(from<=3 && to>=5) goal={x:mid(52),z:mid(-106)};
      // A route to older errands may already point at the far bank in Tuonela.
      if(from>=5 && to<=4) goal=entry(5);
    }
    // Stop guidance at the nearest unloaded stretch of the island chain.
    for(let n=5;n<g.chapter;n++) if(!Chapters.loaded.has(n)) {
      const from=chapter(region(x,z)),to=chapter(region(Math.floor(goal.x/CELL),Math.floor(goal.z/CELL)));
      if(from<n && to>n) goal={...entry(n),z:entry(n).z+CELL};
      if(from>n && to<=n) goal=entry(n+1);
    }
    const tx=Math.floor(goal.x/CELL),tz=Math.floor(goal.z/CELL);
    const forest=here(g)==='metsa';
    if(Math.hypot(tx-x,tz-z)<3) {
      if(!forest || tx===x && tz===z) return goal;
      // The thicket is itself solid. Show its marker once a straight
      // approach reaches casting distance without crossing another obstacle.
      const dx=goal.x-h.x,dz=goal.z-h.z,d=Math.hypot(dx,dz);
      const stop=tile(tx,tz)==='X'?2:0, view={...g,ground:null};
      let clear=true;
      for(let s=0;s<d-stop;s+=.25) {
        const t=Math.min(s+.25,d-stop)/d;
        if(!fits(view,h.x+dx*t,h.z+dz*t,HERO.r+.03)) { clear=false; break; }
      }
      if(clear) return goal;
    }
    const tag=[g.chapter,g.q,g.open,g.sword,g.through,tx,tz,...Chapters.loaded.keys()].join();
    if(tag!==routeKey) {
      routeKey=tag;
      queue=[[tx,tz]];
      cursor=0;
      steps=new Map([[tx+','+tz,null]]);
    }
    // A distant goal used to flood up to 4096 tiles in a single frame,
    // even for a hero standing just three tiles away. Extend only as needed.
    const cell=x+','+z;
    if(!steps.has(cell) && cursor<queue.length && cursor<4096) {
      const view={...g,ground:null},end=g.chapter>=10?Math.min(cursor+160,4096):4096;
      while(cursor<queue.length && cursor<end && !steps.has(cell)) {
        const [u,v]=queue[cursor++];
        for(const [a,b] of [[u-1,v],[u+1,v],[u,v-1],[u,v+1]]) {
          const key=a+','+b;
          if(steps.has(key)) continue;
          const c=tile(a,b);
          if(c==='G' || blocked(view,c,a,b)) continue;
          steps.set(key,queue[cursor-1]);
          queue.push([a,b]);
        }
      }
      trim(new Set(around(h)),16);
    }
    const next=steps.get(cell);
    if(!next) return forest ? null : goal;
    // Aim beyond grid turns on open ground. Work back from the farthest
    // step so the arrow still follows narrow bends around trees and water.
    const ahead=[next];
    for(let i=0;i<5;i++) {
      const p=steps.get(ahead[i].join(','));
      if(!p) break;
      ahead.push(p);
    }
    const view=g.ground?{...g,ground:null}:g;
    for(let i=ahead.length-1;i>=0;i--) {
      const [a,b]=ahead[i],dx=mid(a)-h.x,dz=mid(b)-h.z;
      // Cover the corner between samples (0.45² > HERO.r² + 0.15²).
      const n=Math.ceil(Math.hypot(dx,dz)/0.3);
      let j=1;
      for(;j<=n;j++) {
        const u=h.x+dx*j/n,v=h.z+dz*j/n;
        if(!fits(view,u,v,HERO.r+0.03) || tile(Math.floor(u/CELL),Math.floor(v/CELL))==='G') break;
      }
      if(j>n) return {x:mid(a),z:mid(b)};
    }
    return {x:mid(x),z:mid(z)};
  }
  function target(g) {
    const h=g.heroes[0];
    if(g.chapter>9 && g.thread!==undefined && here(g).startsWith('9:') && Chapters.get(9)?.next(g,g.thread))
      return Chapters.get(9).target(g);
    if(g.chapter>2) return Chapters.get(g.chapter)?.target?.(g);
    if(g.chapter===2) {
      if(g.q===3) return null;
      if(g.q===2) return g.foes.find(f=>f.kind==='turso') || {x:mid(48),z:mid(-52)};
      return {x:mid(48),z:mid(-31)};
    }
    if(g.q===Q.RISUT) return {x:mid(passes[h.x>20*CELL?1:0].x),z:mid(passes[0].z)};
    if(g.q===Q.HIRVI) return g.foes.find(f=>f.kind==='hirvi') || {x:mid(8),z:mid(-65)};
    return null;
  }
  Object.defineProperty(AREAS,'maa',{value:{name:'Pohjan polut',theme:'kyla',map:[]}});
  return {passes,groves,planted,restore,gateWolf,entry,crossing,boundary,sites,paths,ribbon,size,register,fires,chapter,needed,origins,outside,point,region,here,around,block,get,tile,trim,cells,local,enterWorld,blocked,permits,guide,target,cache};
})();
if(typeof window==='undefined') globalThis.Land=Land;
