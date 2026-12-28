'use strict';
// Permanent choices live only in the private reward row. The phone receives a copy.
const Saga = (() => {
  const weapons=['','Miekka','Jousi','Riimusauva'];
  const tree=[
    ['Terä','+3 iskuun'],['Ulottuvuus','+0,15 m'],['Pyörähdys','Iske ympäri',1,'🌀'],
    ['Tähtäys','+3 nuoleen'],['Kantama','+0,5 m'],['Läpinuoli','Lävistä rivi',2,'➶'],
    ['Kipinä','+2 tulta aseeseen'],['Roihu','+8 tulen sanaan'],['Jääriimu','Hidasta joukkoa',0,'❄'],
    ['Sitkeys','−2 vahinkoa'],['Väistö','10 % nopeampi palautus'],['Kilpi','Torju vahinkoa',0,'🛡']
  ];
  const training=()=>({basic:1,gift:0,bonus:0,cycle:0,legacy:0,notice:false,refund:false,
    special:-1,skills:tree.map(()=>0),stats:[0,0,0]});
  const fresh = () => ({...training(),quests:Array(300).fill(0),
    serial:0,iron:0,misses:0,dry:0,bag:[],worn:[-1,-1,-1],pending:0,cursor:0,shortcuts:[null,null,null],best:[0,0,0],charm:0,potions:0,items:[0,0],weapon:0,coat:0,fires:'00'.repeat(100)});
  const left = (h,key) =>Math.min(h.lvl-1,key==='skills'?99:Infinity)-h.path[key].reduce((a,b)=>a+b,0);
  const kind=b=>b.bag?.[b.worn?.[0]]?.kind || b.basic || b.kind || 1;
  const power=b=>b.weapon || (b.basic===b.gift?b.bonus:0);
  const unlocked=(b,i)=>!!tree[i]?.[3] && b.skills[i]>0;
  const hasAnswer=g=>g.chapter>4 || g.chapter===4 && g.q>=1;
  const hasGlow=g=>g.chapter>3 || g.chapter===3 && g.q>=1;
  const usable=b=>unlocked(b,b.special) && (!tree[b.special][2] || tree[b.special][2]===kind(b));
  const learn=(b,i)=>!b.refund && b.skills[i]<10 && (!(i%3) || b.skills[i-1]>0);
  function derive(h) {
    const b=h.path;
    h.damage=dmgAt(h.lvl)+2*b.stats[0]+power(b)+2*b.skills[6]+3*([0,b.skills[0],b.skills[3],0][kind(b)]);
    h.maxHp=hpAt(h.lvl)+12*b.stats[1]+5*b.coat;
    h.hp=Math.min(h.hp,h.maxHp);
  }
  // The reference hero owns ordinary local gear, independent of the actual party.
  const budgets=new Map();
  function growth(n) {
    if(!budgets.has(n)) {
      const level=4+3*(n-1), gear=level+n-1, xp=xpFor(level-1);
      const ref={lvl:level,hp:1,path:fresh()};
      ref.path.weapon=ref.path.coat=gear;
      ref.path.stats=[Math.floor((level-1)/2),Math.floor(level/2),0];
      ref.path.skills[0]=Math.min(10,level-1);
      derive(ref);
      budgets.set(n,{level,gear,xp,hp:n===1?1:ref.damage/20,damage:n===1?1:ref.maxHp/100});
    }
    return budgets.get(n);
  }
  function taper(n,lvl,xp) {
    return Math.max(1,Math.round(xp*2**-Math.max(0,lvl-growth(n).level-2)));
  }
  function experience(f,lvl) {
    const k=KIND[f.kind], n=f.chapter;
    const rate=k.boss?.1:k.heavy?.015:k.xp>10?.011:.008;
    // Keep the first two levels quick, then pay the local chapter rate.
    if(n===1 && !k.boss && lvl<5) return lvl<3?k.xp:Math.round(growth(1).xp*(k.heavy?.04:k.xp>10?.025:.02));
    return taper(n,lvl,growth(n).xp*rate);
  }
  const fields=['weapon','coat','charm'];
  const effects=['','Kolmas isku osuu ympäri','Kolmas isku antaa lisäiskun',
    'Nuoli kimpoaa toiseen viholliseen','Nuoli jakautuu kahteen sirpaleeseen',
    'Riimu hidastaa vihollisia','Tuli leviää laajemmalle',
    'Väistö antaa suojan','Lähihyökkääjä saa vastaiskun',
    'Väistö parantaa 5 elämää','Väistö palautuu nopeammin'];
  const group=x=>x.slot?x.slot+3:x.kind;
  const effect=(b,s)=>b.bag?.[b.worn?.[s]]?.fx;
  const iron=x=>[1,2,5][x.rare];
  const portable=(b,i)=>!b.worn.includes(i);
  const spare=(b,i)=>portable(b,i) && b.bag[i].rare<2 && !b.bag[i].quest;
  const duplicate=(b,i)=>spare(b,i) && !b.bag[i].rare &&
    b.bag.some(x=>group(x)===group(b.bag[i]) && x.power>b.bag[i].power);
  const forge=g=>near(g,{area:'kyla',x:6.6,z:6.5});
  const cap=n=>growth(n).gear+6;
  function sync(b) {
    fields.forEach((key,i)=>{
      b[key]=b.bag[b.worn[i]]?.power||0;
      b.best[i]=Math.max(i===0?b.bonus:0,...b.bag.map(x=>x.slot===i?x.power:0));
      if(i<2) b.items[i]=b.best[i];
    });
  }
  function weakest(b) {
    return b.bag.reduce((best,x,i)=>spare(b,i) &&
      (best<0 || x.power<b.bag[best].power)?i:best,-1);
  }
  function add(b,item,random=Math.random) {
    if(b.offer && !item.antler) return false;
    const x={...item,id:++b.serial,new:true};
    if(!x.slot) x.kind??=1;
    if(x.rare===2) x.fx=2*group(x)-(random()<.5?1:0);
    b.dry=x.rare===2?0:b.dry+1;
    if(b.offer) b.antlerDue=x;
    else if(b.bag.length<24) b.bag.push(x);
    else {
      const i=x.antler?-1:weakest(b);
      if(!x.quest && x.rare<2 && (i<0 || x.power<=b.bag[i].power)) {
        b.iron+=iron(x);
        return false;
      }
      if(i<0) b.offer=x;
      else {
        b.iron+=iron(b.bag[i]);
        b.bag[i]=x;
      }
    }
    sync(b);
    return true;
  }
  function roll(h,n,guaranteed,random=Math.random) {
    const b=h.path;
    if(b.offer) return false;
    if(!guaranteed) {
      if(b.misses<9 && random()>=.1+.03*b.misses) { b.misses++; return false; }
      b.misses=0;
    }
    const r=random(), rare=b.dry>=11 || r<.06?2:r<.36?1:0;
    const slot=random()<.5?0:random()<.5?1:2;
    const ref=growth(n), progress=clamp(h.lvl-ref.level+3,0,4);
    const power=Math.max(1,ref.gear-3+progress+Math.floor(random()*3))+[0,2,5][rare];
    const x={slot,power,chapter:n,rare};
    if(!slot) x.kind=rare===2?(kind(b)-1+(random()<.5?0:1+Math.floor(random()*2)))%3+1:1+Math.floor(random()*3);
    return add(b,x,random);
  }
  function view(b,n) {
    const {cursor,best,shortcuts,cleanup,trial,...rest}=b;
    return {...rest,quests:b.quests.slice(0,n===1?2:n*3)};
  }
  const multiplier=(k,charged)=>k===2?(charged?2.4:.85):k===3?1.95:charged?1.6:1;
  function hits(h) {
    return [false,true].map(c=>Math.round(h.damage*multiplier(kind(h.path),c)));
  }
  // Damage a second on one enemy while the attack is held, at the weapon's own distance.
  // The seconds are stepHero's: a swing of .34 repeats .08 early, a bow draws and recovers .26 each.
  function pace(h) {
    const k=kind(h.path), last=multiplier(k,true);
    return Math.round(h.damage*(k===2?last/.52:k===3?last/.48:
      (2+last+(effect(h.path,0)===2?.6:0))/(3*(HERO.hit-.08))));
  }
  function equip(b,i,basic=b.basic) {
    const a=3*(kind(b)-1);
    b.worn[0]=i;
    b.basic=basic;
    if(i>=0) b.bag[i].new=false;
    const z=3*(kind(b)-1), points=k=>b.skills[k]+b.skills[k+1]+b.skills[k+2];
    if(points(z)>=points(a)) return;
    for(let j=0;j<3;j++) {
      const u=a+j,v=z+j;
      [b.skills[u],b.skills[v]]=[b.skills[v],b.skills[u]];
      if(b.special===u) b.special=v;
      else if(b.special===v) b.special=u;
    }
  }
  function preview(h,x,tell=hits) {
    const path={...h.path,skills:[...h.path.skills],bag:[...h.path.bag],worn:[...h.path.worn],items:[...h.path.items],best:[]};
    const copy={...h,path};
    path.bag.push({...x});
    equip(path,path.bag.length-1);
    sync(path);
    derive(copy);
    return tell(copy);
  }
  function equipment(b,a,g,danger) {
    if(a==='melt') {
      if(!b.bag.some((_,i)=>duplicate(b,i))) return false;
      const worn=b.worn.map(i=>b.bag[i]);
      b.bag=b.bag.filter((x,i)=>{
        if(!duplicate(b,i)) return true;
        b.iron+=iron(x);
        return false;
      });
      b.worn=worn.map(x=>b.bag.indexOf(x));
      if(b.offer) { b.bag.push(b.offer); delete b.offer; }
    } else if(a==='decline') {
      if(!b.offer || danger) return false;
      b.iron+=iron(b.offer);
      delete b.offer;
    } else {
      const match=/^(use|off|seen|wear|try|forge|exchange)(\d{1,2})$/.exec(a);
      if(!match) return false;
      let [,op,index]=match;
      let i=Number(index);
      if(op==='wear') {
        if(i>1 || !b.items[i]) return false;
        op=b[fields[i]]===b.items[i]?'off':'use';
        i=op==='off'?b.worn[i]:b.bag.findIndex(x=>x.slot===i && x.power===b.items[i]);
      }
      const item=b.bag[i];
      if(!item) return false;
      const worn=b.worn[item.slot]===i;
      if(op==='try') {
        if(danger || b.refund || worn || item.slot) return false;
        equip(b,i);
      } else if(op==='exchange') {
        if(danger || !b.offer || !portable(b,i)) return false;
        b.iron+=iron(item);
        b.bag[i]=b.offer;
        delete b.offer;
      } else if(op==='forge') {
        if(!worn || danger || !forge(g) || b.iron<3 || item.power>=cap(g.chapter||1)) return false;
        b.iron-=3;
        item.power++;
      } else {
        if(op==='seen'?!item.new:(op==='off')!==worn) return false;
        item.new=false;
        if(op!=='seen' && !item.slot) equip(b,worn?-1:i,worn?1:b.basic);
        else if(op!=='seen') b.worn[item.slot]=worn?-1:i;
      }
    }
    if(!b.offer && b.antlerDue) {
      if(b.bag.length<24) b.bag.push(b.antlerDue);
      else b.offer=b.antlerDue;
      delete b.antlerDue;
    }
    sync(b);
    return true;
  }
  function potion(b,n=1) {
    if(b.potions<9) b.potions=Math.min(9,b.potions+n);
  }
  const antlers=['','Sarventerä','Sarvijousi','Sarvisauva'];
  function loot(h,enemy,area,chapter,credit=[],giant=false,random=Math.random,firstElk=false) {
    const b=h.path, guaranteed=giant || KIND[enemy].boss;
    if(guaranteed || random()<.15) potion(b);
    const found=firstElk ? add(b,{
      slot:0,kind:kind(b),chapter:1,rare:2,quest:true,antler:true,
      name:antlers[kind(b)],power:growth(1).gear+6
    },()=>.75) : roll(h,chapter,guaranteed,random);
    if (area==='metsa' || chapter>1) tasks(chapter).forEach(e=>{
      const i=e.index;
      if(!b.jobs?.[i]) {
        if(enemy===e.enemy && [1,2].includes(b.quests[i])) b.quests[i]++;
        return;
      }
      const j=job(e,b,h.lvl);
      if(j.doing && j.hunt && j.enemy===enemy && credit.includes(i+':'+j.round)) {
        b.jobs[i][1]=e.single?3:j.q+1;
        if(!j.round) b.quests[i]=b.jobs[i][1];
      }
    });
    return found;
  }
  function restore(path) {
    const b=structuredClone(path);
    delete b.trial;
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
    if(b.role!==undefined) {
      const role=b.role;
      delete b.role;
      Object.assign(b,training(),{notice:true,legacy:Math.max(0,b.pending-1)});
      for(const x of [...b.bag,b.offer]) if(x?.slot===0) x.kind=1;
      if(role>=2) {
        b.basic=b.gift=role;
        b.bonus=b.best[0];
        b.worn[0]=-1;
        sync(b);
      }
    }
    return b;
  }
  function tasks(n) {
    return (Chapters.get(n)?.errands||[]).map((e,i)=>({...e,index:(n-1)*3+i,slot:e.slot??i}));
  }
  // Legacy stages stay in quests. A pair marks a personal job [round, phase].
  // Round zero is the unique item. Phase 0 offers a repeat, 3 is ready.
  function job(e,b,lvl) {
    const i=e.index,n=1+Math.floor(i/3),old=b.quests[i]||0;
    const [round,q]=b.jobs?.[i] || (old===4 && e.repeat?[1,0]:[0,old]);
    const legacy=!e.giver || (!b.jobs?.[i] && old>0 && old<4);
    const enemy=round?e.repeat[(round-1)%e.repeat.length]:e.enemy;
    const hunt=legacy || e.type==='hunt';
    const doing=q===1 || q===2;
    const spot=round && e.targets.length>1?1+(round-1)%(e.targets.length-1):0;
    const target=legacy?null:doing?e.targets[hunt?spot:q-1]:e.giver;
    const xp=Math.round(growth(n).xp*(round?.03:.075));
    const reward=round?taper(n,lvl,xp):xp;
    const names={susi:'sutta',halla:'hallaa',usva:'usvaa',rapu:'rapua'};
    const verb=round?'Kaada kaksi '+(names[enemy]||enemy):hunt?e.task:target?.label;
    const text=legacy?e.task:q===3?'Palaa: '+e.giver.name:doing?verb:e.giver.name;
    return {i,n,q,round,enemy,legacy,hunt,doing,target,reward,text,verb,
      action:legacy?'quest'+i:['job',i,round,q].join(':')};
  }
  function reachable(g,t) {
    return !!t && (t.area==='kyla' || g.sword && (t.area!=='korpi' || g.open)) && Chapters.unlocked(g,t.area);
  }
  function near(g,t) {
    if(!reachable(g,t) || Land.here(g)!==t.area) return false;
    const [x,z]=g.area==='maa'?Land.origins[t.area]:[0,0],h=g.heroes[0];
    return Math.hypot((t.x+x)*CELL-h.x,(t.z+z)*CELL-h.z)<3;
  }
  function local(g) {
    return tasks(Land.chapter(Land.here(g)));
  }
  // The word that the mark under the hero asks for. There the skill button is that word: it
  // needs no choice, no charge and costs none. The phone asks a step closer in (`slack`)
  // than the world, so that the world always agrees with a button already on the screen.
  const GREEN=.9;
  function wanted(g,h,slack=0) {
    if(!(g.chapter>=3) || g.area!=='maa' || h.hp<=0) return null;
    const region=Land.here(g), at=(o,word,r=1.45)=>o && Math.hypot(o.x-h.x,o.z-h.z)<=r-slack?{site:o,word}:null;
    let found=null;
    if(region==='3:sirppi' && g.chapter===3 && g.q===1) found=at(Chapters.get(3)?.crack,-2);
    else if(region==='4:laituri' && g.chapter===4 && g.q===1) found=at(Chapters.get(4)?.footprint,-3);
    else if(region==='4:ruoko' && g.chapter===4 && g.field && !h.cut)
      for(const o of Chapters.get(4)?.next(g)||[]) if(o.action==='a') found??=at(o,-3);
    if(!found && h.path.jobs && ['3:sirppi','4:ruoko'].includes(region)) for(const e of local(g)) {
      const t=job(e,h.path,h.lvl).target;
      if(!(t?.answer?hasAnswer(g):t?.glow && hasGlow(g)) || !near(g,t)) continue;
      found??=at(Land.point({...t,x:t.x*CELL,z:t.z*CELL}),t.answer?-3:-2,t.answer?1.45:3);
    }
    return found;
  }
  function advanceJob(g,h,action,cast=false) {
    if(!g.jobs || h.hp<=0) return false;
    const b=h.path;
    if(action===null && !b.jobs) return false;
    for(const e of local(g)) {
      if(action===null && !cast && e.type!=='tracks') continue;
      const j=job(e,b,h.lvl);
      if(j.legacy || j.q===4 || !near(g,j.target)) continue;
      if((j.target.answer?'answer':!!j.target.glow)!==cast) continue;
      if(j.doing && j.target.volume && !j.target.volume.includes(Chapters.noise(h))) continue;
      const automatic=cast || j.doing && e.type==='tracks';
      const choices=j.q===3 && e.choices;
      const choice=choices?choices.findIndex((_,i)=>action===j.action+':'+i):-1;
      if(choices?choice<0:j.doing && j.hunt || action!==(automatic?null:j.action)) continue;
      const {i,n,round,q}=j;
      b.jobs??={};
      if(q===3) {
        if(b.offer) return false;
        gain(g,h,j.reward);
        if(round) { potion(b); roll(h,n,true); }
        else {
          if(choices) (b.verdicts??={})[i]=choice;
          b.quests[i]=4;
          prize(b,e,n,h.lvl);
        }
        if(e.repeat) b.jobs[i]=[round+1,0];
        else delete b.jobs[i];
        g.fx.push(['hint',(choices?choices[choice].end:e.end)+' +'+j.reward+' KP']);
      } else {
        const next=q===1 && e.type==='deliver'?3:q+1;
        b.jobs[i]=[round,next];
        if(!round) b.quests[i]=next;
        g.fx.push(['hint',job(e,b,h.lvl).text]);
      }
      return true;
    }
    return false;
  }
  function prize(b,e,n,lvl) {
    const slot=e.slot;
    add(b,{slot,quest:true,...(e.kind?{kind:e.kind}:{}),power:Math.max(lvl+3*n,b.best[slot]+1),chapter:n,name:e.reward,rare:2});
  }
  function hunts(b) {
    const jobs=Object.entries(b.jobs||{}).filter(([,v])=>v[1]===1 || v[1]===2)
      .map(([i,v])=>i+':'+v[0]);
    if(b.branches?.[9]?.[3]===3) jobs.push('9:vilja');
    return jobs;
  }
  const decisions=Object.assign({},...Array.from(Chapters.atlas.values(),c=>c.decisions));
  function validJobs(b) {
    const verdicts=b.verdicts;
    if(verdicts!==undefined && (!verdicts || typeof verdicts!=='object' || Array.isArray(verdicts) ||
       Object.keys(verdicts).some(i=>!Object.hasOwn(decisions,i)))) return false;
    for(const [i,choices] of Object.entries(decisions)) {
      const v=verdicts?.[i];
      if(b.quests[i]===4 ? !Number.isInteger(v) || !choices[v] : v!==undefined) return false;
    }
    // Forest errands never used the legacy proximity-only stages.
    for(const i of [36,37]) if(b.quests[i]>0 && b.quests[i]<4 && !b.jobs?.[i]) return false;
    if(b.jobs===undefined) return true;
    if(!b.jobs || typeof b.jobs!=='object' || Array.isArray(b.jobs)) return false;
    return Object.entries(b.jobs).every(([key,v])=>{
      const i=Number(key);
      if(!Number.isInteger(i) || String(i)!==key || i<0 || i>=300 || i===2 ||
         !Array.isArray(v) || v.length!==2) return false;
      const [r,q]=v;
      const e=tasks(1+Math.floor(i/3))[i%3];
      if(!e?.giver || r && !e.repeat?.length || q===2 && e.type==='deliver') return false;
      return Number.isSafeInteger(r) && r>=0 && Number.isInteger(q) && q<=3 &&
        (r?q>=0 && b.quests[i]===4:q>=1 && b.quests[i]===q);
    });
  }
  function homeFire(g,h) {
    return h.hp>0 && g.chapter===1 && g.q===Q.ILPO && camp(g,h)==='korpi/9/13';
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
  function reset(h) {
    const b=h.path;
    b.skills.fill(0);
    b.stats.fill(0);
    if(b.special!==-3 && b.special!==-2) b.special=-1;
    b.refund=false;
    h.shield=0;
    derive(h);
    return true;
  }
  function act(g,h,a,danger=false) {
    const b=h.path;
    if (typeof a!=='string') return false;
    const i=Number(a.match(/[0-9]+$/)?.[0]);
    if(a==='elkName' && b.elkName) delete b.elkName;
    else if(a==='renewed' && b.renewed) delete b.renewed;
    else if (a==='notice' && b.notice) b.notice=false;
    else if (/^basic[123]$/.test(a) && g.sword) {
      equip(b,-1,i);
      sync(b);
    } else if (/^stat[012]$/.test(a) && !b.refund && left(h,'stats')>0) b.stats[i]++;
    else if (/^skill([0-9]|1[01])$/.test(a) && left(h,'skills')>0 && learn(b,i)) b.skills[i]++;
    else if (/^select[0-9]{1,2}$/.test(a) && unlocked(b,i)) b.special=i;
    else if (a==='answer' && hasAnswer(g)) b.special=-3;
    else if (a==='glow' && hasGlow(g)) b.special=-2;
    else if (a==='fire' && g.fire) b.special=-1;
    else if (a==='reset' && !b.refund && (b.stats.some(Boolean)||b.skills.some(Boolean))) {
      if(danger) b.refund=true;
      else reset(h);
    } else if (a==='drink' && b.potions && h.hp<h.maxHp) {
      b.potions--;
      h.hp=Math.min(h.maxHp,h.hp+Math.ceil(h.maxHp*.4));
      g.fx.push(['heal',h.x,h.z]);
    } else if(a.startsWith('job:')) {
      if(!advanceJob(g,h,a)) return false;
    } else if (/^quest[0-9]{1,3}$/.test(a) && [0,3].includes(b.quests[i])) {
      const n=AREAS[Land.here(g)].chapter||1;
      const task=tasks(n).find(e=>e.index===i);
      if(!task || task.choices || n===1 && Land.here(g)!=='kyla') return false;
      if(b.jobs?.[i] || g.jobs && task.giver && !b.quests[i]) return false;
      if(b.offer && b.quests[i]===3) return false;
      if (++b.quests[i]===4) {
        gain(g,h,job(task,b,h.lvl).reward);
        prize(b,task,n,h.lvl);
      }
    } else if (a.startsWith('travel:') && camp(g,h)) {
      const dest=a.slice(7);
      if ((!visit(b,dest) && !(dest==='kyla/8/7' && homeFire(g,h))) || dest===camp(g,h)) return false;
      const [area,x,z]=dest.split('/');
      if (!Chapters.unlocked(g,area)) return false;
      if (area!=='kyla' && !g.sword || area==='korpi' && !g.open) return false;
      g.rest=restAt({...g,area},+x,+z);
      enter(g,area,g.rest);
      g.fx.push(['area']);
    } else if(!equipment(b,a,g,danger)) return false;
    derive(h);
    return true;
  }
  function piece(x) {
    return !!x && Number.isInteger(x.slot) && x.slot>=0 && x.slot<3 &&
      Number.isSafeInteger(x.power) && x.power>0 && Number.isSafeInteger(x.chapter) &&
      x.chapter>0 && Number.isInteger(x.rare) && x.rare>=0 && x.rare<=2 &&
      (x.name===undefined || typeof x.name==='string' && x.name.length<=64);
  }
  function validGear(b) {
    const all=b.offer?[...b.bag,b.offer]:b.bag;
    if(b.antlerDue) all.push(b.antlerDue);
    if(all.filter(x=>x.antler).length>1) return false;
    return new Set(all.map(x=>x.id)).size===all.length && all.every(x=>
      (x.antler===undefined || x.antler===true && x.slot===0 && x.chapter===1 && x.rare===2 &&
        [1,2,3].includes(x.kind) && x.name===antlers[x.kind]) &&
      Number.isSafeInteger(x.id) && x.id>0 && x.id<=b.serial &&
      (x.rare===2 ? [2*group(x)-1,2*group(x)].includes(x.fx) : x.fx===undefined));
  }
  function valid(b,lvl) {
    const count=x=>Number.isSafeInteger(x) && x>=0;
    const ranks=(v,n)=>Array.isArray(v) && v.length===n && v.every(count);
    if(b && (b.antlerDue!==undefined && (!b.offer || !piece(b.antlerDue) || !b.antlerDue.antler) ||
      b.elkName!==undefined && b.elkName!==true)) return false;
    if(b && b.bag!==undefined && !(Array.isArray(b.bag) && b.bag.length<=24 &&
      b.bag.every(piece) && Array.isArray(b.worn) && b.worn.length===3 &&
      b.worn.every((i,s)=>Number.isInteger(i) && (i===-1 || b.bag[i]?.slot===s) &&
        (b.bag[i]?.power||0)===b[fields[s]]) &&
      ranks(b.best,3) && b.bag.every(x=>x.power<=b.best[x.slot]) &&
      count(b.pending) && count(b.cursor) && b.cursor<Math.max(1,b.pending-1) &&
      Array.isArray(b.shortcuts) && b.shortcuts.length===3 &&
      b.shortcuts.every(id=>id===null || count(id) && id<b.pending-1) &&
      !b.append && !b.rotate && (b.serial!==undefined?
        count(b.serial) && count(b.iron) && count(b.dry) && count(b.misses) && !b.pending &&
        (!b.offer || b.bag.length===24 && piece(b.offer)) && validGear(b) && count(b.cleanup??0) &&
        (!b.trial || !b.refund && ranks(b.trial.skills,12) && b.worn[0]>=0 &&
          (!b.trial.old || b.bag.some(x=>x.slot===0 && x.id===b.trial.old))) :
        b.pending?b.bag.length===24 && piece(b.offer) &&
        b.offer.power<=b.best[b.offer.slot]:b.offer===undefined))) return false;
    if(!b || !ranks(b.stats,3) || left({lvl,path:b},'stats')<0) return false;
    if(b.role!==undefined) {
      if(!count(b.role) || b.role>3 || (b.role && lvl<2) || !ranks(b.skills,3) ||
          b.skills.reduce((a,x)=>a+x,0)>lvl-1 || (b.skills.some(Boolean) && !(b.role && b.skills[0]))) return false;
    } else if(!ranks(b.skills,tree.length) || left({lvl,path:b},'skills')<0 ||
      b.skills.some((v,i)=>v>10 || v && i%3 && !b.skills[i-1]) ||
      ![1,2,3].includes(b.basic) || ![0,2,3].includes(b.gift) || !count(b.bonus) || b.bonus>b.best[0] ||
      !count(b.cycle) || b.cycle>2 || !count(b.legacy) || b.legacy>Math.max(0,b.pending-1) ||
      typeof b.refund!=='boolean' || typeof b.notice!=='boolean' ||
      (b.special!==-3 && b.special!==-2 && b.special!==-1 && (!count(b.special) || !unlocked(b,b.special))) ||
      [...b.bag,b.offer].some(x=>x?.slot===0 && ![1,2,3].includes(x.kind))) return false;
    return       ranks(b.items,2) && count(b.weapon) && b.weapon<=b.items[0] && count(b.coat) && b.coat<=b.items[1] &&
      count(b.potions) && (ranks(b.quests,2)||ranks(b.quests,300)) && b.quests.every(x=>x<=4) && validJobs(b) &&
      typeof b.fires==='string' && /^(?:[0-9a-f]{2}){100,}$/.test(b.fires);
  }
  // Branches are independent. A completed branch can never pay twice, even
  // after the threshold opens the main route or a later chapter starts.
  function branches(n,paths,need,openStep) {
    const stage=(g,i)=>g.heroes[0].path.branches?.[n]?.[i]||0;
    const complete=(g,i)=>stage(g,i)===paths[i].steps.length;
    const count=g=>paths.filter((_,i)=>complete(g,i)).length;
    function advance(g,i,step) {
      if(g.chapter<n || stage(g,i)!==step || complete(g,i)) return false;
      const h=g.heroes[0], b=h.path;
      b.branches??={};
      b.branches[n]??=paths.map(()=>0);
      b.branches[n][i]++;
      if(complete(g,i)) {
        const e=paths[i];
        b.iron+=e.iron;
        gain(g,h,Math.round(growth(n).xp*.18));
        g.fx.push(['hint',e.name+' · avain ja '+e.iron+' rautaa']);
        if(g.chapter===n && g.q===openStep && count(g)>=need) g.q++;
      }
      return true;
    }
    return {stage,complete,count,advance};
  }
  return {branches,wanted,GREEN,hasAnswer,hasGlow,job,reachable,near,local,advanceJob,hunts,growth,taper,experience,piece,add,roll,potion,hits,pace,multiplier,preview,effects,effect,iron,forge,cap,duplicate,portable,weakest,view,restore,tasks,fires,visit,fresh,valid,left,derive,loot,camp,homeFire,act,reset,weapons,tree,kind,power,learn,usable,unlocked,errands:ERRANDS};
})();
if (typeof window==='undefined') globalThis.Saga=Saga;
