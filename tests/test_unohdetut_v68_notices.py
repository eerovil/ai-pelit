"""The calm top of the screen and one notice at a time (#1006, acceptance A1-A6, B1-B13)."""
import pytest

from test_unohdetut_v68 import (  # noqa: F401  (page is a fixture)
    open_game, page, save, start)

pytestmark = pytest.mark.games("unohdetut")
SIZES = [(360, 740), (360, 640), (740, 360)]

# A quiet clearing, the clock run by hand, and a diary of what stood on the screen in every frame.
QUIET = r"""async ()=>{
  window.HOLD=true;
  window.home=sim.place('maa'); window.keepFoes=false;
  const o=Land.origins.korpi;
  sim.change(player,()=>{Object.assign(player.h,{x:(9.5+o[0])*CELL,z:(20+o[1])*CELL});return true;});
  const seen=id=>!$(id).hidden && $(id).getClientRects().length>0;
  window.shows=()=>{
    const on=[];
    if(msgT>0) on.push(msgKind||'message');
    if(note && msgT<=0 && window.jotted) on.push('receipt');
    if(seen('lesson')) on.push($('picks').childElementCount?'picks':'level');
    if(seen('treasure')) on.push('find');
    if(seen('hint')) on.push('choose');
    if(seen('tasks') && !$('tasks').classList.contains('slim')) on.push('task');
    if(seen('caption')) on.push('caption');
    return on;
  };
  window.diary=[]; window.crowd=[];
  window.run=(s,each)=>{
    for(let i=0;i<Math.round(s*30);i++) {
      if(!keepFoes) { home.foes.length=0; home.shots.length=0; }
      WorldLink.tick({},1/30); ageMessage(1/30); hud(1/30,true); each?.();
      const on=shows();
      if(on.length>1) crowd.push(on);
      const now=on[0]||'', last=diary.at(-1);
      if(last && last[0]===now) last[1]+=1/30; else diary.push([now,1/30]);
    }
  };
  window.said=()=>diary.filter(d=>d[0]).map(d=>[d[0],+d[1].toFixed(2)]);
  window.give=over=>Saga.add(player.h.path,{slot:0,kind:2,power:9,chapter:1,rare:2,...over});
  window.wolf=()=>{ keepFoes=true; const h=player.h,f=Object.assign(newFoe('susi',h.x+3,h.z,3),{awake:true,st:'chase',life:77}); home.foes=[f]; return f; };
  window.calmed=()=>{ keepFoes=false; home.foes.length=0; };
  G3D.draw(game,1/30,performance.now());
  run(12); diary=[]; crowd=[];
}"""


def ready(page, **size):
    if size:
        page.set_viewport_size(size)
    start(page)
    page.evaluate("()=>localStorage.clear()")
    page.evaluate(QUIET)


@pytest.fixture
def hero(site, context):
    """A level 2 hero with the sword, in the first chapter, who has not picked a skill."""
    def make(width=360, height=740, **over):
        p = open_game(site, context, save(**{"q": 5, "fire": False, "lvl": 2, "xp": 0, **over}),
                      size={"width": width, "height": height})
        p.click("#go")
        p.wait_for_function("mode==='play' && !!window.player")
        p.evaluate(QUIET)
        return p
    return make


def test_b1_b2_everything_at_once_comes_one_at_a_time(hero):
    p = hero(lvl=1)
    got = p.evaluate("""()=>{
      sim.change(player,()=>{ player.g.q=Q.HIRVI; player.h.lvl=4; Saga.derive(player.h); return give(); });
      tell('Uutinen',4,undefined,true,true); run(26); return {said:said(),crowd,gap:diary.slice(diary.findIndex(d=>d[0]==='task')+1)};
    }""")
    said, again = got["said"][:5], got["said"][5:]
    assert got["crowd"] == [], got
    assert [n for n, _ in said] == ["news", "level", "find", "choose", "task"], got
    times = dict(said)
    assert times["news"] >= 1.9 and times["choose"] >= 2.5, got
    for name in ("level", "find", "task"):
        assert 3.9 <= times[name] <= 4.1, got
    # The hero stands still all along: five seconds after the task has gone it is told again (v64).
    assert [n for n, _ in again] == ["task"] and got["gap"][0][0] == "" and 4.9 <= got["gap"][0][1] <= 5.1, got


def test_b1_a_find_during_the_level_waits_for_it(hero):
    p = hero()
    got = p.evaluate("""()=>{
      sim.change(player,()=>{player.h.lvl=3; Saga.derive(player.h); return true;}); run(1);
      sim.change(player,()=>give()); run(9); return {said:said(),crowd};
    }""")
    assert got["crowd"] == [] and [n for n, _ in got["said"]][:2] == ["level", "find"], got
    assert 3.9 <= got["said"][0][1] <= 4.1 and 3.9 <= got["said"][1][1] <= 4.1, got


@pytest.mark.parametrize("what", ["level", "find"])
def test_b2_only_time_in_sight_counts(hero, what):
    p = hero()
    got = p.evaluate("""what=>{
      sim.change(player,()=>{ if(what==='find') return give(); player.h.lvl=3; Saga.derive(player.h); return true; });
      run(2); const before=shows();
      // The bag open for five seconds.
      $('bag').click(); run(5); const during=shows(); $('resume').click();
      diary=[]; run(8); return {before,during,said:said(),crowd};
    }""", what)
    assert got["before"] == [what] and got["during"] == [], got
    assert got["crowd"] == [], got
    # Cut short once: back once, for its whole time. A find seen in the bag needs no second look.
    if what == "level":
        assert got["said"][0][0] == "level" and 3.9 <= got["said"][0][1] <= 4.1, got


@pytest.mark.parametrize("what", ["level", "find"])
def test_b3_danger_cuts_a_notice_and_it_comes_back_once(hero, what):
    p = hero()
    got = p.evaluate("""what=>{
      sim.change(player,()=>{ if(what==='find') return give(); player.h.lvl=3; Saga.derive(player.h); return true; });
      run(2); const before=shows();
      wolf(); run(.1); const cut=shows(); run(1); const fight=shows(); calmed();
      diary=[]; run(8); const back=said(); diary=[]; run(12);
      return {before,cut,fight,back,again:said(),crowd};
    }""", what)
    assert got["before"] == [what] and what not in got["cut"] and what not in got["fight"], got
    assert got["back"][0][0] == what and 3.9 <= got["back"][0][1] <= 4.1, got
    assert what not in [n for n, _ in got["back"][1:] + got["again"]] and got["crowd"] == [], got


@pytest.mark.parametrize("over", [{}, {"kind": 1, "quest": True, "antler": True, "name": "Sarventerä", "fx": 2, "power": 15}])
@pytest.mark.parametrize("width,height", SIZES)
def test_the_find_card_leaves_the_hero_in_sight(hero, width, height, over):
    p = hero(width, height)
    got = p.evaluate("""over=>{
      sim.change(player,()=>give(over)); run(2);
      // The camera has come in to its closest, as it does for a hero standing still.
      for(let i=0;i<200;i++) G3D.draw(game,1/30,performance.now()+i*33);
      const h=game.heroes[0], hat=G3D.project(h.x,1.95,h.z), r=$('treasure').getBoundingClientRect();
      return {hat:[hat.x??hat[0],hat.y??hat[1]],card:[r.left,r.top,r.right,r.bottom],on:shows()};
    }""", over)
    assert got["on"] == ["find"], got
    x, y = got["hat"]
    l, t, r, b = got["card"]
    assert y > b or x < l or x > r, got


def test_b5_what_is_settled_before_its_turn_is_never_shown(hero):
    p = hero(lvl=1)
    got = p.evaluate("""()=>{
      sim.change(player,()=>{player.h.lvl=3; Saga.derive(player.h); return give();}); run(1);
      // The skills are chosen and the task changes while the level is still up.
      sim.change(player,()=>{ for(let i=0;i<9 && Saga.left(player.h,'skills');i++) Saga.act(player.g,player.h,'skill0'); return true; });
      const left=Saga.left(player.h,'skills'), id=player.h.path.bag.at(-1).id;
      sim.change(player,()=>{ Saga.act(player.g,player.h,'use'+(player.h.path.bag.length-1)); return true; });
      run(14); return {left,said:said(),crowd,id};
    }""")
    assert got["left"] == 0, got
    assert [n for n, _ in got["said"]][0] == "level", got
    assert not {"choose", "find"} & {n for n, _ in got["said"]}, got


def test_b6_nothing_old_plays_after_a_lost_connection(hero):
    p = hero()
    got = p.evaluate("""()=>{
      sim.change(player,()=>{player.h.lvl=3; player.g.fire=true; Saga.derive(player.h); return give();}); run(.5);
      Satchel.disconnect(); hud(1/30,true); const lost=shows();
      // The server had one more reward in the save when the line went down.
      sim.change(player,()=>give({slot:2,power:3,rare:2}));
      WorldLink.receive({...structuredClone(sim.snapshot(player)),age:undefined});
      diary=[]; run(16);
      return {lost,said:said(),crowd,bag:game.heroes[0].path.bag.filter(x=>x.new).length,lvl:game.heroes[0].lvl};
    }""")
    assert got["lost"] == [] and got["crowd"] == [], got
    assert not {"news", "level", "find"} & {n for n, _ in got["said"]}, got
    assert got["bag"] == 2 and got["lvl"] == 3, got


def test_b7_a_new_hero_and_a_fall_empty_the_line(hero):
    p = hero()
    got = p.evaluate("""()=>{
      tell('Vanha uutinen',4); Satchel.intro(); run(1); const fresh=headlines.length;
      tell('Vanha uutinen',4); tell('Toinen',4);
      sim.change(player,()=>{player.h.hp=0;return true;});
      game.down=2; run(.2); game.down=0;
      return {fresh,left:headlines.map(n=>n.t),msg};
    }""")
    assert got["fresh"] == 0 and got["left"] == [] and "uutinen" not in got["msg"], got


@pytest.mark.parametrize("card", ["antler", "offer"])
def test_b6_a_find_already_seen_stays_away_after_reconnecting(hero, card):
    p = hero()
    got = p.evaluate("""card=>{
      sim.change(player,()=>{ const b=player.h.path;
        if(card==='antler') return give({kind:1,quest:true,name:'Sarventerä',antler:true});
        while(b.bag.length<24) give({slot:1,power:1});
        for(const x of b.bag) x.new=false;
        return give({slot:1,power:99,rare:2}); });
      run(9); const first=said(), out=[];
      const b=game.heroes[0].path, there=card==='offer'?!!b.offer:b.bag.some(x=>x.antler && x.new);
      for(let i=0;i<2;i++) {
        Satchel.disconnect(); WorldLink.receive({...structuredClone(sim.snapshot(player)),age:undefined});
        diary=[]; run(9); out.push(said().filter(d=>d[0]==='find'));
      }
      return {there,first,out};
    }""", card)
    assert got["there"] and "find" in [n for n, _ in got["first"]], got
    assert got["out"] == [[], []], got


def test_b7_another_region_empties_the_line(hero):
    p = hero()
    got = p.evaluate("""()=>{
      const go=(area,x,z,more)=>sim.change(player,()=>{ const o=Land.origins[area];
        Object.assign(player.h,{x:(x+o[0])*CELL,z:(z+o[1])*CELL}); more?.(); return true; });
      tell('Vanha uutinen',4); tell('Toinen',4);
      sim.change(player,()=>{player.h.lvl=4; Saga.derive(player.h); return give();}); run(.3);
      const before=shows();
      go('korpi',10.5,20); run(.3); const same=shows().concat(headlines.map(n=>n.t));
      go('kyla',8.5,8.5); diary=[]; run(16); const after=said(), left=headlines.length;
      // What is found in the very step over the border is news.
      go('korpi',9.5,20,()=>give({power:12})); diary=[]; run(9);
      return {before,same,after,left,withMove:said()};
    }""")
    assert got["before"] == ["news"] and got["same"] == ["news", "Toinen"], got
    assert not {"news", "level", "find"} & {n for n, _ in got["after"]} and got["left"] == 0, got
    assert "find" in [n for n, _ in got["withMove"]] and "level" not in [n for n, _ in got["withMove"]], got


def test_b8_the_arrow_rests_in_a_fight_and_stays_off_the_hat(hero):
    p = hero(q=8, open=True, fire=True)
    got = p.evaluate("""()=>{
      const out={}; const look=()=>{ G3D.draw(game,1/30,performance.now()); return lastStoryArrow };
      const drawn=()=>{ const a=lastStoryArrow; if(!a) return null;
        const h=game.heroes[0],q=G3D.project(h.x,2.05,h.z); return Math.hypot((a.x??a[0])-q[0],(a.y??a[1])-q[1]); };
      run(2); look(); out.before=!!lastStoryArrow; out.gap=drawn();
      const f=wolf(); run(.3); out.near=!!lastStoryArrow;
      home.foes=[]; keepFoes=true; home.shots=[{x:player.h.x+6,z:player.h.z,dx:-1,dz:0,v:6,t:2,type:0,dmg:0}]; run(.1); out.shot=!!lastStoryArrow;
      calmed(); run(3); out.after=!!lastStoryArrow; return out;
    }""")
    assert got["before"] and got["after"] and not got["near"] and not got["shot"], got
    assert got["gap"] > 20, got


def test_b11_a_find_cut_under_the_finger_chooses_nothing_and_then_works(hero):
    p = hero()
    got = p.evaluate("""()=>{
      sim.change(player,()=>give()); run(2);
      const use=$('treasure').querySelector('button'), r=use.getBoundingClientRect(), worn=player.h.path.worn[0];
      const send=(el,type)=>el.dispatchEvent(new PointerEvent(type,{pointerId:9,isPrimary:true,button:0,bubbles:true,clientX:r.x+9,clientY:r.y+9}));
      use.setPointerCapture=()=>{};
      send(use,'pointerdown');
      keepFoes=true; home.shots=[{x:player.h.x+4,z:player.h.z,dx:-1,dz:0,v:3,t:2,type:0,dmg:0}]; run(.1);
      const hidden=$('treasure').hidden; send(use,'pointerup'); use.click(); run(.1);
      const same=player.h.path.worn[0]===worn;
      calmed(); diary=[]; run(2.5); return {hidden,same,back:shows()};
    }""")
    assert got == {"hidden": True, "same": True, "back": ["find"]}, got
    p.wait_for_timeout(350)
    p.tap("#treasure button:first-of-type")
    p.evaluate("run(.2)")
    assert p.evaluate("player.h.path.bag[player.h.path.worn[0]]?.kind") == 2


def test_b12_several_levels_are_one_notice(hero):
    p = hero()
    got = p.evaluate("""()=>{
      wolf(); run(.2);
      for(const lvl of [3,4,5]) { sim.change(player,()=>{player.h.lvl=lvl; Saga.derive(player.h); return true;}); run(.2); }
      calmed(); diary=[]; run(2.4); const text=$('gain').innerText; run(12); return {text,said:said()};
    }""")
    assert got["text"].startswith("Taso 5 · Elämä +45 · Vahinko +12"), got
    assert [n for n, _ in got["said"]].count("level") == 1, got


def test_b13_an_unanswered_find_holds_nothing_back(hero):
    p = hero()
    got = p.evaluate("""()=>{
      sim.change(player,()=>give()); run(6);
      const inBag=game.heroes[0].path.bag.some(x=>x.new); diary=[];
      sim.change(player,()=>{player.h.lvl=3; Saga.derive(player.h); return true;}); run(6);
      return {inBag,badge:$('bag').querySelector('b').innerText,said:said()};
    }""")
    assert got["inBag"] and got["badge"] == "1" and "level" in [n for n, _ in got["said"]], got


# ---- The top of the screen ----
PLACES = r"""()=>['tools','tasks','atlas','bag','points','ai-pelit-back'].map(id=>{
  const r=$(id).getBoundingClientRect(); return [id,r.x,r.y,r.width,r.height].join() })"""


@pytest.mark.parametrize("width,height", SIZES)
def test_a1_a2_a3_a6_the_top_keeps_still_and_every_button_has_its_place(hero, width, height):
    p = hero(width, height)
    # The words the canvas writes, with their place.
    p.evaluate("""()=>{ const real=cx.fillText; window.levelAt=new Set();
      cx.fillText=function(s,x,y,...a){ if(/^Taso /.test(s)) levelAt.add([x,y].join()); return real.call(this,s,x,y,...a) }; run(.1); }""")
    assert p.evaluate("levelAt.size") == 1
    still = p.evaluate(PLACES)
    steps = {
        "level, find and point": "sim.change(player,()=>{player.h.lvl=4;Saga.derive(player.h);return give()});run(3)",
        "fight": "wolf();run(.5)",
        "after": "calmed();run(6)",
        "long numbers": "sim.change(player,()=>{player.h.lvl=99;Saga.derive(player.h);player.h.path.potions=9;"
                        "player.h.hp=1;for(let i=0;i<12;i++)give({power:20+i});return true});run(3)",
    }
    for name, js in steps.items():
        p.evaluate("()=>{" + js + "}")
        assert p.evaluate(PLACES) == still, name
        assert p.evaluate("levelAt.size") == 1, name
    # At a fire, hurt, with a potion: all the buttons at once.
    p.evaluate("""()=>{ const o=Land.point({area:'kyla',x:0,z:0}),[x,z]=cellsOf('kyla','F')[0];
      sim.change(player,()=>{Object.assign(player.h,{x:o.x+mid(x),z:o.z+mid(z)+1.5});return true;}); run(1);
      $('village').hidden=$('camp').hidden=$('quick').hidden=false; }""")
    assert p.evaluate(PLACES) == still
    boxes = p.evaluate("""()=>['ai-pelit-back','atlas','bag','points','tasks','quick','camp','village'].map(id=>{
      const r=$(id).getBoundingClientRect(); return [id,r.left,r.top,r.right,r.bottom] })
      .concat(buttons().map(b=>[b.id,b.x-b.r,b.y-b.r,b.x+b.r,b.y+b.r]))""")
    for i, (a, l, t, r, b) in enumerate(boxes):
        assert l >= 0 and t >= 0 and r <= width and b <= height, boxes[i]
        if a in ("atlas", "bag", "points", "tasks"):
            assert r - l >= 48 and b - t >= 48, boxes[i]
        for other in boxes[i + 1:]:
            assert r <= other[1] + .01 or other[3] <= l + .01 or b <= other[2] + .01 or other[4] <= t + .01, (boxes[i], other)
    # The badges and the level's words fit inside the row.
    assert p.evaluate("""()=>['bag','points'].every(id=>{ const b=$(id).querySelector('b'); if(b.hidden||!b.innerText) return true;
      const r=b.getBoundingClientRect(),o=$(id).getBoundingClientRect(); return r.left>=o.left && r.right<=o.right+.01 })""")


@pytest.mark.parametrize("width,height", SIZES)
@pytest.mark.parametrize("state", ["calm", "find", "stick"])
@pytest.mark.parametrize("button,sign", [
    ("atlas", "mode==='bag'"), ("bag", "mode==='bag'"),
    ("points", "mode==='bag' || !$('lesson').hidden"), ("tasks", "mode==='bag'")])
def test_a3_each_button_opens_with_one_tap(hero, width, height, state, button, sign):
    p = hero(width, height, lvl=3)
    if state == "find":
        p.evaluate("()=>{sim.change(player,()=>give());run(1)}")
        assert p.evaluate("shows()") == ["find"]
    if state == "stick":
        p.evaluate("stick={x:110,y:H-90,x0:60,y0:H-90}")
    assert not p.evaluate(sign)
    p.tap("#" + button)
    assert p.evaluate(sign)
    assert not p.errors


@pytest.mark.parametrize("width,height", SIZES)
def test_a4_the_elks_name_and_health_cover_no_button(hero, width, height):
    p = hero(width, height, q=8, fire=True, open=True)
    got = p.evaluate("""()=>{
      $('quick').hidden=$('camp').hidden=$('village').hidden=false;
      const s=stripSpace(), box=[s.x-6,s.y-1,s.x+s.w+8,s.y+34];
      return {box,hit:['ai-pelit-back','atlas','bag','points','tasks','quick','camp','village'].filter(id=>{
        const r=$(id).getBoundingClientRect(); return r.right>box[0] && r.left<box[2] && r.bottom>box[1] && r.top<box[3] })
        .concat(buttons().filter(b=>b.x+b.r>box[0] && b.y-b.r<box[3] && b.x-b.r<box[2]).map(b=>b.id))};
    }""")
    assert got["hit"] == [] and got["box"][0] >= 0 and got["box"][2] <= width, got


@pytest.mark.parametrize("what", ["level", "find"])
def test_a5_turning_the_phone_keeps_the_notice(hero, what):
    p = hero()
    p.evaluate("""what=>{ sim.change(player,()=>{ if(what==='find') return give(); player.h.lvl=3; Saga.derive(player.h); return true; }); run(1) }""", what)
    for width, height in [(740, 360), (360, 640), (360, 740)]:
        p.set_viewport_size({"width": width, "height": height})
        p.wait_for_function("([w,h])=>W===w && H===h", arg=[width, height])
        p.evaluate("run(.3)")
        assert p.evaluate("shows()") == [what], (what, width)
        over = p.evaluate("""what=>{ const r=$(what==='find'?'treasure':'lesson').getBoundingClientRect();
          return ['ai-pelit-back','atlas','bag','points','tasks'].filter(id=>{ const o=$(id).getBoundingClientRect();
            return o.right>r.left+.5 && o.left<r.right-.5 && o.bottom>r.top+.5 && o.top<r.bottom-.5 })
            .concat(r.left<0||r.right>innerWidth?['edge']:[]) }""", what)
        assert over == [], (what, width, over)
    p.evaluate("diary=[];run(6)")
    assert p.evaluate("said().filter(d=>d[0]===" + repr(what) + ").length") == 1
    assert p.evaluate("crowd") == []


def test_b3_tapping_an_empty_fire_button_does_not_make_the_level_blink(hero):
    """In the first film of the story it came and went eight times in four seconds at the ice wall."""
    p = hero(lvl=1, fire=True)
    got = p.evaluate("""()=>{
      sim.change(player,()=>{ player.h.lvl=2; Saga.derive(player.h); return true; });
      run(.3); const before=shows(); let n=0;
      run(4,()=>{ if(n++%8===0) taps.cast=.1; taps.cast=Math.max(0,taps.cast-1/30); });
      taps.cast=0; const tapped=said().filter(n=>n[0]==='level').length;
      run(8); return {before,tapped,said:said(),crowd};
    }""")
    levels = [n for n in got["said"] if n[0] == "level"]
    assert got["before"] == ["level"] and got["tapped"] == 1, got
    assert len(levels) == 2 and 3.9 < levels[1][1] < 4.1 and got["crowd"] == [], got
