"""The lamp, the rune stone, helpers, passages and talking (#1006, acceptance B9, C6, D1-D4, E2, E4, E8, F3)."""
import pytest

from test_unohdetut_v69_notices import SIZES, hero  # noqa: F401  (hero is a fixture)
from test_unohdetut_v69 import page  # noqa: F401  (page is a fixture)
from test_unohdetut_v69_solid import world

pytestmark = pytest.mark.games("unohdetut")

# The scene the game draws, reached through one figure made anew.
SCENE = r"""
  const stage=()=>{ const make=AiPelitAsut3d.figure; let one;
    AiPelitAsut3d.figure=(...a)=>one??=make(...a); G3D.dress(null); G3D.draw(game,1/30,performance.now());
    AiPelitAsut3d.figure=make; let s=one; while(s.parent) s=s.parent; return s; };
  const all=(root,pick)=>{ const out=[]; root.traverse(o=>{ if(pick(o)) out.push(o); }); return out; };
  const put=(area,x,z)=>{ const o=Land.point({area,x:x*CELL,z:z*CELL}); Object.assign(player.h,{x:o.x,z:o.z}); return true; };
  const draw=(n=1)=>{ for(let i=0;i<n;i++) G3D.draw(game,1/30,performance.now()+i*33); };
"""


def test_c6_a_shot_borrows_the_lamp_and_gives_it_back(hero):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    got = p.evaluate("()=>{" + SCENE + r"""
      const scene=stage(), lamp=all(scene,o=>o.isPointLight)[0], [x,z]=cellsOf('kyla','F')[0];
      sim.change(player,()=>put('kyla',x+.5,z+1.6)); run(.2); draw(20);
      const look=()=>({x:lamp.position.x,z:lamp.position.z,far:lamp.distance,on:lamp.intensity});
      const before=look(), h=game.heroes[0];
      game.shots=[{x:h.x+3,z:h.z,dx:1,dz:0,v:9,t:1,type:0,mine:true,dmg:1}]; draw(); const shot=look();
      game.shots=[]; draw(); const after=look();
      const f=Land.point({area:'kyla',x:mid(x),z:mid(z)});
      return {before,shot,after,fire:[f.x,f.z],at:h.x+3};
    }""")
    assert got["before"]["far"] == got["after"]["far"] == 8 and got["shot"]["far"] == 13, got
    for name in ("before", "after"):
        assert got[name]["on"] > 0, got
        assert [got[name]["x"], got[name]["z"]] == pytest.approx(got["fire"], abs=.6), got
    assert got["shot"]["x"] == pytest.approx(got["at"]) and got["shot"]["on"] > got["after"]["on"], got


RUNE = SCENE + r"""
  const spot=Chapters.get(1).spots.find(s=>s.id==='kivi');
  sim.change(player,()=>put(spot.area,spot.x,spot.z+1.6)); run(.2);
  const scene=stage(); draw(3);
  const rune=()=>all(scene,o=>o.userData.lit!==undefined)[0];
  const look=()=>{ const o=rune(),c=o.material.color; return {lit:o.userData.lit,glow:o.userData.glow,warm:c.r-c.b} };
"""


def test_d1_d2_d3_the_rune_is_dull_until_this_hero_has_the_word(hero):  # noqa: F811
    p = hero(q=5, fire=False)
    got = p.evaluate("()=>{" + RUNE + r"""
      // A friend beside this hero knows the word already: that is the friend's own stone.
      const friend=sim.join('friend',pack(newGame()),'Testi B','haalari',21);
      sim.change(friend,()=>{friend.g.fire=true;friend.h.x=player.h.x;friend.h.z=player.h.z;return true;}); run(.3); draw(3);
      const dull=look();
      sim.change(player,()=>{player.g.fire=true;return true;}); run(.1); draw(2); const start=look();
      draw(60); const lit=look();
      // Another hero on the same phone who has not learned it.
      sim.change(player,()=>{player.g.fire=false;return true;}); run(.1); draw(3); const other=look();
      return {dull,start,lit,other,friend:friend.g.fire};
    }""")
    assert not got["dull"]["lit"] and got["dull"]["glow"] == 0 and got["friend"], got
    assert got["start"]["lit"] and 0 < got["start"]["glow"] < 1, got
    assert got["lit"]["glow"] == 1 and got["lit"]["warm"] > got["dull"]["warm"] + .3, got
    assert not got["other"]["lit"] and got["other"]["warm"] == pytest.approx(got["dull"]["warm"]), got


def test_d1_the_rune_is_lit_at_once_after_opening_the_game_again(hero):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    got = p.evaluate("()=>{" + RUNE + "return look(); }")
    assert got["lit"] and got["glow"] == 1, got


@pytest.mark.parametrize("width,height", SIZES)
def test_d4_the_rune_is_in_sight_when_it_can_be_read(hero, width, height):  # noqa: F811
    p = hero(width, height, q=5, fire=False)
    got = p.evaluate("()=>{" + RUNE + r"""
      const out=[], free=[];
      const o=rune(), at=o.getWorldPosition(o.position.clone());
      for(let i=0;i<12;i++) for(const far of [1.2,1.8,2.4]) {
        const a=i*Math.PI/6, x=spot.x*CELL+Math.cos(a)*far, z=spot.z*CELL+Math.sin(a)*far;
        const w=Land.point({area:spot.area,x,z});
        if(!fits(player.g,w.x,w.z,HERO.r)) continue;
        sim.change(player,()=>put(spot.area,x/CELL,z/CELL)); run(6); draw(40);
        if(spotNear(game,game.heroes[0])?.id!=='kivi') continue;
        const q=G3D.project(at.x,at.y,at.z), X=q.x??q[0], Y=q.y??q[1], h=G3D.project(game.heroes[0].x,1,game.heroes[0].z);
        const under=document.elementFromPoint(X,Y);
        const covered=under && under.id!=='c' && under.tagName!=='CANVAS' ||
          buttons().some(b=>Math.hypot(b.x-X,b.y-Y)<b.r) || X<8 || X>W-8 || Y<8 || Y>H-8;
        out.push(1); if(covered) free.push([i,far,X,Y,under?.id]);
      }
      return {tried:out.length,covered:free};
    }""")
    assert got["tried"] >= 6 and got["covered"] == [], got


def test_e2_every_villager_can_be_talked_to_from_every_side(page):  # noqa: F811
    out = world(page, r"""
      const bad=[]; let tried=0;
      for(const o of people) {
        const g={...seeing(o),met:[],heroes:[{x:o.x,z:o.z}]}, base=spotNear(g,o);
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4, h={x:o.x+Math.cos(a)*(o.r+.02),z:o.z+Math.sin(a)*(o.r+.02)};
          if(!fits(g,h.x,h.z,HERO.r)) continue;
          tried++; g.heroes=[h];
          if(base?.id===o.id && spotNear(g,h)?.id!==o.id) bad.push([o.id,i,spotNear(g,h)?.id]);
        }
      }
      return {bad,tried};
    """)
    assert out["bad"] == [] and out["tried"] >= 30, out


# Every way the story places its helpers: each area of each chapter at each step.
HELPERS = r"""
  const seen=new Set(), cases=[];
  for(let n=2;n<=13;n++) {
    const c=Chapters.get(n), last=c.last??c.steps?.length??0;
    for(const past of [false,true]) for(let q=0;q<=(past?0:last);q++) {
      const g={...newGame(),area:'maa',chapter:past?13:n,q:past?999:q,through:13,open:true,sword:true,fire:true,first:true,sampo:true,solid:true,client:7};
      g.heroes[0].path.chapter=13;
      for(const id of Object.keys(c.areas).map(a=>n+':'+a)) {
        let list=[]; try { list=helpersIn(g,id); } catch(e) { cases.push({error:String(e),n,q,id}); }
        const key=id+JSON.stringify(list); if(!list.length || seen.has(key)) continue;
        seen.add(key); cases.push({n,q,id,list,g});
      }
    }
  }
"""


def test_e4_e8_helpers_block_no_passage_and_two_on_one_spot_let_go(page):  # noqa: F811
    out = world(page, HELPERS + r"""
      const errors=cases.filter(c=>c.error), bad=[], stuck=[];
      const S=.25, R=28;
      const spots=[...fires.map(o=>({...o,g:views({area:o.area}),n:0})),...people.map(o=>({...o,g:seeing(o),n:0})),
        ...cases.filter(c=>c.list).flatMap(c=>c.list.map(o=>({...o,r:BODY,id:c.id,n:c.n,q:c.q,g:c.g,area:'maa'})))];
      const done=new Set();
      for(const o of spots) {
        const key=[o.area,o.x.toFixed(2),o.z.toFixed(2)].join(); if(done.has(key)) continue; done.add(key);
        const rounds=roundsNear(o.g,o.x,o.z,R*S), free=new Map();
        for(let i=-R;i<=R;i++) for(let j=-R;j<=R;j++) if(fits(o.g,o.x+i*S,o.z+j*S,HERO.r)) free.set(i*100+j,0);
        const flood=ok=>{ const mark=new Map(); let n=0;
          for(const k of free.keys()) if(!mark.has(k) && ok(k)) { n++; const q=[k]; mark.set(k,n);
            while(q.length) { const a=q.pop(); for(const b of [a+1,a-1,a+100,a-100]) if(free.has(b) && !mark.has(b) && ok(b)) { mark.set(b,n); q.push(b); } } }
          return mark; };
        const clear=k=>{ const i=Math.round(k/100), j=k-i*100; return rounds.every(r=>Math.hypot(o.x+i*S-r.x,o.z+j*S-r.z)>=r.r); };
        const a=flood(()=>true), b=flood(clear), size=new Map();
        for(const v of b.values()) size.set(v,(size.get(v)||0)+1);
        // Ground that was one piece stays one piece, but for crumbs between a circle and a wall.
        const to=new Map();
        for(const [k,v] of b) if(size.get(v)>12) { const was=a.get(k); if(to.has(was) && to.get(was)!==v) { bad.push([o.id,o.n,o.q,+o.x.toFixed(1),+o.z.toFixed(1)]); break; } to.set(was,v); }
        // Starting on the very spot, or where two circles lie on each other, some way leads out.
        let out=false;
        for(let i=0;i<8;i++) { const me={x:o.x,z:o.z}; o.g.heroes=[me];
          for(let k=0;k<40;k++) heroWalk(o.g,me,Math.cos(i*Math.PI/4)/12,Math.sin(i*Math.PI/4)/12,HERO.r);
          out||=Math.hypot(me.x-o.x,me.z-o.z)>o.r; }
        if(!out && fits(o.g,o.x,o.z,HERO.r)) stuck.push([o.id,o.n,o.q]);
      }
      return {errors,bad,stuck,cases:cases.length,places:done.size};
    """)
    assert out["errors"] == [] and out["bad"] == [] and out["stuck"] == [], out
    assert out["cases"] >= 30 and out["places"] > 50, out


@pytest.mark.parametrize("chapter", range(2, 14))
def test_e4_a_helper_stands_where_the_ground_gives_way(hero, chapter):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    got = p.evaluate("async ch=>{" + SCENE + "for(let n=2;n<=13;n++) await Chapters.load(n);" + HELPERS + r"""
      const scene=stage(), missing=[]; let tried=0;
      const people=()=>all(scene,o=>o.userData.joints && !o.userData.outline).filter(o=>{ for(let p=o;p;p=p.parent) if(!p.visible) return false; return true; })
        .map(o=>o.getWorldPosition(o.position.clone()));
      const done=new Set();
      for(const c of cases) if(c.n===ch && c.list) for(const o of c.list) {
        const key=[o.x.toFixed(2),o.z.toFixed(2)].join(); if(done.has(key)) continue; done.add(key);
        const g=c.g; Object.assign(g.heroes[0],{x:o.x+1,z:o.z+1}); game=g; g.foes=[]; g.shots=[]; g.others=[];
        if(Land.here(g)!==c.id) { Object.assign(g.heroes[0],{x:o.x,z:o.z+.1}); }
        tried++;
        // Neighbouring ground is built a piece a frame.
        for(let i=0;i<6;i++) G3D.draw(g,1/30,performance.now()+i*33);
        const d=Math.min(...people().filter(p=>Math.hypot(p.x-g.heroes[0].x,p.z-g.heroes[0].z)>1e-6).map(p=>Math.hypot(p.x-o.x,p.z-o.z)));
        if(!(d<.35)) missing.push([c.n,c.q,c.id,+o.x.toFixed(2),+o.z.toFixed(2),+d.toFixed(2)]);
      }
      return {missing,tried};
    }""", chapter)
    assert got["tried"] > 0 and got["missing"] == [], got


def test_f3_the_ground_is_the_same_after_coming_back(hero):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    got = p.evaluate("()=>{" + SCENE + r"""
      const scene=stage();
      const near=(area,x,z)=>{ sim.change(player,()=>put(area,x,z)); run(.1); draw(30); };
      const h=()=>game.heroes[0];
      const still=()=>{ const o=Land.point({area:'korpi',x:9.5*CELL,z:20*CELL}), out=[];
        scene.traverse(m=>{ if(!m.isInstancedMesh || !m.instanceMatrix) return; const e=m.instanceMatrix.array;
          for(let i=0;i<m.count;i++) { const x=e[i*16+12],z=e[i*16+14]; // The soft shadows under whoever happens to be about come and go.
            if(Math.abs(e[i*16+13]-.035)>1e-4 && Math.hypot(x-o.x,z-o.z)<14) out.push([...e.slice(i*16,i*16+16)].map(v=>v.toFixed(3)).join()); } });
        return out.sort(); };
      near('korpi',9.5,20); const a=still();
      near('kyla',10,10); near('8:kota' in AREAS?'8:kota':Object.keys(Chapters.get(1).areas||AREAS)[0],8,8); const away=still().length;
      near('korpi',9.5,20); const b=still();
      return {a:a.length,away,lost:a.filter(x=>!b.includes(x)),more:b.filter(x=>!a.includes(x)),same:JSON.stringify(a)===JSON.stringify(b),b:b.length};
    }""")
    assert got["a"] > 5 and got["same"], got  # Fewer broad shadows since v62: none crosses a path.


def test_b9_after_a_talk_the_button_is_for_hitting_until_there_is_more_to_say(hero):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    p.evaluate("()=>{" + SCENE + r"""
      const martta=Chapters.get(1).spots.find(s=>s.id==='martta');
      sim.change(player,()=>put(martta.area,martta.x,martta.z+1)); run(.3);
      const word=()=>{ let last=null; const real=cx.fillText; cx.fillText=function(s,...a){ if(s==='Puhu'||s==='Lyö') last=s; return real.call(this,s,...a) }; hud(1/30,true); cx.fillText=real; return last; };
      const tap=()=>{ const b=buttons().find(b=>b.id==='hit'); c.dispatchEvent(new PointerEvent('pointerdown',{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true}));
        c.dispatchEvent(new PointerEvent('pointerup',{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true})); };
      const read=()=>{ for(let i=0;i<30 && mode==='talk';i++) { lineT=-1e9; $('talk').dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); } };
      const out={first:word()}; strikes.length=0; const presses=hitPress; tap(); out.talks=mode; read(); out.closed=mode;
      // One tap too many right after the last line.
      tap(); out.blow=strikes.length+hitPress-presses; 
      window.word=word; window.tap=tap; window.out=out; window.put=put; window.presses=presses; window.martta=martta;
    }""")
    p.evaluate("window.HOLD=false")
    p.wait_for_function("!Stage.quiet")
    p.evaluate("window.HOLD=true")
    got = p.evaluate("""async()=>{
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      // Her side task gets its turn on the same button (#1060). Not now, and the button is for hitting.
      run(.2); out.at=mode; spoken.at-=1500; out.side=word(); tap(); out.asks=mode; await wait(400); $('deal').lastChild.click();
      Stage.settled(); await wait(1050); run(.2); out.after=word(); tap(); out.hits=hitPress-presses; out.still=mode;
      strikes.length=0;
      // Walking away and coming back opens the talk again.
      sim.change(player,()=>put(martta.area,martta.x,martta.z+5)); run(.3);
      sim.change(player,()=>put(martta.area,martta.x,martta.z+1)); run(.3); out.back=word();
      return out;
    }""")
    assert got == {"first": "Puhu", "talks": "talk", "closed": "play", "blow": 0, "at": "play", "side": "Puhu", "asks": "talk",
                   "after": "Lyö", "hits": 1, "still": "play", "back": "Puhu"}


def test_b9_ilpo_gives_the_boat_ride_without_walking_away_first(hero):  # noqa: F811
    p = hero(q=8, fire=True, open=True)
    p.evaluate("()=>Chapters.load(2)")
    p.evaluate("()=>{" + SCENE + r"""
      window.put=put; const ilpo=Chapters.get(1).spots.find(s=>s.id==='ilpo');
      sim.change(player,()=>{ player.g.q=Q.LOPPU; return put(ilpo.area,ilpo.x,ilpo.z+1); }); run(.3);
      window.tap=()=>{ const b=buttons().find(b=>b.id==='hit'); for(const type of ['pointerdown','pointerup'])
        c.dispatchEvent(new PointerEvent(type,{pointerId:4,clientX:b.x,clientY:b.y,bubbles:true})); };
      window.read=()=>{ for(let i=0;i<30 && mode==='talk';i++) { lineT=-1e9; $('talk').dispatchEvent(new PointerEvent('pointerup',{bubbles:true})); } };
      tap(); window.out={first:mode+talkTo}; read();
    }""")
    p.evaluate("window.HOLD=false")
    p.wait_for_function("!Stage.quiet")
    p.evaluate("window.HOLD=true")
    got = p.evaluate("""()=>{
      run(.3); out.story=[game.chapter,game.q,mode]; spoken.at-=1500; hud(1/30,true);
      tap(); out.again=mode+talkTo; return out;
    }""")
    assert got == {"first": "talkilpo", "story": [2, 0, "play"], "again": "talkilpo"}, got
