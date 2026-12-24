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
