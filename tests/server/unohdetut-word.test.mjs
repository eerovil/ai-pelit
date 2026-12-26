// #1031: where the story needs a word, the skill button is that word.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

for(const n of [2,3,4]) Chapters.get(n);
function hero(chapter,step,field) {
  const rows=new Map();
  const w=new SharedWorld({get:key=>structuredClone(rows.get(key)),put:(key,v)=>rows.set(key,structuredClone(v))});
  const save={...pack(newGame()),lvl:Saga.growth(4).level,maxHp:hpAt(13),damage:dmgAt(13),sword:true,open:true,fire:true};
  const p=w.join('p',save,'p','',19);
  w.change(p,()=>Object.assign(p.g,{chapter,q:step,field,first:0,seen:0}));
  w.leave('p');
  return {w,p:w.join('p',save,'p','',19)};
}
function at(p,o) {
  Object.assign(p.h,{x:o.x,z:o.z});
  p.g.ground=new Set(Land.around(p.h));
}
let spell=0;
function press(w,p,word) {
  w.command(p,{seq:(p.seq||0)+1,generation:p.g.generation,rev:p.g.rev,cast:true,spell:++spell,word});
  w.step(.02);
}
const until=(w,p,left)=>{ while(p.call.at-w.clock>left) w.step(.02); };

test('the crack takes Hohde with fire chosen and not one charge left',()=>{
  const {w,p}=hero(3,1),{crack}=Chapters.get(3);
  p.h.path.special=-1; p.h.word=0;
  at(p,{x:crack.x+1.2,z:crack.z});
  assert.equal(Saga.wanted(p.g,p.h).word,-2);
  press(w,p,-2);
  assert.equal(p.g.q,2);
  assert.ok(p.h.word<.1);
  assert.equal(p.h.path.special,-1);
  assert.equal(Saga.wanted(p.g,p.h),null);
});
test('a word said off its mark, or a wrong one, does nothing and is no fire either',()=>{
  const {w,p}=hero(3,1),{crack}=Chapters.get(3);
  p.h.word=2;
  at(p,{x:crack.x+2,z:crack.z});
  press(w,p,-2);
  at(p,crack);
  press(w,p,-3);
  press(w,p,-1);
  press(w,p,'x');
  assert.equal(p.g.q,1);
  assert.ok(p.h.word>=2);
  assert.equal(w.snapshot(p).lights.length,0);
});
test('Vastaa costs nothing too early, and the green opens the way at once',()=>{
  const {w,p}=hero(4,1);
  p.h.word=1;
  at(p,Chapters.get(4).footprint);
  w.step(.02);
  for(let i=0;i<2;i++) { until(w,p,1.5-i*.1); press(w,p,-3); }
  assert.equal(p.g.q,1);
  assert.ok(p.h.word>=1);
  until(w,p,Saga.GREEN);
  p.h.wordT=0;
  press(w,p,-3);
  assert.deepEqual([p.g.q,p.g.field],[2,1]);
});
test('a press the phone still saw as green counts though the ring has just closed',()=>{
  const {w,p}=hero(4,1);
  at(p,Chapters.get(4).footprint);
  w.step(.02);
  const first=p.call.at;
  while(w.clock<first+.2) w.step(.02);
  press(w,p,-3);
  assert.equal(p.g.q,2);
});
test('a reed trail starts with the lent word',()=>{
  const {w,p}=hero(4,2,1);
  p.h.word=0;
  const mark=Chapters.get(4).next(p.g).find(o=>o.action==='a');
  at(p,mark);
  w.step(.02);
  until(w,p,.5);
  press(w,p,-3);
  assert.equal(Math.floor(p.h.cut/10),mark.i);
  assert.equal(Saga.wanted(p.g,p.h),null);
});
test('the errands that need a word lend it as well',()=>{
  for(const [index,chapter,word] of [[7,3,-2],[9,4,-3],[10,4,-2]]) {
    const {w,p}=hero(chapter,3);
    p.h.path.special=-1; p.h.word=0;
    p.h.path.quests[index]=2; p.h.path.jobs={[index]:[0,2]};
    const e=Saga.tasks(chapter)[index%3],t=Saga.job(e,p.h.path,p.h.lvl).target;
    at(p,Land.point({...t,x:t.x*CELL,z:t.z*CELL}));
    assert.equal(Saga.wanted(p.g,p.h)?.word,word,e.name);
    w.step(.02);
    if(word===-3) until(w,p,.5);
    press(w,p,word);
    assert.equal(p.h.path.jobs[index][1],3,e.name);
  }
});
test('no word is lent anywhere else, and no text sends the player to choose one',()=>{
  const {p}=hero(4,3);
  at(p,Chapters.get(4).footprint);
  assert.equal(Saga.wanted(p.g,p.h),null);
  for(const n of [3,4]) {
    const c=Chapters.get(n), words=JSON.stringify([c.goals,c.enemies,c.talk(n===3?'salli':'tytti',{chapter:n,q:0})]);
    assert.ok(!/Taidot →|Valitse Taidoista/.test(words),words);
  }
});
