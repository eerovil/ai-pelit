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
    command(w,p,{finish:id});
    assert.equal(p.g.q,q);
  }
  talk('aitta',51,-190,0);
  talk('vene5',46,-170,1);
  talk('vene5',46,-170,1);
  assert.ok(solidAt(p.g,mid(51),mid(-199)));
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
for(const n of [5,6]) test('F4/S4 dodge and punish a missed charge in chapter '+n,()=>{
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
      const wind=f.st==='wind' && f.move==='charge';
      const dodge=moving && !h.dodgeCd && wind && f.t<.12;
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=moving && f.st==='stun' && d>(kind===1?2:5);
      command(w,p,{dodge,roll:i+1,angle:h.x>mid(51)?-Math.PI/2:Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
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
    command(w,p,{finish:id});
    assert.equal(p.g.q,step);
  }
  talk('silakka',56,-244,0);
  talk('paatti',46,-221,1);
  assert.ok(solidAt(p.g,mid(51),mid(-249)));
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

test('S5 a locked charge misses, two fighters earn the ending, a witness does not',()=>{
  const {w,join}=setup(19),a=w.place('maa');
  const p=join('one',6),q=join('two',6),r=join('three',6);
  at(p,51,-253); at(q,55,-252); at(r,46,-253);
  w.step(.01);
  const f=a.foes.find(o=>o.kind==='harka');
  assert.equal(w.snapshot(p).others.length,2);
  for(let i=0;i<100 && !(f.st==='wind' && f.t<.25);i++) w.step(.025);
  assert.equal(f.move,'charge');
  const stop=f.z+f.breakAt;
  at(p,48,-251); at(q,53,-255);
  for(let i=0;i<50 && f.st!=='stun';i++) w.step(.025);
  assert.equal(f.st,'stun');
  assert.ok(Math.abs(f.z-stop)<.01);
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
