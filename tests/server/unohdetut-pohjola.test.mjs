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
  const save={...pack(newGame()),sword:true,open:true,fire:true};
  function join(key,chapter=3,step=2) {
    if(!rows.has('reward:'+key)) {
      const p=w.join(key,save,key,'',12);
      w.change(p,()=>Object.assign(p.g,{chapter,q:step}));
      w.leave(key);
    }
    return w.join(key,save,key,'',12);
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
