"""Unohdetut v61, a find understood at a glance (#1011, acceptance A1-A9): one word, two numbers the
fight really gives, and the same ones on the card and in the bag."""
import re

import pytest

from test_unohdetut_v63_notices import SIZES, hero  # noqa: F401  (hero is a fixture)

pytestmark = pytest.mark.games("unohdetut")
# The rarest finds draw one of two effects by lot, so a test that names one sets it.
PIN = "const got=(o,fx)=>{ const ok=give(o); if(fx) player.h.path.bag.at(-1).fx=fx; return ok; };"
CARD = "[...$('treasure').querySelectorAll('strong,b,span')].map(e=>e.textContent)"
FINDS = [(1, 1, False), (1, 2, False), (1, 2, True), (2, 3, False), (2, 4, False), (3, 5, False), (3, 6, False)]


@pytest.mark.parametrize("kind,fx,antler", FINDS)
def test_a1_the_number_is_what_the_fight_gives(hero, kind, fx, antler):  # noqa: F811
    p = hero()
    told, dealt, blows = p.evaluate("""([kind,fx,antler])=>{
      const b=player.h.path; b.skills=b.skills.map((_,i)=>i%3?0:2); b.bag=[]; b.worn=[-1,-1,-1];
      give({kind,fx,antler,power:20,rare:1}); Saga.derive(player.h);
      const said=Saga.preview(player.h,b.bag[0],Saga.pace); Saga.act(player.g,player.h,'use0');
      if(Saga.pace(player.h)!==said) throw Error('preview '+said+' '+Saga.pace(player.h));
      const h=player.h, x=h.x, z=h.z, f=newFoe('susi',x,z-(kind===1?2.2:5),1); let sum=0;
      const at=[f.x,f.z], times=[];
      // From one blow to the same blow nearly twenty seconds later, in the server's own steps, with the wolf held where it stands.
      for(let i=0;i<20*60;i++) {
        Object.assign(f,{x:at[0],z:at[1],hp:1e9,awake:true,st:'rest',t:9,t0:9,resist:0}); Object.assign(h,{x,z,hp:h.maxHp,word:0});
        home.foes.splice(0,home.foes.length,f); keepFoes=true;
        player.input={mx:0,mz:0,hit:true,press:1,holding:true}; sim.step(1/60);
        if(f.hp<1e9) times.push([i/60,1e9-f.hp]);
      }
      const round=kind===1?3:1, n=round*Math.floor((times.length-1)/round);
      for(let i=0;i<n;i++) sum+=times[i][1];
      return [said,sum/(times[n][0]-times[0][0]),n];
    }""", [kind, fx, antler])
    assert blows > 30 and abs(told - dealt) <= .03 * dealt, (told, dealt)


# The hero wears a sword of power 9.
@pytest.mark.parametrize("over,word", [
    ({"kind": 1, "power": 12}, "Parempi"), ({"kind": 1, "power": 9}, "Yhtä vahva"), ({"kind": 1, "power": 3}, "Huonompi"),
    ({"kind": 2, "power": 9}, "Erilainen"), ({"kind": 3, "power": 9}, "Huonompi"),
    ({"kind": 3, "power": 60}, "Parempi"), ({"slot": 1, "power": 4}, "Parempi"), ({"slot": 2, "power": 4}, "Parempi")])
def test_a2_a5_a6_one_word_that_agrees_with_the_numbers_and_the_bag(hero, over, word):  # noqa: F811
    p = hero()
    card = p.evaluate("over=>{" + PIN + """ sim.change(player,()=>{ got({kind:1,power:9},1); Saga.act(player.g,player.h,'use0');
      return got({rare:2,name:'Koe',...over},over.slot?0:2*over.kind-1); }); run(2); return """ + CARD + "; }", over)
    assert card[1].startswith(word + " · "), card
    now, then = map(int, re.search(r"(\d+) → (\d+)", card[1]).groups())
    if word == "Erilainen":
        assert abs(then - now) <= .1 * now
    else:
        assert (then > now) - (then < now) == {"Parempi": 1, "Huonompi": -1}.get(word, 0), card
    p.tap("#bag")
    bag = p.inner_text(".detail")
    assert card[1] in bag, (card, bag)
    p.tap(".detail button.primary")
    p.evaluate("run(1)")
    real = p.evaluate("s=>s===undefined?Saga.pace(player.h):s===1?player.h.maxHp:null", over.get("slot"))
    assert real is None or real == then, (card, real)


def test_a3_a4_what_is_gained_and_lost_and_the_bow_up_close(hero):  # noqa: F811
    p = hero()
    got = p.evaluate("()=>{" + PIN + """
      const out=[]; const see=()=>{ run(2); out.push(""" + CARD + """[2]||''); Satchel.interrupt(); };
      sim.change(player,()=>got({kind:2},3)); see();
      sim.change(player,()=>{ Saga.act(player.g,player.h,'use0'); return give({kind:1,fx:undefined,rare:1,name:'Koe',power:30}); }); see();
      return out;
    }""")
    assert "Uusi: Kimpoava nuoli" in got[0] and "Alle 3 m: puolet" in got[0], got
    assert got[1] == "Erikoisisku poistuu", got


@pytest.mark.parametrize("width,height", SIZES)
@pytest.mark.parametrize("over", [{"kind": 2, "fx": 3, "power": 60}, {"kind": 1, "quest": True, "antler": True, "name": "Sarventerä", "fx": 2, "power": 15}])
def test_a7_the_card_covers_no_one_and_stays_put(hero, width, height, over):  # noqa: F811
    p = hero(width, height)
    got = p.evaluate("""over=>{
      sim.change(player,()=>give(over)); run(2);
      for(let i=0;i<200;i++) G3D.draw(game,1/30,performance.now()+i*33);
      const box=()=>{ const r=$('treasure').getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; };
      const h=game.heroes[0], at=box(), [l,t,r,b]=at, hat=G3D.project(h.x,1.95,h.z); run(1);
      const wide=[...$('treasure').children].filter(e=>e.scrollWidth>e.clientWidth+1).length;
      return {at,still:String(box())===String(at),hat:hat[1]>b || hat[0]<l || hat[0]>r,wide,
        buttons:buttons().filter(q=>q.x+q.r>l && q.x-q.r<r && q.y+q.r>t && q.y-q.r<b).map(q=>q.id)};
    }""", over)
    assert got["still"] and got["hat"] and not got["wide"] and got["buttons"] == [], got


def test_a9_a_full_bag_opens_the_bag_and_melts_nothing(hero):  # noqa: F811
    p = hero()
    before = p.evaluate("""()=>{
      sim.change(player,()=>{ while(player.h.path.bag.length<24) give({rare:2,kind:1,fx:1,power:1}); player.h.path.bag.forEach(x=>x.new=false);
        return give({kind:2,power:40}); }); run(2);
      return [player.h.path.bag.length,player.h.path.offer?.id,$('treasure').innerText];
    }""")
    assert before[0] == 24 and before[1] is not None and "Avaa reppu" in before[2] and "Parempi" in before[2], before
    p.tap("#treasure button:first-of-type")
    assert p.is_visible(".detail") or p.is_visible("#journal")
    assert p.evaluate("[player.h.path.bag.length,player.h.path.offer?.id]") == before[:2]


def test_a8_a_bag_that_changed_under_the_card_equips_nothing(hero):  # noqa: F811
    p = hero()
    p.evaluate("()=>{ sim.change(player,()=>give({kind:1,power:9})); run(2); }")
    assert p.is_visible("#treasure")
    # The world's bag moves on before the tap; the phone still shows the old card.
    p.evaluate("()=>{ window.HOLD=true; const old=WorldLink.receive; WorldLink.receive=()=>{}; sim.change(player,()=>give({kind:3,power:9})); WorldLink.receive=old; }")
    p.evaluate("document.querySelector('#treasure button').click()")
    assert p.evaluate("[player.h.path.worn[0],player.h.path.bag.length]") == [-1, 2]
