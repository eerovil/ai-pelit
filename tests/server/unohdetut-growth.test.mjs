import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

test('G3 local gear keeps fights meaningful through chapter 100',()=>{
  Chapters.get(2);
  for(let n=1;n<=100;n++) {
    const {level,gear,xp}=Saga.growth(n);
    const f=newFoe('susi',0,0,n);
    for(const attack of [0,Math.min(10,level-1)]) {
      const h=newGame().heroes[0];
      h.lvl=level;
      h.path.stats[0]=Math.floor((level-1)/2);
      h.path.skills[0]=attack;
      h.path.weapon=gear;
      Saga.derive(h);
      const hits=Math.ceil(f.hp/h.damage);
      assert.ok(hits>=2 && hits<=5,hits);
    }
    assert.equal(Saga.experience(f,level+5),Math.max(1,Math.round(xp*.008/8)));
    if(n>1) assert.ok(xp/Saga.experience(f,level)>=40);
  }
});

test('G1 G2 Q1 the lake detour earns levels and points with four kinds of jobs',()=>{
  assert.equal(Saga.growth(2).level,7);
  const rows=[...Saga.tasks(1),...Saga.tasks(2)];
  assert.equal(new Set(rows.map(e=>e.type)).size,4);
  assert.ok(rows.every(e=>e.giver.name && e.targets.length));
  const g=newGame(),h=g.heroes[0];
  h.lvl=5;
  const f=newFoe('rapu',0,0,2);
  for(let i=0;i<20;i++) gain(g,h,Saga.experience(f,h.lvl));
  assert.equal(h.lvl,5);
  for(let i=0;i<165;i++) gain(g,h,Saga.experience(f,h.lvl));
  assert.equal(h.lvl,7);
  assert.equal(Saga.left(h,'stats'),6);
  assert.equal(g.fx.filter(e=>e[0]==='level').length,2);
});

function fixture() {
  const data=new Map(),storage={
    get:key=>structuredClone(data.get(key)),
    put:(key,value)=>data.set(key,structuredClone(value))
  };
  const w=new SharedWorld(storage);
  function join(key='a',client=17) {
    return w.join(key,pack(newGame()),'Testi','',client);
  }
  function hero(key) {
    const p=join(key);
    Object.assign(p.g,{chapter:2,q:2,sword:true,open:true,fire:true});
    p.h.lvl=5;
    Saga.derive(p.h);
    w.change(p,()=>true);
    return p;
  }
  function move({g,h},t) {
    g.area=Land.origins[t.area]?'maa':t.area;
    const [x,z]=Land.origins[t.area]||[0,0];
    h.x=(x+t.x)*CELL; h.z=(z+t.z)*CELL;
    g.ground=new Set(Land.around(h));
    assert.equal(Land.here(g),t.area);
    assert.ok(Saga.near(g,t));
  }
  function choose(p,action,rev=p.g.rev) {
    w.command(p,{action,rev,seq:(p.seq||0)+1,generation:p.g.generation});
    return p.result.ok;
  }
  return {data,w,join,hero,move,choose,storage};
}
function kill(w,kind,n,keys) {
  const a=w.place(n===1?'metsa':'2:sydan'),f=newFoe(kind,0,0,n);
  for(const key of keys)a.credit(f,key);
  w.award(f,a);
}
for(const e of [...Saga.tasks(1),...Saga.tasks(2)]) test('Q1 '+e.name,()=>{
  const {w,hero,move,choose,join,data}=fixture();
  let p=hero();
  const current=()=>Saga.job(e,p.h.path,p.h.lvl);
  for(let round=0;round<(e.repeat?3:1);round++) {
    const offer=current();
    assert.equal(offer.round,round);
    move(p,e.giver);
    assert.equal(choose(p,'quest'+e.index),false);
    assert.ok(choose(p,offer.action));
    assert.equal(choose(p,offer.action),false);
    w.leave('a');
    assert.equal(join('a',10),null);
    p=join();
    const first=current();
    if(first.hunt) {
      assert.equal(first.enemy,round?e.repeat[round-1]:e.enemy);
      for(let i=1;i<=2;i++) {
        kill(w,first.enemy,first.n,['a']);
        assert.equal(current().q,i+1);
      }
    } else {
      if(e.targets.length>1) {
        move(p,e.targets[1]);
        assert.equal(choose(p,first.action),false);
        assert.equal(Saga.advanceJob(p.g,p.h,null),false);
      }
      for(const t of e.targets) {
        move(p,t);
        if(e.type==='tracks') w.explore(p);
        else assert.ok(choose(p,current().action));
      }
    }
    const ready=current();
    assert.equal(ready.q,3);
    move(p,e.targets[0]);
    assert.equal(choose(p,ready.action),false);
    move(p,e.giver);
    const rev=p.g.rev,xp=p.h.xp,pots=p.h.path.potions;
    assert.ok(choose(p,ready.action));
    w.leave('a');
    p=join();
    assert.equal(choose(p,ready.action,rev),false);
    assert.equal(choose(p,ready.action),false);
    assert.equal(p.h.path.potions,pots+(round?1:0));
    assert.equal(p.h.xp,xp+ready.reward);
    assert.equal(p.h.path.bag.filter(x=>x.name===e.reward).length,1);
    assert.equal(data.get('reward:a').schema,21);
  }
});

test('Q2 the round at impact matters, even during disconnect or overflow',()=>{
  const {w,hero,move,choose,join,storage}=fixture(),e=Saga.tasks(1)[0];
  const a=w.place('metsa'),pre=newFoe('susi',0,0);
  const players=['a','b'].map(hero);
  for(const p of players) {
    a.credit(pre,p.key);
    move(p,e.giver);
    assert.ok(choose(p,'job:0:0:0'));
    for(let i=0;i<24;i++)w.change(p,()=>{Saga.add(p.h.path,{slot:1,rare:0,power:1,chapter:1});return true});
  }
  a.credit(pre,'b');
  w.award(pre,a);
  assert.deepEqual(players.map(p=>p.h.path.quests[0]),[1,2]);
  const f=newFoe('susi',0,0);
  a.credit(f,'a'); a.credit(f,'b'); a.credit(f,'a');
  w.leave('b'); w.award(f,a);
  const [p]=players,b=join('b');
  assert.equal(p.h.xp,b.h.xp);
  assert.deepEqual([p,b].map(p=>p.h.path.quests[0]),[2,3]);
  kill(w,'susi',1,['a','b']);
  move(p,e.giver);
  const rev=p.g.rev,put=storage.put;
  storage.put=(k,v)=>{if(k.startsWith('reward:'))throw Error('disk');put(k,v)};
  assert.throws(()=>choose(p,'job:0:0:3'),/disk/);
  w.leave('a'); storage.put=put;
  const r=join();
  assert.equal(r.g.rev,rev);
  move(r,e.giver);
  assert.ok(choose(r,'job:0:0:3'));
  assert.ok(choose(r,'job:0:1:0'));
  Saga.loot(r.h,'halla','metsa',1,['0:0']);
  assert.deepEqual(r.h.path.jobs[0],[1,1]);
});

test('S1 legacy jobs keep their kill and return rules on both phones',()=>{
  for(let q=0;q<5;q++) for(const client of [10,17]) {
    const {w,hero,move,choose,join}=fixture(),old=hero();
    w.change(old,()=>{old.h.path.quests[1]=q;return true});
    w.leave('a');
    const p=join('a',client);
    move(p,Saga.tasks(1)[1].giver);
    if(q===0 || q===4) {
      assert.equal(choose(p,'quest1'),q===0 && client===10);
      continue;
    }
    for(let i=q;i<3;i++) kill(w,'halla',1,['a']);
    assert.ok(choose(p,'quest1'));
    assert.equal(choose(p,'quest1'),false);
    assert.equal(p.h.path.quests[1],4);
  }
});
test('S1 missing and impossible job states never replace a registered hero',()=>{
  for(const jobs of [undefined,null,{'2':[0,1]},{'1':[1,1]},{'4':[0,2]},{'1':[0,99]}]) {
    const {data,w,hero,join}=fixture();
    hero(); w.leave('a');
    const row=data.get('reward:a');
    row.schema=17; row.stats.path.jobs=jobs;
    const before=structuredClone(row);
    assert.equal(join(),null);
    assert.deepEqual(row,before);
  }
});

test('G3 weapon and survival ranges with lean, balanced and specialised builds',()=>{
  const results=[[],[],[]],loss=[],pace=[];
  for(let n=2;n<=100;n++) {
    const {level,gear,xp,damage}=Saga.growth(n);
    const f=newFoe('susi',0,0,n);
    pace.push(Math.ceil(xp/Saga.experience(f,level)));
    for(const kind of [1,2,3]) for(const build of ['lean','balanced','attack']) {
      const g=newGame(),h=g.heroes[0],b=h.path;
      h.lvl=level;
      b.basic=kind;
      if(build!=='lean') {
        b.weapon=b.coat=gear;
        const attack=build==='attack'?level-1:Math.floor((level-1)/2);
        b.stats=[attack,level-1-attack,0];
        b.skills[3*(kind-1)]=Math.min(10,level-1);
      }
      Saga.derive(h);
      g.sword=true;
      for(let tick=0;tick<17;tick++) stepHero(g,h,{hit:true,mx:0,mz:0},1/60);
      const hit=kind===1?h.attack.damage:g.shots[0].dmg;
      results[kind-1].push(Math.ceil(f.hp/Math.round(hit)));
      loss.push(Math.round(100*Math.round(KIND.susi.dmg*damage)/h.maxHp));
    }
  }
  const ranges=[...results,loss,pace].map(xs=>[Math.min(...xs),Math.max(...xs)]);
  console.log('Sword, bow, staff, HP percent, wolves per level',ranges);
  assert.ok(results.flat().every(hits=>hits>=1 && hits<=6));
  assert.ok(loss.every(n=>n>=8 && n<=24));
  assert.ok(pace.every(n=>n>=95 && n<=160));
});

test('L4 melting a newly unworn sword admits the pending bow exactly once across reconnect',()=>{
  const {w,hero,choose,join}=fixture(), p=hero(), b=p.h.path;
  w.change(p,()=>{
    Saga.add(b,{slot:0,kind:1,power:3,chapter:1,rare:0});
    for(let i=1;i<24;i++) Saga.add(b,{slot:0,kind:1,power:4+i,chapter:1,rare:2});
    return Saga.act(p.g,p.h,'use0');
  });
  w.change(p,()=>Saga.add(b,{slot:0,kind:2,power:16,chapter:2,rare:2}));
  const bow=b.offer, sword=b.bag[5];
  assert.ok(choose(p,'use5'));
  const rev=p.g.rev;
  assert.ok(choose(p,'melt'));
  assert.equal(choose(p,'melt',rev),false);
  w.leave('a');
  const saved=join().h.path;
  assert.equal(saved.offer,undefined);
  assert.equal(saved.iron,1);
  assert.equal(saved.bag.length,24);
  assert.deepEqual(saved.bag[saved.worn[0]],sword);
  assert.deepEqual(saved.bag.filter(x=>x.id===bow.id),[bow]);
});

test('L1 L4 thirty-six repeat hand-ins keep the named prize and recycle ordinary gear',t=>{
  const {w,hero,move,choose}=fixture(), p=hero(), b=p.h.path;
  const e=Saga.tasks(1).find(e=>e.repeat);
  move(p,e.giver);
  t.mock.method(Math,'random',()=>.9);
  for(let round=0;round<=36;round++) {
    w.change(p,()=>{
      b.jobs={[e.index]:[round,3]};
      b.quests[e.index]=round?4:3;
      return true;
    });
    assert.ok(choose(p,Saga.job(e,b,p.h.lvl).action));
  }
  assert.equal(b.serial,37);
  assert.equal(b.offer,undefined);
  assert.equal(b.iron,13);
  assert.equal(b.potions,9);
  assert.deepEqual(b.bag.filter(x=>x.quest).map(x=>x.name),[e.reward]);
  assert.equal(b.bag.filter(x=>x.rare===2).length,4);
});

test('L2 mixed staff change survives a level and reconnect, including gift and basic returns',()=>{
  for(const gift of [0,2]) {
    const {w,hero,move,choose,join,data}=fixture(), p=hero(), b=p.h.path;
    w.change(p,()=>{
      p.h.lvl=11;
      b.basic=gift||1; b.gift=gift; b.bonus=gift?8:0;
      b.skills.splice(gift?3:0,3,3,1,1);
      b.skills.splice(6,3,2,1,1);
      b.skills[9]=1; b.special=gift?5:2;
      Saga.add(b,{slot:0,kind:3,power:16,chapter:2,rare:2});
      Saga.derive(p.h);
      return true;
    });
    move(p,Saga.tasks(1)[0].giver);
    const before=structuredClone(b), hits=Saga.preview(p.h,b.bag[0]);
    assert.ok(choose(p,'try0'));
    assert.equal(b.special,8);
    assert.deepEqual(Saga.hits(p.h),hits);
    assert.deepEqual(b.skills.slice(6,10),[3,1,1,1]);
    w.change(p,()=>{gain(p.g,p.h,xpFor(11));return true});
    w.leave('a');
    data.get('reward:a').stats.path.trial={old:0,skills:before.skills,special:before.special};
    const r=join(), saved=r.h.path;
    assert.equal(saved.trial,undefined);
    assert.deepEqual(saved.skills,b.skills);
    assert.equal(saved.special,8);
    assert.equal(saved.worn[0],0);
    move(r,Saga.tasks(1)[0].giver);
    for(const a of ['keep','return']) assert.equal(choose(r,a),false);
    assert.ok(choose(r,'basic'+before.basic));
    assert.equal(r.h.lvl,12);
    for(const k of ['basic','gift','bonus','skills','special','worn']) assert.deepEqual(saved[k],before[k]);
    assert.equal(Saga.power(saved),before.bonus);
    r.h.hurt=.5;
    assert.ok(choose(r,'reset'));
    assert.equal(saved.refund,true);
    r.h.hurt=0;
    assert.equal(choose(r,'try0'),false);
  }
});

test('L4 offline giant preserves pending offer and streaks until one exchange or decline',()=>{
  for(const action of ['exchange0','decline']) {
    const {w,hero,move,choose,join}=fixture(), p=hero(), b=p.h.path;
    const e=Saga.tasks(1)[0];
    w.change(p,()=>{
      for(let i=0;i<25;i++) Saga.add(b,{slot:0,kind:1,power:i+1,chapter:1,rare:2});
      b.misses=6; b.dry=4; b.potions=8;
      b.jobs={0:[0,1]}; b.quests[0]=1;
      return true;
    });
    const a=w.place('metsa'),f=newFoe(e.enemy,0,0);
    f.giant=true;
    a.credit(f,p.key);
    w.leave('a');
    w.award(f,a);
    const r=join(),saved=r.h.path;
    assert.ok(r.h.xp>p.h.xp);
    assert.deepEqual([saved.potions,saved.misses,saved.dry,saved.serial,saved.quests[0]],[9,6,4,25,2]);
    assert.deepEqual(saved.offer,b.offer);
    move(r,e.giver);
    w.change(r,()=>{saved.jobs[0][1]=saved.quests[0]=3;return true});
    const rev=r.g.rev;
    assert.equal(choose(r,'job:0:0:3'),false);
    assert.equal(r.g.rev,rev);
    assert.ok(choose(r,action));
    assert.equal(choose(r,action,rev),false);
    assert.equal(saved.iron,5);
    assert.equal(saved.offer,undefined);
    assert.ok(choose(r,'job:0:0:3'));
    assert.equal(saved.serial,26);
  }
});
