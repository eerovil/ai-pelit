"""Unohdetut v65 (#1020): how the elk and the wolves move, a dodge that is not wasted, the elk's fall
before a card, the burning barrier, the fire button, the ice's edge, talks and a task told again."""
import math

import pytest

from test_unohdetut_v68 import (  # noqa: F401  (page is a fixture)
    HEDGE64, SCENE56, SETUP55, STAGE58, TOOLS, delayed_world, fight54, open_game, page, save, start, world59)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])


# ---- 2: animals turn and recover ----
@pytest.mark.parametrize("fps", [60, 24])
def test_a2a_the_elk_turns_its_body_in_sight_before_it_runs(page, fps):  # noqa: F811
    fight54(page)
    page.evaluate("window.view54=view")
    page.evaluate(SCENE56)
    page.evaluate("()=>{ view(8,-60); window.view=view54; }")  # only for the way into the scene's parts
    got = page.evaluate("""fps=>{ const out=[], keep=game.heroes[0];
      // The elk's red lane: the one long flat strip on the ground.
      const lanes=()=>{ const all=[]; root56.traverseVisible(o=>{ if(o.scale.x===4 && o.scale.y===1 && o.scale.z>4) all.push(o.rotation.y); }); return all; };
      for(const back of [Math.PI,2.4,-2.4]) { fresh(0,-6); const f=game.foes[0], to=Math.atan2(0,1);
        Object.assign(f,{st:'rest',t:1,a:to+back}); view(60);
        // The world turns it to the hero at once; its picture has the whole wind-up for it.
        Object.assign(f,{st:'wind',move:'charge',t:1,t0:1,dx:0,dz:1,a:to}); const yaw=()=>G3D.motion().foes[0][0], turn=x=>Math.abs(Math.atan2(Math.sin(x),Math.cos(x)));
        let last=yaw(), most=0, done=null, off=0, seen=0; for(let i=1;i<=fps;i++) { f.t=1-i/fps; view(1,1/fps); const y=yaw(); most=Math.max(most,turn(y-last)); last=y; for(const l of lanes()) { seen++; off=Math.max(off,turn(l-to)); } if(done===null && turn(y-to)<.05) done=i/fps; }
        out.push({most:most*180/Math.PI,done,off,seen}); }
      return out; }""", fps)
    for g in got:
        assert g["most"] <= 25.1 and .1 < g["done"] < .5, got
        # The lane shows the true way from its first picture, while the body is still turning.
        assert g["seen"] >= fps - 1 and g["off"] < 1e-6, got


def test_a2b_the_head_goes_first_into_the_tree(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{ const out=[];
      for(const [dx,dz] of [[0,1],[1,0],[-.7,.7],[0,-1]]) { fresh(-dx*6,-dz*6); const f=game.foes[0], a=Math.atan2(dx,dz);
        Object.assign(f,{st:'wind',move:'charge',t:1,t0:1,dx,dz,a:a+Math.PI}); view(5); f.a=a; for(let i=0;i<45;i++) { f.t=1-i/60; view(); }
        Object.assign(f,{st:'act',t:.4}); for(let i=0;i<24;i++) { f.x+=dx*.2; f.z+=dz*.2; view(); }
        Object.assign(f,{st:'stun',t:2.4}); let worst=1; for(let i=0;i<20;i++) { f.t-=1/60; view(); worst=Math.min(worst,Math.cos(G3D.motion().foes[0][0]-a)); }
        out.push(worst); } return out; }""")
    assert min(got) > .95, got


def test_a2c_a_wolf_is_seen_to_stumble_once_and_only_after_a_leap(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{ const h=game.heroes[0];
      const at=()=>{ const {animals,foes}=G3D.motion(); return [animals[0].head,foes[0][1],animals[0].front,...animals[0].tip]; };
      const wolf=e=>{ fresh(0,-30); const f=Object.assign(newFoe('susi',h.x+2,h.z-3,1),{life:51,awake:true,dx:0,dz:1,a:0},e); game.foes=[f]; return f; };
      const rest=(f,again)=>{ const out=[]; for(let i=0;i<60;i++) { if(again && i%6===0) { const g=structuredClone(f); game.foes=[g]; f=g; } f.t=1-i/60; view(); out.push(at()); } return out; };
      const leap=again=>{ const f=wolf({st:'wind',t:.5,t0:.5}); view(20); Object.assign(f,{st:'act',t:.3}); for(let i=0;i<18;i++) { f.t=.3-i/60; f.z+=.18; view(); } Object.assign(f,{st:'rest',t:1,t0:1}); return rest(f,again); };
      const calm=rest(wolf({st:'rest',t:1,t0:1}));
      return {calm,leap:leap(false),told:leap(true)}; }""")
    span = lambda rows, k: max(r[k] for r in rows[8:]) - min(r[k] for r in rows[8:])
    assert span(got["leap"], 0) > span(got["calm"], 0) + .2 and span(got["leap"], 2) > .4, [[span(got[n], k) for k in range(3)] for n in got]
    # It tips over at its hips, half a metre up: the body never leaves the legs behind (#1026).
    assert max(abs(r[4]) for r in got['leap']) > .3 and max(abs(r[3] - .5 * math.sin(r[4])) for r in got['leap']) < .01, got
    # The same wolf told again every sixth picture goes on with the same stumble.
    assert max(abs(a[0] - b[0]) for a, b in zip(got["leap"], got["told"])) < .02, got
    # Up again at the end of the rest it already had.
    assert abs(got["leap"][-1][1] - got["calm"][-1][1]) < .08, got


def test_a2c_a_wolf_hits_reaches_and_rests_as_before(page):  # noqa: F811
    got = page.evaluate("""()=>{ const one=away=>{ const g=newGame(), h=g.heroes[0], x=mid(8), z=mid(-65); g.area='maa'; g.sword=true; Object.assign(h,{x,z,hp:100,maxHp:100});
        const f=Object.assign(newFoe('susi',x+4,z,1),{awake:true,st:'chase',t:0}); g.foes=[f]; const at={}; let was='chase', since=0, run=[f.x,f.z];
        for(let i=0;i<300 && at.rest===undefined;i++) { if(away && f.st==='wind') h.z=z+6; stepFoe(g,f,1/60); since+=1/60;
          if(f.st!==was) { at[was]=+since.toFixed(2); if(f.st==='act') run=[f.x,f.z]; if(was==='act') at.far=+Math.hypot(f.x-run[0],f.z-run[1]).toFixed(1); was=f.st; since=0; } }
        return {...at,lost:100-h.hp}; };
      const k=n=>['hp','r','v','see','dmg'].map(w=>KIND[n][w]); return {susi:k('susi'),hirvi:k('hirvi'),hit:one(false),miss:one(true)}; }""")
    print(got)
    # The numbers of v63.
    assert got["susi"] == [50, .5, 4.3, 10, 12] and got["hirvi"] == [720, 1.3, 3.2, 17, 26], got
    assert got["hit"]["lost"] == 12 and got["miss"]["lost"] == 0, got
    for g in (got["hit"], got["miss"]):
        assert abs(g["wind"] - .9) < .04 and abs(g["rest"] - .9) < .04, got


# ---- 3: a dodge is not wasted ----
DODGE = TOOLS + """
  const full=HERO.dodgeV*HERO.dodge;
  const roll=(h0,a,walls,world)=>{ const g=newGame(); g.area='maa'; g.foes=[]; g.sword=true; const h=g.heroes[0]; Object.assign(h,h0);
    stepHero(g,h,world?{dodge:true,angle:dodgeWay(g,h,a)}:{mx:Math.sin(a),mz:Math.cos(a),dodge:true},1/60);
    while(h.dodge>1e-9) stepHero(g,h,{},Math.min(1/60,h.dodge)); return {x:h.x,z:h.z,d:Math.hypot(h.x-h0.x,h.z-h0.z)}; };
"""


def test_a3a_a_tree_in_the_way_is_passed_on_its_free_side(page):  # noqa: F811
    got = page.evaluate("()=>{" + DODGE + """
      const out={n:0,short:[],helped:0,open:0,moved:[]}; let seed=7; const R=()=>(seed=seed*16807%2147483647)/2147483647;
      for(const [cx,cz] of [[17,-129],[20,-80]]) for(let i=0;i<3000;i++) {
        const g=newGame(); g.area='maa'; g.foes=[]; const h0={x:cx+(R()-.5)*28,z:cz+(R()-.5)*28}; if(!fits(g,h0.x,h0.z,HERO.r)) continue;
        Object.assign(g.heroes[0],h0); const a=R()*TAU, h=g.heroes[0]; out.n++;
        const reach=a=>{ const o={x:h0.x,z:h0.z}; heroWalk(g,o,Math.sin(a)*full,Math.cos(a)*full,HERO.r); return Math.hypot(o.x-h0.x,o.z-h0.z); };
        const ways=[0,30,-30,60,-60,90,-90].map(d=>reach(a+d*Math.PI/180)), went=roll(h0,a), way=dodgeWay(g,h,a);
        // Free ground: the wanted way, exactly as before.
        if(ways[0]>=.6*full) { out.open++; if(way!==a) out.moved.push([h0,a]); continue; }
        if(Math.max(...ways)>=.6*full) { out.helped++; if(went.d<.6*full) out.short.push([h0,a,went.d]); }
      } return out; }""")
    print("dodges", got["n"], "open", got["open"], "helped", got["helped"], "short", len(got["short"]))
    assert got["helped"] > 40 and got["open"] > 1000 and not got["moved"], got
    assert not got["short"], got


def test_a3b_a3d_walls_ties_gaps_and_a_box(page):  # noqa: F811
    got = page.evaluate("()=>{" + DODGE + """
      const real=Land.blocked, out={}, h0={x:mid(40),z:mid(-65),a:0}, cx=40, cz=-65, walls=list=>Land.blocked=(g,l,x,z)=>list(x-cx,z-cz);
      try {
        walls(()=>false); out.open=roll(h0,0); out.probe=fits(Object.assign(newGame(),{area:'maa'}),h0.x,h0.z,HERO.r);
        walls((x,z)=>z===1 && x===0); out.tie=[roll(h0,0),roll(h0,0)];
        walls((x,z)=>z===1 && x<=0 || x===-1); out.right=roll(h0,0); walls((x,z)=>z===1 && x>=0 || x===1); out.left=roll(h0,0);
        walls((x,z)=>x!==0 || z!==0); out.box=roll(h0,0);
        // Shut in on every side: whichever way it is pressed, the hero stays in the cell.
        out.kept=[0,1,2,3,4,5,6].every(a=>{ const e=roll(h0,a); return Math.floor(e.x/CELL)===cx && Math.floor(e.z/CELL)===cz; });
      } finally { Land.blocked=real; } return {...out,h0,full}; }""")
    x, full = got["h0"]["x"], got["full"]
    assert got["probe"] and abs(got["open"]["d"] - full) < .05 and abs(got["open"]["x"] - x) < 1e-6, got
    assert got["tie"][0] == got["tie"][1] and got["tie"][0]["d"] >= .5 * full, got
    assert got["right"]["x"] > x + 1 and got["left"]["x"] < x - 1, got
    assert math.isfinite(got["box"]["d"]) and got["box"]["d"] < 1.6 and got["kept"], got


@pytest.mark.parametrize("delay", [0, 80, 200, -1])
def test_a3c_phone_and_world_end_the_dodge_in_one_place(site, context, delay):
    p = open_game(site, context, save(q=6), simulate=False)
    delayed_world(p, delay)
    p.click("#go")
    p.wait_for_function("!!window.player")
    got = p.evaluate("""()=>{ const w=sim.place('maa'), P=player.h, out=[], full=HERO.dodgeV*HERO.dodge;
      const spots=[]; let seed=7; const R=()=>(seed=seed*16807%2147483647)/2147483647;
      const g=newGame(); g.area='maa'; g.foes=[];
      for(let n=0;n<4000 && spots.length<6;n++) { const x=17+(R()-.5)*28,z=-129+(R()-.5)*28,a=R()*TAU; if(!fits(g,x,z,HERO.r)) continue;
        const o={x,z}; heroWalk(g,o,Math.sin(a)*full,Math.cos(a)*full,HERO.r); if(Math.hypot(o.x-x,o.z-z)<1) spots.push([x,z,a]); }
      const step=inp=>{ w.foes.length=0; w.spawns.clear(); network(); WorldLink.tick(inp,1/60); if(game.fx.length) happened(); };
      for(const [x,z,a] of spots) { sim.change(player,()=>{ Object.assign(P,{x,z,dodge:0,dodgeCd:0,hp:P.maxHp}); return true; });
        for(let i=0;i<120;i++) step({}); const h=game.heroes[0], from=[h.x,h.z]; let jump=0,last=[h.x,h.z];
        for(let i=0;i<90;i++) { step(i<3?{mx:Math.sin(a),mz:Math.cos(a),dodge:true}:{}); jump=Math.max(jump,Math.hypot(h.x-last[0],h.z-last[1])); last=[h.x,h.z]; }
        out.push({went:Math.hypot(h.x-from[0],h.z-from[1]),apart:Math.hypot(h.x-P.x,h.z-P.z),jump}); }
      return out; }""")
    print(delay, got)
    assert all(g["apart"] < .1 and g["jump"] < .5 for g in got), got
    assert sum(g["went"] > 1.2 for g in got) >= 5, got


# ---- 4: the elk's fall is seen ----
@pytest.mark.parametrize("delay", [0, 200])
def test_a4a_a4b_the_fall_first_then_the_card_and_the_find_at_once(site, context, delay):
    p = world59(site, context, delay, "hirvi", gap=2.6)
    got = p.evaluate("""()=>{ hold59=false; const f=foe59,w=sim.place('maa'); Object.assign(f,{hp:1,st:'stun',t:3,t0:3});
      const had=player.h.path.bag.length; let died=null,bag=null,first=null,last=null,card=null;
      for(let i=0;i<600;i++) { const dead=!w.foes.includes(f); if(!dead) Object.assign(f,{st:'stun',t:3}); else w.foes.length=0;
        step59(dead?{}:{hit:i%40<2,hitPress:i%40<2}); // Nothing else stands in a card's way: no blow just taken and no name still to be told.
        if(dead && died===null) { died=i; Object.defineProperty(player.h,'hurt',{enumerable:true,get:()=>0,set(){}}); delete player.h.path.elkName; }
        if(bag===null && player.h.path.bag.length>had) bag=i;
        if(G3D.motion().dying.length) { first??=i; last=i; }
        if(card===null && ['treasure','lesson'].some(id=>!$(id).hidden)) card=i; }
      return {died,bag,first,last,card,mode}; }""")
    print(got)
    assert got["died"] is not None and got["first"] is not None and got["last"] - got["first"] > 100, got
    assert got["bag"] is not None and got["bag"] <= got["died"] + 1, got  # kept by the world, whatever happens to the line
    assert got["card"] is not None and got["card"] > got["last"], got
    assert not p.errors


@pytest.mark.parametrize("delay", [0, 200])
def test_a4b_the_line_drops_during_the_fall(site, context, delay):
    """Gone before the phone hears of it, and back: the find is in the bag, once."""
    p = world59(site, context, delay, "hirvi", gap=2.6)
    had = p.evaluate("""()=>{ hold59=false; const f=foe59,w=sim.place('maa'); Object.assign(f,{hp:1,st:'stun',t:3,t0:3}); const had=player.h.path.bag.length;
      for(let i=0;i<200 && w.foes.includes(f);i++) { Object.assign(f,{st:'stun',t:3}); step59({hit:i%40<2,hitPress:i%40<2}); }
      if(w.foes.includes(f)) throw Error('the elk lives'); w.foes.length=0; window.old=ws; sim.leave(player.key); ws.onclose({code:1006}); return had; }""")
    p.wait_for_function("ws!==old")
    got = p.evaluate("""()=>{ sim.place('maa').foes.length=0; for(let i=0;i<120;i++) { sim.place('maa').foes.length=0; tick(1/60); network(); }
      const ids=b=>b.map(i=>JSON.stringify(i)); return {world:player.h.path.bag.length,mine:game.heroes[0].path.bag.length,same:ids(player.h.path.bag).join()===ids(game.heroes[0].path.bag).join(),ready:WorldLink.ready,elk:sim.place('maa').foes.length}; }""")
    print(had, got)
    assert got["ready"] and got["world"] == got["mine"] == had + 1 and got["same"], got
    assert not p.errors


@SIZES
def test_a4c_no_card_over_the_body_nor_in_danger(page, width, height):  # noqa: F811
    fight54(page, width, height)
    got = page.evaluate("""()=>{ fresh(0,-4); view(10); const h=game.heroes[0], f=game.foes[0]; game.foes=[]; h.path.danger=false; msgT=0; stick=null; note=null;
      Saga.add(player.h.path,{slot:0,kind:2,power:9,chapter:1,rare:2}); h.path=structuredClone(player.h.path); G3D.fx(['fell',f.x,f.z,'hirvi',f.life]);
      const shown=()=>['treasure','lesson','hint'].some(id=>!$(id).hidden), out={over:0,wolf:0,after:null}; let fell=0;
      for(let i=0;i<900 && out.after===null;i++) { view(1); msgT=0; const down=!!G3D.motion().dying.length; fell+=down;
        const wolf=i>140 && i<260; game.foes=wolf?[Object.assign(newFoe('susi',h.x+2,h.z,1),{life:90,awake:true,st:'chase'})]:[]; h.path.danger=wolf;
        Satchel.refresh(1/60,true); if(shown()) { if(down) out.over++; else if(wolf) out.wolf++; else out.after=i; } }
      return {...out,fell}; }""")
    assert got["fell"] > 100 and got["over"] == got["wolf"] == 0 and got["after"] is not None, got


# ---- 5: the barrier ----
@pytest.mark.parametrize("side", [0, 1])
def test_a5a_a5b_fire_spreads_from_where_it_hit_and_the_way_is_open_at_once(page, side):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(HEDGE64)
    got = page.evaluate("""side=>{ const pass=Land.passes[side], X=(pass.x+1)*CELL, z=mid(pass.z), shut={sword:true,fire:true,open:false}, open={...shut,open:true}, out=[];
      for(const at of [-1.5,1.5]) { put(X,z+6,{save:shut,step:Q.RISUT}); const closed=solidCell(game,pass.x,pass.z);
        put(X,z+6,{save:open,step:Q.HIRVI,fx:[['burn',X+at,z]],same:true}); const r=hedge64(pass), down=Array(10).fill(null), bursts=[]; let told=null;
        const free=!solidCell(game,pass.x,pass.z), said=msgT;
        for(let i=0;i<150;i++) { hud(1/60); if(msgT>0 && msg===meltNotice) told??=i/60; ElkTrail.show(r,true,(x)=>bursts.push([i,x-X])); r.userData.left.forEach((v,k)=>{ if(v<.5) down[k]??=i/60; }); }
        // Stem k stands on the left for the first five, counted from the middle... place them by their own rule.
        const xs=down.map((_,k)=>(k<5?-1:1)*(2.35-.21-(k%5)*.49));
        out.push({at,closed,free,said,told,down,xs,bursts:bursts.length,first:bursts[0]?.[1]}); }
      return out; }""", side)
    for g in got:
        # The way is open at once, but it is told when the last stem is down (#1026).
        assert g["closed"] and g["free"] and g["said"] <= 0 and 2.3 < (g["told"] or 0) < 2.5, g
        order = sorted(zip(g["down"], g["xs"]))
        assert abs(order[0][1] - g["at"]) < .8 and abs(order[-1][1] - g["at"]) > 2.5, g
        assert order[-1][0] - order[0][0] > .8 and g["bursts"] == 20, g


def test_a5e_two_heroes_and_the_same_news_again(page):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(HEDGE64)
    got = page.evaluate("""()=>{ const pass=Land.passes[0], X=(pass.x+1)*CELL, z=mid(pass.z), shut={sword:true,fire:true,open:false}, open={...shut,open:true}, out={};
      const burn=['burn',X,z], see=(r,o=true)=>{ hud(1/60); ElkTrail.show(r,o); return tall64(r); };
      // Told over and over: it goes on, it does not start again.
      put(X,z+6,{save:shut,step:Q.RISUT}); put(X,z+6,{save:open,step:Q.HIRVI,fx:[burn],same:true}); let r=hedge64(pass), last=2, up=0;
      for(let i=0;i<150;i++) { if(i%6===0) put(X,z+6,{save:open,step:Q.HIRVI,fx:[burn],same:true}); const v=see(r); up+=v>last+1e-9; last=v; } out.up=up; out.gone=!r.visible;
      // A friend's fire: mine stands whole and shut.
      put(X,z+6,{save:shut,step:Q.RISUT}); put(X,z+6,{save:shut,step:Q.RISUT,fx:[burn],same:true}); r=hedge64(pass); let least=1; for(let i=0;i<60;i++) least=Math.min(least,see(r,false)); out.mine=least; out.shut=solidCell(game,pass.x,pass.z);
      // Joining afterwards: an open way and no fire.
      put(X,z+6,{save:open,step:Q.HIRVI}); r=hedge64(pass); see(r); out.joined=r.visible; out.way=!solidCell(game,pass.x,pass.z); return out; }""")
    assert got == dict(up=0, gone=True, mine=1, shut=True, joined=False, way=True), got


@SIZES
def test_a5d_the_task_covers_neither_the_tracks_nor_the_hero(page, width, height):  # noqa: F811
    page.set_viewport_size({"width": width, "height": height})
    start(page)
    page.evaluate(SETUP55)
    page.evaluate("resize()")
    got = page.evaluate("""()=>{ const out={spots:0,ahead:0,bad:[]}; Satchel.introduced();
      for(const route of ElkTrail.routes) for(const d of [2,8,16,24,34]) { const s=route.find(s=>s.d+s.len>=d); if(!s) continue; const t=d-s.d, x=s.x+t*s.dx, z=s.z+t*s.dz;
        put(x,z,{save:{sword:true,fire:true,open:true},step:Q.HIRVI,hero:{a:Math.atan2(s.dx,s.dz)}}); stick=null; note=null;
        // Stands until the view has settled and the task is on the screen: told at once, or again after a while (4 s shown, 5 s away).
        for(let i=0;i<140 && (i<40 || $('tasks').hidden || $('tasks').classList.contains('slim'));i++) { game.heroes[0].path.danger=false; msgT=0; note=null; run(1,.1); }
        const span=$('tasks').querySelector('span'), r=span.getBoundingClientRect(); if(!r.width || $('tasks').classList.contains('slim')) { out.bad.push(['hidden',d]); continue; }
        out.spots++; const over=(x,y,m=0)=>x>r.left-m && x<r.right+m && y>r.top-m && y<r.bottom+m;
        if(r.left<0 || r.right>W || r.top<0 || r.bottom>H) out.bad.push(['out',d,r.top,r.bottom]);
        // The next eight metres of the way, and the hero from the feet up.
        for(const q of route) for(const k of [0,.5]) { const at=q.d+k*q.len; if(at<d+1 || at>d+8) continue; const p=G3D.project(q.x+k*q.len*q.dx,0,q.z+k*q.len*q.dz); if(!p || p[0]<0 || p[0]>W || p[1]<0 || p[1]>H) continue; out.ahead++; if(over(...p,4)) out.bad.push(['track',d,at-d]); }
        const h=game.heroes[0]; for(const y of [0,1,2]) if(over(...G3D.project(h.x,y,h.z),2)) out.bad.push(['hero',d,y]);
        for(const b of buttons()) if(b.x+b.r>r.left && b.x-b.r<r.right && b.y+b.r>r.top && b.y-b.r<r.bottom) out.bad.push([b.id,d]); }
      return out; }""")
    print(got)
    assert got["spots"] >= 9 and got["ahead"] > 60 and not got["bad"], got
    assert not page.errors


# ---- 6: the fire button ----
@SIZES
def test_a6_not_yet_one_ready_and_full_look_different(page, width, height):  # noqa: F811
    fight54(page, width, height)
    got = page.evaluate("""()=>{ const h=game.heroes[0], out={}; game.foes=[]; game.fire=true; msgT=0; h.wordT=0;
      const b=buttons().find(b=>b.id==='cast'), px=(x,y)=>[...cx.getImageData(Math.round(x*c.width/W),Math.round(y*c.height/H),1,1).data];
      const look=(word,wait=0)=>{ h.word=word; h.wordT=wait; hud(1/60,true); return {face:px(b.x+b.r*.62,b.y+b.r*.3),rim:px(b.x,b.y-b.r-2),can:canCast(game,h,h.path.special)}; };
      Object.assign(out,{none:look(0),under:look(.98),one:look(1),two:look(2),full:look(3),thrown:look(2,.3)}); return out; }""")
    warm = lambda p: p[0] - p[2]
    assert [got[k]["can"] for k in ("none", "under", "one", "two", "full", "thrown")] == [False, False, True, True, True, False], got
    for k, v in got.items():
        assert (warm(v["face"]) > 100) == v["can"], (k, got)
    gold = got["full"]["rim"]
    assert gold[0] > 200 and gold[1] > 180 and gold[3] > 240, got
    assert all(got[k]["rim"] != gold for k in got if k != "full"), got
    # One sign of the charge: on the whole screen only the button itself looks different.
    far = page.evaluate("""()=>{ const h=game.heroes[0], b=buttons().find(b=>b.id==='cast'), out=[]; const all=w=>{ h.word=w; h.wordT=0; for(let i=0;i<60;i++) { msgT=0; hud(1/60,true); } return cx.getImageData(0,0,c.width,c.height).data; };
      const a=all(.4); for(const w of [1.5,3]) { const d=all(w); let far=0,n=0; for(let i=3;i<d.length;i+=4) if(Math.abs(a[i]-d[i])>24 || Math.abs(a[i-3]-d[i-3])>24) { const k=(i-3)/4; n++; far=Math.max(far,Math.hypot(k%c.width*W/c.width-b.x,Math.floor(k/c.width)*H/c.height-b.y)-b.r); } out.push([n,far]); } return out; }""")
    assert all(n > 50 and d <= 14 for n, d in far), far


# ---- 7: where the ice begins ----
ICE = """()=>{ window.banks=new Map(); const shore=ElkTrail.shore;
  ElkTrail.shore=(T,geo,b,...rest)=>{ const from=geo.attributes.position.count, r=shore(T,geo,b,...rest), a=geo.attributes.position.array, list=[];
    for(let i=from;i<geo.attributes.position.count;i++) list.push([a[3*i],a[3*i+1],a[3*i+2]]); banks.set(Land.block(b.x0,b.z0),{list,x0:b.x0,z0:b.z0}); return r; };
  // Every dry side of the ice whose both blocks are on the phone: is there a bank on it, and does it stop short anywhere?
  window.edges=()=>{ const out={sides:0,bare:[],seams:0}; const at=(x,z)=>Land.tile(x,z);
    for(const {list,x0,z0} of banks.values()) { if(!Land.around(game.heroes[0]).has?.(Land.block(x0,z0)) && ![...Land.around(game.heroes[0])].includes(Land.block(x0,z0))) continue;
      for(let i=x0;i<x0+Land.size;i++) for(let j=z0;j<z0+Land.size;j++) { if(at(i,j)!=='=' || !['metsa','korpi'].includes(Land.region(i,j))) continue;
        for(const [nx,nz] of [[0,-1],[1,0],[0,1],[-1,0]]) { const l=at(i+nx,j+nz); if('~=?'.includes(l)) continue; out.sides++;
          if(Land.block(i+nx,j+nz)!==Land.block(i,j)) out.seams++;
          const mx=mid(i)+nx*CELL/2, mz=mid(j)+nz*CELL/2; if(!list.some(([x,y,z])=>y>.005 && Math.hypot(x-mx,z-mz)<.5)) out.bare.push([i,j,nx,nz]); } } } return out; };
}"""


def test_a7a_every_dry_side_of_the_ice_has_a_bank_whichever_way_one_comes(page):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(ICE)
    got = page.evaluate("""()=>{ const out=[], ends=[]; const p=Land.passes[0], go=(x,z)=>{ put(mid(x),mid(z)); run(40); };
      const tell=()=>{ const e=edges(), key=[...banks].filter(([k])=>[...Land.around(game.heroes[0])].includes(k)).map(([k,b])=>[k,b.list.length]).sort(); return {e,key}; };
      // From the south, from the north and after it has all been thrown out.
      go(p.x,p.z+14); go(p.x,p.z+7); go(p.x,p.z); out.push(tell()); go(5,-66); go(26,-110); go(p.x,p.z-14); go(p.x,p.z-7); go(p.x,p.z); out.push(tell()); return out; }""")
    a, b = got
    assert a["e"]["sides"] >= 6 and not a["e"]["bare"] and not b["e"]["bare"], [g["e"] for g in got]
    assert a["key"] == b["key"], [g["key"] for g in got]


@pytest.mark.parametrize("level", [0, 3])
def test_a7a_a7c_the_whole_river_has_its_bank_on_every_level(page, level):  # noqa: F811
    start(page)
    page.evaluate(SETUP55)
    page.evaluate(ICE)
    got = page.evaluate("""level=>{ G3D.look?.(level); const seen=new Set(), bare=[], want=new Set(), dry=(i,j,f)=>{ for(const [x,z] of [[0,-1],[1,0],[0,1],[-1,0]]) if(!'~=?'.includes(Land.tile(i+x,j+z))) f([i,j,x,z].join()); };
      for(let i=-24;i<42;i++) for(let j=-36;j<0;j++) if(Land.tile(i,j)==='=' && Land.region(i,j)==='metsa') dry(i,j,k=>want.add(k));
      const river=[...want].map(k=>k.split(',').map(Number)).sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
      // Ground made before the counting began is let go of far away.
      put(mid(8),mid(-62)); run(5);
      for(let n=0;n<river.length;n+=Math.ceil(river.length/14)) { put(mid(river[n][0]),mid(river[n][1])); run(30); const e=edges(); bare.push(...e.bare); for(const {x0,z0} of banks.values()) for(let i=x0;i<x0+Land.size;i++) for(let j=z0;j<z0+Land.size;j++) if(Land.tile(i,j)==='=') dry(i,j,k=>seen.add(k)); }
      return {want:want.size,missed:[...want].filter(k=>!seen.has(k)).length,bare:bare.length,level:Picture.level}; }""", level)
    print(got)
    assert got["want"] > 60 and got["missed"] == 0 and got["bare"] == 0, got


# ---- 8: a talk starts at once ----
@SIZES
@pytest.mark.parametrize("who,x,z,step", [("martta", 12.2, 6.4, 5), ("ilpo", 6.6, 6.5, 7)])
def test_a8_a_talk_is_in_place_within_half_a_second(page, who, x, z, step, width, height):  # noqa: F811
    page.set_viewport_size({"width": width, "height": height})
    start(page)
    page.evaluate(SETUP55)
    page.evaluate("resize()")
    page.evaluate(STAGE58)
    got = page.evaluate("""([who,x,z,step])=>{ const save={sword:true,fire:true,open:step>5};
      Object.assign(player.g,{...save,q:step}); put(x*CELL,z*CELL+1.6,{save,step}); mode='play'; $('talk').hidden=true; run(30);
      const marks=()=>{ let n=0; const real=storyArrow; storyArrow=(...a)=>{ n++; return real(...a); }; try { run(1,1/60); } finally { storyArrow=real; } return n; };
      const before=marks(); startTalk(who); const first=marks(), open=mode; run(29,1/60); const half=stage58()?.eye.slice(); run(60,1/60); const late=stage58()?.eye.slice();
      return {before,first,open,moved:half&&late?Math.hypot(...half.map((v,i)=>v-late[i])):null}; }""", [who, x, z, step])
    # Closed: the mark is back on the one who is still needed, and never on one who is not.
    after = page.evaluate("""([step])=>{ $('talk').hidden=true; talkTo=null; mode='play'; Stage.finished?.(); const h=game.heroes[0], spot=goalSpot(game); run(40);
      const goals=()=>{ const all=[],real=goalSpot; let n=0; const arrow=storyArrow; storyArrow=(...a)=>{ const r=arrow(...a); if(r) { n++; const g=real(game); all.push(Math.hypot(g.x-spot.x,g.z-spot.z)<.1); } return r; }; try { run(1); } finally { storyArrow=arrow; } return all; };
      const needed=goals(); put(h.x,h.z,{save:{sword:true,fire:true,open:true},step:step===5?6:8}); run(40); return {needed,done:goals()}; }""", [step])
    assert after["needed"] and all(after["needed"]) and not any(after["done"]), after
    assert got["before"] and not got["first"] and got["open"] == "talk", got
    assert got["moved"] is not None and got["moved"] < .15, got


# ---- 9: the task comes back ----
@SIZES
def test_a9_the_task_is_told_again_to_who_stops(page, width, height):  # noqa: F811
    fight54(page, width, height)
    got = page.evaluate("""()=>{ const h=game.heroes[0], el=$('tasks'), out={}, words=new Set(), hold={id:1,x0:90,y0:H-110,x:120,y:H-130};
      const wide=()=>!el.hidden && !el.classList.contains('slim'); let foe=null, call=null;
      const go=(s,walk=false)=>{ let first=null,n=0; for(let i=0;i<s*20;i++) { stick=walk?hold:null; h.path.danger=!!foe; game.foes=foe?[foe]:[]; msgT=0; Satchel.refresh(.05,true);
        if(wide()) { first??=i/20; n++; words.add(el.querySelector('span').textContent); } } return {first,shown:n/20}; };
      Satchel.intro(); Satchel.introduced(); game.foes=[]; game.q=Q.HIRVI; note=null; out.told=go(8,true); out.walk=go(20,true); out.still=go(8); out.kept=wide();
      out.off=go(.05,true); out.again=go(4.8); out.more=go(1);
      foe=Object.assign(newFoe('susi',h.x+3,h.z,1),{life:9,awake:true,st:'chase'}); out.danger=go(8); foe=null;
      out.after=go(3); mode='bag'; out.bag=go(8); mode='play'; stick=null; note={s:'x',t:9}; out.receipt=go(8); note=null; go(3); mode='talk'; out.talk=go(8); mode='play'; go(3,true); $('treasure').hidden=false; const real=Satchel.refresh; out.card=(()=>{ let n=0; for(let i=0;i<160;i++) { $('treasure').hidden=false; stick=null; game.foes=[]; msgT=0; real(.05,true); n+=wide(); } return n; })(); $('treasure').hidden=true; go(6); game.generation=(game.generation||0)+1;
      return {...out,words:[...words]}; }""")
    assert 3.8 <= got["told"]["shown"] <= 4.2 and got["walk"]["shown"] == 0, got
    assert 4.9 <= got["still"]["first"] <= 5.1 and got["kept"], got
    assert got["off"]["shown"] == 0 and got["again"]["shown"] == 0 and got["more"]["shown"] > 0, got
    assert got["danger"]["shown"] == got["bag"]["shown"] == got["receipt"]["shown"] == got["talk"]["shown"] == got["card"] == 0, got
    assert len(got["words"]) == 1, got
