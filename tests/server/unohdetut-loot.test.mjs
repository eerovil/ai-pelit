import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

const weapon=(kind,power)=>({kind,slot:0,power,rare:2,chapter:3});
test('L2 weapon change transfers ranks and compares real attacks',()=>{
  const b=Saga.fresh(), h={path:b,lvl:11,hp:80};
  b.skills[0]=10;
  Saga.add(b,weapon(1,12));
  Saga.add(b,weapon(2,16));
  assert.ok(Saga.act({},h,'use0'));
  assert.equal(h.damage,102);
  const old=[...b.skills];
  assert.ok(Saga.act({},h,'try1'));
  assert.deepEqual(Saga.hits(h),[90,254]);
  h.lvl++;
  assert.equal(Saga.act({},h,'return'),false);
  assert.ok(Saga.act({},h,'use0'));
  assert.deepEqual(b.skills,old);
  assert.equal(b.weapon,12);
  assert.equal(Saga.left(h,'skills'),1);
});

test('L1 loot distribution and dry streaks across 600,000 ordinary kills',()=>{
  let seed=824;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const counts=[],rares=[],first=[],better=[];
  let bows=0,other=0;
  for(let n=0;n<4000;n++) {
    const h=newGame().heroes[0], b=h.path, best={};
    let upgrades=0,rare=0,miss=0,dry=0;
    for(let i=1;i<=150;i++) {
      h.lvl=1+Math.floor(i/35);
      const old=b.serial;
      Saga.loot(h,'susi','metsa',1,[],false,random);
      if(old===b.serial) { assert.ok(++miss<10); continue; }
      miss=0;
      const x=b.bag.find(x=>x.id===b.serial);
      if(x?.rare===2) {
        if(!rare++) first.push(i);
        if(!x.slot) { bows++; if(x.kind!==1) other++; }
        dry=0;
      } else assert.ok(++dry<12);
      if(!x) continue;
      const k=x.kind||3+x.slot;
      if(x.power>(best[k]||0)) { best[k]=x.power; upgrades++; }
    }
    assert.ok(!b.offer && b.bag.length<=24 && b.potions<=9);
    counts.push(b.serial); rares.push(rare); better.push(upgrades);
  }
  function spread(xs) {
    xs.sort((a,b)=>a-b);
    return [.05,.5,.95].map(p=>xs[Math.floor(xs.length*p)]);
  }
  console.log('p5/50/95 finds, rares, first rare, improvements, alternate weapon fraction',
    spread(counts),spread(rares),spread(first),spread(better),other/bows);
  assert.ok(spread(counts)[1]>=27 && spread(counts)[1]<=31);
  assert.ok(first.length===4000 && spread(first)[2]<=80);
  assert.ok(other/bows>.45 && other/bows<.55);
  for(const n of [1,2,3,4,100]) {
    const kinds=new Set();
    for(let j=0;j<10;j++) {
      const h=newGame().heroes[0];
      for(let i=0;i<12;i++) Saga.roll(h,n,true,random);
      for(const x of h.path.bag) {
        assert.equal(x.chapter,n);
        kinds.add(x.kind||3+x.slot);
      }
    }
    assert.equal(kinds.size,5);
  }
});

test('L4 protect worn, rare and quest items, freeze rolls and resolve exactly once',()=>{
  const g=newGame(),h=g.heroes[0],b=h.path;
  for(let i=0;i<24;i++) Saga.add(b,weapon(1,i+1));
  assert.ok(Saga.act(g,h,'use0'));
  Saga.loot(h,'hirvi','korpi',1,[],false,()=>0);
  assert.ok(b.offer);
  const offer=b.offer, serial=b.serial;
  b.potions=1312;
  for(let i=0;i<100;i++) Saga.loot(h,'hirvi','korpi',1,[],true);
  assert.equal(b.serial,serial);
  assert.equal(b.potions,1312);
  assert.equal(Saga.act(g,h,'exchange0'),false);
  assert.ok(Saga.act(g,h,'exchange1'));
  assert.equal(b.bag[1],offer);
  assert.equal(Saga.act(g,h,'exchange1'),false);
  assert.equal(b.iron,5);
  b.potions=8;
  Saga.loot(h,'susi','metsa',1,[],false,()=>0);
  assert.equal(b.potions,9);
  assert.equal(b.serial,serial+1);
});

test('L5 clear once, interrupt queue cleanup and rejoin with new gear',()=>{
  const rows=new Map(),storage={get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v)),delete:k=>rows.delete(k)};
  const w=new SharedWorld(storage), save=pack(newGame()), join=w=>w.join('a',save,'a','haalari');
  const p=join(w), row=rows.get('reward:a'), b=row.stats.path;
  row.schema=10;
  delete b.serial;
  b.pending=1288; b.potions=1312;
  b.bag=Array.from({length:24},()=>weapon(1,12));
  b.best=[12,0,0]; b.offer=weapon(1,12);
  for(let i=0;i<1287;i++) rows.set('waiting:a:'+i,weapon(1,12));
  const q=join(w);
  assert.equal(q.h.path.bag.length,0);
  w.cleanup(q);
  assert.equal(q.h.path.cleanup,1255);
  w.change(q,()=>Saga.add(q.h.path,weapon(2,16)));
  const blocked=new SharedWorld(storage,()=>{throw Error('budget')});
  assert.throws(()=>blocked.cleanup(join(blocked)),/budget/);
  const restart=new SharedWorld(storage), r=join(restart);
  let batches=1;
  while(r.h.path.cleanup) {restart.cleanup(r); batches++;}
  assert.equal(batches,41);
  assert.equal(rows.size,1);
  assert.equal(join(restart).h.path.bag[0].power,16);
  assert.equal(r.h.path.potions,1312);
});

test('L5 returning heroes keep their fighting style and chapter strength',()=>{
  Chapters.get(2); Chapters.get(3); Chapters.get(4);
  for(const chapter of [3,4]) {
    const rows=new Map(),w=new SharedWorld({get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v))});
    const lvl=Saga.growth(chapter).level;
    const save={...pack(newGame()),lvl,maxHp:hpAt(lvl),damage:dmgAt(lvl),sword:true,open:true,fire:true};
    const join=()=>w.join('a',save,'a','',21), p=join();
    w.change(p,()=>{
      Object.assign(p.g,{chapter,q:2,first:0,seen:0});
      Saga.add(p.h.path,weapon(2,17));
      return Saga.act(p.g,p.h,'use0');
    });
    w.leave('a');
    const row=rows.get('reward:a');
    row.schema=row.stats.path.jobs?17:10;
    delete row.stats.path.serial;
    const r=join(), b=r.h.path, power=Saga.growth(chapter).gear;
    assert.deepEqual([r.g.chapter,r.g.q,r.h.lvl,Saga.kind(b)],[chapter,2,lvl,2]);
    assert.deepEqual([b.weapon,b.coat,b.charm],[power,power,power]);
    assert.equal(r.h.maxHp,hpAt(lvl)+5*power);
    assert.ok(b.renewed && b.bag.every(x=>!x.rare));
    assert.ok(w.change(r,()=>Saga.act(r.g,r.h,'renewed')));
    assert.equal(join().h.path.renewed,undefined);
  }
});

test('L3 ten effects in real swings, shots, dodges and contact',()=>{
  for(const fx of [1,2,3,4,5,6,7,8,9,10]) {
    const g=newGame(),h=g.heroes[0],b=h.path;
    g.sword=true; h.x=mid(7);
    const slot=fx<=6?0:fx<=8?1:2;
    Saga.add(b,{slot,...(slot?{}:{kind:Math.ceil(fx/2)}),power:16,chapter:3,rare:2},()=>fx%2?0:.9);
    assert.ok(Saga.act(g,h,'use0'));
    assert.equal(Saga.effect(b,slot),fx);
    const foe=(x,z)=>({...newFoe('susi',h.x+x,h.z+z),hp:1000});
    const front=foe(0,fx<=2?1:4), rear=foe(0,-1.5);
    g.foes=[front,rear,foe(2,4),foe(-2,4)];
    if(fx===8) {
      hurtHero(g,h,15,0,0,front);
      assert.equal(front.hp,1000-Math.ceil(h.damage/2));
    } else if(slot) {
      h.hp=50;
      stepHero(g,h,{dodge:true},.02);
      assert.ok(h.dodge>0);
      if(fx===7) assert.equal(h.shield,8);
      if(fx===9) assert.equal(h.hp,55);
      if(fx===10) assert.ok(h.dodgeCd<HERO.dodgeCd);
    } else {
      h.combo=1; h.comboT=.5;
      if(fx>2) g.foes.splice(1,1);
      stepHero(g,h,{hit:true,holding:false},.01);
      assert.ok(h.swing>0);
      stepHero(g,h,{},.1);
      stepShots(g,.45);
      assert.ok(front.hp<1000,"effect "+fx);
      if(fx===1) assert.ok(rear.hp<1000);
      if(fx===2) assert.equal(1000-front.hp,Math.round(h.damage*1.6)+Math.round(h.damage*.6));
      if(fx===5) assert.equal(front.slow,2);
      assert.equal(g.foes.filter(x=>x.hp<1000).length,[0,2,1,2,3,1,3][fx]);
    }
  }
});

test('L2 measured combat damage with a transferred build',()=>{
  for(const [kind,holding,damage] of [[1,false,102],[2,false,90],[2,true,254]]) {
    const g=newGame(),h=g.heroes[0],b=h.path;
    g.sword=true; h.x=mid(7); h.lvl=11; b.skills[0]=10;
    Saga.add(b,weapon(1,12)); Saga.add(b,weapon(2,16));
    Saga.act(g,h,'use0');
    if(kind===2) Saga.act(g,h,'try1');
    const f=newFoe('susi',h.x,h.z+(kind===1?1:4));
    f.hp=1000; g.foes=[f];
    for(let i=0;i<32;i++) {
      stepHero(g,h,{hit:i===0,holding},.02);
      stepShots(g,.02);
    }
    assert.equal(1000-f.hp,damage);
  }
});

test('L4 Ilpo checks distance, price and chapter cap, stale actions cannot debit twice',()=>{
  const data=new Map(),w=new SharedWorld({get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v))});
  const p=w.join('a',pack(newGame()),'a',''), b=p.h.path;
  const act=(action,rev=p.g.rev)=>{
    w.command(p,{seq:(p.seq||0)+1,rev,action});
    return p.result.ok;
  };
  w.change(p,()=>{
    b.iron=9;
    Saga.add(b,weapon(1,Saga.cap(1)-2));
    return Saga.act(p.g,p.h,'use0');
  });
  assert.equal(act('forge0'),false);
  Object.assign(p.h,{x:6.6*CELL,z:6.5*CELL});
  const rev=p.g.rev;
  assert.ok(act('forge0'));
  assert.equal(act('forge0',rev),false);
  assert.equal(b.iron,6);
  assert.ok(act('forge0'));
  assert.equal(act('forge0'),false);
  assert.equal(b.weapon,Saga.cap(1));
  assert.equal(b.iron,3);
});

test('L1 separate dry streaks force kill ten and find twelve, hunt advances on misses',()=>{
  const [a,b]=[newGame().heroes[0],newGame().heroes[0]];
  a.path.quests[0]=1;
  for(let i=0;i<9;i++) assert.equal(Saga.loot(a,'susi','metsa',1,[],false,()=>.99),false);
  assert.equal(a.path.quests[0],3);
  assert.equal(b.path.misses,0);
  assert.ok(Saga.loot(a,'susi','metsa',1,[],false,()=>.99));
  for(let i=0;i<11;i++) assert.ok(Saga.loot(a,'susi','metsa',1,[],true,()=>.99));
  assert.deepEqual(a.path.bag.map(x=>x.rare),[...Array(11).fill(0),2]);
  assert.ok(Saga.loot(b,'hirvi','korpi',1,[],false,()=>.99));
  assert.deepEqual([b.path.serial,b.path.dry,a.path.dry],[1,1,0]);
});

test('W1 skills and special follow weaker weapons, never displace equal or stronger training',()=>{
  for(const other of [1,5,7]) {
    const b=Saga.fresh(), h={path:b,lvl:20,hp:80}, g={sword:true};
    b.skills.splice(0,10,3,1,1,other,0,0,0,0,0,2);
    b.special=2;
    for(const k of [2,3,1,1]) Saga.add(b,weapon(k,12));
    const original=structuredClone(b);
    for(const i of [0,1,2,3]) {
      const before=structuredClone(b), hits=Saga.preview(h,b.bag[i]);
      assert.deepEqual(b,before);
      assert.ok(Saga.act(g,h,'use'+i));
      assert.deepEqual(Saga.hits(h),hits);
      if(i===0 && other>=5) assert.deepEqual(b.skills,original.skills);
      const start=3*(Saga.kind(b)-1);
      assert.equal(b.skills.slice(start,start+3).reduce((a,v)=>a+v),Math.max(5,other));
      assert.equal(b.skills.reduce((a,v)=>a+v),7+other);
      assert.equal(b.special,other<5?start+2:other>5 && i>=2?8:2);
    }
    assert.ok(Saga.act(g,h,'skill0'));
    assert.ok(Saga.act(g,h,'basic2'));
    assert.equal(b.skills[3],(other>5?other:3)+1);
    assert.ok(Saga.act(g,h,'use2'));
    assert.equal(b.skills[0],(other>5?other:3)+1);
    assert.ok(Saga.act(g,h,'reset'));
  }
});
