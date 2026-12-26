"""Unohdetut v68 (#1031): the first minute in the forest is told and shown until it is understood."""
import pytest

from test_unohdetut_v68 import fight54, page, start  # noqa: F401  (page is a fixture)
from test_unohdetut_v68_notices import hero  # noqa: F401  (hero is a fixture)
from test_unohdetut_v68_things import RUNE

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# foes(): only these enemies in the first forest, told by the world this very moment.
FOES = r"""()=>{
  WorldLink.silence=()=>0;
  window.foes=(...list)=>{ fresh(30,30,{},list); game.foes=game.foes.filter(f=>f.kind!=='hirvi'); };
  window.seen=f=>[.3,1.4].every(y=>{ const p=G3D.project(f.x,y,f.z); return p && FightFrame.shown(p[0],p[1],8,8); });
}"""


def forest(page, width=360, height=740):
    fight54(page, width, height)
    page.evaluate(FOES)


@SIZES
@pytest.mark.parametrize("kind,over", [("halla", "{st:'wind',t:.9,t0:.9}"), ("susi", "{st:'stun',t:2.2,t0:2.2}")])
def test_the_view_leans_to_a_thrower_and_a_stunned_wolf(page, width, height, kind, over):  # noqa: F811
    forest(page, width, height)
    got = page.evaluate("""([kind,over])=>{ const out=[]; const e=(0,eval)('('+over+')');
      for(const r of [3,5,7]) for(let i=0;i<8;i++) {
        const a=i*TAU/8; foes([kind,Math.sin(a)*r,Math.cos(a)*r,e]);
        plain(); const before=seen(game.foes[0]);
        let last=view(1), jump=0; for(let k=0;k<45;k++) { const now=view(1); jump=Math.max(jump,Math.hypot(now.x-last.x,now.z-last.z)); last=now; }
        out.push({r,i,before,after:seen(game.foes[0]),hero:heroClear(),jump});
      } return out; }""", [kind, over])
    assert all(o["hero"] for o in got), got
    assert all(o["after"] for o in got), [o for o in got if not o["after"]]
    # The elk's own pace: six metres a second, twice that for a stunned one. It was needed for some of them.
    assert max(o["jump"] for o in got) <= (12 if kind == "susi" else 6) / 60 + 1e-6 and not all(o["before"] for o in got), got


def test_nothing_else_moves_the_view(page):  # noqa: F811
    forest(page)
    got = page.evaluate("""()=>{ const out={}, still=n=>{ const l=view(40); out[n]=Math.hypot(l.x,l.z); };
      const wind={st:'wind',t:.9,t0:.9}, stun={st:'stun',t:2.2,t0:2.2};
      foes(['susi',0,7,{st:'chase',t:1}]); still('chasing');
      foes(['susi',0,7,{st:'stun',t:.4,t0:2.2}]); still('late');
      foes(['halla',0,7,{...wind,hp:0}]); still('beaten');
      foes(['halla',0,7,wind]); game.chapter=2; still('chapter'); game.chapter=1;
      foes(['halla',0,7,wind]); WorldLink.silence=()=>1; still('silent'); WorldLink.silence=()=>0;
      foes(['halla',0,7,wind]); game.heroes[0].hp=0; still('down');
      // The elk goes first: the same view as with it alone.
      fresh(0,-7); const alone=view(60); fresh(0,-7,{},[['halla',5,0,wind],['susi',-5,0,stun]]); const both=view(60);
      out.elk=Math.hypot(alone.x-both.x,alone.z-both.z); return out; }""")
    assert max(got.values()) < 1e-6, got


@SIZES
def test_the_thrower_wins_the_view_from_a_stunned_wolf_and_it_never_turns_back(page, width, height):  # noqa: F811
    forest(page, width, height)
    got = page.evaluate("""()=>{ const out=[], wind={st:'wind',t:.9,t0:.9}, stun={st:'stun',t:2.2,t0:2.2};
      for(let i=0;i<8;i++) { const x=Math.sin(i*TAU/8), z=Math.cos(i*TAU/8), kinds=new Set(), along=[];
        foes(['halla',x*7,z*7,wind],['susi',-x*4,-z*4,stun]);
        for(let k=0;k<45;k++) { const l=view(1); kinds.add(FightFrame.prey(game,game.heroes[0])?.kind); along.push(l.x*x+l.z*z); }
        out.push({i,kinds:[...kinds],least:Math.min(...along),back:Math.max(...along.map((v,k)=>k?along[k-1]-v:0)),end:along.at(-1)});
      } return out; }""")
    assert all(o["kinds"] == ["halla"] for o in got), got
    # A millimetre: the view stops solving at half of one.
    assert all(o["least"] > -.001 and o["back"] < .001 for o in got), got
    assert max(o["end"] for o in got) > .5, got


def test_a_notice_a_fight_keeps_cutting_is_owed_until_it_has_been_read(hero):  # noqa: F811
    p = hero(lvl=1)
    got = p.evaluate("""()=>{
      sim.change(player,()=>{ player.g.q=Q.HIRVI; player.h.lvl=2; Saga.derive(player.h); return true; });
      const cuts=[];
      for(let i=0;i<4;i++) { diary=[]; run(3.6); cuts.push(said()); wolf(); run(1); cuts.push(shows()); calmed(); }
      diary=[]; run(16); return {cuts,calm:said(),crowd}; }""")
    # The level first every time. Its wait after a cut is two calm seconds, so it never blinks.
    assert got["cuts"][0][0][0] == "level" and got["cuts"][1::2] == [[]] * 4, got
    names = [n for part in got["cuts"][::2] + [got["calm"]] for n, _ in part]
    assert names.index("level") < names.index("task") and got["crowd"] == [], got
    assert any(n == "task" and t >= 2.5 for n, t in got["calm"]), got


def test_a_level_cut_before_it_was_read_waits_for_two_calm_seconds(hero):  # noqa: F811
    p = hero()
    got = p.evaluate("""()=>{ sim.change(player,()=>{player.h.lvl=3; Saga.derive(player.h); return true;});
      const out=[]; for(let i=0;i<3;i++) { diary=[]; run(i?3.2:2); out.push(diary.map(d=>[d[0],+d[1].toFixed(2)])); wolf(); run(.5); calmed(); }
      diary=[]; run(12); return {out,end:diary.map(d=>[d[0],+d[1].toFixed(2)]),crowd}; }""")
    for part in got["out"][1:]:
        assert part[0][0] == "" and part[0][1] >= 1.9 and part[1][0] == "level", got
    levels = [t for n, t in got["end"] if n == "level"]
    assert len(levels) == 1 and 3.9 <= levels[0] <= 4.1 and got["crowd"] == [], got


def test_the_fire_word_is_told_once_at_the_stone(hero):  # noqa: F811
    p = hero(q=4, open=True, lvl=1)
    got = p.evaluate("""()=>{ const told=[], real=say; say=(t,...a)=>{ told.push(String(t)); return real(t,...a); };
      sim.change(player,()=>{ player.g.fire=true; return true; }); run(12); return {told,fire:game.fire}; }""")
    assert got["fire"] and not any("TULI" in t for t in got["told"]), got


@SIZES
def test_the_skill_button_is_the_word_the_mark_asks_for(hero, width, height):  # noqa: F811
    p = hero(width, height, lvl=4)
    p.wait_for_function("()=>!!(Chapters.get(3) && Chapters.get(4)) || (Chapters.load?.(3),Chapters.load?.(4),false)")
    got = p.evaluate("""()=>{ const out={};
      const go=(chapter,q,o)=>{ sim.change(player,()=>{ Object.assign(player.g,{chapter,q,first:0,seen:0,sword:true,open:true,fire:true}); player.h.path.special=-1; Object.assign(player.h,{x:o.x,z:o.z}); player.g.ground=new Set(Land.around(player.h)); return true; }); run(1.5); };
      const words=()=>{ const all=[], real=cx.fillText; cx.fillText=function(t,...a){ all.push(String(t)); return real.call(this,t,...a); }; try { hud(1/30,true); } finally { cx.fillText=real; } return all; };
      const press=()=>{ const b=buttons().find(b=>b.id==='cast'); taps.cast=0; c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:7,clientX:b.x,clientY:b.y,bubbles:true}));
        c.dispatchEvent(new PointerEvent('pointerup',{pointerId:7,clientX:b.x,clientY:b.y,bubbles:true})); return taps.cast>0; };
      const {crack}=Chapters.get(3), {footprint}=Chapters.get(4);
      go(3,1,{x:crack.x+1,z:crack.z}); out.crack=words(); out.crackLine=$('tasks').innerText+$('hint').innerText;
      go(4,1,footprint); out.wait=words(); out.waitLine=$('tasks').innerText+$('hint').innerText;
      msgT=0; game.call={...(game.call||{}),at:game.serverTime+9}; out.early=press(); out.said=msg;
      game.received=performance.now(); ageMessage(.01); out.wait0=msgT; game.call.at=game.serverTime+.4; ageMessage(.01); out.wait1=msgT; out.green=words(); out.pressed=press();
      go(4,1,{x:footprint.x+4,z:footprint.z}); out.away=words();
      return out; }""")
    assert "Hohde" in got["crack"] and "Vastaa" in got["wait"] and "Vastaa" in got["green"], got
    assert "Paina Hohde" in got["crackLine"] and "kun rengas vihertyy" in got["waitLine"], got
    assert not got["early"] and got["said"] == "Odota vihreää" and got["pressed"], got
    # The word to wait goes the moment the ring is green.
    assert got["wait0"] > 0 and got["wait1"] == 0, got
    assert not {"Hohde", "Vastaa"} & set(got["away"]), got


def test_the_next_ground_is_made_before_the_hero_gets_there(page):  # noqa: F811
    """A row of three blocks made in one picture stopped a slow phone for half a second."""
    forest(page)
    got = page.evaluate("""()=>{ game.foes=[]; const h=game.heroes[0], size=Land.size*CELL, out={most:0,blocks:9}; Object.assign(h,{a:Math.PI,move:1});
      view(60); let built=G3D.motion().builds; const from=h.z;
      while(h.z>from-3*size) { h.z-=5/60; view(1); const now=G3D.motion(), n=now.builds-built; built=now.builds;
        out.most=Math.max(out.most,n); out.blocks=Math.min(out.blocks,now.blocks); }
      // Back and forth over the edge makes nothing twice.
      for(let i=0;i<90;i++) view(1); const still=G3D.motion().builds;
      for(let k=0;k<4;k++) for(let i=0;i<60;i++) { h.a=k%2?Math.PI:0; h.z+=(k%2?-1:1)*6/60; view(1); }
      out.again=G3D.motion().builds-still; return out; }""")
    assert got["most"] == 1 and got["blocks"] == 9 and got["again"] <= 3, got


def test_a_thrower_at_the_very_edge_brings_no_blinking_arrow(page):  # noqa: F811
    forest(page)
    got = page.evaluate("""()=>{ const h=game.heroes[0], wind={st:'wind',t:.9,t0:.9}; foes(['halla',3,0,wind]); plain(); let x=0;
      const arrows=()=>FightView.markers(h).marks.filter(m=>!m.star && !m.shot).length, f=game.foes[0];
      // The strip where it is in the picture, but not yet whole.
      for(let d=1;d<12 && !x;d+=.05) { const p=G3D.project(h.x+d,1,h.z); if(p[0]>W-13 && p[0]<W-5) x=d; }
      f.x=h.x+x; const out=[x]; for(const t of [0,.03,.1,.1]) { game.t+=t; out.push(arrows()); }
      f.x=h.x+3; out.push(arrows()); f.x=h.x+x; out.push(arrows());
      // A wolf's arrow waits for nothing.
      Object.assign(f,{kind:'susi'}); out.push(arrows()); return out; }""")
    assert got[0] > 0 and got[1:] == [0, 0, 0, 1, 0, 0, 1], got


def test_the_trees_let_the_stone_be_seen_until_the_view_is_back(hero):  # noqa: F811
    p = hero(360, 740, q=4, open=True, lvl=1)
    got = p.evaluate("()=>{" + RUNE + r"""
      WorldLink.age=()=>.05; sim.change(player,()=>put(spot.area,spot.x+1.8/CELL,spot.z+.4/CELL)); run(.3); game.foes=[]; draw(60);
      const trees=()=>{ const m=new Map(); scene.traverse(o=>{ if(o.userData.crowns && o.visible) for(let i=0;i<o.count;i++) m.set(o.id+':'+i,o.instanceColor.getX(i)); }); return m; };
      const most=keys=>Math.max(...keys.map(k=>trees().get(k))), out={before:Math.min(...trees().values()),n:0};
      startTalk('kivi'); draw(60); const open=[...trees()].filter(([,a])=>a<.5).map(([k])=>k); out.open=open.length;
      $('talk').hidden=true; mode='play'; talkTo=null; Stage.finished();
      do { draw(1); if(Stage.cast && ++out.n===15) out.back=most(open); } while(Stage.cast && out.n<200);
      draw(60); out.after=Math.min(...open.map(k=>trees().get(k))); return out; }""")
    # What opened for the words is still open half a second after the last of them.
    assert got["open"] and got["before"] == got["after"] == 1 and got["n"] > 15 and got["back"] < .5, got
