"""Unohdetut v61, the signs of a fight (#1011): they hold still, they cover nothing, and a shot from
outside the picture is announced where it comes from."""
import math

import pytest

from test_unohdetut_v68 import (  # noqa: F401  (page is a fixture)
    DELAYS59, delayed_world, fight54, open_game, page, save)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# The elk stands dazed within reach again and again while the player strikes. Every picture is kept.
STUNS = r"""async ([kind,held])=>{
  const w=sim.place('maa'),h=game.heroes[0],P=player.h,rows=[]; let last;
  const mk=FightView.markers; FightView.markers=(...a)=>last=mk(...a);
  P.path.bag=[]; Saga.add(P.path,{slot:0,kind,chapter:1,power:1,rare:0}); Saga.act(player.g,P,'use0');
  const elk=newFoe('hirvi',P.x,P.z-(kind===1?2.6:5),1); w.foes.splice(0,w.foes.length,elk);
  const x=elk.x,z=elk.z; Object.assign(P,{damage:6});
  for(let i=0;i<16*60;i++) {
    const at=i%240;
    P.hp=P.maxHp=9999; w.foes.length=1; w.foes[0]=elk; Object.assign(elk,{x,z,hp:elk.maxHp,awake:true,half:false,n:1});
    if(at===0) Object.assign(elk,{st:'stun',t:2.4,t0:2.4}); else if(elk.st!=='stun') Object.assign(elk,{st:'rest',t:1,t0:1});
    network(); last=null;
    const on=at>=40 && at<170, inp=held?{hit:on,hitPress:Math.floor(i/240)+1,holding:on}:{hit:at%45<2 && at<150,hitPress:at%45<2};
    WorldLink.tick(inp,1/60); if(game.fx.length) happened(); WorldLink.draw(); G3D.draw(game,1/60,performance.now()); hud(1/60,true);
    const f=game.foes.find(f=>f.kind==='hirvi');
    rows.push([f?.st==='stun',!!last?.strike,last?.icon?(last.icon.pinned?2:1):0,f?.t??0,h.swingId??'']);
  }
  return rows;
}"""


@DELAYS59
@pytest.mark.parametrize("held", [False, True], ids=["taps", "held"])
@pytest.mark.parametrize("kind", [1, 2, 3], ids=["sword", "bow", "staff"])
def test_the_strike_sign_stays_through_my_own_blows(site, context, delay, kind, held):
    """A1, A2: one sign for one stun. It was gone for a quarter of a second at every blow."""
    p = open_game(site, context, save(q=6), simulate=False)
    delayed_world(p, delay)
    p.click("#go")
    p.wait_for_function("!!window.player")
    p.evaluate("for(let i=0;i<60;i++) network()")
    rows = p.evaluate(STUNS, [kind, held])
    stuns, now = [], None
    for stun, strike, icon, left, swing in rows:
        if stun and now is None:
            now = []
            stuns.append(now)
        if not stun:
            assert not strike, "the sign outlives the stun"
            now = None
        if stun:
            now.append((strike, icon, left, swing))
    whole = [s for s in stuns if len(s) > 100]
    assert len(whole) >= 3, [len(s) for s in stuns]
    for s in whole:
        on = [r[0] for r in s]
        starts = [i for i, v in enumerate(on) if v and not (i and on[i - 1])]
        assert len(starts) == 1, ("the sign comes and goes", starts)
        assert sum(on) >= 60, sum(on)
        assert len({r[3] for r in s if r[0]}) >= 2, "blows were struck under the sign"
        # It ends while the elk is still dazed only because no blow fits any more.
        # The staff rests .48 s and its bolt flies .4 s from here.
        assert max(r[2] for r, prev in zip(s[1:], s) if prev[0] and not r[0]) < (1 if kind == 3 else .95) if not on[-1] else True
        assert sum(a != b for a, b in zip([r[1] for r in s if r[1]], [r[1] for r in s if r[1]][1:])) <= 1, "the antlers jump"
    assert not p.errors


@pytest.mark.parametrize("how", ["awake", "fallen", "silent", "away"])
def test_the_strike_sign_goes_at_once(page, how):
    """B2, B3, B8: the stun ends, the hero falls, the world goes silent, or the hero steps out of reach."""
    fight54(page)
    got = page.evaluate("""how=>{ fresh(0,-2.4,{st:'stun',t:2.4,t0:2.4}); view(30); const h=game.heroes[0],f=game.foes[0];
      const look=()=>FightView.markers(h,f).strike;
      // The signs hide when the server has been quiet for .35 s, and the first pictures here can take that long.
      game.stunReceived=performance.now(); look(); const out=[look()],z=h.z;
      if(how==='awake') f.st='rest'; if(how==='fallen') h.hp=0; if(how==='silent') game.stunReceived=performance.now()-400; if(how==='away') h.z=f.z+4.2;
      out.push(look(),look());
      if(how==='away') { h.z=z; out.push(look(),look()); }
      return out; }""", how)
    assert got == [True, False, False] + ([False, True] if how == "away" else []), got


def test_another_danger_takes_the_strike_sign_down(page):
    """A9: a shot about to land is first. After it the sign asks for two pictures again."""
    fight54(page)
    got = page.evaluate("""()=>{ fresh(0,-2.4,{st:'stun',t:2.4,t0:2.4}); view(30); const h=game.heroes[0], out={};
      // A busy computer takes long over the first pictures, and a silent world takes the sign down too.
      const look=()=>{ game.stunReceived=performance.now(); return FightView.markers(h,game.foes[0]).strike; };
      look(); out.before=look();
      const shot=(x,z,dx,dz)=>game.shots=[{x:h.x+x,z:h.z+z,dx,dz,v:6.5,t:2,dmg:1}];
      shot(8,0,-1,0); out.far=look(); shot(2,0,1,0); out.leaving=look(); shot(2,0,-1,0); out.near=look();
      game.shots[0].mine=true; out.first=look(); out.second=look(); return out; }""")
    assert got == dict(before=True, far=True, leaving=True, near=False, first=False, second=True), got


@SIZES
def test_damage_numbers_cover_no_bar_no_sign_and_no_other_number(page, width, height):
    """A7: a crowd around the hero, everyone hit at once, every place a number passes through."""
    fight54(page, width, height)
    got = page.evaluate("""()=>{
      fresh(1.2,-3,{st:'stun',t:2.4,t0:2.4,hp:200},[['susi',-1.6,-1.5,{st:'rest',t:2,hp:9}],['susi',2.2,-.5,{st:'rest',t:2,hp:9}],['kanto',-2.4,1,{st:'rest',t:2,hp:9}]]);
      view(60); const h=game.heroes[0]; let bad=[],seen=0,steady=0,moves=0;
      const boxes=[],numbers=[],fill=cx.fillText,rect=cx.fillRect,round=cx.roundRect,image=cx.drawImage;
      nums=[]; game.fx=[]; const old=new Map();
      for(let i=0;i<120;i++) {
        if(i%30===0) for(const f of game.foes) { game.fx.push(['hit',f.x,f.z,20+i/30,0,{id:i+f.life,life:f.life}]); if(f.kind==='hirvi') game.fx.push(['hit',f.x,f.z,3,1,{id:900+i,life:f.life}]); }
        if(i%30===5) game.fx.push(['ouch',h.x,h.z,7]);
        happened(); boxes.length=numbers.length=0;
        const bars=bar; let marks;
        const mk=FightView.markers; FightView.markers=(...a)=>marks=mk(...a);
        bar=(x,y,w,hh,...a)=>{ if(w>30) boxes.push([x,y,w,hh]); return bars(x,y,w,hh,...a); };
        cx.fillText=function(t,x,y,...a){ if(/^-?\\d+$/.test(t) && cx.font.startsWith('800 17px')) { cx.save(); const w=cx.measureText(t).width; cx.restore(); numbers.push([t,x-w/2,y-6,w,12]); } return fill.call(this,t,x,y,...a); };
        cx.drawImage=function(img,x,y,w,hh,...a){ if(img.words) boxes.push([x+2,y+2,w-4,hh-4]); return image.call(this,img,x,y,w,hh,...a); };
        try { G3D.draw(game,1/60,now54+=1000/60); hud(1/60,true); } finally { bar=bars; cx.fillText=fill; cx.drawImage=image; FightView.markers=mk; }
        const icon=marks.icon; if(icon) boxes.push([icon.x-13,icon.y-12,26,24]);
        const hit=(a,b)=>a[0]<b[0]+b[2] && b[0]<a[0]+a[2] && a[1]<b[1]+b[3] && b[1]<a[1]+a[3];
        for(const [n,[t,...r]] of numbers.entries()) { seen++;
          for(const b of boxes) if(hit(r,b)) bad.push([i,t,r,b]);
          for(const [u,...o] of numbers.slice(n+1)) if(hit(r,o)) bad.push([i,t,u]); }
      }
      return {bad:bad.slice(0,6),count:bad.length,seen}; }""")
    assert got["seen"] > 200, got
    assert not got["count"], got


# What the hud says about shots: the signs as drawn, and where the hero is on the screen.
SHOTS = r"""()=>{
  WorldLink.silence=()=>0;
  window.signs=()=>{ const m=FightView.markers(game.heroes[0]).marks; return m.filter(o=>o.shot).map(o=>({x:o.x,y:o.y,a:o.angle,thrown:o.thrown})); };
  window.shot61=(x,z,e={})=>{ const h=game.heroes[0],d=Math.hypot(x,z); return {x:h.x+x,z:h.z+z,dx:-x/d,dz:-z/d,v:6.5,t:2,dmg:9,kind:'halla',chapter:1,...e}; };
  window.calm61=()=>{ fresh(30,30); game.foes=[]; game.shots=[]; view(30); };
}"""
AROUND = [(0, -11), (9, -9), (9, 0), (9, 9), (0, 11), (-9, 9), (-9, 0), (-9, -9)]


@SIZES
def test_a_shot_from_outside_the_picture_shows_where_it_comes_from(page, width, height):
    """C1-C5: at every edge, from the very first picture, in the clear, and gone when the shot is seen or past."""
    fight54(page, width, height)
    page.evaluate(SHOTS)
    got = page.evaluate("""around=>{ const out=[],solid=solidAt,h=game.heroes[0];
      const blocked=Land.blocked; Land.blocked=()=>false;
      try { for(const [x,z] of around) { calm61(); FightView.reset();
        const d=Math.hypot(x,z),foot=G3D.project(h.x,0,h.z),step=G3D.project(h.x+x/d,0,h.z+z/d);
        const at=G3D.project(h.x+x,1,h.z+z),off=!at || at[0]<4 || at[0]>W-4 || at[1]<4 || at[1]>H-4;
        game.shots=[shot61(x,z)]; const s=signs();
        const row={x,z,off,n:s.length,want:Math.atan2(step[1]-foot[1],step[0]-foot[0]),got:s[0]};
        if(s[0]) { row.inside=s[0].x>=SAFE.l+17 && s[0].x<=W-SAFE.r-17 && s[0].y>=(LAND?SAFE.t+100:SAFE.t+150) && s[0].y<=.75*H-16;
          row.buttons=buttons().every(b=>Math.hypot(b.x-s[0].x,b.y-s[0].y)>b.r+20); row.hero=Math.hypot(s[0].x-foot[0],s[0].y-(foot[1]-25)); }
        game.shots=[shot61(x,z,{mine:true})]; row.friend=signs().length;
        FightView.reset(); game.shots=[shot61(x,z,{t:.2})]; row.short=signs().length;
        game.shots=[shot61(x,z)]; Object.assign(game.shots[0],{dx:-game.shots[0].dx,dz:-game.shots[0].dz}); row.leaving=signs().length;
        game.shots=[shot61(x,z)]; Object.assign(game.shots[0],{dx:z/d,dz:-x/d}); row.past=signs().length;
        game.shots=[shot61(x/8,z/8)]; row.seen=signs().length;
        Land.blocked=()=>true; game.shots=[shot61(x,z)]; row.wall=signs().length; Land.blocked=()=>false;
        out.push(row); } } finally { Land.blocked=blocked; }
      return out; }""", AROUND)
    assert sum(r["off"] for r in got) >= 5, got
    for r in got:
        assert r["n"] == (1 if r["off"] else 0), r
        assert not (r["friend"] or r["short"] or r["leaving"] or r["past"] or r["seen"] or r["wall"]), r
        if r["n"]:
            turn = r["got"]["a"] - r["want"]
            assert abs(math.atan2(math.sin(turn), math.cos(turn))) < .02, r
            assert r["inside"] and r["buttons"] and r["hero"] > 45, r


@pytest.mark.parametrize("chapter,kind,extra", [
    (1, "halla", {}), (3, "kehraaja", {}), (6, "ulappa", {}), (9, "salpa", {}), (3, "louhi", {"move": "fan"})])
def test_a_thrower_outside_the_picture_is_shown_while_it_draws_back(page, chapter, kind, extra):
    """C6: the sign comes with the wind-up and goes on as the shot's. Other blows and sleepers get none.
    In chapter 1 the dodge button lights up for it as for a thrower in the picture."""
    fight54(page)
    page.evaluate(SHOTS)
    got = page.evaluate("""async([n,kind,extra])=>{ await Chapters.load(n); const kinds={...KIND,...Chapters.get(n)?.enemies}; const h=game.heroes[0],permits=Land.permits,blocked=Land.blocked; calm61();
      const foe=e=>Object.assign({kind,life:9,x:h.x+9,z:h.z,x0:h.x+9,z0:h.z,hp:50,maxHp:50,awake:true,st:'wind',t:.6,t0:.6,dx:-1,dz:0,a:0},extra,e);
      const one=e=>{ Object.assign(KIND,kinds); FightView.reset(); game.shots=[]; game.foes=[foe(e)]; return signs(); };
      Land.permits=()=>true; Land.blocked=()=>false;
      try { const wind=one({}), out={wind:wind.length,rest:one({st:'rest'}).length,dead:one({hp:0}).length,asleep:one({awake:false}).length,
          other:kind==='louhi'?one({move:'dive'}).length:0, near:one({x:h.x+1.5}).length};
        one({}); game.foes=[foe({st:'rest'})]; game.shots=[shot61(8.4,0)]; const thrown=signs();
        out.thrown=thrown.length; out.jump=Math.hypot(thrown[0].x-wind[0].x,thrown[0].y-wind[0].y);
        // Chapter one's red arrow and the sign never say the same thing twice.
        one({}); out.marks=FightView.markers(h).marks.length; const was=game.chapter; game.chapter=n; one({t:.4}); out.dodge=FightView.markers(h).dodge; game.chapter=was;
        WorldLink.silence=()=>.4; out.old=signs().length; WorldLink.silence=()=>0;
        return out;
      } finally { Land.permits=permits; Land.blocked=blocked; } }""", [chapter, kind, extra])
    assert got.pop("jump") < 12, got
    assert got == dict(wind=1, rest=0, dead=0, asleep=0, other=0, near=0, thrown=1, marks=1, old=0,
                       dodge=chapter == 1), got


def test_many_shooters_share_at_most_four_signs(page):
    """C7: near ways share one sign, the shot that lands first is kept, and no two signs touch."""
    fight54(page)
    page.evaluate(SHOTS)
    got = page.evaluate("""()=>{ const blocked=Land.blocked; Land.blocked=()=>false; try { calm61(); const out={};
      game.shots=[shot61(9,0),shot61(9,1),shot61(9.5,-1)]; out.fan=signs().length;
      game.shots=Array.from({length:12},(_,i)=>shot61(Math.sin(i*TAU/12)*(i%2?11:10.5),Math.cos(i*TAU/12)*(i%2?11:10.5))); const s=signs(); out.many=s.length;
      out.gap=Math.min(...s.flatMap((a,i)=>s.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y)))); return out; } finally { Land.blocked=blocked; } }""")
    assert got["fan"] == 1 and got["many"] == 4 and got["gap"] >= 20, got


@pytest.mark.parametrize("delay", [0, 80, 200, -1])
@pytest.mark.parametrize("side,width,height", [
    ((1, 0), 360, 740), ((-1, 0), 360, 640), ((0, 1), 740, 360), ((0, -1), 740, 360)], ids=["right", "left", "below", "above"])
def test_there_is_time_to_dodge_from_the_sign(site, context, delay, side, width, height):
    """C1: a real frost spirit throws from outside; rolling .35 s after the shard shows in the sign always saves the hero.
    The view may lean to the spirit (v68): then the spirit and its shard in the picture are the warning.
    Before that a roll is too early, as with a thrower in the picture: it takes aim until it throws."""
    p = open_game(site, context, save(q=4), simulate=False)
    p.set_viewport_size(dict(width=width, height=height))
    delayed_world(p, delay)
    p.click("#go")
    p.wait_for_function("!!window.player")
    got = p.evaluate("""([sx,sz])=>{ const w=sim.place('maa'),P=player.h,blocked=Land.blocked,see=G3D.project; Land.blocked=()=>false; let last,sign=null,shard=null,hurt=null,thrown=false;
      const mk=FightView.markers; FightView.markers=(...a)=>last=mk(...a); w.foes.length=0; for(let i=0;i<90;i++) network();
      const runs=[]; try { for(const roll of [false,true]) { sign=shard=hurt=null; thrown=false; P.hp=P.maxHp=100; P.hurt=0;
        const x=P.x,z=P.z,gap=sz?11:7.3,f=Object.assign(newFoe('halla',x+sx*gap,z+sz*gap,1),{awake:true,st:'chase',t:.4},sz?{st:'wind',t:.9,t0:.9}:{});
        w.foes.splice(0,w.foes.length,f); w.shots.length=0; const f0={x:f.x,z:f.z};
        for(let i=0;i<300;i++) { if(f.st==='chase' && thrown) f.t=9; if(f.st==='rest') thrown=true; Object.assign(f,f0);
          network(); const r=roll && shard!==null && i>=shard+21 && i<shard+23;
          WorldLink.tick({mx:r?-sz||0:0,mz:r?sx:0,dodge:r},1/60); if(game.fx.length) happened(); WorldLink.draw(); G3D.draw(game,1/60,performance.now()); hud(1/60,true);
          const inside=o=>{ const q=o && see(o.x,1,o.z); return !!q && FightFrame.shown(q[0],q[1],6,6); }, wind=game.foes.find(o=>o.kind==='halla' && o.st==='wind');
          if(sign===null && (last?.marks.some(m=>m.shot) || inside(wind))) sign=i;
          if(shard===null && (last?.marks.some(m=>m.shot && m.thrown) || game.shots.some(inside))) shard=i;
          if(hurt===null && P.hp<100) hurt=i; }
        runs.push({sign,shard,hurt,hp:P.hp,thrown}); w.foes.length=0; for(let i=0;i<60;i++) network(); }
      } finally { Land.blocked=blocked; } return runs; }""", list(side))
    still, rolled = got
    assert still["thrown"] and still["hurt"] is not None, got
    assert still["sign"] is not None, got
    print("seconds from the sign to the hit", (still["hurt"] - still["sign"]) / 60, (still["hurt"] - still["shard"]) / 60)
    assert still["hurt"] - still["sign"] >= 60, got
    assert rolled["hurt"] is None, got
    assert not p.errors


# ---- Controls on snow ----
@SIZES
def test_the_stick_and_the_charges_read_on_snow(page, width, height):
    """E1-E3: rims inside the old circles, one full third for each use, no number, and no second ring anywhere (v64)."""
    fight54(page, width, height)
    page.evaluate(SHOTS)
    got = page.evaluate("""()=>{ calm61(); const h=game.heroes[0],out={rings:[]}; game.fire=true;
      const b=buttons().find(b=>b.id==='cast'),arc=cx.arc,fill=cx.fillText; let arcs=[],words=[];
      const look=f=>{ arcs=[]; words=[]; cx.arc=function(x,y,r,a,e){ const m=cx.getTransform(); arcs.push([m.e/m.a+x,m.f/m.d+y,r,a,e]); return arc.call(this,x,y,r,a,e); };
        cx.fillText=function(t,...a){ words.push(String(t)); return fill.call(this,t,...a); }; try { f(); } finally { cx.arc=arc; cx.fillText=fill; } };
      for(const word of [0,.5,1,1.5,2,3]) { h.word=word; look(()=>hud(1/60,true));
        const parts=arcs.filter(a=>a[0]===b.x && a[1]===b.y && a[2]<b.r && a[4]-a[3]<2);
        out.rings.push([parts.length-3,+parts.reduce((n,a)=>n+a[4]-a[3],0).toFixed(3)]);
        if(words.some(w=>/^\\d$/.test(w))) out.number=word; }
      stick={id:1,x0:90,y0:H-110,x:120,y:H-130}; look(()=>hud(1/60,true));
      out.stick=[[90,H-110],[120,H-130]].map(([x,y])=>Math.max(...arcs.filter(a=>a[0]===x && a[1]===y).map(a=>a[2])));
      // White snow and black night: both show a rim against what is round it.
      const at=(x,y)=>{ const d=cx.getImageData(Math.round(x*c.width/W),Math.round(y*c.height/H),1,1).data; return [d[0]+d[1]+d[2],d[3]]; };
      out.dark=at(90,H-110+STICK*1.25-1.25); out.pale=at(90,H-110+STICK*1.25-3.75); stick=null;
      return out; }""")
    third = 2 * math.pi / 3 - .2
    want = [0, .5, 1, 1.5, 2, 3]
    assert [n for n, _ in got["rings"]] == [0, 1, 1, 2, 2, 3], got
    for (_, length), word in zip(got["rings"], want):
        assert abs(length - third * (3 + word)) < .01, got
    assert "number" not in got, got
    assert got["stick"] == [57.5, 22], got
    assert got["dark"][0] < 200 and got["pale"][0] > 600 and got["dark"][1] > 180, got


# ---- What Astra saw in v60's elk fight ----
def test_the_charge_has_no_arrow_against_its_way(page):
    """The lane and the ways to step tell of a charge in sight. The arrow is for an elk that is not in sight."""
    fight54(page)
    got = page.evaluate("""()=>{ fresh(0,-5,{st:'wind',move:'charge',t:.6,t0:1.5}); view(30); const h=game.heroes[0],f=game.foes[0];
      Object.assign(f,{dx:0,dz:1}); const n=()=>FightView.markers(h,f).marks.filter(m=>!m.star).length; const out={seen:n()};
      f.move='stomp'; out.stomp=n(); f.move='charge';
      const p=G3D.project; try { const foot=p(h.x,0,h.z); G3D.project=(x,y,z)=>x===h.x&&z===h.z?foot:[-20,foot[1]]; out.away=n(); } finally { G3D.project=p; } return out; }""")
    assert got == dict(seen=0, stomp=0, away=1), got


def test_the_side_arrows_leave_out_a_tree_and_another_attacker(page):
    """Both ways when both are open, one when the other is not, and none into walls on both sides."""
    fight54(page)
    got = page.evaluate("""()=>{ fresh(0,-5,{st:'wind',move:'charge',t:.2,t0:1.5}); view(30); const h=game.heroes[0],f=game.foes[0];
      Object.assign(f,{dx:0,dz:1,lane:null}); const solid=Land.blocked,permits=Land.permits; Land.permits=()=>true;
      const n=()=>{ const move=cx.moveTo; let k=[]; cx.moveTo=function(x,y){ if(y===0 && Math.abs(x)===42) k.push(Math.sign(x)); return move.call(this,x,y); }; try { elkLesson(f,h); } finally { cx.moveTo=move; } return k.join(); };
      const out={}; try { Land.blocked=()=>false; out.open=n();
        Land.blocked=(g,l,x)=>x>Math.floor(h.x/CELL); out.tree=n(); Land.blocked=()=>true; out.walls=n(); Land.blocked=()=>false;
        const wolf=Object.assign(newFoe('susi',h.x+5,h.z,1),{life:77,awake:true,st:'wind',t:.3,t0:.5,dx:-1,dz:0}); game.foes.push(wolf); out.along=n();
        Object.assign(wolf,{x:h.x+2.2,z:h.z-4,dx:0,dz:1}); out.wolf=n(); wolf.hp=0; out.dead=n(); } finally { Land.blocked=solid; Land.permits=permits; } return out; }""")
    assert got["open"] == got["dead"] == "-1,1" and got["walls"] == "", got
    # The first way is the hero's right hand when the elk comes from above: x grows to the other side.
    assert got["tree"] == got["wolf"] and len(got["tree"].split(",")) == 1, got


def test_the_name_sign_glides_and_leaves_an_elk_in_plain_sight(page):
    """A thumb beside the elk neither pins the name to the edge nor throws it across the picture."""
    fight54(page)
    got = page.evaluate("""()=>{ const out={over:0,pinned:0,far:0}; fresh(-1.5,2.5,{st:'stun',t:9,t0:9}); view(60); const h=game.heroes[0],f=game.foes[0],b=G3D.elkBounds(f);
      stick={id:1,x0:b.x-b.w-STICK*1.25-10,y0:b.y+20,x:b.x-b.w-STICK*1.25-10,y:b.y+20}; FightView.reset(); FightView.markers(h,f);
      const icon=FightView.markers(h,f).icon; out.icon=!!icon && !icon.pinned; stick=null;
      // Off the picture, with the thumb coming and going.
      FightView.reset(); const p=G3D.project,e=G3D.elkBounds; let last=null; G3D.elkBounds=()=>null; const foot=p(h.x,0,h.z);
      try { for(let i=0;i<60;i++) { game.t+=1/60; G3D.project=(x,y,z)=>x===h.x&&z===h.z?foot:[-40+i*.2,H*.62+i*.5];
          stick=i%20<10?{id:1,x0:70,y0:H*.62,x:70,y:H*.62}:null; const m=FightView.markers(h,f).icon; if(last && m) out.far=Math.max(out.far,Math.hypot(m.x-last.x,m.y-last.y)); last=m; } } finally { G3D.project=p; G3D.elkBounds=e; stick=null; }
      return out; }""")
    assert got["icon"], got
    assert got["far"] < 140, got
