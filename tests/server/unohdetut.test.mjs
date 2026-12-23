import test from 'node:test';
import assert from 'node:assert/strict';
import { SharedWorld } from '../../rooms/unohdetut.js';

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
  assert.equal(c.g.q,6);
  assert.equal(c.h.xp,12);
  assert.equal(b.g.q,7);
  const restarted=new SharedWorld(storage);
  for (const id of ['a','b']) {
    const p=join(restarted,id);
    assert.deepEqual([p.g.q,p.h.lvl,p.h.xp,p.g.area],[7,4,2,'kyla']);
    const again=join(restarted,id,restarted.snapshot(p).save);
    assert.deepEqual([again.g.q,again.h.lvl,again.h.xp],[7,4,2]);
  }
});
