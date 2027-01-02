"""Alkulima on film: a middling player who looks for food and flees hunters, one scene for each stage."""

# Where the thumb should push now: away from a close hunter, else to a shell, else to the nearest food.
WAY = """(() => { const near = l => l.sort((a, b) => et(a, P) - et(b, P))[0], has = k => P.osat.some(o => o.k === k);
  const foe = near(oliot.filter(o => o.peto && samaMaailma(o) && o.r > P.r * .8 && et(o, P) < o.r + P.r * 3.5));
  const to = foe || kotelo || near(ruoat.filter(r => has(r.liha ? 'leuka' : 'siivila')));
  const a = to ? Math.atan2(to.y - P.y, to.x - P.x) + (foe ? Math.PI : 0) : 0;
  return [.5 + Math.cos(a) * 50 / W, .75 + Math.sin(a) * 50 / H]; })()"""


def _swim(p, seconds):
    p.hold("thumb", 0.5, 0.75)
    for _ in range(int(seconds / 0.2)):
        if p.js("tila") == "valinta":
            p.lift("thumb")
            p.wait(1.5)
            p.tap("#kortit .valinta")
            p.wait(1)
            if p.js("tila") == "muokkaus":
                p.tap("#valmis")
            p.hold("thumb", 0.5, 0.75)
        if p.js("tila") != "peli":
            break
        p.hold("thumb", *p.js(WAY))
        p.wait(0.2)
    p.lift("thumb")


def _grown(p, size, parts):
    p.js(f"(() => {{ P.koot = {size}; P.loydetyt = Object.keys(OSAT); P.paikat = {parts}; paivitaPelaaja(); P.hp = P.max; kam.t = {size}; oliot = [P]; ruoat = []; tayta(true); return 0; }})()")


def alku(p):
    p.tap("#levansyoja")
    _swim(p, 22)


def muokkaus(p):
    p.tap("#levansyoja")
    _grown(p, 1, "[{k:'siivila',a:0,s:1},{k:'siima',a:3.14,s:1}]")
    _swim(p, 3)
    p.tap("#muokkaa")
    p.wait(1)
    for part, x, y in (("piikki", 1, 0), ("karvat", 0.8, 0.7)):
        a = p.js(f"(() => {{ const A = asettelu(), l = A.laatat.find(l => l.k === '{part}'); return [(l.x + l.w / 2) / W, (l.y + l.h / 2) / H, (A.cx + A.R * {x}) / W, (A.cy + A.R * {y}) / H]; }})()")
        for i in range(11):
            p.hold("part", a[0] + (a[2] - a[0]) * i / 10, a[1] + (a[3] - a[1]) * i / 10)
            p.wait(0.08)
        p.lift("part")
        p.wait(0.8)
    p.tap("#valmis")
    _swim(p, 6)


def iso(p):
    p.tap("#lihansyoja")
    _grown(p, 3, "[{k:'leuka',a:0,s:1},{k:'siima',a:3.14,s:1},{k:'piikki',a:.8,s:1},{k:'sahko',a:1.8,s:1},{k:'suihku',a:2.6,s:1}]")
    _swim(p, 14)


def maalle(p):
    p.tap("#levansyoja")
    _grown(p, 4, "[{k:'siivila',a:0,s:1},{k:'siima',a:3.14,s:1},{k:'piikki',a:.8,s:1},{k:'karvat',a:1.6,s:1}]")
    p.js("(() => { P.ruoka = NALKA[4] - 3; return 0; })()")
    _swim(p, 12)
    p.wait(9)
