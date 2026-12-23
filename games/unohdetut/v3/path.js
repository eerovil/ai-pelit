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
  const fresh = () => ({role:0,stats:[0,0,0],skills:[0,0,0],quests:[0,0],
    potions:0,items:[0,0],weapon:0,coat:0,fires:[]});
  const left = (h,key) => h.lvl-1-h.path[key].reduce((a,b)=>a+b,0);
  function derive(h) {
    const b=h.path;
    h.damage=dmgAt(h.lvl)+2*b.stats[0]+3*b.skills[0]+b.weapon;
    h.maxHp=hpAt(h.lvl)+12*b.stats[1]+5*b.coat;
    h.hp=Math.min(h.hp,h.maxHp);
  }
  function loot(h,kind,area) {
    const b=h.path;
    b.potions++;
    const slot=['susi','kanto'].includes(kind)?1:0;
    b.items[slot]=Math.max(b.items[slot],h.lvl+(kind==='hirvi'?4:0));
    if (area==='metsa') Saga.errands.forEach(({enemy},i)=>{
      if (kind===enemy && [1,2].includes(b.quests[i])) b.quests[i]++;
    });
  }
  function camp(g,h) {
    const [x,z]=cellsOf(g.area,'F').find(([x,z])=>Math.hypot(mid(x)-h.x,mid(z)-h.z)<=2.4)||[];
    return x===undefined ? null : g.area+'/'+x+'/'+z;
  }
  function act(g,h,a) {
    const b=h.path;
    if (typeof a!=='string') return false;
    const i=Number(a.slice(-1));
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
    } else if (/^quest[01]$/.test(a) && g.area==='kyla' && [0,3].includes(b.quests[i])) {
      if (++b.quests[i]===4) b.items[i]=Math.max(h.lvl+3,b.items[i]+1);
    } else if (/^travel[0-9]+$/.test(a) && camp(g,h)) {
      const dest=b.fires[Number(a.slice(6))];
      if (!dest || dest===camp(g,h)) return false;
      const [area,x,z]=dest.split('/');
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
      count(b.potions) && ranks(b.quests,2) && b.quests.every(x=>x<=4) &&
      Array.isArray(b.fires) && b.fires.every(id=>{
        if(typeof id!=='string') return false;
        const [area,x,z]=id.split('/');
        return Object.hasOwn(AREAS,area) && AREAS[area].map[z]?.[x]==='F';
      });
  }
  return {fresh,valid,left,derive,loot,camp,act,roles,trees,effects,errands:[
    {enemy:'susi',name:'Martan kadonnut sävel',story:'Sudet ulvovat äitini kehtolaulua. Tuo sävel kotiin.',task:'Kaada kaksi sutta',end:'Äiti lauloi sen sinullekin. Muistatko?',reward:'Kuuterä'},
    {enemy:'halla',name:'Lyylin kylmät jäljet',story:'Jäässä näkyy paljaita jalanjälkiä. Kuka pakeni hallaa?',task:'Kukista kaksi hallaa',end:'Jäljet päättyvät ovesi eteen. Olitko se sinä?',reward:'Huurreviitta'}
  ]};
})();
if (typeof window==='undefined') globalThis.Saga=Saga;
