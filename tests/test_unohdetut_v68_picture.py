"""Unohdetut v63 (#1017): one picture for the whole visit, soft shadows without shadow drawing,
spruces that look like spruces from above, and both faces in Ilpo's talk."""

import json

import pytest

import test_unohdetut_v68_snow as snow
from conftest import ROOT
from test_unohdetut_v68 import KEY, SCENE56, SETUP55, STAGE58, open_game, save, start

# The one version there is, so a new one needs no change here.
VERSION = int(next((ROOT / "games/unohdetut").glob("v*")).name[1:])
KEPT = "ai-pelit:_laite:unohdetut:kuva"
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# The time one drawing takes at each level, whatever this machine's own card manages.
# A graphics card with a clock of its own. While the menu looks for the level, time passes only when it asks
# whether a drawing is ready: STEP ms per question. So how busy this computer is changes nothing. COST is what
# one drawing takes at each level, and BUSY what other work on the phone adds to each drawing in turn.
CARD = """(()=>{
  const P=WebGL2RenderingContext.prototype, made=new WeakMap(), fence=P.fenceSync, ask=P.getSyncParameter;
  const real=performance.now.bind(performance), looking=()=>typeof Picture!=='undefined' && Picture.searching;
  let T=null, ahead=0;
  performance.now=()=>{
    if(looking()) return T??=real()+ahead;
    if(T!==null) { ahead=Math.max(0,T-real()); T=null; }
    return real()+ahead;
  };
  window.LOOKED=[];
  P.fenceSync=function(...a){ const f=fence.apply(this,a);
    made.set(f,performance.now()+COST[Picture.level]+BUSY[LOOKED.length%BUSY.length]); LOOKED.push(Picture.level); return f; };
  P.getSyncParameter=function(f,n){ if(!looking()) return ask.call(this,f,n);
    const ready=performance.now()>=made.get(f); T+=STEP; return ready?this.SIGNALED:this.UNSIGNALED; };
})();"""


@pytest.fixture
def phone(site, context):
    pages = []

    def make(cost=(0, 0, 0, 0), kept=None, before="", busy=(0,), step=1, **more):
        context.add_init_script(f"window.COST={json.dumps(cost)};window.BUSY={json.dumps(busy)};window.STEP={step};{CARD}{before}")
        if kept is not None:
            context.add_init_script(f"if(!sessionStorage.kept) {{ sessionStorage.kept=1; localStorage.setItem({json.dumps(KEPT)},{json.dumps(kept)}); }}")
        p = open_game(site, context, save(), {"width": 360, "height": 740}, look=None, **more)
        pages.append(p)
        return p

    yield make
    for p in pages:
        assert p.errors == []


def found(p):
    p.wait_for_function("G3D.ready && !Picture.searching && !document.body.classList.contains('finding')")
    return p.evaluate("[Picture.level,Picture.known,G3D.info().pr,G3D.info().shadows,G3D.info().tier]")


def kept(p):
    return p.evaluate("k=>JSON.parse(localStorage.getItem(k))", KEPT)


HIDE = """hidden=>{ Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
  document.dispatchEvent(new Event('visibilitychange')); }"""
OWN = "()=>Object.defineProperty(WorldLink,'owner',{configurable:true,get:()=>window.OWNER!==false})"


# ---- P: the level is found on the menu ----

@pytest.mark.parametrize("cost,level", [((25, 0, 0, 0), 1), ((25, 25, 0, 0), 2), ((25, 25, 25, 25), 3), ((70, 70, 70, 70), 3)])
def test_p1_the_first_level_that_leaves_room_to_play_is_chosen_before_play(phone, cost, level):
    p = phone(cost)
    got = found(p)
    assert got[:2] == [level, True], got
    looked = p.evaluate("LOOKED")
    assert looked == sorted(looked) and max(looked) <= max(level, 2), looked
    start(p)
    p.evaluate(OWN)
    p.evaluate(HIDE, True)
    assert kept(p) == {"v": VERSION, "n": level}


@pytest.mark.parametrize("cost,level", [((5, 5, 5, 5), 0), ((25, 5, 5, 5), 1)])
def test_p1_a_phone_busy_with_something_else_still_gets_its_own_level(phone, cost, level):
    # Three drawings of five wait for other work. A level kept too low would never be looked at again.
    assert found(phone(cost, busy=(40, 40, 40, 0, 0)))[:2] == [level, True]


def test_p1_nothing_half_done_is_seen_while_it_looks(phone):
    # The canvas is clear in every picture until one drawn at the level that was chosen.
    p = phone((25, 25, 0, 0), before="""window.SEEN=[]; const eye=()=>{ const b=document.body; if(window.G3D?.ready && b)
      SEEN.push([b.classList.contains('finding'),Picture.searching,getComputedStyle(document.getElementById('g')).opacity]); requestAnimationFrame(eye); }; eye();""")
    found(p)
    p.wait_for_timeout(200)
    seen = p.evaluate("SEEN")
    covered = [s for s in seen if s[1]]
    assert covered and all(s[0] and s[2] == "0" for s in covered), seen
    assert seen[-1] == [False, False, "1"]


@pytest.mark.parametrize("cost,step", [(1e6, 1), (5, 20)])
def test_p2_a_phone_nobody_could_measure_gets_the_middle_level_and_is_asked_again(phone, cost, step):
    # Either no drawing gets ready, or the phone is so busy that the menu always looks too late.
    p = phone((cost,) * 4, step=step)
    got = found(p)
    assert got[:2] == [2, False]
    assert p.evaluate("performance.now()") < 20e3
    start(p)
    p.evaluate(OWN)
    p.evaluate(HIDE, True)
    assert kept(p) is None


def test_p3_play_starts_at_once_and_keeps_the_level_it_began_with(phone):
    p = phone((1e6, 0, 0, 0), step=0)
    p.wait_for_function("Picture.searching")
    p.evaluate("document.getElementById('go').click()")
    assert p.evaluate("[Picture.searching,Picture.level,Picture.known]") == [False, 2, False]
    p.wait_for_function("mode==='play'")
    assert found(p)[0] == 2


@pytest.mark.parametrize("n,look", [(0, [1, True, 0]), (1, [1, True, 1]), (2, [1, False, 3]), (3, [.75, False, 3])])
def test_p4_a_remembered_level_is_there_from_the_first_picture(phone, n, look):
    p = phone((1e6,) * 4, kept=json.dumps({"v": VERSION, "n": n}))
    got = found(p)
    assert got == [n, True, *look], got
    assert p.evaluate("LOOKED") == []


@pytest.mark.parametrize("junk", ["{", "null", "7", json.dumps({"v": VERSION - 1, "n": 0}),
                                  json.dumps({"v": VERSION, "n": 9}), json.dumps({"v": VERSION, "n": "1"}), json.dumps({"v": VERSION})])
def test_p4_anything_else_that_is_kept_counts_as_nothing(phone, junk):
    assert found(phone((25, 0, 0, 0), kept=junk))[:2] == [1, True]


def test_p4_storage_that_refuses_everything_changes_nothing_else(phone):
    p = phone((25, 0, 0, 0), before=f"""for(const f of ['getItem','setItem']) {{ const was=Storage.prototype[f];
      Storage.prototype[f]=function(k,...a) {{ if(k==={json.dumps(KEPT)}) throw Error('no'); return was.call(this,k,...a); }}; }}""")
    assert found(p)[:2] == [1, True]
    start(p)
    p.evaluate(OWN)
    p.evaluate(HIDE, True)


def test_p5_a_phone_with_two_gigabytes_is_never_measured(phone):
    p = phone(before="Object.defineProperty(navigator,'deviceMemory',{get:()=>2});", kept=json.dumps({"v": VERSION, "n": 0}))
    got = found(p)
    assert got == [3, False, .75, False, 3]
    assert p.evaluate("LOOKED") == []


def test_p6_hiding_turning_or_a_lost_picture_starts_the_sample_again(phone):
    p = phone((1e6, 0, 0, 0), step=0)
    p.wait_for_function("Picture.searching && LOOKED.length")
    p.evaluate("COST[0]=25; STEP=1")
    p.evaluate(HIDE, True)
    p.evaluate(HIDE, False)
    p.set_viewport_size({"width": 740, "height": 360})
    assert found(p)[:2] == [1, True]
    p.evaluate("""async()=>{ const x=document.getElementById('g').getContext('webgl2').getExtension('WEBGL_lose_context');
      const back=new Promise(r=>document.getElementById('g').addEventListener('webglcontextrestored',r,{once:true}));
      x.loseContext(); await new Promise(r=>setTimeout(r,100)); x.restoreContext(); await back; }""")
    p.wait_for_timeout(300)
    assert p.evaluate("[Picture.searching,G3D.info().shadows]") == [False, p.evaluate("Picture.level") < 2]


# ---- P: nothing changes it during play, and a slow visit is lighter next time ----

# The game's own frame loop on a clock of its own: play(name, seconds, each) runs it with gaps of a fast, a capped
# and a slow phone in turn, and everything the picture was in that part ends up in SEEN. One picture in six is drawn.
VISIT = """()=>{
  let now=performance.now()+1e4, i=0, drawn=0; performance.now=()=>now;
  window.requestAnimationFrame=()=>0;
  const draw=G3D.draw, look=G3D.look;
  G3D.draw=(...a)=>{ if(drawn++%6===0) return draw(...a); };
  window.LOOKS=0; G3D.look=(...a)=>{ LOOKS++; return look(...a); };
  window.SEEN={}; window.WAS={};
  window.play=(name,seconds,each=()=>{})=>{
    const seen=new Set(SEEN[name]), was=WAS[name]??={seconds:0,modes:{},foes:{},areas:{}};
    for(const end=now+seconds*1000;now<end;i++) {
      // Four seconds of each kind of phone, then four with all of them mixed.
      const gaps=[16,33,100], k=Math.floor(now/4000)%4, gap=gaps[k<3?k:i%3];
      now+=gap; was.seconds+=gap/1000;
      player.h.hp=player.h.hpMax??player.h.hp; each(); frame(now);
      was.modes[mode]=1; was.areas[Land.here(game)]=1; for(const f of game.foes) if(f.awake) was.foes[f.kind]=(was.foes[f.kind]||0)+1;
      const l=G3D.info(); seen.add(JSON.stringify([Picture.level,l.pr,l.shadows,l.tier]));
    }
    SEEN[name]=[...seen];
  };
  window.stand=(x,z)=>Object.assign(player.h,{x,z});
  window.fire=(area,x,z)=>Land.fires(player.g,{x:mid(x),z:mid(z)}).find(f=>f[2]===area);
}"""


def test_p7_ten_minutes_of_play_leave_the_picture_alone(phone):
    p = phone(kept=json.dumps({"v": VERSION, "n": 0}))
    first = found(p)
    start(p)
    p.evaluate(VISIT)
    p.evaluate("""()=>{
      const maa=sim.places.maa, calm=()=>{ maa.foes.length=maa.shots.length=0; };
      const wolf=()=>{ if(!maa.foes.some(f=>f.kind==='susi' && f.hp>0)) maa.foes.push(Object.assign(newFoe('susi',player.h.x+3,player.h.z),{awake:true})); };
      const [vx,vz]=fire('kyla',8,7), [wx,wz]=fire('metsa',20,-10), martta=SPOTS.find(s=>s.id==='martta');
      stand(mid(vx),mid(vz)+1.5); play('village',90,calm);
      stand(martta.x*CELL,martta.z*CELL+1.6); play('village',4,calm);
      startTalk('martta'); play('talk',90,calm);
      $('talk').hidden=true; mode='play'; talkTo=null;
      stand(mid(wx),mid(wz)+1.5); play('wolf',150,wolf);
      // A hero the elk fells wakes by a fire, and goes back.
      const back=()=>{ if(!player.g.down && Math.hypot(player.h.x-mid(8),player.h.z-mid(-65))>12) stand(mid(8),mid(-65)); };
      calm(); play('elk',150,back);
      // The world may take its next step only a picture later (16 ms), and till then it shows the old place.
      stand(mid(wx),mid(wz)+1.5); play('elk',.2,calm); play('trip',30,calm);
      // The trip as online.js plays it: leave, wait for the world, arrive, and the village opens.
      let waiting=true; WorldLink.age=()=>0; Object.defineProperty(WorldLink,'waiting',{configurable:true,get:()=>waiting});
      const h=()=>game.heroes[0], unsafe=()=>h().path.danger || Satchel.danger(h()) || warningActive();
      for(let n=0;n<400 && unsafe();n++) play('trip',.02,calm);
      Arrival.leave(); play('trip',.2,calm);
      WorldLink.choose('travel:'+fire('kyla',8,7).slice(2).join('/'));
      // This synchronous world calls every answer a change of place, which would end the opening at once.
      Arrival.cancel=()=>{}; Arrival.arrived(); waiting=false; window.OPENED=0;
      play('trip',90,()=>{ calm(); OPENED+=Arrival.opening; });
    }""")
    seen, was = p.evaluate("[SEEN,WAS]")
    # Each part was what it says.
    assert sum(part["seconds"] for part in was.values()) >= 600, was
    assert list(was["talk"]["modes"]) == ["talk"], was["talk"]
    assert was["wolf"]["foes"].get("susi", 0) > 1000 and was["elk"]["foes"].get("hirvi", 0) > 1000, was["elk"]
    assert list(was["trip"]["areas"]) == ["metsa", "kyla"] and p.evaluate("OPENED") > 1, was["trip"]
    # One picture through all of it, the one from the menu, though a good part of the play was slow.
    menu = json.dumps([first[0], *first[2:]]).replace(" ", "")
    assert seen == {part: [menu] for part in ("village", "talk", "wolf", "elk", "trip")}, seen
    assert p.evaluate("LOOKS") == 0
    slow, windows = p.evaluate("Picture.slow")
    assert windows > 500 and slow > windows / 5, (slow, windows)


PLAY = "([fast,slow])=>{ let t=1e6; const go=(n,gap)=>{ for(const end=t+n*1000;t<end;t+=gap) Picture.played(t,true); }; window.HOLD=true; go(fast,20); go(slow,50); }"


@pytest.mark.parametrize("first,fast,slow,after", [
    (0, 30, 20, 1),  # often slow: one step
    (1, 0, 60, 2),   # always slow: still one step
    (3, 0, 60, 3),   # nothing lighter
    (0, 60, 5, 0),   # now and then
    (0, 0, 6, 0),    # too short a visit to tell
])
def test_p8_a_slow_visit_is_one_step_lighter_next_time_and_only_one(phone, first, fast, slow, after):
    p = phone(kept=json.dumps({"v": VERSION, "n": first}))
    found(p)
    start(p)
    p.evaluate(OWN)
    p.evaluate(PLAY, [fast, slow])
    for _ in range(3):
        p.evaluate(HIDE, True)
        p.evaluate(HIDE, False)
    p.evaluate("dispatchEvent(new Event('pagehide'))")
    assert kept(p) == {"v": VERSION, "n": after}
    assert p.evaluate("Picture.level") == first
    p.reload()
    assert found(p)[0] == after


def test_p8_a_phone_too_slow_to_measure_is_lighter_after_one_slow_visit(phone):
    p = phone((1e6,) * 4)
    assert found(p)[:2] == [2, False]
    start(p)
    p.evaluate(OWN)
    p.evaluate(PLAY, [0, 60])
    p.evaluate(HIDE, True)
    assert kept(p) == {"v": VERSION, "n": 3}


def test_p8_a_phone_that_shows_thirty_pictures_a_second_by_choice_is_not_slow(phone):
    # A battery saver leaves out every other picture. The drawing itself is fast, so nothing is taken away.
    p = phone(before="""const every=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=f=>every(()=>every(f));""")
    assert found(p) == [0, True, 1, True, 0]
    start(p)
    p.evaluate(OWN)
    p.evaluate("()=>{ window.HOLD=true; let t=1e6; for(let i=0;i<1800;i++) Picture.played(t+=1000/30,true); }")
    assert p.evaluate("Picture.slow[0]") == 0 and p.evaluate("Picture.slow[1]") >= 50
    p.evaluate(HIDE, True)
    assert kept(p) == {"v": VERSION, "n": 0}


def test_p8_a_tab_that_was_not_allowed_to_play_says_nothing(phone):
    p = phone(kept=json.dumps({"v": VERSION, "n": 0}))
    found(p)
    start(p)
    p.evaluate(OWN)
    p.evaluate("window.OWNER=false")
    p.evaluate(PLAY, [0, 60])
    p.evaluate(HIDE, True)
    assert kept(p) == {"v": VERSION, "n": 0}


def test_p9_the_level_is_no_part_of_the_save(phone):
    p = phone(kept=json.dumps({"v": VERSION, "n": 1}))
    found(p)
    own = p.evaluate("head=>Object.keys(localStorage).filter(k=>k.startsWith(head))", KEY)
    assert own and not any("kuva" in k for k in own) and not KEPT.startswith(KEY)


# ---- T: soft shadows and low spruces ----

@pytest.fixture
def wood(site, context):
    p = open_game(site, context, save(q=5, open=True), {"width": 360, "height": 740})
    start(p)
    p.wait_for_function("game.area === 'maa'")
    p.evaluate(SCENE56)
    yield p
    assert p.errors == []


FLOORS = """window.floors=()=>{ const a=[]; root56.traverse(o=>{ if(o.userData.soft) a.push(o); }); return a; };"""


def test_t1_the_ground_is_darker_round_trees_only_where_no_shadow_is_drawn(wood):
    p = wood
    got = p.evaluate("""()=>{ %s view(8,-26); const out=[];
      for(const n of [0,1,2,3]) { G3D.look(n); view(8,-26);
        const f=floors(); out.push([G3D.info().shadows,f.length,f.every(o=>o.geometry.attributes.color.array===(G3D.info().shadows?o.userData.plain:o.userData.soft))]); }
      const at=new Map(), wrong=[]; let trees=0,open=0,paths=0;
      for(const o of floors()) { const P=o.geometry.attributes.position; for(let i=0;i<(Land.size*3+1)**2;i++) { // the shore's own corners come after these
        const x=P.getX(i)+o.position.x,z=P.getZ(i)+o.position.z,a=o.userData.plain[i*3+1],b=o.userData.soft[i*3+1],k=x.toFixed(2)+','+z.toFixed(2);
        const c=[0,1,2].map(j=>o.userData.soft[i*3+j]);
        // Two blocks share the corners along their seam.
        if(at.has(k) && at.get(k).some((v,j)=>Math.abs(v-c[j])>.02)) wrong.push(['seam',k]); at.set(k,c);
        if(b>a+1e-6 || b<a*.5) wrong.push(['amount',k,a,b]);
        const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),near=[-1,0,1].flatMap(i=>[-1,0,1].map(j=>Land.tile(cx+i,cz+j)));
        if(Land.region(cx,cz)!=='metsa' && Land.region(cx,cz)!=='korpi') continue;
        if(near.every(l=>l==='#')) { trees++; if(b>a*.7) wrong.push(['light wood',k,b/a]); }
        if(near.every(l=>l==='.')) { open++; if(b<a-1e-6) wrong.push(['dark snow',k]); }
        if(near.every(l=>l===',')) { paths++; if(b<a-1e-6) wrong.push(['dark path',k]); }
      } }
      return {out,trees,open,paths,wrong:wrong.slice(0,9)}; }""" % FLOORS)
    assert [o[0] for o in got["out"]] == [True, True, False, False] and all(o[1] and o[2] for o in got["out"]), got
    assert got["trees"] > 50 and got["open"] > 50 and not got["wrong"], got


def test_t1_the_shore_of_a_pond_has_a_colour_in_every_corner(wood):
    # The shore draws corners of its own after the ground's. Sideways the pond by the village was black.
    got = wood.evaluate("""()=>{ %s let ponds=0; const wrong=[];
      for(const [x,z] of [[17,-3],[8,-20],[8,-35],[8,-56]]) for(const n of [0,3]) { view(x,z); G3D.look(n); view(x,z);
        for(const o of floors()) { const g=o.geometry, c=g.attributes.color, all=g.attributes.position.count, {plain,soft}=o.userData, same=g.userData.same||[];
          if(plain.length!==all*3 || soft.length!==all*3 || c.array.length!==all*3) { wrong.push([x,z,n,'length',all,c.array.length/3]); continue; }
          ponds+=same.length;
          for(let i=0;i<all;i++) if(c.array[i*3]+c.array[i*3+1]+c.array[i*3+2]<.05) { wrong.push([x,z,n,'black',i]); break; }
          for(const [i,j] of same) for(const a of [plain,soft]) if(a[i*3]!==a[j*3]) { wrong.push([x,z,n,'corner',i]); break; } } }
      return [ponds,wrong.slice(0,9)]; }""" % FLOORS)
    assert got[0] > 20 and not got[1], got


def test_t1_a_path_stands_out_as_well_at_the_lightest_level(wood):
    wood.evaluate("game.heroes[0].path.danger=false; G3D.look(3)")
    # v62 has 1.84 here at this level, with no shadow at all.
    snow.path_stands_out(wood, 1.8)


def test_t1_going_back_to_drawn_shadows_brings_back_what_casts_them(wood):
    # A busy computer starts the game at a lighter level, so ask for the drawn shadows.
    got = wood.evaluate("""()=>{ const began=G3D.info().shadows; G3D.look(0); view(8,-26);
      const count=()=>{ let on=0; root56.traverse(o=>{ if(o.userData.band && o.visible) on++; }); return on; };
      const first=count(); G3D.look(3); view(8,-26); const light=count(); G3D.look(0); view(8,-26); return [first,light,count(),began]; }""")
    print("began with shadows:", got[3])
    assert got[0] == got[2] > got[1], got


def test_t2_the_low_trees_before_the_elk_stand_in_the_middle_and_differ(wood):
    got = wood.evaluate("""()=>{ const all=new Map(); for(const [x,z] of [[8,7],[8,-56],[20,-60]]) { view(x,z); stand(all); }
      const kinds=new Map(); for(const s of all.values()) { const g=s.g; g.boundingBox||g.computeBoundingBox();
        const e=s.e,wide=Math.hypot(e[0],e[2]),tall=e[5];
        if(!kinds.has(s.n)) kinds.set(s.n,[]);
        kinds.get(s.n).push({x:e[12]-(s.cx+.5)*CELL,z:e[14]-(s.cz+.5)*CELL,top:g.boundingBox.max.y*tall,wide,tris:g.attributes.position.count/3,
          turn:Math.atan2(e[8],e[0]).toFixed(2),region:Land.region(s.cx,s.cz)}); }
      return [...kinds.values()].filter(k=>k.length>20 && k.every(o=>o.region==='korpi' && Math.hypot(o.x,o.z)<.01)).map(k=>({n:k.length,tris:k[0].tris,
        turns:new Set(k.map(o=>o.turn)).size,tops:[Math.min(...k.map(o=>o.top)),Math.max(...k.map(o=>o.top))],wide:[Math.min(...k.map(o=>o.wide)),Math.max(...k.map(o=>o.wide))]})); }""")
    # The red pines of v66 (#1026) have more to draw than the spruces before them, 178 triangles.
    low = [k for k in got if k["tops"][1] < 2.6 and k["tris"] < 260]
    assert low, got
    for k in low:
        assert k["turns"] > 20, k
        assert .75 <= k["wide"][0] < k["wide"][1] <= 1.2 and k["tops"][1] - k["tops"][0] > .1, got


def test_t4_the_smoke_camp_has_logs_and_stones_under_its_flame(wood):
    # It was an orange cone with four balls over it, floating in the snow.
    got = wood.evaluate("""()=>{ view(20,-9); const out=[];
      root56.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh && o.position.x===mid(23) && o.position.z===mid(-10)) {
        const p=o.geometry.attributes.position; let low=0,wide=0,top=0;
        for(let i=0;i<p.count;i++) { const r=Math.hypot(p.getX(i),p.getZ(i)); if(p.getY(i)<.45 && r>.7) { low++; wide=Math.max(wide,r); } top=Math.max(top,p.getY(i)); }
        out.push([low,wide,top]); } });
      return out; }""")
    assert len(got) == 1, got
    low, wide, top = got[0]
    assert low > 100 and .8 < wide < 1.6 and top > 4.5, got


# ---- I: Ilpo's talk ----

@SIZES
def test_i1_both_faces_are_seen_from_wherever_the_talk_with_ilpo_starts(site, context, width, height):
    p = open_game(site, context, save(q=4), {"width": width, "height": height})
    start(p)
    p.evaluate(SETUP55)
    p.evaluate(STAGE58)
    got = p.evaluate("""()=>{ const s=SPOTS.find(o=>o.id==='ilpo'), out=[];
      for(let k=0;k<16;k++) for(const d of [.95,1.3,1.9,2.5]) for(const wait of [6,0]) {
        const x=s.x*CELL+d*Math.sin(k*Math.PI/8), z=s.z*CELL+d*Math.cos(k*Math.PI/8);
        put(x,z,{save:{sword:true,fire:true,open:true},step:7});
        if(!fits(game,x,z,HERO.r)) continue;
        if(wait) run(wait);
        startTalk('ilpo'); run(20);
        const c=Stage.cast; if(!c?.actor) { out.push([k,d,wait,null]); continue; }
        const [h,f]=[hero58,c.actor].map(spot58), high=h.foot[1]-h.top[1];
        out.push([k,d,wait,Math.abs(h.foot[0]-f.foot[0])/high]);
      }
      return out; }""")
    assert len(got) >= 60 and all(o[3] is not None and o[3] >= .8 for o in got), [o for o in got if not o[3] or o[3] < .8]
    assert p.errors == []
