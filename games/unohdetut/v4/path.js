'use strict';
// Permanent choices live only in the private reward row. The phone receives a copy.
const Saga = (() => {
  const roles = ['Kulkija','Taistelija','Jousiampuja','Tietäjä'];
  const trees = [
    [],
    ['Terä','Kaari','Sisu'],
    ['Kärki','Kantama','Väistö'],
    ['Riimu','Kipinät','Loitsu']
  ];
  const effects = [
    [],
    ['+3 iskuun','+0,4 m iskuun','−2 saaduista osumista'],
    ['+3 nuoleen','+1 m lentoon','10 % nopeampi palautus'],
    ['+3 riimuun','+0,3 m räjähdykseen','+8 tulen sanaan']
  ];
  const fresh = () => ({role:0,stats:[0,0,0],skills:[0,0,0],quests:Array(300).fill(0),
    potions:0,items:[0,0],weapon:0,coat:0,fires:'00'.repeat(100)});
  const left = (h,key) => h.lvl-1-h.path[key].reduce((a,b)=>a+b,0);
  function derive(h) {
    const b=h.path;
    h.damage=dmgAt(h.lvl)+2*b.stats[0]+3*b.skills[0]+b.weapon;
    h.maxHp=hpAt(h.lvl)+12*b.stats[1]+5*b.coat;
    h.hp=Math.min(h.hp,h.maxHp);
  }
  function loot(h,kind,area,chapter) {
    const b=h.path;
    b.potions++;
    const slot=KIND[kind].coat || ['susi','kanto'].includes(kind)?1:0;
    b.items[slot]=Math.max(b.items[slot],Math.max(h.lvl,chapter)+(KIND[kind].boss?4:0)+chapter-1);
    if (area==='metsa' || chapter>1) tasks(chapter).forEach(({enemy,index:i})=>{
      if (kind===enemy && [1,2].includes(b.quests[i])) b.quests[i]++;
    });
  }
  function restore(path) {
    const b=structuredClone(path);
    while(b.quests.length<300) b.quests.push(0);
    return b;
  }
  function tasks(n) {
    return (Chapters.get(n).errands||[]).map((e,i)=>({...e,index:(n-1)*3+i,slot:e.slot??i}));
  }
  function camp(g,h) {
    const [x,z]=cellsOf(g.area,'F').find(([x,z])=>Math.hypot(mid(x)-h.x,mid(z)-h.z)<=2.4)||[];
    return x===undefined ? null : g.area+'/'+x+'/'+z;
  }
  // One byte per chapter, in map order. Keep chapter fire slots stable.
  const routes=new Map();
  function fires(n) {
    if(!routes.has(n)) {
      const chapter=Chapters.get(n);
      if(!chapter) return [];
      const list=[];
      for(const local of Object.keys(chapter.areas)) {
        const area=Chapters.id(n,local);
        if((AREAS[area]?.chapter||1)!==n) continue;
        for(const [x,z] of cellsOf(area,'F')) list.push(area+'/'+x+'/'+z);
      }
      if(list.length>8) throw Error('Assign another fire byte for this chapter');
      routes.set(n,list);
    }
    return routes.get(n);
  }
  function visit(b,id,discover=false) {
    const n=Chapters.area(id.split('/')[0])?.chapter||1;
    const i=fires(n).indexOf(id);
    if(i<0) return false;
    const offset=(n-1)*2;
    const mask=parseInt(b.fires.slice(offset,offset+2),16)||0;
    if(discover) {
      const field=(mask | (1<<i)).toString(16).padStart(2,'0');
      b.fires=b.fires.padEnd(offset,'0').slice(0,offset)+field+b.fires.slice(offset+2);
    }
    return !!(mask & (1<<i));
  }
  function act(g,h,a) {
    const b=h.path;
    if (typeof a!=='string') return false;
    const i=Number(a.startsWith('quest')?a.slice(5):a.slice(-1));
    if (/^role[123]$/.test(a) && !b.role && h.lvl>=2) b.role=i;
    else if (/^stat[012]$/.test(a) && left(h,'stats')>0) b.stats[i]++;
    else if (/^skill[012]$/.test(a) && b.role && left(h,'skills')>0 && (!i || b.skills[0])) b.skills[i]++;
    else if (a==='reset' && camp(g,h) && (b.role || b.stats.some(Boolean))) {
      b.role=0;
      b.skills.fill(0);
      b.stats.fill(0);
    } else if (a==='drink' && b.potions && h.hp<h.maxHp) {
      b.potions--;
      h.hp=Math.min(h.maxHp,h.hp+Math.ceil(h.maxHp*.4));
      g.fx.push(['heal',h.x,h.z]);
    } else if (/^wear[01]$/.test(a) && b.items[i]) {
      const field=i?'coat':'weapon';
      b[field]=b[field]===b.items[i]?0:b.items[i];
    } else if (/^quest[0-9]{1,3}$/.test(a) && [0,3].includes(b.quests[i])) {
      const n=AREAS[g.area].chapter||1;
      const task=tasks(n).find(e=>e.index===i);
      if(!task || n===1 && g.area!=='kyla') return false;
      const slot=task.slot;
      if (++b.quests[i]===4) b.items[slot]=Math.max(h.lvl+3*n,b.items[slot]+1);
    } else if (a.startsWith('travel:') && camp(g,h)) {
      const dest=a.slice(7);
      if (!visit(b,dest) || dest===camp(g,h)) return false;
      const [area,x,z]=dest.split('/');
      if (!Chapters.unlocked(g,area)) return false;
      if (area!=='kyla' && !g.sword || area==='korpi' && !g.open) return false;
      g.rest=restAt({...g,area},+x,+z);
      enter(g,area,g.rest);
      g.fx.push(['area']);
    } else return false;
    derive(h);
    return true;
  }
  function valid(b,lvl) {
    const count=x=>Number.isSafeInteger(x) && x>=0;
    const ranks=(v,n)=>Array.isArray(v) && v.length===n && v.every(count);
    return b && count(b.role) && b.role<=3 && (!b.role || lvl>=2) &&
      ranks(b.stats,3) && ranks(b.skills,3) && left({lvl,path:b},'stats')>=0 &&
      left({lvl,path:b},'skills')>=0 && (!b.skills.some(Boolean) || b.role && b.skills[0]) &&
      ranks(b.items,2) && count(b.weapon) && b.weapon<=b.items[0] && count(b.coat) && b.coat<=b.items[1] &&
      count(b.potions) && (ranks(b.quests,2)||ranks(b.quests,300)) && b.quests.every(x=>x<=4) &&
      typeof b.fires==='string' && /^(?:[0-9a-f]{2}){100,}$/.test(b.fires);
  }
  return {restore,tasks,fires,visit,fresh,valid,left,derive,loot,camp,act,roles,trees,effects,errands:ERRANDS};
})();
if (typeof window==='undefined') globalThis.Saga=Saga;
