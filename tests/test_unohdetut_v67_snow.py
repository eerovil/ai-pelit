"""Snow, trodden paths, the elk's trail and the hero's own steps (#1014, acceptance B1-B6)."""
import io
import statistics

import pytest
from PIL import Image

from test_unohdetut_v67 import SCENE56, open_game, save, start

pytestmark = pytest.mark.games("unohdetut")


@pytest.fixture
def play(site, context):
    p = open_game(site, context, save(q=5, open=True), {"width": 360, "height": 740})
    start(p)
    p.evaluate(SCENE56)
    p.evaluate("game.heroes[0].path.danger=false")
    yield p
    assert not p.errors


# Leaves only the ground and the shadows drawn on it, also the thrown ones when asked.
BARE = """(shadows=false)=>{
  root56.traverse(o=>{
    if(!o.isMesh && !o.isPoints && !o.isSprite) return;
    const ground=o.receiveShadow && o.geometry?.type==='PlaneGeometry';
    const shade=o.isInstancedMesh && o.material.map && o.material.opacity<.5;
    if(!ground && !shade && !(window.KEEP||[]).includes(o)) {
      if(!shadows) return o.layers.set(9);
      o.material=o.material.clone();
      o.material.colorWrite=o.material.depthWrite=false;
    }
  });
  document.querySelectorAll('body *').forEach(o=>{ if(o.id!=='g') o.style.visibility='hidden'; });
}"""


def luminance(c):
    f = [(v / 255 / 12.92 if v <= 10 else ((v / 255 + .055) / 1.055) ** 2.4) for v in c]
    return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]


def ratio(a, b):
    a, b = luminance(a), luminance(b)
    return (max(a, b) + .05) / (min(a, b) + .05)


def shot(p):
    return Image.open(io.BytesIO(p.screenshot())).convert("RGB")


def test_b1_the_path_stands_out_more_than_any_shadow(play):
    path_stands_out(play, 2)


def path_stands_out(p, least):
    seen = 0
    for x, z in [(8, -5), (8, -12), (13, -14), (12, -20), (8, -26), (8, -44), (6, -50), (14, -56)]:
        p.evaluate("([x,z])=>view(x,z)", [x, z])
        p.evaluate(BARE, True)
        p.evaluate("()=>{G3D.draw(game,.001,performance.now());}")
        im = shot(p)
        spots = p.evaluate("""([x,z])=>{
          const out={path:[],snow:[]};
          // Snow has no path beside it, and a path goes on to both sides.
          for(let i=x-4;i<=x+4;i++) for(let j=z-7;j<=z+7;j++) {
            const kind=Land.tile(i,j); if(kind!==',' && kind!=='.') continue;
            let same=0; for(let a=-1;a<2;a++) for(let b=-1;b<2;b++) if(kind===',' || !a || !b) same+=Land.tile(i+a,j+b)===',';
            if(kind===','?same<3:same>0) continue;
            const q=G3D.project(mid(i),0,mid(j));
            if(q && q[0]>6 && q[0]<W-6 && q[1]>6 && q[1]<H-6) out[kind===','?'path':'snow'].push(q.slice(0,2));
          }
          return out; }""", [x, z])
        level = {k: [im.getpixel((round(a), round(b))) for a, b in v] for k, v in spots.items()}
        if len(level["path"]) < 3 or len(level["snow"]) < 3:
            continue
        mid = lambda cs: tuple(statistics.median(c[i] for c in cs) for i in range(3))
        snow = mid(level["snow"])
        path = ratio(mid(level["path"]), snow)
        worst = max(ratio(c, snow) for c in level["snow"])
        print(p.evaluate("G3D.info().shadows"), "B1", x, z, len(level["path"]), len(level["snow"]), round(path, 2), round(worst, 2))
        seen += 1
        # In v61 a path was 1.76-1.90 against its snow, and the worst shadow on the snow 1.31.
        assert path >= least and worst <= 1.2, (x, z, path, worst)
    assert seen >= 3


def test_b1_no_drawn_shadow_lies_on_a_path(play):
    got = play.evaluate("""()=>{
      let on=0,all=0;
      for(let z=-4;z>-36;z-=5) for(const x of [2,8,14]) {
        view(x,z);
        root56.traverse(o=>{
          if(!o.isInstancedMesh || !o.material.map || !(o.material.opacity<.5)) return;
          const m=new o.matrixWorld.constructor(),v=o.position.clone();
          for(let i=0;i<o.count;i++) {
            all++; o.getMatrixAt(i,m);
            for(const [a,b] of [[0,0],[0,-.35],[0,.35],[-.25,.3],[.25,.3]]) {
              v.set(a,0,b).applyMatrix4(m);
              if(Land.tile(Math.floor(v.x/CELL),Math.floor(v.z/CELL))===',') on++;
            }
          }
        });
      }
      return {on,all}; }""")
    print(got)
    assert got["all"] > 50 and got["on"] == 0, got


def test_b4_a_print_stands_out_from_what_it_is_pressed_into(play):
    p = play
    found = []
    for x, z in [(8.5, -39), (6, -47), (24, -44), (8, -56)]:
        p.evaluate("([x,z])=>view(x,z)", [x, z])
        p.evaluate(BARE)
        draw = "()=>G3D.draw(game,.0001,performance.now())"
        p.evaluate(draw)
        without = shot(p)
        n = p.evaluate("""()=>{ let n=0; root56.traverse(o=>{
          if(o.isMesh && o.material.polygonOffset && o.material.vertexColors && !o.material.map ) { o.layers.set(0); n++; } });
          return n; }""")
        p.evaluate(draw)
        printed = shot(p)
        at = p.evaluate("""()=>ElkTrail.prints.filter(([x,z])=>!ElkTrail.crust(x,z)).map(([x,z])=>G3D.project(x,0,z)).filter(q=>
          q && q[0]>20 && q[0]<W-20 && q[1]>20 && q[1]<H-20)""")
        for q in at:
            marks = []
            for i in range(-11, 12):
                for j in range(-11, 12):
                    xy = (round(q[0]) + i, round(q[1]) + j)
                    a, b = printed.getpixel(xy), without.getpixel(xy)
                    if luminance(a) < luminance(b) * .97:
                        marks.append(ratio(a, b))
            if len(marks) > 8:
                found.append(statistics.median(marks))
        print("B4", x, z, n, len(at), [round(f, 2) for f in found[-len(at):]])
    print("B4 all", min(found), statistics.median(found))
    # In v61 the faintest print was 1.18 against its ground and the middle one 1.25.
    assert len(found) > 20 and min(found) > 1.5 and statistics.median(found) > 2


def test_b3_the_elks_prints_are_even_and_smaller_than_the_hero(play):
    got = play.evaluate("""()=>{
      const gaps=[]; let last;
      for(const path of ElkTrail.routes) {
        // The prints of a route follow each other in the list, so any longer gap would show here.
        const near=ElkTrail.prints.filter(([x,z])=>path.some(s=>{
          const d=clamp((x-s.x)*s.dx+(z-s.z)*s.dz,0,s.len); return Math.hypot(x-s.x-s.dx*d,z-s.z-s.dz*d)<.3; }));
        gaps.push(Math.max(...near.slice(1).map((p,i)=>Math.hypot(p[0]-near[i][0],p[1]-near[i][1]))));
        const first=path[0], end=path.at(-1);
        gaps.push(Math.min(...near.map(p=>Math.hypot(p[0]-first.x,p[1]-first.z))));
        gaps.push(Math.min(...near.map(p=>Math.hypot(p[0]-end.x-end.dx*end.len,p[1]-end.z-end.dz*end.len))));
      }
      return {gaps,size:Math.max(...ElkTrail.prints.map(p=>p[2])),n:ElkTrail.prints.length}; }""")
    print(got)
    assert max(got["gaps"]) <= 2, got
    # The two halves are .6 m across at size 1, and the hero .84 m.
    assert got["size"] * .62 < .84, got


def test_b5_own_steps_fade_and_stay_out_of_fights(play):
    got = play.evaluate("""()=>{
      const h=game.heroes[0], out={}, at=(x,z,dt=1/60)=>{ h.x=x; h.z=z; G3D.draw(game,dt,performance.now()); };
      const steps=()=>G3D.motion().winter.steps;
      game.foes.length=0; game.shots.length=0; h.hurt=h.swing=0;
      view(8,-12); game.foes.length=0;
      const x0=h.x,z0=h.z;
      at(x0,z0); out.still=steps().length;
      for(let i=1;i<=110;i++) at(x0,z0+i*.07);
      out.walked=steps();
      // A fight takes the steps out of the way within a second, and they never brighten again.
      out.fades=[];
      h.swing=.3;
      for(let i=0;i<60;i++) { at(h.x,h.z); out.fades.push(steps().length); if(i===20) h.swing=0; }
      out.fight=steps().length;
      at(h.x,h.z); out.after=steps().length;
      for(let i=1;i<=400;i++) at(x0,z0+7.7+(i%2)*.07);
      out.count=steps().length;
      const x=h.x,z=h.z;
      for(let i=0;i<130;i++) at(x,z,.1);
      out.old=steps().length;
      for(let i=1;i<=60;i++) at(x0,z0+i*.07);
      at(x0+9,z0); out.jump=steps().length;
      return out; }""")
    print({**got, "walked": len(got["walked"])})
    w = got["walked"]
    assert got["still"] == 0 and 4 <= len(w) <= 6
    assert all((a["x"] - b["x"]) != 0 for a, b in zip(w, w[1:]))  # left, right, left
    assert got["fades"][0] > 0 and got["fades"] == sorted(got["fades"], reverse=True)
    assert got["fight"] == 0 and got["after"] == 0  # an old trail does not jump back
    assert got["count"] <= 24 and got["old"] == 0 and got["jump"] == 0


def test_b5_no_gap_where_an_enemy_lives(play):
    """The square an enemy is placed on is snow too: the hero's trail goes on across it."""
    got = play.evaluate("""()=>{
      const h=game.heroes[0]; view(21,-16); const x=h.x,z=h.z;
      for(let i=0;i<120;i++) { h.x=x; h.z=z-i*.07; game.foes.length=0; G3D.draw(game,1/60,performance.now()); }
      return {home:Land.tile(21,-18),z:G3D.motion().winter.steps.map(s=>s.z)}; }""")
    # A running step is about 1.7 long (#1028).
    assert got["home"] == "k" and len(got["z"]) >= 4, got
    assert max(a - b for a, b in zip(got["z"], got["z"][1:])) < 2, got


def test_b5_no_steps_on_water_ice_or_rock(play):
    got = play.evaluate("""()=>{
      const h=game.heroes[0], bad=[]; let n=0;
      for(const [x,z] of [[8,-28],[8.5,-31],[24,-41],[6,-44],[8,4]]) {
        view(x,z); game.foes.length=0; const x0=h.x,z0=h.z;
        for(let i=0;i<120;i++) {
          h.x=x0+3*Math.sin(i/9); h.z=z0-i*.07; game.foes.length=0;
          G3D.draw(game,1/60,performance.now());
        }
        for(const s of G3D.motion().winter.steps) {
          n++; const l=Land.tile(Math.floor(s.x/CELL),Math.floor(s.z/CELL));
          // The square of an open thicket is trodden snow (#1023).
          if(!('.,X'.includes(l) || LETTER[l]) || ElkTrail.crust(s.x,s.z)) bad.push([s.x,s.z,l]);
        }
      }
      return {n,bad}; }""")
    print(got)
    assert got["n"] > 20 and not got["bad"], got


def test_b2_the_prints_are_freed_with_their_ground(play):
    # The ground round the elk's trail is built again on every visit; nothing of the last one may stay.
    counts = play.evaluate("""()=>{
      const h=game.heroes[0], at=(x,z)=>{ h.x=mid(x); h.z=mid(z); for(let i=0;i<12;i++) G3D.draw(game,1/60,500); };
      const o=Land.origins.kyla, out=[];
      for(let i=0;i<8;i++) { at(o[0]+12,o[1]+9); at(8,-50); out.push(G3D.motion().geometries); }
      return out;
    }""")
    print(counts)
    assert counts[-1] <= counts[2], counts
