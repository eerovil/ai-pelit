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
for(const first of [1,2,3]) test('F1 crossing after ending '+first,()=>{
  const {w,join,rows}=setup(),p=join('p',4,4);
  w.change(p,()=>{
    if(first===3) p.h.path.quests.fill(4,0,12);
    Object.assign(p.g,{first,seen:1<<(first-1)});
  });
  at(p,51,-162);
  p.g.ground.clear();
  function north() {
    command(w,p,{mz:-1});
    for(let i=0;i<24;i++) w.step(.025);
  }
  north();
  assert.equal(p.g.chapter,4);
  at(p,51,-162);
  north();
  assert.equal(p.g.chapter,5);
  const old=rows.get('reward:p').stats;
  assert.equal(w.join('p',old,'','',21,()=>true,true,false),null);
  const r=join('p');
  assert.deepEqual([r.g.chapter,r.g.q,r.g.first],[5,0,first]);
  at(r,51,-163);
  command(w,r,{mz:1});
  for(let i=0;i<24;i++) w.step(.025);
  assert.equal(Land.here(r.g),'4:suvanto');
  assert.equal(r.g.chapter,5);
});
test('F2 clues are ordered, personal and replayable',()=>{
  const {w,join}=setup(),p=join('p',5,0);
  function talk(id,x,z,q) {
    at(p,x,z);
    command(w,p,{pause:true,talk:id});
    command(w,p,{finish:id,opening:p.opening});
    assert.equal(p.g.q,q);
  }
  talk('aitta',51,-190,0);
  at(p,46,-170);
  command(w,p,{pause:true,talk:'vene5'});
  command(w,p,{finish:'vene5',opening:p.opening-1});
  assert.equal(p.g.q,0);
  talk('vene5',46,-170,1);
  assert.ok(solidAt(p.g,mid(51),mid(-199)));
  talk('aitta',51,-190,1);
  w.change(p,()=>Object.assign(p.g,{field:Chapters.get(5).sections.length}));
  talk('aitta',51,-190,2);
  assert.ok(!solidAt(p.g,mid(51),mid(-199)));
  const a=w.place('maa'),f=newFoe('tonttu',mid(51),mid(-207),5);
  a.credit(f,p.key);
  w.award(f,a);
  assert.equal(p.g.q,3);
  const xp=p.h.xp;
  talk('siru',53,-196,3);
  assert.equal(p.h.xp,xp);
});
for(const n of [5,6]) for(const step of [0,3]) test('F3/S3 job weapons, stale hand-ins, hunt credit '+n+'/'+step,()=>{
  const {w,join}=setup(),p=join('p',n,step),b=p.h.path;
  const a=w.place('maa');
  function kill(kind) {
    const f=newFoe(kind,p.h.x,p.h.z,n);
    a.credit(f,p.key);
    return ()=>w.award(f,a);
  }
  for(const e of Saga.tasks(n)) {
    const choose=()=>{
      const j=Saga.job(e,b,p.h.lvl),t=j.target,[x,z]=Land.origins[t.area];
      at(p,x+Math.floor(t.x),z+Math.floor(t.z));
      command(w,p,{action:j.action});
      assert.ok(p.result.ok,j.action);
    };
    const early=kill(e.enemy||'musta');
    choose();
    if(e.single) {
      early(); kill(n===6?'riutta':'olki')();
      assert.equal(b.quests[e.index],1);
      kill(e.enemy||'musta')();
    } else for(const t of e.targets) choose();
    choose();
    const rev=p.g.rev;
    command(w,p,{action:'job:'+e.index+':0:3'});
    assert.equal(p.g.rev,rev);
    assert.deepEqual(b.bag.filter(x=>x.name===e.reward).map(x=>[x.slot,x.kind,x.rare]),[[0,e.index-3*n+4,2]]);
  }
  assert.deepEqual(join('p').h.path.quests.slice(3*n-3,3*n),[4,4,4]);
});
for(const n of [5,6]) test('F4/S4 avoid the mill and punish the opening in chapter '+n,()=>{
  const results=[];
  for(const kind of [1,2,3]) for(const moving of [false,true]) {
    const {w,join}=setup(Saga.growth(n).level),p=join('fighter',n),h=p.h,b=h.path;
    at(p,51,n===6?-253:-203);
    Saga.add(b,{slot:0,kind,power:Saga.growth(n).gear,rare:1,chapter:n});
    command(w,p,{action:'use0'});
    assert.equal(Saga.kind(b),kind);
    h.hp=h.maxHp;
    w.step(.01);
    const f=w.place('maa').foes.find(o=>o.kind===Chapters.get(n).boss);
    let stunned=false,i=0;
    for(;i<3600 && f.hp>0 && h.hp>0;i++) {
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz)||1;
      const arc=((Math.atan2(-dx,-dz)-f.angle)%Math.PI+Math.PI)%Math.PI;
      const evade=moving && f.st==='wind' && (n===5?arc<.21+.65/d:
        f.t<1.4 && f.casts.some(c=>Math.hypot(c.x-h.x,c.z-h.z)<4));
      const dodge=evade && !h.dodgeCd;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const chase=moving && d>(f.st==='stun'?1.8:5) && (n===6 || f.st!=='wind');
      const mx=evade?(n===5?dz/d:f.casts[0].x<mid(51)?1:-1):chase?dx/d:0;
      const mz=evade?(n===5?-dx/d:0):chase?dz/d:0;
      command(w,p,{dodge,roll:i+1,angle:Math.atan2(mx,mz),mx,mz,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
      stunned ||= f.st==='stun';
    }
    results.push({kind,moving,stunned,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp});
  }
  console.log(results);
  assert.ok(results.every(r=>r.moving?r.stunned && r.left<=0 && r.hp>0:!r.stunned && r.hp<=0));
});
test('F1 no early crossing, no phantom fire, return by discovered fires',()=>{
  const {w,join,rows}=setup(),p=join('p');
  const [shore,field]=Saga.fires(5);
  assert.deepEqual([shore,field],Chapters.atlas.get(5).fires);
  at(p,53,-174);
  command(w,p,{action:'travel:'+field});
  assert.equal(p.result.ok,false);
  for(const fire of [shore,field]) Saga.visit(p.h.path,fire,true);
  for(const dest of [field,shore]) {
    command(w,p,{action:'travel:'+dest});
    assert.ok(p.result.ok);
    assert.equal(Land.here(p.g),dest.split('/')[0]);
    assert.equal(p.g.q,2);
  }
  w.change(p,()=>Object.assign(p.g,{chapter:4,q:3,seen:0,first:0}));
  at(p,51,-162);
  command(w,p,{mz:-1});
  for(let i=0;i<30;i++) w.step(.025);
  assert.equal(Land.here(p.g),'4:suvanto');
  const row=rows.get('reward:p');
  row.stats.q=row.stats.story.step=4;
  assert.equal(join('p'),null);
});
test('F4 only contributing heroes receive the fragment, even when away at victory',()=>{
  const {w,join}=setup(),p=join('p'),s=join('s'),r=join('r'),a=w.place('maa');
  const f=newFoe('tonttu',mid(51),mid(-207),5);
  a.credit(f,p.key);
  a.credit(f,r.key);
  w.leave(r.key);
  const next=join('p');
  a.credit(f,next.key);
  w.award(f,a);
  assert.deepEqual([next.g.q,join('r').g.q,s.g.q],[3,3,2]);
  const rev=next.g.rev;
  command(w,p,{action:'answer'});
  assert.equal(next.g.rev,rev);
});

test('F3 both hut doors have a walkable approach beside the flour trail',()=>{
  const {join}=setup(),p=join('baker');
  for(const x of [48,54]) {
    at(p,x,-185);
    assert.equal(Land.tile(x,-186),'b');
    assert.equal(Land.tile(x,-185),'.');
    assert.ok(fits(p.g,p.h.x,p.h.z,HERO.r));
  }
});

test('F5 old errands lead along local paths when both middle chapters are unloaded',()=>{
  const {join}=setup(),p=join('walker');
  Chapters.prune(new Set([5]));
  Land.trim(new Set());
  try {
    for(const [x,z] of [[45,-190],[59,-190],[52,-195],[51,-180],[51,-165]]) {
      at(p,x,z);
      for(const goal of [{x:mid(8),z:mid(7)},{x:mid(47),z:mid(-18)}]) {
        const step=Land.guide(p.g,goal);
        assert.equal(Land.chapter(Land.region(Math.floor(step.x/CELL),Math.floor(step.z/CELL))),5);
        assert.ok(step.z>p.h.z || step.x!==p.h.x);
        assert.ok(fits({...p.g,ground:null},step.x,step.z,HERO.r));
      }
    }
  } finally {
    Chapters.get(3); Chapters.get(4);
    Land.trim(new Set());
  }
});

for(const first of [1,2,3]) test('S1 north lane, old client and return after choice '+first,()=>{
  const {w,join,rows}=setup(),p=join('p');
  const north=()=>{
    at(p,51,-212);
    command(w,p,{mz:-1});
    for(let i=0;i<24;i++) w.step(.025);
  };
  north();
  assert.equal(p.g.chapter,5);
  w.change(p,()=>{
    const b=p.h.path;
    if(first===3) b.quests.fill(4,0,12);
    b.iron=7; b.skills[0]=1;
    return Object.assign(p.g,{q:3,first,seen:1<<(first-1)});
  });
  at(p,48,-182);
  command(w,p,{action:'job:12:0:0'});
  assert.equal(p.h.path.quests[12],1);
  const old=rows.get('reward:p').stats;
  p.g.through=5;
  north();
  assert.equal(p.g.chapter,5);
  p.g.through=6;
  north();
  assert.equal(p.g.chapter,6);
  assert.equal(w.join('p',old,'','',21,()=>true,true,true,5),null);
  const r=join('p');
  assert.deepEqual([r.g.chapter,r.g.first,r.g.q],[6,first,0]);
  for(const key of ['iron','skills','jobs','quests','worn','bag'])
    assert.deepEqual(r.h.path[key],old.path[key]);
  at(r,51,-213);
  command(w,r,{mz:1});
  for(let i=0;i<24;i++) w.step(.025);
  assert.equal(Land.here(r.g),'5:mylly');
  assert.equal(r.g.chapter,6);
});

test('S2 clues, defeat, lost victory reply and replay',()=>{
  const {w,join}=setup();
  let p=join('p',6,0);
  function talk(id,x,z,step) {
    at(p,x,z);
    command(w,p,{pause:true,talk:id});
    command(w,p,{finish:id,opening:p.opening});
    assert.equal(p.g.q,step);
  }
  talk('silakka',56,-244,0);
  talk('paatti',46,-221,1);
  assert.ok(solidAt(p.g,mid(51),mid(-249)));
  talk('silakka',56,-244,1);
  w.change(p,()=>Object.assign(p.g,{field:Chapters.get(6).sections.length}));
  talk('silakka',56,-244,2);
  assert.ok(!solidAt(p.g,mid(51),mid(-249)));
  const a=w.place('maa'),f=newFoe('harka',mid(51),mid(-257),6);
  a.credit(f,p.key);
  w.award(f,a);
  w.leave(p.key);
  p=join('p');
  const xp=p.h.xp;
  talk('kulta',50,-245,3);
  assert.equal(p.h.xp,xp);
});

test('S5 locked salt patches miss, two fighters earn the ending, a witness does not',()=>{
  const {w,join}=setup(19),a=w.place('maa');
  const p=join('one',6),q=join('two',6),r=join('three',6);
  at(p,51,-253); at(q,55,-252); at(r,46,-253);
  w.step(.01);
  const f=a.foes.find(o=>o.kind==='harka');
  assert.equal(w.snapshot(p).others.length,2);
  for(let i=0;i<100 && !(f.st==='wind' && f.t<.25);i++) w.step(.025);
  assert.ok(f.casts.some(c=>c.x===p.h.x && c.z===p.h.z));
  at(p,49,-255); at(q,53,-255);
  for(let i=0;i<50 && f.st!=='stun';i++) w.step(.025);
  assert.equal(f.st,'stun');
  assert.equal(f.casts,undefined);
  for(const hero of [p,q]) {
    hero.h.x=f.x; hero.h.z=f.z+1;
    command(w,hero,{tap:true,press:1});
  }
  for(let i=0;i<15;i++) w.step(.025);
  assert.equal(w.credit.get(f).size,2);
  w.leave(q.key);
  f.hp=0;
  w.step(.01);
  assert.deepEqual([p.g.q,join('two').g.q,r.g.q],[3,3,2]);
});

test('S4 fall with a remote player, return to fire and restart during retry',()=>{
  const {w,join,rows}=setup(19),p=join('p',6),a=w.place('maa');
  join('remote',5);
  w.change(p,()=>Object.assign(p.g,{rest:{area:'6:luoto',x:mid(8),z:mid(3)}}));
  at(p,51,-253);
  p.h.hp=1;
  for(let i=0;i<200 && !p.g.down;i++) w.step(.025);
  assert.ok(p.g.down);
  for(let i=0;i<100;i++) w.step(.025);
  assert.equal(Land.here(p.g),'6:luoto');
  at(p,51,-253);
  w.step(.01);
  const f=a.foes.find(o=>o.kind==='harka');
  assert.equal(f.hp,f.maxHp);
  assert.equal(w.credit.has(f),false);
  f.hp=1;
  const fresh=new SharedWorld({get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v))});
  const r=fresh.join('p',pack(p.g),'','',21);
  assert.deepEqual([r.g.chapter,r.g.q,Land.here(r.g)],[6,2,'6:luoto']);
  at(r,51,-253);
  fresh.step(.01);
  assert.equal(fresh.place('maa').foes.find(o=>o.kind==='harka').hp,f.maxHp);
});

test('S1 older flour client at the seam does not see salt combat',()=>{
  const {w,join}=setup(),old=join('old',5,3),p=join('p',6);
  old.g.through=5;
  at(old,51,-212);
  at(p,58,-221);
  w.step(.01);
  assert.ok(w.snapshot(p).foes.some(f=>f.kind==='riutta'));
  const state=w.snapshot(old);
  assert.ok(!state.foes.some(f=>f.chapter===6));
  assert.ok(!state.fx.some(e=>e.includes('riutta')));
});

test('S1 guide to an older errand from the islands with unloaded intervening terrain',()=>{
  const {join}=setup(),p=join('p',6);
  Chapters.prune(new Set([6]));
  Land.trim(new Set());
  try {
    at(p,51,-225);
    const step=Land.guide(p.g,{x:mid(8),z:mid(7)});
    assert.ok(step.z>p.h.z);
    assert.ok(fits(p.g,step.x,step.z,HERO.r));
  } finally {
    Chapters.get(3); Chapters.get(4); Chapters.get(5);
    Land.trim(new Set());
  }
});

for(const first of [1,2,3]) test('G1 north lane, old client and return after choice '+first,()=>{
  const {w,join,rows}=setup(),p=join('p',6);
  const north=()=>{
    at(p,51,-262);
    command(w,p,{mz:-1});
    for(let i=0;i<24;i++) w.step(.025);
  };
  north();
  assert.equal(p.g.chapter,6);
  w.change(p,()=>{
    const b=p.h.path;
    if(first===3) b.quests.fill(4,0,12);
    b.iron=7; b.skills[0]=1;
    return Object.assign(p.g,{q:3,first,seen:1<<(first-1)});
  });
  at(p,48,-182);
  command(w,p,{action:'job:12:0:0'});
  assert.equal(p.h.path.quests[12],1);
  const old=rows.get('reward:p').stats;
  p.g.through=6;
  north();
  assert.equal(p.g.chapter,6);
  p.g.through=7;
  north();
  assert.equal(p.g.chapter,7);
  assert.equal(w.join('p',old,'','',21,()=>true,true,true,6),null);
  const r=join('p');
  assert.deepEqual([r.g.chapter,r.g.first,r.g.q],[7,first,0]);
  for(const key of ['iron','skills','jobs','quests','worn','bag'])
    assert.deepEqual(r.h.path[key],old.path[key]);
  at(r,51,-263);
  command(w,r,{mz:1});
  for(let i=0;i<24;i++) w.step(.025);
  assert.equal(Land.here(r.g),'6:kari');
  assert.equal(r.g.chapter,7);
});

test('G2 clues, defeat, lost victory reply and replay',()=>{
  const {w,join}=setup();
  let p=join('p',7,0);
  function talk(id,x,z,step) {
    at(p,x,z);
    command(w,p,{pause:true,talk:id});
    command(w,p,{finish:id,opening:p.opening});
    assert.equal(p.g.q,step);
  }
  talk('muotti',51,-294,0);
  talk('hammas',46,-271,1);
  assert.ok(solidAt(p.g,mid(51),mid(-299)));
  talk('muotti',51,-294,1);
  w.change(p,()=>Object.assign(p.g,{field:Chapters.get(7).sections.length}));
  talk('muotti',51,-294,2);
  assert.ok(!solidAt(p.g,mid(51),mid(-299)));
  const a=w.place('maa'),f=newFoe('neito',mid(51),mid(-307),7);
  a.credit(f,p.key);
  w.award(f,a);
  w.leave(p.key);
  p=join('p');
  const xp=p.h.xp;
  talk('kansi',50,-295,3);
  assert.equal(p.h.xp,xp);
});

test('G3 fall with a remote player, return to fire and restart during retry',()=>{
  const {w,join,rows}=setup(22),p=join('p',7),a=w.place('maa');
  join('remote',5);
  w.change(p,()=>Object.assign(p.g,{rest:{area:'7:tori',x:mid(8),z:mid(3)}}));
  at(p,51,-303);
  p.h.hp=1;
  for(let i=0;i<200 && !p.g.down;i++) w.step(.025);
  assert.ok(p.g.down);
  for(let i=0;i<100;i++) w.step(.025);
  assert.equal(Land.here(p.g),'7:tori');
  at(p,51,-303);
  w.step(.01);
  const f=a.foes.find(o=>o.kind==='neito');
  assert.equal(f.hp,f.maxHp);
  assert.equal(w.credit.has(f),false);
  f.hp=1;
  const fresh=new SharedWorld({get:k=>structuredClone(rows.get(k)),put:(k,v)=>rows.set(k,structuredClone(v))});
  const r=fresh.join('p',pack(p.g),'','',21);
  assert.deepEqual([r.g.chapter,r.g.q,Land.here(r.g)],[7,2,'7:tori']);
  at(r,51,-303);
  fresh.step(.01);
  assert.equal(fresh.place('maa').foes.find(o=>o.kind==='neito').hp,f.maxHp);
});

test('G1 older salt client at the seam does not see gold combat',()=>{
  const {w,join}=setup(),old=join('old',6,3),p=join('p',7);
  old.g.through=6;
  at(old,51,-262);
  at(p,58,-271);
  w.step(.01);
  assert.ok(w.snapshot(p).foes.some(f=>f.kind==='vahti'));
  const state=w.snapshot(old);
  assert.ok(!state.foes.some(f=>f.chapter===7));
  assert.ok(!state.fx.some(e=>e.includes('vahti')));
});

test('G3 all three weapons need movement against the maiden',()=>{
  const results=[];
  for(const kind of [1,2,3]) for(const moving of [false,true]) {
    const {w,join}=setup(22),p=join('fighter',7),h=p.h,b=h.path;
    at(p,51,-306);
    for(let slot=0;slot<3;slot++) {
      Saga.add(b,{slot,...(slot?{}:{kind}),power:Saga.growth(7).gear,rare:1,chapter:7});
      command(w,p,{action:'use'+slot});
    }
    assert.equal(Saga.kind(b),kind);
    h.hp=h.maxHp;
    w.step(.01);
    const f=w.place('maa').foes.find(o=>o.kind==='neito');
    let i=0;
    for(;i<3600 && f.hp>0 && h.hp>0;i++) {
      const dodge=moving && !h.dodgeCd && f.st==='wind' && f.t<.3;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=moving && f.st!=='wind' && d>1.8;
      command(w,p,{dodge,roll:i+1,angle:h.x>mid(51)?-Math.PI/2:Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
      assert.notEqual(f.st,'stun');
    }
    results.push({kind,moving,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp});
  }
  console.log(results);
  assert.ok(results.every(r=>r.moving?r.seconds>=30 && r.left<=0 && r.hp>0:r.hp<=0));
});

test('G3 shared frozen warning, overlapping marks, absent fighter and witness',()=>{
  const {w,join}=setup(22),a=join('a',7),b=join('b',7),c=join('c',7);
  for(const p of [a,b,c]) at(p,51,-305);
  for(let i=0;i<36;i++) w.step(.025);
  const arena=w.place('maa'),f=arena.foes.find(o=>o.kind==='neito');
  const marks=w.snapshot(a).foes.find(o=>o.kind==='neito').casts;
  assert.equal(marks.length,3);
  assert.deepEqual(marks,w.snapshot(b).foes.find(o=>o.kind==='neito').casts);
  at(b,54,-305);
  const hp=b.h.hp;
  while(f.t>.02501) w.step(.025);
  assert.equal(a.h.hp,hp);
  w.step(f.t);
  assert.equal(b.h.hp,hp);
  assert.equal(a.h.hp,hp-Math.round(KIND.neito.dmg*Saga.growth(7).damage));
  arena.credit(f,a.key); arena.credit(f,b.key);
  w.leave(b.key);
  w.award(f,arena);
  assert.deepEqual([a.g.q,join('b').g.q,c.g.q],[3,3,2]);
});

for(const verdict of [0,1]) test('G4 binding buckle verdict '+verdict,()=>{
  const {w,join,rows}=setup(22),p=join('judge',7),b=p.h.path;
  const e=Saga.tasks(7)[0];
  const act=(action,ok)=>{
    command(w,p,{action});
    assert.equal(p.result.ok,ok,action);
  };
  for(let i=0;i<=3;i++) {
    const j=Saga.job(e,b,22),t=j.target;
    at(p,40+Math.floor(t.x),-298+Math.floor(t.z));
    if(i<3) act(j.action,true);
    else {
      act(j.action,false);
      act('quest18',false);
      act(j.action+':2',false);
      if(verdict) {
        w.change(p,()=>{
          for(let i=0;i<25;i++) Saga.add(b,{slot:1,rare:2,power:i+1,chapter:7});
          return true;
        });
        assert.ok(b.offer);
        act(j.action+':1',false);
        assert.equal(b.verdicts?.[18],undefined);
        act('decline',true);
      }
      act(j.action+':'+verdict,true);
      act(j.action+':'+(1-verdict),false);
    }
  }
  w.leave(p.key);
  const r=join('judge'),path=r.h.path;
  assert.equal(path.verdicts[18],verdict);
  assert.equal(path.quests[18],4);
  assert.equal(path.jobs[18],undefined);
  assert.deepEqual([...path.bag,path.offer].filter(o=>o?.name===e.reward).map(o=>o.slot),[2]);
  const row=rows.get('reward:judge');
  delete row.stats.path.verdicts;
  assert.equal(w.validRow(row),false);
});

for(const first of [1,2,3]) test('L1 north lane, old client and return after choice '+first,()=>{
  const {w,join,rows}=setup(),p=join('p',7);
  const north=()=>{
    at(p,51,-312);
    command(w,p,{mz:-1});
    for(let i=0;i<24;i++) w.step(.025);
  };
  north();
  assert.equal(p.g.chapter,7);
  w.change(p,()=>{
    const b=p.h.path;
    if(first===3) b.quests.fill(4,0,12);
    b.iron=8; b.skills[0]=1;
    return Object.assign(p.g,{q:3,first,seen:1<<(first-1)});
  });
  at(p,48,-182);
  command(w,p,{action:'job:12:0:0'});
  assert.equal(p.h.path.quests[12],1);
  const old=rows.get('reward:p').stats;
  p.g.through=7;
  north();
  assert.equal(p.g.chapter,7);
  p.g.through=8;
  north();
  assert.equal(p.g.chapter,8);
  assert.equal(w.join('p',old,'','',21,()=>true,true,true,7),null);
  const r=join('p');
  assert.deepEqual([r.g.chapter,r.g.first,r.g.q],[8,first,0]);
  for(const key of ['iron','skills','jobs','quests','worn','bag'])
    assert.deepEqual(r.h.path[key],old.path[key]);
  at(r,51,-313);
  command(w,r,{mz:1});
  for(let i=0;i<24;i++) w.step(.025);
  assert.equal(Land.here(r.g),'7:paja');
  assert.equal(r.g.chapter,8);
});

test('L1 clues, defeat, lost victory reply and replay',()=>{
  const {w,join}=setup();
  let p=join('p',8,0);
  function talk(id,x,z,step) {
    at(p,x,z);
    command(w,p,{pause:true,talk:id});
    command(w,p,{finish:id,opening:p.opening});
    assert.equal(p.g.q,step);
  }
  talk('lovi',51,-344,0);
  talk('jalki',46,-321,1);
  assert.ok(solidAt(p.g,mid(51),mid(-349)));
  talk('lovi',51,-344,1);
  w.change(p,()=>Object.assign(p.g,{field:Chapters.get(8).sections.length}));
  talk('lovi',51,-344,2);
  assert.ok(!solidAt(p.g,mid(51),mid(-349)));
  const a=w.place('maa'),f=newFoe('ahneus',mid(51),mid(-357),8);
  a.credit(f,p.key);
  w.award(f,a);
  w.leave(p.key);
  p=join('p');
  const xp=p.h.xp;
  talk('sampo',50,-345,3);
  assert.equal(p.h.xp,xp);
});

test('L2 all three weapons need movement against the blade',()=>{
  const results=[];
  for(const kind of [1,2,3]) for(const moving of [false,true]) {
    const {w,join}=setup(25),p=join('fighter',8),h=p.h,b=h.path;
    at(p,51,-356);
    for(let slot=0;slot<3;slot++) {
      Saga.add(b,{slot,...(slot?{}:{kind}),power:Saga.growth(8).gear,rare:1,chapter:8});
      command(w,p,{action:'use'+slot});
    }
    assert.equal(Saga.kind(b),kind);
    h.hp=h.maxHp;
    w.step(.01);
    const f=w.place('maa').foes.find(o=>o.kind==='ahneus');
    let i=0;
    for(;i<3600 && f.hp>0 && h.hp>0;i++) {
      const dodge=moving && !h.dodgeCd && f.st==='wind' && f.t<.22 && f.casts[0].side*(h.x-f.x)>=0;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=moving && d>1.8;
      const side=moving && f.casts?.[0].side;
      command(w,p,{dodge,roll:i+1,angle:-side*Math.PI/2,
        mx:side && side*dx>=-.6?-side:chase?dx/d:0,mz:chase?dz/d:0,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
      assert.notEqual(f.st,'stun');
    }
    results.push({kind,moving,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp});
  }
  console.log(results);
  assert.ok(results.every(r=>r.moving?r.seconds>=30 && r.left<=0 && r.hp>0:r.hp<=0));
});

for(const verdict of [0,1]) test('L4 binding shelter verdict '+verdict,()=>{
  const {w,join,rows}=setup(22),p=join('judge',8),b=p.h.path;
  const e=Saga.tasks(8)[0];
  const act=(action,ok)=>{
    command(w,p,{action});
    assert.equal(p.result.ok,ok,action);
  };
  for(let i=0;i<=3;i++) {
    const j=Saga.job(e,b,22),t=j.target;
    at(p,40+Math.floor(t.x),-348+Math.floor(t.z));
    if(i<3) act(j.action,true);
    else {
      act(j.action,false);
      act('quest21',false);
      act(j.action+':2',false);
      if(verdict) {
        w.change(p,()=>{
          for(let i=0;i<25;i++) Saga.add(b,{slot:1,rare:2,power:i+1,chapter:8});
          return true;
        });
        assert.ok(b.offer);
        act(j.action+':1',false);
        assert.equal(b.verdicts?.[21],undefined);
        act('decline',true);
      }
      act(j.action+':'+verdict,true);
      act(j.action+':'+(1-verdict),false);
    }
  }
  w.leave(p.key);
  const r=join('judge'),path=r.h.path;
  assert.equal(path.verdicts[21],verdict);
  assert.equal(path.quests[21],4);
  assert.equal(path.jobs[21],undefined);
  assert.deepEqual([...path.bag,path.offer].filter(o=>o?.name===e.reward).map(o=>o.slot),[2]);
  const row=rows.get('reward:judge');
  delete row.stats.path.verdicts;
  assert.equal(w.validRow(row),false);
});

test('L2 one blade, opposite sides and private credit',()=>{
  const {w,join}=setup(25),a=join('a',8),b=join('b',8);
  at(a,52,-356); at(b,50,-356);
  for(let i=0;i<36;i++) w.step(.025);
  const arena=w.place('maa'),f=arena.foes.find(o=>o.kind==='ahneus');
  const side=p=>w.snapshot(p).foes.find(o=>o.kind==='ahneus').casts[0].side;
  for(const [hit,safe,dir] of [[a,b,1],[b,a,-1]]) {
    assert.equal(side(a),dir);
    assert.equal(side(b),dir);
    const hp=hit.h.hp,other=safe.h.hp;
    while(f.t>.02501) w.step(.025);
    assert.equal(hit.h.hp,hp);
    w.step(f.t);
    assert.ok(hit.h.hp<hp);
    assert.equal(safe.h.hp,other);
    for(let i=0;i<60 && !f.casts;i++) w.step(.025);
  }
  arena.credit(f,a.key);
  w.award(f,arena);
  assert.deepEqual([a.g.q,b.g.q],[3,2]);
});

for(const n of [1,2]) test('L3 mill choice survives lost reply and keeps forge '+n,()=>{
  const {w,join,rows}=setup(25),p=join('p',8,3),other=join('peer',8,3);
  at(p,50,-345);
  const choose=i=>{
    command(w,p,{pause:true,talk:'sampo'});
    command(w,p,{action:'ending:'+p.ferry+':'+i});
    return p.result.ok;
  };
  assert.equal(choose(3),false);
  command(w,p,{pause:true,talk:"sampo"});
  const stale=p.ferry;
  w.change(p,()=>++p.h.path.iron);
  command(w,p,{action:"ending:"+stale+":"+n});
  assert.equal(p.result.ok,false);
  assert.equal(p.g.q,3);
  assert.ok(choose(n));
  assert.equal(choose(3-n),false);
  assert.equal(other.g.mill,undefined);
  at(other,50,-345);
  const peer=w.snapshot(other);
  assert.equal(peer.others.length,1);
  assert.equal(JSON.stringify(peer).includes('"mill"'),false);
  w.leave('p');
  const r=join('p'),b=r.h.path;
  assert.deepEqual([r.g.mill,r.g.q],[n,4]);
  at(r,6,6);
  w.change(r,()=>{
    b.iron=9;
    Saga.add(b,{slot:0,kind:1,power:Saga.cap(8)-2,rare:0,chapter:8});
    return Saga.act(r.g,r.h,'use0');
  });
  command(w,r,{action:'forge0'});
  assert.ok(r.result.ok);
  assert.equal(b.iron,6);
  const row=rows.get('reward:p');
  delete row.stats.story.mill;
  assert.equal(w.validRow(row),false);
});

test('L2 late arrival misses this sweep, leaving clears the next warning',()=>{
  const {w,join}=setup(25),a=join('a',8),b=join('b',8);
  at(a,51,-356); at(b,51,-347);
  for(let i=0;i<36;i++) w.step(.025);
  const arena=w.place('maa'),f=arena.foes.find(o=>o.kind==='ahneus');
  assert.equal(f.casts[0].side,1);
  assert.equal(Land.permits(b.g,f),false);
  at(b,51,-356);
  const hp=b.h.hp;
  f.slow=3;
  while(f.t>.02501) w.step(.025);
  w.step(.04);
  assert.ok(a.h.hp<hp);
  assert.equal(b.h.hp,hp);
  for(let i=0;i<110 && !f.casts;i++) w.step(.025);
  assert.equal(f.casts[0].side,-1);
  at(a,51,-347); at(b,51,-347);
  w.step(.025);
  assert.ok(!arena.foes.includes(f));
});

test('A1 waking at a distant fire loads its map before the first snapshot',()=>{
  const {w,join}=setup(),p=join('p',7,2);
  at(p,51,-305);
  p.g.rest={area:'3:maki',x:28.75,z:42.75};
  p.g.down=.01;
  p.h.hp=0;
  const before=p.g.generation||0;
  w.step(.02);
  assert.equal(Land.here(p.g),'3:maki');
  assert.equal(w.snapshot(p).down,0);
  assert.deepEqual([p.g.chapter,p.g.q,p.g.generation,p.h.hp],[7,2,before+1,p.h.maxHp]);
  w.step(.02);
});

for(const n of [5,6,7,8]) test('B private mill checkpoints survive reconnect '+n,()=>{
  const {w,rows,join}=setup(),story=Chapters.get(n);
  let p=join('traveller',n,1);
  const old=pack(p.g),before=structuredClone(p.h.path);
  for(const field of [-1,0,1.5,story.sections.length+1,null]) {
    assert.equal(unpack({...old,story:{...old.story,field}}),null);
  }
  for(const step of [0,2,3])
    assert.equal(unpack({...old,story:{...old.story,step,field:1}}),null);
  for(let field=1;field<=story.sections.length;field++) {
    w.change(p,()=>Object.assign(p.g,{field}));
    w.leave(p.key);
    p=w.join('traveller',old,'','',21);
    assert.equal(w.snapshot(p).save.story.field,field);
    assert.deepEqual(p.h.path,before);
  }
  w.leave(p.key);
  rows.get('reward:traveller').stats.story.field=-1;
  assert.equal(w.join('traveller',old,'','',21),null);
  rows.clear();
  assert.equal(w.join('traveller',old,'','',21),null);
});

for(const n of [5,6]) test('C two workers, one transaction and no spectator credit '+n,()=>{
  const {w,rows,join}=setup(),story=Chapters.get(n),s=story.sections[0];
  const a=join('a',n,1),b=join('b',n,1),c=join('c',n,1);
  function work(p,i) {
    Object.assign(p.h,s.points[i]);
    p.origin=s.points[i];
    p.reaped=p.bound=true;
  }
  for(const p of [a,b,c]) work(p,0);
  c.menu=true;
  const resolve=()=>story.resolve([a,b,c],(group,apply)=>w.together(group,apply));
  resolve();
  if(n===5) {
    assert.deepEqual([a.h.bundle,b.h.bundle,c.h.bundle],[1,1,undefined]);
    a.h.bundle=b.h.bundle=s.points.length-1;
    for(const p of [a,b]) work(p,p.h.bundle);
  } else {
    assert.deepEqual([a.h.water,b.h.water,c.h.water],[2,2,undefined]);
    work(a,1);work(b,2);
    resolve();
    assert.deepEqual([a.h.bundle,b.h.bundle],[6,6]);
    work(a,3);work(b,4);
  }
  w.change(b,()=>{b.h.path.iron++;return true});
  const old=structuredClone(rows);
  const transaction=w.transaction;
  w.transaction=()=>{throw Error('refused')};
  assert.throws(resolve,/refused/);
  assert.deepEqual(rows,old);
  w.transaction=transaction;
  for(const p of [a,b,c]) w.leave(p.key);
  const group=['a','b'].map(key=>join(key,n,1));
  for(const p of group) {
    assert.equal(p.g.field,undefined);
    assert.equal(p.h.bundle,undefined);
    p.h.bundle=n===5?s.points.length-1:6;
    if(n===6) p.h.water=1;
    work(p,n===5?p.h.bundle:3+group.indexOf(p));
  }
  let commits=0;
  w.transaction=(fn,count)=>{assert.equal(count,2);commits++;return fn()};
  story.resolve(group,(people,apply)=>w.together(people,apply));
  assert.equal(commits,1);
  w.transaction=transaction;
  for(const p of group) {
    w.leave(p.key);
    const restored=join(p.key,n,1),row=old.get('reward:'+p.key);
    assert.equal(restored.g.field,1);
    assert.equal(restored.g.rev,row.rev+1);
    assert.deepEqual(restored.h.path,row.stats.path);
  }
  assert.equal(join('c',n,1).g.field,undefined);
});

for(const n of [5,6]) test('B delivered quest helps in the main scene '+n,()=>{
  const {join}=setup(),story=Chapters.get(n),p=join('solo',n,1);
  p.origin=story.sections[0].points[0];
  Object.assign(p.h,p.origin);
  p.reaped=true;
  story.resolve([p],group=>assert.equal(group.length,0));
  assert.equal(n===5?p.h.cut:p.h.water,n===5?1:2);
  delete p.h.water;delete p.h.cut;
  p.h.path.quests[n===5?13:15]=4;
  story.resolve([p],group=>assert.equal(group.length,0));
  assert.equal(n===5?p.h.bundle:p.h.water,n===5?1:4);
});

for(const n of [5,6]) for(const delay of [12,120,360,'menu','death']) test('C staggered work '+n+' / '+delay,()=>{
  const {w,join}=setup(),s=Chapters.get(n).sections[0];
  const a=join('a',n,1),b=join('b',n,1),watch=join('c',n,1);
  function place(p,i) {
    Object.assign(p.h,s.points[i]);
    p.g.ground=new Set(Land.around(p.h));
  }
  for(const p of [a,b,watch]) place(p,0);
  if(n===6) {
    a.h.water=b.h.water=2;
    place(a,1);
  } else command(w,a,{tap:true,press:1});
  w.step(1/60);
  assert.equal(n===5?a.h.cut:a.h.bundle,n===5?1:2);
  if(delay==='menu') command(w,a,{pause:true});
  if(delay==='death') { a.g.down=2; a.h.hp=0; }
  for(let i=1;i<delay;i++) w.step(1/60);
  if(n===6) place(b,2);
  else command(w,b,{tap:true,press:1});
  w.step(1/60);
  const shared=n===5?[1,1]:[6,6];
  assert.deepEqual([a.h.bundle,b.h.bundle],delay<360?shared:n===5?[undefined,undefined]:[delay==='death'?undefined:2,4]);
  assert.equal(watch.h.bundle,undefined);
  if(n===6) assert.deepEqual([a.h.water,b.h.water],[delay==='death'?undefined:1,1]);
});

for(const n of [7,8]) test('B quests simplify the seal or double notch for that hero only '+n,()=>{
  const {join}=setup(),story=Chapters.get(n),a=join('a',n,1),b=join('b',n,1);
  a.h.path.quests[n===7?20:21]=n===7?3:4;
  for(const p of [a,b]) {
    if(n===8) p.g.field=1;
    p.origin=story.scene(p.g).points[0];
    Object.assign(p.h,p.origin);
    p.reaped=true;
    story.resolve([p],group=>assert.equal(group.length,0));
  }
  assert.equal(a.h.bundle,1);
  assert.equal(b.h.cut,1);
  assert.equal(b.h.bundle,undefined);
  b.reaped=false;
  b.h.x+=4.1;
  b.origin={x:b.h.x,z:b.h.z};
  story.resolve([b],()=>{});
  assert.equal(n===7?b.h.bundle:b.h.cut,n===7?1:undefined);
});

for(const n of [7,8]) for(const delay of [0,5,5.01,'pause']) test('C share a checkpoint once '+n+' / '+delay,()=>{
  const {w,join,rows}=setup(),story=Chapters.get(n),s=story.sections[0];
  const a=join('a',n,1),b=join('b',n,1);
  const last=s.points.length-1, contact=(p,i)=>{
    p.origin=s.points[i];
    Object.assign(p.h,p.origin);
    p.bound=p.reaped=true;
    p.h.bundle=(1<<i)-1;
    if(n===7) p.h.water=i+1;
  };
  const save=(group,apply)=>w.together(group,apply);
  contact(a,last-1);
  story.resolve([a],save,0);
  a.reaped=a.bound=false;
  a.paused=delay==='pause';
  contact(b,last);
  story.resolve([b,a],save,delay==='pause'?1:delay);
  assert.equal(rows.get('reward:b').stats.story.field,1);
  assert.equal(rows.get('reward:a').stats.story.field,delay<=5?1:undefined);
});

for(const n of [7,8]) for(const reverse of [false,true]) test('C lethal sword and arrow share the final link '+n+' / '+reverse,()=>{
  const {w,join}=setup(25),[a,b]= (reverse?['bow','sword']:['sword','bow']).map(key=>join(key,n));
  const z=n===7?-307:-357;
  for(const p of [a,b]) at(p,52,z);
  for(let i=0;i<36;i++) w.step(.025);
  const area=w.place('maa'),f=area.foes.find(o=>o.kind===Chapters.get(n).boss);
  const late=join('late',n);
  for(const p of [a,b,late]) at(p,50,z);
  while(f.casts) w.step(.025);
  assert.ok(f.opening);
  assert.equal(w.snapshot(late).foes.find(o=>o.kind===f.kind).opening,false);
  f.hp=1;
  command(w,w.players.get('sword'),{tap:true,press:1});
  for(let i=0;i<3;i++) w.step(.025);
  const bow=w.players.get('bow');
  area.shots.push({mine:true,owner:'bow',type:2,step:2,x:f.x,z:f.z,dx:1,dz:0,dmg:100,t:.2,v:10,
    access:{area:'maa',chapter:n,q:2,session:bow.id,generation:bow.g.generation,origin:Land.here(bow.g)}});
  w.step(.025);
  assert.deepEqual([a.g.q,b.g.q,late.g.q],[3,3,2]);
});

test('B1 two deaths in one step, separate returns in the forest and occupied hall',()=>{
  const {w,rows,join}=setup(19),p=join('one',6),q=join('two',1,6);
  let now=1000;
  w.now=()=>now;
  at(p,51,-253); at(q,8,-62);
  w.step(.01);
  const a=w.place('maa'),find=kind=>a.foes.find(o=>o.kind===kind);
  for(const [kind,hero] of [['harka',p],['hirvi',q]]) {
    const f=find(kind);
    a.credit(f,hero.key);
    f.hp=0;
  }
  w.step(.01);
  assert.equal(Object.keys(rows.get('bosses').deaths).length,2);
  assert.equal(p.g.q,3);
  now+=540000;
  w.step(.01);
  assert.ok(!find('harka') && !find('hirvi'));
  at(p,4,11);
  now+=60000;
  w.step(.01);
  assert.ok(find('hirvi') && !find('harka'));
  assert.equal(Object.keys(rows.get('bosses').deaths).length,1);
  at(p,51,-253);
  w.step(.01);
  assert.ok(find('harka'));
  assert.deepEqual(rows.get('bosses').deaths,{});
});
