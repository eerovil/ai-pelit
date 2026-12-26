"""The arrow that leads the way and the sword's one lesson (#1014, acceptance A1-A8 and E2)."""
import json

import pytest

from test_unohdetut_v68 import delayed_world, open_game, page, save, start  # noqa: F401  (page is a fixture)
from test_unohdetut_v68_notices import QUIET, SIZES

pytestmark = pytest.mark.games("unohdetut")

VILLAGE = {"area": "kyla", "x": 11.25, "z": 28.75}


@pytest.fixture
def hero(site, context):
    def make(size=(360, 740), **over):
        p = open_game(site, context, save(**{"q": 1, "sword": False, "fire": False, "open": False, "met": [],
                                             "lvl": 1, "xp": 0, "rest": VILLAGE, **over}),
                      size={"width": size[0], "height": size[1]})
        p.click("#go")
        p.wait_for_function("mode==='play' && !!window.player && G3D.project(player.h.x,0,player.h.z)")
        return p
    return make


# Every standing place of the village and the forest, in every step of the first chapter.
EVERYWHERE = """()=>{
  const out={bad:[],marks:0,none:{}}, project=G3D.project, o=game.heroes[0], origin={x:o.x,z:o.z};
  const line=(g,h,to,stop)=>{
    const d=Math.hypot(to.x-h.x,to.z-h.z),n=Math.ceil((d-stop)/.1);
    for(let j=1;j<=n;j++) {
      const p={x:h.x+(to.x-h.x)*(d-stop)/d*j/n,z:h.z+(to.z-h.z)*(d-stop)/d*j/n};
      if(!fits(g,p.x,p.z,HERO.r)) return 'wall';
      for(const c of roundsNear(g,p.x,p.z,0))
        if(Math.hypot(c.x-to.x,c.z-to.z)>=c.r && Math.hypot(p.x-c.x,p.z-c.z)<Math.min(c.r,Math.hypot(h.x-c.x,h.z-c.z))-.02) return 'round';
    }
  };
  // The last is true in the old order, which an older world keeps (#1028).
  for(const [q,met,old] of [[0,[]],[0,[],1],[1,[]],[2,[],1],[2,['martta'],1],[2,['onni'],1],[3,[]],[4,[]],[5,[]],[6,[]],[7,[]],[8,[]]]) {
    const sword=q>3,open=q>5;
    const h={...o},g={...game,q,sword,open,met,early:!old,heroes:[h],ground:null,foes:[],solid:true};
    // East of the bay is the second chapter, out of reach until it begins.
    for(let x=-10;x<34;x+=1) for(let z=-46;z<20;z+=1) for(const [a,b] of [[.5,.5],[.2,.75]]) {
      if(!Land.region(x,z) || Land.tile(x,z)==='?' || !open && z<-33 || solidCell(g,x,z)) continue;
      h.x=(x+a)*CELL; h.z=(z+b)*CELL;
      if(!fits(g,h.x,h.z,HERO.r) || roundsNear(g,h.x,h.z,0).length) continue;
      const goal=goalSpot(g); if(!goal) continue;
      const way=Land.guide(g,goal);
      if(!way) { out.none[q]=(out.none[q]||0)+1; if(!out.at) out.at=[q,x,z]; continue; }
      out.marks++;
      if(Math.hypot(way.x-h.x,way.z-h.z)<.3) { out.bad.push([q,x+a,z+b,'here']); continue; }
      const why=line(g,h,way,way===goal?2.1:0);
      if(why) out.bad.push([q,x+a,z+b,why,way.x/CELL,way.z/CELL,way===goal]);
    }
  }
  out.count=out.bad.length; out.bad=out.bad.slice(0,8);
  return out;
}"""


def test_a5_the_way_never_leads_through_anything(hero):
    p = hero(q=8, sword=True, open=True, fire=True)
    got = p.evaluate(EVERYWHERE)
    print(got)
    assert got["marks"] > 4000 and got["count"] == 0 and not got["none"], got
    assert not p.errors


# The game's own clock by hand at 60 pictures a second, with nobody to fight.
STEP = """()=>{
  window.HOLD=true; const home=sim.place('maa');
  window.frame=(inp={},dt=1/60)=>{
    home.foes.length=0; home.shots.length=0;
    WorldLink.tick(inp,dt); G3D.draw(game,dt,performance.now()); hud(dt,true);
    return lastStoryArrow;
  };
  window.put=(x,z)=>sim.change(player,()=>{ player.h.x=x*CELL; player.h.z=z*CELL; return true; });
  window.toward=()=>{ const h=game.heroes[0],w=Land.guide(game,goalSpot(game)),d=w?Math.hypot(w.x-h.x,w.z-h.z):0;
    return d>.15?{mx:(w.x-h.x)/d,mz:(w.z-h.z)/d}:{}; };
  for(let i=0;i<30;i++) frame();
}"""


@pytest.mark.parametrize("size", SIZES)
def test_a1_a6_the_mark_glides_and_steps_back_for_a_runner(hero, size):
    p = hero(size, q=4, sword=True, fire=True)
    p.evaluate(STEP)
    got = p.evaluate("""()=>{
      const out={jump:0,turn:0,faint:0,back:0,changes:0}; let was;
      for(let i=0;i<1300;i++) {
        const a=frame(toward()),h=game.heroes[0],f=G3D.project(h.x,0,h.z);
        if(was && a && a.drop===was.drop && !a.drop && a.alpha>.05) {
          out.jump=Math.max(out.jump,Math.hypot(a.x-f[0]-was.rx,a.y-f[1]-was.ry));
          out.turn=Math.max(out.turn,Math.abs(turnBy(a.w-was.w))*60);
        }
        if(was && a && a.drop!==was.drop) out.changes++;
        if(a && !a.drop && Math.abs(a.alpha-.3)<.01 && !out.faint) out.faint=i;
        was=a && {...a,rx:a.x-f[0],ry:a.y-f[1]};
        // Half way there the runner stops, and the mark is whole again within half a second.
        if(i===400) { for(let k=0;k<30;k++) frame(); out.back=lastStoryArrow.alpha; was=null; }
      }
      out.near=lastStoryArrow.drop; return out;
    }""")
    assert got["jump"] <= 12 and got["turn"] <= 5.01, got
    assert got["faint"] and got["back"] == 1 and got["near"] and got["changes"] == 1, got
    assert not p.errors


@pytest.mark.parametrize("size", SIZES)
def test_a2_the_mark_lies_clear_of_the_hero_and_the_weapon(hero, size):
    p = hero(size, q=4, sword=True, fire=True)
    p.evaluate(STEP)
    got = p.evaluate("""()=>{
      put(8,2); for(let i=0;i<60;i++) frame();
      const h=game.heroes[0],guide=Land.guide,free=Land.free,c=G3D.project(h.x,1.2,h.z),out={};
      const half=(G3D.project(h.x,0,h.z)[1]-G3D.project(h.x,2.4,h.z)[1])/2; out.gap=99;
      Land.free=()=>true;
      for(let k=0;k<16;k++) {
        const w=k*Math.PI/8;
        Land.guide=()=>({x:h.x+Math.sin(w)*9,z:h.z+Math.cos(w)*9});
        const a=storyArrow(game,SAFE.t+52,null,1/60);
        for(const [f,s] of ARROW) {
          const p=G3D.project(a.mx+(Math.sin(w)*f+Math.cos(w)*s)*.05,0,a.mz+(Math.cos(w)*f-Math.sin(w)*s)*.05);
          out.gap=Math.min(out.gap,Math.hypot(p[0]-c[0],p[1]-c[1])/half);
          if(p[0]<0 || p[0]>W || p[1]<0 || p[1]>H || buttons().some(b=>Math.hypot(b.x-p[0],b.y-p[1])<b.r)) out.over=k;
        }
      }
      Land.guide=guide; Land.free=free; return out;
    }""")
    # The staff, the longest weapon, reaches about 1.9 half heights from the middle of the hero.
    assert got["gap"] > 1.9 and "over" not in got, got


def test_a3_a4_one_still_mark_at_the_goal(hero):
    p = hero(q=4, sword=True, fire=True)
    p.evaluate(STEP)
    got = p.evaluate("""()=>{
      const g=goalSpot(game),out={changes:0,moved:0};
      // From a side of the stone with open ground all the way, and the stone in the picture.
      const h=game.heroes[0], at=(d,w=side)=>{ h.x=g.x+Math.sin(w)*d; h.z=g.z+Math.cos(w)*d; };
      let side=null;
      for(let k=0;k<32 && side===null;k++) {
        let open=Math.abs(Math.sin(k*Math.PI/16))<.6;
        for(let d=2;d<=6;d+=.2) { at(d,k*Math.PI/16); const w=Land.guide(game,g); if(!fits({...game,ground:null},h.x,h.z,HERO.r) || !w || w.x!==g.x || w.z!==g.z) open=false; }
        if(open) side=k*Math.PI/16;
      }
      out.side=side; if(side===null) return out;
      let m=null,last=null; const look=d=>{ at(d); G3D.draw(game,1/60,performance.now()); m=storyArrow(game,SAFE.t+52,m,1/60); return m; };
      for(let i=0;i<60;i++) look(5.9);
      for(let i=0;i<300;i++) { const a=look(5.2+.7*Math.sin(i/9)); if(last!==null && a.drop!==last) out.changes++; last=a.drop; }
      m=null; for(let i=0;i<60;i++) look(3.6);
      out.near=[m.drop,m.alpha]; const y=m.y; for(let i=0;i<60;i++) { look(3.6); out.moved=Math.max(out.moved,Math.abs(m.y-y)); }
      m=null; for(let i=0;i<30;i++) look(.9); out.hat=[m.drop,m.alpha];
      return out;
    }""")
    assert got["side"] is not None, got
    assert got["changes"] <= 1 and got["near"] == [True, 1] and got["moved"] < .5, got
    assert got["hat"][0] and got["hat"][1] < .3, got


def test_a3_the_mark_is_over_the_middle_of_the_ice(hero):
    p = hero(q=5, sword=True, fire=True)
    # The barrier is two squares wide: its middle is where they meet, not the left square.
    assert p.evaluate("""()=>Land.passes.map(({x,z})=>{
      const h={...game.heroes[0],x:mid(x),z:mid(z)+6},g=goalSpot({...game,q:Q.RISUT,open:false,heroes:[h]});
      return g.x===(x+1)*CELL && g.z===mid(z);
    })""") == [True, True]


@pytest.mark.parametrize("size", SIZES)
def test_a3_the_mark_stays_when_the_picture_moves_in_on_a_resting_hero(hero, size):
    p = hero(size, q=5, sword=True, fire=True)
    got = p.evaluate("""()=>{
      const out=[], pass=Land.passes[0], lo=LAND?SAFE.t+36:SAFE.t+116;
      sim.change(player,()=>{ player.g.q=Q.RISUT; player.g.open=false; return true; });
      for(const far of [3.5,4.2,4.8]) {
        Object.assign(player.h,{x:(pass.x+1)*CELL,z:mid(pass.z)+far+4});
        let now=performance.now(), m=null, flips=0, lost=0, drop=null, first=0, last=0, low=1e9, still=0;
        const frame=inp=>{ sim.place('maa').foes.length=0; WorldLink.tick(inp,1/30); now+=1000/30; G3D.draw(game,1/30,now); m=storyArrow(game,lo,m,1/30); };
        for(let i=0;i<30;i++) frame({});
        while(game.heroes[0].z>mid(pass.z)+far && still++<90) frame({mx:0,mz:-1});
        for(let i=0;i<360;i++) {
          frame({}); if(i<20) continue;
          if(drop!==null && m.drop!==drop) { flips++; if(drop) lost++; }
          drop=m.drop; if(drop) low=Math.min(low,m.y);
          const h=game.heroes[0], z=G3D.project(h.x+1,0,h.z)[0]-G3D.project(h.x,0,h.z)[0]; first=first||z; last=z;
        }
        out.push({far,flips,lost,drop,room:low>=lo,grew:last/first});
      }
      return out;
    }""")
    # It may settle over the goal once as the walk ends, and never leaves it for a view that moves in.
    assert all(o["lost"] == 0 and o["flips"] <= 1 and o["room"] for o in got), json.dumps(got)
    assert size[0] > size[1] or got[0]["drop"] and got[0]["grew"] > 1.1, json.dumps(got)


def test_a7_a8_several_goals_and_no_way(hero):
    p = hero(q=8, sword=True, open=True, fire=True)
    p.evaluate(STEP)
    got = p.evaluate("""()=>{
      const out={}, h=game.heroes[0], doors=[{x:mid(8),z:mid(2)},{x:mid(1),z:mid(14)},{x:mid(10),z:mid(-9)}];
      const one=doors.map(d=>Land.guide(game,d));
      out.steady=[0,1,2].map(()=>[...doors].reverse().map(d=>Land.guide(game,d)).reverse())
        .every(r=>r.every((w,i)=>w.x===one[i].x && w.z===one[i].z));
      // Beyond the bay there is no way, and none is drawn.
      const far={x:mid(48),z:mid(-31)}; let any=0;
      for(let i=0;i<200;i++) if(Land.guide(game,far)) any++;
      out.any=any; out.mark=storyArrow(game,SAFE.t+52,null,1/60,far);
      out.missing=storyArrow(game,SAFE.t+52,null,1/60,{x:mid(50),z:mid(-700)});
      return out;
    }""")
    assert got == {"steady": True, "any": 0, "mark": None, "missing": None}, got
    assert not p.errors


SWORD = "Sait miekan!"


def test_e2_the_sword_is_taught_once(hero):
    # The forest is open, or its wolf would not see the hero.
    p = hero(q=3, open=True)
    p.evaluate(QUIET)
    p.evaluate("""()=>{
      window.lines=[]; const run0=run;
      window.watch=s=>run0(s,()=>{ const now=msgT>0 && msg.startsWith('Sait miekan')?1:0; if(lines.at(-1)?.[0]===now) lines.at(-1)[1]+=1/30; else lines.push([now,1/30]); });
      window.told=()=>lines.filter(l=>l[0]).map(l=>+l[1].toFixed(1));
      sim.change(player,()=>{ player.g.sword=true; player.g.q=Q.RIIMU; return true; });
    }""")
    p.evaluate("()=>{ watch(2); wolf(); watch(1); calmed(); watch(8); }")
    first = p.evaluate("told()")
    p.evaluate("()=>{ wolf(); watch(1); calmed(); watch(8); }")
    # One unbroken showing: the wolf, there after two seconds, does not take the words about fighting away.
    assert len(first) == 1 and 2.2 < first[0] < 5.6 and p.evaluate("told()") == first, first
    assert not p.errors


@pytest.mark.parametrize("remote,damage,left", [(False, 7, 0), (True, 7, 1), (False, 0, 1)])
def test_e2_only_my_own_hit_ends_it(hero, remote, damage, left):
    p = hero(q=4, sword=True, fire=True)
    got = p.evaluate("""([remote,damage])=>{
      window.HOLD=true; forgetNews(); game.met=['martta'];
      const before={chapter:1,q:game.q,fire:true,sword:false};
      storyChanged({...before,known:false}); const loaded=headlines.length;
      storyChanged({...before,known:true}); const got=headlines.length;
      game.fx=[['hit',0,0,damage,false,{life:1,remote}]]; happened();
      return [loaded,got,headlines.filter(n=>n.still()).length];
    }""", [remote, damage])
    assert got == [0, 1, left]


def test_following_the_arrow_arrives_without_turning_back(hero):
    """v61's arrow pointed there and back by turns at one place, and whoever followed it shook on the spot."""
    p = hero(q=8, sword=True, open=True, fire=True)
    p.evaluate("window.HOLD=true")
    for start, goal in [((43, -6), (51, -62)), ((8, -30), (51, -62)), ((50.8, -62.9), (43, -6))]:
        got = p.evaluate("""([[x,z],to])=>{
          sim.place('maa').foes.length=0;
          sim.change(player,()=>{Object.assign(player.h,{x,z});return true});
          const goal={x:to[0],z:to[1]}; let last=null, back=0;
          for(let i=0;i<900;i++) {
            const h=game.heroes[0], left=Math.hypot(goal.x-h.x,goal.z-h.z);
            if(left<1) return {there:true,back};
            const g=Land.guide({...game,heroes:[h]},goal)||goal, dx=g.x-h.x, dz=g.z-h.z, d=Math.hypot(dx,dz)||1;
            sim.place('maa').foes.length=0;
            WorldLink.tick({mx:dx/d,mz:dz/d},1/30);
            const n=game.heroes[0], step=[n.x-h.x,n.z-h.z];
            if(last && last[0]*step[0]+last[1]*step[1]<-1e-4) back++;
            last=step;
          }
          return {there:false,back,at:[game.heroes[0].x,game.heroes[0].z],way:Land.guide(game,goal),room:fits(game,goal.x,goal.z,HERO.r)};
        }""", [start, goal])
        assert got == {"there": True, "back": 0}, (start, goal, got)


@pytest.mark.parametrize("delay", [80, 200, -1])
def test_a_hero_pressed_against_a_tree_stands_still(site, context, delay):
    """A steady thumb into trees and walls, over a slow and an uneven network."""
    p = open_game(site, context, save(q=4), simulate=False)
    delayed_world(p, delay)
    p.click("#go")
    p.wait_for_function("!!window.player")
    got = p.evaluate("""()=>{
      const go=inp=>{sim.place('maa').foes.length=0; WorldLink.tick(inp,1/60); network();};
      for(let i=0;i<30;i++) network();
      let pressed=0, moved=0;
      for(let s=0;s<230;s++) {
        const x=5+((s*37)%50)*1.03, z=-12-((s*53)%140)*1.02;
        if(!fits(game,x,z,HERO.r)) continue;
        Object.assign(player.h,{x,z}); Object.assign(game.heroes[0],{x,z});
        for(let i=0;i<25;i++) go({});
        const a=(s%8)*Math.PI/4, inp={mx:Math.sin(a),mz:Math.cos(a)};
        for(let i=0;i<110;i++) go(inp);
        const way=[];
        for(let i=0;i<30;i++) { go(inp); way.push({...game.heroes[0]}); }
        const far=Math.hypot(way[29].x-way[0].x,way[29].z-way[0].z);
        if(far>.05) continue;
        pressed++;
        for(const o of way) moved=Math.max(moved,Math.hypot(o.x-way[0].x,o.z-way[0].z));
      }
      return {pressed,moved};
    }""")
    assert got["pressed"] > 8 and got["moved"] < .02, got
    assert not p.errors
