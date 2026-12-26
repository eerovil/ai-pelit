"""scripts/playtest.py (#1036): a film with sound of any game, and what Astra is asked about it. Astra is never run."""

import argparse
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "scripts" / "playtest.py"
GAME = {"title": "Koe", "description": "testipeli"}


def load():
    sys.path.insert(0, str(SCRIPT.parent))
    spec = importlib.util.spec_from_file_location("playtest", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture
def asked(tmp_path, monkeypatch):
    """ask() on a 20 s film, with an Astra that only says which folder it got. Returns (failed, prompts, report)."""
    mod = load()
    film = tmp_path / "round.mp4"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc=d=20:s=64x64:r=30", "-f", "lavfi",
                    "-i", "sine=d=20", film], check=True)

    def run(wrong="", played=True, **more):
        if played:
            film.with_suffix(".txt").write_text("  0.00 s  tap\n  7.20 s  cut: the others hide\n")
        prompts = {}

        def astra(folder, prompt):
            prompts[folder.name] = prompt
            assert list(folder.glob("*.mp4"))
            return f"answer {folder.name}", "it broke" if folder.name == wrong else None
        monkeypatch.setattr(mod, "astra", astra)
        failed = mod.ask([film], GAME, argparse.Namespace(**{"facts": "", "question": [], **more}), tmp_path / "out")
        return failed, prompts, next((tmp_path / "out").glob("astra-*/report.md")).read_text()
    return run


def test_astra_is_asked_openly_for_its_own_ideas_and_for_a_stand_on_each_area(asked):
    failed, prompts, report = asked(question=["Is the seeker too fast?"], facts="Children play.")
    assert not failed
    assert set(prompts) == {"ideas", "stand", "round-1"}  # 20 s is one clip
    for area in ("looks", "level design", "ease of use", "smoothness", "sound"):
        assert f"- {area}:" in prompts["stand"]
        assert f"- {area}:" not in prompts["ideas"] + prompts["round-1"]
    assert "put it in its place" in prompts["stand"]
    assert "Is the seeker too fast?" in prompts["stand"]
    assert "seeker" not in prompts["ideas"] + prompts["round-1"]
    assert "Children play." in prompts["stand"] and "Children play." in prompts["ideas"]
    assert "Children" not in prompts["round-1"]
    assert all(f"answer {name}" in report for name in prompts)
    assert not any(re.search(r"\{\w+\}", p) for p in prompts.values())


def test_astra_is_told_who_plays(asked):
    prompts = asked()[1]
    assert all("A script plays" in p for p in prompts.values())
    # Our cut is not the game's fault, and the run that sees one clip is told where it is.
    assert "cut something out at 7.2 s" in prompts["round-1"]


def test_a_phone_recording_is_a_person_playing(asked):
    prompts = asked(played=False)[1]
    assert "A person plays" in prompts["ideas"] and "script" not in prompts["ideas"]


def test_a_failed_run_is_told_and_the_other_answers_are_kept(asked):
    failed, _, report = asked(wrong="ideas")
    assert failed and "FAILED: it broke" in report and "answer stand" in report


def test_two_films_with_the_same_name_stop_before_astra_is_asked(tmp_path, monkeypatch):
    mod = load()
    monkeypatch.setattr(mod, "astra", lambda *a: pytest.fail("Astra was asked"))
    films = [tmp_path / version / "paint.mp4" for version in ("v8", "v9")]
    with pytest.raises(SystemExit, match="same name"):
        mod.ask(films, GAME, argparse.Namespace(facts="", question=[]), tmp_path / "out")
    assert not (tmp_path / "out").exists()


@pytest.mark.alone
@pytest.mark.games("kaaosrata")
def test_a_scene_that_fails_stops_before_astra_is_asked(tmp_path, monkeypatch):
    mod = load()
    monkeypatch.setenv("TMPDIR", str(tmp_path))  # film() changes it: put it back afterwards
    monkeypatch.setattr(mod, "film_scene", lambda *a: "it broke")
    monkeypatch.setattr(mod, "ask", lambda *a: pytest.fail("Astra was asked"))
    with pytest.raises(SystemExit, match="Astra was not asked"):
        mod.film(argparse.Namespace(slug="kaaosrata", scenes=[], size="360x740", seconds=1, out=tmp_path, ask=True))


def test_lifting_one_finger_leaves_the_other_down(browser):
    context = browser.new_context(viewport={"width": 360, "height": 740}, has_touch=True)
    page = context.new_page()
    page.set_content("""<body style="touch-action:none;margin:0;height:100vh"><script>
      window.down={};
      for(const t of ['pointerdown','pointermove']) addEventListener(t,e=>{down[e.pointerId]=Math.round(e.clientX)});
      for(const t of ['pointerup','pointercancel']) addEventListener(t,e=>{delete down[e.pointerId]});
    </script>""")
    p = load().Play(page, SimpleNamespace(count=0), 1)
    down = lambda: page.evaluate("Object.values(down).sort((a,b)=>a-b)")
    p.hold("stick", .25, .75)
    p.hold("look", .75, .5)
    assert down() == [90, 270]
    p.lift("look")
    assert down() == [90]
    p.hold("look", .5, .5)
    assert down() == [90, 180]
    p.lift("stick")
    assert down() == [180]
    p.lift("look")
    assert down() == []
    context.close()


@pytest.mark.alone
@pytest.mark.games("kaaosrata")
def test_a_game_without_a_play_script_is_filmed_with_its_sound():
    with tempfile.TemporaryDirectory(dir="/var/tmp") as out:
        subprocess.run([sys.executable, SCRIPT, "film", "kaaosrata", "--seconds", "3", "--out", out], check=True, timeout=240)
        film, = Path(out).glob("kaaosrata-v*/*.mp4")
        assert film.with_suffix(".jpg").exists() and film.with_suffix(".txt").exists()
        streams = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-of", "json", film],
                                            check=True, capture_output=True).stdout)["streams"]
        length = {s["codec_type"]: float(s["duration"]) for s in streams}
        assert length["video"] >= 3 and abs(length["video"] - length["audio"]) < .1
        loud = subprocess.run(["ffmpeg", "-i", film, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
        assert float(re.search(r"max_volume: (-?[\d.]+)", loud)[1]) > -40
