import test from 'node:test';
import assert from 'node:assert/strict';
import {SharedWorld} from '../../rooms/unohdetut.js';

function setup() {
  const data=new Map();
  const storage={get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v))};
  const w=new SharedWorld(storage);
  const save={...pack(newGame()),sword:true,open:true,fire:true,q:6,story:{chapter:1,step:6}};
  const join=(id,rest=save.rest,v=7)=>w.join(id,{...save,rest},'Testi','haalari',v);
  return {data,w,join,save};
}
function at(p,x,z) {
  Object.assign(p.h,{x,z});
  p.g.ground=new Set(Land.around(p.h));
}
function run(w,count) { for(let i=0;i<count;i++) w.step(1/60); }

test('W1 W4 routes, alternate passes, returns and all durable anchors',()=>{
  const {join}=setup();
  const p=join('walk');
  function flood(chapter,q,avoid=[]) {
    const g={...p.g,ground:null,chapter,q,open:chapter>1||q>=6};
    const todo=[[4,11]],seen=new Set();
    for(const [x,z] of todo){
      const key=x+','+z;
      if(seen.has(key)||avoid.includes(key)||!fits(g,mid(x),mid(z),HERO.r)) continue;
      seen.add(key);
      if(Land.tile(x,z)!=='G') todo.push([x+1,z],[x-1,z],[x,z+1],[x,z-1]);
    }
    return seen;
  }
  const early=flood(1,4),bog=flood(1,6),lake=flood(2,0),all=flood(2,2);
  assert.ok(early.size>all.size/2 && all.size>2600);
  assert.ok(!early.has('6,-37') && bog.has('6,-37') && !bog.has('47,-18'));
  assert.ok(lake.has('47,-18') && !lake.has('47,-44') && all.has('47,-44'));
  for(const gates of [['8,-33','9,-33','36,-25','36,-24'],['29,-33','30,-33','36,-12','36,-11','36,-10','36,-9']]) {
    const way=flood(2,2,gates);
    for(const dest of ['6,-37','47,-18','-19,-19','25,-56']) assert.ok(way.has(dest),dest);
  }
  for(const b of Land.cache.values()) for(const f of b.spawns)
    assert.ok(all.has([Math.floor(f.x/CELL),Math.floor(f.z/CELL)].join()),f.kind);
  for(const [x,z,id,u,v] of Land.cells('F')) {
    assert.ok(all.has([x,z].join()));
    const local=restAt({area:id,open:true},u,v);
    const pt=Land.point(local);
    assert.ok(fits({...p.g,ground:null,chapter:2,q:2},pt.x,pt.z,HERO.r),id);
    assert.equal(Land.region(x,z),id);
    assert.ok(Saga.fires(Land.chapter(id)).includes([id,u,v].join('/')));
  }
  for(const area of ['kyla','metsa','korpi']) for(const [x,z] of cellsOf(area,'G').filter((_,i)=>!(i%2))) {
    const rest={area,x:(x+1)*CELL,z:mid(z)+(z?-3:3)};
    const legacy=join(area+z,rest,6);
    const modern=join(area+z,rest);
    assert.equal(modern.g.area,'maa');
    assert.deepEqual(pack(modern.g).rest,legacy.g.rest);
    assert.deepEqual(join(area+z,rest,6).g.rest,rest);
  }
});
test('W2 W7 adjacent phones share one pursuit, one kill and two durable awards',()=>{
  const {w,join,data}=setup(),a=join('a'),b=join('b');
  at(a,29.8,-23); at(b,30.2,-23);
  run(w,1);
  const place=w.places.maa;
  const wolf=place.foes.find(f=>f.x0===mid(11)&&f.z0===mid(-10));
  assert.ok(wolf);
  Object.assign(wolf,{x:29.95,z:-23,st:'chase',hp:38,t:1});
  assert.equal(w.snapshot(a).others.length,1);
  assert.equal(w.snapshot(b).others.length,1);
  for(const p of [a,b]) w.command(p,{tap:true,press:1});
  run(w,6);
  assert.equal(wolf.hp,38);
  run(w,2);
  assert.equal(place.waiting.filter(o=>o.f===wolf).length,1);
  for(const p of [a,b]){
    const s=w.snapshot(p);
    assert.equal(s.hero.xp,10);
    assert.equal(s.fx.filter(e=>e[0]==='hit'&&e[5].life===wolf.life).length,1);
    assert.equal(w.snapshot(p).fx.length,0);
    assert.equal(data.get('reward:'+p.key).stats.xp,10);
  }
  w.leave('b');
  assert.equal(join('b').h.xp,10);
  assert.equal(w.snapshot(a).others.length,0);
  run(w,3);
  assert.equal(a.h.xp,10);
});
test('W3 sweeping a missing square blocks held motion, dodge and pushes until ready',()=>{
  const {w,join}=setup(),p=join('edge');
  at(p,29,mid(14));
  w.command(p,{seq:1,blocks:['0:1'],mx:1,dodge:true});
  run(w,50);
  assert.ok(p.h.x<=30-HERO.r && p.h.x>29);
  hurtHero(w.places.maa,p.h,1,1,0);
  assert.ok(p.h.x<=30-HERO.r);
  w.command(p,{seq:2,mx:-1}); run(w,10);
  assert.ok(p.h.x<29);
  w.command(p,{seq:3,mx:1,blocks:Land.around(p.h)}); run(w,30);
  assert.ok(p.h.x>30);
  const prev=p.g.generation||0;
  enter(p.g,'kyla',p.g.rest);
  w.command(p,{seq:4,generation:prev,blocks:Land.around(p.h),action:'stat0',rev:p.g.rev});
  assert.equal(p.result.ok,false);
  assert.equal(p.g.ground.size,0);
});

test('W5 100 populated plots retain only nearby terrain, identities and chapter data',()=>{
  const {w,join,data}=setup();
  const people=Array.from({length:8},(_,i)=>join('p'+i));
  function measure(label) {
    run(w,20);
    const start=performance.now();
    run(w,120);
    const us=(performance.now()-start)*1000/120;
    const bytes=people.map(p=>JSON.stringify(w.snapshot(p)).length);
    console.log(label,{us:Math.round(us),bytes:Math.max(...bytes),blocks:Land.cache.size,foes:w.places.maa.foes.length});
    const save=JSON.stringify(data.get('reward:p0')).length;
    console.log(label,'save',save);
    return [Land.cache.size,w.places.maa.foes.length,Math.max(...bytes),save];
  }
  const before=measure('four gathered');
  let reads=0;
  for(let n=5;n<=100;n++) {
    Land.register(n,{land:{isle:[n*48,0,12,12]}});
    Chapters.add(n,()=>{
      reads++;
      return {areas:{isle:{map:['..F...w.....',...Array(11).fill('............')]}},letters:{w:'susi'},last:8};
    });
  }
  const after=measure('100 gathered');
  assert.deepEqual(after.slice(0,2),before.slice(0,2));
  assert.ok(Math.abs(after[2]-before[2])<16); // timestamp digits
  assert.equal(reads,0);
  assert.equal(after[3],before[3]);
  for(let i=0;i<8;i++) {
    const p=people[i];
    p.g.chapter=100;
    at(p,mid((100-i)*48+3),mid(3));
  }
  const spread=measure('100 spread');
  assert.ok(spread[0]<=8*9 && spread[1]===8);
  assert.equal(reads,8);
  for(let n=5;n<=100;n++) {
    for(const p of people) at(p,mid(n*48+3),mid(3));
    run(w,2);
    assert.ok(Chapters.loaded.size<=5);
    assert.ok(Land.cache.size<=9);
    assert.equal(Land.here(people[0].g),n+':isle');
    assert.equal(w.places.maa.foes.length,1);
  }
});

for(const alone of [false,true]) test('W2 a crossing cast keeps its own damage credit after disconnect, alone='+alone,()=>{
  const {w,join}=setup(),a=join('caster'),b=join('nearby');
  at(a,29,-23); at(b,32,-23);
  run(w,1);
  const place=w.places.maa;
  const wolf=place.foes.find(f=>f.x0===mid(11)&&f.z0===mid(-10));
  Object.assign(wolf,{x:32,z:-23,st:'rest',hp:1,t:2});
  w.command(a,{cast:true,spell:4});
  run(w,1);
  assert.equal(w.snapshot(b).shots.length,1);
  assert.ok(!JSON.stringify(w.snapshot(b)).includes('caster'));
  if(alone) w.leave(b.key);
  w.leave(a.key);
  assert.ok(w.draining());
  run(w,20);
  assert.ok(!w.draining());
  assert.equal(join('caster').h.xp,10);
  assert.equal(b.h.xp,0);
});

test('W4 victory cards pause the winner while summoned wolves are still alive',()=>{
  const {w,join}=setup(),p=join('winner');
  at(p,mid(8),mid(-65));
  run(w,1);
  const a=w.places.maa,boss=a.foes.find(f=>f.kind==='hirvi');
  at(p,boss.x,boss.z+1);
  Object.assign(boss,{hp:1,st:'chase',t:1,awake:true});
  run(w,1);
  w.command(p,{tap:true,press:1});
  run(w,8);
  assert.equal(p.g.q,Q.ILPO);
  assert.ok(a.foes.some(f=>f.kind==='susi' && !a.spawns.has(f) && f.hp>0));
  w.command(p,{pause:true});
  run(w,20*60);
  assert.equal(p.h.hp,p.h.maxHp);
  assert.equal(p.g.down,0);
  assert.equal(Land.here(p.g),'korpi');
  w.command(p,{pause:false});
  assert.equal(p.paused,false);
});

test('W4 warn once per approach to either forest exit until armed',()=>{
  const {w}=setup(),p=w.join('new',pack(newGame()),'Testi','haalari',7);
  function visit(x,z,mx=0,mz=0){
    at(p,x,z);
    w.command(p,{mx,mz});
    run(w,180);
    return w.snapshot(p).fx.filter(([k,s])=>k==='hint' && s==='Metsään ei kannata mennä paljain käsin.').length;
  }
  assert.equal(visit(mid(8),mid(1),0,-1),1);
  assert.equal(visit(mid(8),mid(1),0,-1),1);
  assert.equal(visit(mid(18),mid(12),1),1);
  assert.equal(visit(mid(4),mid(14),0,1),0);
  assert.equal(visit(mid(1),mid(12),-1),0);
  p.g.sword=true;
  assert.equal(visit(mid(8),mid(1),0,-1),0);
});

test('F1 F2 M1 five detours before the thicket, durable per hero, no map-only travel',()=>{
  const {join,w,save}=setup();
  let p=join('scout',undefined,8);
  const g={...p.g,ground:null,open:false};
  const queue=[[4,11,0]], seen=new Map();
  for(const [x,z,d] of queue) {
    if(seen.has(x+','+z)||!fits(g,mid(x),mid(z),HERO.r)) continue;
    seen.set(x+','+z,d);
    for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]) queue.push([x+i,z+j,d+1]);
  }
  const sites=Land.sites.filter(s=>s.kind!=='pack' && Land.region(s.x,s.z)==='metsa');
  assert.ok(new Set(sites.map(s=>s.kind)).size>=5);
  let seconds=0;
  for(const s of sites) {
    seconds+=2*seen.get(s.x+','+s.z)*CELL/HERO.speed;
    at(p,mid(s.x),mid(s.z));
    run(w,1);
    assert.ok(p.h.path.finds.includes(s.id));
    if(s.enemies) assert.ok(w.snapshot(p).foes.some(f=>f.x0===p.h.x && f.z0===p.h.z));
  }
  assert.ok(seconds<600);
  assert.equal(p.g.q,save.q);
  assert.ok(p.h.path.potions>=3);
  const old=p.h.path.potions;
  w.leave(p.key);
  p=join('scout',undefined,8);
  const other=join('friend',undefined,8), loot=sites.find(s=>s.kind==='loot');
  for(const o of [p,other]) at(o,mid(loot.x),mid(loot.z));
  run(w,3);
  assert.equal(p.h.path.potions,old);
  assert.equal(other.h.path.potions,2);
  assert.equal(w.snapshot(p).population.metsa,2);
  assert.equal(Saga.act(p.g,p.h,'travel:kyla/8/7'),false);
  at(p,mid(8),mid(7));
  assert.equal(Saga.act(p.g,p.h,'travel:metsa/9/4'),false);
  for(const [n,c] of Chapters.atlas) if(n<=2) assert.deepEqual(c.fires,Saga.fires(n));
});

test('E1 shared pack only at occupied sites',()=>{
  const {join,w}=setup(), a=join('a'),b=join('b');
  const site=Land.sites.find(s=>s.id==='hunt');
  run(w,60*91);
  assert.ok(!w.place('maa').foes.some(f=>f.pack));
  for(const p of [a,b]) at(p,mid(site.x),mid(site.z));
  for(const p of [a,b]) p.h.hp=1e6;
  run(w,1799);
  assert.ok(!w.place('maa').foes.some(f=>f.pack));
  run(w,1);
  const wolves=p=>w.snapshot(p).foes.filter(f=>f.pack);
  assert.equal(wolves(a).length,2);
  assert.deepEqual(wolves(a),wolves(b));
  const pair=wolves(a), start=w.clock, crouch=new Map();
  for(const f of pair) {
    assert.ok(f.awake && f.st==='chase' && fits(a.g,f.x,f.z,KIND.susi.r));
    assert.ok(Math.hypot(f.x-a.h.x,f.z-a.h.z)>6);
  }
  for(let i=0;i<150;i++) {
    run(w,1);
    for(const f of pair) if(f.st==='wind' && !crouch.has(f)) crouch.set(f,w.clock-start);
  }
  const [first,second]=crouch.values();
  assert.ok(first>=1 && first<=1.5 && second-first>=.59 && second-first<.65,[first,second]);
  for(const p of [a,b]) at(p,mid(8),mid(7));
  run(w,1);
  assert.ok(!w.place('maa').foes.some(f=>f.pack));
});

test('E1 wandering between the oak and the ruin brings wolves to the walker',()=>{
  const {join,w}=setup(),p=join('walker',undefined,8);
  p.h.hp=1e6;
  const paths=[[[-8,-8]]], seen=new Set();
  for(const path of paths) {
    const [x,z]=path.at(-1);
    if(x===28 && z===-23) {
      // Walk the shortest open route out and back at five metres per second.
      at(p,mid(-8),mid(-8));
      for(const [i,j] of path.slice(1).concat(path.slice(0,-1).reverse()).slice(0,60)) {
        const {x,z}=p.h;
        for(let tick=1;tick<=30;tick++) {
          at(p,x+(mid(i)-x)*tick/30,z+(mid(j)-z)*tick/30);
          run(w,1);
        }
      }
      const wolves=w.snapshot(p).foes.filter(f=>f.pack);
      assert.equal(wolves.length,2);
      for(const f of wolves) {
        assert.ok(fits(p.g,f.x,f.z,KIND.susi.r));
        assert.ok(Math.hypot(f.x-p.h.x,f.z-p.h.z)<KIND.susi.see);
      }
      return;
    }
    for(const next of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]) {
      if(seen.has(next.join()) || Land.region(...next)!=='metsa') continue;
      seen.add(next.join());
      if(fits({...p.g,ground:null},...next.map(v=>mid(v)),HERO.r)) paths.push([...path,next]);
    }
  }
  assert.fail('forest route missing');
});

for(const retreat of [true,false]) test('E1 '+(retreat?'backing away keeps the fight':'long fight still gives a full break'),()=>{
  const {join,w}=setup(),p=join('fighter',undefined,8);
  p.h.hp=1e6;
  at(p,mid(16),mid(-8));
  run(w,1800);
  const wolves=()=>w.place('maa').foes.filter(f=>f.pack);
  assert.equal(wolves().length,2);
  if(retreat) {
    const wolf=wolves()[0];
    wolf.hp--;
    at(p,mid(20),mid(-8));
    run(w,1);
    assert.ok(wolves().includes(wolf));
    return;
  }
  run(w,1860);
  for(const f of wolves()) f.hp=0;
  run(w,1);
  // Bites have pushed the still hero along the trees; in a few tight corners no two wolves fit.
  at(p,mid(16),mid(-8));
  run(w,1799);
  assert.equal(wolves().length,0);
  run(w,1);
  assert.equal(wolves().length,2);
});

test('First forest wolf cannot follow or hit either hero in Hiljala',()=>{
  const {w,join}=setup(),a=join('armed'),b=join('new');
  b.g.sword=false;
  at(a,mid(8),-1);
  at(b,mid(8),.6);
  run(w,1);
  const f=w.places.maa.foes.find(o=>o.kind==='susi' && o.z0===mid(-4));
  assert.equal(f.st,'chase');
  at(a,mid(8),.6);
  Object.assign(f,{x:mid(8),z:-.45,st:'act',dx:0,dz:1,t:.25,did:false});
  walk(a.g,f,0,1,.4);
  assert.ok(f.z<0);
  run(w,130);
  assert.equal(a.h.hp,a.h.maxHp);
  assert.equal(b.h.hp,b.h.maxHp);
  assert.equal(f.awake,false);
  assert.ok(f.z<=f.z0+.5);
});

test('v40 restores the old rest at the nearest edge and walks around the grove',()=>{
  const {join,w,data,save}=setup();
  const rest={area:'metsa',x:10*CELL-.1,z:mid(29)};
  const before=join('old');
  const row=data.get('reward:old');
  row.stats.rest=rest;
  const p=join('old',save.rest,24);
  assert.equal(Land.tile(7,-6),'#');
  assert.ok(Math.abs(p.h.x-(8*CELL+HERO.r))<.001);
  assert.equal(p.h.z,mid(-6));
  assert.equal(p.g.rev,before.g.rev);
  assert.deepEqual(pack(unpack(pack(p.g))).rest,p.g.rest);
  assert.equal(join('bad',{area:'metsa',x:0,z:0}),null);
  const a=w.places.maa;
  at(p,mid(8),mid(-6));
  const f=newFoe('susi',mid(5),mid(-6));
  a.heroes=[p.h]; a.foes=[f];
  let hit=false;
  for(let i=0;i<240;i++) {
    stepFoe(a,f,1/60);
    assert.ok(fits(a,f.x,f.z,.4));
    if(f.st==='wind') { hit=true; break; }
  }
  assert.ok(hit);
});

test('v40 keeps every surviving outdoor tile connected and the main fights wide',()=>{
  const {join}=setup(),p=join('walk');
  for(let n=2;n<=13;n++) Chapters.get(n);
  function flood(state,prior) {
    const g={...p.g,ground:null,...state,prior};
    const q=[[4,11]],seen=new Set();
    for(const [x,z] of q) {
      const key=x+','+z;
      if(seen.has(key) || !fits(g,mid(x),mid(z),HERO.r)) continue;
      seen.add(key);
      if(Land.tile(x,z)!=='G') q.push([x+1,z],[x-1,z],[x,z+1],[x,z-1]);
    }
    return seen;
  }
  for(const state of [{sword:false,open:false},{open:false},{},{chapter:2,q:0},{chapter:2,q:2},{chapter:13,q:6}]) {
    const old=flood(state,true),now=flood(state,false);
    for(const [x,z] of Land.groves) {
      assert.equal(Land.tile(x,z),'#');
      assert.equal(Land.region(x,z),'metsa');
      if(state.sword!==false) assert.ok(old.delete(x+','+z),[x,z].join());
    }
    assert.deepEqual(now,old);
  }
  for(const [x,z] of Land.groves) {
    const rest={area:'metsa',x:mid(x+2),z:mid(z+35)};
    const g=unpack({...pack(p.g),rest});
    if(!'.,'.includes(AREAS.metsa.map[z+35]?.[x+2]??'#')) { assert.equal(g,null); continue; }
    assert.ok(g && fits(g,g.heroes[0].x,g.heroes[0].z,HERO.r),[x,z].join());
    Land.enterWorld(g);
    assert.ok(fits(g,g.heroes[0].x,g.heroes[0].z,HERO.r));
  }
  const g={...p.g,ground:null};
  for(let z=-30;z<=-1;z++) {
    const x=z>=-13 && z<=-10?7:8;
    assert.ok(fits(g,mid(x)+.4,mid(z),1.6),z+'');
  }
  for(let x=1;x<8;x++) assert.ok(fits(g,mid(x),mid(-15),1.4));
  at(p,mid(6),mid(-7));
  const goal={x:mid(8),z:mid(-7)};
  const turn=Land.guide(g,goal);
  assert.ok(turn && (turn.x<p.h.x || turn.z!==goal.z));
});

test('v40 restart recomputes a blocked rest until a normal save commits it once',()=>{
  const {join,w,data,save}=setup();
  join('camp',save.rest,25);
  const old=data.get('reward:camp');
  old.stats.rest={area:'metsa',x:mid(9),z:mid(29)};
  const stale=structuredClone(old.stats);
  let writes=0;
  const storage={get:w.storage.get,put(k,v){writes++; w.storage.put(k,v)}};
  const restart=()=>{
    const world=new SharedWorld(storage);
    const p=world.join('camp',stale,'Testi','haalari',25);
    const {save}=world.snapshot(p);
    assert.deepEqual(save.rest,p.g.rest);
    assert.notDeepEqual(save.rest,stale.rest);
    return {world,p,save};
  };
  const first=restart(),again=restart();
  assert.deepEqual(first.save,again.save);
  assert.equal(writes,0);
  assert.deepEqual(old.stats,stale);
  again.world.change(again.p,()=>true);
  const later=restart();
  assert.equal(writes,1);
  assert.equal(later.save.rev,old.rev+1);
  assert.deepEqual(later.save.rest,first.save.rest);
  assert.deepEqual(later.p.h.path,old.stats.path);
});

test('v40 forest enemies can attack and return around either end of the grove',()=>{
  // The detour past the gate spruce crosses the village row before turning north.
  const {w,join}=setup(),p=join('gate'),a=w.places.maa;
  at(p,7.5*CELL,-.8*CELL);
  const f=newFoe('kanto',5.4*CELL,-CELL);
  a.heroes=[p.h]; a.foes=[f];
  for(let i=0;i<900 && f.st!=='wind';i++) stepFoe(a,f,1/60);
  assert.equal(f.st,'wind','kanto at the village gate');

  for(const kind of ['susi','kanto','halla']) for(const side of [1,-1]) {
    const {w,join}=setup(),p=join('walk');
    const a=w.places.maa;
    at(p,mid(7+side),mid(-7));
    const f=newFoe(kind,mid(7-side),mid(-7));
    a.heroes=[p.h]; a.foes=[f];
    for(let i=0;i<720 && f.st!=='wind';i++) stepFoe(a,f,1/60);
    assert.equal(f.st,'wind',kind+side);
    Object.assign(f,{x:p.h.x,z:p.h.z,st:'home',t:0});
    at(p,mid(17),mid(-11));
    for(let i=0;i<719 && f.st==='home';i++) stepFoe(a,f,1/60);
    assert.equal(f.st,'idle',kind+side);
    assert.equal(f.x,f.x0);
  }
});

test('v45 A3 victory belongs to each contributor, survives disconnection and preserves a blocked offer',()=>{
  const {w,data,join}=setup(),a=w.place('maa'),elk=newFoe('hirvi',mid(8),mid(-65));
  const hero=join('fighter'),friend=join('friend'),watch=join('watch');
  w.change(hero,()=>Saga.act(hero.g,hero.h,'basic2'));
  w.change(friend,()=>{
    const b=friend.h.path;
    for(let i=0;i<25;i++) Saga.add(b,{slot:0,kind:3,chapter:1,rare:2,power:4});
    return Saga.act(friend.g,friend.h,'try0');
  });
  const saved=structuredClone(friend.g.rest),pending=friend.h.path.offer;
  a.credit(elk,hero.key); a.credit(elk,friend.key);
  w.leave(friend.key);
  const old=data.get('reward:friend');
  old.stats.path.trial={old:0,skills:[...old.stats.path.skills],special:-1};
  old.won=1;
  assert.throws(()=>w.award(elk,a),/Invalid fighter/);
  assert.equal(hero.g.q,6);
  old.won=false;
  w.award(elk,a);
  assert.equal(watch.h.path.bag.length,0);
  const b=hero.h.path;
  assert.equal(b.bag[0].name,'Sarvijousi');
  assert.equal(b.elkName,true);
  assert.equal(hero.g.q,7);
  const row=data.get('reward:friend'),r=row.stats.path;
  assert.deepEqual(row.stats.rest,saved);
  assert.deepEqual(r.offer,pending);
  assert.equal(r.antlerDue.name,'Sarvisauva');
  assert.equal(r.antlerDue.id,26);
  assert.ok(w.validRow(row));
  const bad=structuredClone(row);
  bad.stats.path.antlerDue.id=pending.id;
  assert.equal(w.validRow(bad),false);
  const restart=new SharedWorld(w.storage);
  const back=restart.join('friend',row.stats,'Testi','haalari',26);
  assert.ok(back.h.path.elkName);
  assert.equal(r.trial,undefined);
  assert.equal(r.worn[0],0);
  for(const action of ['elkName','decline'])
    assert.ok(restart.change(back,()=>Saga.act(back.g,back.h,action)),action);
  assert.deepEqual(back.h.path.offer,r.antlerDue);
  assert.ok(!back.h.path.antlerDue);
  w.award(elk,a);
  assert.equal(b.bag.filter(x=>x.antler).length,1);
  assert.ok(!data.get('reward:friend').stats.path.antlerDue);
});

test('v45 A4 only the arena return can reach the undiscovered home fire',()=>{
  const {w,join}=setup(),p=join('walker'),g=p.g,h=p.h;
  const go=()=>Saga.act(g,h,'travel:kyla/8/7');
  at(p,mid(6),mid(-56));
  h.path.fires='';
  assert.equal(Saga.camp(g,h),'korpi/9/13');
  assert.equal(go(),false);
  g.q=7;
  h.hp=0;
  assert.equal(go(),false);
  h.hp=h.maxHp;
  at(p,mid(8),mid(-56));
  assert.equal(go(),false);
  at(p,mid(6),mid(-56));
  const generation=g.generation||0;
  assert.ok(go());
  assert.equal(g.rest.area,'kyla');
  assert.ok(g.generation>generation);
  assert.equal(go(),false);
});

test('v45 A1 a sword throw and a lethal flight each reach both phones once',()=>{
  for(const lethal of [false,true]) {
    const {w,join}=setup(),a=join('sword'),b=join('watch');
    for(const p of [a,b]) at(p,mid(8),mid(-2));
    run(w,1);
    const area=w.place('maa'),wolf=newFoe('susi',mid(9),mid(-2));
    area.foes=[wolf];
    wolf.st='wind'; wolf.t=.9;
    wolf.hp=lethal?1:50;
    a.h.combo=1; a.h.comboT=.7;
    w.command(a,{tap:true,press:1});
    run(w,8);
    const events=p=>w.snapshot(p).fx.filter(([k])=>['flight','fell','crash'].includes(k));
    const hits=events(a);
    assert.deepEqual(events(b),hits);
    assert.deepEqual(hits.map(e=>e[0]),['crash',lethal?'fell':'flight']);
    assert.equal(hits[1][4],wolf.life);
    assert.deepEqual(lethal?hits[1][5]:hits[1].slice(1,3),[mid(9),mid(-2)]);
    assert.ok(wolf.x<10*CELL && fits(a.g,wolf.x,wolf.z,.4));
    assert.equal(a.h.xp,lethal?10:0);
    assert.equal(b.h.xp,0);
    assert.deepEqual(events(b),[]);
  }
});

test('v45 A2 one finisher throws both wolves in line regardless of list order',()=>{
  for(const reversed of [false,true]) for(const protectedFar of [false,true]) {
    const {w,join}=setup(),p=join('sword');
    at(p,mid(8),mid(-2));
    run(w,1);
    const wolves=[1.2,2.5].map(d=>Object.assign(newFoe('susi',p.h.x+d,p.h.z),
      {st:'wind',t:.9,hp:500}));
    if(protectedFar) wolves[1].resist=2;
    w.place('maa').foes=reversed?[...wolves].reverse():wolves;
    p.h.combo=1; p.h.comboT=.7;
    w.command(p,{tap:true,press:1});
    run(w,8);
    for(const wolf of wolves) assert.ok(wolf.hp>0 && wolf.hp<500);
    assert.deepEqual(wolves.map(f=>f.x>f.x0),[true,!protectedFar]);
  }
});

test('Elk lock survives rage, a dodger and the next hero see the same stop',()=>{
  const {w,join}=setup(),p=join('first'),q=join('second'),a=w.place('maa');
  const x=mid(8),z=mid(-59);
  at(p,x,z-6);
  at(q,x,z-4);
  run(w,1);
  const f=Object.assign(newFoe('hirvi',x,z-10),{awake:true,st:'wind',move:'charge',t:.36});
  a.foes=[f];
  stepFoe(a,f,.02);
  const target=structuredClone(f.lane);
  assert.deepEqual(target.tree,{x,z});
  assert.ok(JSON.stringify(target).length<120);
  at(p,x+2,z-6);
  f.hp=Math.floor(f.maxHp/2)-1;
  stepFoe(a,f,.02);
  assert.deepEqual(f.lane,target);
  assert.equal(a.foes.length,3);
  for(const wolf of a.foes.slice(1)) assert.ok(wolf.awake && fits(p.g,wolf.x,wolf.z,KIND.susi.r));
  assert.deepEqual(w.snapshot(p).foes[0].lane,w.snapshot(q).foes[0].lane);
  at(p,x,z-6);
  p.h.dodge=1;
  const hp=q.h.hp;
  stepFoe(a,f,.35);
  stepFoe(a,f,.6);
  assert.equal(f.st,'rest');
  assert.equal(f.z,z-6);
  assert.equal(q.h.hp,hp-KIND.hirvi.dmg);
  assert.ok(!a.fx.some(e=>e[0]==='crash'));
  Object.assign(f,{st:'act',t:4,lane:target,z:z-10});
  q.h.hurt=1;
  stepFoe(a,f,.6);
  assert.equal(f.st,'stun');
  const crash=a.fx.find(e=>e[0]==='crash');
  assert.deepEqual(crash[3],{x,z});
  assert.equal(crash[4],f.life);
  assert.ok(crash[5]);
});

test('Forest and elk approaches stay between the portrait thumb controls on the filmed route',()=>{
  const {join}=setup(),p=join('walk');
  for(const [x,z] of [[21.248,-47.747],[23.97,-142.842]]) {
    at(p,x,z);
    p.g.foes=[];
    const wolves=wolfPair(p.g,p.h).sort((a,b)=>a.z-b.z);
    assert.equal(wolves.length,2);
    assert.ok(wolves.every(f=>Math.abs(f.x-x)<1));
    assert.ok(z-wolves[0].z>8 && z-wolves[0].z<9);
    assert.ok(wolves[1].z-z>6 && wolves[1].z-z<6.5);
  }
});

test('Elk corner retreat clears the tree on the next charge',()=>{
  const {w,join}=setup(),p=join('walk'),a=w.place('maa');
  const angle=240*Math.PI/1500,dx=Math.sin(angle),dz=Math.cos(angle);
  const x=mid(8),z=mid(-59);
  at(p,x-5*dx,z-5*dz);
  run(w,1);
  const f=Object.assign(newFoe('hirvi',p.h.x,p.h.z),{awake:true,st:'act',move:'charge',t:4,dx,dz});
  a.foes=[f];
  p.h.dodge=1;
  stepFoe(a,f,.2);
  assert.equal(f.st,'stun');
  assert.deepEqual(f.lane.tree,{x,z});
  const start={x:f.x,z:f.z};
  at(p,f.x-2.2*dx,f.z-2.2*dz);
  stepFoe(a,f,2.41);
  Object.assign(f,{st:'wind',move:'charge',t:.01,dx:-dx,dz:-dz});
  stepFoe(a,f,.02);
  stepFoe(a,f,.05);
  assert.ok(Math.hypot(f.x-start.x,f.z-start.z)>.6);
  assert.equal(a.fx.filter(e=>e[0]==='crash').length,1);
});

test('The ice pack warning identifies both crabs',()=>{
  const {w,join}=setup(),p=join('walk'),a=w.place('maa');
  const s=Land.sites.find(s=>s.id==='shoal');
  Object.assign(p.g,{chapter:2,q:2});
  at(p,mid(s.x),mid(s.z));
  w.encounters(a,[p],30);
  const pack=a.foes.filter(f=>f.pack===s.id);
  assert.equal(pack.length,2);
  const warning=p.g.fx.find(e=>e[1]===s.text);
  assert.deepEqual(warning[2],pack.map(a.life));
});

test('B1 B2 wall time, unload, cold start and story arrivals share one elk',()=>{
  const {w,save,join}=setup(), winner=join('winner');
  let now=1000;
  w.now=()=>now;
  const elk=w=>w.place('maa').foes.filter(f=>f.kind==='hirvi');
  const approach=p=>at(p,mid(8),mid(-65)+7);
  approach(winner);
  run(w,1);
  const f=elk(w)[0];
  w.place('maa').credit(f,winner.key);
  f.hp=0;
  run(w,1);
  assert.equal(winner.g.q,Q.ILPO);
  w.command(winner,{pause:true,bag:true,generation:winner.g.generation});
  now+=540000;
  w.clock+=540;
  run(w,1);
  assert.equal(elk(w).length,0);
  at(winner,mid(5),mid(5));
  run(w,1);
  approach(winner);
  run(w,1);
  assert.equal(elk(w).length,0);
  w.leave('winner');
  const cold=()=>{
    const world=new SharedWorld(w.storage);
    world.now=()=>now;
    return world;
  };
  const again=(world,id)=>world.join(id,save,'Testi','haalari',7);
  const next=cold(),p=again(next,'winner');
  approach(p);
  const a=again(next,'a'),b=again(next,'b');
  run(next,1);
  assert.equal(elk(next).length,0);
  now+=60000;
  run(next,1);
  assert.equal(elk(next).length,1);
  elk(next)[0].hp=0;
  run(next,1);
  at(p,f.x0,f.z0);
  next.command(p,{pause:true,bag:true,generation:p.g.generation});
  approach(a); approach(b);
  now+=24999;
  run(next,1);
  assert.equal(elk(next).length,0);
  now++;
  a.g.q=5; b.g.down=1;
  run(next,1);
  assert.equal(elk(next).length,0);
  a.g.q=6; b.g.down=0;
  at(a,f.x0,f.z0);
  run(next,1);
  assert.equal(elk(next).length,0);
  approach(a);
  run(next,1);
  assert.equal(elk(next).length,1);
  assert.ok(p.paused);
  assert.ok(!next.place('maa').heroes.includes(p.h));
  const resumed=cold();
  approach(again(resumed,'winner'));
  run(resumed,1);
  assert.equal(elk(resumed).length,1);
});

test('B2 bag waits for danger to clear and then protects a reader through ordinary respawn',()=>{
  const {w,join}=setup(),p=join('reader');
  at(p,29.8,-23);
  run(w,1);
  const a=w.place('maa'),wolf=a.foes.find(f=>f.x0===mid(11)&&f.z0===mid(-10));
  p.h.hurt=.1;
  w.command(p,{pause:true,bag:true,generation:p.g.generation});
  assert.equal(p.paused,false);
  wolf.hp=0;
  run(w,1);
  for(const f of a.foes) f.st='idle';
  p.h.hurt=0;
  run(w,1);
  assert.ok(p.paused);
  w.command(p,{seq:1,action:'basic2',rev:p.g.rev,generation:p.g.generation});
  assert.ok(p.result.ok);
  at(p,wolf.x0,wolf.z0+6);
  w.clock+=24;
  run(w,1);
  assert.ok(a.waiting.some(o=>o.f===wolf));
  w.clock+=1;
  run(w,120);
  assert.ok(!a.waiting.some(o=>o.f===wolf));
  assert.ok(a.foes.some(o=>o.x0===wolf.x0 && o.z0===wolf.z0 && o.st==='idle'));
  assert.equal(p.h.hp,p.h.maxHp);
  w.command(p,{pause:false,generation:p.g.generation});
  run(w,1);
  assert.ok(!p.paused && a.heroes.includes(p.h));
});

test('B1 refused or interrupted boss transactions cannot publish a reward or a return',()=>{
  const {w,data,join,save}=setup(),p=join('p');
  let now=1000;
  function load(world,p) {
    world.now=()=>now;
    at(p,mid(8),mid(-65)+7);
    run(world,1);
    return world.place('maa');
  }
  const fail=(world,expected)=>world.transaction=(fn,rows)=>{
    assert.equal(rows,expected);
    const before=new Map(data);
    fn();
    data.clear();
    for(const [k,v] of before) data.set(k,v);
    throw Error('commit failed');
  };
  const elk=a=>a.foes.find(f=>f.kind==='hirvi');
  w.transaction=(fn,rows)=>{assert.equal(rows,1); throw Error('budget')};
  assert.throws(()=>load(w,p),/budget/);
  assert.ok(!elk(w.place('maa')));
  data.set('bosses',{version:2,deaths:{}});
  w.transaction=fn=>fn();
  assert.throws(()=>load(w,p),/Invalid boss/);
  data.delete('bosses');
  const a=load(w,p),f=elk(a);
  a.credit(f,p.key);
  f.hp=0;
  const before=data.get('reward:p');
  fail(w,2);
  assert.throws(()=>run(w,1),/commit failed/);
  assert.deepEqual(data.get('reward:p'),before);
  assert.deepEqual(data.get('bosses').deaths,{});
  const restart=()=>{
    const world=new SharedWorld(w.storage);
    return [world,load(world,world.join('p',save,'Testi','haalari',7))];
  };
  const [next,b]=restart();
  elk(b).hp=0;
  next.transaction=(fn,rows)=>{assert.equal(rows,1);fn()};
  run(next,1);
  now+=600000;
  fail(next,1);
  assert.throws(()=>run(next,1),/commit failed/);
  assert.ok(!elk(b));
  assert.equal(Object.keys(data.get('bosses').deaths).length,1);
  assert.ok(elk(restart()[1]));
  assert.deepEqual(data.get('bosses').deaths,{});
});
