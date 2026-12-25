import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

Chapters.get(2);
Chapters.get(3); const river=Chapters.get(4);
function setup() {
  const rows=new Map();
  const w=new SharedWorld({get:key=>structuredClone(rows.get(key)),put:(key,v)=>rows.set(key,structuredClone(v))});
  const save={...pack(newGame()),lvl:Saga.growth(4).level,maxHp:hpAt(13),damage:dmgAt(13),sword:true,open:true,fire:true};
  function join(key,chapter=4,step=2) {
    if(!rows.has('reward:'+key)) {
      const p=w.join(key,save,key,'',19);
      w.change(p,()=>Object.assign(p.g,{chapter,q:step,first:0,seen:0}));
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
test('T1 boat, lesson, personal crossing, late return',()=>{
  const {w,join}=setup(),p=join('p',3,3);
  at(p,52,-106);
  command(w,p,{pause:true,talk:'vene4'});
  command(w,p,{finish:'vene4'});
  assert.equal(p.g.chapter,4);
  assert.equal(p.g.q,0);
  at(p,54,-113);
  command(w,p,{pause:true,talk:'tytti'});
  command(w,p,{finish:'tytti',opening:p.opening});
  assert.equal(p.g.q,1);
  command(w,p,{action:'answer'});
  assert.equal(p.h.path.special,-3);
  at(p,51,-118);
  w.step(.02);
  const t=w.snapshot(p).call.at;
  while(w.clock<t-.1) w.step(.025);
  command(w,p,{cast:true,spell:1});
  for(let i=0;i<6;i++) w.step(.025);
  assert.equal(p.g.q,2);
  assert.ok(p.h.word<2.1);
  assert.ok(!Land.permits({...p.g,q:1},{x:mid(51),z:mid(-122)}));
  w.leave('p');
  const again=join('p');
  assert.equal(again.g.q,2);
  assert.equal(again.g.field,1);
  at(again,50,-105);
  assert.equal(spotNear(again.g,again.h).id,'muisto');
});
test('T4 every rescue subset counts only returns',()=>{
  const {join}=setup(),g=join('p',4,3).g;
  for(let mask=0;mask<128;mask++){
    const ids=[6,7,8,3,9,10,11];
    ids.forEach((i,j)=>g.heroes[0].path.quests[i]=mask>>j&1?4:j%4);
    assert.equal(river.choir(g).count,1+ids.filter((i,j)=>mask>>j&1).length);
    assert.equal(!!river.selection(g,3),mask===127);
  }
});
test('T5 ferry nonce, forgery, private first ending, late returns and replay',()=>{
  for(const first of [1,2,3]){
    const {w,join,rows}=setup(),p=join('p',4,3),peer=join('peer',4,3);
    at(p,51,-160); at(peer,51,-160);
    const open=()=>{command(w,p,{talk:'lautta',pause:true});return w.snapshot(p).ferry};
    const pick=(id,n)=>command(w,p,{action:'ending:'+id+':'+n});
    const old=open();
    command(w,p,{});
    const next=open();
    assert.notEqual(old,next);
    pick(old,1);
    assert.equal(p.g.q,3);
    pick(next,3);
    assert.equal(p.g.q,3);
    const rescue=()=>w.change(p,()=>p.h.path.quests.fill(4,3,12));
    if(first===3) rescue();
    pick(open(),first);
    assert.equal(p.g.q,4);
    assert.equal(p.g.first,first);
    assert.equal(peer.g.q,3);
    assert.equal(w.snapshot(peer).others[0].first,undefined);
    if(first!==3) rescue();
    for(const n of [1,2,3]) pick(open(),n);
    const rev=p.g.rev;
    pick(open(),1);
    assert.equal(p.g.rev,rev);
    w.leave('p');
    const again=join('p');
    assert.equal(again.g.first,first);
    assert.equal(again.g.seen,7);
    w.leave('p');
    rows.get('reward:p').stats.story.seen=0;
    assert.equal(join('p'),null);
  }
});

function court(){
  const s=setup(),p=s.join('fighter');
  at(p,51,-147);
  s.w.step(.01);
  const a=s.w.place('maa'), f=a.foes.find(o=>o.kind==='velka');
  return {...s,p,f,a};
}
test('T3 level thirteen solo fights with the three weapon types, dodging without VASTAA',()=>{
  const results=[];
  for(const forged of [false,true]) for(const kind of [1,2,3]) {
    const {w,p,f}=court(),h=p.h,b=h.path;
    h.hp=h.maxHp;
    Saga.add(b,{slot:0,kind,power:forged?Saga.cap(4):Saga.growth(4).gear,rare:1,chapter:4});
    command(w,p,{action:'use0'});
    assert.equal(Saga.kind(b),kind);

    let i=0;
    for(;i<3600 && f.hp>0 && h.hp>0;i++) {
      const wind=f.st==='wind' && f.move==='wake';
      const wave=w.place("maa").waves[0];
      const dodge=!h.dodgeCd && (wind && f.t<.18 || wave && !wave.hit.has(p.key) && Math.hypot(wave.x-h.x,wave.z-h.z)-(w.clock-wave.start)*9<1.6);
      const attack=i%36===0 && !dodge || kind!==2 && i%36===18;
      const dx=f.x-h.x,dz=f.z-h.z,d=Math.hypot(dx,dz);
      const chase=!wind && d>2;
      command(w,p,{dodge,roll:i+1,angle:h.x>mid(51)?-Math.PI/2:Math.PI/2,
        mx:chase?dx/d:0,mz:chase?dz/d:0,tap:attack,hit:kind===2,press:kind===2?1+Math.floor(i/36):i+1});
      w.step(1/60);
    }
    results.push({kind,forged,seconds:+(i/60).toFixed(2),hp:h.hp,left:f.hp});
  }
  console.log(results);
  assert.ok(results.every(r=>r.left<=0 && r.hp>0));
});
test('T4 reeds, wreck and marked hound pay once with a full bag, after victory',()=>{
  const {w,join,rows}=setup(),p=join('quest',4,3);
  const b=p.h.path;
  const [oar,bell,bird]=Saga.tasks(4);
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
    const f=newFoe(kind,p.h.x,p.h.z,4);
    a.credit(f,p.key);
    if(late) choose(bird);
    w.award(f,a);
  }
  visit(bird.giver);
  kill('kellohukka',true);
  kill('suohukka');
  assert.equal(b.quests[11],1);
  kill('kellohukka');
  assert.equal(b.quests[11],3);
  choose(bell);
  choose(bell);
  choose(bell,false);
  command(w,p,{action:'glow'});
  command(w,p,{cast:true,spell:1});
  w.step(.01);
  assert.equal(b.quests[10],3);
  for(let i=0;i<3;i++) choose(oar,i!==2);
  visit(Saga.job(oar,b,p.h.lvl).target);
  command(w,p,{action:'answer'});
  for(let i=0;i<75;i++) w.step(.025);
  command(w,p,{cast:true,spell:2});
  for(let i=0;i<12;i++) w.step(.025);
  assert.equal(b.quests[9],3);
  while(b.bag.length<24) Saga.add(b,{slot:0,kind:1,power:1,chapter:1,rare:0});
  for(const e of [bird,oar,bell]) {
    choose(e);
    const rev=p.g.rev;
    command(w,p,{action:'job:'+e.index+':0:4'});
    assert.equal(p.result.ok,false);
    assert.equal(p.g.rev,rev);
  }
  assert.equal(b.bag.length,24);
  assert.equal(b.iron,3);
  assert.equal(rows.has('waiting:quest:0'),false);
  assert.deepEqual(b.bag.filter(x=>x.quest).map(e=>e.kind).sort(),[1,2,3]);
  w.leave('quest');
  assert.equal(river.choir(join('quest').g).count,4);
});

test('T2 inclusive cast window, duplicate and overlapping casts spend once in earlier land',()=>{
  for(const time of [0,.6,.601]){
    const {w,join}=setup(),p=join('p'),h=p.h;
    at(p,8,8);
    command(w,p,{action:'answer'});
    command(w,p,{cast:true,spell:1});
    w.step(.01);
    const start=p.answer.start, hp=h.hp;
    command(w,p,{cast:true,spell:1});
    command(w,p,{cast:true,spell:2});
    const a=w.place('maa');
    if(time) for(let i=0;i<58;i++) w.step(.01);
    assert.ok(h.word>=2 && h.word<2.2);
    const dt=.02;
    a.shots.push({x:h.x-.7-Math.max(0,start+time-w.clock)*5,z:h.z,dx:1,dz:0,v:5,t:1,dmg:20,kind:'halla'});
    w.step(dt);
    assert.equal(h.hp,hp-(time>.6?20:0));
    assert.ok(!p.answer);
  }
});

test('T3 two replies to one wave, one stun, offline credit, no bystander credit',()=>{
  const {w,p,a,f,join}=court(),q=join('far'),observer=join('watch');
  at(q,51,-146);at(observer,52,-147);
  Object.assign(f,{st:'wind',move:'wave',awake:true,t:.01,t0:1.25});
  w.step(.01);
  const wave=a.waves[0];
  let until;
  for(const hero of [p,q]){
    const hp=hero.h.hp;
    const when=wave.start+Math.hypot(wave.x-hero.h.x,wave.z-hero.h.z)/wave.speed;
    while(w.clock<when-.2) w.step(.01);
    command(w,hero,{action:'answer'});
    command(w,hero,{cast:true,spell:1});
    while(w.clock<when+.01) w.step(.01);
    assert.equal(hero.h.hp,hp);
    assert.equal(f.st,'stun');
    until??=w.clock+f.t;
    assert.ok(Math.abs(until-w.clock-f.t)<1e-6);
  }
  w.leave(p.key);
  f.hp=0;
  w.step(.01);
  assert.equal(q.g.q,3);
  assert.equal(join(p.key).g.q,3);
  assert.equal(observer.g.q,2);
});
function flood(chapter,q,avoid=[]) {
  const view={area:'maa',chapter,q,sword:true,open:true,client:7};
  const cells=new Set(),todo=[[50,-105]];
  for(const [x,z] of todo) {
    const key=x+','+z;
    if(z>-105 || cells.has(key) || avoid.includes(key) || !fits(view,mid(x),mid(z),HERO.r)) continue;
    cells.add(key);
    todo.push([x-1,z],[x+1,z],[x,z-1],[x,z+1]);
  }
  return cells;
}
test('T1 both shores, safe ferry bypass, all errands and onward edge',()=>{
  Chapters.get(3); Chapters.get(4);
  const locked=flood(3,3),early=flood(4,1),open=flood(4,2);
  assert.ok(locked.has('52,-106') && !locked.has('52,-107'));
  assert.ok(early.has('51,-118') && !early.has('51,-121'));
  for(const [id,a] of Object.entries(river.areas)){
    const [u,v,width,height]=Chapters.atlas.get(4).land[id];
    assert.equal(a.map.length,height);
    a.map.forEach((row,z)=>{
      assert.equal(row.length,width);
      [...row].forEach((letter,x)=>{
        if(!'o~'.includes(letter)) assert.ok(open.has([u+x,v+z].join()),[u+x,v+z].join());
      });
    });
  }
  for(const side of [42,56]) {
    const avoid=Array.from({length:6},(_,i)=>[side+i,-131].join());
    for(let i=42;i<=61;i++) avoid.push(i+',-150');
    assert.ok(flood(4,2,avoid).has('51,-162'));
  }
});

test('T5 recovery around the ferry transaction and replay from a later chapter',()=>{
  for(const failure of ['denied','missing','before','after']){
    const {w,rows,join}=setup(),p=join('p',4,3);
    at(p,51,-160);
    command(w,p,{talk:'lautta',pause:true});
    const old=rows.get('reward:p');
    if(failure==='missing') rows.delete('reward:p');
    w.transaction=fn=>{
      if(failure==='denied') throw Error('closed');
      fn();
      if(failure==='before') rows.set('reward:p',old);
      throw Error('abort');
    };
    assert.throws(()=>command(w,p,{action:'ending:'+p.ferry+':1'}));
    if(failure==='missing'){
      assert.ok(!rows.has('reward:p'));
      continue;
    }
    const restored=new SharedWorld(w.storage).join('p',old.stats,'p','',19);
    assert.equal(restored.g.first,failure==='after'?1:0);
    assert.equal(restored.g.q,failure==='after'?4:3);
  }
  const {w,join}=setup(),p=join('later',4,3);
  w.change(p,()=>Object.assign(p.g,{chapter:5,q:1,first:2,seen:2}));
  at(p,51,-160);
  command(w,p,{talk:'lautta',pause:true});
  command(w,p,{action:'ending:'+p.ferry+':1'});
  assert.deepEqual([p.g.chapter,p.g.q,p.g.first,p.g.seen],[5,1,2,3]);
});

test('R2 old steps keep their place, only a new crossing starts echoes',()=>{
  const {w,join,rows}=setup();
  for(let q=0;q<=4;q++){
    const p=join('old'+q,4,Math.min(q,3));
    w.change(p,()=>{
      if(q===4) Object.assign(p.g,{q,first:2,seen:3});
      p.h.path.iron=13;
      return true;
    });
    const row=rows.get('reward:'+p.key);
    w.leave(p.key);
    const again=join(p.key);
    assert.equal(again.g.q,q);
    assert.ok(!river.scene(again.g));
    assert.deepEqual(rows.get('reward:'+p.key),row);
    assert.equal(again.h.path.iron,13);
    if(q===4) assert.deepEqual([again.g.first,again.g.seen],[2,3]);
  }
  assert.equal(Chapters.validMill({chapter:4,step:2,field:river.sections.length+1}),false);
  assert.equal(Chapters.validMill({chapter:4,step:3,field:1}),false);
});

function crossing(field=1) {
  const {w,rows,join}=setup(),a=join('a'),b=join('b');
  for(const p of [a,b]) {
    w.change(p,()=>Object.assign(p.g,{field}));
    at(p,51,-125);
    p.origin={x:p.h.x,z:p.h.z};
  }
  function finish(p,i) {
    const path=river.scene(p.g).paths[i],o=path.at(-1);
    Object.assign(p.h,{x:o.x,z:o.z,cut:10*i+o.j});
    Object.assign(p,{origin:o,bound:o.action==='r',reaped:o.action==='h'});
  }
  const resolve=(now,order=[a,b])=>river.resolve(order,(group,apply)=>w.together(group,apply),now);
  return {a,b,w,rows,join,finish,resolve};
}

test('R3 nearby helpers get five seconds in either order, never renewed by receiving help',()=>{
  for(const reverse of [true,false]) for(const delta of [0,5,5.001]) {
    const {a,b,finish,resolve}=crossing();
    const order=reverse?[b,a]:[a,b];
    finish(a,0);
    if(delta) resolve(0,order);
    finish(b,1);
    resolve(delta,order);
    assert.deepEqual([a.h.bundle,b.h.bundle],delta>5?[1,2]:[3,3]);
    assert.equal(a.fieldWork?.at,delta>5?undefined:0);
  }
  for(const block of ['other scene','menu','far']) {
    const {a,b,finish,resolve}=crossing();
    finish(a,0);
    resolve(0);
    if(block==='other scene') a.g.field++;
    if(block==='menu') a.menu=true;
    if(block==='far') at(a,42,-128);
    finish(b,1);
    resolve(1);
    assert.equal(b.h.bundle,2);
  }
});

test('R2 final party crossing survives stale input, rollback or loss of the reply',()=>{
  for(const failure of ['stale','rollback','lost']) {
    const n=river.sections.length;
    const {a,b,w,rows,finish,resolve}=crossing(n);
    const old=structuredClone(rows);
    for(const p of [a,b]) p.h.bundle=4;
    finish(a,0);finish(b,1);
    if(failure==='stale') b.g.rev--;
    else w.transaction=fn=>{
      fn();
      if(failure==='rollback') for(const [k,v] of old) rows.set(k,v);
      throw Error('interrupted');
    };
    assert.throws(()=>resolve(1),failure==='stale'?/Stale/:/interrupted/);
    const restored=new SharedWorld(w.storage);
    for(const p of [a,b]) {
      const row=old.get('reward:'+p.key);
      const q=restored.join(p.key,row.stats,p.key,'',24);
      assert.equal(q.g.rev,row.rev+(failure==='lost'?1:0));
      assert.equal(q.g.field,failure==='lost'?undefined:n);
      assert.equal(q.g.q,2);
      assert.equal(q.h.xp,row.stats.xp);
      assert.ok(!q.h.cut && !q.h.bundle);
    }
  }
});

test('R2 the shore stays open but a crossing hero cannot fight or inherit a shadow kill',()=>{
  const {a,b,w,join}=crossing(),area=w.place('maa');
  const f=newFoe('velka',mid(51),mid(-150),4);
  w.change(b,()=>delete b.g.field);
  at(a,51,-149);at(b,51,-149);
  assert.ok(Chapters.unlocked(a.g,'4:suvanto'));
  assert.ok(!Land.permits(a.g,f) && Land.permits(b.g,f));
  w.light(area,a,f.x,f.z);
  const light=area.lights.at(-1);
  area.credit(f,a.key);
  area.credit(f,b.key);
  w.leave(a.key);
  w.award(f,area);
  assert.equal(b.g.q,3);
  const again=join('a');
  assert.deepEqual([again.g.q,again.g.field],[2,1]);
  w.change(again,()=>delete again.g.field);
  assert.ok(Land.permits(again.g,f) && !Land.permits(light.access,f));
});

test('R1 every trail stays on land, a miss preserves work and only Aini’s rescuer sees her shortcut',()=>{
  for(const s of river.sections) for(const path of s.paths) for(const o of path) {
    const tile=river.areas.ruoko.map[Math.floor(o.z/CELL)+138][Math.floor(o.x/CELL)-40];
    assert.ok(tile && !'~o'.includes(tile),s.name+' '+o.x+' '+o.z);
  }
  const {a,b,w,resolve}=crossing(2);
  for(const p of [a,b]) {
    p.h.bundle=2;
    at(p,45,-124);
    p.origin={x:p.h.x,z:p.h.z};
  }
  resolve(0);
  assert.ok(!a.h.cut && !b.h.cut);
  a.h.path.quests[9]=4;
  for(const p of [a,b]) p.echo=w.callSite(p);
  resolve(1);
  assert.deepEqual([a.h.cut,b.h.cut],[2,1]);
  assert.deepEqual([a.h.bundle,b.h.bundle],[2,2]);
});

test('T3 opening the bag stops neither the wave nor an answer already spoken',()=>{
  for(const answer of [false,true]) {
    const {w,p,a,f}=court(),hp=p.h.hp;
    Object.assign(f,{st:'wind',move:'wave',awake:true,t:.01,t0:1.25});
    w.step(.01);
    const wave=a.waves[0];
    const when=wave.start+Math.hypot(wave.x-p.h.x,wave.z-p.h.z)/wave.speed;
    while(w.clock<when-.2) w.step(.01);
    if(answer) {
      command(w,p,{action:'answer'});
      command(w,p,{cast:true,spell:1});
      w.step(.01);
    }
    command(w,p,{pause:true});
    assert.ok(p.menu && !p.paused);
    while(w.clock<when+.01) w.step(.01);
    assert.equal(p.h.hp,answer?hp:hp-wave.damage);
    assert.ok(wave.hit.has(p.key));
    if(answer) assert.equal(f.st,'stun');
  }
});
