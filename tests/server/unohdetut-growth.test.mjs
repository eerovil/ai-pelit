import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

test('G3 local gear keeps fights meaningful through chapter 100',()=>{
  Chapters.get(2);
  for(let n=1;n<=100;n++) {
    const {level,gear,xp}=Saga.growth(n);
    const f=newFoe('susi',0,0,n);
    for(const attack of [0,Math.min(10,level-1)]) {
      const h=newGame().heroes[0];
      h.lvl=level;
      h.path.stats[0]=Math.floor((level-1)/2);
      h.path.skills[0]=attack;
      h.path.weapon=gear;
      Saga.derive(h);
      const hits=Math.ceil(f.hp/h.damage);
      assert.ok(hits>=2 && hits<=5,hits);
    }
    assert.ok(Saga.experience(f,level+5)<Saga.experience(f,level));
    if(n>1) assert.ok(xp/Saga.experience(f,level)>=40);
  }
});

test('G1 G2 Q1 the lake detour earns levels and points with four kinds of jobs',()=>{
  assert.equal(Saga.growth(2).level,7);
  const rows=[...Saga.tasks(1),...Saga.tasks(2)];
  assert.equal(new Set(rows.map(e=>e.type)).size,4);
  assert.ok(rows.every(e=>e.giver.name && e.targets.length));
  const g=newGame(),h=g.heroes[0];
  h.lvl=5;
  const f=newFoe('rapu',0,0,2);
  for(let i=0;i<20;i++) gain(g,h,Saga.experience(f,h.lvl));
  assert.equal(h.lvl,5);
  for(let i=0;i<73;i++) gain(g,h,Saga.experience(f,h.lvl));
  assert.equal(h.lvl,7);
  assert.equal(Saga.left(h,'stats'),6);
  assert.equal(g.fx.filter(e=>e[0]==='level').length,2);
});
