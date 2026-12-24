import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

const weapon=(kind,power)=>({kind,slot:0,power,rare:2,chapter:3});
test('L2 reversible trial transfers ranks and compares real attacks',()=>{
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
  assert.equal(Saga.act({},h,'reset'),false);
  assert.ok(Saga.act({},h,'return'));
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
    const h=newGame().heroes[0], b=h.path;
    for(let i=0;i<120;i++) Saga.roll(h,n,true,false,random);
    assert.equal(new Set(b.bag.map(x=>x.kind||3+x.slot)).size,5);
    assert.ok(b.bag.every(x=>x.chapter===n));
  }
});

test('L4 protect worn, rare and quest items, freeze rolls and resolve exactly once',()=>{
  const g=newGame(),h=g.heroes[0],b=h.path;
  for(let i=0;i<24;i++) Saga.add(b,weapon(1,i+1));
  assert.ok(Saga.act(g,h,'use0'));
  Saga.loot(h,'hirvi','korpi',1);
  if(!b.offer) Saga.add(b,weapon(2,32));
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
