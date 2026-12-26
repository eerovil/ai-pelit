"""Heroes go round campfires and people (#1006, acceptance C2-C5, E1, E3, E5-E7)."""
import pytest

from test_unohdetut_v66 import (  # noqa: F401  (page is a fixture)
    MOON_START, delayed_world, open_game, page, save)

pytestmark = pytest.mark.games("unohdetut")

# Every place with a fire or one of the seven villagers, loaded with its chapter.
WORLD = r"""
  const FIRE=1.17, BODY=.72;
  for(let n=2;n<=13;n++) await Chapters.load(n);
  const views=(over={})=>({area:'maa',chapter:13,q:0,open:true,sword:true,fire:true,first:true,sampo:true,through:13,
    solid:true,client:7,heroes:[],...over});
  const at=(id,x,z)=>({x:x+Land.origins[id][0]*CELL,z:z+Land.origins[id][1]*CELL});
  const fires=[], people=[];
  for(const id of Object.keys(AREAS)) {
    const local=!Land.origins[id] || !Land.outside(id);
    for(const [x,z] of cellsOf(id,'F')) fires.push({id,area:local?id:'maa',r:FIRE,...(local?{x:mid(x),z:mid(z)}:at(id,mid(x),mid(z)))});
  }
  for(const n of [1,3,4]) for(const s of Chapters.get(n).spots)
    if(['lyyli','martta','onni','ilpo','salli','tytti','lautta'].includes(s.id))
      people.push({id:s.id,area:'maa',r:BODY,...at(s.area,s.x*CELL,s.z*CELL)});
  // Onni has left the village by the end of the first chapter.
  const seeing=o=>views(o.id==='onni'?{chapter:1,q:Q.KYSY,area:o.area}:{area:o.area});
  const gap=(h,o)=>Math.hypot(h.x-o.x,h.z-o.z);
"""


def world(page, body):
    return page.evaluate("async () => {" + WORLD + body + "}")


def test_c2_e1_heroes_go_round_every_fire_and_villager(page):
    out = world(page, r"""
      const bad=[]; let tried=0;
      for(const o of [...fires,...people]) for(let i=0;i<8;i++) {
        const g=seeing(o), a=i*Math.PI/4, h={x:o.x-Math.cos(a)*2.4,z:o.z-Math.sin(a)*2.4};
        g.heroes=[h];
        // An open side has free ground all the way in and out again on the far side.
        let open=true;
        for(let d=-2.4;d<=2.4;d+=.2) open&&=fits(g,o.x+Math.cos(a)*d,o.z+Math.sin(a)*d,HERO.r);
        if(!open) continue;
        tried++;
        let nearest=9, longest=0;
        for(let k=0;k<150;k++) {
          const x=h.x,z=h.z;
          heroWalk(g,h,Math.cos(a)/12,Math.sin(a)/12,HERO.r);
          nearest=Math.min(nearest,gap(h,o)); longest=Math.max(longest,Math.hypot(h.x-x,h.z-z));
        }
        const past=(h.x-o.x)*Math.cos(a)+(h.z-o.z)*Math.sin(a);
        if(nearest<o.r-1e-6 || past<.5 || longest>1/12+1e-6) bad.push([o.id,i,nearest,past,longest]);
      }
      return {bad,tried,fires:fires.length,people:people.length};
    """)
    assert out["people"] == 7 and out["fires"] >= 13 and out["tried"] > 60, out
    assert out["bad"] == []


def test_c4_every_camp_is_beside_its_fire_and_can_be_left(page):
    out = world(page, r"""
      const bad=[];
      for(const o of fires) {
        const g=views({area:o.area}), h={...o};
        g.heroes=[h];
        const cx=Math.floor(o.x/CELL), cz=Math.floor(o.z/CELL);
        const rest=o.area==='maa'?Land.point(Land.local(g,cx,cz)):restAt(g,cx,cz);
        const free=[...fires,...people].every(c=>c.area!==o.area || gap(rest,c)>=c.r);
        let ways=0;
        for(let i=0;i<8;i++) {
          const me={x:rest.x,z:rest.z}, a=i*Math.PI/4;
          for(let k=0;k<30;k++) heroWalk(g,me,Math.cos(a)/12,Math.sin(a)/12,HERO.r);
          if(Math.hypot(me.x-rest.x,me.z-rest.z)>1) ways++;
        }
        if(!free || ways<2 || Math.abs(gap(rest,o)-1.5)>1e-9) bad.push([o.id,gap(rest,o),free,ways]);
      }
      return bad;
    """)
    assert out == []


def test_c5_e3_a_hero_inside_a_circle_walks_out_without_a_jump(page):
    out = world(page, r"""
      const bad=[];
      for(const o of [...fires,...people]) for(const off of [0,.01,.3,.6]) for(let i=0;i<8;i++) {
        const g=seeing(o), a=i*Math.PI/4, h={x:o.x+off,z:o.z};
        g.heroes=[h];
        if(!fits(g,h.x,h.z,HERO.r)) continue;
        let open=true;
        for(let d=0;d<=2;d+=.1) open&&=fits(g,h.x+Math.cos(a)*d,h.z+Math.sin(a)*d,HERO.r);
        if(!open) continue;
        let before=gap(h,o), deeper=0, longest=0;
        for(let k=0;k<60;k++) {
          const x=h.x,z=h.z;
          heroWalk(g,h,Math.cos(a)/12,Math.sin(a)/12,HERO.r);
          const d=gap(h,o);
          // One stride across the very centre may end nearer to it by less than the stride.
          if(before<o.r) deeper=Math.max(deeper,before-d);
          before=d; longest=Math.max(longest,Math.hypot(h.x-x,h.z-z));
        }
        if(before<o.r || deeper>1e-6 || longest>1/12+1e-6) bad.push([o.id,off,i,before,deeper,longest]);
      }
      return bad;
    """)
    assert out == []


def test_e5_two_computers_agree_and_nobody_gets_inside(page):
    out = world(page, r"""
      let seed=11; const dice=()=>(seed=seed*16807%2147483647)/2147483647;
      const all=[...fires,...people], bad=[]; let walks=0;
      while(walks<2000) {
        const o=all[Math.floor(dice()*all.length)], a=dice()*7, d=o.r+dice()*2;
        const g=seeing(o), h={x:o.x+Math.cos(a)*d,z:o.z+Math.sin(a)*d};
        if(!fits(g,h.x,h.z,HERO.r) || all.some(c=>c.area===o.area && gap(h,c)<c.r)) continue;
        walks++;
        const twin=structuredClone(g), me={...h};
        g.heroes=[h]; twin.heroes=[me];
        let way=dice()*7;
        for(let k=0;k<40;k++) {
          if(dice()<.1) way=dice()*7;
          const far=dice()<.05?1.5:1/12;
          heroWalk(g,h,Math.cos(way)*far,Math.sin(way)*far,HERO.r);
          heroWalk(twin,me,Math.cos(way)*far,Math.sin(way)*far,HERO.r);
          const inside=all.find(c=>c.area===o.area && !(c.id==='onni' && o.id!=='onni') && gap(h,c)<c.r-1e-6);
          if(inside || h.x!==me.x || h.z!==me.z || !fits(g,h.x,h.z,HERO.r)) { bad.push([o.id,inside?.id,h,me]); break; }
        }
      }
      return bad.slice(0,5);
    """)
    assert out == []


def test_e6_only_heroes_that_asked_for_it_go_round(page):
    """Enemies, and a hero whose page or server is older, move exactly as before."""
    out = world(page, r"""
      let seed=5; const dice=()=>(seed=seed*16807%2147483647)/2147483647, bad=[];
      for(const o of [...fires,...people]) for(let i=0;i<20;i++) {
        const a=dice()*7, x=o.x+dice()*3-1.5, z=o.z+dice()*3-1.5, dx=Math.cos(a), dz=Math.sin(a);
        const old={x,z}, legacy={x,z}, wolf={x,z}, plain={x,z}, g=seeing(o);
        g.heroes=[old];
        walk({...g,solid:undefined},old,dx,dz,HERO.r); heroWalk({...g,solid:undefined},legacy,dx,dz,HERO.r);
        walk(g,wolf,dx,dz,.5); walk({...g,solid:undefined},plain,dx,dz,.5);
        if(old.x!==legacy.x || old.z!==legacy.z || wolf.x!==plain.x || wolf.z!==plain.z) bad.push([o.id,i]);
      }
      return bad;
    """)
    assert out == []


SERVER = r"""([raw,flag]) => {
  const db=new Map(), world=new SharedWorld({get:k=>db.get(k),put:(k,v)=>db.set(k,v)});
  const args=['walker',JSON.parse(raw),'Testi','haalari',27,()=>true,true,true,100];
  if(flag!==null) args.push(flag);
  const p=world.join(...args), h=p.h;
  const [cx,cz]=cellsOf('kyla','F')[0], fire={x:mid(cx),z:mid(cz)};
  Object.assign(h,{x:fire.x,z:fire.z+2.2});
  let nearest=9;
  for(let i=0;i<90;i++) {
    world.command(p,{seq:i+1,mx:0,mz:-1,blocks:Land.around(h),generation:p.g.generation});
    world.step(1/60);
    nearest=Math.min(nearest,Math.hypot(h.x-fire.x,h.z-fire.z));
  }
  return {solid:world.snapshot(p).solid,nearest,saved:'solid' in pack(p.g)};
}"""


@pytest.mark.parametrize("flag", [None, False, True])
def test_e7_server_tells_each_player_which_rule_holds(page, flag):
    out = page.evaluate(SERVER, [save(), flag])
    assert out["saved"] is False
    if flag:
        assert out["solid"] is True and 1.17 - 1e-6 <= out["nearest"] < 1.3
    else:
        assert "solid" not in out or out["solid"] is None
        assert out["nearest"] < .1


WALK = r"""([kind,off,roll])=>{
  const h=game.heroes[0];
  const [cx,cz]=cellsOf('kyla','F')[0], martta=SPOTS.find(s=>s.id==='martta');
  const o=kind==='fire'?{x:mid(cx),z:mid(cz)}:{x:martta.x*CELL,z:martta.z*CELL};
  Object.assign(player.h,{x:o.x+off,z:o.z+3.2,a:Math.PI});
  for(let i=0;i<90;i++) { WorldLink.tick({},1/60); network(); }
  let nearest=9, longest=0, back=0, after=0, apart=0;
  for(let i=0;i<110;i++) {
    const x=h.x,z=h.z;
    WorldLink.tick({mz:i<75?-1:0,dodge:roll && i===12},1/60);
    nearest=Math.min(nearest,Math.hypot(h.x-o.x,h.z-o.z));
    longest=Math.max(longest,Math.hypot(h.x-x,h.z-z));
    // Letting go, or pressing on against a wall, has always settled by up to a step when the
    // connection is uneven: a hero stops at a wall by whole steps. Going round must not.
    if(i<75) { if(h.z>o.z) back=Math.max(back,h.z-z); else after=Math.max(after,h.z-z); }
    network();
  }
  for(let i=0;i<60;i++) { WorldLink.tick({},1/60); network(); }
  apart=Math.hypot(h.x-player.h.x,h.z-player.h.z);
  return {solid:game.solid,nearest,longest,back,after,apart,past:o.z-h.z};
}"""


@pytest.mark.parametrize("old", [False, True])
@pytest.mark.parametrize("delay", [0, 200, -1])
def test_e5_e7_no_pull_back_with_a_slow_connection(site, context, delay, old):
    p = open_game(site, context, save(q=4, rest=dict(area="kyla", x=26, z=28)), simulate=False)
    p.evaluate("old=>window.OLD_WORLD=old", old)
    delayed_world(p, delay)
    p.click("#go")
    p.wait_for_function("!!window.player")
    for kind, circle in [("fire", 1.17), ("martta", .72)]:
        for off in [0, .02, .15, -.15, -.5]:
            for roll in [False, True]:
                out = p.evaluate(WALK, [kind, off, roll])
                note = (kind, off, roll, out)
                assert bool(out["solid"]) is not old, note
                assert out["apart"] < .02, note
                # No faster than its own step, and never carried back the way it came.
                assert out["longest"] <= (11 if roll else 5) / 60 + .04, note
                assert out["back"] < 1e-6 and out["after"] < .1, note
                assert out["nearest"] < .55 if old else out["nearest"] > circle - 1e-6, note
                assert out["past"] > .5, note
    assert not p.errors
