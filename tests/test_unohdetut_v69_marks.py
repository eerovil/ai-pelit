"""Unohdetut v69 (#1060): whoever and whatever carries a yellow mark answers, and says what it wants."""
import pytest

from test_unohdetut_v69 import delayed_world, open_game, save

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# A hero put anywhere in any chapter, in a world where nobody is about unless a test says so.
TOOLS = r"""async()=>{
  window.HOLD=true; WorldLink.age=()=>0; window.peace=true;
  const fighting=sim.fighting.bind(sim); sim.fighting=p=>!peace && fighting(p);
  const T=await THREE_LIB, make=AiPelitAsut3d.figure; let one;
  AiPelitAsut3d.figure=(...a)=>one??=make(...a); G3D.dress(null); AiPelitAsut3d.figure=make;
  window.beat69=(n=1)=>{ for(let i=0;i<n;i++) { if(peace) game.foes=[]; IlpoScene.frame(1/30); G3D.draw(game,1/30,performance.now()); hud(1/30,true); } };
  beat69(); let scene=one; while(scene.parent) scene=scene.parent; window.scene69=scene; window.figure69=one; window.T69=T;
  window.goto69=async(area,x,z,{chapter,q=0,sword=true}={})=>{
    for(let n=2;n<=Math.max(chapter,Land.chapter(area));n++) await Chapters.load(n);
    if(mode==='talk') { mode='play'; talkTo=null; $('talk').hidden=true; Deal.check(); }
    sim.change(player,()=>{
      const g=player.g, b=player.h.path, outside=Land.outside(area), o=outside?Land.point({area,x:x*CELL,z:z*CELL}):{x:x*CELL,z:z*CELL};
      for(const k of ['mill','sun','field','thread']) delete g[k];
      Object.assign(g,{chapter,q,sword,fire:true,open:true,through:13,sampo:true,...(chapter>4?{first:1,seen:1}:{first:0,seen:0}),...(chapter>=9?{mill:1}:{}),...(chapter>=13?{sun:1}:{})});
      delete b.branches; delete b.witnesses;
      if(chapter===9) { b.branches={9:q>1?[7,7,7,0,0]:[0,0,0,0,0]}; if(q===5) b.witnesses=7; }
      if(chapter>9) Object.assign(b,{branches:{9:[7,7,7,0,0]},witnesses:7});
      if(b.quests.length<300) b.quests=[...b.quests,...Array(300-b.quests.length).fill(0)];
      if(g.area!==(outside?'maa':area)) enter(g,outside?'maa':area,o);
      Object.assign(player.h,{x:o.x,z:o.z}); return true; });
    walk69(0,0);
  };
  // A step aside and the world's answer to it.
  window.walk69=(dx,dz)=>{ player.h.x+=dx; player.h.z+=dz; player.h.hp=player.h.maxHp; WorldLink.tick({},.01); beat69(12); };
  window.press69=()=>{ const b=buttons().find(b=>b.id==='hit'); for(const t of ['pointerdown','pointerup']) c.dispatchEvent(new PointerEvent(t,{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true})); };
  window.pass69=ms=>{ const n=performance.now.bind(performance); window.shift69=(window.shift69||0)+ms; performance.now=()=>n()+ms; };
  window.said69=()=>[$('who').textContent,$('words').textContent,[...$('deal').children].map(b=>b.textContent)];
  window.choose69=text=>{ pass69(400); const b=[...$('deal').children].find(b=>b.textContent===text); if(!b) throw Error('no '+text+' in '+said69());
    b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); b.click(); };
  window.read69=()=>{ for(let i=0;i<40 && mode==='talk' && $('deal').hidden;i++) { pass69(400); $('talk').dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); } };
  window.job69=i=>{ const e=Saga.tasks(1+Math.floor(i/3))[i%3]; return Saga.job(e,game.heroes[0].path,game.heroes[0].lvl); };
  window.marks69=()=>{ const out=[]; scene69.traverse(o=>{ if(o.geometry?.type==='OctahedronGeometry' && o.material.color.getHex()===0xffd24b) {
    for(let p=o;p;p=p.parent) if(!p.visible) return; out.push([o.position.x,o.position.z]); } }); return out; };
}"""


@pytest.fixture
def hero(site, context):
    def make(width=360, height=740):
        p = open_game(site, context, save(q=8, lvl=19), {"width": width, "height": height})
        p.set_default_timeout(5000)
        p.click("#go")
        p.wait_for_function("mode==='play' && !!window.player")
        p.evaluate(TOOLS)
        return p
    return make


# Two saves of a late chapter, so that every area of it is open and the story has moved on.
WALK = r"""async n=>{
  const log=[], first=Math.max(2,n);
  const last=()=>({chapter:first+(first<13?1:0),q:first<13?0:Chapters.get(13).last-1});
  await Chapters.load(first); if(first<13) await Chapters.load(first+1);
  // The big button at a spot, after the story has had its say.
  const at=async t=>{ await goto69(t.area,t.x,t.z+(t.answer?.95:.5),last()); Stage.settled(); pass69(1100); beat69(12);
    for(let i=0;i<3 && offer && !Deal.facing(game.heroes[0])?.j;i++) { press69(); read69(); if(mode!=='play') { mode='play'; talkTo=null; $('talk').hidden=true; $('card').hidden=true; } Stage.settled(); pass69(1100); beat69(12); } return offer && Deal.facing(game.heroes[0]).label; };
  const marked=t=>{ const o=Land.outside(t.area)?Land.point({...t,x:t.x*CELL,z:t.z*CELL}):{x:t.x*CELL,z:t.z*CELL}; return marks69().some(([x,z])=>Math.hypot(x-o.x,z-o.z)<.1); };
  for(const e of Saga.tasks(n)) {
    const i=e.index, row=[e.giver.name], fail=why=>{ throw Error([e.giver.name,why,offer,mode,JSON.stringify(job69(i)),said69()].join(' | ')); };
    if(await at(e.giver)!=='Puhu') fail('no talk');
    if(!marked(e.giver)) fail('no mark on the giver');
    press69(); if(mode!=='talk') fail('talk did not open');
    if(said69()[0]!==e.giver.name || !said69()[1].startsWith(e.story) || !said69()[1].includes('Palkinto · '+e.reward) || said69()[2].join()!=='Ota tehtävä,Ei nyt') fail('offer');
    choose69('Ei nyt'); if(mode!=='play' || job69(i).q!==0) fail('not now');
    pass69(1100); beat69(12); if(offer?.startsWith('giver')) fail('asks again at once');
    if(await at({...e.giver,z:e.giver.z+4})) {} if(await at(e.giver)!=='Puhu') fail('not offered again');
    press69(); choose69('Ota tehtävä'); if(job69(i).q!==1) fail('not taken');
    while(job69(i).doing) {
      const j=job69(i), t=j.target;
      if(j.hunt) { row.push('hunt'); if(marked(t)) fail('mark on a hunt'); }
      else {
        msgT=0; msg=''; const label=await at(t), said1=msg;
        // A track is followed by being there.
        if(job69(i).q>j.q) { if(e.type!=='tracks') fail('done by itself '+[j.q,label,said1,JSON.stringify(t)]); row.push('walk'); continue; }
        if(!marked(t)) fail('no mark at the step '+t.label);
        if(t.volume) { row.push('noise'); if(offer || said1!==t.label) fail('no word on how: '+said1); }
        else if(t.answer || t.glow) { row.push('skill'); if(offer) fail('button at a skill step'); if(!/Vastaa|Hohde/.test(said1)) fail('no word on what to press: '+said1); }
        else { const word=t.label.split(' ')[0]; row.push(label); if(label!==(word.endsWith(':')?'Kuuntele':word)) fail('step button '+label);
          press69(); if(mode==='talk') { if(said69()[0]+':'!==word) fail('who speaks'); read69(); } if(job69(i).q!==(e.type==='deliver'?3:j.q+1)) fail('step not done'); continue; }
      }
      // What a hunt, a track or a skill does on its own.
      if(job69(i).q===j.q) sim.change(player,()=>{ player.h.path.jobs[i]=[0,j.q+1]; player.h.path.quests[i]=j.q+1; return true; }); walk69(0,0);
      if(j.q===1) { await at({...e.giver,z:e.giver.z+4}); await at(e.giver); if(offer!=='giver'+i) fail('no word on the way'); press69(); if(!said69()[1].startsWith('Vielä tekemättä: ') || said69()[2].length) fail('on the way'); read69(); if(mode!=='play') fail('does not close'); }
    }
    if(await at(e.giver)!=='Puhu') fail('no hand-in');
    if(!marked(e.giver)) fail('no mark at the hand-in');
    const xp=player.h.xp+player.h.lvl*1e6; press69(); const take=said69()[2];
    if(take.length!==(e.choices?.length||1)+1 || !e.choices && !said69()[1].startsWith(e.end)) fail('hand-in');
    if(e.choices) row.push(...take.slice(0,-1));
    choose69(take[0]); if(player.h.path.quests[i]!==4) fail('not handed in');
    if(player.h.xp+player.h.lvl*1e6<=xp) fail('no reward');
    const got=JSON.stringify([player.h.xp,player.h.path.quests]); press69(); press69(); if(JSON.stringify([player.h.xp,player.h.path.quests])!==got) fail('twice');
    log.push(row);
  }
  return log; }"""


@pytest.mark.parametrize("chapter,people", [(1, 2), (2, 3), (3, 3), (4, 3), (5, 3), (6, 3), (7, 3), (8, 1), (10, 2), (11, 2), (12, 2), (13, 2)])
def test_every_giver_and_marked_place_answers(hero, chapter, people):
    p = hero()
    log = p.evaluate(WALK, chapter)
    print(chapter, log)
    assert len(log) == people, log
    assert not p.errors


def test_nobody_in_chapter_nine_is_marked_for_nothing(hero):
    p = hero()
    got = p.evaluate(r"""async()=>{
      await Chapters.load(9); const s=Chapters.get(9), out=[];
      for(const [i,way] of s.paths.entries()) for(let stage=0;stage<=7;stage++) {
        const home=way.targets[0]; await goto69(home.area,home.x,home.z+.5,{chapter:9,q:1});
        sim.change(player,()=>{ player.h.path.branches[9][i]=stage; return true; });
        pass69(1100); walk69(0,6); walk69(0,-6);
        const o=Land.point({...home,x:home.x*CELL,z:home.z*CELL});
        const mark=marks69().some(([x,z])=>Math.hypot(x-o.x,z-o.z)<.1);
        if(offer) press69(); const words=mode==='talk'?said69():null; if(mode==='talk') { talkTo=null; mode='play'; $('talk').hidden=true; Deal.check(); }
        out.push([i,stage,mark,!!words,words?.[1].includes(way.targets[Math.min(6,stage)].label)]);
      }
      const guard=s.paths[4].targets[2]; await goto69(guard.area,guard.x,guard.z+.8,{chapter:9,q:1});
      sim.change(player,()=>{ player.h.path.branches[9][4]=2; return true; }); msg=''; msgT=0; walk69(0,0);
      return {out,guard:msg};
    }""")
    for i, stage, mark, spoke, told in got["out"]:
        assert not mark or spoke, (i, stage)
        assert not 0 < stage < 6 or told, (i, stage)
    assert got["guard"] == "Hiivi taakse pohjoisesta"


FISHER = "goto69('2:saari',7.5,14.1,{chapter:2,q:1})"


@SIZES
def test_a_side_task_by_touch(hero, width, height):
    p = hero(width, height)
    p.evaluate(FISHER)
    assert p.evaluate("offer") == "giver3"
    b = p.evaluate("(()=>{const b=buttons().find(b=>b.id==='hit');return [b.x,b.y]})()")
    p.touchscreen.tap(*b)
    # The second tap of a double tap is no answer.
    p.touchscreen.tap(*b)
    assert p.evaluate("[mode,job69(3).q]") == ["talk", 0]
    p.wait_for_timeout(400)
    p.evaluate("beat69(20)")
    for box in [p.locator("#deal button").nth(i).bounding_box() for i in (0, 1)]:
        assert box["x"] >= 0 and box["x"]+box["width"] <= width and box["y"] > 0 and box["y"]+box["height"] <= height
        assert box["height"] >= 44 and box["width"] >= 100
    foot = p.evaluate("$('speech').getBoundingClientRect().top")
    x, y = p.evaluate("(()=>{const h=game.heroes[0];return G3D.project(h.x,1,h.z)})()")
    assert 0 < y < foot, "the two people stand above the words"
    take = p.locator("#deal button").first.bounding_box()
    at = (take["x"]+take["width"]/2, take["y"]+take["height"]/2)
    p.touchscreen.tap(*at)
    p.touchscreen.tap(*at)
    assert p.evaluate("[mode,job69(3).q]") == ["play", 1], "taken once, and never handed in by the same taps"
    assert not p.errors


def test_the_story_and_the_weapon_come_first(hero):
    p = hero()
    got = p.evaluate(r"""async()=>{
      const out={}, martta=Chapters.get(1).spots.find(s=>s.id==='martta');
      await goto69('kyla',martta.x,martta.z+.5,{chapter:2,q:0}); out.first=offer; press69(); out.talk=talkTo; read69();
      out.after=[mode,talkTo]; beat69(3); out.soon=offer; Stage.settled(); pass69(1100); beat69(12); out.then=offer;
      press69(); out.side=said69()[0]; choose69('Ei nyt');
      await goto69('2:saari',7.5,14.1,{chapter:2,q:1}); Stage.settled(); pass69(1100); beat69(3); out.calm=offer; press69(); out.open=mode;
      // A foe comes close: the talk goes, nothing is taken, and the button is the weapon again.
      peace=false; const h=player.h; sim.place('maa').foes=[Object.assign(newFoe('rapu',h.x+2,h.z),{awake:true,st:'chase'})];
      WorldLink.tick({},.01); beat69(3); out.danger=[mode,talkTo,offer,job69(3).q]; const n=hitPress; press69(); out.blow=hitPress-n;
      return out; }""")
    assert got["first"] == got["talk"] == "martta" and got["after"] == ["play", None] and got["soon"] != "martta"
    assert got["then"] == "giver0" and got["side"] == "Martta"
    assert got["calm"] == "giver3" and got["open"] == "talk"
    assert got["danger"] == ["play", None, None, 0] and got["blow"] == 1


@pytest.mark.parametrize("q", [0, 1, 2, 3])
def test_before_the_sword_the_marked_two_answer_too(hero, q):
    """A new player's first minutes: the story talk first, then the side task, on the same button."""
    p = hero()
    got = p.evaluate(r"""async q=>{ const out=[];
      for(const [who,i] of [['martta',0],['lyyli',1]]) {
        const e=Saga.tasks(1)[i]; let told=false;
        await goto69('kyla',e.giver.x,e.giver.z+.5,{chapter:1,q,sword:false}); Stage.settled(); pass69(1100); beat69(12);
        const o=Land.point({area:'kyla',x:e.giver.x*CELL,z:e.giver.z*CELL}), mark=marks69().some(([x,z])=>Math.hypot(x-o.x,z-o.z)<.1);
        // Hearing one may move the story on, and then there is a second thing to hear.
        for(let n=0;n<3 && offer===who;n++) { press69(); told=mode==='talk' && !Deal.open; read69(); Stage.settled(); pass69(1100); beat69(12); }
        const side=offer, label=Deal.facing(game.heroes[0])?.label; press69(); const words=said69(); choose69('Ota tehtävä');
        out.push([game.sword,mark,told,side,label,words[0],words[2].join(),job69(i).q]); }
      return out; }""", q)
    for i, (name, row) in enumerate(zip(("Martta", "Lyyli"), got)):
        assert row == [False, True, True, f"giver{i}", "Puhu", name, "Ota tehtävä,Ei nyt", 1], got
    assert not p.errors


def test_a_full_bag_waits_and_choices_are_asked_in_the_talk(hero):
    p = hero()
    got = p.evaluate(r"""async()=>{
      const out={}; await goto69('2:saari',7.5,14.1,{chapter:2,q:1});
      sim.change(player,()=>{ player.h.path.jobs={3:[0,3]}; player.h.path.quests[3]=3; Saga.add(player.h.path,{slot:0,kind:1,chapter:2,power:5,rare:0}); return true; });
      player.h.path.offer={slot:0,kind:1,chapter:2,power:5,rare:0}; walk69(0,0); press69(); out.full=said69(); read69(); out.kept=[mode,job69(3).q];
      return out; }""")
    assert "Reppu on täynnä" in got["full"][1] and got["full"][2] == [] and got["kept"] == ["play", 3], got


def test_the_line_drops_and_nothing_is_given(site, context):
    p = open_game(site, context, save(q=8, lvl=19),
                  {"width": 360, "height": 740}, simulate=False)
    delayed_world(p, 80)
    p.click("#go")
    p.wait_for_function("!!window.player")
    got = p.evaluate(r"""async()=>{
      const step=(n=1)=>{ for(let i=0;i<n;i++) { network(); sim.fighting=()=>false; sim.place('maa').foes=[]; if(WorldLink.ready) WorldLink.tick({},1/60); IlpoScene.frame(1/60); G3D.draw(game,1/60,performance.now()); hud(1/60,true); } };
      const press=()=>{ const b=buttons().find(b=>b.id==='hit'); for(const t of ['pointerdown','pointerup']) c.dispatchEvent(new PointerEvent(t,{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true})); };
      const quest=()=>[game.heroes[0].path.jobs?.[3]?.[1]||0, player.h.path.jobs?.[3]?.[1]||0];
      const pick=()=>{ const b=$('deal').firstChild; if(!b) return; b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); b.click(); };
      const out={}; step(60); await Chapters.load(2);
      sim.change(player,()=>{ const b=player.h.path; Object.assign(player.g,{chapter:2,q:1,first:0,seen:0}); if(b.quests.length<300) b.quests=[...b.quests,...Array(300-b.quests.length).fill(0)];
        return true; });
      // The world lets a hero in again at the last fire: walk back from there.
      const back=()=>{ const o=Land.point({area:'2:saari',x:18.75,z:35.2}); player.h.x=o.x; player.h.z=o.z; };
      back();
      step(120); out.offer=offer; press(); step(40); out.open=[mode,player.talk||null,player.paused];
      const before=writes; ws.onclose({code:1006}); step(1); out.dropped=[mode,talkTo,Deal.open,...quest()];
      await new Promise(r=>setTimeout(r)); for(let i=0;i<40 && !WorldLink.ready;i++) { step(30); await new Promise(r=>setTimeout(r,30)); }
      out.back=WorldLink.ready; back(); step(150); out.again=offer; press(); step(40); out.reopen=mode;
      // The tap goes out and the line drops before any answer.
      ws.send=()=>{}; pick(); step(3); out.asked=quest(); ws.onclose({code:1006}); step(1);
      await new Promise(r=>setTimeout(r)); for(let i=0;i<40 && !WorldLink.ready;i++) { step(30); await new Promise(r=>setTimeout(r,30)); }
      back(); step(150); out.lost=[quest(),offer]; press(); step(40); pick(); pick(); press(); step(60); out.taken=quest();
      return out; }""")
    assert got["offer"] == "giver3" and got["open"][:2] == ["talk", None] and got["open"][2], got
    assert got["dropped"] == ["play", None, False, 0, 0] and got["back"] and got["again"] == "giver3" and got["reopen"] == "talk", got
    assert got["asked"] == [0, 0] and got["lost"] == [[0, 0], "giver3"] and got["taken"] == [1, 1], got
