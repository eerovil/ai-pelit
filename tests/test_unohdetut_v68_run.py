"""Unohdetut v67 (#1028): the hero really runs. Two gaits, blended by the speed the hero is drawn at."""
import math

import pytest

from tests.test_unohdetut_v68 import SCENE56, page, start  # noqa: F401

pytestmark = [pytest.mark.alone, pytest.mark.games('unohdetut')]

# Draws the hero at `speed(second)` in the direction (dx,dz), 60 pictures a second.
GAIT = """([kind,speed,seconds,dx,dz])=>{
  window.HOLD=true; view(8,-12); game.foes.length=0; game.shots.length=0;
  const h=game.heroes[0], v=new Function('s','return '+speed), rows=[], dt=1/60, x0=h.x, z0=h.z;
  if(kind>1) h.path.basic=kind;
  Object.assign(h,{swing:0,dodge:0,hurt:0,a:Math.atan2(dx,dz)});
  let far=0;
  for(let i=0;i<seconds*60;i++) {
    const now=v(i*dt); far+=now*dt; h.move=Math.min(1,now/HERO.speed); h.x=x0+dx*far; h.z=z0+dz*far;
    G3D.draw(game,dt,performance.now());
    const m=G3D.motion(); rows.push({x:h.x,z:h.z,gait:m.gait,steps:m.steps,soles:m.soles});
  }
  return {rows,speed:HERO.speed,kind:Saga.kind(h.path)};
}"""


def gait(p, kind=1, speed='HERO.speed', seconds=2.5, way=(0, 1)):
    start(p)
    p.evaluate(SCENE56)
    got = p.evaluate(GAIT, [kind, speed, seconds, *way])
    assert got['kind'] == kind and not p.errors
    return got


@pytest.mark.parametrize('kind', [1, 2, 3])
def test_a_run_has_long_steps_and_leaves_the_ground(page, kind):
    got = gait(page, kind)
    rows = got['rows'][60:]
    rate = (rows[-1]['steps'] - rows[0]['steps']) / (len(rows) / 60)
    low = [min(s[1] for s in r['soles']) for r in rows]
    print(rate, min(low), max(low), sum(y > .05 for y in low) / len(low))
    assert rows[-1]['gait'] > .99
    # The walk's short step at this speed would be over six a second.
    assert 2.5 <= rate <= 4.5
    assert .15 < sum(y > .05 for y in low) / len(low) < .7 and max(low) < .3
    assert min(low) > -.06


@pytest.mark.parametrize('speed,seconds', [('HERO.speed', 2.5), ('HERO.speed*.4', 3)])
@pytest.mark.parametrize('way', [(0, 1), (1, 0)])
def test_a_planted_foot_stays_where_it_landed(page, speed, seconds, way):
    rows = gait(page, 1, speed, seconds, way)['rows'][60:]
    # How fast the lower sole moves over the snow, whenever it is on it in two pictures running.
    slide = []
    for a, b in zip(rows, rows[1:]):
        foot = min((0, 1), key=lambda k: a['soles'][k][1] + b['soles'][k][1])
        (x, y, z), (u, v, w) = a['soles'][foot], b['soles'][foot]
        # The walk dips and rises a little over a foot that is down.
        if max(y, v) < (.025 if speed == 'HERO.speed' else .06):
            slide.append(math.hypot(u - x, w - z) * 60)
    slide.sort()
    going = math.dist((rows[0]['x'], rows[0]['z']), (rows[-1]['x'], rows[-1]['z'])) * 60 / (len(rows) - 1)
    print(going, len(slide), slide[len(slide) // 2], slide[int(len(slide) * .7)])
    # A sliding foot would move as fast as the hero. The last pictures are its landing and take-off.
    assert len(slide) > len(rows) * .3
    assert slide[len(slide) // 2] < .2 * going and slide[int(len(slide) * .7)] < .35 * going


def test_a_slow_stick_still_walks(page):
    rows = gait(page, 1, 'HERO.speed*.4', 3)['rows'][60:]
    assert max(r['gait'] for r in rows) < .01
    assert max(min(s[1] for s in r['soles']) for r in rows) < .08


def test_walk_and_run_change_without_a_jump(page):
    # From a slow stick to a full one and back.
    rows = gait(page, 1, 'HERO.speed*(.4+.6*Math.min(1,Math.max(0,s<2.5?(s-1)*1.5:(4-s)*1.5)))', 5)['rows']
    gaits = [r['gait'] for r in rows]
    assert gaits[50] < .01 and max(gaits) > .99 and gaits[-1] < .01
    assert max(abs(a - b) for a, b in zip(gaits, gaits[1:])) < .15
    # No sole moves further in one picture than a foot swinging through at full speed.
    moved = [math.dist([p - q for p, q in zip(b['soles'][k], [b['x'], 0, b['z']])], [p - q for p, q in zip(a['soles'][k], [a['x'], 0, a['z']])])
             for a, b in zip(rows[10:], rows[11:]) for k in (0, 1)]
    print(max(moved))
    assert max(moved) < .3
