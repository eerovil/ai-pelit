"""Unohdetut v66 (#1026): dodge arrows that lead to safety, elk trees, wolves that take sides, hits that are easy to read."""
import pytest

from test_unohdetut_v68 import SCENE56, SETUP55, fight54, page, start  # noqa: F401  (page is a fixture)

pytestmark = pytest.mark.games("unohdetut")
SIZES = pytest.mark.parametrize("width,height", [(360, 740), (360, 640), (740, 360)])

# ways(): the arrows drawn just now, each as [ground x, ground z] of a step along it.
ARROWS = """
  window.lone=(dx=0,far=5,state={})=>{ fresh(0,-far,{st:'wind',move:'charge',t:.3,t0:1.5}); view(30);
    const h=game.heroes[0],f=game.foes[0]; Object.assign(f,{dx:0,dz:1,lane:null},state); h.x=f.x+dx; h.dodge=0; h.dodgeCd=0; return f; };
  window.ways=f=>{ const h=game.heroes[0], out=[], save=[cx.moveTo,cx.rotate]; let a=0;
    cx.rotate=function(b){ a+=b; return save[1].call(this,b); };
    cx.moveTo=function(x,y){ if(y===0 && Math.abs(x)===42) out.push(a+(x<0?Math.PI:0)); return save[0].call(this,x,y); };
    // The arrows hide when the server has been quiet for .35 s, and the first pictures here can take that long.
    game.stunReceived=performance.now();
    try { elkLesson(f,h); } finally { [cx.moveTo,cx.rotate]=save; }
    return out.map(b=>[Math.cos(b),Math.sin(b)]); };
  // Open ground all round, with chosen squares closed.
  window.ground=(closed,fn)=>{ const real=[Land.blocked,Land.permits]; Land.permits=()=>true; Land.blocked=(g,l,x,z)=>closed(x,z);
    try { return fn(); } finally { [Land.blocked,Land.permits]=real; } };
"""


def arrows(page, width=360, height=740):
    fight54(page, width, height)
    page.evaluate("()=>{" + ARROWS + "}")


@SIZES
def test_b2_the_arrow_shows_the_near_way_out(page, width, height):  # noqa: F811
    arrows(page, width, height)
    got = page.evaluate("""()=>ground(()=>false,()=>{ const out={};
      out.middle=ways(lone(0)); out.right=ways(lone(1.2)); out.left=ways(lone(-1.2)); out.clear=ways(lone(2.3)); return out; })""")
    assert sorted(round(x) for x, _ in got["middle"]) == [-1, 1], got
    # Off the middle only the near side is shown, and none once the hero is out of the way.
    assert [round(x) for x, _ in got["right"]] == [1] and [round(x) for x, _ in got["left"]] == [-1], got
    assert got["clear"] == [], got


def test_b3_no_arrow_without_a_safe_and_timely_way(page):  # noqa: F811
    arrows(page)
    got = page.evaluate("""()=>{ const out={}, n=(closed,dx=0,far=5,state={},hero={},more=[])=>ground(closed,()=>{ const f=lone(dx,far,state), h=game.heroes[0];
          Object.assign(h,hero); for(const m of more) game.foes.push(Object.assign(newFoe('susi',h.x+m.x,h.z+m.z,1),{life:'w'+m.x,awake:true},m.w)); return ways(f).map(w=>Math.round(w[0])).sort((a,b)=>a-b); });
      const open=()=>false, at=game.heroes[0], cell=x=>Math.floor(x/CELL);
      out.walls=n((x,z)=>Math.abs(x*CELL+CELL/2-at.x)>1.4);
      // The elk is 6 m away and running: only a roll gets out in time.
      out.roll=n(open,0,6,{st:'act',t:3}); out.late=n(open,0,6,{st:'act',t:3},{dodgeCd:.4}); out.rolling=n(open,0,5,{},{dodge:.2});
      // A wolf leaping along each side takes that side, also when it has just lost sight of the hero.
      const leap={st:'wind',t:.3,t0:.9,dx:0,dz:1};
      out.wolf=n(open,0,5,{},{},[{x:2.6,z:-4,w:leap}]); out.asleep=n(open,0,5,{},{},[{x:2.6,z:-4,w:{...leap,awake:false}}]);
      out.both=n(open,0,5,{},{},[{x:2.6,z:-4,w:leap},{x:-2.6,z:-4,w:leap}]);
      out.resting=n(open,0,5,{},{},[{x:2.6,z:-4,w:{...leap,st:'rest'}}]);
      // The near step is free, but the roll would end in the leap.
      out.end=n(open,0,5,{},{},[{x:3.6,z:-4,w:leap}]); out.foot=n(open,0,6,{},{dodgeCd:.6},[{x:3.6,z:-4,w:leap}]);
      // A shot that will reach the end of a roll takes that side; the hero's own and a spent one do not.
      const fly=more=>ground(open,()=>{ const f=lone(), h=game.heroes[0]; game.shots=[{x:h.x+3.4,z:h.z-4,dx:0,dz:1,v:6.5,t:2,...more}];
          try { return ways(f).map(w=>Math.round(w[0])).sort((a,b)=>a-b); } finally { game.shots=[]; } });
      out.shot=fly({}); out.own=fly({mine:true}); out.spent=fly({t:0});
      return out; }""")
    assert got["walls"] == got["late"] == got["rolling"] == got["both"] == [], got
    assert got["roll"] == got["resting"] == got["foot"] == got["own"] == got["spent"] == [-1, 1], got
    assert got["wolf"] == got["asleep"] == got["end"] == got["shot"] == [-1], got


def test_b1_following_an_arrow_never_ends_in_danger(page):  # noqa: F811
    """Every place across the lane, four directions, several moments: roll or walk as shown and stand outside."""
    arrows(page)
    got = page.evaluate("""()=>{ const out={shown:0,bad:[]};
      for(const [ux,uz] of [[0,1],[1,0],[-.6,.8],[0,-1]]) for(const far of [4,6,9]) for(const off of [-1.8,-1,-.4,0,.6,1.4]) for(const cd of [0,.5]) {
        const f=lone(0,far), h=game.heroes[0]; Object.assign(h,{x:f.x+ux*far-uz*off,z:f.z+uz*far+ux*off,dodgeCd:cd}); Object.assign(f,{dx:ux,dz:uz,lane:null});
        for(const [dx,dz] of ways(f)) { out.shown++; const at={x:h.x,z:h.z}; let t=0; const side=()=>Math.abs((at.x-f.x)*uz-(at.z-f.z)*ux);
          const due=f.t+contactAt(h.x-f.x,h.z-f.z,ux,uz,2)/14;
          while(side()<2 && t<2) { const v=!cd && t<.3?11:5; walk(game,at,dx*v/60,dz*v/60,HERO.r); t+=1/60; }
          if(t>due+1/60) out.bad.push([ux,far,off,cd,t,due]); } }
      return out; }""")
    assert got["shown"] > 100 and not got["bad"], got


# The whole drawn scene, for a look at single shapes.
ROOT = """()=>{ const make=AiPelitAsut3d.figure; let it; AiPelitAsut3d.figure=(...a)=>it=make(...a); G3D.dress(null); AiPelitAsut3d.figure=make;
  view(1); while(it.parent) it=it.parent; window.root=it;
  window.crash=(cx,cz,a,life)=>{ const t={x:mid(cx),z:mid(cz)}; G3D.fx(['crash',t.x+1.4*Math.sin(a),t.z+1.4*Math.cos(a),t,life]); view(3); return G3D.motion().winter.scars; };
  // Squares near the hero whose tree can be hit, by what stands there.
  window.woods=()=>{ const h=game.heroes[0],out={}; root.traverse(m=>{ if(!m.isInstancedMesh || !m.instanceColor) return;
    for(let i=0;i<m.count;i++) { const e=m.instanceMatrix.array.slice(i*16,i*16+16),cx=Math.floor(e[12]/CELL),cz=Math.floor(e[14]/CELL);
      if(e[12]!==mid(cx) || e[14]!==mid(cz) || Land.region(cx,cz)!=='korpi') continue; (out[m.geometry.uuid]??=[]).push([cx,cz]); } }); return Object.values(out); }; }"""


@SIZES
def test_a1_a_charge_marks_the_side_it_came_from(page, width, height):  # noqa: F811
    fight54(page, width, height)
    page.evaluate(ROOT)
    got = page.evaluate("""()=>{ fresh(0,-5); view(20); const h=game.heroes[0], out={kinds:0,wrong:[]};
      let life=100;
      // At the elk's clearing, and by the two landmark pines on the way there.
      for(const at of [null,[8,-41]]) { if(at) { game.foes=[]; Object.assign(h,{x:mid(at[0]),z:mid(at[1])}); view(20); }
      const kinds=woods(); out.kinds+=kinds.length; for(const cells of kinds) for(const a of [0,1.7,-1.7]) { const [cx,cz]=cells[0], s=crash(cx,cz,a,++life);
        if(s.length!==1 || s[0].x!==mid(cx) || Math.abs(s[0].a-a)>.01 || !s[0].bare) out.wrong.push([cx,cz,a,s]); } }
      return out; }""")
    assert got["kinds"] >= 5 and not got["wrong"], got


def test_a1_scars_stay_for_the_fight_and_no_longer(page):  # noqa: F811
    fight54(page)
    page.evaluate(ROOT)
    got = page.evaluate("""()=>{ fresh(0,-5); view(20); const [a,b]=woods().flat().slice(0,2), out={};
      const snowless=()=>{ let n=0; root.traverse(m=>{ if(m.isInstancedMesh && m.instanceColor && m.geometry.attributes.color) for(let i=0;i<m.count;i++) if(m.instanceColor.getZ(i)===0) n++; }); return n; };
      crash(...a,0,7); out.twice=crash(...a,0,7).length; out.sides=crash(...a,1.7,7).length; out.two=crash(...b,0,7).length; out.bare=snowless();
      out.next=crash(...b,0,8).length; out.healed=snowless();
      fresh(0,-5); view(3); out.gone=G3D.motion().winter.scars.length; out.snow=snowless(); return out; }""")
    assert got == dict(twice=1, sides=2, two=3, bare=2, next=1, healed=1, gone=0, snow=0), got


def test_a1_the_marks_cost_nothing_until_a_tree_is_hit(page):  # noqa: F811
    """Drawn empty, or with the material of the single shapes, they took 3 pictures a second on the Huawei."""
    fight54(page)
    page.evaluate(ROOT)
    got = page.evaluate("""()=>{ fresh(0,-5); view(20); const [a]=woods().flat(), all=[]; root.traverse(m=>{ if(m.isMesh) all.push(m); });
      const drawn=()=>all.filter(m=>m.visible && m.isInstancedMesh && m.instanceMatrix.count===12 && !m.frustumCulled && !m.instanceColor && m.receiveShadow && !m.castShadow);
      const out={before:drawn().length}; crash(...a,0,7); const [torn,...more]=drawn(); out.hit=torn?.count; out.more=more.length;
      out.shared=all.filter(m=>m!==torn && m.material===torn?.material).length;
      fresh(0,-5); view(3); out.after=drawn().length; return out; }""")
    assert got == dict(before=0, hit=1, more=0, shared=0, after=0), got


# A wolf's strip: how far it is bright, how far it is drawn, and how strong each part is.
STRIP = """()=>{ window.strip=(others=[],wolf={},hero={})=>{ fresh(0,40); const h=game.heroes[0]; Object.assign(h,{hp:h.maxHp},hero); game.others=others.map((o,i)=>({...structuredClone(h),id:'f'+i,hp:9,maxHp:9,x:h.x+o[0],z:h.z+o[1],...o[2]}));
    game.foes=[Object.assign(newFoe('susi',h.x,h.z-3,1),{life:31,awake:true,st:'wind',t:.2,t0:.9,dx:0,dz:1},wolf)]; view(2);
    let o; root.traverse(m=>{ if(m.visible && m.userData.set) o=m; }); if(!o) return null; const p=o.geometry.attributes.position,c=o.geometry.attributes.color,top=(a,b)=>{ let z=-9; for(let i=a;i<b;i++) z=Math.max(z,p.getZ(i)); return z-1.1; };
    return {length:top(0,16),bite:top(48,64),past:c.getW(0),near:c.getW(48),end:o.userData.sweep}; }; }"""


@SIZES
def test_c2_the_strip_is_strong_up_to_the_bite(page, width, height):  # noqa: F811
    fight54(page, width, height)
    page.evaluate(ROOT)
    page.evaluate(STRIP)
    got = page.evaluate("""()=>({ hero:strip(), aside:strip([],{x:game.heroes[0].x-3}), friend:strip([[0,-1.3]]), fallen:strip([[0,-1.3,{hp:0}]]), blank:strip([],{z:game.heroes[0].z-.6}), rest:strip([],{st:'rest'}) })""")
    hero = got["hero"]
    assert hero["length"] == pytest.approx(hero["end"], abs=.05) and hero["bite"] < hero["length"] - 1 and hero["near"] > .2 and hero["past"] > 0, got
    # A friend in front takes the bite; one who has fallen does not.
    assert got["friend"]["bite"] < hero["bite"] - .8 and got["fallen"]["bite"] == pytest.approx(hero["bite"], abs=.02), got
    assert got["aside"] is None or got["aside"]["near"] == 0 or got["aside"]["bite"] >= got["aside"]["length"] - .05, got
    assert got["blank"]["bite"] >= -.05 and got["rest"] is None, got


def test_c1_two_wolves_close_by_part_and_one_alone_circles_as_before(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{ fresh(0,-30); const h=game.heroes[0], wolf=(x,z,life)=>Object.assign(newFoe('susi',h.x+x,h.z+z,1),{life,awake:true,st:'chase',t:9});
      const run=foes=>{ game.foes=foes; const at=f=>Math.atan2(f.x-h.x,f.z-h.z), gap=()=>Math.abs(Math.atan2(Math.sin(at(foes[0])-at(foes[1]||foes[0])),Math.cos(at(foes[0])-at(foes[1]||foes[0]))));
        const from=gap(),start=at(foes[0]); for(let i=0;i<60;i++) for(const f of foes) { const d=Math.hypot(h.x-f.x,h.z-f.z)||1; FOE.susi(game,f,h,d,(h.x-f.x)/d,(h.z-f.z)/d,1/60,KIND.susi); f.t=9; } return [from,gap(),Math.abs(at(foes[0])-start)]; };
      return {two:run([wolf(-.4,-2.8,1),wolf(.4,-2.8,2)]),one:(()=>{ const a=wolf(.1,-2.8,3),b=wolf(.1,-2.8,3); run([a]); run([b,wolf(0,8,4)]); return Math.hypot(a.x-b.x,a.z-b.z); })()}; }""")
    assert got["two"][1] > got["two"][0] + .4 and got["one"] < .01, got


NUMBERS = """()=>{ window.digits=()=>{ const out=[],f=cx.fillText; cx.fillText=function(t,x,y,...a){ if(/^-?\\d+$/.test(t) && cx.font.startsWith('800 17px')) out.push([t,x,y]); return f.call(this,t,x,y,...a); }; try { hud(1/60,true); } finally { cx.fillText=f; } return out; }; }"""


@SIZES
def test_d1_the_number_stays_where_the_blow_landed(page, width, height):  # noqa: F811
    fight54(page, width, height)
    page.evaluate(NUMBERS)
    got = page.evaluate("""()=>{ fresh(0,-3,{hp:200}); view(20); const f=game.foes[0], h=game.heroes[0]; nums=[]; const at=[f.x,f.z+1];
      game.fx=[['hit',...at,24,0,{id:1,life:f.life,cue:1.2}]]; happened(); game.fx=[]; view(1); const a=digits()[0], n=nums[0], q=G3D.project(n.x,n.y+.45+(.8-n.t)*1.6,n.z);
      f.x+=2; f.st='rest'; f.t=2; view(1); const b=digits()[0], r=G3D.project(n.x,n.y+.45+(.8-n.t)*1.6,n.z);
      return {a,q,b,r,off:Math.hypot(n.x-at[0],n.z-at[1])}; }""")
    assert got["off"] < 1.6 and got["a"][0] == "24", got
    assert abs(got["a"][1] - got["q"][0]) < 60 and abs(got["b"][1] - got["a"][1] - (got["r"][0] - got["q"][0])) < 1.5, got


def test_d3_a_bar_flashes_once_for_a_confirmed_blow_only(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{ fresh(0,-3,{hp:200}); view(5); const h=game.heroes[0], old=bar, out={}; let white=0;
      bar=(...a)=>{ if(a[7]>0) white++; return old(...a); }; const look=(n=1)=>{ let k=0; for(let i=0;i<n;i++) { white=0; game.t+=1/60; hud(1/60,true); k+=white>0; } return k; };
      try { look(5); const f=game.foes[0], blow=()=>{ game.fx=[['hit',f.x,f.z,20,0,{id:1,life:f.life}]]; happened(); game.fx=[]; };
        f.hp-=20; out.guess=look(3); f.hp+=20; look(40);
        blow(); f.hp-=20; out.flash=look(60); out.after=look(30);
        f.hp+=30; out.heal=look(5); f.maxHp+=50; f.hp-=1; out.level=look(5);
        game.fx=[['ouch',h.x,h.z,3]]; happened(); game.fx=[]; h.hp-=3; out.me=look(60); h.hp=h.maxHp; out.woke=look(5);
      } finally { bar=old; } return out; }""")
    assert got["guess"] == got["after"] == got["heal"] == got["level"] == got["woke"] == 0, got
    assert 20 <= got["flash"] <= 32 and 20 <= got["me"] <= 32, got


@SIZES
def test_e1_the_notice_and_the_tracks_wait_for_the_way(page, width, height):  # noqa: F811
    page.set_viewport_size({"width": width, "height": height})
    start(page)
    page.evaluate(SETUP55)
    page.evaluate("resize()")
    page.evaluate("""()=>{ const pass=Land.passes[0],x=(pass.x+1)*CELL,z=mid(pass.z), shut={sword:true,fire:true,open:false},open={...shut,open:true};
      window.melt=(from,seen=true)=>{ put(x,z+from,{save:shut,step:Q.RISUT}); run(20); msg=''; msgT=0;
        put(x,z+from,{save:open,step:Q.HIRVI,fx:seen?[['burn',x,z]]:[],same:true}); }; }""")
    page.evaluate(ROOT.replace("view(1)", "run(1)"))
    got = page.evaluate("""()=>{ const tracks=()=>{ let n=0; root.traverse(m=>{ if(m.userData.ends && m.userData.way===0 && m.visible) n+=Math.min(m.geometry.drawRange.count,m.geometry.attributes.position.count); }); return n; };
      const out={}; melt(6); out.passable=!solidCell(game,Land.passes[0].x,Land.passes[0].z);
      const rows=[]; for(let i=0;i<110;i++) { run(1); rows.push([msg==='Risukko suli!' && msgT>0,tracks(),!$('tasks').classList.contains('slim')]); }
      out.early=rows.slice(0,rows.findIndex(r=>r[0])+60).some(r=>r[2]);
      out.told=rows.findIndex(r=>r[0])/30; out.first=rows.findIndex(r=>r[1]>0)/30; out.grows=rows.every((r,i)=>!i || r[1]>=rows[i-1][1]); out.steps=new Set(rows.map(r=>r[1])).size;
      for(let i=0;i<60 && !out.task;i++) { run(1); out.task=!$('tasks').classList.contains('slim'); } out.task||=rows.some(r=>r[2]); run(120); out.all=tracks();
      melt(6,false); run(3); out.unseen=[msg==='Risukko suli!',tracks()];
      melt(6); run(10); game.generation++; ElkTrail.reset(); run(80); out.stale=msg==='Risukko suli!';
      return out; }""")
    assert got["passable"] and 2.3 < got["told"] < 2.6 and got["first"] >= got["told"] - .05, got
    # The next task waits for the way and the notice, and then it comes.
    assert got["task"] and not got["early"], got
    assert got["grows"] and got["steps"] > 5 and got["unseen"][1] == got["all"] and not got["unseen"][0] and not got["stale"], got


@SIZES
def test_f1_the_brook_runs_under_the_boards_and_the_hero_steps_up(page, width, height):  # noqa: F811
    page.set_viewport_size({"width": width, "height": height})
    start(page)
    page.evaluate("resize()")
    page.evaluate(SCENE56)
    got = page.evaluate("""()=>{ const all=new Map(); view(8,-17); stand(all); const list=[...all.values()], ice=list.filter(o=>{ o.g.computeBoundingBox(); const b=o.g.boundingBox; return b.max.x-b.min.x>25; });
      const o=ice[0],b=o.g.boundingBox,at=x=>Land.tile(Math.floor((o.e[12]+x)/CELL),Math.floor((o.e[14]+0)/CELL));
      let hero; const h=game.heroes[0]; root56.traverse(m=>{ if(m.userData.joints && Math.hypot(m.position.x-h.x,m.position.z-h.z)<.01) hero=m; }); const ys=[], floor=[];
      for(let d=-5;d<=5;d+=.1) { h.x=o.e[12]-.58*d; h.z=o.e[14]+.81*d; G3D.draw(game,.016,performance.now()); ys.push(hero.position.y); floor.push(!solidCell(game,Math.floor(h.x/CELL),Math.floor(h.z/CELL))); }
      const near=[...all.values()].filter(p=>p.n!==o.n && p.g.boundingBox && p.cz===-17 && p.cx===8).length;
      return {n:ice.length,top:b.max.y,west:at(b.min.x),east:at(b.max.x),up:Math.max(...ys),ends:[ys[0],ys.at(-1)],jump:Math.max(...ys.map((y,i)=>i?Math.abs(y-ys[i-1]):0)),walk:floor.every(Boolean),near}; }""")
    assert got["n"] == 1 and got["top"] < .08 and got["west"] == got["east"] == "#" and got["walk"], got
    assert .05 < got["up"] < .08 and got["ends"] == [0, 0] and got["jump"] < .03, got


def test_a1_every_tree_that_can_stop_the_elk_is_the_red_pine(page):  # noqa: F811
    """And the pine stands nowhere else, so it always means the same thing."""
    fight54(page)
    page.evaluate(ROOT)
    got = page.evaluate("""()=>{ fresh(0,-5); view(20); const h=game.heroes[0], out={edge:0,pines:0,other:[],astray:[]};
      // The kinds that shake and lose their snow when hit, asked once from each kind.
      let life=300; const pine=new Set(), asked=new Set(), seen=new Map();
      const look=()=>root.traverse(m=>{ if(!m.isInstancedMesh || !m.instanceColor) return;
        for(let i=0;i<m.count;i++) { const e=m.instanceMatrix.array.slice(i*16,i*16+16),cx=Math.floor(e[12]/CELL),cz=Math.floor(e[14]/CELL);
          if(!['metsa','korpi'].includes(Land.region(cx,cz))) continue; const key=cx+','+cz; if(!seen.has(key)) seen.set(key,new Set());
          seen.get(key).add(m.geometry); if(e[12]!==mid(cx) || e[14]!==mid(cz) || asked.has(m.geometry) || Land.tile(cx,cz)!=='#') continue;
          asked.add(m.geometry); out.ask=[...(out.ask||[]),[cx,cz,m.geometry]]; } });
      game.foes=[]; for(let z=-70;z<=-3;z+=8) for(const x of [4,14]) { Object.assign(h,{x:mid(x),z:mid(z)}); game.generation++; view(25); look();
        for(const [cx,cz,g] of out.ask||[]) if(crash(cx,cz,0,++life).some(s=>s.bare)) pine.add(g); out.ask=[]; }
      const free=(x,z)=>Land.tile(x,z)!=='#' && Land.region(x,z)==='korpi';
      for(const [key,kinds] of seen) { const [cx,cz]=key.split(',').map(Number), is=[...kinds].some(g=>pine.has(g));
        if(Land.tile(cx,cz)==='#' && Land.region(cx,cz)==='korpi') { if([-1,0,1].some(a=>[-1,0,1].some(b=>free(cx+a,cz+b)))) { out.edge++; if(!is) out.other.push(key); } }
        else if(is) out.astray.push(key); }
      out.pines=pine.size; delete out.ask; return out; }""")
    print(got)
    assert got["pines"] == 5 and got["edge"] > 100 and not got["other"] and not got["astray"], got


def test_d2_the_swing_turns_to_what_it_hit(page):  # noqa: F811
    fight54(page)
    got = page.evaluate("""()=>{ const out=[]; for(const [k,[dx,dz]] of [[0,1.6],[1.6,0],[0,-1.6],[-1.6,0]].entries()) { fresh(0,-9,{st:'rest',t:9}); view(20);
        const h=game.heroes[0], f=Object.assign(newFoe('susi',h.x+dx,h.z+dz,1),{life:70+k,awake:true,st:'rest',t:9}); game.foes=[f]; view(5); h.move=0;
        const to=Math.atan2(dx,dz), off=()=>Math.abs(Math.atan2(Math.sin(G3D.motion().heading-to),Math.cos(G3D.motion().heading-to)));
        const swing=hit=>{ Object.assign(h,{a:to+.7,swing:0}); view(30); Object.assign(h,{swing:.3,swingId:'s'+k+hit,attack:{kind:0}});
          if(hit) G3D.fx(['hit',f.x,f.z,9,0,{id:900+k,life:f.life,cue:h.swingId}]); view(4); return off(); };
        out.push([swing(0),swing(1)]); } return out; }""")
    print(got)
    # A miss goes where it was aimed, a hit where it met something.
    assert len(got) == 4 and all(miss > .5 and hit < .2 for miss, hit in got), got


@SIZES
def test_d3_a_beaten_elk_hides_nobody_for_long(page, width, height):  # noqa: F811
    fight54(page, width, height)
    got = page.evaluate("""()=>{ const frames=who=>{ fresh(0,-9); view(20); const h=game.heroes[0], f=game.foes[0], at={x:f.x,z:f.z}; h.x=at.x+6; h.z=at.z+4; view(5);
        G3D.fx(['fell',at.x,at.z,'hirvi',f.life]); game.foes=[]; let n=0,back=0,moss=0;
        for(let i=0;i<300;i++) { if(who==='hero') Object.assign(h,{x:at.x+.5,z:at.z-1.6}); if(who==='friend') game.others=[{...structuredClone(h),id:'f',x:at.x+.5,z:at.z-1.6}];
          if(who==='wolf') game.foes=[Object.assign(newFoe('susi',at.x+.5,at.z-1.6,1),{life:88,awake:true,st:'rest',t:9})];
          view(1); const d=G3D.motion().dying[0]; if(!d) break; n++; if(d.lie<1 && d.moss>0) back++; if(d.moss>=1) moss++; }
        game.others=[]; game.foes=[]; return {n,back}; };
      return {none:frames(),hero:frames('hero'),friend:frames('friend'),wolf:frames('wolf')}; }""")
    print(got)
    alone = got.pop("none")
    # It is seen to go down first, whoever is there; then it goes about half a second sooner.
    assert alone["back"] == 0 and all(o["back"] == 0 and 20 <= alone["n"] - o["n"] <= 40 for o in got.values()), got
