"""A wolf's lane from the first warning to the landing, and the arrow for what is out of sight (#1014, C1-C5)."""
import pytest

from test_unohdetut_v66 import fight54, page, start  # noqa: F401  (page is a fixture)

pytestmark = pytest.mark.games("unohdetut")

# One wolf in the shared world, winding up towards the hero, and the hero moved to one place beside or on
# its way. Every picture until it rests: is the lane there, and did a hit come from outside it?
LEAPS = """kind=>{
  window.HOLD=true;
  const home=sim.place('maa'), out={hits:0,misses:0,outside:[],gaps:0,late:0,frames:0,short:0,left:0};
  const gate=(()=>{ for(let x=-20;x<40;x++) for(let z=-40;z<20;z++) if(Land.gateWolf({kind:'susi',x0:mid(x),z0:mid(z)})) return [x,z]; })();
  const spots=kind==='gate'?[gate]:[[8,-14],[12,-20],[6,-50]];
  const goTo=(x,z)=>{ home.foes.length=0; sim.change(player,()=>{ Object.assign(player.h,{x,z}); return true; }); for(let i=0;i<8;i++) WorldLink.tick({},1/60); };
  let n=0;
  sim.change(player,()=>Object.assign(player.g,{sword:true,fire:true,open:true,q:6}));
  for(const [sx,sz] of spots) { goTo(mid(sx),mid(sz)); for(let k=0;k<8;k++) for(const [along,across] of [[2,.9],[5,-.9],[8,.6],[6,1.4],[9.6,0]]) {
    const a=k*Math.PI/4+.1, ux=Math.sin(a), uz=Math.cos(a), x=mid(sx), z=mid(sz);
    const hx=x+ux*along+uz*across, hz=z+uz*along-ux*across;
    if(!fits(game,hx,hz,HERO.r)) continue;
    home.foes.length=0; home.shots.length=0;
    sim.change(player,()=>{ Object.assign(player.h,{x:hx,z:hz,hp:900,maxHp:900,hurt:0,dodge:0}); return true; });
    const f=Object.assign(newFoe('susi',x,z,1),{awake:true,a:a,st:'wind',t:.9,t0:.9,dx:ux,dz:uz,...(kind==='pack'?{pack:'hunt'}:{})});
    if(kind==='gate') Object.assign(f,{x0:mid(gate[0]),z0:mid(gate[1])});
    else Object.assign(f,{x0:x,z0:z});
    home.foes.push(f);
    let lane=null, hp=null, dealt=false;
    for(let i=0;i<150;i++) {
      WorldLink.tick({},1/60);
      const w=game.foes.find(o=>o.kind==='susi'), h=game.heroes[0];
      if(!w || w.st!=='wind' && w.st!=='act') { G3D.draw(game,1/60,performance.now()); if(G3D.motion().leaps) out.left++; break; }
      G3D.draw(game,1/60,performance.now()); out.frames++;
      if(G3D.motion().leaps!==1) out.gaps++;
      if(!lane) lane={x:w.x,z:w.z,ex:w.end.x,ez:w.end.z};
      // The end stays where it was first shown.
      out.late=Math.max(out.late,Math.hypot(w.end.x-lane.ex,w.end.z-lane.ez));
      if(hp!==null && h.hp<hp) break;
      hp=h.hp;
    }
    if(!lane) { out.none=(out.none||0)+1; continue; }
    n++;
    dealt=game.heroes[0].hp<900;
    const lx=lane.ex-lane.x, lz=lane.ez-lane.z, len=Math.hypot(lx,lz)||1;
    const t=clamp(((hx-lane.x)*lx+(hz-lane.z)*lz)/(len*len),0,1), off=Math.hypot(hx-lane.x-lx*t,hz-lane.z-lz*t);
    if(len<8) out.short++;
    if(dealt) { out.hits++; if(off>1.1+.02) out.outside.push([sx,sz,k,along,across,+off.toFixed(2)]); }
    else out.misses++;
  } }
  return {n,...out};
}"""


@pytest.mark.parametrize("kind", ["plain", "pack", "gate"])
def test_c1_c2_every_place_a_leap_can_hit_is_inside_the_lane(page, kind):
    start(page)
    got = page.evaluate(LEAPS, kind)
    assert got["n"] > 10 and got["hits"] > 4 and got["misses"] > 1, got
    assert not got["outside"] and not got["gaps"] and not got["left"], got
    assert got["late"] < .25, got


def test_c3_a_leap_first_seen_in_the_air_and_one_cut_short(page):
    fight54(page)
    got = page.evaluate("""()=>{
      const h=game.heroes[0], out={};
      const wolf=over=>{ game.foes=[Object.assign(newFoe('susi',h.x-3,h.z-3,1),{life:9,awake:true,dx:.7071,dz:.7071,t0:.9},over)]; G3D.draw(game,1/60,performance.now()); return G3D.motion().leaps; };
      out.air=wolf({st:'act',t:.4});
      out.dead=wolf({st:'act',t:.4,hp:0});
      out.stunned=wolf({st:'stun',t:1});
      out.resting=wolf({st:'rest',t:.9});
      out.chasing=wolf({st:'chase',t:0});
      return out; }""")
    assert got == dict(air=1, dead=0, stunned=0, resting=0, chasing=0), got


@pytest.mark.parametrize("size", [(360, 640), (360, 740), (740, 360)])
def test_c4_the_arrow_is_only_for_an_attacker_out_of_sight(page, size):
    fight54(page, *size)
    got = page.evaluate("""()=>{
      const h=game.heroes[0], out={seen:0,signed:0,away:0,pointed:0,thumb:0};
      const one=(x,z,st)=>{ game.foes=[Object.assign(newFoe('susi',h.x+x,h.z+z,1),{life:5,awake:true,st,t:.3,t0:.9,dx:-x,dz:-z})];
        G3D.draw(game,1/60,performance.now()); FightView.reset();
        const p=G3D.project(h.x+x,1,h.z+z); return {p,marks:FightView.markers(h).marks.filter(m=>!m.star).length}; };
      for(const st of ['wind','act']) for(let k=0;k<16;k++) for(const r of [2.5,4]) {
        const a=k*Math.PI/8, {p,marks}=one(Math.sin(a)*r,Math.cos(a)*r,st);
        const hidden=buttons().some(b=>Math.hypot(b.x-p[0],b.y-p[1])<b.r+40);
        if(FightFrame.shown(p[0],p[1],14,14) && !hidden) { out.seen++; out.signed+=marks; }
        if(hidden) { out.thumb++; out.pointed+=marks; }
      }
      const project=G3D.project, foot=project(h.x,0,h.z);
      try { G3D.project=(x,y,z)=>x===h.x && z===h.z?foot:[-30,foot[1]]; 
        for(const st of ['wind','act']) { game.foes=[Object.assign(newFoe('susi',h.x-4,h.z,1),{life:6,awake:true,st,t:.3,t0:.9,dx:1,dz:0})]; FightView.reset(); out.away+=FightView.markers(h).marks.length; }
      } finally { G3D.project=project; }
      return out; }""")
    assert got["seen"] > 8 and got["signed"] == 0, got
    assert got["away"] == 2 and got["pointed"] == got["thumb"], got
