"""Kanttori on film: a person who keeps the beat fairly well, one scene for each job."""


def _start(p, day, week=0):
    p.js(f"begin({week * 4 + day})")
    p.wait(1.5)


def _hymn(p, seconds):
    t = 0
    while t < seconds and not p.js("!!game.over"):
        want, vol = p.js("[wanted(game), game.vol]")
        if abs(want - vol) > 0.05:
            y = p.js("(() => { const s = slider(); return (s.y + (1 - wanted(game)) * s.h) / H; })()")
            p.hold("voima", 0.1, y)
            p.lift("voima")
        beat = p.js("game.beat")
        p.hold("tahti", 0.65, 0.8)
        end = p.js("game.phase === 'loppu'")
        p.wait(beat * (1.1 if end else 0.6))
        p.lift("tahti")
        p.wait(beat * (0.8 if end else 0.4))
        t += beat * (1.9 if end else 1)


def sunnuntai(p):
    _start(p, 3)
    _hymn(p, 16)


def linnamme(p):
    _start(p, 3, 1)
    _hymn(p, 14)


def hautajaiset(p):
    _start(p, 1)
    _hymn(p, 14)


def kuoro(p):
    _start(p, 0)
    p.tap(0.5, 0.8)
    for _ in range(5):
        p.wait(2.4)
        s = p.js("(() => { const s = game.singers.find(s => s.off); if (!s) return null; const h = G3D.heads[s.i]; return [h[0], h[1] + 0.02, s.off / 0.9 / H]; })()")
        if s:
            p.hold("aani", s[0], s[1])
            for k in range(1, 9):
                p.hold("aani", s[0], s[1] + s[2] * 1.05 * k / 8)
                p.wait(0.07)
            p.wait(0.3)
            p.lift("aani")


def haat(p):
    _start(p, 2)
    for _ in range(150):
        if p.js("game.endT !== null || !!game.over"):
            break
        p.tap(0.75, 0.75)
        p.wait(p.js("game.beat"))
        if p.js("!game.armed && (AISLE - game.x) / game.pace < (tapsToEnd(game) + 2) * game.beat + 2"):
            p.tap("#paatos")
    p.wait(6)
