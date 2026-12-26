"""Unohdetut v61, the living forest (#1011): small plants that differ, and a hare or birds that come
out of one hiding place, leave through another or the picture's edge, and never disturb a fight."""
import pytest

from test_unohdetut_v67 import (  # noqa: F401  (page is a fixture)
    SCENE56, open_game, page, save, start)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# A quiet forest whose clock the test runs. `homes` finds what lives where, `rouse` walks up to one.
WILD = r"""()=>{
  window.HOLD=true; window.requestAnimationFrame=()=>0;
  const h=game.heroes[0]; let now=1000;
  window.step=(dt=1/30)=>G3D.draw(game,dt,now+=dt*1000);
  window.at=(x,z)=>{ Object.assign(h,{x,z,move:0}); game.foes=[]; game.shots=[]; game.generation++; };
  window.homes=()=>{ const all=new Map();
    for(const [x,z] of [[4,-70],[4,-54],[4,-38],[4,-22],[4,-8],[16,-38],[16,-22],[18,-8],[28,-22],[28,-8]]) { at(mid(x),mid(z)); step(); step();
      for(const w of G3D.motion().homes) all.set(w.a.x+','+w.a.z,w); }
    return window.HOMES=[...all.values()].sort((p,q)=>p.a.x-q.a.x || p.a.z-q.a.z); };
  // Steps out near the animal until it goes; false when it has no way to go from here.
  window.rouse=w=>{ for(let r=4.5;r<7.2;r+=.8) for(let i=0;i<16;i++) {
      const x=w.a.x+r*Math.cos(i*Math.PI/8),z=w.a.z+r*Math.sin(i*Math.PI/8);
      if(!'.,'.includes(Land.tile(Math.floor(x/CELL),Math.floor(z/CELL)))) continue;
      at(1e3,1e3); step(); at(x,z); for(let j=0;j<14 && !G3D.motion().animal;j++) step(.05);
      if(G3D.motion().animal) return true; } return false; };
}"""


def wild(site, context, width=360, height=740):
    tab = open_game(site, context, save(q=6), dict(width=width, height=height))
    start(tab)
    tab.evaluate(SCENE56)
    tab.evaluate("()=>view(8,-18)")
    tab.evaluate(WILD)
    return tab


# The corners of the animal itself: where they are, and whether any is above the ground.
BODY = r"""window.body=()=>{ const all=[]; root56.traverse(o=>{ const w=o.userData.piece?.animal; if(!w) return;
  const p=o.geometry.attributes.position; for(let i=w.from;i<p.count;i++) if(p.getY(i)>-.9) all.push([p.getX(i),p.getY(i),p.getZ(i)]); }); return all; }"""


def test_v61_small_plants_differ_from_their_neighbours(page):
    start(page)
    page.evaluate(SCENE56)
    got = page.evaluate("""()=>{
      const all=new Map(); for(const at of [[8,7],[8,-12],[22,-12],[8,-26],[8,-42],[20,-44],[8,-56]]) { view(...at); stand(all); }
      const plants=[...all].filter(([k])=>k.startsWith('plant')).map(([,o])=>o),kinds=new Set(plants.map(o=>o.n)); let pairs=0,same=0,twin=0;
      for(const [i,a] of plants.entries()) for(const b of plants.slice(i+1)) {
        const d=Math.hypot(a.e[12]-b.e[12],a.e[14]-b.e[14]); if(d>1.6) continue; pairs++;
        if(a.n===b.n) same++; if(a.n===b.n && Math.abs(a.e[5]-b.e[5])<.02 && Math.abs(Math.hypot(a.e[0],a.e[2])-Math.hypot(b.e[0],b.e[2]))<.02) twin++; }
      return {n:plants.length,kinds:kinds.size,pairs,same,twin}; }""")
    print(got)
    assert got["n"] > 40 and got["kinds"] == 10, got
    # Chance alone would repeat one in four within a kind; no two neighbours are copies.
    assert got["pairs"] and got["same"] < got["pairs"] * .4 and got["twin"] == 0, got


def test_v61_forest_has_both_animals_and_tracks_that_lead_to_the_hare(site, context):
    tab = wild(site, context)
    got = tab.evaluate("""()=>homes().map(w=>{ const b=w.b, d=b && Math.hypot(b.x-w.a.x,b.z-w.a.z);
      return {kind:w.kind,d,tracks:w.prints.length,near:b && Math.min(...w.prints.map(p=>Math.hypot(p[0]-w.a.x,p[2]-w.a.z))),
        walk:!b || w.prints.every(p=>'.,wsk#'.includes(Land.tile(Math.floor(p[0]/CELL),Math.floor(p[2]/CELL))))}; })""")
    print(got)
    hares = [h for h in got if h["kind"] == "hare"]
    assert len(hares) >= 2 and len(got) - len(hares) >= 3, got
    for h in hares:
        assert h["tracks"] >= 12 and h["near"] < 2 and h["walk"], h
    assert not tab.errors, tab.errors


@SIZES
def test_v61_animals_come_and_go_out_of_sight_and_cost_no_drawing(site, context, width, height):
    tab = wild(site, context, width, height)
    tab.evaluate(BODY)
    got = tab.evaluate("""()=>{
      const W=innerWidth,H=innerHeight,h=game.heroes[0],out=[];
      const on=p=>{ const q=G3D.project(...p); return q && q[0]>0 && q[0]<W && q[1]>0 && q[1]<H; };
      for(let w of homes()) {
        if(out.filter(o=>o.kind===w.kind).length>2 || !rouse(w)) continue;
        // Another one nearby may have gone first: follow the one that did.
        const first=body(),[fx,,fz]=first[0]||[0,0,0]; w=HOMES.concat(G3D.motion().homes).sort((p,q)=>Math.hypot(p.a.x-fx,p.a.z-fz)-Math.hypot(q.a.x-fx,q.a.z-fz))[0];
        const row={kind:w.kind,first:first.length?Math.max(...first.map(p=>Math.hypot(p[0]-w.a.x,p[2]-w.a.z-.75))):0,seen:0,hero:9,loud:0};
        let last=first,n=0;
        for(;n<240 && G3D.motion().animal;n++) { last=body(); if(last.some(on)) row.seen++;
          if(w.b) row.hero=Math.min(row.hero,...last.map(p=>Math.hypot(p[0]-h.x,p[2]-h.z))); step(); }
        row.n=n; row.left=body().length; row.open=last.some(on);
        row.end=w.b?Math.max(...last.map(p=>Math.hypot(p[0]-w.b.x,p[2]-w.b.z))):0;
        // It lives once: standing there does not bring it back. Another tree's animal may go after it.
        const gone=()=>G3D.motion().homes.filter(w=>w.done).map(w=>w.a.x+','+w.a.z), before=new Set(gone());
        for(let i=0;i<90;i++) { step(); if(G3D.motion().animal && gone().every(k=>before.has(k))) row.loud++; }
        out.push(row);
      }
      return out; }""")
    print(got)
    assert {r["kind"] for r in got} == {"hare", "birds"}, got
    for r in got:
        assert r["seen"] >= 15 and r["n"] < 240 and r["left"] == 0 and r["loud"] == 0, r
        assert r["first"] < 1.6, r
        if r["kind"] == "hare":
            assert r["hero"] > 1.8 and (r["end"] < 1.3 or not r["open"]), r
        else:
            assert not r["open"], r
    assert not tab.errors, tab.errors


def test_v61_no_animal_in_a_fight_and_a_waking_enemy_ends_it(site, context):
    tab = wild(site, context)
    tab.evaluate(BODY)
    got = tab.evaluate("""()=>{
      const h=game.heroes[0],foe=(d,awake)=>({...newFoe('susi',h.x+d,h.z,1),awake}),out=[];
      for(const w of homes()) {
        if(!rouse(w)) continue;
        const x=h.x,z=h.z,ways={};
        step(); step(); step(); const before=body().length;
        game.foes=[foe(20,true)]; step(); out.push(['woke',before>0,body().length,!!G3D.motion().animal]);
        break;
      }
      // An enemy's shot ends a running animal. The hero's or a friend's own shot (both are
      // `mine`) must not: the hare would vanish in plain sight in a calm forest.
      for(const [name,shot] of [['their shot',{}],['own shot',{mine:true,type:2,cue:7,owner:h.id}],['own fire',{mine:true,cue:8,owner:h.id}],['friend shot',{mine:true,type:3,owner:'other'}]]) {
        for(const w of homes()) {
          if(!rouse(w)) continue;
          step(); step(); step(); const before=body().length;
          game.shots=[{x:h.x+2,z:h.z,dx:1,dz:0,v:8,t:1,...shot}]; step(); step();
          out.push([name,before>0,body().length>0,!!G3D.motion().animal]);
          game.shots=[]; break;
        }
      }
      // Nothing starts beside a sleeping enemy, with one awake, with a shot in the air, or in a talk.
      const trial=set=>{ for(const w of homes()) { const old=step; let ran=false;
          window.step=dt=>{ set(); old(dt); }; try { ran=rouse(w); } finally { window.step=old; game.foes=[]; game.shots=[]; mode='play'; }
          if(ran) return true; } return false; };
      out.push(['asleep',trial(()=>{game.foes=[foe(9,false)];})]);
      out.push(['awake',trial(()=>{game.foes=[foe(20,true)];})]);
      out.push(['shot',trial(()=>{game.shots=[{x:h.x+2,z:h.z,dx:1,dz:0,v:8,t:1}];})]);
      out.push(['talk',trial(()=>{mode='talk';})]);
      out.push(['down',trial(()=>{game.down=true;})]); game.down=false;
      out.push(['quiet',trial(()=>{})]);
      return out; }""")
    print(got)
    assert got == [["woke", True, 0, False], ["their shot", True, False, False], ["own shot", True, True, True],
                   ["own fire", True, True, True], ["friend shot", True, True, True],
                   ["asleep", False], ["awake", False], ["shot", False], ["talk", False],
                   ["down", False], ["quiet", True]], got
    assert not tab.errors, tab.errors
