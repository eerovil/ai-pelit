"""Unohdetut v65 (#1023): the opening, old footprints, the pond, sparks, the guide tree and the evening light."""
import math

import pytest

from tests.test_unohdetut_v65 import SETUP55, STAGE58, fight54, first_steps, open_game, page, save, start  # noqa: F401
from tests.test_unohdetut_v65_view import HELP

pytestmark = [pytest.mark.alone, pytest.mark.games('unohdetut')]
SIZES = pytest.mark.parametrize('width,height', [(360, 740), (360, 640), (740, 360)])


@SIZES
def test_a1_the_story_opens_close_and_the_view_stands_still(site, context, width, height):
    """Hero and Lyyli large, whole and clear of the words, and one picture for both lines."""
    p = first_steps(site, context, {'width': width, 'height': height})
    p.evaluate("()=>{ for(let i=0;i<300 && Stage.opening!=='shown';i++) step(); step(90); }")
    look = """()=>{ const c=Stage.cast, h={x:c.hx,z:c.hz}, [u,v]=Land.origins.kyla, at=(x,y,z)=>G3D.project(x,y,z).slice(0,2);
      return {lyyli:at(c.x,1.9,c.z),foot:at(h.x,0,h.z),head:at(h.x,1.9,h.z),far:at((4+u)*CELL,0,(6+v)*CELL),
        words:$('speech').getBoundingClientRect().top, texts:$('words').textContent}; }"""
    first = p.evaluate(look)
    p.mouse.click(width / 2, height / 4)
    p.evaluate("step(60)")
    second = p.evaluate(look)
    print(first, second)
    assert first['texts'] != second['texts']
    assert math.dist(first['far'], second['far']) < 2
    for got in (first, second):
        tall = got['foot'][1] - got['head'][1]
        assert tall > (50 if width > height else 75), got
        assert all(10 < got[k][0] < width - 10 for k in ('head', 'lyyli')) and got['head'][1] > 40 and got['foot'][1] < got['words'], got
    assert not p.errors


@SIZES
@pytest.mark.parametrize('who,step', [('lyyli', 1), ('martta', 0), ('onni', 0), ('ilpo', 7)])
def test_a2_the_view_stands_still_through_a_whole_talk(site, context, who, step, width, height):
    """A line of two rows and a line of three have the same picture above them."""
    p = open_game(site, context, save(q=4), {'width': width, 'height': height})
    start(p)
    p.evaluate(SETUP55)
    p.evaluate(STAGE58)
    got = p.evaluate("""([id,step])=>{
      const s=SPOTS.find(s=>s.id===id), save={sword:step>3,fire:step>4,open:step>5}, x=s.x*CELL, z=s.z*CELL+1.7;
      put(x,z,{save,step}); run(6); startTalk(id); run(40);
      const out=[];
      for(let i=0;i<lines.length;i++) {
        lineAt=i; $('words').textContent=lines[i][1]; $('who').textContent=NAMES[lines[i][0]]||''; run(10);
        out.push([...G3D.project(x,0,z-4),...G3D.project(x+2,0,z)]);
      }
      return out; }""", [who, step])
    print(who, len(got))
    assert max(abs(a - b) for row in got for a, b in zip(row, got[0])) < 2, got
    assert not p.errors


# The hero strikes with the real sweep of the sword. One row for each new flash.
STRIKE = """([dx,dz,elk,combo])=>{
  fresh(dx,dz,{hp:900,...elk}); view(40);
  const f=game.foes[0], h=game.heroes[0], out=[];
  WorldLink.live=()=>true;
  Object.assign(h,{a:Math.atan2(f.x-h.x,f.z-h.z),swingId:'s'+Math.random(),combo,comboT:.75,swing:HERO.hit,
    attack:{kind:1,damage:10,reach:0,fx:0}});
  let was=0;
  for(let i=0;i<30;i++) {
    h.swing=Math.max(0,h.swing-1/60);
    const before=G3D.motion().blade; view();
    const {sparks,blade}=G3D.motion();
    if(sparks.length>was) {
      const s=sparks[sparks.length-1], near=[before,blade].filter(Boolean).map(([a,b])=>{
        const d=b.map((v,i)=>v-a[i]), k=clamp(d.reduce((t,v,i)=>t+v*(s[i]-a[i]),0)/d.reduce((t,v)=>t+v*v,0),0,1);
        return Math.hypot(...a.map((v,i)=>v+d[i]*k-s[i])); });
      out.push({blade:Math.min(...near),y:s[1],mid:Math.hypot(s[0]-f.x,s[2]-f.z)});
      // The world's word about the same blow comes later, and shows nothing new.
      G3D.fx(['hit',f.x,f.z,10,false,{life:f.life,cue:h.swingId}]);
    }
    was=G3D.motion().sparks.length;
  }
  return out;
}"""


@pytest.mark.parametrize('name,dx,dz,elk', [
    ('head', 0, -2.3, {}), ('head from the left', -1.6, -1.6, {}), ('head from the right', 1.6, -1.6, {}),
    ('flank', 2.3, 0, {'a': 0, 'dx': 0, 'dz': 1}), ('rump', 0, -2.3, {'a': math.pi, 'dx': 0, 'dz': -1}),
    ('bark', 0, -2.3, {'st': 'walk'}),
])
def test_f2_the_spark_is_where_the_sword_meets_the_elk(page, name, dx, dz, elk):
    fight54(page)
    far = []
    for combo in (0, 1, 2):
        got = page.evaluate(STRIKE, [dx, dz, elk, combo])
        print(name, combo, got)
        assert len(got) == 1, (name, combo, got)
        far.append(got[0]['blade'])
        # Beside the elk the third blow counts with the blade still up to 1.74 m off (25 tries).
        assert got[0]['blade'] < (1.9 if name == 'flank' else 1.4) and .4 < got[0]['mid'] < 2.3, (name, combo, got)
    # From the flank the blow counts before the blade has come all the way.
    assert sum(far) / 3 < (1.3 if name == 'flank' else .8), far


GUIDE = """()=>{
  window.turning=(dx,dz,elk={})=>{ fresh(dx,dz,{st:'wind',t:1.2,t0:1.2,...elk}); view(40); };
  // Where the target is drawn, and whether its words are.
  window.target=()=>{ let at=null, words=false; const fillText=cx.fillText, image=cx.drawImage;
    cx.fillText=function(t,x,y){ if(t==='◎') at=[x,y]; if(t==='Ohjaa kohti puuta') words=true; return fillText.apply(this,arguments); };
    cx.drawImage=function(i){ if(i.words?.includes('Ohjaa kohti puuta')) words=true; return image.apply(this,arguments); };
    try { hud(1/60) } finally { cx.fillText=fillText; cx.drawImage=image }
    return {at,words}; };
  // The elk turns after a hero who runs round it, up to the lock.
  window.windup=(dx,dz)=>{ turning(dx,dz); const out=[], f=game.foes[0], h=game.heroes[0];
    const x=h.x,z=h.z;
    for(let i=0;i<72;i++) {
      f.t=1.2-i/60; h.x=x+i*.05; const d=Math.hypot(h.x-f.x,h.z-f.z); f.dx=(h.x-f.x)/d; f.dz=(h.z-f.z)/d; f.a=Math.atan2(f.dx,f.dz);
      view(); out.push({...target(),t:f.t});
    }
    return out; };
}"""


@SIZES
def test_f3_one_tree_is_shown_for_a_whole_windup(page, width, height):
    """The target neither blinks nor changes its tree, and never stands without its words."""
    fight54(page, width, height)
    page.evaluate(GUIDE)
    page.evaluate("put(mid(8),mid(-60))")
    shown = 0
    for dx, dz in [(-3, -4), (3, -5), (0, -5), (-4, 0), (4, 2)]:
        got = page.evaluate("([x,z])=>windup(x,z)", [dx, dz])
        marks = [r['at'] is not None for r in got]
        changes = sum(a != b for a, b in zip(marks, marks[1:]))
        jumps = [math.dist(a['at'], b['at']) for a, b in zip(got, got[1:]) if a['at'] and b['at']]
        print(dx, dz, sum(marks), changes, round(max(jumps, default=0), 1))
        shown += any(marks)
        assert all(r['words'] for r in got if r['at'])
        assert not any(r['at'] for r in got if r['t'] < .34), 'locked'
        assert changes <= 2 and max(jumps, default=0) < 25, (dx, dz, marks)
    assert shown >= (2 if width > height else 4)


def test_f4_evening_falls_with_the_walk(page):
    """The same place has the same light; running through takes at least five seconds."""
    start(page)
    page.evaluate(HELP)
    got = page.evaluate("""()=>{
      const light=()=>{ const f=root0.fog.color; return [f.r,f.g,f.b]; };
      let scene; const make=AiPelitAsut3d.figure; let r; AiPelitAsut3d.figure=(...a)=>r??=make(...a); G3D.dress(null); draw(); AiPelitAsut3d.figure=make;
      while(r.parent) r=r.parent; window.root0=r;
      const at=z=>{ Object.assign(h,{x:mid(8),z}); h.move=1; };
      const run=(from,to,fps)=>{ const out=[]; at(from); game.generation++; for(let i=0;i<150;i++) draw();
        const step=Math.sign(to-from)*5/fps;
        for(let z=from;(to-z)*step>=0;z+=step) { at(z); draw(1/fps); out.push([z,...light()]); }
        return out; };
      const mouth=-33*CELL;
      return {mouth,south:run(mouth+40,mouth-40,60),slow:run(mouth+40,mouth-40,20),north:run(mouth-40,mouth+40,60)}; }""")
    def near(rows, z):
        return min(rows, key=lambda r: abs(r[0] - z))
    first, last = got['south'][0], got['south'][-1]
    span = math.dist(first[1:], last[1:])
    assert span > .02, (first, last)
    for z in range(-36, 37, 4):
        rows = [near(got[k], got['mouth'] + z) for k in ('south', 'slow', 'north')]
        assert max(math.dist(rows[0][1:], r[1:]) for r in rows) < .12 * span, (z, rows)
    part = [math.dist(first[1:], r[1:]) / span for r in got['south']]
    changing = [p for p in part if .01 < p < .99]
    print(span, len(changing) / 60)
    assert len(changing) / 60 >= 5
    assert max(abs(a - b) for a, b in zip(part, part[1:])) < .02


WALKS = """()=>{ const w=G3D.motion().walks(); return w.map(([x,z,a])=>{
  const i=Math.floor(x/CELL),j=Math.floor(z/CELL);
  return {x,z,a,tile:Land.tile(i,j),near:[-1,0,1].flatMap(u=>[-1,0,1].map(v=>Land.tile(Math.floor((x+u*.3)/CELL),Math.floor((z+v*.3)/CELL)))).join('')}; }); }"""


def test_c3_old_footprints_lead_somewhere(page):
    start(page)
    page.evaluate("()=>G3D.draw(game,.016,performance.now())")
    got = page.evaluate(WALKS)
    assert 150 < len(got) < 400
    assert not [g for g in got if '~' in g['near'] or g['tile'] not in ',.wsk']
    # Each group has the next one a step ahead or behind, so that nothing stands alone.
    def others(g):
        return sorted(math.dist((g['x'], g['z']), (o['x'], o['z'])) for o in got if o is not g)
    gaps = [others(g) for g in got]
    assert max(d[0] for d in gaps) <= 3, max(d[0] for d in gaps)
    # No second row right beside the first.
    assert min(d[0] for d in gaps) >= 1.2
    # Every print turns the way the next one lies. Ends and crossings are few.
    ahead = 0
    for g in got:
        for o in got:
            d = math.dist((g['x'], g['z']), (o['x'], o['z']))
            if o is g or d > 3:
                continue
            turn = math.atan2(o['x'] - g['x'], o['z'] - g['z']) - g['a']
            if abs(math.atan2(math.sin(turn), math.cos(turn))) < .6:
                ahead += 1
                break
    assert ahead / len(got) > .85, ahead / len(got)


STEPS65 = """()=>{
  let r; const make=AiPelitAsut3d.figure; AiPelitAsut3d.figure=(...a)=>r??=make(...a); G3D.dress(null); draw(); AiPelitAsut3d.figure=make;
  while(r.parent) r=r.parent;
  let mesh; r.traverse(o=>{ if(o.isInstancedMesh && o.geometry.type==='CircleGeometry' && o.instanceMatrix.count===24) mesh=o; });
  // How dark the hero's own steps are, all together. White multiplies away to nothing.
  window.dark=()=>{ let sum=0; if(mesh.visible) for(let i=0;i<mesh.count;i++) sum+=1-mesh.instanceColor.array[i*3]; return sum; };
  window.walkOn=(n,dt=1/60)=>{ for(let i=0;i<n;i++) { h.x+=(window.way||1)*5*dt; draw(dt); } };
  window.fresh65=()=>{ Object.assign(h,{x:mid(6),z:mid(10),hp:h.max}); delete h.path.danger; game.down=0; $('network').hidden=true; game.generation++; draw(); walkOn(90); return dark(); };
}"""


@pytest.mark.parametrize('dt', [1 / 60, 1 / 20])
def test_c1_own_steps_melt_away_in_danger_and_never_come_back(page, dt):
    start(page)
    page.evaluate(HELP)
    page.evaluate(STEPS65)
    got = page.evaluate("""dt=>{
      const before=fresh65(), line=[]; h.path.danger=1;
      for(let i=0;i<Math.round(1/dt);i++) { h.x-=.03; draw(dt); line.push(dark()); }
      delete h.path.danger; const after=[]; for(let i=0;i<20;i++) { draw(dt); after.push(dark()); }
      return {before,line,after}; }""", dt)
    print(got)
    line = [got['before'], *got['line']]
    assert line[0] > 1 and line[1] > .8 * line[0], 'not at once'
    assert all(b <= a + 1e-6 for a, b in zip(line, line[1:])) and line[-1] == 0
    assert not any(got['after'])


@pytest.mark.parametrize('cut', ['h.hp=0', 'game.down=1', 'game.generation++', 'h.x+=3', "$('network').hidden=false"])
def test_c2_a_fall_a_jump_or_a_lost_line_leaves_no_steps(page, cut):
    start(page)
    page.evaluate(HELP)
    page.evaluate(STEPS65)
    got = page.evaluate("cut=>{ const before=fresh65(); eval(cut); draw(); return [before,dark()]; }", cut)
    assert got[0] > 1 and got[1] == 0, got


def test_c4_own_steps_go_on_through_an_open_thicket(page):
    """On the way to the elk the hero crosses the square where the thicket stood."""
    start(page)
    page.evaluate(HELP)
    got = page.evaluate("""()=>{
      const pass=Land.passes[0]; game.foes=[]; game.open=true; game.q=6;
      Object.assign(h,{x:mid(8.5),z:mid(pass.z+2),move:1}); draw();
      for(let i=0;i<120;i++) { h.z-=5/60; draw(); }
      const z=G3D.motion().winter.steps.map(p=>p.z).sort((a,b)=>a-b), from=mid(pass.z)-CELL/2;
      return {square:z.filter(v=>v>from && v<from+CELL).length,
        gap:Math.max(...z.slice(1).map((v,i)=>v>from-.8 ? v-z[i] : 0)),n:z.length}; }""")
    print(got)
    assert got['square'] >= 3 and got['gap'] < 1.2, got


def test_d1_no_path_ends_at_land_that_has_not_come_yet(page):
    """The soft edge reads the squares round it. None of them can be unknown, so a block never changes later."""
    got = page.evaluate("""()=>{
      const out={paths:0,unknown:0,bad:[]};
      for(let x=-24;x<84;x++) for(let z=-84;z<48;z++) {
        const l=Land.tile(x,z); out.unknown+=l==='?';
        if(l!==',' || !['kyla','metsa','korpi'].includes(Land.region(x,z))) continue;
        out.paths++;
        for(let a=-2;a<=2;a++) for(let b=-2;b<=2;b++) if(Land.tile(x+a,z+b)==='?') out.bad.push([x,z]);
      }
      return out; }""")
    print(got['paths'], got['unknown'])
    assert got['paths'] > 100 and got['unknown'] > 100 and not got['bad'], got
