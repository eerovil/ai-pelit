import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('../../games/unohdetut/v68/strikes.js',import.meta.url),'utf8');
const Strikes=vm.runInNewContext(code+';Strikes',{HERO:{hit:.34},Saga:{kind:o=>o.kind},clamp:(v,a,b)=>Math.min(b,Math.max(a,v))});
const row=o=>({kind:1,hp:5,dodge:0,swing:0,combo:0,swingId:'a',...o});
const dt=1/60;
// Six pictures for every news, as on the phone.
const play=(body,rows)=>rows.flatMap(o=>Array.from({length:6},()=>Strikes.friend(body,o,dt).swing));

test('a friend\'s strike plays once, only forward, between the news',()=>{
  const body={};
  play(body,[row()]);
  const seen=play(body,[.3,.2,.1,0,0].map(swing=>row({swingId:'b',swing})));
  assert.ok(Math.abs(seen[0]-.3)<1e-9);
  for(let i=1;i<seen.length;i++) assert.ok(seen[i]<seen[i-1] || seen[i]===0,`${i}: ${seen}`);
  assert.ok(seen.filter(Boolean).length>=17);
  assert.equal(seen.at(-1),0);
});
test('a new strike cuts the old one and is drawn as its own',()=>{
  const body={};
  play(body,[row(),row({swingId:'b',swing:.3})]);
  const next=Strikes.friend(body,row({swingId:'c',swing:.3,combo:2}),dt);
  assert.deepEqual([next.combo,Math.round(next.swing*100)],[2,30]);
});
test('a strike already under way, a dodge, a death and another weapon play nothing',()=>{
  assert.equal(Math.max(...play({},[row({swingId:'b',swing:.3})])),0);
  for(const cut of [{dodge:.2},{hp:0},{kind:2,swing:0}]) {
    const body={};
    play(body,[row(),row({swingId:'b',swing:.3})]);
    assert.equal(Strikes.friend(body,row({swingId:'b',swing:.2,...cut}),dt).swing,cut.swing??0);
    assert.equal(Math.max(...play(body,[row({swingId:'b',swing:.1})])),0,JSON.stringify(cut));
  }
});
test('a bow and a staff are left as the world tells them',()=>{
  const o=row({kind:2,swing:.22}), body={};
  assert.equal(Strikes.friend(body,o,dt),o);
  assert.equal(Strikes.friend(body,o,dt),o);
});
