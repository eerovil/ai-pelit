import test from 'node:test';
import assert from 'node:assert/strict';
import { SharedWorld, Budget, WorldSession, TEST_HERO } from '../../rooms/unohdetut.js';

const readings={workers:0,reads:0,writes:0,bytes:0};
function setup() {
  const data = new Map();
  const storage = {
    get: k => structuredClone(data.get(k)),
    put: (k,v) => data.set(k,structuredClone(v)),
  };
  return {data, storage, w:new SharedWorld(storage)};
}
const save = (area='korpi') => ({v:1, q:6, sword:true, fire:true, open:true, met:[], lvl:3, xp:12, rest:{area,x:23.75,z:46}});
function join(w,id,s=save()) {
  return w.join(id,s,'Testi','haalari');
}

test('A1 A2 A5 shared boss credits each fighter once across disconnect and restart', () => {
  const {w,storage}=setup();
  const a=join(w,'a'), b=join(w,'b'), c=join(w,'c');
  const g=w.places.korpi, boss=g.foes.find(f=>f.kind==='hirvi');
  boss.st='stun'; boss.t=5; boss.hp=90;
  for (const p of [a,b]) {
    Object.assign(p.h,{x:boss.x,z:boss.z+1});
    p.input={hit:true};
    for(let i=0;i<9;i++) w.step(1/60);
    if(p===a) {
      assert.ok(boss.hp>0 && boss.hp<90);
      w.leave('a');
    }
  }
  assert.deepEqual(w.snapshot(b).fx.filter(e=>e[0]==='fell'),[['fell',boss.x,boss.z,'hirvi',boss.life]]);
  assert.ok(boss.life);
  assert.equal(c.g.q,6);
  assert.equal(c.h.xp,12);
  assert.equal(c.h.path.potions,0);
  assert.equal(b.g.q,7);
  const restarted=new SharedWorld(storage);
  for (const id of ['a','b']) {
    const p=join(restarted,id);
    assert.deepEqual([p.g.q,p.h.lvl,p.h.xp,p.g.area],[7,4,2,'kyla']);
    const again=join(restarted,id,restarted.snapshot(p).save);
    assert.deepEqual([again.g.q,again.h.lvl,again.h.xp],[7,4,2]);
    assert.equal(again.h.path.potions,1);
  }
});

test('A4 A8 reservations survive crashes and shrink with measured account use',()=>{
  const {storage,data}=setup(), now=Date.UTC(2026,11,24,1);
  const meter=new Budget(storage);
  assert.equal(meter.check(now,20),'unknown');
  meter.update({...readings,at:now,requests:0,duration:0},now);
  assert.equal(meter.check(now,20),'ok');
  const first=data.get('day');
  const next=new Budget(storage);
  assert.equal(next.check(now+1,20),'ok');
  assert.ok(data.get('day').units>first.units && data.get('day').ms>first.ms);
  next.update({...readings,at:now+2,requests:79999,duration:0},now+2);
  assert.equal(next.check(now+2,1),'closed');
  const midnight=Date.UTC(2026,11,25);
  assert.equal(next.check(midnight,20),'unknown');
  next.update({...readings,at:midnight,requests:0,duration:0},midnight);
  assert.equal(next.check(midnight,20),'ok');
  assert.equal(next.check(midnight+7200000,1),'unknown');
});

test('A6 a fall, conversation and a second objective do not pause another hero',()=>{
  const {w}=setup();
  const a=join(w,'a'), b=join(w,'b');
  a.h.hp=0;
  b.input={mx:1};
  const x=b.h.x;
  w.step(1/60);
  assert.ok(a.g.down>0 && b.h.x>x);
  assert.equal(b.g.down,0);
  w.command(b,{pause:true,talk:'lyyli',seq:1});
  assert.equal(b.paused,false);
  for(let i=0;i<140;i++) w.step(1/60);
  assert.equal(a.h.hp,a.h.maxHp);
  assert.equal(a.g.down,0);
  assert.equal(a.h.x,a.g.rest.x);
  const c=join(w,'c',{...save('kyla'),rest:{area:'kyla',x:11.25,z:28.75},q:0,sword:false,fire:false});
  assert.equal(c.g.q,0);
  assert.equal(a.g.q,6);
});

test('A5 failed second award rolls back the first',()=>{
  const {storage,data}=setup();
  const w=new SharedWorld(storage,fn=>{
    const before=structuredClone(data);
    try { fn(); } catch(e) { data.clear(); for(const [k,v] of before) data.set(k,v); throw e; }
  });
  const a=join(w,'a'), b=join(w,'b');
  const g=w.places.korpi, f=g.foes.find(o=>o.kind==='hirvi');
  g.credit(f,a.key); g.credit(f,b.key);
  const put=storage.put;
  storage.put=(k,v)=>{ if(k==='reward:b') throw Error('disk'); put(k,v); };
  f.hp=0;
  assert.throws(()=>w.step(1/60),/disk/);
  assert.equal(data.get('reward:a').rev,0);
  assert.equal(data.get('reward:b').rev,0);
});

test('A11 the chapter, step and level survive, empty places take no simulation work',()=>{
  const {w}=setup();
  for(let i=0;i<100;i++) AREAS['extra'+i]=AREAS.kyla;
  try {
    const a=join(w,'a',save());
    assert.deepEqual(pack(a.g).story,{chapter:1,step:6});
    const high=join(w,'high',{...save(),lvl:501});
    assert.equal(high.h.lvl,501);
    const b=join(w,'b',{...save(),rest:{area:'extra99',x:11.25,z:28.75}});
    assert.equal(b.g.area,'extra99');
    w.step(1/60);
    assert.deepEqual(Object.keys(w.places).sort(),['extra99','korpi']);
    assert.equal(unpack(pack(high.g)).heroes[0].lvl,501);
  } finally { for(let i=0;i<100;i++) delete AREAS['extra'+i]; }
});

function session() {
  const {storage,data}=setup();
  const server=new WorldSession({storage:{kv:storage,transactionSync:f=>f()},abort(){ throw Error('abort'); }},x=>x);
  server.update({...readings,at:Date.now(),requests:0,duration:0});
  function open(id,version=27) {
    const ws={close(code){ this.code=code; }};
    server.sockets.set(ws,{since:Date.now()});
    server.message(ws,JSON.stringify({key:id.toString(16).padStart(32,'0'),v:version,save:save(),seq:1}));
    return ws;
  }
  return {server,open,data};
}

test('A3 A7 A8 replace at capacity, stale input, old protocol, flood and release',()=>{
  const {server,open}=session();
  assert.equal(open(1,1).code,4002);
  for(let v=2;v<24;v++) assert.equal(open(1,v).code,4002);
  const clients=Array.from({length:50},(_,i)=>open(i));
  assert.equal(server.world.players.size,50);
  assert.equal(open(51).code,4001);
  assert.equal(open(0,24).code,4003);
  assert.equal(open(0,25).code,4003);
  assert.equal(clients[0].code,undefined);
  const replacement=open(0);
  assert.equal(clients[0].code,4000);
  server.message(clients[0],'{"hit":true,"seq":3}');
  server.drop(clients[0]);
  assert.equal(server.sockets.get(replacement).p.input.hit,false);
  assert.equal(server.world.players.size,50);
  for(let i=2;i<=21;i++) server.message(replacement,JSON.stringify({seq:i}));
  assert.equal(replacement.code,undefined);
  assert.equal(server.sockets.get(replacement).p.seq,21);
  for(let i=22;i<=90;i++) server.message(replacement,JSON.stringify({seq:i}));
  assert.equal(replacement.code,4009);
  assert.equal(open(51).code,undefined);
  server.sockets.get(clients[1]).active-=1800001;
  assert.equal(open(52).code,undefined);
  assert.equal(clients[1].code,4004);
  assert.equal(server.world.players.size,50);
});

test('A4 running world closes on a reduced report, including silent players',()=>{
  const {server,open}=session();
  const a=open(1),b=open(2);
  server.message(a,'{"hit":true,"seq":2}');
  server.update({...readings,at:Date.now(),requests:80000,duration:0});
  assert.equal(a.code,4008);
  assert.equal(b.code,4008);
  assert.equal(server.world.players.size,0);
});

test('A5 a known hero cannot restart from zero or carry forged upgrades',()=>{
  const {w,data}=setup();
  const p=join(w,'a');
  const current=w.snapshot(p).save;
  assert.equal(current.registered,true);
  assert.equal(join(w,'a',{...current,damage:1}).h.damage,p.h.damage);
  assert.equal(join(w,'a',{...current,rev:1}),null);
  data.delete('reward:a');
  assert.equal(join(w,'a',current),null);
});

test('A4 A8 each resource closes the world and stale or missing counters fail closed',()=>{
  const now=Date.UTC(2026,11,24,10);
  const sample={...readings,requests:0,duration:0,at:now};
  for (const [k,v] of Object.entries({workers:80000,requests:80000,duration:10400,reads:4000000,writes:80000,bytes:4000000000})) {
    const {storage}=setup();
    const meter=new Budget(storage);
    assert.ok(meter.update({...sample,[k]:v},now));
    assert.equal(meter.check(now,20),'closed',k);
  }
  const {storage,data}=setup();
  const meter=new Budget(storage);
  assert.equal(meter.update({...sample,bytes:null},now),false);
  assert.ok(meter.update(sample,now));
  const before=structuredClone(meter.day);
  assert.ok(meter.reserve(now,400,800,400,true));
  assert.equal(meter.reserve(now,400,800,400000,true),false);
  assert.deepEqual(meter.day,before);
  assert.equal(meter.update({...sample,at:now-1},now),false);
  assert.equal(meter.check(now+3600001,1),'unknown');
  data.delete('day');
  const cold=new Budget(storage);
  assert.equal(cold.update(sample,now),false);
  assert.equal(cold.check(now,1),'unknown');
});

test('A5 a fire word arriving after disconnect still gives its caster credit',()=>{
  const {w}=setup();
  const a=join(w,'a'), b=join(w,'b');
  const area=w.places.korpi, f=area.foes.find(o=>o.kind==='hirvi');
  f.hp=1;
  area.shots.push({mine:true,owner:a.key,step:a.g.q,x:f.x,z:f.z,v:0,dx:0,dz:0,dmg:100,t:1});
  w.leave(a.key);
  w.step(1/60);
  assert.equal(join(w,'a').g.q,7);
  assert.equal(b.g.q,6);
});

test('A8 scheduled reports keep a fight open across a late hourly update',()=>{
  const {storage}=setup(), meter=new Budget(storage);
  const start=Date.UTC(2026,11,24,1);
  const report=t=>meter.update({...readings,at:t,requests:10,duration:1},t+8000);
  for (const minute of [0,20,40]) assert.ok(report(start+minute*60000));
  assert.equal(meter.check(start+3607000,0),'ok');
  assert.ok(report(start+3600000));
  assert.equal(meter.check(start+7200001,0),'unknown');
});

test('A6 reset only surviving spawns when the last standing hero falls or leaves',()=>{
  for (const exit of ['leave','fall']) {
    const {w}=setup(), a=join(w,'a'), b=join(w,'b');
    const area=w.place('korpi'), boss=area.foes.find(f=>f.kind==='hirvi');
    const count=area.foes.length;
    area.foes.push(newFoe('susi',boss.x,boss.z));
    Object.assign(boss,{hp:300,x:a.h.x,z:a.h.z,half:true});
    area.credit(boss,a.key);
    a.h.hp=0;
    w.step(1/60);
    assert.equal(boss.hp,300);
    assert.ok(w.credit.get(boss).has(a.key));
    if(exit==='fall') { b.h.hp=0; w.step(1/60); }
    else w.leave(b.key);
    const fresh=area.foes.find(f=>f.kind==='hirvi');
    assert.equal(area.foes.length,count);
    assert.deepEqual(fresh,newFoe('hirvi',boss.x0,boss.z0));
    assert.equal(w.credit.has(fresh),false);
  }
});

test('A10 a press and release between steps produces exactly one swing',()=>{
  const {w}=setup(), p=join(w,'a');
  w.command(p,{seq:1,hit:true});
  w.command(p,{seq:2,hit:false});
  for(let i=0;i<60;i++) w.step(1/60);
  assert.equal(p.g.fx.filter(f=>f[0]==='swing').length,1);
});

function choose(w,p,action,rev=p.g.rev) {
  w.command(p,{action,rev,seq:(p.seq||0)+1});
}
test('v3 A1 A3 old levels, branches, duplicate spend and real attacks',()=>{
  for (const role of [1,2,3]) {
    const {w,storage}=setup(), p=join(w,'a',{...save(),lvl:4});
    choose(w,p,'basic'+role);
    const stale=pack(p.g);
    choose(w,p,'skill1');
    assert.equal(p.g.rev,1);
    choose(w,p,'skill0');
    choose(w,p,'skill1');
    choose(w,p,'skill2');
    choose(w,p,'skill2');
    for(let i=0;i<4;i++) choose(w,p,'stat0');
    assert.equal(p.g.rev,7);
    const next=new SharedWorld(storage), a=join(next,'a',stale);
    choose(next,a,'stat1',stale.rev);
    assert.deepEqual(a.h.path.stats,[3,0,0]);
    assert.deepEqual(a.h.path.skills.slice(0,3),[1,1,1]);
    const f=newFoe('kanto',a.h.x,a.h.z+1);
    a.g.foes=[f];
    stepHero(a.g,a.h,{hit:true,holding:false},.12);
    if(role===1) assert.ok(f.hp<100);
    else assert.equal(a.g.shots[0].type,role);
  }
});
test('v3 A2 A4 errands give one reward each and only show worn items to peers',()=>{
  const {w}=setup(), p=join(w,'a',pack(newGame())), b=join(w,'b',pack(newGame()));
  for(const [i,kind] of ['susi','halla'].entries()) {
    choose(w,p,'quest'+i);
    for(let j=0;j<2;j++) {
      const area=w.place('metsa'), f=newFoe(kind,1,1);
      area.credit(f,'a',0);
      w.award(f,area);
    }
    choose(w,p,'quest'+i);
    const rev=p.g.rev;
    choose(w,p,'quest'+i);
    assert.equal(p.g.rev,rev);
    choose(w,p,'wear'+i);
  }
  const other=w.snapshot(b).others[0];
  assert.ok(other.weapon && other.coat && !other.path);
  assert.equal(b.h.path.potions,0);
  p.h.path.potions=1;
  p.h.hp=1;
  choose(w,p,'drink');
  assert.ok(p.h.hp>1);
  assert.equal(p.g.q,0);
});
test('v3 A5 travel needs two discovered fires and reset keeps equipment',()=>{
  const {w}=setup(), p=join(w,'a');
  choose(w,p,'basic2');
  for(const id of ['korpi','metsa']) {
    const [x,z]=cellsOf(id,'F')[0];
    enter(p.g,id,{x:mid(x),z:mid(z)});
    w.step(.05);
    if(id==='korpi') {
      choose(w,p,'travel:'+Saga.fires(1)[1]);
      assert.equal(p.g.area,'korpi');
      choose(w,p,'reset');
      assert.equal(Saga.kind(p.h.path),2);
    }
  }
  const before=pack(p.g);
  choose(w,p,'travel:'+Saga.fires(1).find(id=>id.startsWith('korpi')));
  assert.equal(join(w,'a',before).g.area,'korpi');
  assert.equal(p.g.area,'korpi');
});

test('v3 A5 one hundred chapters load on demand and share neither foes nor campfires',()=>{
  let reads=0;
  for(let n=5;n<=100;n++) Chapters.add(n,()=>{
    reads++;
    return {areas:{metsa:AREAS.metsa},last:8};
  });
  const {w,storage}=setup();
  const first=join(w,'first');
  assert.equal(reads,0);
  const rest={area:'100:metsa',x:mid(9),z:mid(3)};
  const stats={...save(),story:{chapter:100,sun:1,step:5,first:1,seen:1,mill:1},rest,registered:true,rev:1,
    path:{...Saga.fresh(),role:0,skills:[0,0,0],branches:{9:[7,7,7,0,0]},witnesses:7},damage:28,maxHp:130};
  storage.put('reward:later',{schema:3,won:true,rev:1,stats});
  const later=join(w,'later',save());
  assert.equal(reads,1);
  assert.equal(later.g.chapter,100);
  assert.equal(new SharedWorld(storage).join('later',save()).g.chapter,100);
  assert.ok(JSON.stringify(pack(later.g)).length<=JSON.stringify(pack({...first.g,chapter:4,q:4,first:1,seen:1})).length+16);
  w.step(.01);
  assert.equal(Object.keys(w.places).length,2);
  assert.ok(w.places['100:metsa'].foes[0].maxHp>200);
  assert.equal(reads,1);
  const bytes=JSON.stringify(later.h.path).length;
  for(let i=2;i<=100;i++) for(const id of Saga.fires(i)) Saga.visit(later.h.path,id,true);
  assert.equal(JSON.stringify(later.h.path).length,bytes);
  assert.ok(Saga.visit(later.h.path,'100:metsa/9/4'));
  assert.equal(reads,96);
});

test('v3 migration and a lost action reply use the same persistent record',()=>{
  const {w,data,storage}=setup();
  const s={...save(),registered:true,rev:4};
  data.set('reward:a',{stats:{lvl:4,xp:6,damage:32,maxHp:145,gear:0},won:true,rev:5});
  const p=join(w,'a',s);
  assert.equal(p.g.q,Q.ILPO);
  choose(w,p,'basic2');
  const next=join(new SharedWorld(storage),'a',s);
  assert.deepEqual([next.g.q,next.g.area,next.h.lvl,Saga.kind(next.h.path)],[Q.ILPO,'kyla',4,2]);
  data.get('reward:a').stats.path.skills=[100,0,0];
  assert.equal(join(w,'a',s),null);
});

test('v3 A3 action reply matches sequence, stale potion and quest claims cannot repeat',()=>{
  const {w,storage}=setup();
  const p=join(w,'a',{...pack(newGame()),q:Q.LOPPU,story:{chapter:1,step:Q.LOPPU},sword:true});
  choose(w,p,'quest0');
  const area=w.place('metsa');
  for(let i=0;i<2;i++) {
    const f=newFoe('susi',1,1);
    area.credit(f,'a',p.g.q);
    w.award(f,area);
  }
  const old=pack(p.g);
  choose(w,p,'quest0');
  assert.deepEqual(w.snapshot(p).result,{seq:2,ok:true});
  const next=new SharedWorld(storage), a=join(next,'a',old);
  assert.equal(a.h.path.quests[0],4);
  choose(next,a,'quest0',old.rev);
  assert.equal(a.g.rev,old.rev+1);
  a.h.path.potions=2;
  a.h.hp=10;
  const before=pack(a.g);
  choose(next,a,'drink');
  const again=join(next,'a',before);
  again.h.hp=10;
  choose(next,again,'drink',before.rev);
  assert.equal(again.h.path.potions,1);
  assert.equal(again.h.hp,10);
  assert.equal(again.g.q,Q.LOPPU);
});

test('v3 A1 A2 the bow and rune deal damage but only the fire word can melt the gate',()=>{
  for (const role of [2,3]) {
    const {w}=setup();
    const p=join(w,'a',{...save(),q:Q.RISUT,open:false,rest:{area:'metsa',x:mid(10),z:mid(4)}});
    const area=w.place('metsa');
    choose(w,p,'basic'+role);
    const f=newFoe('kanto',p.h.x,p.h.z-2.5);
    area.foes=[f];
    w.command(p,{hit:true});
    for(let i=0;i<25;i++) w.step(1/60);
    assert.ok(f.hp<f.maxHp);
    assert.equal(p.g.open,false);
    area.foes=[]; // Clear the line of fire to the thicket.
    w.command(p,{cast:true});
    for(let i=0;i<25;i++) w.step(1/60);
    assert.equal(p.g.open,true);
    assert.equal(join(w,'a',save()).g.q,Q.HIRVI);
  }
});

const finish1=()=>({...save(),q:8,rest:{area:'kyla',x:17,z:17}});
function speak(w,p,id) {
  w.command(p,{talk:id,pause:true,seq:(p.seq||0)+1});
  assert.equal(p.talk,id);
  w.command(p,{finish:id,seq:p.seq+1});
}
function lake(w,id) {
  const p=join(w,id,finish1());
  speak(w,p,'ilpo');
  assert.equal(p.g.area,'2:saari');
  return p;
}
function through(w,p) {
  const gate=()=>{Object.assign(p.h,{x:17,z:1}); w.step(.01);};
  gate();
  assert.equal(p.g.area,'2:sydan');
  gate();
  assert.equal(p.g.area,'2:sydan');
  Object.assign(p.h,{x:18.75,z:6.25});
  speak(w,p,'vipunen');
  assert.equal(p.g.q,1);
  speak(w,p,'kaiku');
  gate();
  assert.equal(p.g.area,'2:selka');
}

test('lake A1 A4 the seal is personal and offline contributors keep victory',()=>{
  const {w,storage}=setup();
  const a=lake(w,'a'), b=lake(w,'b');
  assert.equal(w.snapshot(a).others[0].id,b.id);
  through(w,a);
  through(w,b);
  const area=w.place('2:selka'), boss=area.foes[0];
  Object.assign(boss,{st:'stun',t:5,hp:90,half:true});
  for(const p of [a,b]) {
    Object.assign(p.h,{x:boss.x,z:boss.z+1});
    w.command(p,{hit:true});
    for(let i=0;i<9;i++) w.step(1/60);
    if(p===a) {
      assert.ok(boss.hp>0 && boss.hp<90);
      w.leave('a');
    }
  }
  assert.equal(area.foes.length,0);
  for(const id of ['a','b']) {
    const next=join(new SharedWorld(storage),id,finish1());
    assert.deepEqual(pack(next.g).story,{chapter:3,step:0});
    assert.equal(next.h.path.potions,1);
  }
});

test('lake A3 cached client, interrupted dialogue and forged imports',()=>{
  const {server,open,data}=session();
  const w=server.world;
  const old=w.join('old',finish1(),'','',3);
  speak(w,old,'ilpo');
  assert.equal(old.g.chapter,1);
  const key='1'.padStart(32,'0');
  const p=join(w,key,finish1());
  w.command(p,{talk:'ilpo',pause:true});
  w.command(p,{});
  assert.equal(p.g.chapter,1);
  speak(w,p,'ilpo');
  const forged={...pack(p.g),registered:false,rev:0};
  assert.equal(join(w,'fake',forged),null);
  Object.assign(p.h,{x:17,z:38});
  speak(w,p,'vene');
  assert.equal(p.g.area,'kyla');
  w.leave(key);
  const ws=open(1);
  const before=structuredClone(data.get('reward:'+key));
  assert.equal(open(1,3).code,4002);
  assert.ok(server.sockets.has(ws));
  assert.deepEqual(data.get('reward:'+key),before);
});

test('lake A5 legacy quests, class gear, one claim and discovered fires both ways',()=>{
  for(const role of [1,2,3]) {
    const {w,storage,data}=setup();
    const old=join(w,'a',finish1());
    choose(w,old,'basic'+role);
    const path=data.get('reward:a').stats.path;
    data.get('reward:a').schema=3;
    delete path.bag;
    Object.assign(path,{role,skills:[0,0,0]});
    path.quests=[4,2];
    path.items=[3,0];
    path.weapon=3;
    const village=Saga.fires(1)[0];
    Saga.visit(path,village,true);
    const next=new SharedWorld(storage), p=lake(next,'a');
    assert.deepEqual(p.h.path.quests.slice(0,2),[4,2]);
    assert.equal(Saga.power(p.h.path),role===1?0:3);
    const area=next.place(p.g.area);
    for(const e of Saga.tasks(2)) {
      const action='quest'+e.index;
      choose(next,p,action);
      for(const f of [1,2].map(()=>newFoe(e.enemy,1,1,2))) {
        area.credit(f,'a',0);
        next.award(f,area);
      }
      choose(next,p,action);
      assert.equal(p.h.path.quests[e.index],4);
      const rev=p.g.rev;
      choose(next,p,action);
      assert.equal(p.g.rev,rev);
    }
    choose(next,p,'wear0');
    choose(next,p,'wear1');
    assert.ok(p.h.path.weapon>3 && p.h.path.coat>0);
    Object.assign(p.h,{x:mid(5),z:mid(13)});
    next.step(.01);
    const back=Saga.camp(p.g,p.h);
    choose(next,p,'travel:'+village);
    assert.equal(p.g.area,'kyla');
    choose(next,p,'travel:'+back);
    assert.equal(p.g.area,'2:saari');
    assert.deepEqual(join(new SharedWorld(storage),'a').h.path,p.h.path);
  }
});

test('lake A1 A2 six occupied places, snapshots and bounded saves',()=>{
  const counts={reads:0,writes:0};
  const {storage,w,data}=setup();
  for(const [method,field] of [['get','reads'],['put','writes']]) {
    const run=storage[method];
    storage[method]=(...args)=>{counts[field]++;return run(...args);};
  }
  for(const [area,x,z] of [['kyla',17,17],['metsa',23.75,11.25],['korpi',23.75,46],
    ['2:saari',18,33],['2:sydan',17,26],['2:selka',17,30]]) {
    const stats={...finish1(),registered:true,rev:1,damage:28,maxHp:130,path:{...Saga.fresh(),role:0,skills:[0,0,0]},
      story:{chapter:2,step:2},rest:{area,x,z}};
    storage.put('reward:'+area,{schema:3,won:true,rev:1,stats});
    assert.ok(join(w,area),area);
  }
  counts.reads=counts.writes=0;
  let bytes=0;
  const start=performance.now();
  for(let i=0;i<1200;i++) {
    for(let sub=0;sub<3;sub++) w.step(1/60);
    if(i%2===0) for(const p of w.players.values()) bytes+=JSON.stringify(w.snapshot(p)).length;
  }
  const elapsed=performance.now()-start;
  const row=Math.max(...Array.from(data.values(),r=>JSON.stringify(r).length));
  console.log({msPer50ms:elapsed/1200,bytes,counts,row});
  assert.equal(Object.keys(w.places).length,6);
  assert.ok(row<4096);
  w.leave('2:selka');
  const idle=w.place('2:selka').t;
  w.step(.01);
  assert.equal(w.place('2:selka').t,idle);
});

test('lake A4 reading the ending protects a winner from surviving crabs',()=>{
  const {w}=setup(), p=lake(w,'a');
  through(w,p);
  const area=w.place('2:selka'), boss=area.foes[0];
  Object.assign(p.h,{x:boss.x,z:boss.z+1});
  w.command(p,{pause:true});
  assert.equal(p.paused,false);
  Object.assign(boss,{hp:1,awake:true,st:'chase',t:1});
  w.step(1/60);
  w.command(p,{hit:true});
  for(let i=0;i<9;i++) w.step(1/60);
  assert.deepEqual(pack(p.g).story,{chapter:3,step:0});
  assert.deepEqual(area.foes.map(f=>f.kind),['rapu','rapu']);
  const hp=p.h.hp;
  w.command(p,{pause:true});
  for(let i=0;i<1200;i++) w.step(1/60);
  assert.ok(p.paused);
  assert.equal(p.h.hp,hp);
  assert.equal(p.g.down,0);
  w.command(p,{pause:false});
  assert.equal(p.paused,false);
});

test('B3 reset legacy gear without losing quests or potions',()=>{
  for(const v of [3,4]){
    const {w,data,storage}=setup();
    join(w,'a');
    const path=data.get('reward:a').stats.path;
    data.get('reward:a').schema=3;
    delete path.bag;
    Object.assign(path,{role:1,skills:[1,0,0],stats:[0,1,0],weapon:2,coat:3,items:[6,5],potions:9});
    if(v===3) path.quests=[4,2];
    else { path.quests[0]=4; path.quests[4]=2; }
    const next=new SharedWorld(storage), p=next.join('a',save(),'A','haalari',v);
    const b=join(new SharedWorld(storage),'a').h.path;
    assert.equal(b.weapon,0);
    assert.equal(b.coat,0);
    assert.equal(b.potions,9);
    assert.equal(b.quests[v===3?1:4],2);
    assert.deepEqual(b.skills,Array(12).fill(0));
    assert.deepEqual(b.stats,[0,0,0]);
    assert.equal(b.bag.length,0);
  }
});

test('B1 B2 v5 session accepts a charm and cloak without healing on equip',()=>{
  const {server,open}=session(), ws=open(7);
  const p=server.sockets.get(ws).p, w=server.world;
  for(const k of ['kanto','susi']) w.change(p,()=>{Saga.add(p.h.path,{slot:k==='kanto'?2:1,chapter:1,rare:0,power:3}); Saga.potion(p.h.path); return true;});
  const hp=p.h.hp;
  choose(w,p,'use1');
  assert.equal(p.h.maxHp,hp+15);
  assert.equal(p.h.hp,hp);
  choose(w,p,'drink');
  assert.equal(p.h.hp,hp+15);
  choose(w,p,'off1');
  assert.equal(p.h.hp,hp);
  choose(w,p,'use0');
  stepHero(p.g,p.h,{cast:true},.01);
  assert.equal(p.g.shots[0].dmg,55);
});

test('P2 P4 P5 v6 acknowledges the simulated batch, retains v5 gear and shares only public shots',()=>{
  const {server,open}=session(), w=server.world;
  const old=open(7), p=server.sockets.get(old).p;
  w.change(p,()=>{Saga.add(p.h.path,{slot:2,chapter:1,rare:0,power:3}); return true;});
  const save5=w.snapshot(p);
  const a=server.sockets.get(open(7)).p, b=server.sockets.get(open(8)).p;
  assert.deepEqual(w.snapshot(a).hero.path,save5.hero.path);
  assert.deepEqual(w.snapshot(a).save,save5.save);
  w.step(.01);
  w.command(a,{seq:2,blocks:Land.around(a.h),dodge:true,angle:Math.PI/2,roll:2});
  w.command(a,{seq:3});
  assert.equal(w.snapshot(a).seq,1);
  const x=a.h.x;
  w.step(.013);
  const first=w.snapshot(a);
  assert.equal(first.seq,3);
  assert.ok(Math.abs(first.age-.013)<1e-8);
  assert.ok(w.snapshot(b).others[0].dodge>0);
  for(let i=0;i<18;i++) w.step(.016);
  assert.ok(Math.abs(a.h.x-x-3.3)<1e-8);
  for(const hero of [a,b]) w.command(hero,{seq:4,cast:true,spell:4,tap:true,press:5});
  w.step(.01);
  for(const hero of [a,b]) {
    const s=w.snapshot(hero);
    assert.ok(s.others[0].swing>0);
    assert.equal(s.shots.filter(o=>o.cue===4).length,1);
    assert.equal(s.shots.filter(o=>o.cue===undefined && o.mine).length,1);
    assert.ok(s.shots.every(o=>!('owner' in o)));
  }
});

test('P4 a later dodge does not undo a hit and both v6 fighters defeat the same boss',()=>{
  const {server,open}=session(), w=server.world;
  const [a,b]=[1,2].map(n=>server.sockets.get(open(n)).p);
  const area=w.places.maa;
  area.shots.push({x:a.h.x,z:a.h.z,v:0,dx:0,dz:0,dmg:10,t:1});
  w.step(.01);
  w.command(a,{seq:2,dodge:true,roll:1});
  for(let i=0;i<21;i++) w.step(1/60);
  assert.equal(a.h.hp,a.h.maxHp-10);
  assert.equal(w.snapshot(a).fx.filter(f=>f[0]==='ouch').length,1);
  const boss=area.foes.find(f=>f.kind==='hirvi');
  boss.st='stun'; boss.t=5; boss.hp=90;
  for(const p of [a,b]){
    Object.assign(p.h,{x:boss.x,z:boss.z+1});
    w.command(p,{seq:3,tap:true,press:2});
  }
  for(let i=0;i<9;i++) w.step(1/60);
  for(const p of [a,b]) assert.equal(w.snapshot(p).save.q,7);
});

test('v6 buffers actions through release, replaces direction and clears on expiry or pause',()=>{
  const {server,open}=session(), w=server.world;
  const p=server.sockets.get(open(7)).p;
  const advance=n=>{ for(let i=0;i<n;i++) w.step(.01); return w.snapshot(p); };
  Object.assign(p.h,{swing:.17,did:true,wordT:.1});
  w.command(p,{seq:2,tap:true,press:1,cast:true,spell:2});
  w.command(p,{seq:3});
  const waiting=advance(1);
  assert.deepEqual([waiting.waitingHit,waiting.waitingSpell],[1,2]);
  const starts=advance(12).fx.filter(f=>['swing','cast'].includes(f[0]));
  assert.deepEqual(starts.map(f=>f[3]).sort(),['1.1',2]);
  p.h.dodgeCd=.08;
  w.command(p,{seq:4,dodge:true,roll:3,angle:0});
  w.command(p,{seq:5,dodge:true,roll:4,angle:Math.PI/2});
  w.command(p,{seq:6,mz:1});
  assert.equal(advance(1).waitingRoll,4);
  assert.deepEqual(advance(10).fx.filter(f=>f[0]==='dodge').map(f=>f[3]),[4]);
  assert.equal(p.h.dx,1);
  w.command(p,{seq:7,dodge:true,roll:5});
  assert.equal(advance(19).waitingRoll,5);
  assert.equal(advance(1).waitingRoll,undefined);
  w.command(p,{seq:8,dodge:true,roll:6});
  w.command(p,{seq:9,pause:true});
  assert.equal(advance(1).waitingRoll,undefined);
  assert.ok(!advance(60).fx.some(f=>f[0]==='dodge'));
});

test('W3 free mixing and both budgets at levels 10, 30, 100 and above',()=>{
  for(const lvl of [10,30,100,150]) {
    const g=newGame(),h=g.heroes[0], b=h.path;
    h.lvl=lvl;
    const act=a=>Saga.act(g,h,a);
    assert.equal(act('basic2'),false);
    assert.equal(act('skill1'),false);
    assert.equal(act('skill12'),false);
    assert.equal(act('select8'),false);
    const budget=Math.min(99,lvl-1);
    for(let i=0;i<budget;i++) {
      assert.equal(act('skill'+Math.floor(i/10)),true);
      if(i%10===9) assert.equal(act('skill'+Math.floor(i/10)),false);
    }
    assert.equal(act('skill9'),false);
    assert.equal(Saga.left(h,'skills'),0);
    for(let i=1;i<lvl;i++) assert.ok(act('stat1'));
    assert.equal(act('stat0'),false);
    assert.ok(Saga.valid(b,lvl));
    for(let i=0;i<3;i++) {
      h.word=.25; h.hp=20; h.wordT=.2;
      assert.ok(act('reset'));
      assert.deepEqual([h.hp,h.word,h.wordT,Saga.left(h,'skills'),Saga.left(h,'stats')],[20,.25,.2,budget,lvl-1]);
      for(const j of [3,6,7,8,9,10]) assert.ok(act('skill'+j));
      assert.ok(act('select8'));
      assert.ok(Saga.usable(b));
    }
  }
});

test('W5 clear equipment once across role formats and retain progression',()=>{
  for(const schema of [3,5,8]) for(const role of [0,1,2,3]) {
    const {w,storage}=setup(), key='reward:a';
    join(w,'a');
    const old=storage.get(key), b=old.stats.path;
    old.schema=schema; delete b.serial;
    Object.assign(b,{role,stats:[1,0,1],skills:[role?1:0,0,0],weapon:4,items:[6,0]});
    if(schema===3) {
      delete b.bag;
      b.quests=[2,1];
    } else {
      const weapon={slot:0,power:4,chapter:1,rare:1};
      b.bag=Array.from({length:24},(_,i)=>({...weapon,power:i===1?6:4}));
      b.best=[8,0,0]; b.worn=[0,-1,-1]; b.pending=2;
      b.shortcuts=[0,null,null]; b.offer={...weapon};
      storage.put('waiting:a:0',{...weapon,power:8});
    }
    storage.put(key,old);
    const next=new SharedWorld(storage);
    for(let attempt=0;attempt<3;attempt++) {
      const p=join(next,'a'), h=p.h;
      assert.deepEqual([p.g.rev,h.lvl,h.xp,p.g.q,h.path.notice],[1,3,12,6,true]);
      assert.equal(Saga.kind(h.path),role||1);
      assert.equal(Saga.power(h.path),role>=2?(schema===3?6:8):0);
      assert.equal(Saga.left(h,'skills'),2);
      assert.equal(Saga.left(h,'stats'),2);
      assert.ok(h.path.bag.every(x=>x.kind===1));
      assert.equal(h.path.bag.length,0);
      assert.equal(storage.get(key).schema,21);
    }
    const p=next.players.get('a');
    choose(next,p,'notice');
    assert.equal(join(next,'a').h.path.notice,false);
  }
});

test('W4 a queued refund survives a disconnect and uses the newly earned level once',()=>{
  const {w,storage}=setup();
  let p=join(w,'a');
  choose(w,p,'skill0'); choose(w,p,'stat1');
  p.h.hurt=.5;
  choose(w,p,'reset');
  const pending=p.g.rev;
  assert.ok(p.h.path.refund);
  for(const action of ['stat0','skill0','reset']) choose(w,p,action);
  assert.equal(p.g.rev,pending);
  const a=w.places.korpi, boss=a.foes.find(f=>f.kind==='hirvi');
  a.credit(boss,'a',6,1);
  w.leave('a');
  w.award(boss,a);
  assert.ok(storage.get('reward:a').stats.path.refund);
  p=join(w,'a');
  assert.equal(p.h.lvl,4);
  p.h.hp=42; p.paused=true;
  w.step(.01);
  assert.deepEqual([p.h.hp,Saga.left(p.h,'skills'),Saga.left(p.h,'stats'),p.h.path.refund],[42,3,3,false]);
  const rev=p.g.rev;
  w.step(.01);
  assert.equal(p.g.rev,rev);
  choose(w,p,'skill3');
  for(const action of ['skill0','reset','basic3']) choose(w,p,action,pending);
  assert.equal(p.g.rev,rev+1);
  assert.equal(p.h.path.skills[3],1);
});

test('W1 bow taps, release at full draw, duplicate presses, swap and interruptions',()=>{
  const {w}=setup();
  const p=w.join('archer',{...save(),rest:newGame().rest},'Testi','haalari',10);
  const a=w.places.maa;
  let seq=0;
  const send=input=>w.command(p,{seq:++seq,blocks:Land.around(p.h),...input});
  const step=n=>{for(let i=0;i<n;i++) w.step(.01);};
  send({action:'basic2',rev:0});
  send({tap:true,press:1,hit:true});
  send({hit:false});
  send({tap:true,press:1});
  step(1);
  assert.equal(p.h.draw,0);
  assert.equal(a.shots.length,1);
  const arrow=a.shots[0];
  assert.equal(arrow.dmg,.85*p.h.damage);
  send({action:'basic3',rev:p.g.rev});
  step(1);
  assert.equal(arrow.type,2);
  assert.equal(Saga.kind(p.h.path),3);
  send({action:'basic2',rev:p.g.rev});
  step(30);
  send({tap:true,press:2,hit:true});
  step(25);
  assert.ok(p.h.draw>0);
  send({hit:false});
  step(1);
  assert.equal(a.shots.find(s=>s.cue==='2.1').dmg,2.4*p.h.damage);
  step(30);
  let press=2;
  for(const stop of [{pause:true},{cancel:true},{dodge:true,roll:123},{action:'basic2',rev:p.g.rev}]) {
    send({tap:true,press:++press,hit:true});
    step(2);
    assert.ok(p.h.draw>0);
    send(stop);
    step(60);
    assert.equal(p.h.draw,0);
    assert.ok(!a.shots.some(s=>s.cue===press+'.1'));
  }
  assert.deepEqual(w.snapshot(p).fx.filter(f=>f[0]==='swing').map(f=>f[3]),['1.1','2.1','3.1','4.1','5.1','6.1']);
});

test('W3 all specials work before fire, incompatible weapons cannot cast, piercing hits once',()=>{
  for(const skill of [2,5,8,11]) {
    const g=newGame(),h=g.heroes[0];
    h.lvl=4; g.sword=true;
    const act=a=>Saga.act(g,h,a);
    for(let i=skill-2;i<=skill;i++) assert.ok(act('skill'+i));
    assert.ok(act('select'+skill));
    if(skill===5) {
      h.word=2;
      stepHero(g,h,{cast:true},.01);
      assert.equal(h.word,2);
      assert.ok(act('basic2'));
    }
    h.word=0;
    for(let i=0;i<810;i++) stepHero(g,h,{},.01);
    assert.ok(h.word>=1);
    g.foes=[1,2].map(()=>newFoe('susi',h.x,h.z-1));
    for(const f of g.foes) f.hp=f.maxHp=200;
    stepHero(g,h,{cast:true,spell:1},.01);
    assert.ok(h.word<1 && h.wordT>0);
    for(let i=0;i<12;i++) stepShots(g,.01);
    if(skill===11) assert.ok(h.shield);
    else for(const f of g.foes) {
      assert.ok(f.hp<200);
      if(skill===5) assert.equal(f.hp,200-Math.round(h.damage*1.15));
      if(skill===8) assert.ok(f.slow>0);
    }
    const charge=h.word;
    assert.ok(act('reset'));
    assert.equal(h.shield,0);
    assert.equal(h.word,charge);
    assert.equal(h.path.special,-1);
  }
});

test('A7 version probe has no player, save or write before a compatible join',()=>{
  const {server,data}=session();
  const ws={send(data){this.reply=JSON.parse(data);}};
  const before=data.size;
  server.sockets.set(ws,{since:Date.now()});
  server.message(ws,JSON.stringify({v:27,seq:1,probe:true}));
  assert.deepEqual(ws.reply,{version:27});
  assert.equal(server.world.players.size,0);
  assert.equal(data.size,before);
  server.message(ws,JSON.stringify({v:27,seq:1,key:'a'.repeat(32),save:save()}));
  assert.equal(server.world.players.size,1);
});

test('Chapter reach reads only stored heroes, in batches, under the daily budget',()=>{
  const {storage,data}=setup();
  const session=new WorldSession({storage:{kv:storage,transactionSync:fn=>fn()}});
  const counts=steps=>session.chapters(steps)?.counts;
  let reads=0;
  storage.list=({prefix,end,startAfter,limit})=>{
    reads++;
    return [...data].filter(([k])=>k.startsWith(prefix)&&k<end&&(!startAfter||k>startAfter)).sort().slice(0,limit);
  };
  assert.equal(session.chapters(),null);
  assert.equal(reads,0);
  session.update({...readings,requests:0,duration:0,at:Date.now()});
  assert.deepEqual(counts(),Array(Chapters.atlas.size).fill(0));
  join(session.world,'a');
  const hero=data.get('reward:a');
  data.delete('reward:a');
  const put=(i,n)=>{
    const row=structuredClone(hero);
    row.stats.story={chapter:n,step:0,...(n===4?{first:0,seen:0}:{})};
    data.set('reward:0private'+i,row);
  };
  [0,1,3,8].forEach((step,i)=>{
    put(i,1);
    data.get('reward:0private'+i).stats.story.step=step;
  });
  put(4,2);
  data.set('reward:0legacy',{rev:0,won:true,stats:{lvl:1,xp:0,damage:20,maxHp:100}});
  assert.deepEqual(counts(true),[4,3,3,2,2,2,2,2]);
  assert.deepEqual(counts().slice(0,2),[6,1]);
  data.delete('reward:0legacy');
  data.delete('reward:0private4');
  delete data.get('reward:0private0').stats.story.step;
  assert.equal(session.chapters(true),null);
  [1,2,2,4].forEach((n,i)=>put(i,n));
  assert.deepEqual(counts(),[4,3,1,1,...Array(Chapters.atlas.size-4).fill(0)]);
  assert.deepEqual(counts(true),Array(8).fill(3));
  data.get('reward:0private0').stats.story.step=4;
  assert.deepEqual(counts(true),[4,4,4,4,3,3,3,3]);
  put(1,3);
  assert.deepEqual(counts().slice(0,4),[4,3,2,1]);
  for(let i=0;i<511;i++) put(i,i%2?3:1);
  data.set('waiting:private',{stats:{story:{chapter:5}}});
  data.set('reward:0legacy',{rev:0,won:false,stats:{lvl:1,xp:0,damage:20,maxHp:100}});
  const expected=[512,255,255,...Array(Chapters.atlas.size-3).fill(0)];
  assert.deepEqual(counts(),expected);
  assert.deepEqual(counts(true),Array(8).fill(255));
  assert.ok(reads>1);
  assert.equal(session.chapters().all,true);
  // Past 512 heroes: the first 512, said to be a part, for no more reads.
  data.set('reward:0q',structuredClone(data.get('reward:0private1')));
  let given=0;
  const whole=storage.list;
  storage.list=opts=>{const rows=whole(opts); given+=rows.length; return rows;};
  const part=session.chapters();
  storage.list=whole;
  assert.deepEqual([part.heroes,part.all,part.counts,given],[512,false,expected,513]);
  data.delete('reward:0q');
  put(0,999);
  assert.equal(session.chapters(),null);
  put(0,1);
  const list=storage.list;
  storage.list=opts=>{if(opts.startAfter) throw Error('private'); return list(opts);};
  assert.equal(session.chapters(true),null);
  assert.equal(session.chapters(),null);
  storage.list=list;
  put(0,2);
  assert.deepEqual(counts(true),Array(8).fill(256));
  put(0,1);
  assert.deepEqual(counts(),expected);
  session.budget.day.cap.reads=session.budget.day.reads+1;
  const before=structuredClone(session.budget.day);
  assert.equal(session.chapters(),null);
  assert.equal(session.chapters(true),null);
  assert.deepEqual(session.budget.day,before);
});

test('The count at the elk tells falls, test saves and live checks apart, and names nobody',()=>{
  const {storage,data}=setup();
  const session=new WorldSession({storage:{kv:storage,transactionSync:fn=>fn()}});
  storage.list=({prefix,end,startAfter,limit})=>[...data].filter(([k])=>
    k.startsWith(prefix)&&k<end&&(!startAfter||k>startAfter)).sort().slice(0,limit);
  session.update({...readings,requests:0,duration:0,at:Date.now()});
  join(session.world,'a');
  const hero=data.get('reward:a');
  data.delete('reward:a');
  const put=(key,rev,{step=6,falls,seen=[],met=[]}={})=>{
    const row=structuredClone(hero);
    row.rev=row.stats.rev=rev;
    row.stats.story={chapter:1,step};
    row.stats.path.seen=seen;
    row.stats.met=met;
    if(falls) row.elkFalls=falls;
    data.set('reward:'+key,row);
  };
  put('0a',0);                                  // a test's own save, never played
  put('0b',5,{seen:['metsa'],met:['martta','onni']});
  put('0c',3);
  put('0d',4,{seen:['metsa']});                 // #1028: the shortest way, sword at the first visit
  put('1a',6);
  put('1b',9,{seen:['metsa','korpi']});
  put('1c',9,{falls:1,seen:['korpi']});
  put('1d',9,{falls:2,seen:['korpi']});
  put('1e',9,{step:5});
  put('1f',9,{step:7,falls:2,seen:['korpi']});
  const live=TEST_HERO+'0'.repeat(26);
  put(live,9,{falls:1});
  const before=structuredClone([...data].filter(([k])=>k.startsWith('reward:')));
  const report=session.chapters(true);
  assert.deepEqual(report,{heroes:10,all:true,counts:[10,10,10,10,10,9,1,0],
    elk:{placed:3,falls:[3,1,1],forest:3}});
  assert.deepEqual([...data].filter(([k])=>k.startsWith('reward:')),before);
  assert.match(live,/^[a-f0-9]{32}$/);
});

test('Chapter one resumes at each step and remembers either first neighbour',()=>{
  for(let q=0;q<=Q.LOPPU;q++) {
    const {w,storage}=setup();
    const s={...pack(newGame()),q,story:{chapter:1,step:q},sword:q>=4,fire:q>=5,open:q>=6};
    const p=join(w,'old',s);
    assert.equal(p.g.q,q);
    assert.equal(join(new SharedWorld(storage),'old',s).g.q,q);
  }
  for(const [a,b] of [['martta','onni'],['onni','martta']]) {
    const {w,storage}=setup();
    const s=pack(newGame());
    const p=join(w,'old',s);
    const talk=(world,hero,id)=>world.change(hero,()=>{heard(hero.g,id);return true;});
    for(const id of ['lyyli','paja',a]) talk(w,p,id);
    const resumed=new SharedWorld(storage),r=join(resumed,'old',s);
    assert.deepEqual(r.g.met,[a]);
    talk(resumed,r,a);
    assert.equal(r.g.q,Q.KYSY);
    talk(resumed,r,b);
    assert.equal(r.g.q,Q.MIEKKA);
    assert.equal(r.g.sword,false);
    talk(resumed,r,'paja');
    assert.equal(join(new SharedWorld(storage),'old',s).g.sword,true);
  }
});

test('1028 the first visit to the smithy gives the sword from every early step, and only once',()=>{
  const early=(w,s)=>w.join('new',s,'Testi','haalari',27,()=>true,true,true,100,true,true);
  const forge=(w,p)=>{
    const [x,z]=Land.origins.kyla;
    Object.assign(p.h,{x:(5.5+x)*CELL,z:(7.2+z)*CELL});
    w.command(p,{pause:true,talk:'paja',seq:(p.seq||0)+1});
    assert.equal(p.talk,'paja');
    w.command(p,{finish:'paja',seq:p.seq+1});
  };
  for(const [q,met] of [[0,[]],[1,[]],[2,[]],[2,['martta']],[2,['onni']],[3,['martta','onni']]]) {
    const {w,storage}=setup(), s={...pack(newGame()),q,met,story:{chapter:1,step:q}};
    const p=early(w,s);
    assert.equal(w.snapshot(p).early,true);
    assert.equal(asking(p.g),GOAL[Q.PAJA]);
    const spot=goalSpot(p.g),[x,z]=Land.origins.kyla;
    assert.deepEqual([spot.x,spot.z],[(5.5+x)*CELL,(6.2+z)*CELL]);
    const rev=p.g.rev;
    forge(w,p);
    assert.deepEqual([p.g.sword,p.g.q,p.g.met,p.g.rev],[true,Q.RIIMU,met,rev+1]);
    // A second visit and a restart change nothing.
    forge(w,p);
    assert.equal(p.g.rev,rev+1);
    const again=early(new SharedWorld(storage),s);
    assert.deepEqual([again.g.sword,again.g.q,again.g.met],[true,Q.RIIMU,met]);
  }
});

test('1028 an older phone keeps the whole old order, also when both kinds meet',()=>{
  const {w}=setup(), s=pack(newGame());
  const old=w.join('old',s,'Testi','haalari',27,()=>true,true,true,100,true);
  const now=w.join('new',s,'Testi','haalari',27,()=>true,true,true,100,true,true);
  assert.equal(w.snapshot(old).early,undefined);
  for(const p of [old,now]) w.change(p,()=>{heard(p.g,'paja');return true;});
  assert.deepEqual([old.g.sword,old.g.q],[false,Q.HERAA]);
  assert.deepEqual([now.g.sword,now.g.q],[true,Q.RIIMU]);
  for(const id of ['lyyli','paja','martta','onni','paja']) heard(old.g,id);
  assert.deepEqual([old.g.sword,old.g.q],[true,Q.RIIMU]);
  assert.match(talk('paja',{...old.g,q:Q.PAJA,sword:false})[0][1],/Kysyn muilta/);
});

test('1028 whoever was not asked denies the smith once, after the sword and before the elk falls',()=>{
  for(const [id,words] of [['martta',/^Mikä seppä/],['onni',/^En tunne ketään Ilpoa/]]) for(const q of [Q.RIIMU,Q.RISUT,Q.HIRVI]) {
    const g={...newGame(),early:true,q,sword:true};
    const lines=talk(id,g);
    assert.equal(lines.length,2);
    assert.match(lines[0][1],words);
    heard(g,id); heard(g,id);
    assert.deepEqual([g.met,g.q],[[id],q]);
    assert.deepEqual(talk(id,g),lines.slice(1));
  }
  // A greeting before the sword is no answer, and after the elk nobody denies him any more.
  const g={...newGame(),early:true};
  heard(g,'martta');
  assert.deepEqual(g.met,[]);
  for(const id of ['martta','onni']) assert.doesNotMatch(talk(id,{...g,q:Q.ILPO,sword:true})[0][1],/Mikä seppä|En tunne/);
});

test('900 A3 only the fallen hero learns to withstand the elk, even across restarts',()=>{
  Chapters.get(2);
  const {w,storage,data}=setup();
  let world=w;
  function damage(p,source) {
    Object.assign(p.h,{hp:100,hurt:0});
    hurtHero(world.place('korpi'),p.h,26,0,0,source);
    return 100-p.h.hp;
  }
  for(const falls of [0,1,2,2]) {
    const a=join(world,'a',{...save(),elkFalls:2}),b=join(world,'b');
    const f=world.place('korpi').foes.find(f=>f.kind==='hirvi');
    assert.equal(damage(b,f),26);
    assert.equal(damage(a,newFoe('turso',0,0,2)),damage(b,newFoe('turso',0,0,2)));
    assert.equal(damage(a,f),[26,17,7][falls]);
    Object.assign(f,{st:'act',move:'charge',awake:true,t:1,dx:1,dz:0});
    Object.assign(a.h,{x:f.x,z:f.z,hp:1,hurt:0});
    if(falls===1) {
      f.hp=300; f.st='chase';
      world.step(1/60);
      const wolf=world.place('korpi').foes.at(-1);
      Object.assign(wolf,{x:a.h.x,z:a.h.z,st:'act',t:.2});
    }
    world.step(1/60);
    assert.ok(a.g.down);
    assert.equal(data.get('reward:a').rev,Math.min(falls+1,2));
    assert.equal(data.get('reward:b').rev,0);
    world=new SharedWorld(storage);
  }
  const p=join(world,'c');
  Object.assign(p.h,{hp:0});
  world.step(1/60);
  assert.equal(data.get('reward:c').rev,0);
  world=new SharedWorld(storage);
  const d=join(world,'d'),elk=world.place('korpi').foes.find(f=>f.kind==='hirvi');
  Object.assign(d.h,{x:elk.x,z:elk.z,hp:1});
  join(world,'e');
  world.transaction=()=>{throw Error('budget')};
  Object.assign(elk,{st:'act',move:'charge',awake:true,t:1});
  assert.throws(()=>world.step(1/60),/budget/);
  assert.equal(data.get('reward:d').rev,0);
});

test('900 A3 disconnected rewards preserve help, stale bindings and invalid saves cannot grant it',()=>{
  const {w,storage,data}=setup();
  const a=join(w,'a'), area=w.place('korpi');
  const wolf=newFoe('susi',a.h.x,a.h.z,1);
  area.credit(wolf,'a',6,1);
  w.learnElk(a);
  assert.equal(w.snapshot(a).save.elkFalls,undefined);
  w.leave('a');
  w.award(wolf,area);
  assert.equal(data.get('reward:a').elkFalls,1);
  const resumed=join(w,'a');
  assert.equal(resumed.g.elkFalls,1);
  assert.ok(resumed.h.xp>a.h.xp);
  assert.throws(()=>w.learnElk(a),/Stale/);
  const row=data.get('reward:a');
  for(const elkFalls of [null,-1,3,'1',.5]) {
    data.set('reward:a',{...row,elkFalls});
    assert.equal(join(new SharedWorld(storage),'a'),null);
  }
  data.delete('reward:a');
  assert.equal(join(new SharedWorld(storage),'a',row.stats),null);
});

test('900 A3 an ordinary wolf beside an awake elk does not earn retry help',()=>{
  const {w,data}=setup();
  const a=join(w,'a'), area=w.place('korpi');
  const elk=area.foes.find(f=>f.kind==='hirvi');
  Object.assign(elk,{awake:true,st:'rest',t:1});
  Object.assign(a.h,{x:elk.x,z:elk.z,hp:1});
  area.foes.push(Object.assign(newFoe('susi',elk.x,elk.z,1),{awake:true,st:'act',t:.2}));
  w.step(1/60);
  assert.ok(a.g.down);
  assert.equal(data.get('reward:a').rev,0);
});
