"""Unohdetut v62 (#1014): trees and the view change gently, and no danger is left outside."""
import pytest

from tests.test_unohdetut_v66 import page, start  # noqa: F401

pytestmark = [pytest.mark.alone, pytest.mark.games('unohdetut')]
SIZES = [(360, 740), (360, 640), (740, 360)]

HELP = """()=>{
  window.HOLD=true;
  const make=AiPelitAsut3d.figure; let root;
  AiPelitAsut3d.figure=(...a)=>root??=make(...a); G3D.dress(null);
  let t=performance.now()+1000;
  window.h=game.heroes[0];
  Object.assign(game,{sword:true,fire:true,open:true,q:6,others:[],foes:[],shots:[]});
  Object.assign(h,{hp:h.max,path:{...h.path,danger:false}});
  window.draw=(dt=1/60)=>G3D.draw(game,dt,t+=dt*1000);
  draw(); AiPelitAsut3d.figure=make; while(root.parent) root=root.parent;
  window.trees=()=>{ const m=new Map();
    root.traverse(o=>o.userData.crowns?.forEach(([x,z],i)=>{
      if(Math.hypot(x-h.x,z-h.z)<22 && o.visible) m.set(o.id+':'+x+','+z,o.instanceColor.array[i*3]); }));
    return m; };
  window.wolf=(x,z,more={})=>Object.assign(newFoe('susi',x,z,1),{x,z,awake:true,hp:20,dx:0,dz:1,...more});
  window.inside=(x,y,z,m=0)=>{ const p=G3D.project(x,y,z);
    return !!p && p[0]>=m && p[0]<=innerWidth-m && p[1]>=m && p[1]<=innerHeight-m; };
}"""

def ready(p):
    start(p)
    p.evaluate(HELP)

def test_d1_walking_along_trees_never_blinks(page):
    ready(page)
    got = page.evaluate("""()=>{
      let worst=0,blinks=0,opened=0; const was=new Map(),shut=new Map();
      // Back and forth along the trees, 60 s in pictures of 1/60 s.
      Object.assign(h,{x:mid(6)-6,z:mid(-6)-2.5}); game.generation++; draw();
      for(let i=0;i<3600;i++) {
        const leg=i%600; h.x+=(leg<300?1:-1)*5/60; h.z+=Math.sin(i/37)*.02; h.move=1;
        draw();
        if(i%2 && i>1200) continue;
        for(const [k,a] of trees()) {
          const b=was.get(k); was.set(k,a);
          if(b===undefined) continue;
          worst=Math.max(worst,Math.abs(a-b)/(i>1200?2:1));
          if(a<1 && b===1) { opened++; if(shut.has(k) && i-shut.get(k)<15) blinks++; shut.set(k,i); }
          if(a===1 && b<1 && i-shut.get(k)<15) blinks++;
        }
      }
      return {worst,blinks,opened};
    }""")
    assert got['opened'] > 5, got
    assert got['worst'] <= .25 and got['blinks'] == 0, got

@pytest.mark.parametrize('kind', ['wolf', 'elk', 'shot'])
def test_d2_a_warning_behind_a_tree_shows_in_time(page, kind):
    ready(page)
    got = page.evaluate("""kind=>{
      // The hero stands clear; the danger appears behind the tree of cell 6,-6.
      const x=mid(6),z=mid(-6);
      Object.assign(h,{x:x+5,z:z-2}); game.generation++; for(let i=0;i<40;i++) draw();
      if(kind==='shot') {
        const thrower=Object.assign(newFoe('halla',x-3.5,z-2.2),{awake:true,hp:20,st:'wind',t:.6,t0:.6,dx:1,dz:0});
        game.foes=[thrower]; game.shots=[{x:x-.5,z:z-2.2,dx:1,dz:0,v:6.5,t:2,chapter:1,kind:'halla',dmg:10}];
      } else game.foes=[Object.assign(newFoe(kind==='elk'?'hirvi':'susi',x,z-2.5),
        {x,z:z-2.5,awake:true,hp:50,st:'wind',move:kind==='elk'?'charge':undefined,dx:1,dz:0,t:.6,t0:.6})];
      const lows=[];
      for(let i=0;i<9;i++) { draw(); lows.push(Math.min(...trees().values())); }
      return {lows,faded:G3D.motion().winter.faded};
    }""", kind)
    assert got['faded'] > 0 and got['lows'][-1] <= .11, got

def test_d4_one_move_out_and_one_back(page):
    ready(page)
    got = page.evaluate("""()=>{
      Object.assign(h,{x:mid(8),z:mid(-5)}); game.generation++; draw();
      for(let i=0;i<650;i++) draw();
      const out=[G3D.motion().scale];
      const run=(s,foes)=>{ for(let i=0;i<s*60;i++) { game.foes=foes(i/60); draw(); out.push(G3D.motion().scale); } };
      const near=t=>[wolf(h.x+2,h.z-Math.max(2,11-4*t),{st:'run'})];
      // Two first wolves with a pause between, then nothing.
      run(5,near); run(5,()=>[]); run(5,near); run(12,()=>[]);
      let turns=0,way=0,jump=0;
      out.forEach((v,i)=>{ const d=i?v-out[i-1]:0; jump=Math.max(jump,Math.abs(d));
        if(Math.abs(d)>1e-6 && Math.sign(d)!==way) { way=Math.sign(d); turns++; } });
      return {turns,jump,first:out[0],last:out.at(-1),top:Math.max(...out)};
    }""")
    assert got['turns'] == 2, got
    assert got['top'] == 1 and got['last'] == pytest.approx(got['first'])
    assert got['jump'] < .03, got

@pytest.mark.parametrize('size', SIZES)
def test_d5_and_d7_the_danger_is_never_left_outside(page, size):
    page.set_viewport_size(dict(width=size[0], height=size[1]))
    ready(page)
    bad = page.evaluate("""()=>{
      const bad=[]; let n=0;
      for(let k=0;k<8;k++) for(const d of [5,7,8.5]) for(const dt of [1/60,.3]) {
        Object.assign(h,{x:mid(8),z:mid(-5)}); game.foes=[]; game.generation++;
        draw(); draw(); draw();
        const a=k*Math.PI/4,x=h.x+Math.sin(a)*d,z=h.z+Math.cos(a)*d;
        // The widest view is what today showed at once: only places it reaches count.
        game.foes=[wolf(x,z,{st:'wind',t:.5,t0:.5,dx:-Math.sin(a),dz:-Math.cos(a)})];
        draw(dt); draw(1/60);
        const now=inside(x,.8,z) && inside(h.x,.8,h.z), scale=G3D.motion().scale;
        for(let i=0;i<60;i++) draw();
        const wide=inside(x,.8,z);
        n++;
        if(wide && !now) bad.push([k,d,dt,scale]);
      }
      return {bad,n};
    }""")
    assert bad["n"] == 48 and bad["bad"] == [], bad

def test_d7_the_phone_turned_in_a_fight(page):
    page.set_viewport_size(dict(width=360, height=740))
    ready(page)
    page.evaluate("""()=>{ Object.assign(h,{x:mid(8),z:mid(-5)}); game.generation++;
      game.foes=[wolf(h.x+3,h.z-3,{st:'wind',t:.5,t0:.5,dx:-.7,dz:.7})]; draw(); draw(); }""")
    page.set_viewport_size(dict(width=740, height=360))
    page.wait_for_function('innerWidth===740 && document.querySelector("#c").clientWidth===740')
    assert page.evaluate("""()=>{ draw(); const f=game.foes[0];
      return inside(h.x,.8,h.z) && inside(f.x,.8,f.z); }""")
