"""Unohdetut v69 (#1060): a way out looks like one, and a way still shut has something in it."""
import pytest

from test_unohdetut_v69_marks import SIZES, TOOLS, hero  # noqa: F401

pytestmark = pytest.mark.games("unohdetut")

# What stands across a way: rays at knee and breast height from one side to the other, one for
# each cell of its width. People, foes, flames and see-through things are not walls.
ACROSS = r"""()=>{
  const ray=new T69.Raycaster();
  const line=(x,z,side,reach)=>[.7,1.3].flatMap(y=>[1,-1].map(d=>{
    const from=new T69.Vector3(x-(side?d*reach*CELL:0),y,z-(side?0:d*reach*CELL)), dir=new T69.Vector3(side?d:0,0,side?0:d);
    ray.set(from,dir); ray.far=reach*2*CELL;
    return ray.intersectObject(scene69,true).filter(h=>{ for(let o=h.object;o;o=o.parent) if(!o.visible || o===figure69 || o.type==='SkinnedMesh' || o.isSkinnedMesh) return false;
      const m=[h.object.material].flat()[0]; return h.object.isMesh && Math.hypot(h.point.x-game.heroes[0].x,h.point.z-game.heroes[0].z)>1 && !m.transparent && m.type!=='ShaderMaterial'; }).map(h=>+h.point.z.toFixed(1)); })).flat();
  // Hit on both sides of the cell's middle: a thin post beside the hero is no wall.
  window.across69=(x,z,side,reach)=>[-.5,.5].every(o=>line(x+(side?0:o),z+(side?o:0),side,reach).length)?1:0;
}"""

WAYS = r"""async()=>{
  for(let n=2;n<=13;n++) await Chapters.load(n);
  const wall=(x,z)=>'?~#'.includes(Land.tile(x,z)) || SOLID.includes(Land.tile(x,z)) && Land.tile(x,z)!=='X', seen=new Map();
  for(let x=-30;x<=80;x++) for(let z=-660;z<=40;z++) for(const [a,b] of [[0,1],[1,0]]) {
    const p=Land.region(x,z), q=Land.region(x+a,z+b);
    if(p===q || wall(x,z) || wall(x+a,z+b)) continue;
    const key=[p,q,a].join('|'); if(!seen.has(key)) seen.set(key,[]); seen.get(key).push([x,z]);
  }
  const out=[];
  for(const [key,cells] of seen) { const groups=[];
    for(const c of cells) { const g=groups.find(g=>g.some(d=>Math.abs(c[0]-d[0])+Math.abs(c[1]-d[1])<3)); if(g) g.push(c); else groups.push([c]); }
    for(const g of groups) out.push([key,g]); }
  return out; }"""


@pytest.mark.parametrize("part", range(6))
def test_nothing_is_drawn_across_any_way(hero, part):
    p = hero()
    p.evaluate(ACROSS)
    ways = p.evaluate(WAYS)
    assert len(ways) >= 34
    bad = p.evaluate(r"""async ways=>{ const bad=[];
      for(const [key,cells] of ways) {
        const side=key.endsWith('|1'), [x,z]=cells[cells.length>>1], id=Land.region(x,z), [u,v]=Land.origins[id];
        await goto69(id,x-u+.5,z-v+.5,{chapter:13,q:Chapters.get(13).last-1}); beat69(20);
        const hits=cells.map(([x,z])=>across69(mid(x)+(side?CELL/2:0),mid(z)+(side?0:CELL/2),side,1.5));
        // A tree beside a forest path is no wall: two free cells side by side, or half of a narrow way.
        if(!hits.some((n,i)=>!n && hits[i+1]===0) && hits.filter(Boolean).length>cells.length/2) bad.push([key,cells[0],hits]);
      } return bad; }""", ways[part::6])
    assert not bad, bad


CAVE = "goto69('2:sydan',6.6,%s,{chapter:2,q:%d})"


def test_both_ends_of_the_cave_are_open_and_ice_stands_in_the_shut_one(hero):
    p = hero()
    p.evaluate(ACROSS)
    got = p.evaluate(r"""async()=>{
      const cells=[...AREAS['2:sydan'].map].flatMap((row,z)=>[...row].map((l,x)=>[l,x,z])).filter(c=>c[0]==='G');
      const last=AREAS['2:sydan'].map.length-1, see=(x,z)=>across69(mid(x),mid(z),false,1.2);
      const north=cells.filter(c=>c[2]===0), south=cells.filter(c=>c[2]===last), ends=()=>[north,south].map(e=>e.map(([,x,z])=>see(x,z)));
      const door=()=>{ let d; scene69.traverse(o=>{ if(o.userData.to && o.isMesh) d=o; }); return d; };
      const out={cells:[north.length,south.length]};
      await goto69('2:sydan',6.6,2.4,{chapter:2,q:0}); beat69(20); out.shut=ends(); out.door=door().visible;
      // The step north opens while the hero looks: it cracks for about a second, then it is gone.
      sim.change(player,()=>{ player.g.q=2; return true; }); walk69(0,0);
      out.cracking=[door().visible,door().scale.y]; beat69(45); out.gone=door().visible; out.open=ends();
      await goto69('2:sydan',7,10.4,{chapter:2,q:2}); beat69(20); await goto69('2:sydan',6.6,2.4,{chapter:2,q:2}); beat69(2); out.stays=door().visible;
      return out; }""")
    assert min(got["cells"]) >= 2, got
    assert got["door"] and all(got["shut"][0]) and not any(got["shut"][1]), got
    assert got["cracking"][0] and 0 < got["cracking"][1] <= 1 and not got["gone"], got
    assert not any(got["open"][0]+got["open"][1]) and not got["stays"], got


def test_the_shut_way_says_so_before_it_is_touched_and_once(hero):
    p = hero()
    got = p.evaluate(r"""async()=>{ const line='Jää sulkee tien. Kuuntele sydänkiveä.', out={}, said=[], old=say;
      const near=async(z,q)=>{ await goto69('2:sydan',7,z,{chapter:2,q}); Stage.settled(); };
      const step=()=>{ const n=[]; const p0=player.h.z; for(let i=0;i<60;i++) { sim.command(player,{...{}}); } return p0-player.h.z; };
      msg=''; await near(3.5,0); out.far=msg; msg=''; await near(1.45,0); out.near=msg; out.at=player.h.z/CELL;
      msg=''; msgT=0; for(let i=0;i<4;i++) walk69(0,.02); out.again=msg;
      await near(3.5,0); msg=''; msgT=0; await near(1.45,0); out.back=msg;
      await near(3.5,2); msg=''; msgT=0; await near(1.45,2); out.open=msg; return out; }""")
    line = "Jää sulkee tien. Kuuntele sydänkiveä."
    assert got["far"] != line and got["near"] == line and got["at"] > 1, got
    assert got["again"] != line and got["back"] == line and got["open"] != line, got


def test_the_squares_and_the_arrow_are_the_same_as_before(hero):
    """Only the picture changed: a shut way still stops the hero at its edge and an open one lets through."""
    p = hero()
    got = p.evaluate(r"""async()=>{ const out=[];
      for(const q of [0,2]) { await goto69('2:sydan',7,1.4,{chapter:2,q}); const n=Chapters.unlocked(player.g,'2:selka');
        for(let i=0;i<240 && Land.here(player.g)==='2:sydan';i++) { player.h.hp=player.h.maxHp; WorldLink.tick({mz:-1},1/60); if(i%6===0) { game.foes=[]; IlpoScene.frame(1/30); G3D.draw(game,1/30,performance.now()); } }
        out.push([n,Land.here(player.g)]); }
      return out; }""")
    assert got == [[False, "2:sydan"], [True, "2:selka"]], got


# The gates of chapter nine, the combs of chapter ten, the mill and the two gold tables stood on the path.
STOOD = [[52, -366], [52, -396], [52, -411], [51, -445], [51, -452], [51, -467], [51, -261], [51, -294], [51, -311]]


def test_what_stood_on_the_path_stands_beside_it(hero):
    p = hero()
    p.evaluate(ACROSS)
    got = p.evaluate(r"""async list=>{ const out=[]; for(let n=2;n<=13;n++) await Chapters.load(n);
      for(const [x,z] of list) { const id=Land.region(x,z+2), [u,v]=Land.origins[id];
        await goto69(id,x-u+.5,z+2-v+.5,{chapter:13,q:Chapters.get(13).last-1}); beat69(30); player.h.z+=9; beat69(3);
        out.push([x,z,Land.tile(x,z),across69(mid(x),mid(z),false,.9)]); }
      return out; }""", STOOD)
    assert not any(row[3] for row in got), got
