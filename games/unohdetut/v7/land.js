'use strict';
// Coordinates on the old maps remain the durable addresses of fires and rests.
// Outdoors the actors, projectiles, terrain and camera all use metres from Hiljala.
const Land=(()=>{
  const size=12, origins={kyla:[0,0],metsa:[-2,-35],korpi:[-3,-69],
    '2:saari':[42,-31],'2:selka':[42,-56]};
  const outside=id=>Object.hasOwn(origins,id);
  const point=({area,x,z})=>({x:x+origins[area][0]*CELL,z:z+origins[area][1]*CELL});
  const region=(x,z)=>x>=36 ? z<-35?'2:selka':'2:saari':
    z<-33?'korpi':z<0 || x>19 || x<0?'metsa':'kyla';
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
  for(const [x,z,c] of [[-10,-12,'w'],[-11,-20,'s'],[22,-12,'w'],[21,-18,'k'],
    [30,-18,'s'],[-11,-48,'k'],[22,-51,'s'],[59,-20,'r'],[61,-28,'a'],[58,-47,'u']]) mark(x,z,c);
  // A rocky gorge borders the river. Leave only the two-cell thicket pass
  // and a second pass on the eastern ridge. Both melt for the same hero.
  for(let x=-21;x<=33;x++) {
    for(let z=-35;z<=-33;z++) mark(x,z,'o');
  }
  for(const x of [8,9,29,30]) for(let z=-36;z<=-31;z++) mark(x,z,z===-33?'X':',');
  for(let z=-26;z<-17;z++) for(const x of [-21,-20,-14]) mark(x,z,'o');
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
        if(edit && '#~.,oX'.includes(c)) c=edit;
        if(x>=36 && !a) c='?';
        if((x===36 || z===-36 && x>=36) && '.,='.includes(c)) c=x===36?'L':'K';
        const kind=(a?.chapter?Chapters.get(a.chapter).letters:LETTER)?.[c];
        if(kind) spawns.push({kind,x:mid(x),z:mid(z),chapter:a.chapter||1});
        row+=c;
      }
      rows.push(row);
    }
    return {key,x0,z0,rows,spawns,missing:rows.some(r=>r.includes('?'))};
  }
  function get(key) {
    if(cache.get(key)?.missing && AREAS['2:saari']) cache.delete(key);
    if(!cache.has(key)) cache.set(key,make(key));
    return cache.get(key);
  }
  function tile(x,z) {
    const b=get(block(x,z));
    return b.rows[z-b.z0][x-b.x0];
  }
  function trim(keys) {
    for(const k of cache.keys()) if(!keys.has(k)) cache.delete(k);
  }
  const markers=new Map();
  function cells(c) {
    const key=c+!!AREAS['2:saari'];
    if(markers.has(key)) return markers.get(key);
    if(c==='X') return [[8,-33],[9,-33],[29,-33],[30,-33]];
    const out=[];
    for(const [id,[u,v]] of Object.entries(origins)) if(AREAS[id])
      for(const [x,z] of cellsOf(id,c)) out.push([x+u,z+v,id,x,z]);
    markers.set(key,out);
    return out;
  }
  function local(g,x,z) {
    const area=region(x,z),[u,v]=origins[area];
    return restAt({...g,area},x-u,z-v);
  }
  function enterWorld(g) {
    if(!outside(g.area)) return;
    const h=g.heroes[0];
    Object.assign(h,point({area:g.area,x:h.x,z:h.z}));
    g.area='maa';
    g.foes=[];
  }
  function blocked(g,c,x,z) {
    if(c==='?') return true;
    if(c==='L') return !(g.chapter>=2);
    if(c==='K') return !(g.chapter>2 || g.chapter===2 && g.q>=2);
    if(!g.sword && g.heroes?.length===1 && g.client && region(x,z)!=='kyla') return true;
    return c==='X'?!g.open:SOLID.includes(c);
  }
  function target(g) {
    const h=g.heroes[0];
    if(g.chapter>=2) {
      if(g.q===3) return null;
      if(g.q===2) return g.foes.find(f=>f.kind==='turso') || {x:mid(48),z:mid(-52)};
      return {x:mid(48),z:mid(-31)};
    }
    if(g.q===Q.RISUT) return {x:mid(h.x>20*CELL?29:8),z:mid(-33)};
    if(g.q===Q.HIRVI) return g.foes.find(f=>f.kind==='hirvi') || {x:mid(8),z:mid(-65)};
    return null;
  }
  Object.defineProperty(AREAS,'maa',{value:{name:'Pohjan polut',theme:'kyla',map:[]}});
  return {size,origins,outside,point,region,here,around,block,get,tile,trim,cells,local,enterWorld,blocked,target,cache};
})();
if(typeof window==='undefined') globalThis.Land=Land;
