import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

Chapters.get(2);
const north=Chapters.get(3);
function flood(chapter,q,avoid=[]) {
  const view={area:'maa',chapter,q,sword:true,open:true,client:7};
  const cells=new Set(),todo=[[48,-52]];
  for(const [x,z] of todo) {
    const key=x+','+z;
    if(z>-49 || cells.has(key) || avoid.includes(key) || !fits(view,mid(x),mid(z),HERO.r)) continue;
    cells.add(key);
    todo.push([x-1,z],[x+1,z],[x,z-1],[x,z+1]);
  }
  return cells;
}

test('P1 P2 both approaches and arms, personal crossing, fires and all story and quest locations',()=>{
  const locked=flood(2,2),early=flood(3,1),open=flood(3,2);
  assert.ok(!locked.has('47,-58') && !locked.has('55,-58'));
  assert.ok(early.has('51,-86') && !early.has('51,-88'));
  for(const avoid of [['47,-58','48,-58','45,-73','44,-73','43,-73','46,-73'],
                     ['55,-58','56,-58','57,-73','58,-73','59,-73','60,-73']])
    assert.ok(flood(3,0,avoid).has('51,-86'),avoid.join(' '));
  for(const [id,a] of Object.entries(north.areas)) {
    const [u,v,width,height]=Chapters.atlas.get(3).land[id];
    assert.equal(a.map.length,height);
    a.map.forEach((row,z)=>{
      assert.equal(row.length,width,id+z);
      [...row].forEach((letter,x)=>{
        if(!SOLID.includes(letter)) assert.ok(open.has([u+x,v+z].join()),id+' '+[x,z]);
      });
    });
  }
  for(const s of [...north.spots,...north.errands.flatMap(e=>[e.giver,...e.targets])]) {
    const [x,z]=Land.origins[s.area];
    assert.ok(open.has([x+Math.floor(s.x),z+Math.floor(s.z)].join()),JSON.stringify(s));
  }
  for(const fire of Chapters.atlas.get(3).fires) {
    const [area,x,z]=fire.split('/');
    assert.equal(AREAS[area].map[z][x],'F');
    const p=Land.point(restAt({area},+x,+z));
    assert.ok(fits({area:'maa',client:7,chapter:3,q:2,sword:true},p.x,p.z,HERO.r));
  }
});

function setup() {
  const rows=new Map();
  const w=new SharedWorld({get:key=>structuredClone(rows.get(key)),put:(key,v)=>rows.set(key,structuredClone(v))});
  const save={...pack(newGame()),lvl:Saga.growth(3).level,sword:true,open:true,fire:true};
  function join(key,chapter=3,step=2) {
    if(!rows.has('reward:'+key)) {
      const p=w.join(key,save,key,'',19);
      w.change(p,()=>Object.assign(p.g,{chapter,q:step}));
      w.leave(key);
    }
    return w.join(key,save,key,'',19);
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
test('P1 finished lake advances once on restore, including at a distant fire',()=>{
  const {w,rows,join}=setup();
  const p=join('lake',2,3);
  assert.equal(p.g.chapter,3);
  assert.equal(p.g.q,0);
  assert.equal(p.g.rest.area,'kyla');
  assert.deepEqual(rows.get('reward:lake').stats.story,{chapter:3,step:0});
  w.leave('lake');
  assert.equal(join('lake').g.rev,p.g.rev);
  assert.equal(join('unfinished',2,2).g.chapter,2);
});
test('P2 learn, select, spend once, personal unlock at cast only and reload',()=>{
  const {w,join}=setup(),p=join('p',3,0),b=join('b',3,1);
  at(p,52,-68);
  command(w,p,{action:'glow'});
  assert.equal(p.result.ok,false);
  command(w,p,{talk:'salli',pause:true});
  command(w,p,{finish:'salli'});
  assert.equal(p.g.q,1);
  assert.equal(p.h.path.special,-1);
  command(w,p,{action:'glow'});
  assert.equal(p.h.path.special,-2);
  at(p,51,-85);
  at(b,51,-86);
  command(w,p,{cast:true,spell:1});
  w.step(.01);
  assert.equal(p.h.word,2);
  assert.equal(w.snapshot(p).lights[0].z,mid(-85));
  assert.deepEqual(Object.keys(w.snapshot(b).lights[0]).sort(),['end','id','start','x','z']);
  at(p,51,-86);
  command(w,p,{cast:true,spell:1});
  w.step(.5);
  assert.equal(p.g.q,1);
  assert.equal(w.snapshot(p).lights.length,1);
  p.h.word=0;
  command(w,p,{cast:true,spell:2});
  w.step(.01);
  assert.equal(p.g.q,1);
  p.h.word=2;
  command(w,p,{cast:true,spell:3});
  w.step(.01);
  assert.equal(p.g.q,2);
  assert.equal(b.g.q,1);
  assert.ok(!Land.permits(b.g,{x:mid(51),z:mid(-88)}));
  w.leave('p');
  const next=join('p');
  assert.equal(next.g.q,2);
  assert.equal(next.h.path.special,-2);
  Saga.reset(next.h);
  assert.ok(Saga.hasGlow(next.g));
});

function court(column=51) {
  const s=setup(),p=s.join('fighter');
  at(p,51,-97);
  const a=s.w.place('maa');
  s.w.step(.01);
  const f=a.foes.find(o=>o.kind==='louhi');
  assert.equal(f.st,'chase');
  at(p,column,-97);
  s.w.step(.8);
  assert.equal(f.move,'dive');
  return {...s,p,f,a};
}
for(const column of [43,60]) test('P4 dive reaches a stationary hero at column '+column,()=>{
  const {p,f,w}=court(column);
  assert.deepEqual(f.landing,{x:p.h.x,z:p.h.z});
  const hp=p.h.hp;
  w.step(1.5);
  assert.ok(p.h.hp<hp);
});
test('P4 lock, one impact, remaining recovery, alternating fan, safe bank and reset',()=>{
  const {p,f,a,w}=court();
  const landing={...f.landing};
  f.hp=f.maxHp*.49;
  at(p,54,-97);
  w.step(1.6);
  assert.equal(f.x,landing.x);
  assert.equal(p.h.hp,p.h.maxHp);
  assert.equal(f.st,'stun');
  assert.ok(Math.abs(f.t-.9)<1e-8);
  w.step(1);
  w.step(.5);
  assert.equal(f.move,'fan');
  assert.equal(f.fan.length,3);
  assert.deepEqual(w.snapshot(p).foes.find(o=>o.kind==='louhi').fan,f.fan);
  w.step(1.09);
  w.step(.01);
  assert.equal(a.shots.length,3);
  at(p,50,-105);
  w.step(.02);
  assert.equal(a.shots.length,0);
  assert.equal(f.st,'idle');
  assert.equal(f.hp,f.maxHp);
});
test('P4 pin at the boundary, simultaneous and disconnected helpers, no credit for misses',()=>{
  const {w,p,a,f,join,rows}=court();
  const helpers=['a','b','miss','watch'].map(key=>join(key));
  for(const h of helpers) {
    at(h,51,-97);
    h.h.x+=h.key==='miss'?3.01:3;
    command(w,h,{action:'glow'});
    if(h.key!=='watch') command(w,h,{cast:true,spell:1});
  }
  w.step(.01);
  w.leave('a');
  const late=join('late');
  at(late,51,-97);
  assert.equal(w.snapshot(late).lights.length,3);
  w.step(1.49);
  assert.equal(f.st,'stun');
  assert.equal(f.t,3);
  assert.equal(p.h.hp,p.h.maxHp);
  a.credit(f,p.key);
  f.hp=0;
  w.step(.01);
  for(const key of ['fighter','a','b','miss','watch','late']) {
    const stats=rows.get('reward:'+key).stats;
    assert.equal(stats.story.step,['fighter','a','b'].includes(key)?3:2,key);
  }
  assert.equal(join('a').g.q,3);
  at(p,50,-105);
  assert.equal(spotNear(p.g,p.h).id,'muisto');
  assert.ok(north.end.join(' ').includes('Lyyli kuoli'));
});
for(const timing of ['tie','expired','late']) test('P4 light timing '+timing,()=>{
  const {p,w,f,a}=court();
  command(w,p,{action:'glow'});
  w.step(1.4);
  if(timing==='expired') {
    w.light(a,p,p.h.x,p.h.z);
    const l=a.lights[0];
    l.end=w.clock+f.t;
    l.start=l.end-3;
  } else {
    p.h.wordT=timing==='late'?.11:f.t;
    command(w,p,{cast:true,spell:1});
  }
  w.step(.15);
  assert.equal(p.h.hp===p.h.maxHp,timing==='tie');
  assert.ok(Math.abs(f.t-(timing==='tie'?2.95:.95))<1e-8);
});
test('P2 a committed attack consumes light exposure, and a life flinches only once',()=>{
  const {w,join}=setup(),p=join('caster');
  at(p,11,-10);
  command(w,p,{action:'glow'});
  command(w,p,{cast:true,spell:1});
  w.step(.01);
  const a=w.place('maa');
  const f=a.foes.find(o=>o.x0===p.h.x && o.z0===p.h.z);
  assert.equal(f.st,'rest');
  const other=newFoe('susi',p.h.x,p.h.z);
  Object.assign(other,{st:'wind',t:.3});
  flinch(a,other);
  assert.equal(other.st,'wind');
  for(const o of [f,other]) {
    o.st='chase';
    flinch(a,o);
    assert.equal(o.st,'chase');
  }
  const boss=newFoe('hirvi',p.h.x,p.h.z);
  flinch(a,boss);
  assert.equal(boss.st,'idle');
});

test('P1 travel between discovered fires respects the crossing and keeps the ending',()=>{
  const {join,w}=setup(),p=join('return',3,1);
  const [shore,hill]=Saga.fires(3);
  assert.deepEqual([shore,hill],Chapters.atlas.get(3).fires);
  at(p,50,-68);
  for(const fire of [shore,hill]) Saga.visit(p.h.path,fire,true);
  command(w,p,{action:'travel:'+hill});
  assert.equal(p.result.ok,false);
  w.change(p,()=>{p.g.q=3;return true;});
  for(const dest of [hill,shore]) {
    command(w,p,{action:'travel:'+dest});
    assert.equal(p.result.ok,true);
    assert.equal(Saga.camp(p.g,p.h),dest);
    assert.equal(p.g.q,3);
  }
});
test('P2 changing spells discards a buffered press, even if switched straight back',()=>{
  const {w,join}=setup(),p=join('switch',3,1);
  at(p,51,-86);
  command(w,p,{action:'glow'});
  command(w,p,{cast:true,spell:1});
  command(w,p,{action:'fire'});
  command(w,p,{action:'glow'});
  for(const input of [{spell:1},{spell:2,generation:99},{},{spell:0}]) {
    command(w,p,{cast:true,...input});
    w.step(.01);
    assert.equal(p.g.q,1);
    assert.equal(w.snapshot(p).lights.length,0);
  }
});
test('P3 only finished errands preserve names in story order',()=>{
  const b=Saga.fresh();
  b.quests[8]=4;
  b.quests[7]=3;
  b.quests[6]=4;
  assert.deepEqual(north.rescues(b),['aatos','otso']);
  b.quests[7]=4;
  assert.deepEqual(north.rescues(b),['aatos','helmi','otso']);
});

test('P2 the crossing stops a locked hero, pursuit, knockback, light and shots in both directions',()=>{
  const {w,join}=setup(),p=join('early',3,1);
  at(p,51,-87);
  const x=p.h.x,z=p.h.z;
  const a=w.place('maa'),f=newFoe('kehraaja',x,mid(-88));
  a.heroes=[p.h];
  a.foes=[f];
  assert.ok(walk(p.g,p.h,0,-CELL,HERO.r));
  assert.ok(walk(a,f,0,CELL,.35));
  assert.equal(Land.boundary(f.x,f.z),'3:maki');
  assert.equal(Land.boundary(p.h.x,p.h.z),3);
  stepFoe(a,f,.01);
  assert.equal(f.st,'idle');
  w.light(a,p,x,z);
  a.t=w.clock;
  flinch(a,f);
  assert.equal(f.st,'idle');
  const hp=f.hp,life=p.h.hp;
  const shot={x,z,dx:0,dz:-1,v:CELL,t:2,dmg:30};
  a.shots=[{...shot,mine:true,type:3,radius:3,access:a.lights[0].access},
    {...shot,mine:true,access:a.lights[0].access},
    {...shot,z:mid(-88),dz:1,boundary:'3:maki'}];
  stepShots(a,1);
  assert.equal(f.hp,hp);
  assert.equal(p.h.hp,life);
  assert.equal(a.shots.length,0);
});

test('P3 personal finds, bell and white hunt pay once with a full bag, after victory',()=>{
  const {w,join,rows}=setup(),p=join('quest',3,3);
  const b=p.h.path;
  const [oar,bell,bird]=Saga.tasks(3);
  const visit=t=>{
    const [x,z]=Land.origins[t.area];
    at(p,x+Math.floor(t.x),z+Math.floor(t.z));
  };
  function choose(e,ok=true) {
    const j=Saga.job(e,b,p.h.lvl);
    visit(j.target);
    command(w,p,{action:j.action});
    assert.equal(p.result.ok,ok,j.action);
  }
  const a=w.place('maa');
  function kill(kind,late=false) {
    const f=newFoe(kind,p.h.x,p.h.z,3);
    a.credit(f,p.key);
    if(late) choose(bird);
    w.award(f,a);
  }
  visit(bird.giver);
  kill('valkosiipi',true);
  kill('yosiipi');
  assert.equal(b.quests[8],1);
  kill('valkosiipi');
  assert.equal(b.quests[8],3);
  choose(bell);
  choose(bell);
  choose(bell,false);
  command(w,p,{action:'glow'});
  command(w,p,{cast:true,spell:1});
  w.step(.01);
  assert.equal(b.quests[7],3);
  for(let i=0;i<3;i++) choose(oar);
  while(b.bag.length<24) Saga.add(b,{slot:0,kind:1,power:1,chapter:1,rare:0});
  for(const e of [bird,oar,bell]) {
    choose(e);
    const rev=p.g.rev;
    command(w,p,{action:'job:'+e.index+':0:3'});
    assert.equal(p.result.ok,false);
    assert.equal(p.g.rev,rev);
  }
  assert.equal(b.bag.length,24);
  assert.equal(b.iron,3);
  assert.equal(rows.has('waiting:quest:0'),false);
  assert.deepEqual(b.bag.filter(x=>x.quest).map(e=>e.kind).sort(),[1,2,3]);
  w.leave('quest');
  assert.deepEqual(north.rescues(join('quest').h.path),['aatos','helmi','otso']);
});

test('P4 level ten solo fights with the three weapon types, dodging or pinning',()=>{
  const results=[];
  for(const light of [false,true]) for(const forged of [false,true]) for(const kind of [1,2,3]) {
    const {w,p,f}=court(),h=p.h,b=h.path;
    Saga.add(b,{slot:0,kind,power:forged?Saga.cap(3):Saga.growth(3).gear,rare:1,chapter:3});
    command(w,p,{action:'use0'});
    assert.equal(Saga.kind(b),kind);
    if(light) command(w,p,{action:'glow'});
    let i=0;
    for(;i<3600 && f.hp>0 && h.hp>0;i++) {
      const wind=f.st==='wind' && f.move==='dive';
      const cast=light && wind && f.t<.45 && h.word>=1 && !h.wordT;
      const dodge=f.st==='wind' && f.t<.18 && (!wind || !light) && !h.dodgeCd;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=!wind && d>2;
      command(w,p,{cast,spell:i+1,dodge,roll:i+1,angle:h.x>mid(51)?-Math.PI/2:Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
    }
    results.push({light,kind,forged,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp});
  }
  console.log(results);
  assert.ok(results.every(r=>r.left<=0 && r.hp>0));
});
