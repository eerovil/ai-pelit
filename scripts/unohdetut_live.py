#!/usr/bin/env python3
"""Play Unohdetut from the shelf to the morning after the elk, by touch, in real time.

    python3 scripts/unohdetut_live.py VERSION ADDRESS [--local | --new-hero | --profile DIR]
                                      [--phone SERIAL] [--size 360x740] [--shots DIR]

    python3 scripts/unohdetut_live.py 57 http://127.0.0.1:8000/ --local
    python3 scripts/unohdetut_live.py 57 https://pelit.vilpponen.fi/ --new-hero --profile ~/hero57

`--local` runs the world inside the page, as the game's tests do, so a local build needs no
server and adds nobody anywhere. On the real site a hero is a lasting thing: a profile
folder with a hero in it goes on with that one, and a new hero needs `--new-hero`. Its key is
marked, so the world's own count of heroes (`/api/admin/world-chapters`) leaves it out.
`--phone` drives a tab of its own in Chrome on that phone, with the phone's own hero.

Every touch is a real one (`Input.dispatchTouchEvent`; Playwright's own tap does nothing on
the phone), and a press is always sent with its release. The run prints each change with its
time and gives up when nothing has changed and no new ground has been reached for a minute
(`--idle`). Exit code 0: the morning came, the game went back to the shelf and the page had
no errors.
"""
import argparse
import ast
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

from graphics_card import FILM, wait_for_card

ROOT = Path(__file__).resolve().parent.parent
CHROME = ["--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu", "--ignore-gpu-blocklist",
          "--disable-audio-output"]

# What the next touch should be. The page only looks and decides; the fingers are here.
LOOK = """()=>{
  const h=game.heroes[0],elk=game.foes.find(f=>f.kind==='hirvi'&&f.awake&&f.hp>0),here=Land.here(game);
  const at=id=>{const b=buttons().find(o=>o.id===id);return b&&[b.x,b.y]};
  const middle=el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]};
  const shows=id=>{const el=document.getElementById(id);return el&&!el.hidden&&el.getClientRects().length?el:null};
  // New ground counts as progress: following the elk's tracks takes longer than `--idle`.
  const out={ground:[here,Math.floor(h.x/8),Math.floor(h.z/8)].join(' '),state:[game.chapter,game.q,mode,here,'taso '+h.lvl,game.down?'kaatui':'',elk?elk.st+' '+Math.round(elk.hp):''].join(' '),
    held:!!stick,morning:game.chapter>1||game.q>=Q.LOPPU&&mode==='play',walk:null,taps:[]};
  if(!(WorldLink.ready||window.sim)||game.down) return out;
  const pick=shows('lesson')&&document.querySelector('#picks button')||shows('treasure')&&document.querySelector('#treasure button');
  if(pick) return {...out,taps:[middle(pick)],slow:true};
  if(mode==='talk'||mode==='card') {const el=shows(mode);return {...out,taps:el?[middle(el)]:[],slow:true}}
  if(mode!=='play') return out;
  // From v58 a new hero first reads what happened; a tap on the picture goes on.
  const opening=typeof Stage==='undefined'?'':Stage.opening;
  if(opening) return {...out,state:out.state+' alku '+opening,taps:opening==='shown'?[[innerWidth/2,innerHeight*.3]]:[],slow:true};
  let a=brain(game);
  if(h.path.elkName) {if(!foeClose()&&!h.path.danger)a={}}
  else if(game.chapter===1&&game.q===Q.ILPO&&here==='korpi') {
    const home=shows('village');
    if(home) return {...out,taps:[middle(home)],slow:true};
    // The way home opens at the campfire south of the elk.
    if(!h.path.danger)a=toward(game,h,mid(6),mid(-56));
  }
  if(a.mx||a.mz) out.walk=[a.mx*STICK,a.mz*STICK];
  if(a.dodge&&h.dodgeCd<=0) out.taps.push(at('dodge'));
  else if(a.talk||a.hit) out.taps.push(at('hit'));
  else if(a.cast&&h.word>=1&&h.wordT<=0) out.taps.push(at('cast'));
  out.taps=out.taps.filter(Boolean);
  return out;
}"""

# The in-page world sends no message age, so the game would take every message after a trip for a
# new trip and let go of the thumb each time. The real server always sends one.
TRIPS = """()=>{
  const choose=WorldLink.choose;
  WorldLink.choose=(action,...rest)=>{
    choose(action,...rest);
    if(action.startsWith('travel:')) WorldLink.receive({...structuredClone(sim.snapshot(player)),age:0});
  };
}"""


# A new hero's key begins as TEST_HERO in rooms/unohdetut.js. The game makes the key itself, from
# these 16 random bytes.
MARK = """if(location.pathname.includes('/unohdetut/')) {
  const random=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=a=>{random(a);if(a instanceof Uint8Array&&a.length===16)a.set([0xff,0xfe,0x57]);return a};
}"""


# The tests' world is there at once and never says so, and the tests skip the opening.
# Here the page hears it as from the real server, so a new hero gets the opening too.
OPENING = """addEventListener('DOMContentLoaded',()=>{
  if(typeof Stage==='undefined') return;
  const start=WorldLink.start; let on=false;
  WorldLink.start=()=>{start(); on=true};
  Object.defineProperty(WorldLink,'ready',{get:()=>on});
  WorldLink.age=()=>on?0:Infinity;
});window.OPENING=true;"""


def from_tests(version):
    """The computer player and the in-page world, from this version's own test file."""
    tree = ast.parse((ROOT / f"tests/test_unohdetut_v{version}.py").read_text())
    tools = next(ast.literal_eval(n.value) for n in tree.body
                 if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "TOOLS")
    world = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "simulation")
    names = {"ROOT": ROOT}
    exec(compile(ast.Module([world], []), "simulation", "exec"), names)
    return tools, names["simulation"]


class Fingers:
    """A thumb that steers and a finger that taps, both real touches."""

    def __init__(self, page):
        self.cdp, self.thumb = page.context.new_cdp_session(page), None

    def send(self, kind, *points):
        self.cdp.send("Input.dispatchTouchEvent",
                      {"type": kind, "touchPoints": [dict(x=x, y=y, id=i) for i, (x, y) in points]})

    def steer(self, start, walk):
        if not walk:
            if self.thumb:
                self.send("touchEnd")
            self.thumb = None
            return
        if not self.thumb:
            self.thumb = start
            self.send("touchStart", (0, start))
        self.thumb = (start[0] + walk[0], start[1] + walk[1])
        self.send("touchMove", (0, self.thumb))

    def tap(self, x, y):
        held = [(0, self.thumb)] if self.thumb else []
        self.send("touchStart", *held, (1, (x, y)))
        # Chrome lifts nothing until every finger is up; the next `steer` presses the thumb again.
        self.send("touchEnd")
        self.thumb = None


def play(page, args, tools):
    page.set_default_timeout(20000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.goto(args.address)
    shot = lambda name: args.shots and page.screenshot(path=args.shots / f"{name}.png")
    # The shelf draws itself again as answers arrive: go on once the same row has stayed for 1.5 s.
    page.wait_for_function("""()=>{
      const row=document.querySelector('li[data-slug=unohdetut] .play'), now=performance.now();
      if(!row || row!==window.shelfRow) { window.shelfRow=row; window.shelfSince=now; }
      return row && now-window.shelfSince>1500;
    }""")
    entry = page.locator("li[data-slug=unohdetut] .play")
    entry.scroll_into_view_if_needed()
    shot("shelf")
    fingers = Fingers(page)

    def press(selector):
        box = page.locator(selector).first.bounding_box()
        fingers.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)

    press("li[data-slug=unohdetut] .play")
    page.wait_for_function("window.G3D && G3D.ready")
    if f"/v{args.version}/" not in page.url:
        sys.exit(f"the shelf opened {page.url}, not v{args.version}")
    # The menu words of a hero that already lives in the world.
    fresh = page.inner_text("#go") == "Aloita"
    if fresh and not (args.local or args.new_hero):
        sys.exit("no hero here: give a --profile that has one, or --new-hero")
    page.evaluate("""()=>{const k='ai-pelit:_pelaaja:nimi';localStorage.getItem(k)||localStorage.setItem(k,'Testi')}""")
    press("#go")
    page.wait_for_function("(WorldLink.ready || window.sim) && mode !== 'menu'")
    page.evaluate("()=>{" + tools + "Object.assign(window,{brain,toward})}")
    if args.local:
        page.evaluate(TRIPS)
    began = changed = time.monotonic()
    old, last_tap, height = None, 0, page.evaluate("innerHeight")
    seen, ground = set(), set()
    while True:
        now, look = time.monotonic(), page.evaluate(LOOK)
        if look["ground"] not in ground:
            ground.add(look["ground"])
            changed = now
        if look["state"] != old:
            old, changed = look["state"], now
            print(f"{now - began:6.1f} s  {old}", flush=True)
            word = "-".join(re.findall(r"\w+", old)[1:3])
            if word not in seen:
                seen.add(word)
                shot(word)
        if look["morning"]:
            break
        if now - changed > args.idle or now - began > args.limit:
            shot("stuck")
            print(page.evaluate("""()=>({network:$('network').hidden,mode,down:game.down,held,taps,
              hp:[game.heroes[0].hp,game.heroes[0].maxHp],elkName:game.heroes[0].path.elkName,brain:brain(game),
              under:document.elementFromPoint(90,innerHeight-180)?.id})"""), fingers.thumb)
            fingers.steer(None, None)
            sys.exit(f"gave up after {now - began:.0f} s at: {old}, {look}; errors {errors}")
        if not look["held"]:
            # A talk, a card or a trip home lets go of the thumb inside the game: press it again.
            fingers.steer(None, None)
        fingers.steer((90, height - 180), look["walk"])
        # A tap also lifts the thumb for a moment, so tapping all the time would stop the walk.
        if look["taps"] and now - last_tap > (.9 if look.get("slow") else .2):
            last_tap = now
            fingers.tap(*look["taps"][0])
        page.wait_for_timeout(50)
    fingers.steer(None, None)
    shot("morning")
    # A card may still cover the way back.
    end = time.monotonic() + args.idle
    while "/unohdetut/" in page.url and time.monotonic() < end:
        if page.locator("#ai-pelit-takaisin").is_visible():
            press("#ai-pelit-takaisin")
        elif page.locator("#ai-pelit-back").is_visible():
            press("#ai-pelit-back")
        elif (taps := page.evaluate(LOOK)["taps"]):
            fingers.tap(*taps[0])
        page.wait_for_timeout(700)
    if "/unohdetut/" in page.url or errors:
        sys.exit(f"back on the shelf: {'/unohdetut/' not in page.url}; errors {errors}")
    print(f"morning came, back on the shelf, no errors, {time.monotonic() - began:.0f} s")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("version", type=int)
    ap.add_argument("address")
    ap.add_argument("--local", action="store_true")
    ap.add_argument("--new-hero", action="store_true")
    ap.add_argument("--profile", type=Path)
    ap.add_argument("--phone")
    ap.add_argument("--size", default="360x740")
    ap.add_argument("--shots", type=Path)
    ap.add_argument("--idle", type=float, default=60)
    ap.add_argument("--limit", type=float, default=600)
    args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    if args.new_hero and not args.profile and not args.phone:
        ap.error("--new-hero needs a --profile folder, so that the hero can be used again")
    tools, simulation = from_tests(args.version)
    with sync_playwright() as pw:
        if args.phone:
            from phone_perf import take_lock
            lock = take_lock(args.phone, 1800)
            if not lock:
                sys.exit("the phone stayed busy")
            adb = ["adb", "-s", args.phone, "forward"]
            port = subprocess.check_output(adb + ["tcp:0", "localabstract:chrome_devtools_remote"], text=True).strip()
            page = None
            try:
                page = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}").contexts[0].new_page()
                page.add_init_script(MARK)
                if args.local:
                    simulation(page)
                    page.add_init_script(OPENING)
                play(page, args, tools)
            finally:
                if page:
                    page.close()
                subprocess.run(adb + ["--remove", f"tcp:{port}"], check=False)
            return
        width, height = map(int, args.size.split("x"))
        room = wait_for_card(size=FILM)
        context = pw.chromium.launch_persistent_context(
            str(args.profile or tempfile.mkdtemp()), args=CHROME, viewport=dict(width=width, height=height),
            has_touch=True, is_mobile=True, service_workers="block")
        try:
            page = context.new_page()
            page.add_init_script("Element.prototype.requestFullscreen = () => Promise.resolve()")
            page.add_init_script(MARK)
            if args.local:
                simulation(page)
                page.add_init_script(OPENING)
            play(page, args, tools)
        finally:
            context.close()
            room.close()


if __name__ == "__main__":
    main()
