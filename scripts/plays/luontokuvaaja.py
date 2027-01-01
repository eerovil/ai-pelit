"""Luontokuvaaja on film: someone who sneaks up to an animal, waits for its moment and takes the picture."""

# The nearest animal that is not running and has no good picture yet, and how far the eye is from it.
NEXT = """(() => { const g = trip, q = g.beasts.filter(q => !window.shotOf?.[q.id] && q.act !== 'flee').sort((a, b) => a.far - b.far)[0];
  if (!q) return null;
  const j = up && judge(g, view(), q);
  return { id: q.id, far: q.far / q.A.r, alarm: q.alarm, stars: j ? j.stars : 0, zoom,
    yaw: wrap(Math.atan2(-(q.x - g.x), -(q.z - g.z)) - g.yaw), pitch: Math.atan2(q.y + q.A.tall / 2 + rise(q) - g.y, Math.hypot(q.x - g.x, q.z - g.z)) - g.pitch }; })()"""


def _look(p, q):
    """Turns the eye toward the animal with a short drag, as a thumb does."""
    k = 0.006 / q["zoom"]
    x = max(-0.16, min(0.16, -q["yaw"] / k / 360 * 0.5))
    y = max(-0.1, min(0.1, -q["pitch"] / k / 740 * 0.5))
    if abs(x) + abs(y) < 0.012:
        return p.wait(0.15)
    p.hold("katse", 0.72, 0.5)
    for i in range(1, 5):
        p.hold("katse", 0.72 + x * i / 4, 0.5 + y * i / 4)
        p.wait(0.05)
    p.lift("katse")


def _trip(p, place, pictures, seconds):
    p.js(f"begin({place}), window.shotOf = {{}}, 0")
    p.wait(1)
    walking = taken = waited = 0
    for _ in range(int(seconds / 0.2)):
        q = p.js(NEXT)
        if not q or taken >= pictures:
            break
        near = q["far"] < 12
        if walking and (near or q["alarm"] > 0.35):
            p.lift("kavely")
            walking = 0
        elif not walking and not near and q["alarm"] < 0.15:
            p.hold("kavely", 0.2, 0.82)
            p.hold("kavely", 0.2, 0.82 - 52 * (0.5 if q["far"] < 22 else 0.95) / 740)
            walking = 1
        if near and not p.js("up"):
            p.tap("#kamera")
            p.js("setZoom(.5), 0")
        _look(p, q)
        if near:
            waited += 1
        if q["stars"] == 3 or (waited > 45 and q["stars"] == 2):
            p.tap("#laukaisin")
            p.js(f"shotOf['{q['id']}'] = 1, 0")
            taken, waited = taken + 1, 0
            p.wait(1.8)
            p.tap("#kamera")
    if walking:
        p.lift("kavely")
    p.wait(1)


def metsa(p):
    _trip(p, 0, 2, 32)


def savanni(p):
    _trip(p, 1, 2, 26)


def riutta(p):
    _trip(p, 4, 2, 26)
