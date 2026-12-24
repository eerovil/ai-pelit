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
    bag:[],worn:[-1,-1,-1],pending:0,cursor:0,shortcuts:[null,null,null],best:[0,0,0],charm:0,potions:0,items:[0,0],weapon:0,coat:0,fires:'00'.repeat(100)});
  const left = (h,key) => h.lvl-1-h.path[key].reduce((a,b)=>a+b,0);
  function derive(h) {
    const b=h.path;
    h.damage=dmgAt(h.lvl)+2*b.stats[0]+3*b.skills[0]+b.weapon;
    h.maxHp=hpAt(h.lvl)+12*b.stats[1]+5*b.coat;
    h.hp=Math.min(h.hp,h.maxHp);
  }
  const fields=['weapon','coat','charm'];
  function find(level,kind,chapter) {
    const foe=KIND[kind];
    const slot=foe.charm || kind==='kanto' || kind==='uppo'?2:
      foe.coat || kind==='susi'?1:0;
    const power=Math.max(level,chapter)+(foe.boss?4:0)+chapter-1;
    return {slot,power,chapter,rare:foe.boss?2:power>=4?1:0};
  }
  function add(b,item) {
    if(b.bag.length<24) b.bag.push({...item,new:true});
    else if(!b.pending) {
      b.offer=item;
      b.pending=1;
    } else {
      // The world flushes this new row in the same commit as the award.
      // Keep the first maximum on ties so common drops cannot hide a
      // quest upgrade. The visible offer needs no private row pointer.
      if(item.power>b.best[item.slot]) b.shortcuts[item.slot]=b.pending-1;
      b.append=item;
      b.pending++;
    }
    b.best[item.slot]=Math.max(b.best[item.slot],item.power);
    sync(b);
  }
  function sync(b) {
    fields.forEach((key,i)=>{
      b[key]=b.bag[b.worn[i]]?.power||0;
      if(i<2) b.items[i]=Math.max(0,...b.bag.map(x=>x.slot===i?x.power:0));
    });
  }
  function weakest(b) {
    return b.bag.reduce((best,x,i)=>!b.worn.includes(i) &&
      (best<0 || x.power<b.bag[best].power)?i:best,-1);
  }
  function view(b,n) {
    const {cursor,best,append,rotate,shortcuts,...rest}=b;
    if(b.pending) rest.upgrades=shortcuts.map((id,s)=>id===null ||
      b.offer.slot===s && b.offer.power===best[s] ||
      b.bag.some(x=>x.slot===s && x.power===best[s])?0:best[s]);
    return {...rest,quests:b.quests.slice(0,n===1?2:n*3)};
  }
  function equipment(b,a) {
    if(/^best[012]$/.test(a)) {
      const slot=Number(a[4]);
      if(b.shortcuts[slot]===null) return false;
      b.rotate={slot};
    } else if(a==='swap' || a==='next') {
      if(!b.offer || (a==='next' && b.pending<2)) return false;
      if(a==='swap') {
        const i=weakest(b), old=b.bag[i];
        b.bag[i]={...b.offer,new:true};
        b.offer=old;
      }
      b.rotate=b.pending>1;
    } else {
      const match=/^(use|off|seen|wear)(\d{1,2})$/.exec(a);
      if(!match) return false;
      let [,op,index]=match;
      let i=Number(index);
      if(op==='wear') {
        // Cached v3/v4 clients toggle the best piece of a kind.
        if(i>1 || !b.items[i]) return false;
        op=b[fields[i]]===b.items[i]?'off':'use';
        i=op==='off'?b.worn[i]:b.bag.findIndex(x=>x.slot===i && x.power===b.items[i]);
      }
      const item=b.bag[i];
      if(!item) return false;
      const worn=b.worn[item.slot]===i;
      if(op==='seen'?!item.new:(op==='off')!==worn) return false;
      item.new=false;
      if(op!=='seen') b.worn[item.slot]=worn?-1:i;
    }
    sync(b);
    return true;
  }
  function loot(h,kind,area,chapter) {
    const b=h.path;
    b.potions++;
    add(b,find(h.lvl,kind,chapter));
    if (area==='metsa' || chapter>1) tasks(chapter).forEach(({enemy,index:i})=>{
      if (kind===enemy && [1,2].includes(b.quests[i])) b.quests[i]++;
    });
  }
  function restore(path) {
    const b=structuredClone(path);
    while(b.quests.length<300) b.quests.push(0);
    if(!b.bag) {
      b.bag=[];
      b.worn=[-1,-1,-1];
      b.pending=b.cursor=0;
      b.best=[...b.items,0];
      b.shortcuts=[null,null,null];
      b.charm=0;
      b.items.forEach((best,slot)=>{
        const worn=b[fields[slot]];
        if(worn) b.worn[slot]=b.bag.length;
        for(const power of new Set([worn,best])) if(power) {
          // Legacy saves record power but cannot prove which reward survived.
          b.bag.push({slot,power,chapter:1,rare:power>=4?1:0,name:slot?'Vanha viitta':'Vanha ase'});
        }
      });
    }
    return b;
  }
  function tasks(n) {
    return (Chapters.get(n).errands||[]).map((e,i)=>({...e,index:(n-1)*3+i,slot:e.slot??i}));
  }
  function camp(g,h) {
    if(g.area==='maa') {
      const fire=Land.fires(g,h).find(([x,z])=>Math.hypot(mid(x)-h.x,mid(z)-h.z)<=2.4);
      return fire?fire.slice(2).join('/'):null;
    }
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
    } else if (/^quest[0-9]{1,3}$/.test(a) && [0,3].includes(b.quests[i])) {
      const n=AREAS[Land.here(g)].chapter||1;
      const task=tasks(n).find(e=>e.index===i);
      if(!task || n===1 && Land.here(g)!=='kyla') return false;
      const slot=task.slot;
      if (++b.quests[i]===4) add(b,{slot,power:Math.max(h.lvl+3*n,b.best[slot]+1),chapter:n,name:task.reward,rare:2});
    } else if (a.startsWith('travel:') && camp(g,h)) {
      const dest=a.slice(7);
      if (!visit(b,dest) || dest===camp(g,h)) return false;
      const [area,x,z]=dest.split('/');
      if (!Chapters.unlocked(g,area)) return false;
      if (area!=='kyla' && !g.sword || area==='korpi' && !g.open) return false;
      g.rest=restAt({...g,area},+x,+z);
      enter(g,area,g.rest);
      g.fx.push(['area']);
    } else if(!equipment(b,a)) return false;
    derive(h);
    return true;
  }
  function piece(x) {
    return !!x && Number.isInteger(x.slot) && x.slot>=0 && x.slot<3 &&
      Number.isSafeInteger(x.power) && x.power>0 && Number.isSafeInteger(x.chapter) &&
      x.chapter>0 && Number.isInteger(x.rare) && x.rare>=0 && x.rare<=2 &&
      (x.name===undefined || typeof x.name==='string' && x.name.length<=64);
  }
  function valid(b,lvl) {
    const count=x=>Number.isSafeInteger(x) && x>=0;
    const ranks=(v,n)=>Array.isArray(v) && v.length===n && v.every(count);
    if(b && b.bag!==undefined && !(Array.isArray(b.bag) && b.bag.length<=24 &&
      b.bag.every(piece) && Array.isArray(b.worn) && b.worn.length===3 &&
      b.worn.every((i,s)=>Number.isInteger(i) && (i===-1 || b.bag[i]?.slot===s) &&
        (b.bag[i]?.power||0)===b[fields[s]]) &&
      ranks(b.best,3) && b.bag.every(x=>x.power<=b.best[x.slot]) &&
      count(b.pending) && count(b.cursor) && b.cursor<Math.max(1,b.pending-1) &&
      Array.isArray(b.shortcuts) && b.shortcuts.length===3 &&
      b.shortcuts.every(id=>id===null || count(id) && id<b.pending-1) &&
      !b.append && !b.rotate && (b.pending?b.bag.length===24 && piece(b.offer) &&
        b.offer.power<=b.best[b.offer.slot]:b.offer===undefined))) return false;
    return b && count(b.role) && b.role<=3 && (!b.role || lvl>=2) &&
      ranks(b.stats,3) && ranks(b.skills,3) && left({lvl,path:b},'stats')>=0 &&
      left({lvl,path:b},'skills')>=0 && (!b.skills.some(Boolean) || b.role && b.skills[0]) &&
      ranks(b.items,2) && count(b.weapon) && b.weapon<=b.items[0] && count(b.coat) && b.coat<=b.items[1] &&
      count(b.potions) && (ranks(b.quests,2)||ranks(b.quests,300)) && b.quests.every(x=>x<=4) &&
      typeof b.fires==='string' && /^(?:[0-9a-f]{2}){100,}$/.test(b.fires);
  }
  return {piece,find,weakest,view,restore,tasks,fires,visit,fresh,valid,left,derive,loot,camp,act,roles,trees,effects,errands:ERRANDS};
})();
if (typeof window==='undefined') globalThis.Saga=Saga;
