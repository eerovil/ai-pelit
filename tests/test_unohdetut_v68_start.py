"""Unohdetut v67 (#1028): the sword on the first visit, words read on the move, and one village build."""
import pytest

from tests.test_unohdetut_v68 import delayed_world, first_steps, page, open_game, save  # noqa: F401

pytestmark = [pytest.mark.alone, pytest.mark.games('unohdetut')]
SIZES = pytest.mark.parametrize('width,height', [(360, 740), (360, 640), (740, 360)])

# A new hero at the smithy's door, the opening tapped away.
AT_SMITHY = """()=>{
  for(let i=0;i<300 && Stage.opening!=='shown';i++) step();
  Stage.tapped(); step(5);
  Object.assign(player.h,Land.point({area:'kyla',x:5.5*CELL,z:6.5*CELL})); step(40);
  startTalk('paja'); step(30);
  window.news67=[];
  window.roll=(n,inp={})=>{ for(let i=0;i<n;i++) { step(1,inp); const w=msgT>0 && msgKind==='news'?msg:''; if(news67.at(-1)?.w!==w) news67.push({w,n:0,modes:new Set()}); const s=news67.at(-1); s.n++; s.modes.add(mode); } };
  window.readOut=()=>{ while(mode==='talk') { lineT=-1e4; $('talk').dispatchEvent(new PointerEvent('pointerup')); } };
}"""


@SIZES
def test_the_first_visit_gives_the_sword_and_martta_is_read_walking(site, context, width, height):
    p = first_steps(site, context, {'width': width, 'height': height})
    p.evaluate(AT_SMITHY)
    assert p.evaluate("lines.length") == 1 and 'Ahjo on kylmä' in p.inner_text('#words')
    box = p.evaluate("()=>{ const r=$('words').getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom,innerWidth,innerHeight]; }")
    assert box[0] >= 0 and box[1] <= box[4] and box[2] >= 0 and box[3] <= box[5], box
    got = p.evaluate("""()=>{
      const x=game.heroes[0].x, z=game.heroes[0].z; readOut(); roll(60*11,{mz:1,mx:.4});
      return {shown:news67.map(s=>[s.w,s.n/60,[...s.modes].join()]),q:game.q,sword:game.sword,met:game.met,
        moved:Math.hypot(game.heroes[0].x-x,game.heroes[0].z-z)};
    }""")
    print(got)
    assert got['q'] == 4 and got['sword'] and got['met'] == []
    # Lyyli's own line may still be fading when the smithy's talk ends.
    news = [s for s in got['shown'] if s[0] and not s[0].startswith('(Lyyli')]
    assert news[0][0].startswith('Martta: Mikä seppä?') and news[0][1] >= 3.3, got
    assert news[1][0].startswith('Sait miekan!'), got
    # Nothing after the smithy's one line stops the hero.
    assert all(s[2] == 'play' for s in news) and got['moved'] > 5, got
    assert not p.errors


def test_danger_comes_before_martta(site, context):
    p = first_steps(site, context, {'width': 360, 'height': 740})
    p.evaluate(AT_SMITHY)
    got = p.evaluate("""()=>{
      readOut(); roll(60); const before=msg; const life=907; game.foes.push(Object.assign(newFoe('susi',player.h.x+3,player.h.z,1),{life,awake:true})); say('Susi!',1,'pack',[life]); const during=msg; roll(60*12);
      return {before,during,after:news67.map(s=>s.w)};
    }""")
    assert got['before'].startswith('Martta') and got['during'] == 'Susi!', got
    # Whatever danger cut short, the lesson about the sword still comes.
    assert any(w.startswith('Sait miekan!') for w in got['after']), got
    assert not p.errors


def test_the_sword_lesson_stays_up_when_the_fight_begins(site, context):
    p = first_steps(site, context, {'width': 360, 'height': 740})
    p.evaluate(AT_SMITHY)
    got = p.evaluate("""()=>{
      readOut(); for(let i=0;i<600 && !msg.startsWith('Sait');i++) roll(1);
      roll(30); player.h.path.danger=game.heroes[0].path.danger=true;
      const danger=[]; for(let i=0;i<120;i++) { game.heroes[0].path.danger=true; ageMessage(1/60); danger.push(msgT>0 && msg.startsWith('Sait')); }
      game.fx=[['hit',0,0,20,false,{life:1}]]; happened(); ageMessage(1/60);
      return {all:danger.every(Boolean),afterHit:msgT>0};
    }""")
    # The player's own first hit has shown it was understood.
    assert got == {'all': True, 'afterHit': False}
    assert not p.errors


@pytest.mark.parametrize('up', ['Martta', 'Sait'])
def test_the_sword_lesson_comes_along_into_the_forest(site, context, up):
    p = first_steps(site, context, {'width': 360, 'height': 740})
    p.evaluate(AT_SMITHY)
    got = p.evaluate("""up=>{
      readOut(); for(let i=0;i<600 && !(msgT>0 && msg.startsWith(up));i++) roll(1);
      roll(20); const before=[Land.here(game),msg.slice(0,4),msgT>0]; news67.length=0;
      const at=Land.point({area:'metsa',x:9*CELL,z:20*CELL}); Object.assign(player.h,at); Object.assign(game.heroes[0],at);
      sim.place('maa').foes.length=0; roll(60*7);
      return {before,here:Land.here(game),after:news67.filter(s=>s.w).map(s=>[s.w,s.n/60])};
    }""", up)
    print(got)
    assert got['before'] == ['kyla', up[:4], True] and got['here'] == 'metsa', got
    # Martta stays behind with the village; the lesson is read to its end, in one piece.
    lesson = [s for s in got['after'] if s[0].startswith('Sait miekan!')]
    assert len(lesson) == 1 and lesson[0][1] > 4, got
    assert not p.errors


def test_sideways_the_words_read_on_the_move_stay_clear_of_the_buttons(site, context):
    p = first_steps(site, context, {'width': 740, 'height': 360})
    p.evaluate(AT_SMITHY)
    got = p.evaluate("""()=>{
      readOut(); for(let i=0;i<600 && !(msgT>0 && msg.startsWith('Martta'));i++) roll(1);
      const real=cx.fillText, drawn=[];
      cx.fillText=function(s,x,y,...r) { if(msg.includes(s) && s.length>3) { const w=cx.measureText(s).width/2; drawn.push([s,x-w,x+w,y]); } return real.call(this,s,x,y,...r); };
      try { hud(0); } finally { cx.fillText=real; }
      return {drawn,left:Math.min(...buttons().map(b=>b.x-b.r)),bottom:innerHeight};
    }""")
    assert ' '.join(d[0] for d in got['drawn']).startswith('Martta: Mikä seppä?'), got
    assert all(d[2] < got['left'] and d[1] > 150 and d[3] < got['bottom'] - 10 for d in got['drawn']), got
    assert not p.errors


@pytest.mark.parametrize('known', [False, True])
def test_the_village_is_built_once(site, context, known):
    over = save(q=4, rest={'area': 'kyla', 'x': 26, 'z': 28}) if known else None
    p = open_game(site, context, over)
    p.wait_for_function("()=>{ try { return G3D.motion().builds>0; } catch { return false; } }")
    first = p.evaluate("G3D.motion().builds")
    p.click('#go')
    p.wait_for_function("window.player && game.heroes[0].path && mode==='play'")
    p.wait_for_timeout(1500)
    assert first >= 1 and p.evaluate("G3D.motion().builds") == first
    assert not p.errors


def test_a_thumb_already_down_goes_on_when_the_world_answers(site, context):
    p = open_game(site, context, save(q=4, rest=dict(area='kyla', x=26, z=28)), simulate=False)
    delayed_world(p, 200)
    p.click('#go')
    p.wait_for_function('!!window.player')
    # A real finger: the browser itself decides what lies under it.
    cdp = context.new_cdp_session(p)

    def touch(kind, *at):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': 7} for x, y in at]})
    before = p.evaluate("[WorldLink.ready,document.elementFromPoint(90,560).id]")
    touch('touchStart', (90, 560))
    touch('touchMove', (110, 560))
    touch('touchMove', (140, 560))
    got = p.evaluate("""()=>{ const held=!!stick; let i=0; while(!WorldLink.ready && i++<200) network();
      return {held,still:!!stick && stick.x-stick.x0,mode,cover:!$('network').hidden}; }""")
    assert before == [False, 'network'], before
    assert got['held'] and got['still'] >= 20 and got['mode'] == 'play' and not got['cover'], got
    # The same finger goes on steering, and lifting it stops the hero.
    touch('touchMove', (90, 500))
    p.wait_for_function("stick && stick.x===90 && stick.y===500", timeout=5000)
    touch('touchEnd')
    p.wait_for_function("stick===null", timeout=5000)
    assert not p.errors


@pytest.mark.parametrize('who,area,chapter', [('martta', 'kyla', 1), ('salli', '3:niemi', 3)])
def test_a_talk_begun_in_the_middle_of_a_step_does_not_stop_the_picture(site, context, who, area, chapter):
    """The stage walks the drawn hero into place while the real one stands still: no print then."""
    p = open_game(site, context, save(q=4 if chapter == 1 else 8, met=[], lvl=10, rest={'area': 'kyla', 'x': 26, 'z': 28}),
                  size={'width': 360, 'height': 740}, simulate=False)
    delayed_world(p, 0)
    p.click('#go')
    p.wait_for_function('!!window.player')
    got = p.evaluate("""async ([who,area,chapter])=>{
      const step=(n,inp={})=>{ for(let i=0;i<n;i++) { network(); if(WorldLink.ready) WorldLink.tick(inp,1/60);
        IlpoScene.frame(1/60); G3D.draw(game,1/60,performance.now()); hud(1/60,true); } };
      if(chapter>1) { await Promise.all([Chapters.load(2),Chapters.load(3)]); sim.change(player,()=>Object.assign(player.g,{chapter,q:0})); }
      const s=Chapters.get(chapter).spots.find(s=>s.id===who), o=Land.point({area,x:s.x*CELL,z:s.z*CELL});
      Object.assign(player.h,{x:o.x,z:o.z+2}); step(90);
      let talks=0; const modes=new Set();
      const ways=[[0,1],[1,0],[-1,0],[0,-1]].filter(([x,z])=>[4.6,3.6,2.6].every(d=>fits(game,o.x+x*d,o.z+z*d,HERO.r)));
      if(!ways.length) throw Error('no way up to '+who+' '+JSON.stringify([o,game.area,Land.here(game)]));
      for(let k=0;k<24;k++) {
        // Three metres of walking up to the person, stopped at a different part of a step each time.
        // Half of them lift the thumb first, so that the real hero stands quite still.
        const [x,z]=ways[k%ways.length], at={x:o.x+x*4.6,z:o.z+z*4.6};
        spoken={}; Object.assign(player.h,at); step(40); Object.assign(game.heroes[0],at); step(5);
        step(26+k%12,{mx:-x,mz:-z}); if(k>11) step(20);
        if(spotNear(game,game.heroes[0])?.id!==who) continue;
        startTalk(who); modes.add(mode); step(75); talks++;
        $('talk').hidden=true; mode='play'; talkTo=null; WorldLink.finish('x'); step(30);
        const before=G3D.motion().steps; step(40,{mx:x,mz:z});
        if(!(G3D.motion().steps>before)) throw Error('the picture stands still');
      }
      return {talks,modes:[...modes],ways:ways.length};
    }""", [who, area, chapter])
    print(got)
    assert got['talks'] >= 8 and got['modes'] == ['talk'], got
    assert not p.errors
