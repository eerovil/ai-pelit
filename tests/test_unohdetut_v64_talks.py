"""Unohdetut v61, calm people in talks (#1011): empty hands while people talk, and Ilpo has more
than one gesture."""
import pytest

from test_unohdetut_v64 import SETUP55, STAGE58, page, start  # noqa: F401  (page is a fixture)

pytestmark = pytest.mark.games("unohdetut")
# 0 is the story's own sword, with nothing chosen.
WEAPONS = pytest.mark.parametrize("kind", [0, 1, 2, 3])
TALK = """kind=>{
  window.stand=(step=Q.ILPO,x=6.6,z=6.5)=>{ const path=structuredClone(player.h.path); path.bag=[]; path.danger=false; path.basic=kind;
    Object.assign(player.g,{sword:true,fire:true,open:true,q:step}); // The world agrees when a talk ends.
    put(x*CELL,z*CELL+1.6,{save:{sword:true,fire:true,open:true},step,hero:{path}}); mode='play'; $('talk').hidden=true; run(6);
    if(Saga.kind(game.heroes[0].path)!==(kind||1)) throw Error('weapon '+kind);
    if(!hero58.blade.visible) throw Error('no weapon before the talk'); };
}"""


@WEAPONS
def test_no_weapon_in_a_talk_and_it_is_back_in_the_next_picture(page, kind):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(STAGE58)
    page.evaluate(TALK, kind)
    page.evaluate("""()=>{
      const armed=()=>hero58.blade.visible;
      // Martta's talk here ends in play; Ilpo's goes on into the end of the chapter.
      const talk=()=>{ stand(Q.RISUT,12.2,6.4); startTalk('martta'); };
      talk(); run(1); if(armed()) throw Error('first picture');
      for(let n=0;n<lines.length;n++) { lineAt=n; showLine(); for(let i=0;i<12;i++) { run(1); if(armed()) throw Error('line '+n); } }
      lineAt=lines.length-1; lineT=-1e4; $('talk').dispatchEvent(new PointerEvent('pointerup')); if(mode==='talk') throw Error('talk goes on');
      run(1); if(!armed()) throw Error('not back '+[mode,game.sword,IlpoScene.lift,game.q,hero58.visible,Stage.cast?.id]);
      talk(); run(20); if(armed()) throw Error('second talk');
      game.heroes[0].path.danger=true; run(1); if(mode==='talk' || !armed()) throw Error('danger');
      talk(); run(20);
      game.foes=[Object.assign(newFoe('susi',game.heroes[0].x+3,game.heroes[0].z),{awake:true,st:'chase'})]; run(1);
      if(mode==='talk' || !armed()) throw Error('wolf');
    }""")
    assert not page.errors


def test_a_friend_keeps_the_weapon_while_i_talk(page):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(STAGE58)
    page.evaluate(TALK, 1)
    assert page.evaluate("""()=>{
      stand(); const h=game.heroes[0];
      game.others=[{...structuredClone(h),id:'ystava',outfit:'haalari',sword:true,x:h.x+.6,z:h.z+1.2}];
      let scene=hero58; while(scene.parent) scene=scene.parent;
      startTalk('ilpo'); run(20);
      const o=game.others[0], at=G3D.project(o.x,1,o.z); if(!(at[0]>0 && at[0]<W)) throw Error('friend outside '+at);
      return [game.others.length,hero58.blade.visible,scene.children.filter(o=>o.visible && o.blade && o!==hero58).map(o=>o.blade.visible)];
    }""") == [1, False, [True]]
    assert not page.errors


def test_ilpo_has_three_gestures_and_a_line_keeps_its_own(page):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(STAGE58)
    page.evaluate(TALK, 1)
    first, again = page.evaluate("""()=>{
      const round=()=>{ stand(); startTalk('ilpo'); run(20); const f=Stage.cast.actor, out=[];
        for(let n=0;n<lines.length;n++) { if(lines[n][0]!=='ilpo') continue; lineAt=n; showLine(); const high=[0,0];
          for(let i=0;i<40;i++) { run(1); arms58(f).forEach((v,k)=>high[k]=Math.max(high[k],-v)); }
          out.push(high.map(v=>v>.8)); }
        return out; };
      return [round(),round()];
    }""")
    assert first == again
    assert len(first) == 4 and len({tuple(g) for g in first}) == 3
    assert all(any(g) for g in first), 'the speaker always moves'
    assert not page.errors
