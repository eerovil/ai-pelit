"""Unohdetut v62 (#1014): cases of the acceptance list the other files leave open."""
import json

import pytest

from test_unohdetut_v63 import KEY, SCENE56, SETUP55, fight54, open_game, page, save, start  # noqa: F401
from test_unohdetut_v63_small import travelling

pytestmark = pytest.mark.games("unohdetut")


def test_b5_a_fall_or_a_lost_line_leaves_no_steps(page):  # noqa: F811
    start(page)
    page.evaluate(SCENE56)
    got = page.evaluate("""()=>{
      const h=game.heroes[0], steps=()=>G3D.motion().winter.steps.length, draw=()=>G3D.draw(game,1/60,performance.now());
      const walk=()=>{ view(8,-12); game.foes.length=0; h.path.danger=false; const z=h.z; for(let i=1;i<=60;i++) { h.z=z+i*.07; draw(); } return steps(); };
      const out={}, net=$('network'), was=net.hidden;
      net.hidden=true;
      out.walked=walk(); game.down=2; draw(); game.down=0; draw(); out.fall=steps();
      out.again=walk(); net.hidden=false; draw(); net.hidden=true; draw(); out.lost=steps();
      out.third=walk(); game.generation++; draw(); out.fresh=steps();
      net.hidden=was; return out; }""")
    assert min(got["walked"], got["again"], got["third"]) >= 4, got
    assert got["fall"] == got["lost"] == got["fresh"] == 0, got


def test_c5_no_dodge_arrow_into_water_or_out_of_the_picture(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{
      const arrows=(f,h)=>{ const move=cx.moveTo, k=[]; cx.moveTo=function(x,y){ if(y===0 && Math.abs(x)===42) k.push(Math.sign(x)); return move.call(this,x,y); };
        try { elkLesson(f,h); } finally { cx.moveTo=move; } return k; };
      const out={shores:0,one:0,bad:[]};
      // Every shore of the forest with open ground on the hero's other side.
      for(let cz=-70;cz<0 && out.shores<6;cz++) for(let cx0=1;cx0<34 && out.shores<6;cx0++) {
        if(!'~'.includes(Land.tile(cx0+1,cz)) || [0,-1].some(d=>[0,-1,-2].some(e=>!'.,'.includes(Land.tile(cx0+d,cz+e))))) continue;
        put(mid(cx0),mid(cz)); fresh(0,-5,{st:'wind',move:'charge',t:.2,t0:1.5}); view(30);
        const h=game.heroes[0], f=game.foes[0]; Object.assign(f,{dx:0,dz:1,lane:null});
        out.shores++;
        const k=arrows(f,h); out.one+=k.length===1;
        // To the right of the picture is x growing: that is where the water is.
        for(const s of k) if(solidAt(game,h.x-s*2.2,h.z)) out.bad.push([cx0,cz,s]);
        if(k.length>1) out.bad.push([cx0,cz,'both']);
      }
      put(mid(8),mid(-65)); fresh(0,-5,{st:'wind',move:'charge',t:.2,t0:1.5}); view(30);
      const h=game.heroes[0], f=game.foes[0]; Object.assign(f,{dx:0,dz:1,lane:null});
      const blocked=Land.blocked, project=G3D.project;
      try { Land.blocked=()=>false; out.open=arrows(f,h).length;
        G3D.project=(x,y,z)=>x>h.x+2?[W+5,300]:project(x,y,z); out.edge=arrows(f,h).length;
      } finally { Land.blocked=blocked; G3D.project=project; }
      return out; }""")
    assert got["shores"] >= 3 and got["one"] == got["shores"] and not got["bad"], got
    assert got["open"] == 2 and got["edge"] == 1, got


def test_e6_an_unsafe_trip_and_a_repeated_answer(site, context):
    p = travelling(site, context)
    got = p.evaluate("""()=>{
      const out={};
      // A wolf at the hero as the answer comes: the trip is shown plainly or not made, never blended.
      travel('kyla',8,7); let seen=0;
      for(let i=0;i<90;i++) { const h=player.h, home=sim.place('maa'); home.foes.length=0;
        home.foes.push(Object.assign(newFoe('susi',h.x+2.5,h.z,1),{x0:h.x+2.5,z0:h.z,awake:true,st:'wind',t:.9,t0:.9,dx:-1,dz:0}));
        step(); if(game.foes.some(f=>f.st==='wind')) seen+=Arrival.opening && cover()>60; }
      out.unsafe=seen;
      still(200); rest(fire('metsa',20,-10)); still(30);
      // The same answer twice: one blend, not a second one.
      const take=ws.onmessage; let twice; ws.onmessage=m=>{ take.call(ws,m); if(JSON.parse(m.data).result) { twice=m; take.call(ws,m); } };
      travel('kyla',8,7); let starts=0, was=false;
      for(let i=0;i<120;i++) { still(1); if(Arrival.opening && !was) starts++; was=Arrival.opening; if(i===60 && twice) take.call(ws,twice); }
      out.starts=starts; out.twice=!!twice; return out; }""")
    assert got == {"unsafe": 0, "starts": 1, "twice": True}, got


def test_e7_no_second_melting_after_a_lost_line(page):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    got = page.evaluate("""()=>{
      const v=()=>({x:1,y:1,z:1}), part=()=>({visible:true,scale:v(),position:{x:0,y:0,z:0}});
      const pass=Land.passes[0], x=(pass.x+1)*CELL, z=mid(pass.z), shut={sword:true,fire:true,open:false}, open={...shut,open:true};
      const wet={material:{opacity:0},visible:false}, r={visible:true,userData:{pass,wet},children:[{children:[part(),part(),part()]},wet]};
      put(x,z+6,{save:shut,step:Q.RISUT}); put(x,z+6,{save:open,step:Q.HIRVI,fx:[['burn',x,z]],same:true});
      for(let i=0;i<5;i++) { hud(1/60); ElkTrail.show(r,true); }
      const during=r.visible;
      // The world is joined again, and tells of the same fire once more.
      put(x,z+6,{save:open,step:Q.HIRVI}); put(x,z+6,{save:open,step:Q.HIRVI,fx:[['burn',x,z]],same:true});
      let shown=0; for(let i=0;i<60;i++) { hud(1/60); ElkTrail.show(r,true); shown+=r.visible; }
      return {during,shown}; }""")
    assert got == {"during": True, "shown": 0}, got


def test_f4_a_save_from_v61_goes_on(site, context):
    p = open_game(site, context, save(q=4, open=False, lvl=5, xp=20))
    start(p)
    got = p.evaluate("()=>({q:game.q,sword:game.sword,fire:game.fire,open:game.open,met:game.met,lvl:game.heroes[0].lvl})")
    assert got == {"q": 4, "sword": True, "fire": True, "open": False, "met": ["martta", "onni"], "lvl": 5}, got
    kept = json.loads(p.evaluate("k=>localStorage.getItem(k)", KEY + "tallennus"))
    assert kept, kept
    assert not p.errors
