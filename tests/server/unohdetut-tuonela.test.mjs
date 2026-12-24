import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

Chapters.get(2);
Chapters.get(3); const river=Chapters.get(4);
function setup() {
  const rows=new Map();
  const w=new SharedWorld({get:key=>structuredClone(rows.get(key)),put:(key,v)=>rows.set(key,structuredClone(v))});
  const save={...pack(newGame()),lvl:Saga.growth(4).level,sword:true,open:true,fire:true};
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
  command(w,p,{finish:'tytti'});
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
