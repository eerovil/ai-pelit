#!/usr/bin/env python3
"""Film any game while a script plays it, and have GPT-6.3 Astra watch the film.

    python3 scripts/playtest.py film SLUG [SCENE ...] [--seconds 20] [--size 360x740] [--ask]
    python3 scripts/playtest.py ask FILM.mp4 [...] --game SLUG
    both: [--facts "who plays, what is settled"] [--question "Is the seeker too fast?" ...]

    python3 scripts/playtest.py film kaaosrata            # film it, then look at the .jpg it names
    python3 scripts/playtest.py film kaaosrata --ask      # film it and ask Astra
    python3 scripts/playtest.py ask walk-v65-360x740.mp4 --game unohdetut   # a film you already have

`film` plays the newest version. Each function of `scripts/plays/<slug>.py` is a scene:

    def race(p):
        p.tap("#go")                      # a CSS selector, or p.tap(.8, .85): parts of the screen
        p.skip(3)                         # three seconds nobody needs to see
        p.hold("stick", .25, .8)          # a finger goes down and stays; any name, several at once
        p.hold("stick", .25, .7)          # the same finger moves
        p.wait(4)                         # the film runs
        p.tap(.85, .85)
        p.lift("stick")
        p.until("race.phase === 'done'", 30)   # wait for the game's own state, 30 s at the most
        p.js("me.x")                      # read or set anything a test can reach

Without that file a stand-in presses the start button and wanders about for `--seconds`: enough to
see how a game looks, not how it plays. Beside each <scene>.mp4 comes <scene>.jpg, one picture a
second in rows of ten, so you see at once whether the script played, and <scene>.txt, what it did.

The film is 30 pictures a second of the game's own time, however slowly the pictures are taken.
Nothing reaches a server: games with friends are filmed alone.

A film a person recorded on a phone goes to `ask` the same way, and shows what a script cannot: where
a real player hesitates. The film has the game's sound, and a scene comes out nearly the same every time.

`--ask` spends the owner's Codex quota, four runs at once. Nobody's question narrows another's answer:
  ideas   Astra's own improvements, with no topics given
  stand   a grade and a change for each area (AREAS below: looks, level design, ease of use, clarity,
          smoothness, feel, excitement, sound), and an answer to every `--question`
  one for every 15 s of film: everything that looks or sounds odd
Everything ends up in report.md. Check each claim against the film and the code before you use it.
"""
import argparse
import base64
import concurrent.futures
import functools
import http.server
import importlib.util
import inspect
import json
import math
import re
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

from graphics_card import FILM, wait_for_card
from unohdetut_film import CHROME, FPS, Film, Quiet

ROOT = Path(__file__).resolve().parent.parent
OUT = Path("/var/mnt/ssd/tmp/playtest")
NOON = 1767261600  # 1 January 2026, noon in Finland
CLIP = 15  # seconds of film in one open question
AT_ONCE = 4  # Astra runs side by side
ASTRA_LIMIT = 1200  # seconds one Astra run may take
START_IDS = ["go", "aloita", "alusta", "aja", "play", "uusi", "free", "goSurvive", "hide", "jatka"]

# CSS animations are not on Playwright's clock.
ANIMATIONS = """ms=>{for(const a of document.getAnimations()) {
  const end=a.effect.getComputedTiming().endTime;
  if(a.playState==='finished') continue;
  if(a.playState!=='paused') a.pause();
  if(Number.isFinite(end) && a.currentTime+ms>=end) a.finish(); else a.currentTime+=ms;
}}"""
# The game's sound, on the film's clock: its audio context is one that renders offline, a picture's length at a
# time. `state` and the rest say what a playing context says. Taken in whole at the end by SOUND.
AUDIO = """{
  const Off=window.OfflineAudioContext, all=[]; let pictures=0;
  class Sound extends Off {
    constructor() { super(2,48000*LENGTH,48000); this.from=pictures; this.n=0; all.push(this); }
    get state() { return 'running' }
    get baseLatency() { return 0 }
    get outputLatency() { return 0 }
    set onstatechange(f) {}
    resume() { return Promise.resolve() }
    suspend() { return Promise.resolve() }
    close() { return Promise.resolve() }
    getOutputTimestamp() { return {contextTime:this.currentTime,performanceTime:performance.now()} }
    async forward() {
      if(++this.n>=30*LENGTH) return;
      const there=super.suspend(this.n/30);
      if(this.n===1) this.done=super.startRendering(); else super.resume();
      await there;
    }
    finish() { if(this.n) super.resume(); return this.done }
  }
  window.AudioContext=window.webkitAudioContext=Sound;
  window.filmSound={forward:async()=>{pictures++;await Promise.all(all.map(a=>a.forward()))},all};
}""".replace("LENGTH", "400")
SOUND = """async shot=>{
  const out=new Float32Array(shot.length*1600);
  for(const a of filmSound.all) {
    const b=await a.finish(); if(!b) continue;
    for(const ch of [b.getChannelData(0),b.getChannelData(1)]) shot.forEach((t,i)=>{
      const at=(t-1-a.from)*1600; if(at>=0) for(let j=0;j<1600;j++) out[i*1600+j]+=(ch[at+j]||0)/2;
    });
  }
  const pcm=new Uint8Array(Int16Array.from(out,v=>Math.max(-1,Math.min(1,v))*32767).buffer); let text='';
  for(let i=0;i<pcm.length;i+=30000) text+=btoa(String.fromCharCode(...pcm.subarray(i,i+30000)));
  return text;
}"""
MIDDLE = """s=>{const e=[...document.querySelectorAll(s)].find(e=>e.checkVisibility({visibilityProperty:true}) && !e.disabled);
  if(!e) return null; e.scrollIntoView({block:'nearest'});
  const r=e.getBoundingClientRect(); return [(r.x+r.width/2)/innerWidth,(r.y+r.height/2)/innerHeight]}"""

SCRIPT = """A script plays, not a person: its odd choices are not the game's fault, and its ease is no proof that a \
person would manage. The film was made without a network, so buttons for playing with friends are off."""
SAID = " The .txt beside each film says what the script did and when, and where something was cut out."
PERSON = "A person plays."
RULES = """Extract frames with ffmpeg, at full rate where something moves fast, and look at them, enlarged where \
needed; extract the sound track and listen to it. Write temporary files only into this folder and do not search \
outside it."""
OPEN = """film.mp4 in this folder is a screen recording, at 30 pictures a second and with its sound, of a phone game. Step \
through every frame in order and tell me everything that looks or sounds odd, wrong, distracting or pointless, scenery \
and screen edges included. No limit on the number of findings. Give the time of each finding and what exactly is seen \
or heard. {player} """ + RULES
ABOUT = """The .mp4 films in this folder are screen recordings, at 30 pictures a second and with their sound, of the \
phone game "{title}" ({description}). It is played by touch, in short rounds, in the browser. {player}{facts} """ + RULES + "\n\n"
# Asked without any topic, so that nothing we think of narrows it.
IDEAS = ABOUT + """Watch all of it as someone who makes games people come back to. Then tell me what you would do to make \
this a clearly better game. Nobody has told you where to look: decide yourself what matters. I want your own ideas, also \
for things that do not exist in the game yet, not a list of small faults, which someone else is collecting. An idea that \
would fit any game (a leaderboard, achievements, skins, more levels) counts only if the films show why this game needs it.

For each idea: the moment in the films it comes from, what to build, concretely enough that a programmer could start, \
what the player would notice, and what could go wrong with it. Put them in the order you would build them in. Say which \
ones you are unsure of, and end with the one you would build if you could build only one."""
AREAS = """- looks: colours, light, models, animation, text and buttons
- level design: the places, how they lead the player, what there is to do in them
- ease of use: the controls, the menus, a first-time player's first minute
- clarity: does the player see what is happening, why, and what to do next
- smoothness: movement, camera and transitions (the film's own rate is made even, so it says nothing about how many \
frames a second a phone draws)
- feel: does a touch get an answer that is satisfying
- excitement: tension, pace, dead time, the wish to play again
- sound: the effects, the music, what is silent and should not be, what is tiring"""
STAND = ABOUT + """Take a stand on each of these areas:
""" + AREAS + """

For each area: a grade from 1 to 5 and the reason in one sentence; what already works and must not be broken; the weakest \
thing, with its time; and the change that would raise the grade, concretely enough to build. Be frank: a 3 is an ordinary \
phone game. Where the films do not show enough to judge, say so instead of guessing. If another area matters more for \
this game than one of these, put it in its place and say why.{questions}"""


class Play:
    """What a scene's function gets: fingers, the game's clock and the film."""

    def __init__(self, page, film, seconds):
        self.page, self.film, self.seconds = page, film, seconds
        self.time, self.shot, self.said, self.fingers, self.ids = 0, [], [], {}, {}
        self.cdp = page.context.new_cdp_session(page)
        self.width, self.height = page.evaluate("[innerWidth,innerHeight]")

    def say(self, text):
        self.said.append(f"{self.film.count / FPS:6.2f} s  {text}")

    def _picture(self, shoot, n=1):
        # Whole milliseconds that add up to 30 pictures a second.
        ms = (self.time + n) * 1000 // FPS - self.time * 1000 // FPS
        self.time += n
        self.page.clock.run_for(ms)
        self.page.evaluate(ANIMATIONS, ms)
        self.page.evaluate("async n=>{while(n--) await filmSound.forward()}", n)
        if shoot:
            self.shot.append(self.time)
            self.film.shoot()

    def wait(self, seconds, shoot=True):
        self._run(round(seconds * FPS), shoot)

    def _run(self, pictures, shoot, done=lambda: False):
        """What is left out goes four pictures at a time."""
        while pictures > 0:
            if done():
                return True
            n = 1 if shoot else min(4, pictures)
            self._picture(shoot, n)
            pictures -= n
        return done()

    def skip(self, seconds):
        self.say(f"cut: {seconds} s left out")
        self.wait(seconds, False)

    def js(self, code):
        return self.page.evaluate(code)

    def until(self, code, limit=30, shoot=True):
        if not self._run(round(limit * FPS), shoot, lambda: self.js(f"!!({code})")):
            raise RuntimeError(f"{limit} s went by without: {code}")

    def _touch(self, kind):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [
            {"x": x * self.width, "y": y * self.height, "id": self.ids[name]} for name, (x, y) in self.fingers.items()]})

    def hold(self, name, x, y):
        """A finger goes down at this part of the screen, or moves there if it is down already."""
        new = name not in self.fingers
        self.ids.setdefault(name, len(self.ids))
        self.fingers[name] = (x, y)
        self._touch("touchStart" if new else "touchMove")
        if new:
            self.say(f"finger '{name}' down at {x:.2f}, {y:.2f}")

    def lift(self, name):
        # Chrome lifts the points a touchEnd lists, so it lists this finger and not the ones that stay down.
        x, y = self.fingers.pop(name)
        self.cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": [
            {"x": x * self.width, "y": y * self.height, "id": self.ids[name]}]})
        self.say(f"finger '{name}' up")

    def tap(self, where, y=None):
        at = (where, y) if y is not None else self.page.evaluate(MIDDLE, where)
        if not at:
            raise RuntimeError(f"nothing to tap: {where}. On the screen: {', '.join(self.buttons()) or 'no buttons'}")
        self.hold("tap", *at)
        self.wait(.07)
        self.lift("tap")
        self.said[-2:] = []
        self.say(f"tap {where if y is None else f'{where:.2f}, {y:.2f}'}")

    def swipe(self, x, y, x2, y2, seconds=.25):
        self.hold("swipe", x, y)
        steps = max(1, round(seconds * FPS))
        for n in range(1, steps + 1):
            self.hold("swipe", x + (x2 - x) * n / steps, y + (y2 - y) * n / steps)
            self._picture(True)
        self.lift("swipe")

    def buttons(self):
        """The buttons on the screen now, as selectors with their words."""
        return self.page.evaluate("""()=>[...document.querySelectorAll('button')]
          .filter(e=>e.checkVisibility({visibilityProperty:true}) && !e.disabled)
          .map(e=>(e.id?'#'+e.id:'button')+' "'+e.innerText.trim().replace(/\\s+/g,' ').slice(0,30)+'"')""")


def wander(p):
    """The stand-in for a game without a script of its own."""
    p.wait(1)
    for name in START_IDS:
        if p.page.evaluate(MIDDLE, "#" + name):
            p.tap("#" + name)
            break
    else:
        p.tap(.5, .5)
    p.hold("stick", .25, .78)
    for i in range(round(p.seconds * FPS)):
        s = i / FPS
        # Mostly up the screen, swinging from side to side: forward in most games.
        turn = math.sin(s * .9) * 1.1
        p.hold("stick", .25 + math.sin(turn) * .15, .78 - math.cos(turn) * .15 * p.width / p.height)
        if i % 45 == 30:
            p.hold("tap", .85, .85)
        elif i % 45 == 33:
            p.lift("tap")
        p._picture(True)


def scenes_of(slug):
    path = ROOT / "scripts/plays" / f"{slug}.py"
    if not path.exists():
        return {"wander": wander}
    spec = importlib.util.spec_from_file_location("play", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return {n: f for n, f in vars(module).items()
            if inspect.isfunction(f) and f.__module__ == "play" and not n.startswith("_")}


def game_of(slug):
    path = ROOT / "games" / slug / "game.json"
    if not path.exists():
        sys.exit(f"no game {slug}; the games: {', '.join(sorted(p.parent.name for p in ROOT.glob('games/*/game.json')))}")
    return json.loads(path.read_text(encoding="utf-8"))


def film_scene(browser, url, scene, path, size, seconds):
    """Returns the error, or None."""
    context = browser.new_context(viewport=size, has_touch=True, is_mobile=True, device_scale_factor=2,
                                  service_workers="block")
    page, errors, error = context.new_page(), [], None
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    # Full screen comes some time after the tap and lifts the fingers.
    page.add_init_script("Element.prototype.requestFullscreen=()=>Promise.resolve()")
    # The same moment and the same dice every time: a scene comes out alike before and after a change.
    page.add_init_script("{let a=1;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}")
    page.add_init_script(AUDIO)
    page.clock.install(time=NOON)
    page.goto(url, wait_until="networkidle")
    page.wait_for_timeout(1500)  # the shaders and the first pictures, on the running clock
    page.clock.pause_at(NOON + 120)
    film = Film(page, path)
    play = Play(page, film, seconds)
    try:
        scene(play)
    except Exception as e:  # what was filmed so far shows why
        error = f"{e} (on the screen: {', '.join(play.buttons()) or 'no buttons'})"
    length = film.count / FPS
    if not film.count:
        film.shoot()
    film.end()
    if play.shot:
        silent = path.with_suffix(".silent.mp4")
        path.rename(silent)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", silent, "-f", "s16le", "-ar", "48000", "-ac", "1", "-i", "-",
                        "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", path],
                       input=base64.b64decode(page.evaluate(SOUND, play.shot)), check=True)
        silent.unlink()
    path.with_suffix(".txt").write_text("\n".join(play.said) + "\n", encoding="utf-8")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-vf",
                    f"fps=1:round=up,scale=200:-2,tile=10x{max(1, math.ceil((length + 1) / 10))}", "-frames:v", "1",
                    path.with_suffix(".jpg")], check=True)
    context.close()
    told = [t for t in (error, f"page errors: {errors}" if errors else None) if t]
    print(f"{path}: {length:.0f} s{'; ' + '; '.join(told) if told else ''}\n  look: {path.with_suffix('.jpg')}", flush=True)
    return "; ".join(told) or None


def film(args):
    game, scenes = game_of(args.slug), scenes_of(args.slug)
    if unknown := set(args.scenes) - set(scenes):
        sys.exit(f"no scene {', '.join(sorted(unknown))}; {args.slug} has: {', '.join(scenes)}")
    version = game["versions"][-1]["n"]
    out = args.out.resolve() / f"{args.slug}-v{version}"
    (out / "tmp").mkdir(parents=True, exist_ok=True)
    os.environ["TMPDIR"] = str(out / "tmp")  # the browser's profile: /tmp is in memory
    site = tempfile.TemporaryDirectory(dir=out / "tmp")  # its own, so two runs at once do not disturb each other
    subprocess.run([sys.executable, ROOT / "scripts/build.py", "--out", site.name], check=True, stdout=subprocess.DEVNULL)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=site.name))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    width, height = map(int, args.size.split("x"))
    films, failed = [], False
    with wait_for_card(size=FILM), sync_playwright() as pw:
        browser = pw.chromium.launch(args=CHROME)
        for name in args.scenes or scenes:
            path = out / f"{name}-{args.size}.mp4"
            failed |= bool(film_scene(browser, f"http://127.0.0.1:{server.server_port}/games/{args.slug}/v{version}/",
                                      scenes[name], path, dict(width=width, height=height), args.seconds))
            films.append(path)
        browser.close()
    site.cleanup()
    if args.ask and failed:
        sys.exit("Astra was not asked: a scene failed")
    if args.ask:
        failed = ask(films, game, args, out)
    sys.exit(failed)


def astra(folder, prompt):
    """One run in a folder of its own. Returns (its answer, what went wrong)."""
    (folder / "prompt.txt").write_text(prompt, encoding="utf-8")
    try:
        with open(folder / "prompt.txt") as asked, open(folder / "log.txt", "w") as log:
            code = subprocess.run(
                ["codex", "exec", "-m", "gpt-6.3-astra", "-s", "workspace-write", "-C", folder, "--skip-git-repo-check",
                 "--ephemeral", "-o", folder / "out.md", "-"],
                stdin=asked, stdout=log, stderr=subprocess.STDOUT, timeout=ASTRA_LIMIT).returncode
    except subprocess.TimeoutExpired:
        return "", f"no answer in {ASTRA_LIMIT // 60} minutes, see {folder}/log.txt"
    answer = (folder / "out.md").read_text(encoding="utf-8").strip() if (folder / "out.md").exists() else ""
    return answer, None if answer and not code else f"codex ended with {code}, see {folder}/log.txt"


def length_of(path):
    return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                                check=True, capture_output=True, text=True).stdout)


def clip_player(path, start, end):
    """Who plays in this part of the film, and where our own cuts are: a jump there is not the game's."""
    said = path.with_suffix(".txt")
    if not said.exists():
        return PERSON
    cuts = [float(t) - start for t in re.findall(r"^ *([\d.]+) s  cut:", said.read_text(encoding="utf-8"), re.M)]
    cuts = [f"{t:.1f} s" for t in cuts if 0 <= t <= end - start]
    return SCRIPT + (f" We cut something out at {', '.join(cuts)}: the jump in picture, sound and clock there is ours." if cuts else "")


def ask(films, game, args, out):
    """The open question about each clip, Astra's own ideas, and its stand on the areas. Returns whether a run failed."""
    if len({f.stem for f in films}) < len(films):
        sys.exit("two films have the same name: rename one, so that Astra can tell them apart")
    work = out / time.strftime("astra-%m%d-%H%M%S")
    runs = []  # (title, folder, prompt)
    about = {"title": game["title"], "description": game["description"], "player": SCRIPT + SAID if all(f.with_suffix(".txt").exists() for f in films) else PERSON,
             "facts": f" {args.facts}" if args.facts else ""}
    questions = "\n\nThen answer these, each with your reasons:\n" + "\n".join(f"- {q}" for q in args.question) if args.question else ""
    for name, title, prompt in (("ideas", "Astra's own ideas", IDEAS.format(**about)),
                                ("stand", "Area by area", STAND.format(**about, questions=questions))):
        (work / name).mkdir(parents=True)
        for path in films:
            shutil.copy(path, work / name)
            if path.with_suffix(".txt").exists():
                shutil.copy(path.with_suffix(".txt"), work / name)
        runs.append((title, work / name, prompt))
    for path in films:
        length = length_of(path)
        count = max(1, round(length / CLIP))
        for n in range(count):
            start = n * length / count
            folder = work / f"{path.stem}-{n + 1}"
            folder.mkdir()
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-ss", f"{start:.3f}",
                            "-t", f"{length / count:.3f}", "-crf", "16", folder / "film.mp4"], check=True)
            runs.append((f"Everything odd in {path.name}" + (f", times counted from {start:.1f} s" if n else ""), folder,
                         OPEN.format(player=clip_player(path, start, start + length / count))))
    print(f"asking Astra: {len(runs)} runs in {work}", flush=True)
    failed, parts = False, []
    with concurrent.futures.ThreadPoolExecutor(AT_ONCE) as pool:
        for (title, _, _), (answer, wrong) in zip(runs, pool.map(lambda r: astra(r[1], r[2]), runs)):
            failed |= bool(wrong)
            parts.append(f"# {title}\n\n{answer}" + (f"\n\nFAILED: {wrong}" if wrong else ""))
    report = work / "report.md"
    report.write_text("\n\n".join(parts) + "\n", encoding="utf-8")
    print(f"{'SOME RUNS FAILED; ' if failed else ''}report: {report}", flush=True)
    return failed


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="what", required=True)
    f = sub.add_parser("film", help="film a game's scenes")
    f.add_argument("slug")
    f.add_argument("scenes", nargs="*", metavar="scene")
    f.add_argument("--seconds", type=float, default=20, help="how long the stand-in wanders")
    f.add_argument("--size", default="360x740")
    f.add_argument("--ask", action="store_true", help="then have Astra watch the films")
    a = sub.add_parser("ask", help="have Astra watch films you have")
    a.add_argument("films", nargs="+", type=Path)
    a.add_argument("--game", required=True, metavar="SLUG")
    for p in (f, a):
        p.add_argument("--facts", default="", help="what Astra cannot see: who plays, what is settled. No names, no feedback")
        p.add_argument("--question", action="append", default=[], help="something Astra must answer; may be repeated")
        p.add_argument("--out", type=Path, default=OUT)
    args = ap.parse_args()
    if args.out.resolve().is_relative_to("/tmp"):
        ap.error("/tmp is in memory: give --out a folder on the disk")
    if args.what == "film":
        film(args)
    if missing := [str(p) for p in args.films if not p.exists()]:
        ap.error(f"no film {', '.join(missing)}")
    sys.exit(ask(args.films, game_of(args.game), args, args.out.resolve() / args.game))


if __name__ == "__main__":
    main()
