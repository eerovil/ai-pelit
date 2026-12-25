import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

Chapters.get(2);
Chapters.get(3); Chapters.get(4); Chapters.get(5);
function setup(level=16) {
  const rows=new Map();
  const w=new SharedWorld({get:key=>structuredClone(rows.get(key)),put:(key,v)=>rows.set(key,structuredClone(v))});
  const save={...pack(newGame()),lvl:level,maxHp:hpAt(level),damage:dmgAt(level),sword:true,open:true,fire:true};
  function join(key,chapter=5,step=2) {
    if(!rows.has('reward:'+key)) {
      const p=w.join(key,save,key,'',21);
      w.change(p,()=>Object.assign(p.g,{chapter,q:step,first:1,seen:1}));
      w.leave(key);
    }
    return w.join(key,save,key,'',21);
  }
  return {w,rows,join};
}
function at(p,x,z) {
  Object.assign(p.h,{x:mid(x),z:mid(z)});
  p.g.ground=new Set(Land.around(p.h));
}
function command(w,p,body) {
  w.command(p,{seq:(p.seq||0)+1,generation:p.g.generation,rev:p.g.rev,...body});
}
const story=Chapters.get(9);
function enter(w,join,key='a',first=1,mill=1) {
  const p=join(key,8,3);
  w.change(p,()=>{
    if(first===3) p.h.path.quests.fill(4,0,12);
    Object.assign(p.g,{q:4,mill,first,seen:1<<(first-1)});
    return true;
  });
  at(p,51,-362);
  command(w,p,{mz:-1});
  for(let i=0;i<24;i++) w.step(.025);
  assert.deepEqual([p.g.chapter,p.g.q],[9,0]);
  command(w,p,{});
  visit(w,p,story.prompt('koputus'));
  assert.equal(p.g.q,1);
  return p;
}
function start(w,p,s) {
  const [x,z]=Land.origins[s.area];
  at(p,x+Math.floor(s.x),z+Math.floor(s.z));
  assert.ok(fits(p.g,p.h.x,p.h.z,HERO.r),s.id);
  command(w,p,{pause:true,talk:s.id});
  assert.equal(p.talk,s.id);
}
function visit(w,p,s) {
  if(s.action) {
    const [x,z]=Land.origins[s.area];
    at(p,x+Math.floor(s.x),z+Math.floor(s.z));
    command(w,p,{pause:true,talk:s.id});
    assert.ok(!p.talk);
    command(w,p,{finish:s.id,opening:p.opening});
    assert.equal(story.group.stage(p.g,s.i),s.j);
    command(w,p,{});
    const step=n=>{for(let i=0;i<n;i++) w.step(.025);};
    const pending=()=>assert.equal(story.group.stage(p.g,s.i),s.j,s.id);
    // Keep unrelated patrols out of these isolated movement checks.
    const a=w.place('maa');
    if(s.action==='hunt') {
      step(1);
      const f=a.foes.find(f=>f.kind==='halla' && f.chapter===9);
      assert.ok(f);
      a.credit(f,p.key,1,9,[]);
      w.award(f,a);
      pending();
      a.credit(f,p.key);
      w.award(f,a);
    } else {
      const activate=w.activate;
      w.activate=()=>{};
      a.foes=[];a.spawns.clear();a.shots=[];
      Object.assign(p.h,{swing:-.01,dodge:0,hurt:0,dodgeCd:0,recovery:0});
      step(2);
      pending();
      if(s.action==='brace') {
        step(45);
        command(w,p,{mx:1});step(1);
        command(w,p,{});step(45);pending();step(36);
      } else if(s.action==='roll') {
        command(w,p,{dodge:true,roll:p.seq+1});step(1);
      } else if(s.action==='listen') {
        command(w,p,{mz:-1});step(14);
      } else {
        const ring=()=>{command(w,p,{tap:true,press:p.seq+1});step(1);};
        ring();
        if(s.action==='double') {
          step(85);ring();pending();step(16);ring();
        }
      }
      w.activate=activate;
    }
    assert.equal(story.group.stage(p.g,s.i),s.j+1,s.id);
    command(w,p,{});
    return;
  }
  start(w,p,s);
  const rev=p.g.rev;
  command(w,p,{opening:p.opening,finish:s.options?s.id+':'+s.right:s.id});
  assert.equal(p.g.rev,rev+1,s.id);
}
function help(w,p,i) {
  const before=p.h.path.iron;
  for(let j=story.group.stage(p.g,i);j<7;j++) visit(w,p,story.paths[i].targets[j]);
  assert.equal(p.h.path.iron,before+story.paths[i].iron);
}
for(let a=0;a<3;a++) for(let b=a+1;b<4;b++) for(let c=b+1;c<5;c++)
  test('K1 K2 K3 independent keys '+[c,a,b],()=>{
    const {w,rows,join}=setup(28),first=b%3+1,mill=1+(c+a)%2;
    const p=enter(w,join,'a',first,mill);
    const old=structuredClone(p.h.path.quests);
    visit(w,p,story.next(p.g,b));
    help(w,p,c); help(w,p,a);
    assert.equal(Chapters.unlocked(p.g,'9:pesä'),false);
    at(p,52,-396);
    command(w,p,{pause:true,talk:'lukko'});
    assert.ok(!p.talk);
    const stale=pack(p.g);
    help(w,p,b);
    assert.equal(p.g.q,2);
    w.leave('a');
    assert.equal(w.join('a',stale,'','',21,()=>true,true,true,8),null);
    const r=w.join('a',stale,'','',21);
    assert.deepEqual([r.g.q,r.g.first,r.g.mill],[2,first,mill]);
    visit(w,r,story.prompt('lukko'));
    assert.equal(r.g.q,3);
    const rest=[0,1,2,3,4].filter(i=>![a,b,c].includes(i));
    for(const i of rest.slice(0,a)) help(w,r,i);
    assert.equal(r.g.q,3);
    w.change(r,()=>++r.g.q);
    const scene=story.talk('rako',r.g);
    assert.equal(scene.length,story.talk('rako',r.g).filter(([,t])=>!story.paths.some(p=>p.echo===t)).length+3+a);
    visit(w,r,story.prompt('rako'));
    for(const i of rest.slice(a)) help(w,r,i);
    w.leave('a');
    const end=join('a');
    assert.equal(end.g.q,5);
    assert.equal(story.group.count(end.g),5);
    assert.deepEqual(story.talk('rako',end.g),scene);
    assert.deepEqual(end.h.path.quests,old);
    const row=rows.get('reward:a');
    assert.ok(w.validRow(row));
    row.stats.path.branches[9][0]=8;
    assert.ok(!w.validRow(row));
    delete row.stats.path.branches;
    assert.equal(join('a'),null);
  });

test('K3 personal openings expire on departure, death, stale revision, replay and replacement',()=>{
  const {w,join}=setup(28),p=enter(w,join),r=enter(w,join,'b');
  const s=story.next(p.g,0);
  start(w,p,s);
  const opening=p.opening;
  at(p,51,-366);
  command(w,p,{opening,finish:s.id});
  start(w,p,s);
  command(w,p,{opening,finish:s.id});
  start(w,p,s);
  p.h.hp=0;
  command(w,p,{opening:p.opening,finish:s.id});
  p.h.hp=p.h.maxHp;
  start(w,p,s);
  w.change(p,()=>++p.h.path.iron);
  command(w,p,{opening:p.opening,finish:s.id});
  start(w,p,s);
  start(w,r,s);
  for(const hero of [p,r]) {
    command(w,hero,{opening:hero.opening,finish:s.id});
    assert.equal(story.group.stage(hero.g,0),1);
  }
  start(w,p,story.next(p.g,0));
  const resumed=join('a');
  command(w,p,{opening:p.opening,finish:p.talk});
  assert.equal(story.group.stage(resumed.g,0),1);
  visit(w,resumed,story.next(resumed.g,0));
  const choice=story.next(resumed.g,0);
  start(w,resumed,choice);
  command(w,resumed,{opening:resumed.opening,finish:choice.id+':'+(1-choice.right)});
  assert.equal(story.group.stage(resumed.g,0),2);
});

function arena(w,join,key='a') {
  const p=enter(w,join,key);
  w.change(p,()=>{
    p.h.path.branches[9]=[7,7,7,0,0];
    return p.g.q=3;
  });
  at(p,51,-406);
  return p;
}

test('K2 the frost hunt counts both contributors, including one who reconnects, and no bystander',()=>{
  const {w,join}=setup(28);
  const a=enter(w,join),b=enter(w,join,'b'),c=enter(w,join,'c');
  for(const p of [a,b,c]) {
    w.change(p,()=>p.h.path.branches[9][3]=3);
    at(p,63,-379);
  }
  w.step(.01);
  const area=w.place('maa'),f=area.foes.find(f=>f.kind==='halla' && f.chapter===9);
  area.credit(f,a.key);
  area.credit(f,b.key,1,9,Saga.hunts(b.h.path));
  w.leave(b.key);
  f.hp=0;
  w.step(.01);
  assert.deepEqual([a,join('b'),c].map(p=>story.group.stage(p.g,3)),[4,4,3]);
});

test('K4 pursuit wins with sword, bow and rune, camping fails',()=>{
  const results=[];
  for(const kind of [1,2,3]) for(const moving of [false,true]) {
    const {w,join}=setup(28),p=arena(w,join),h=p.h,b=h.path;
    for(let slot=0;slot<3;slot++) {
      Saga.add(b,{slot,...(slot?{}:{kind}),power:Saga.growth(9).gear,rare:0,chapter:9});
      command(w,p,{action:'use'+slot});
    }
    assert.equal(Saga.kind(b),kind);
    h.hp=h.maxHp;
    w.step(.01);
    const f=w.place('maa').foes.find(o=>o.kind==='salpa');
    let i=0;
    for(;i<5400 && f.hp>0 && h.hp>0;i++) {
      const dodge=moving && !h.dodgeCd && f.st==='wind' && f.t<.22;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=moving && d>1.8;
      command(w,p,{dodge,roll:i+1,angle:f.a+Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack && d<3,hit:kind===2 && d<3,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
    }
    results.push({kind,moving,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp,step:p.g.q});
  }

  for(const r of results) assert.equal(r.step,r.moving?4:3);
});

for(const fail of [false,true]) test('K3 offline key holder and full bag share victory atomically, disk error '+fail,()=>{
  const {w,rows,join}=setup(28);
  const a=arena(w,join),b=arena(w,join,'b'),c=arena(w,join,'c');
  at(a,51,-406); at(b,51,-406);
  w.step(.01);
  const hall=w.place('maa'),bird=hall.foes.find(f=>f.kind==='salpa');
  hall.credit(bird,'a');
  hall.credit(bird,'b');
  w.change(b,()=>{
    b.h.path.branches[9][3]=7;
    for(let i=0;i<25;i++) Saga.add(b.h.path,{slot:1,rare:2,power:i+1,chapter:9});
    return true;
  });
  const offer=structuredClone(b.h.path.offer);
  assert.ok(offer);
  w.leave('b');
  bird.hp=0;
  if(fail) {
    w.transaction=fn=>{
      const before=structuredClone(rows);
      try { return fn(); }
      catch(e) { rows.clear(); for(const [k,v] of before) rows.set(k,v); throw e; }
    };
    const put=w.storage.put;
    w.storage.put=(k,v)=>{ if(k==='reward:b') throw Error('disk'); put(k,v); };
    assert.throws(()=>w.step(.01),/disk/);
  } else w.step(.01);
  for(const key of ['a','b']) assert.equal(rows.get('reward:'+key).stats.story.step,fail?3:4);
  assert.equal(c.g.q,3);
  const path=rows.get('reward:b').stats.path;
  assert.deepEqual(path.offer,offer);
  assert.deepEqual(path.branches[9],[7,7,7,7,0]);
});

const moon=Chapters.get(10);
function cross(w,join,key='a',first=1,mill=1) {
  const p=enter(w,join,key,first,mill);
  w.change(p,()=>{
    Object.assign(p.h.path,{branches:{9:[7,7,7,0,0]},witnesses:7});
    return p.g.q=5;
  });
  at(p,51,-414);
  command(w,p,{mz:-1});
  for(let i=0;i<24;i++) w.step(.025);
  command(w,p,{});
  assert.deepEqual([p.g.chapter,p.g.q],[10,0]);
  return p;
}

test('M1 all endings retain two playable village stories from the first moon step',()=>{
  for(const first of [1,2,3]) for(const mill of [1,2]) {
    const {w,join}=setup(31),p=cross(w,join,'a',first,mill);
    const saved=pack(p.g);
    w.leave('a');
    assert.equal(w.join('a',saved,'','',21,()=>true,true,true,9),null);
    const r=join('a');
    assert.equal(r.g.rest.area,'10:tie');
    help(w,r,3);
    help(w,r,4);
    assert.deepEqual([r.g.chapter,r.g.q,r.g.first,r.g.mill,r.h.path.witnesses],[10,0,first,mill,7]);
    assert.deepEqual(r.h.path.branches[9],[7,7,7,7,7]);
  }
});

test('M2 M3 both flames share light and both heroes light the wick, without saving light',()=>{
  const {w,join}=setup(31),a=cross(w,join),b=cross(w,join,'b');
  for(const p of [a,b]) {
    start(w,p,moon.steps[0]);
    command(w,p,{opening:p.opening,finish:'kuu0'});
    at(p,46,-423);
    p.oil=50;
    command(w,p,{mx:1});
  }
  const rev=a.g.rev;
  w.step(.05);
  assert.equal(a.h.flame,b.h.flame);
  assert.ok(a.h.flame>85 && a.oil<50);
  const spend=50-a.oil;
  for(const p of [a,b]) command(w,p,{tap:true,press:p.seq+1});
  w.step(.025);
  for(const p of [a,b]) {
    assert.equal(p.g.q,2);
    assert.equal(p.oil,100);
  }
  assert.equal(a.g.rev,rev+1);
  w.leave('b');
  assert.equal(join('b').g.q,2);
  at(a,43,-423);
  a.h.swing=0;
  a.oil=50;
  command(w,a,{mx:-1});
  w.step(.05);
  assert.ok(a.h.flame<58 && 50-a.oil>spend);
  assert.equal(a.g.rev,rev+1);
  command(w,a,{});
  for(let i=0;i<100;i++) w.step(.025);
  assert.equal(a.h.flame,100);
});

test('M4 catching the breath wins with sword, bow and rune, camping fails',()=>{
  const results=[];
  for(const kind of [1,2,3]) for(const moving of [false,true]) {
    const {w,join}=setup(31),p=cross(w,join),h=p.h,b=h.path;
    w.change(p,()=>p.g.q=moon.bossStep);
    at(p,51,-460);
    for(let slot=0;slot<3;slot++) {
      Saga.add(b,{slot,...(slot?{}:{kind}),power:Saga.growth(10).gear,rare:0,chapter:10});
      command(w,p,{action:'use'+slot});
    }
    assert.equal(Saga.kind(b),kind);
    h.hp=h.maxHp;
    w.step(.01);
    const f=w.place('maa').foes.find(o=>o.kind==='nielu');
    let i=0;
    for(;i<5400 && f.hp>0 && h.hp>0;i++) {
      const dodge=moving && !h.dodgeCd && f.st==='wind' && f.t<.22;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=moving && d>1.8;
      command(w,p,{dodge,roll:i+1,angle:f.a+Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack && d<3,hit:kind===2 && d<3,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
    }
    results.push({kind,moving,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp,step:p.g.q});
  }

  for(const r of results) assert.equal(r.step,moon.bossStep+Number(r.moving),JSON.stringify(results));
});

test('M5 both side stories can be finished after finding the spark',()=>{
  const {w,join}=setup(31),p=cross(w,join);
  w.change(p,()=>p.g.q=moon.last);
  for(const e of Saga.tasks(10)) {
    for(let i=0;i<4;i++) {
      const j=Saga.job(e,p.h.path,p.h.lvl);
      if(j.q===4) break;
      at(p,34+Math.floor(j.target.x),-454+Math.floor(j.target.z));
      if(j.doing && e.type==='tracks') w.step(.01);
      else command(w,p,{action:j.action});
    }
    assert.equal(p.h.path.quests[e.index],4);
  }
  w.leave('a');
  const r=join('a');
  assert.equal(r.g.q,moon.last);
  assert.deepEqual(r.h.path.quests.slice(27,29),[4,4]);
});

test('M4 two lethal swings on the same step both earn the spark',()=>{
  const {w,join}=setup(31),party=[cross(w,join),cross(w,join,'b')];
  for(const p of party) {
    w.change(p,()=>p.g.q=moon.bossStep);
    at(p,51,-460);
  }
  w.step(.01);
  const f=w.place('maa').foes.find(o=>o.kind==='nielu');
  Object.assign(f,{st:'rest',t:2,hp:1});
  for(const p of party) {
    Object.assign(p.h,{gleam:true,x:f.x,z:f.z+1});
    command(w,p,{tap:true,press:p.seq+1});
  }
  for(let i=0;i<20;i++) w.step(.02);
  assert.deepEqual(party.map(p=>p.g.q),[33,33]);
});

const lake=Chapters.get(11);
function skate(w,join,key='a',first=1,mill=1) {
  const p=cross(w,join,key,first,mill);
  w.change(p,()=>p.g.q=moon.last);
  at(p,51,-470);
  command(w,p,{mz:-1});
  for(let i=0;i<24;i++) w.step(.025);
  command(w,p,{});
  assert.deepEqual([p.g.chapter,p.g.q],[11,0]);
  return p;
}

test('F1 F2 F4 cross from both mill endings and every river, keep the old hero and finish jobs',()=>{
  for(const first of [1,2,3]) for(const mill of [1,2]) {
    const {w,join}=setup(34),p=skate(w,join,'a',first,mill);
    const saved=pack(p.g),path=structuredClone(p.h.path);
    w.leave('a');
    assert.equal(w.join('a',saved,'','',21,()=>true,true,true,10),null);
    const r=join('a');
    assert.equal(r.g.rest.area,'11:selka');
    assert.deepEqual([r.g.chapter,r.g.q,r.g.first,r.g.mill,r.h.path.witnesses],[11,0,first,mill,7]);
    assert.deepEqual(r.h.path.skills,path.skills);
    assert.deepEqual(r.h.path.bag,path.bag);
    assert.equal(r.h.path.iron,path.iron);
    Chapters.get(9); // Load the village before teleporting back from a distant fire.
    help(w,r,3);
    help(w,r,4);
    assert.equal(r.h.path.witnesses,7);
    assert.match(lake.talk(lake.spots[2].id,r.g)[0][1],/^Aune/);
    const lines=lake.talk(lake.spots.at(-1).id,r.g).flat().join(' ');
    assert.ok(lines.includes(['','päästit','kysymyksen','valitsi'][first]));
    assert.ok(lines.includes(mill===1?'valvomaan':'Sampo jäi'));
    w.change(r,()=>r.g.q=lake.last);
    for(const e of Saga.tasks(11)) {
      for(let i=0;i<4;i++) {
        const j=Saga.job(e,r.h.path,r.h.lvl);
        if(j.q===4) break;
        at(r,25+Math.floor(j.target.x),-524+Math.floor(j.target.z));
        if(j.doing && e.type==='tracks') w.step(.01);
        else command(w,r,{action:j.action});
      }
      assert.equal(r.h.path.quests[e.index],4);
    }
    at(r,51,-471);
    command(w,r,{mz:1});
    for(let i=0;i<20;i++) w.step(.025);
    assert.equal(Land.here(r.g),'10:pirtti');
    w.leave('a');
    assert.equal(join('a').g.q,lake.last);
  }
});

test('F3 F4 play through alone with each weapon, then two skaters in one world',()=>{
  for(const kinds of [[1],[2],[3],[1,2]]) {
    const {w,join}=setup(34);
    const party=kinds.map((kind,i)=>{
      const p=skate(w,join,'hero'+i);
      Saga.add(p.h.path,{slot:0,kind,power:Saga.growth(11).gear,rare:0,chapter:11});
      command(w,p,{action:'use0'});
      assert.equal(Saga.kind(p.h.path),kind);
      return p;
    });
    let helped=0;
    for(let i=0;i<420*20 && party.some(p=>p.g.q!==lake.last);i++) {
      for(const p of party) {
        const {g,h}=p,s=lake.steps[g.q];
        if(!s) continue;
        g.serverTime=w.clock;
        const to=lake.target(g),dx=to.x-h.x,dz=to.z-h.z,d=Math.hypot(dx,dz)||1;
        if(!s.action && d<1.6) {
          command(w,p,{pause:true,talk:s.id});
          command(w,p,{opening:p.opening,finish:s.id});
          continue;
        }
        const act=w.clock%8>5.6 && d<2.5;
        const move=d>2 || !s.action || act;
        command(w,p,{mx:move?dx/d:0,mz:move?dz/d:0,blocks:Land.around(h),
          dodge:act && s.action==='r',roll:i+1,tap:act && s.action==='h' && i%4===0,press:i+1});
      }
      w.step(.05);
      if(party.every(p=>p.h.tow)) helped++;
    }
    for(const p of party) assert.equal(p.g.q,lake.last,JSON.stringify([kinds,p.g.q,p.h.x,p.h.z]));
    if(kinds.length>1) assert.ok(helped>100);
    assert.ok(w.clock>=245);
    console.log('Lake',kinds,w.clock,helped/20);
  }
});

test('F4 late join, two moving skaters widen a pass and both keep credit after reconnect',()=>{
  for(const order of [['a','b'],['b','a']]) {
    const {w,join}=setup(34);
    const a=skate(w,join,order[0]);
    w.change(a,()=>a.g.q=1);
    const goal=lake.aim(lake.steps[1],1);
    Object.assign(a.h,goal);
    command(w,a,{blocks:Land.around(a.h)});
    w.clock=13;
    for(let i=0;i<60;i++) w.step(.05);
    assert.equal(a.g.q,1);
    const b=skate(w,join,order[1]);
    w.change(b,()=>b.g.q=1);
    const next=lake.aim(lake.steps[1],3);
    w.clock=29;
    for(const [p,offset] of [[a,5],[b,9]]) {
      Object.assign(p.h,{x:next.x-offset,z:next.z});
      command(w,p,{mx:1,blocks:Land.around(p.h)});
    }
    for(let i=0;i<8;i++) w.step(.05);
    assert.ok(a.h.tow && b.h.tow);
    for(let i=0;i<3;i++) w.step(.05);
    assert.deepEqual([a.g.q,b.g.q],[2,2]);
    a.h.hp=0;
    for(let i=0;i<50;i++) w.step(.05);
    assert.ok(a.h.hp>0 && !a.h.tow && !a.glide);
    for(const p of [a,b]) {
      w.leave(p.key);
      assert.equal(join(p.key).g.q,2);
    }
  }
});

test('F4 a missing or stale row, or interruption during a shared save, pays nobody',()=>{
  for(const failure of ['missing','stale','second write']) {
    const {w,rows,join}=setup(34),party=[skate(w,join),skate(w,join,'b')];
    for(const p of party) w.change(p,()=>p.g.q=1);
    if(failure==='missing') rows.delete('reward:b');
    if(failure==='stale') rows.get('reward:b').rev++;
    const before=structuredClone(rows);
    let writes=0;
    w.storage.put=(key,row)=>{
      if(++writes===2) throw Error('interrupted');
      rows.set(key,row);
    };
    w.transaction=(fn,count)=>{
      assert.equal(count,2);
      try { return fn(); }
      catch(e) { rows.clear(); for(const [k,v] of before) rows.set(k,v); throw e; }
    };
    assert.throws(()=>w.together(party,p=>lake.finish(p,6)),failure==='second write'?/interrupted/:/Stale/);
    assert.equal(writes,failure==='second write'?2:0);
    assert.deepEqual(rows,before);
  }
});

const morning=Chapters.get(12);
function dawn(w,join,key='a',first=1,mill=1) {
  const p=skate(w,join,key,first,mill);
  w.change(p,()=>p.g.q=lake.last);
  at(p,51,-524);
  command(w,p,{mz:-1});
  for(let i=0;i<24;i++) w.step(.025);
  command(w,p,{});
  assert.deepEqual([p.g.chapter,p.g.q,p.g.rest.area],[12,0,'12:aamu']);
  return p;
}

test('A B D weave alone with all weapons and together into two mornings',()=>{
  for(const kinds of [[1],[2],[3],[1,2]]) {
    const {w,join}=setup(37);
    const party=kinds.map((kind,i)=>{
      const p=dawn(w,join,'hero'+i);
      Saga.add(p.h.path,{slot:0,kind,power:Saga.growth(11).gear,rare:0,chapter:11});
      command(w,p,{action:'use0'});
      assert.equal(Saga.kind(p.h.path),kind);
      return p;
    });
    let helped=0;
    const began=w.clock;
    for(let i=0;i<410*20 && party.some(p=>!p.g.sun);i++) {
      for(const [j,p] of party.entries()) {
        const {g,h}=p,s=morning.steps[g.q];
        if(!s) continue;
        const to=morning.target(g),dx=to.x-h.x,dz=to.z-h.z,d=Math.hypot(dx,dz)||.01;
        if((s.action==='talk'||s.action==='choose') && d<1.6) {
          command(w,p,{pause:true,talk:s.id});
          if(s.action==='choose') command(w,p,{action:'ending:'+p.ferry+':'+(j+1)});
          else command(w,p,{opening:p.opening,finish:s.id});
          continue;
        }
        const move=d>1.65 || !['hush','hit'].includes(s.action);
        command(w,p,{mx:move?dx/d:0,mz:move?dz/d:0,blocks:Land.around(h),
          dodge:d<1.7 && s.action==='roll',roll:i+1,tap:d<1.7 && s.action==='hit' && i%4===0,press:i+1});
      }
      w.step(.05);
      if(party.every(p=>p.h.paired)) helped++;
    }
    for(const [j,p] of party.entries()) {
      assert.equal(p.g.sun,j+1,JSON.stringify([kinds,p.g.q,p.h.x,p.h.z]));
      const path=structuredClone(p.h.path);
      w.leave(p.key);
      const r=join(p.key);
      assert.deepEqual([r.g.sun,r.g.q,r.h.path],[j+1,morning.last,path]);
      at(r,51,-525);
      command(w,r,{mz:1});
      for(let i=0;i<20;i++) w.step(.025);
      assert.equal(Land.here(r.g),'11:selka');
    }
    if(kinds.length>1) assert.ok(helped>100);
    assert.ok(w.clock-began>=245);
    console.log('Dawn',kinds,w.clock-began,helped/20);
  }
});

test('C original witnesses, later help, river, mill and both unfinished errands',()=>{
  for(const first of [1,2,3]) for(const mill of [1,2]) {
    const {w,join}=setup(37),p=dawn(w,join,'a',first,mill);
    Chapters.get(9); // Load the distant village before moving there directly.
    help(w,p,3);
    const lines=i=>morning.talk(morning.spots[i].id,p.g).flat().join(' ');
    assert.match(lines(0),/Aune.*Ilpo.*Meri/);
    assert.doesNotMatch(lines(0),/Vilja|Otava/);
    assert.match(lines(1),/Vilja/);
    assert.match(lines(2),[/^$/,/mennä/,/kotimatkalla/,/valitsen/][first]);
    assert.match(lines(3),mill===1?/vartijoita/:/Sampo jäi/);
    w.change(p,()=>Object.assign(p.g,{q:morning.last,sun:mill}));
    for(const e of Saga.tasks(12)) {
      for(let i=0;i<4;i++) {
        const j=Saga.job(e,p.h.path,p.h.lvl);
        if(j.q===4) break;
        at(p,16+Math.floor(j.target.x),-604+Math.floor(j.target.z));
        if(j.doing && e.type==='tracks') w.step(.01);
        else command(w,p,{action:j.action});
      }
      assert.equal(p.h.path.quests[e.index],4);
    }
  }
});

test('E the open rock survives a fall and reconnect. Only a fresh answer counts',()=>{
  const {w,join,rows}=setup(37),p=dawn(w,join);
  w.change(p,()=>p.g.q=morning.last-1);
  p.h.hp=0;
  w.step(.05);
  assert.ok(p.g.down);
  for(let i=0;i<100;i++) w.step(.05);
  assert.equal(p.g.q,17);
  start(w,p,morning.steps[17]);
  const old=p.ferry,save=pack(p.g);
  w.leave('a');
  const r=join('a');
  start(w,r,morning.steps[17]);
  const token=r.ferry;
  command(w,r,{action:'ending:'+old+':1'});
  assert.equal(r.ferry,token);
  command(w,r,{action:'ending:'+token+':2'});
  command(w,r,{action:'ending:'+token+':1'});
  w.leave('a');
  assert.equal(w.join('a',save,'','',21,()=>true,true,true,11),null);
  const resumed=w.join('a',save,'','',21);
  assert.equal(resumed.g.sun,2);
  assert.deepEqual(morning.talk('muisto',resumed.g).map(pair=>pair[1]),morning.endings[1].lines);
  w.leave('a');
  const row=rows.get('reward:a');
  delete row.stats.story.sun;
  assert.equal(w.join('a',save,'','',21),null);
  assert.equal(unpack({...save,story:{...save.story,sun:1}}),null);
});

test('B D moving companions widen the glide in either order, even after their own ending',()=>{
  for(const order of [['a','b'],['b','a']]) for(const sun of [0,1,2]) {
    const {w,join}=setup(37);
    const party=order.map(key=>dawn(w,join,key));
    for(const p of party) {
      w.change(p,()=>p.key==='b' && sun?Object.assign(p.g,{q:18,sun}):p.g.q=2);
      at(p,79,-540);
      p.h.x-=3;
      command(w,p,{});
    }
    const rev=party.map(p=>p.g.rev);
    for(let i=0;i<60;i++) w.step(.05);
    assert.deepEqual(party.map(p=>p.g.rev),rev);
    for(const p of party) command(w,p,{mx:1});
    w.step(.05);
    for(const [i,p] of party.entries()) {
      assert.ok(p.h.paired);
      const done=p.key==='b' && sun;
      assert.equal(p.g.q,done?18:3);
      assert.equal(p.g.rev,rev[i]+(done?0:1));
    }
  }
});

test('B both mornings share one wolf after the choice',()=>{
  const {w,join}=setup(37),party=[dawn(w,join),dawn(w,join,'b')];
  for(const [i,p] of party.entries()) {
    w.change(p,()=>Object.assign(p.g,{q:morning.last,sun:i+1}));
    at(p,20,-590);
  }
  w.step(.01);
  const a=w.place('maa'),wolf=a.foes.find(f=>f.chapter===12 && f.kind==='susi');
  assert.ok(wolf);
  for(const p of party) {
    Object.assign(p.h,{x:wolf.x,z:wolf.z+1});
    command(w,p,{tap:true,press:p.seq+1});
  }
  const hp=wolf.hp;
  for(let i=0;i<12;i++) w.step(.02);
  assert.ok(wolf.hp<hp);
  for(const [i,p] of party.entries()) {
    assert.equal(w.snapshot(p).others.length,1);
    assert.equal(w.snapshot(p).save.story.sun,i+1);
    assert.ok(a.credit && w.credit.get(wolf)?.has(p.key));
  }
});

test('D a menu cannot complete either listening scene',()=>{
  for(const s of morning.steps.filter(s=>s.action==='hush')) {
    const {w,join}=setup(37),p=dawn(w,join);
    w.change(p,()=>p.g.q=s.q);
    Object.assign(p.h,morning.point(s),{vx:0,vz:0});
    p.g.ground=new Set(Land.around(p.h));
    command(w,p,{pause:true});
    for(let i=0;i<40;i++) w.step(.05);
    assert.equal(p.g.q,s.q);
    command(w,p,{});
    for(let i=0;i<30;i++) w.step(.05);
    assert.equal(p.g.q,s.q+1);
  }
});

function grove(w,join,key='a',first=1,mill=1,sun=1) {
  const p=dawn(w,join,key,first,mill);
  w.change(p,()=>Object.assign(p.g,{q:morning.last,sun}));
  at(p,51,-604);
  command(w,p,{mz:-1});
  for(let i=0;i<24;i++) w.step(.025);
  command(w,p,{});
  assert.deepEqual([p.g.chapter,p.g.q,p.g.rest.area],[13,0,'13:lehto']);
  return p;
}

test('F1 all twelve histories cross the forest edge and reconnect intact',()=>{
  for(const first of [1,2,3]) for(const mill of [1,2]) for(const sun of [1,2]) {
    const {w,join}=setup(40),p=grove(w,join,'a',first,mill,sun);
    const path=structuredClone(p.h.path);
    w.leave(p.key);
    const r=join(p.key);
    assert.deepEqual([r.g.first,r.g.mill,r.g.sun,r.h.path],[first,mill,sun,path]);
  }
});

test('F4 forest forks keep blue for moss and red for rolling from either side',()=>{
  const c=Chapters.get(13);
  const forks=c.steps.flatMap((s,q)=>s.fork?[q]:[]);
  assert.equal(forks.length,2);
  for(const q of forks) for(const side of ['d','s']) {
    const {x,z}=c.steps[q].points.find(t=>t.act===side);
    const g={chapter:13,q,heroes:[{x,z}]};
    assert.equal(c.target(g).act,side);
    assert.deepEqual(c.next(g).map(t=>t.act),['s','d']);
  }
});

test('F2 F4 forest solo all weapons and a pair, no optional jobs',()=>{
  const c=Chapters.get(13);
  for(const kinds of [[1],[2],[3],[1,3]]) {
    const {w,join}=setup(40);
    const party=kinds.map((kind,i)=>{
      const p=grove(w,join,'hero'+i);
      Saga.add(p.h.path,{slot:0,kind,power:Saga.growth(12).gear,rare:0,chapter:12});
      command(w,p,{action:'use0'});
      assert.equal(Saga.kind(p.h.path),kind);
      return p;
    });
    let calls=0;
    const began=w.clock;
    for(let i=0;i<440*20 && party.some(p=>p.g.q<c.last);i++) {
      for(const [j,p] of party.entries()) {
        const {g,h}=p,s=c.scene(g);
        if(!s) continue;
        const caller=s.gate && (j===1 || party.length===1 && !h.forest?.open);
        const t=caller?s.bird:c.next(g)[0],dx=t.x-h.x,dz=t.z-h.z,d=Math.hypot(dx,dz)||.01;
        if(s.lines && d<1.6) {
          const id=c.spots.find(o=>o.q===g.q).id;
          command(w,p,{pause:true,talk:id});
          command(w,p,{opening:p.opening,finish:id});
          continue;
        }
        const rush=h.forest?.phase==='rush',hit=caller || t.act==='h' || h.forest?.phase==='open';
        if(rush && d===.01) {command(w,p,{mz:-1}); continue;}
        const wait=s.gate && !caller && !h.forest?.open && d<5;
        const k=wait?0:rush?(d<5?-1:0):hit && d<1.6?0:t.act==='s' && d<4?.45:1;
        if(caller && d<1.6) calls++;
        command(w,p,{mx:k*dx/d,mz:k*dz/d,blocks:Land.around(h),
          dodge:t.act==='d' && d<1.7,roll:i+1,tap:hit && d<1.6 && i%4===0,press:i+1});
      }
      w.step(.05);
      assert.ok(party.every(p=>!p.g.down));
    }
    console.log('Forest',kinds,w.clock-began,calls);
    for(const {g,h} of party)
      assert.equal(g.q,c.last,JSON.stringify([kinds,g.q,h.forest,h.x/CELL,h.z/CELL,c.target(g)]));
    assert.ok(w.clock-began>=245 && calls);
    const [hero]=party;
    const earned=structuredClone(hero.h.path);
    w.leave(hero.key);
    const back=join(hero.key);
    assert.equal(back.g.q,c.last);
    assert.deepEqual(back.h.path,earned);
    assert.ok(c.spots.find(s=>s.id==='muistopuu').active(back.g));
    assert.equal(c.heard(back.g,c.stump.id),false);
  }
});

const wood=Chapters.get(13);
const passage=wood.steps.findIndex(s=>s.gate);
function byEar(w,p,dx=0,dz=5) {
  w.change(p,()=>p.g.q=passage);
  Object.assign(p.h,wood.steps[passage].gate);
  p.h.x+=dx; p.h.z+=dz;
  p.g.ground=new Set(Land.around(p.h));
}

test('F2 forest listens before crossings, shares once and forgets departing helpers',()=>{
  for(const order of ['abcd','dcba']) for(const drop of ['stay','pause','leave','death','rollback']) {
    const {w,rows,join}=setup(40);
    const {a,b,c,d}=Object.fromEntries([...order].map(k=>[k,grove(w,join,k)]));
    for(const p of [a,b]) {
      byEar(w,p);
      command(w,p,{mz:-1});
    }
    byEar(w,c,-8,0);
    command(w,c,{tap:true,press:1});
    byEar(w,d);
    w.step(.05);
    assert.deepEqual(a.h.forest.helpers,[c.id]);
    if(drop==='leave') w.leave(c.key);
    if(drop==='death') c.h.hp=0;
    if(drop==='pause') command(w,c,{pause:true});
    const revs=[a,b,c,d].map(p=>p.g.rev);
    if(drop==='rollback') {
      const put=w.storage.put;
      let writes=0;
      w.storage.put=(key,value)=>{
        if(++writes===2) throw Error('disk');
        put(key,value);
      };
      w.transaction=(fn,count)=>{
        const snap=structuredClone(rows);
        try { return fn(); }
        catch(e) {
          assert.equal(count,3);
          for(const [k,v] of snap) rows.set(k,v);
          throw e;
        }
      };
      assert.throws(()=>{for(let i=0;i<14;i++) w.step(.05);},/disk/);
      assert.equal(writes,2);
    } else for(let i=0;i<14;i++) w.step(.05);
    for(const [i,p] of [a,b,c,d].entries()) {
      const credit=Number(i<3 && drop==='stay');
      const row=rows.get('reward:'+p.key);
      assert.equal(row.stats.story.step,passage+credit,order+drop+p.key);
      assert.equal(row.rev,revs[i]+credit);
      w.leave(p.key);
      assert.equal(join(p.key).g.q,passage+credit);
    }
  }
});

test('F2 forest quiet pass never credits onlookers, loud approach has a local retry',()=>{
  const {w,join}=setup(40),a=grove(w,join),b=grove(w,join,'b');
  byEar(w,a);
  byEar(w,b,-8,0);
  command(w,a,{mz:-1});
  for(let i=0;i<15;i++) w.step(.05);
  assert.ok(a.h.forest.alert);
  assert.equal(a.g.q,passage);
  command(w,a,{mz:1});
  for(let i=0;i<15;i++) w.step(.05);
  command(w,b,{tap:true,press:1});
  command(w,a,{mz:-.5});
  for(let i=0;i<30;i++) w.step(.05);
  assert.deepEqual([a.g.q,b.g.q],[passage+1,passage]);
});

test('F3 forest errands check volume even with a direct action and a rejoin',()=>{
  const {w,join}=setup(40);
  let p=grove(w,join);
  for(const e of Saga.tasks(13)) {
    for(let i=0;i<4;i++) {
      const j=Saga.job(e,p.h.path,p.h.lvl);
      assert.equal(j.q,i);
      at(p,16+Math.floor(j.target.x),-736+Math.floor(j.target.z));
      command(w,p,{action:j.action});
      if(j.doing) {
        const broken=structuredClone(p.h.path);
        delete broken.jobs[e.index];
        assert.equal(Saga.valid(broken,p.h.lvl),false);
        const quiet=j.target.volume.includes(1);
        command(w,p,{mx:quiet?1:.4});
        w.step(.05);
        assert.equal(p.h.path.quests[e.index],i);
        command(w,p,{mx:quiet?.4:1});
        w.step(.05);
        w.leave(p.key);
        p=join(p.key);
      }
    }
    assert.equal(p.h.path.quests[e.index],4);
    assert.ok(p.h.path.bag.some(o=>o.name===e.reward));
  }
  byEar(w,p);
  command(w,p,{mz:-1});
  for(let i=0;i<15;i++) w.step(.05);
  assert.equal(p.g.q,passage+1);
});

test('F4 forest echo punishes stationary attacks and discards an earlier opening',()=>{
  const {w,join}=setup(40),p=grove(w,join);
  const q=wood.steps.findIndex(s=>s.points[0].act==='e');
  w.change(p,()=>p.g.q=q);
  const t=wood.target(p.g);
  Object.assign(p.h,t);
  p.g.ground=new Set(Land.around(p.h));
  const hp=p.h.hp;
  command(w,p,{tap:true,hit:true,press:1});
  for(let i=0;i<42;i++) w.step(.05);
  assert.ok(p.h.hp<hp && p.g.q===q);
  command(w,p,{mx:1});
  for(let i=0;i<26;i++) w.step(.05);
  command(w,p,{});
  for(let i=0;i<15;i++) w.step(.05);
  assert.equal(p.h.forest.phase,'open');
  const cycle=p.cycle;
  for(let i=0;i<90;i++) w.step(.05);
  Object.assign(p.h,t);
  command(w,p,{mx:-.7});
  for(let i=0;i<41;i++) w.step(.05);
  assert.equal(p.h.forest.phase,'open');
  assert.equal(wood.contact(p,t.x,t.z,1,cycle),false);
  p.h.hp=0;
  w.step(.05);
  assert.ok(!p.h.forest && p.g.down);
  w.leave(p.key);
  assert.equal(join(p.key).g.q,q);
});
