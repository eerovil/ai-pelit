"""Unohdetut v66 (#1026): dodge arrows that lead to safety, elk trees, wolves that take sides, hits that are easy to read."""
import pytest

from test_unohdetut_v66 import SCENE56, fight54, page, start  # noqa: F401  (page is a fixture)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# ways(): the arrows drawn just now, each as [ground x, ground z] of a step along it.
ARROWS = """
  window.lone=(dx=0,far=5,state={})=>{ fresh(0,-far,{st:'wind',move:'charge',t:.3,t0:1.5}); view(30);
    const h=game.heroes[0],f=game.foes[0]; Object.assign(f,{dx:0,dz:1,lane:null},state); h.x=f.x+dx; h.dodge=0; h.dodgeCd=0; return f; };
  window.ways=f=>{ const h=game.heroes[0], out=[], save=[cx.moveTo,cx.rotate]; let a=0;
    cx.rotate=function(b){ a+=b; return save[1].call(this,b); };
    cx.moveTo=function(x,y){ if(y===0 && Math.abs(x)===42) out.push(a+(x<0?Math.PI:0)); return save[0].call(this,x,y); };
    try { elkLesson(f,h); } finally { [cx.moveTo,cx.rotate]=save; }
    return out.map(b=>[Math.cos(b),Math.sin(b)]); };
  // Open ground all round, with chosen squares closed.
  window.ground=(closed,fn)=>{ const real=[Land.blocked,Land.permits]; Land.permits=()=>true; Land.blocked=(g,l,x,z)=>closed(x,z);
    try { return fn(); } finally { [Land.blocked,Land.permits]=real; } };
"""


def arrows(page, width=360, height=740):
    fight54(page, width, height)
    page.evaluate("()=>{" + ARROWS + "}")


@SIZES
def test_b2_the_arrow_shows_the_near_way_out(page, width, height):  # noqa: F811
    arrows(page, width, height)
    got = page.evaluate("""()=>ground(()=>false,()=>{ const out={};
      out.middle=ways(lone(0)); out.right=ways(lone(1.2)); out.left=ways(lone(-1.2)); out.clear=ways(lone(2.3)); return out; })""")
    assert sorted(round(x) for x, _ in got["middle"]) == [-1, 1], got
    # Off the middle only the near side is shown, and none once the hero is out of the way.
    assert [round(x) for x, _ in got["right"]] == [1] and [round(x) for x, _ in got["left"]] == [-1], got
    assert got["clear"] == [], got


def test_b3_no_arrow_without_a_safe_and_timely_way(page):  # noqa: F811
    arrows(page)
    got = page.evaluate("""()=>{ const out={}, n=(closed,dx=0,far=5,state={},hero={},more=[])=>ground(closed,()=>{ const f=lone(dx,far,state), h=game.heroes[0];
          Object.assign(h,hero); for(const m of more) game.foes.push(Object.assign(newFoe('susi',h.x+m.x,h.z+m.z,1),{life:'w'+m.x,awake:true},m.w)); return ways(f).map(w=>Math.round(w[0])).sort((a,b)=>a-b); });
      const open=()=>false, at=game.heroes[0], cell=x=>Math.floor(x/CELL);
      out.walls=n((x,z)=>Math.abs(x*CELL+CELL/2-at.x)>1.4);
      // The elk is 6 m away and running: only a roll gets out in time.
      out.roll=n(open,0,6,{st:'act',t:3}); out.late=n(open,0,6,{st:'act',t:3},{dodgeCd:.4}); out.rolling=n(open,0,5,{},{dodge:.2});
      // A wolf leaping along each side takes that side, also when it has just lost sight of the hero.
      const leap={st:'wind',t:.3,t0:.9,dx:0,dz:1};
      out.wolf=n(open,0,5,{},{},[{x:2.6,z:-4,w:leap}]); out.asleep=n(open,0,5,{},{},[{x:2.6,z:-4,w:{...leap,awake:false}}]);
      out.both=n(open,0,5,{},{},[{x:2.6,z:-4,w:leap},{x:-2.6,z:-4,w:leap}]);
      out.resting=n(open,0,5,{},{},[{x:2.6,z:-4,w:{...leap,st:'rest'}}]);
      // The near step is free, but the roll would end in the leap.
      out.end=n(open,0,5,{},{},[{x:3.6,z:-4,w:leap}]); out.foot=n(open,0,6,{},{dodgeCd:.6},[{x:3.6,z:-4,w:leap}]);
      return out; }""")
    assert got["walls"] == got["late"] == got["rolling"] == got["both"] == [], got
    assert got["roll"] == got["resting"] == got["foot"] == [-1, 1], got
    assert got["wolf"] == got["asleep"] == got["end"] == [-1], got


def test_b1_following_an_arrow_never_ends_in_danger(page):  # noqa: F811
    """Every place across the lane, four directions, several moments: roll or walk as shown and stand outside."""
    arrows(page)
    got = page.evaluate("""()=>{ const out={shown:0,bad:[]};
      for(const [ux,uz] of [[0,1],[1,0],[-.6,.8],[0,-1]]) for(const far of [4,6,9]) for(const off of [-1.8,-1,-.4,0,.6,1.4]) for(const cd of [0,.5]) {
        const f=lone(0,far), h=game.heroes[0]; Object.assign(h,{x:f.x+ux*far-uz*off,z:f.z+uz*far+ux*off,dodgeCd:cd}); Object.assign(f,{dx:ux,dz:uz,lane:null});
        for(const [dx,dz] of ways(f)) { out.shown++; const at={x:h.x,z:h.z}; let t=0; const side=()=>Math.abs((at.x-f.x)*uz-(at.z-f.z)*ux);
          const due=f.t+contactAt(h.x-f.x,h.z-f.z,ux,uz,2)/14;
          while(side()<2 && t<2) { const v=!cd && t<.3?11:5; walk(game,at,dx*v/60,dz*v/60,HERO.r); t+=1/60; }
          if(t>due+1/60) out.bad.push([ux,far,off,cd,t,due]); } }
      return out; }""")
    assert got["shown"] > 100 and not got["bad"], got
