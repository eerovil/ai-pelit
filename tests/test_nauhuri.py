"""serve_prototype.py's recorder (#1036): a game films itself with sound, and the film lands on this host."""

import functools
import http.server
import importlib.util
import json
import subprocess
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parent.parent / "scripts" / "serve_prototype.py"
NAME = "koe-v1-1798299514764"
# A green 3D picture with a red box of the page over it, and a tone from the first tap on.
GAME = """<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Koe</title></head><body style="margin:0;background:#000">
<canvas id="c" style="position:fixed;inset:0;width:100%;height:100%"></canvas>
<div style="position:fixed;left:0;right:0;bottom:0;height:100px;background:rgb(255,0,0)"></div>
<script>
const gl=c.getContext('webgl');(function draw(){gl.clearColor(0,1,0,1);gl.clear(gl.COLOR_BUFFER_BIT);requestAnimationFrame(draw)})();
addEventListener('pointerup',()=>{const a=new AudioContext(),o=a.createOscillator();o.connect(a.destination);o.start()},{once:true});
</script></body></html>"""


@pytest.fixture
def server(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location("serve_prototype", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    site = tmp_path / "site"
    (site / "games/koe/v1").mkdir(parents=True)
    (site / "games/koe/v1/index.html").write_text(GAME)
    monkeypatch.setattr(mod, "FILMS", tmp_path / "films")
    monkeypatch.setattr(mod, "QUIET", 3)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(mod.Handler, directory=str(site)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    threading.Thread(target=mod.finish_the_closed, daemon=True).start()
    mod.url = f"http://127.0.0.1:{httpd.server_port}"
    yield mod
    httpd.shutdown()


def post(server, query, body=b"x"):
    try:
        return urllib.request.urlopen(urllib.request.Request(f"{server.url}/nauhoitus?{query}", body, method="POST")).status
    except urllib.error.HTTPError as e:
        return e.code


def film_of(server, seconds=25):
    end = time.time() + seconds
    while time.time() < end:
        if (films := list((server.FILMS / "koe").glob("*.mp4"))) and not list((server.FILMS / "tulossa").iterdir()):
            return films[0]
        time.sleep(.2)
    raise AssertionError("no film came")


@pytest.mark.parametrize("ends", ["button", "closed"])
def test_a_game_films_itself(server, browser, ends):
    context = browser.new_context(viewport=dict(width=360, height=560), has_touch=True, is_mobile=True)
    page = context.new_page()
    page.goto(f"{server.url}/games/koe/v1/")
    page.touchscreen.tap(180, 300)
    page.set_viewport_size(dict(width=360, height=640))  # the first tap takes a game to full screen
    page.wait_for_timeout(6000)
    if ends == "button":
        page.touchscreen.tap(40, 55)
        page.wait_for_timeout(1500)
        page.touchscreen.tap(180, 300)  # stopped by hand: a tap in the game starts no other film
        page.wait_for_timeout(1500)
    context.close()
    film = film_of(server)
    assert len(list((server.FILMS / "koe").glob("*.mp4"))) == 1
    told = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-of", "json", film], capture_output=True, check=True).stdout)
    assert {s["codec_type"] for s in told["streams"]} == {"video", "audio"}
    video = next(s for s in told["streams"] if s["codec_type"] == "video")
    assert (video["width"], video["height"]) == (360, 640), "the size from before full screen"
    assert float(video["duration"]) > 2.5
    small = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", "1.5", "-i", film, "-frames:v", "1", "-vf", "scale=36:64",
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    pixel = lambda x, y: tuple(small[(y * 36 + x) * 3:][:3])
    red, green = pixel(18, 60), pixel(18, 35)
    assert red[0] > 200 > 60 > red[1] and green[1] > 200 > 60 > green[0], (red, green)
    sound = subprocess.run(["ffmpeg", "-i", film, "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
    assert float(sound.split("max_volume: ")[1].split(" dB")[0]) > -20


# The first context is the game's, the second the recorder's: its sound wakes 0.6 s late, as on a phone.
LATE = """{const C=AudioContext;let n=0;window.AudioContext=class extends C{constructor(...a){super(...a);
if(n++==1){this.late=true;super.suspend();setTimeout(()=>{this.late=false;super.resume()},600)}}
resume(){return this.late?new Promise(()=>{}):super.resume()}}}
{const M=MediaRecorder,begin=M.prototype.start;M.prototype.start=function(...a){window.soundRan=!recorderSound.late;return begin.apply(this,a)}}"""


def test_the_film_waits_for_a_late_sound(server, browser):
    context = browser.new_context(viewport=dict(width=360, height=640), has_touch=True, is_mobile=True)
    page = context.new_page()
    page.add_init_script(LATE.replace("this.late=true;", "this.late=true;window.recorderSound=this;"))
    page.goto(f"{server.url}/games/koe/v1/")
    page.touchscreen.tap(180, 300)
    page.wait_for_function("window.soundRan !== undefined")
    ran = page.evaluate("[soundRan, recorderSound.currentTime]")
    context.close()
    assert ran[0] and ran[1] >= 0.1, "an mp4 film would have its sounds too early"


def test_nothing_follows_a_lost_piece(server, browser):
    context = browser.new_context(viewport=dict(width=360, height=640), has_touch=True, is_mobile=True)
    page, sent = context.new_page(), []
    page.add_init_script("{const wait=setTimeout;window.setTimeout=(f,t,...a)=>wait(f,t>=1000?t/10:t,...a)}")  # quick retries

    def piece(route):
        sent.append(route.request.url.split("&n=")[1])
        route.abort() if 2 <= len(sent) <= 6 else route.continue_()  # the second piece fails five times, then the network is back

    page.route("**/nauhoitus?*", piece)
    page.goto(f"{server.url}/games/koe/v1/")
    page.touchscreen.tap(180, 300)
    page.wait_for_timeout(11000)
    context.close()
    assert sent == ["0"] + ["1"] * 5
    assert film_of(server).exists()


def test_the_pieces_are_kept_in_order(server):
    assert post(server, f"film={NAME}&n=0", b"a") == 200
    assert post(server, f"film={NAME}&n=0", b"a") == 200  # sent again
    assert post(server, f"film={NAME}&n=2", b"c") == 409
    assert post(server, f"film={NAME}&n=1", b"b") == 200
    assert (server.FILMS / "tulossa" / NAME).read_bytes() == b"ab"


def test_only_a_film_is_taken(server):
    assert post(server, "film=../../koe-v1-1798299514764&n=0") == 400
    assert post(server, f"film={NAME}&n=x") == 400
    assert post(server, "film=koe&n=0") == 400
    assert not server.FILMS.exists()


def test_only_a_game_page_gets_the_recorder(server):
    assert b"/nauhuri.js" in urllib.request.urlopen(f"{server.url}/games/koe/v1/").read()
    (Path(server.FILMS).parent / "site/index.html").write_text("<html><head></head></html>")
    assert b"nauhuri" not in urllib.request.urlopen(f"{server.url}/").read()
