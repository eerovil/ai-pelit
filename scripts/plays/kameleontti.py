"""Kameleontti for scripts/playtest.py: paint and hide, seek, and hide as a thing. By touch all through;
the game's own computer player only says which way to go."""

# The direction the computer player would take, as the thumb's: the stick's x and y, and the view to turn to.
BRAIN = """(()=>{const a=STEP,c=Math.cos(view.yaw),s=Math.sin(view.yaw);
  return {x:c*a.mx-s*a.mz,y:s*a.mx+c*a.mz,yaw:a.look??(Math.hypot(a.mx,a.mz)>.1?Math.atan2(-a.mx,-a.mz):null),pitch:a.pitch??-.25,fire:!!a.fire}})()"""


def _press(p, name):
    """A button drawn on the canvas."""
    at = p.js(f"(()=>{{const b=buttons().find(b=>b.id==='{name}');return b&&(b.r?[b.cx/W,b.cy/H]:[(b.x+b.w/2)/W,(b.y+b.h/2)/H])}})()")
    if not at:
        raise RuntimeError(f"no button {name}: {p.js('buttons().map(b=>b.id)')}")
    p.say(f"the button '{name}'")
    p.tap(*at)


def _start(p, place, kind, role):
    p.wait(1)
    for button in (f"#k-{place}", f"#m-{kind}", f"#r-{role}", "#go"):
        p.tap(button)
        p.wait(.4)
    p.js("aiRound(world)")


def _turn(p, yaw, pitch, speed=.05):
    """One picture's worth of turning the view with the right thumb, a new grip when it reaches an edge."""
    left = p.js(f"[wrap({yaw}-view.yaw),{pitch}-view.pitch]")
    x, y = p.fingers.get("look", (.7, .45))
    if "look" in p.fingers and not (.52 < x < .97 and .2 < y < .7):
        p.lift("look")
        x, y = .7, .45
    if "look" not in p.fingers:
        p.hold("look", x, y)
    step = [max(-speed, min(speed, v)) for v in left]
    p.hold("look", x - step[0] / .0062 / p.width, y - step[1] / .00496 / p.height)
    return abs(left[0]) + abs(left[1])


def _walk(p, seconds, done="false", shoot=True, step="aiStep(world,me,1/30)"):
    """Goes where the computer player would go, shooting when it would."""
    for _ in range(round(seconds * 30)):
        if p.js(done):
            break
        a = p.js(BRAIN.replace("STEP", step))
        if a["pitch"] < -1.1:  # a hider right below, lower than the seeker's view turns: step back, as a player would
            a["y"] = 1
        if a["x"] or a["y"]:
            if "stick" not in p.fingers:
                p.hold("stick", .22, .75)
            p.hold("stick", .22 + a["x"] * 55 / p.width, .75 + a["y"] * 55 / p.height)
        elif "stick" in p.fingers:
            p.lift("stick")
        if a["yaw"] is not None:
            _turn(p, a["yaw"], a["pitch"])
        if a["fire"] and shoot:  # a press is always filmed
            p.lift("look")
            _press(p, "ammu")
        p.wait(1 / 30, shoot)
    for name in list(p.fingers):
        p.lift(name)


def _body(p, group):
    return p.js(f"""(()=>{{let n=0,sx=0,sy=0,all=[];for(let y=60;y<H-60;y+=5)for(let x=10;x<W-10;x+=5){{
      if(buttons().some(b=>over(b,x,y)))continue;const h=bodyAt(x,y);if(h&&groupOf(h.i)==={group}){{all.push([x,y]);sx+=x;sy+=y;n++}}}}
      all.sort((a,b)=>Math.hypot(a[0]-sx/n,a[1]-sy/n)-Math.hypot(b[0]-sx/n,b[1]-sy/n));return all[0]&&[all[0][0]/W,all[0][1]/H]}})()""")


def _beside(p, x, y):
    """The wall just beside the body at this height, on the side where the wall is nearer."""
    return p.js(f"""(()=>{{const l=[-1,1].map(d=>{{let x={x}*W;while(bodyAt(x,{y}*H))x+=4*d;x+=14*d;
      const r=G3D.ray(x,{y}*H),h=rayHouse(world.solids,r.o,r.d,20);return [h?h.t:99,x/W]}}).sort((a,b)=>a[0]-b[0]);return [l[0][1],{y}]}})()""")


def paint(p):
    """At home: walk to a wall, paint yourself like it, hide, and fly around while the seeker looks."""
    _start(p, "koti", "maalaus", "piilo")
    # A place to stand with wall on both sides of it and room in front.
    p.js("""{const wall=s=>[-.8,0,.8].every(d=>{const [a,,b]=[s.out[0],0,s.out[1]],h=rayHouse(world.solids,[s.x+a*.4-b*d,s.y+1,s.z+b*.4+a*d],[-a,0,-b],9);
        return h&&h.t<1})&&!rayHouse(world.solids,[s.x+s.out[0]*.4,s.y+1,s.z+s.out[1]*.4],[s.out[0],0,s.out[1]],3);
      let s;for(let i=1;i<400&&(!s||s.pose||!wall(s));i++) s=wallSpot(world,rng(i),i=>world.ai.grid[i]&&world.ai.reach[i]>=0,[]);
      world.ai.m.me={sus:{},wait:0,spot:s}}""")
    _walk(p, 6, "!!world.ai.m.me.there")
    if not p.js("!!world.ai.m.me.there"):
        p.say("cut: the rest of the walk")
        _walk(p, 12, "!!world.ai.m.me.there", shoot=False)
    for _ in range(45):  # face the wall, the hider between
        left = _turn(p, "Math.atan2(world.ai.m.me.spot.out[0],world.ai.m.me.spot.out[1])", -.15)
        p.wait(1 / 30)
        if left < .02:
            break
    p.lift("look")
    _press(p, "maalaa")
    p.wait(1)
    # The colour of the wall beside the chest, then every part of the body filled with it.
    x, y = _body(p, 1)
    p.tap(*_beside(p, x, y))
    p.wait(.3)
    _press(p, "täyttö")
    for group in (1, 0, 2, 3, 4, 5):
        if at := _body(p, group):
            p.tap(*at)
            p.wait(.25)
    # A second colour from lower down, brushed on, zoomed in.
    p.tap(*_beside(p, x, y + .1))
    _press(p, "koko1")
    p.hold("a", x - .05, y)
    p.hold("b", x + .05, y)
    for n in range(10):
        p.hold("a", x - .05 - n * .008, y - n * .004)
        p.hold("b", x + .05 + n * .008, y + n * .004)
        p.wait(1 / 30)
    p.lift("a")
    p.lift("b")
    p.wait(.3)
    x, y = _body(p, 1)
    for n in range(3):
        p.swipe(x - .06 + n * .06, y - .12, x - .06 + n * .06, y + .12, .4)
    p.wait(.5)
    _press(p, "sulje")
    p.wait(.5)
    _press(p, "valmis")
    p.wait(1)
    p.say("cut: the others hide")
    p.until("world.phase==='hunt'", 65, shoot=False)
    p.wait(2)
    if p.js("me.role==='piilo'"):
        _press(p, "lennä")
        p.hold("stick", .22, .75)
        for n in range(90):  # longer, and it is out of the house
            p.hold("stick", .22, .75 - min(n, 10) * .006)
            _turn(p, f"view.yaw+{.02}", -.3)
            p.wait(1 / 30)
        p.lift("stick")
        p.lift("look")
        if p.js("!!fly"):
            _press(p, "takaisin")
        p.wait(2)


def seek(p):
    """In the gorge: the seeker's wait, then the hunt over high ground."""
    _start(p, "rotko", "maalaus", "etsii")
    p.wait(3)
    p.say("cut: the hiders hide")
    p.until("world.phase==='hunt'", 65, shoot=False)
    _walk(p, 15)
    p.say("cut: the walk to the nearest hider")
    p.js("""{const far=h=>Math.hypot(h.x-me.x,h.z-me.z),h=hiders(world).sort((a,b)=>far(a)-far(b))[0];
      if(h) Object.assign(world.ai.m.me,{to:[h.x,h.z],until:30,pause:0,sus:{[h.id]:1}})}""")
    _walk(p, 20, "!!world.ai.m.me.target||world.phase==='over'", shoot=False)
    _walk(p, 10, "world.phase==='over'")
    p.wait(1)


def prop(p):
    """In the shop: turn into a thing, be hunted, and see the round end."""
    _start(p, "kauppa", "esine", "piilo")
    # To the nearest thing that is worth a walk; the button does the rest, as it does for a player.
    p.js("""{const far=p=>Math.hypot(p[1]-me.x,p[2]-me.z),t=world.house.props.filter(p=>KINDS[p[0]].hide&&!p[4]&&far(p)>3.5).sort((a,b)=>far(a)-far(b))[0];
      world.ai.m.me={to:[t[1],t[2]]}}""")
    way = "((m,g=wayTo(world,m,me,...m.to,1,0)||[0,0])=>({mx:g[0],mz:g[1]}))(world.ai.m.me)"
    near = "Math.hypot(me.x-START[0],me.z-START[1])>2&&!!nearThing(world,me)"
    _walk(p, 8, near, step=way)
    if not p.js(near):
        p.say("cut: the rest of the walk")
        _walk(p, 12, near, False, way)
    _press(p, "muutu")
    p.wait(1.5)
    p.hold("stick", .22, .75)
    p.hold("stick", .3, .7)
    p.wait(1.5)
    p.lift("stick")
    if not p.js("me.ready"):
        _press(p, "valmis")
    p.wait(1)
    p.say("cut: the others hide")
    p.until("world.phase==='hunt'", 35, shoot=False)
    p.wait(6)
    p.say("cut: the rest of the hunt")
    p.until("world.phase==='over'", 190, shoot=False)
    p.wait(5)
