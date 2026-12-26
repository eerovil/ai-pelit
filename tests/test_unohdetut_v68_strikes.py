"""Unohdetut v68 (#1031): the sword's three strikes, the arc on a friend's sword, and a hero nothing covers."""
import pytest

from test_unohdetut_v68 import fight54, page, start  # noqa: F401  (page is a fixture)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# swing(): one whole strike of the hero, picture by picture. sheets(): the arcs in the scene, own and friends'.
STRIKE = r"""()=>{
  const make=AiPelitAsut3d.figure; let one;
  AiPelitAsut3d.figure=(...a)=>one??=make(...a); G3D.dress(null); view(1); AiPelitAsut3d.figure=make;
  let scene=one; while(scene.parent) scene=scene.parent;
  window.sheets=()=>{ const out=[]; scene.traverse(o=>{ if(o.isMesh && o.material.vertexColors && o.geometry.attributes.color?.itemSize===4) out.push(o); });
    return [180,720].map(size=>{ const o=out.find(o=>o.geometry.attributes.position.count===size), p=o.geometry.attributes.position, n=o.geometry.drawRange.count;
      const at=[...new Set(Array.from(o.geometry.index.array.slice(0,n)))].map(k=>[p.getX(k),p.getY(k),p.getZ(k)]);
      return {on:o.visible,n,at}; }); };
  const limb=n=>one.userData.joints[n], V=scene.position.constructor;
  window.limbs=()=>{ const h=game.heroes[0], at=n=>{ const o=limb(n); o.updateWorldMatrix(true,false); return o.localToWorld(new V(0,-.3,0)); };
    return {free:at('elbL').sub(new V(h.x,0,h.z)),feet:at('kneeR').z-at('kneeL').z}; };
  window.press=100;
  window.swing=(combo,each,dt=1/60,h=game.heroes[0])=>{ h.swingId='s'+(++press); h.combo=combo; h.swing=HERO.hit;
    while((h.swing-=dt)>0) { view(1,dt); each?.(HERO.hit-h.swing); } h.swing=0; view(1,dt); };
  window.friend=(i,x,z,over={})=>{ const h=game.heroes[0]; return {...structuredClone(h),id:'f'+i,outfit:'haalari',kind:1,sword:true,hp:9,x:h.x+x,z:h.z+z,a:0,move:0,swing:0,combo:0,swingId:'none',...over}; };
}"""


def fight(page, width=360, height=740):
    fight54(page, width, height)
    page.evaluate("()=>{ fresh(30,30); game.foes=[]; view(5); }")
    page.evaluate(STRIKE)


@SIZES
def test_each_strike_leaves_an_arc_on_the_enemys_side(page, width, height):  # noqa: F811
    fight(page, width, height)
    got = page.evaluate("""()=>[0,1,2].map(combo=>{ const h=game.heroes[0]; h.a=0; view(30);
      const out={seen:0,head:9,reach:0,front:0,all:0,sides:new Set()};
      swing(combo,()=>{ const s=sheets()[0]; if(!s.on) return; out.seen++;
        for(const [x,y,z] of s.at) { out.head=Math.min(out.head,Math.hypot(x-h.x,y-1.75,z-h.z)); out.all++; out.reach=Math.max(out.reach,z-h.z); out.front+=z>h.z; out.sides.add(Math.sign(Math.round((x-h.x)*2))); } });
      return {...out,front:out.front/out.all,sides:[...out.sides],after:sheets()[0].on}; })""")
    for one in got:
        assert one["seen"] >= 8 and one["head"] > .3 and one["front"] > .5 and one["reach"] > 1.4 and not one["after"], got


def test_the_three_strikes_differ_and_move_the_whole_body_at_once(page):  # noqa: F811
    fight(page)
    got = page.evaluate("""()=>[0,1,2].map(combo=>{ const h=game.heroes[0]; h.a=0; h.move=0; view(40);
      const rest=G3D.motion(), far=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
      const out={first:null,yaw:[],lean:0,free:0,feet:0,big:0}; let from=null;
      const area=()=>{ const s=sheets()[0]; if(!s.on) return 0; const ys=s.at.map(p=>p[1]); return Math.max(...ys)-Math.min(...ys); };
      swing(combo,()=>{ const m=G3D.motion(); out.first??=far(m.arm,rest.arm); out.yaw.push(m.body[1]); out.lean=Math.max(out.lean,m.body[0]-rest.body[0]);
        out.high=Math.max(out.high||0,area()); const l=limbs(); from??=l; out.free=Math.max(out.free,l.free.distanceTo(from.free));
        out.feet=Math.max(out.feet,Math.abs(l.feet)); });
      return out; })""")
    one, two, three = got
    assert all(g["first"] > .05 and g["free"] > .3 and g["feet"] > .55 for g in got), got
    # The first turns one way, the second back, and the third comes from above, higher and deeper.
    at = [g["yaw"][9] - g["yaw"][3] for g in got]
    assert at[0] < -.3 and at[1] > .3, got
    assert three["high"] > 1.3 * max(one["high"], two["high"]) and three["lean"] > 1.2 * max(one["lean"], two["lean"]), got


def test_the_blade_shows_every_hit_the_rule_gives(page):  # noqa: F811
    fight(page)
    got = page.evaluate("""()=>{ const real=G3D.touch, miss=[]; let hit=0; WorldLink.live=()=>true;
      for(const dt of [1/60,1/30]) for(const combo of [0,1,2]) for(const side of [-1.2,-.6,0,.6,1.2]) {
        const h=game.heroes[0], f=newFoe('susi',h.x+2*Math.sin(side),h.z+2*Math.cos(side),1);
        Object.assign(f,{life:'w'+dt+combo+side,awake:true,st:'rest',t:9}); game.foes=[f]; h.a=0; view(20); hit=0;
        h.attack={kind:1,reach:0,damage:10,fx:0}; G3D.touch=()=>hit++;
        try { swing(combo,null,dt); } finally { G3D.touch=real; }
        if(hit!==1) miss.push([dt,combo,side,hit]);
      } return miss; }""")
    assert got == [], got


def test_the_sword_returns_without_a_jump(page):  # noqa: F811
    fight(page)
    got = page.evaluate("""()=>{ const worst=[]; for(const move of [0,1]) for(const combo of [0,1,2]) {
      const h=game.heroes[0]; h.move=move; view(30); let old, most=0;
      // Which way the upper arm points.
      const look=()=>{ const [x,y,z]=G3D.motion().arm, X=Math.sin(z)*Math.cos(y), Y=-Math.cos(z), Z=-Math.sin(z)*Math.sin(y);
        const a=[X,Y*Math.cos(x)-Z*Math.sin(x),Y*Math.sin(x)+Z*Math.cos(x)]; if(old) most=Math.max(most,Math.acos(Math.min(1,a.reduce((n,v,i)=>n+v*old[i],0)))); old=a; };
      swing(combo,age=>{ if(age>.2) look(); }); for(let i=0;i<30;i++) { view(1); look(); }
      worst.push(most); } return worst; }""")
    assert max(got) < .4, got  # v67 moved .36 at the most


def test_friends_who_strike_share_one_arc_sheet(page):  # noqa: F811
    fight(page)
    got = page.evaluate("""()=>{ const out={}, all=[[2,0],[-2,0],[0,2],[1,-2],[-1.5,2.5]];
      const news=(n,swing,id)=>{ game.others=all.slice(0,n).map(([x,z],i)=>friend(i,x,z,{swing,swingId:id})); };
      news(5,0,'a'); view(5); out.still=sheets()[1].on;
      news(1,.3,'b'); let most=0; for(let i=0;i<12;i++) { view(1); most=Math.max(most,+sheets()[1].on); } out.one=most; out.count=sheets()[1].n; out.own=sheets()[0].on;
      news(5,0,'b'); view(30); out.over=sheets()[1].on; news(5,.3,'c'); view(8); out.many=sheets()[1].n;
      // The world still tells of the same strike: it is not played again.
      news(5,.1,'c'); view(30); out.again=sheets()[1].on;
      news(5,.3,'d'); G3D.resetCombat(); view(6); out.reset=sheets()[1].on;
      return out; }""")
    assert not got["still"] and got["one"] == 1 and not got["own"] and not got["over"], got
    assert got["many"] == 4 * got["count"] and not got["again"] and not got["reset"], got


@SIZES
def test_stars_and_numbers_never_cover_the_hero(page, width, height):  # noqa: F811
    fight(page, width, height)
    got = page.evaluate("""()=>{ const out=[], fill=cx.fillText;
      for(let i=0;i<8;i++) { const a=i*TAU/8, h=game.heroes[0], f=newFoe('susi',h.x+1.6*Math.sin(a),h.z+1.6*Math.cos(a),1);
        Object.assign(f,{life:'n'+i,awake:true,st:'stun',t:1}); game.foes=[f]; h.a=a; nums=[]; msgT=0; view(30);
        game.fx=[['hit',f.x,f.z,24,0,{id:1,life:f.life}]]; happened(); game.fx=[];
        const top=G3D.project(h.x,2.1,h.z), foot=G3D.project(h.x,0,h.z), b=G3D.project(f.x,1,f.z), stars=[], digits=[];
        cx.fillText=function(t,x,y,...r) { if(t==='★') stars.push([x,y]); if(/^-?24$/.test(t)) digits.push([x,y]); return fill.call(this,t,x,y,...r); };
        try { for(let k=0;k<20;k++) { game.t+=1/60; hud(1/60,true); } } finally { cx.fillText=fill; }
        const on=([x,y],w)=>Math.abs(x-(top[0]+foot[0])/2)<w && y>top[1] && y<foot[1];
        out.push({i,stars:stars.length,digits:digits.length,covered:stars.filter(p=>on(p,14)).length+digits.filter(p=>on(p,16)).length,
          far:Math.max(...stars.map(p=>Math.hypot(p[0]-b[0],p[1]-b[1])))}); }
      return out; }""")
    for one in got:
        assert one["stars"] == 60 and one["digits"] > 5 and one["covered"] == 0 and one["far"] < 95, got


def test_the_bar_and_the_stars_stay_with_a_body_thrown_back(page):  # noqa: F811
    """The world moves a wolf at once; the picture carries it there in a quarter of a second."""
    fight(page)
    got = page.evaluate("""()=>{ const h=game.heroes[0], f=newFoe('susi',h.x+1.5,h.z,1), bars=[], stars=[], fill=cx.fillText, real=health;
      Object.assign(f,{life:'thrown',awake:true,hp:9,maxHp:20,st:'stun',t:2}); game.foes=[f]; view(5);
      const from=[f.x,f.z]; f.x+=3; G3D.fx(['flight',...from,[f.x,f.z],f.life,1]);
      const at=()=>{ const b=G3D.bodyAt(f.life); return G3D.project(b.x,2.2,b.z)[0]; };
      health=(...a)=>{ if(a[5]===f) bars.push(a[1]+18-at()); return real(...a); };
      cx.fillText=function(t,x,...r) { if(t==='★') stars.push(Math.abs(x-at())); return fill.call(this,t,x,...r); };
      const way=[]; try { for(let i=0;i<20;i++) { view(1); way.push(G3D.bodyAt(f.life).x-from[0]); game.t+=1/60; hud(1/60,true); } } finally { health=real; cx.fillText=fill; }
      return {bars,far:Math.max(...stars),n:stars.length,way}; }""")
    assert got["way"][0] < .5 and abs(got["way"][-1] - 3) < .01, got
    assert len(got["bars"]) == 20 and max(map(abs, got["bars"])) < .01 and got["n"] == 60 and got["far"] < 60, got
