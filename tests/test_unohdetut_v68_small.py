"""Unohdetut v62 (#1014): the small faults. Talk button, task line, talk start, trip home, melting ice."""
import pytest

from tests.test_unohdetut_v68 import HEDGE64, SETUP55, STAGE58, delayed_world, open_game, page, save, start  # noqa: F401

pytestmark = [pytest.mark.alone, pytest.mark.games('unohdetut')]

SEE = """()=>{
  // What the big button says in one drawn picture.
  window.word=(dt=1/60)=>{ let last=null; const real=cx.fillText;
    cx.fillText=function(s,...a){ if(['Puhu','Lyö'].includes(s)) last=s; return real.call(this,s,...a); };
    try { game.stunReceived=performance.now(); hud(dt,true); } finally { cx.fillText=real; } return last; };
  window.press=()=>{ const b=buttons().find(b=>b.id==='hit'); for(const type of ['pointerdown','pointerup'])
    c.dispatchEvent(new PointerEvent(type,{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true})); };
}"""


@pytest.fixture
def village(page):  # noqa: F811
    start(page)
    # The world calls a place dangerous until the phone has told it what ground is there, and the talk
    # button waits a moment after danger. Held before that, the game stays in that moment (#1017).
    page.wait_for_function("offer === 'lyyli'")
    page.evaluate(SETUP55)
    page.evaluate(STAGE58)
    page.evaluate(SEE)
    return page


@pytest.mark.parametrize('who,step', [('lyyli', 1), ('martta', 2), ('onni', 2), ('ilpo', 7)])
def test_e1_the_talk_button_never_flashes(village, who, step):
    got = village.evaluate("""([id,step])=>{
      const s=SPOTS.find(s=>s.id===id), x=s.x*CELL, z=s.z*CELL, save={sword:true,fire:step>4,open:step>5}, bad=[]; let shown=0,near=0;
      // Straight past at full speed, from beside to far enough not to be offered at all.
      for(let k=0;k<8;k++) for(const off of [0,1,2,2.3,2.5,2.58]) {
        const a=k*Math.PI/4, u=Math.sin(a), v=Math.cos(a);
        put(x+u*-4+v*off,z+v*-4-u*off,{save,step}); const h=game.heroes[0]; word();
        let run=0,reach=0;
        for(let i=0;i<110;i++) { h.x+=u*5/60; h.z+=v*5/60; const w=word();
          const can=Math.hypot(h.x-x,h.z-z)<2.6; if(can) reach++;
          if(w==='Puhu' && spotNear(game,h)?.id===id) { run++; if(!can) bad.push(['late',k,off]); }
          else if(run) { if(run<12) bad.push(['flash',k,off,run]); run=0; shown++; } }
        near+=reach>0;
      }
      // Up to them and standing still: offered at once and kept.
      put(x,z+2.62,{save,step}); const h=game.heroes[0]; word(); let first=-1,gaps=0;
      for(let i=0;i<60;i++) { if(i<10) h.z-=5/60; const w=word()==='Puhu'; if(w && first<0) first=i; if(first>=0 && !w) gaps++; }
      return {bad,shown,near,first,gaps};
    }""", [who, step])
    assert not got['bad'], got
    assert got['shown'] > 20 and got['near'] > got['shown'] and got['first'] in (0, 1) and not got['gaps'], got


def test_e1_the_button_does_what_it_says(village):
    got = village.evaluate("""()=>{
      const s=SPOTS.find(s=>s.id==='martta'), x=s.x*CELL, z=s.z*CELL, save={sword:true}, out={};
      const near=()=>{ put(x,z+1.5,{save,step:2}); spoken={}; word(); return word(); };
      out.near=near(); let n=hitPress; press(); out.talk=[mode,talkTo,hitPress-n];
      $('talk').hidden=true; mode='play'; talkTo=null; near();
      // The hero left between the picture and the tap: neither a blow nor a talk.
      Object.assign(game.heroes[0],{z:z+4}); n=hitPress; press(); out.late=[mode,hitPress-n]; out.after=word();
      // Danger takes it away in the next picture, and it does not blink back.
      near(); game.heroes[0].path.danger=true; out.danger=word(); n=hitPress; press(); out.blow=[mode,hitPress-n];
      game.heroes[0].path.danger=false; strikes.length=0; const back=[]; for(let i=0;i<20;i++) back.push(word());
      out.back=[back[0],back[5],back.at(-1)];
      return out;
    }""")
    assert got == {'near': 'Puhu', 'talk': ['talk', 'martta', 0], 'late': ['play', 0], 'after': 'Lyö',
                   'danger': 'Lyö', 'blow': ['play', 1], 'back': ['Lyö', 'Lyö', 'Puhu']}


def test_e3_the_task_names_only_those_left(village):
    got = village.evaluate("""()=>{
      const line=met=>{ Object.assign(game,{q:Q.KYSY,met,early:false}); const c=Chapters.get(1); return c.caption(game)??c.goals[game.q]; };
      const lines=[[],['martta'],['onni']].map(line);
      Object.assign(game,{q:Q.MIEKKA,met:['martta','onni']}); lines.push(Chapters.get(1).caption(game)??GOAL[game.q]);
      // The new order (#1028) sends whoever has no sword straight to the smithy.
      Object.assign(game,{early:true}); lines.push(Chapters.get(1).caption(game));
      return lines;
    }""")
    assert got == ['Kysy sepästä: Martta ja Onni', 'Kysy sepästä: Onni', 'Kysy sepästä: Martta', 'Hae miekka pajasta',
                   'Käy sepän pajalla']


def test_e3_the_saved_game_line_too(site, context):
    p = open_game(site, context, save(q=2, met=['martta']))
    p.wait_for_selector('#go')
    # Half way through the old order: the sword is waiting at the smithy (#1028).
    assert 'Käy sepän pajalla' in p.inner_text('#note') and 'Martta' not in p.inner_text('#note')
    start(p)
    p.wait_for_timeout(600)
    assert 'Martta ja' not in p.inner_text('body')
    assert not p.errors


@pytest.mark.parametrize('who,step', [('lyyli', 1), ('martta', 0), ('onni', 0), ('ilpo', 7), ('ilpo', 3)])
def test_e4_a_talk_starts_without_walking_through_anyone(village, who, step):
    got = village.evaluate("""([id,step])=>{
      const s=SPOTS.find(s=>s.id===(step===3?'paja':id)), save={sword:step>3,fire:step>4,open:step>5}, bad=[]; let tried=0,apart=9;
      for(let k=0;k<8;k++) { const a=k*Math.PI/4, x=s.x*CELL+1.3*Math.sin(a), z=s.z*CELL+1.3*Math.cos(a);
        put(x,z,{save,step}); if(!fits(game,x,z,HERO.r)) continue;
        run(6); const h=game.heroes[0], was=[h.x,h.z]; startTalk(s.id); if(mode!=='talk') { bad.push(['no talk',k]); continue; }
        tried++; let low=9,sent=0;
        for(let i=0;i<60;i++) {
          if(i===40) { $('talk').hidden=true; mode='play'; talkTo=null; }
          run(1,1/60); const c=Stage.cast; if(!c?.actor || !c.actor.visible) continue;
          const d=Math.hypot(hero58.position.x-c.actor.position.x,hero58.position.z-c.actor.position.z);
          low=Math.min(low,d); if(i===39) apart=Math.min(apart,d);
        }
        if(low<.85) bad.push([k,low]); if(h.x!==was[0] || h.z!==was[1]) bad.push(['moved',k]);
      }
      return {tried,bad,apart};
    }""", [who, step])
    assert got['tried'] >= 4 and not got['bad'], got
    assert got['apart'] >= (1.55 if who == 'ilpo' else 1.3), got


TRIP = """()=>{
  let now=performance.now()+1e4; performance.now=()=>now;
  window.step=(n=1,draw=true)=>{ for(let i=0;i<n;i++) { now+=1000/60; WorldLink.tick({},1/60); if(game.fx.length) happened(); network();
    if(draw) { G3D.draw(game,1/60,now); Arrival.keep(); } hud(1/60,true); } };
  window.still=(n,draw)=>{ for(let i=0;i<n;i++) { for(const a of Object.values(sim.places)) { a.foes.length=0; a.shots.length=0; } step(1,draw); } };
  window.fire=(area,x,z)=>Land.fires(player.g,{x:mid(x),z:mid(z)}).find(f=>f[2]===area);
  window.rest=([x,z])=>{ Object.assign(player.h,{x:mid(x),z:mid(z)+1.5}); still(200,false); };
  window.cover=()=>cx.getImageData(Math.round(W*DPR*.3),Math.round(H*DPR*.55),1,1).data[3];
  window.travel=(area,x,z)=>WorldLink.choose('travel:'+fire(area,x,z).slice(2).join('/'));
  still(60,false); rest(fire('kyla',8,7)); rest(fire('metsa',20,-10)); still(30);
}"""


def travelling(site, context, delay=80):
    p = open_game(site, context, save(q=7), simulate=False)
    delayed_world(p, delay)
    p.click('#go')
    p.wait_for_function('!!window.player')
    p.evaluate(TRIP)
    return p


@pytest.mark.parametrize('delay', [0, 80, 200])
def test_e5_the_village_opens_out_of_the_last_picture(site, context, delay):
    p = travelling(site, context, delay)
    got = p.evaluate("""()=>{
      travel('kyla',8,7); const seen=[]; let at=-1;
      for(let i=0;i<120;i++) { still(1); if(at<0 && Land.here(game)==='kyla') at=i; if(at>=0) seen.push(cover()); else if(cover()>60) throw Error('covered while waiting'); }
      return {at,seen:seen.slice(0,40)};
    }""")
    assert got['at'] >= 0 and got['seen'][0] > 200, got
    assert got['seen'][:24] == sorted(got['seen'][:24], reverse=True) and not any(got['seen'][22:]), got
    assert not p.errors


@pytest.mark.parametrize('cut', [
    "stick={id:1,x0:9,y0:9,x:60,y:9}", "game.heroes[0].hp-=5", "game.down=1",
    "game.foes=[Object.assign(newFoe('susi',game.heroes[0].x+3,game.heroes[0].z),{awake:true,st:'wind',t:.5,t0:.5})]",
    "WorldLink.age=()=>9"])
def test_e5_anything_that_matters_clears_it_at_once(site, context, cut):
    p = travelling(site, context)
    got = p.evaluate("""cut=>{
      travel('kyla',8,7); for(let i=0;i<120 && !Arrival.opening;i++) still(1);
      const before=Arrival.opening && cover(); eval(cut); G3D.draw(game,1/60,performance.now()); hud(1/60,true);
      return [before,Arrival.opening,cover()<60]; // Only the thin edge shade of the trip, as before.
    }""", cut)
    assert got[0] > 100 and got[1:] == [False, True], got


def test_e6_no_trip_no_late_blend(site, context):
    p = travelling(site, context)
    got = p.evaluate("""()=>{
      const out=[], watch=n=>{ let seen=0; for(let i=0;i<n;i++) { still(1); seen+=Arrival.opening || cover()>60; } return seen; };
      // Refused: no such fire has been lit.
      WorldLink.choose('travel:korpi/99/99'); out.push(watch(90),Land.here(game));
      // No answer at all, and then the world speaks again.
      const real=network; network=()=>{}; travel('kyla',8,7); out.push(watch(60)); network=real; watch(5);
      return [...out,Arrival.opening];
    }""")
    assert got[0] == 0 and got[1] == 'metsa' and got[2] == 0, got
    # A yes that comes after such a silence changes the picture without a blend.
    assert got[3] is False, got


def test_e7_the_barrier_sinks_and_never_stands_before_a_hero(village):
    village.evaluate(HEDGE64)
    got = village.evaluate("""()=>{
      const make=hedge64, tall=tall64, out={bad:[]};
      const pass=Land.passes[0], x=(pass.x+1)*CELL, z=mid(pass.z), shut={sword:true,fire:true,open:false}, open={...shut,open:true};
      const melt=from=>{ put(x,z+from,{save:shut,step:Q.RISUT}); put(x,z+from,{save:open,step:Q.HIRVI,fx:[['burn',x,z]],same:true}); };
      // Watched from where it was lit.
      melt(6); let r=make(pass); const other=make(Land.passes[1]), line=[];
      for(let i=0;i<150;i++) { hud(1/60); ElkTrail.show(r,true); ElkTrail.show(other,true); line.push(tall(r)); if(tall(other)) out.bad.push('other pass'); }
      out.steps=new Set(line.filter(v=>v>.25 && v<.98)).size; out.jump=Math.max(...line.map((v,i)=>i?line[i-1]-v:1-v)); out.low=line[145];
      if(line.some((v,i)=>i && v>line[i-1]+1e-9)) out.bad.push('grew');
      // Its ground is built again meanwhile: goes on from the same height.
      const again=make(pass); ElkTrail.show(again,true); if(tall(again)>tall(r)+1e-9) out.bad.push('replayed');
      // Straight in, walking and dodging.
      for(const speed of [5,HERO.dodgeV]) for(const dt of [1/60,1/20]) { melt(4); r=make(pass); const h=game.heroes[0];
        for(let i=0;i<120;i++) { h.z-=speed*dt; hud(dt); ElkTrail.show(r,true); if(Math.abs(h.z-z)<CELL*.6+HERO.r && tall(r)>.25) out.bad.push([speed,dt,h.z-z,tall(r)]); } }
      return out;
    }""")
    assert not got['bad'], got
    assert got['steps'] > 8 and got['jump'] < .12 and got['low'] < .25, got
