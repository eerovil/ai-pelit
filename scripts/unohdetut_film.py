#!/usr/bin/env python3
"""Film scenes of Unohdetut, the same scripted play on any version, at 30 pictures a second.

    python3 scripts/unohdetut_film.py VERSION [SCENE ...] [--size 360x740] [--out DIR]
                                      [--checkout DIR] [--stills 1,2.5] [--look 0]

    python3 scripts/unohdetut_film.py 62 walk elk
    python3 scripts/unohdetut_film.py 62 whole --size 740x360
    python3 scripts/unohdetut_film.py 61 elk --checkout ../old --stills 5.9,6

Without scene names it films all of them but `whole`, the first chapter from the shelf to the
morning by touch, at 10 pictures a second, in about two minutes. The films go to `--out` as
<scene>-v<version>-<size>.mp4. `--stills` saves pictures of those seconds instead. An older
version is filmed from a checkout that still has its folder and its tests (`--checkout`).

The game's own loop runs, on a clock that moves 1/30 s for each picture, however long the picture
took to make. CSS animations move with it. The world runs inside the page, as in the tests, so
nothing reaches a server. A scene starts once all the ground around the hero has loaded and been
drawn, and the clock stands still while a trip loads new ground; the run prints how often it did.
"""
import argparse
import base64
import functools
import http.server
import importlib
import os
import subprocess
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

from graphics_card import FILM, wait_for_card
from unohdetut_live import CHROME, LOOK, OPENING, TRIPS, Fingers

ROOT = Path(__file__).resolve().parent.parent
FPS = 30


def spot(area, x, z):
    return f"(()=>{{const o=Land.origins['{area}'];return [({x}+o[0])*CELL,({z}+o[1])*CELL]}})()"


def fire(area, dz):
    return (f"(()=>{{const o=Land.origins['{area}'],[x,z]=cellsOf('{area}','F')[0];"
            f"return [(x+.5+o[0])*CELL,(z+.5+o[1])*CELL+{dz}]}})()")


def walk(x, z):
    """Where the map's own directions lead."""
    return f"""(()=>{{const h=game.heroes[0],to={{x:{x},z:{z}}},g=Land.guide({{...game,heroes:[h]}},to)||to,
      dx=g.x-h.x,dz=g.z-h.z,d=Math.hypot(dx,dz)||1;return Math.hypot(to.x-h.x,to.z-h.z)<1?{{}}:{{mx:dx/d,mz:dz/d}}}})()"""


NEXT_LINE = "if(mode==='talk' && lineAt<lines.length-1) {lineAt++;showLine()}"
ELK = """(()=>{const h=game.heroes[0],e=game.foes.find(f=>f.kind==='hirvi'&&f.hp>0)||{x:h.x,z:h.z-3},
  dx=e.x-h.x,dz=e.z-h.z,d=Math.hypot(dx,dz)||1,go={mx:dx/d,mz:dz/d};
  if(e.st==='stun') return d>2.4?go:{hit:true,hitPress:1+Math.floor(s*2.5),holding:true};
  if(e.st==='charge'||e.st==='wind') return {mx:-dz/d,mz:dx/d,dodge:e.t<.5&&e.t>.45};
  return d>6?go:d<4?{mx:-dx/d*.7,mz:-dz/d*.7}:{}})()"""
WOLVES = """(()=>{const h=game.heroes[0],far=f=>Math.hypot(f.x-h.x,f.z-h.z);
  const e=game.foes.filter(f=>f.hp>0).sort((a,b)=>far(a)-far(b))[0];
  if(!e) return {mx:0,mz:-1};
  const dx=e.x-h.x,dz=e.z-h.z,d=Math.hypot(dx,dz)||1;
  if(e.st==='wind'||e.st==='act') return {mx:-dz/d,mz:dx/d,dodge:e.st==='wind'&&e.t<.3&&e.t>.25};
  return d>2?{mx:dx/d*.6,mz:dz/d*.6}:{hit:true,hitPress:1+Math.floor(s*2.5),holding:true}})()"""
TOUGH = "window.keepFoes=true;player.h.maxHp=player.h.hp=4000;"
FIND = ("sim.change(player,()=>Saga.add(player.h.path,{{slot:0,kind:{0},power:{1},chapter:1,rare:{0}}}))")

# name: (saved story, changes to it, where the hero starts, seconds, input at second s, {second: event})
SCENES = {
    "walk": ({}, {}, "[43,-6]", 26, walk(51, -62), {}),
    "toelk": ({"q": 6}, {"open": True, "q": 6}, "[mid(8.5),mid(-30)]", 20, walk("mid(8)", "mid(-57)"), {}),
    "elk": ({"q": 8, "lvl": 4}, {"open": True, "q": 8}, "[mid(8),mid(-61)]", 24, ELK, {
        0: TOUGH + "const e=newFoe('hirvi',mid(8),mid(-65));e.awake=true;sim.place('maa').foes=[e]"}),
    "wolves": ({"q": 6}, {"open": True}, "[mid(8),mid(-10)]", 22, WOLVES, {
        0: TOUGH + """window.bring=(a,b)=>{const h=game.heroes[0];sim.place('maa').foes=[[a,-8],[b,-9]].map(([x,z])=>
             Object.assign(newFoe('susi',h.x+x,h.z+z,1),{awake:true,x0:h.x+x,z0:h.z+z}))};bring(-3,3)""",
        13: "if(!game.foes.some(f=>f.hp>0)) bring(-7,6)"}),
    "shot": ({}, {}, "[mid(8),mid(-61)]", 10, "s%5<2.6?{}:{mx:Math.sin(s)*.8,mz:.3}", {
        0: TOUGH + """const m=sim.place('maa'),h=game.heroes[0];
             m.foes=[newFoe('halla',h.x+7.5,h.z),newFoe('halla',h.x-2,h.z-9)];m.foes.forEach(f=>f.awake=true)"""}),
    "ice": ({"open": False, "q": 5}, {"open": False}, "[(Land.passes[0].x+1)*CELL,mid(Land.passes[0].z)+7]", 12,
            "s<.6?{mx:0,mz:-1}:{cast:s>8&&game.heroes[0].word>=1}", {
                0: "window.keepFoes=true;sim.change(player,()=>{player.h.word=.2;return true})"}),
    "talk": ({"q": 2, "met": []}, {"q": 2, "met": []}, spot("kyla", 12.2, 9), 14, "s<1.6?{mx:0,mz:-1}:{}", {
        3: "{const n=spotNear(game,game.heroes[0]);if(n) startTalk(n.id)}", **{n: NEXT_LINE for n in (7, 9, 11)}}),
    "ilpo": ({"q": 7}, {"q": 7}, spot("kyla", 6.6, 7.3), 26, "{}", {
        1: "startTalk(spotNear(game,game.heroes[0]).id)", **{n: NEXT_LINE for n in range(4, 26, 3)}}),
    "find": ({}, {}, spot("kyla", 12.2, 12), 13, "s<1?{mx:.5,mz:0}:{}", {1: FIND.format(1, 9), 7: FIND.format(2, 12)}),
    "trip": ({"q": 7}, {"q": 7}, fire("kyla", 1.5), 12, "s>9?{mx:.5,mz:.8}:{}", {
        3: """sim.change(player,()=>{const f=Land.fires(player.g,{x:mid(20),z:mid(-10)}).find(f=>f[2]==='metsa');
             Object.assign(player.h,{x:mid(f[0]),z:mid(f[1])+1.5});return true})""",
        7: "{const k=Land.fires(player.g,player.h).find(f=>f[2]==='kyla');WorldLink.choose('travel:'+k.slice(2).join('/'))}"}),
}

# From here on the page has only the time `picture` gives it.
CLOCK = """()=>{
  let now=performance.now(), due=[];
  performance.now=()=>now;
  window.requestAnimationFrame=f=>due.push(f);
  window.whole=()=>game.area!=='maa' || Land.around(game.heroes[0]).every(k=>!Land.get(k).missing);
  window.picture=async()=>{
    now+=1000/30;
    for(const a of document.getAnimations()) {
      const end=a.effect.getComputedTiming().endTime;
      if(a.playState!=='paused') a.pause();
      if(Number.isFinite(end) && a.currentTime+1000/30>=end) a.finish(); else a.currentTime+=1000/30;
    }
    const run=due; due=[];
    for(const f of run) f(now);
    // New ground arrives in the page's own time, not in the film's.
    let waits=0;
    for(;!whole() && waits<250;waits++) { WorldLink.receive({...structuredClone(sim.snapshot(player)),age:undefined}); await new Promise(r=>setTimeout(r,20)); }
    if(!whole()) throw Error('the ground did not load');
    return waits;
  };
}"""

# The scene's own hand in place of the thumbs, and no enemy the scene did not ask for.
SCENE = """([over,at,input])=>{
  const home=sim.place('maa'), hand=new Function('s','return '+input);
  sim.change(player,()=>{Object.assign(player.g,over);Object.assign(player.h,{x:at[0],z:at[1]});return true;});
  home.foes.length=0;
  window.second=-1;
  window.input=()=>{
    if(!window.keepFoes) { for(const f of home.foes) f.hp=0; home.shots.length=0; }
    return {mx:0,mz:0,...second<0?{}:hand(second)};
  };
}"""


class Film:
    """Takes each picture as it comes: no folder of frames."""

    def __init__(self, page, path, fps=FPS, stills=()):
        self.cdp, self.path, self.stills, self.count, self.fps = page.context.new_cdp_session(page), path, stills, 0, fps
        self.ffmpeg = None if stills else subprocess.Popen(
            ["ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(fps), "-i", "-",
             "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-pix_fmt", "yuv420p", str(path)], stdin=subprocess.PIPE)

    def shoot(self):
        n, self.count = self.count, self.count + 1
        if self.stills and n not in self.stills:
            return
        data = base64.b64decode(self.cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 85})["data"])
        if self.stills:
            self.path.with_name(f"{self.path.stem}-{n / self.fps:05.2f}s.jpg").write_bytes(data)
        else:
            self.ffmpeg.stdin.write(data)

    def end(self):
        if self.ffmpeg:
            self.ffmpeg.stdin.close()
            if self.ffmpeg.wait():
                raise RuntimeError(f"ffmpeg failed on {self.path}")


def film_scene(page, base, t, scene, film):
    saved, over, start, seconds, hand, events = scene
    page.evaluate("([k,v])=>localStorage.setItem(k,v)", [t.KEY + "tallennus", t.save(**saved)])
    page.goto(base + t.URL)
    page.wait_for_function("window.G3D && G3D.ready && !$('go').disabled")
    page.tap("#go")
    page.wait_for_function("mode==='play' && !!window.player")
    # The world in the page is never late. The tests leave its age out, and people then stay unstaged.
    page.evaluate("()=>{WorldLink.age=()=>.05}")
    page.evaluate(TRIPS)
    page.evaluate(CLOCK)
    page.evaluate(SCENE, [over, page.evaluate(start), hand])
    # Two seconds for the ground, the people and the view to settle.
    for _ in range(2 * FPS):
        page.evaluate("picture()")
    waited = 0
    for i in range(seconds * FPS):
        if i % FPS == 0 and i // FPS in events:
            page.evaluate("()=>{" + events[i // FPS] + "}")
        waited += bool(page.evaluate(f"()=>{{second={i / FPS};return picture()}}"))
        film.shoot()
    return f"{seconds} s, waited for ground {waited} times"


def film_whole(page, base, t, film):
    """The first chapter from the shelf to the morning, with the live check's player and touches."""
    page.goto(base)
    row = page.locator("li[data-slug=unohdetut] .play")
    row.scroll_into_view_if_needed()
    page.wait_for_timeout(1500)
    for _ in range(film.fps):
        film.shoot()
    row.tap()
    page.wait_for_function("window.G3D && G3D.ready && !$('go').disabled")
    page.wait_for_timeout(1500)
    for _ in range(film.fps):
        film.shoot()
    page.tap("#go")
    page.wait_for_function("mode!=='menu' && !!window.player")
    page.evaluate("()=>{" + t.TOOLS + "Object.assign(window,{brain,toward});WorldLink.age=()=>.05}")
    page.evaluate(TRIPS)
    page.evaluate(CLOCK)
    fingers, height, tapped, old, changed, ground = Fingers(page), page.evaluate("innerHeight"), -9, None, 0, set()
    for i in range(900 * FPS):
        s = i / FPS
        page.evaluate("picture()")
        if i % (FPS // film.fps) == 0:
            film.shoot()
        if i % 2:
            continue
        look = page.evaluate(LOOK)
        if look["state"] != old or look["ground"] not in ground:
            old, changed = look["state"], s
            ground.add(look["ground"])
        if look["morning"]:
            fingers.steer(None, None)
            for n in range(2 * FPS):
                page.evaluate("picture()")
                if n % (FPS // film.fps) == 0:
                    film.shoot()
            return f"the morning came at {s:.0f} s"
        if s - changed > 60:
            break
        if not look["held"]:
            fingers.steer(None, None)
        fingers.steer((90, height - 180), look["walk"])
        if look["taps"] and s - tapped > (.9 if look.get("slow") else .2):
            tapped = s
            fingers.tap(*look["taps"][0])
    raise RuntimeError(f"stuck at {s:.0f} s: {old}")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("version", type=int)
    ap.add_argument("scenes", nargs="*", metavar="scene", help=", ".join([*SCENES, "whole"]))
    ap.add_argument("--size", default="360x740")
    ap.add_argument("--out", type=Path, default=Path("/var/mnt/ssd/tmp/unohdetut-film"))
    ap.add_argument("--checkout", type=Path, default=ROOT)
    ap.add_argument("--stills", default="", help="seconds, separated by commas")
    ap.add_argument("--look", type=int, default=0, help="the picture level from v63 on: 0 the fullest, 3 the lightest")
    args = ap.parse_args()
    if unknown := set(args.scenes) - {*SCENES, "whole"}:
        ap.error(f"no scene {', '.join(sorted(unknown))}")
    checkout, out = args.checkout.resolve(), args.out.resolve()
    if out.is_relative_to("/tmp"):
        ap.error("/tmp is in memory: give --out a folder on the disk")
    if not (checkout / f"tests/test_unohdetut_v{args.version}.py").exists():
        ap.error(f"{checkout} has no version {args.version}: give --checkout one that still has it")
    (out / "tmp").mkdir(parents=True, exist_ok=True)
    os.environ["TMPDIR"] = str(out / "tmp")  # the browser's profile too
    subprocess.run([sys.executable, checkout / "scripts/build.py"], check=True, stdout=subprocess.DEVNULL)
    sys.path.insert(0, str(checkout / "tests"))
    t = importlib.import_module(f"test_unohdetut_v{args.version}")
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Quiet, directory=str(checkout / "_site")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    width, height = map(int, args.size.split("x"))
    failed = False
    with wait_for_card(size=FILM), sync_playwright() as pw:
        browser = pw.chromium.launch(args=CHROME)
        for name in args.scenes or SCENES:
            context = browser.new_context(viewport=dict(width=width, height=height), has_touch=True, is_mobile=True,
                                          device_scale_factor=2, service_workers="block")
            page, errors = context.new_page(), []
            page.on("pageerror", lambda e: errors.append(str(e)[:300]))
            t.simulation(page)
            page.add_init_script("Element.prototype.requestFullscreen=()=>Promise.resolve()")
            if name == "whole":
                page.add_init_script(OPENING)
            page.goto(base)
            page.evaluate("v=>localStorage.setItem('ai-pelit:_laite:unohdetut:kuva',JSON.stringify(v))",
                          {"v": args.version, "n": args.look})
            fps = 10 if name == "whole" else FPS
            film = Film(page, out / f"{name}-v{args.version}-{args.size}.mp4", fps,
                        {round(float(n) * fps) for n in args.stills.split(",") if n})
            try:
                told = film_whole(page, base, t, film) if name == "whole" else film_scene(page, base, t, SCENES[name], film)
            except Exception as error:  # the other scenes are still worth having
                told, failed = f"FAILED: {error}", True
            try:
                film.end()
            except (RuntimeError, OSError) as error:  # no picture came, or ffmpeg died
                told, failed = told if told.startswith("FAILED") else f"FAILED: {error}", True
            failed |= bool(errors)
            print(f"{name} v{args.version} {args.size}: {told}; page errors: {errors or 'none'}", flush=True)
            context.close()
        browser.close()
    sys.exit(failed)


if __name__ == "__main__":
    main()
