import base64
import json
import subprocess
import urllib.error
import urllib.request

import pytest

import build
import check_immutable
from check_immutable import merge_base, problems
from conftest import ROOT, THUMB, game_page, make_game


def test_catalog_lists_every_game_newest_first(tmp_path):
    make_game(tmp_path, "vanha", [game_page("a")], dates=["2026-01-01"])
    make_game(tmp_path, "uusi", [game_page("a"), game_page("b")], dates=["2026-01-02", "2026-03-01"])
    catalog = build.build_catalog(tmp_path)
    assert [g["slug"] for g in catalog["games"]] == ["uusi", "vanha"]
    assert [v["n"] for v in catalog["games"][0]["versions"]] == [1, 2]



def test_catalog_exposes_only_newest_games_room_capacity(tmp_path):
    # The game picker must not offer a game too small for the current group.
    base = game_page("a")
    marker = '<script src="../../../back.js"></script>'
    room = base.replace(marker,
        '<script src="../../../rooms.js" data-game="iso" data-min="2" data-max="8"></script>\n' + marker)
    make_game(tmp_path, "iso", [room])
    make_game(tmp_path, "yksin", [base])
    catalog = {g["slug"]: g for g in build.build_catalog(tmp_path)["games"]}
    assert catalog["iso"]["room"] == {"max": 8}
    assert "room" not in catalog["yksin"]


def test_versions_of_the_same_day_go_by_their_merge_time(tmp_path):
    # #279: 28 games updated on one day sat in reverse alphabetical order under Päivitetyt.
    games = tmp_path / "games"
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    who = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
    for slug, hour in (("aamu", "06"), ("zeta", "07"), ("myohaan", "08")):
        make_game(games, slug, [game_page("a")], dates=["2026-11-01"])
        subprocess.run(["git", "add", "."], cwd=tmp_path, check=True)
        subprocess.run(["git", *who, "commit", "-qm", slug, "--date", f"2026-11-01T{hour}:00:00"], cwd=tmp_path, check=True,
                       env={"PATH": "/usr/bin:/bin", "GIT_COMMITTER_DATE": f"2026-11-01T{hour}:00:00"})
    # A version not committed yet (an agent's local build) counts as the newest.
    make_game(games, "kesken", [game_page("a")], dates=["2026-11-01"])
    make_game(games, "eilen", [game_page("a")], dates=["2026-10-31"])
    catalog = build.build_catalog(games)
    assert [g["slug"] for g in catalog["games"]] == ["kesken", "myohaan", "zeta", "aamu", "eilen"]


def test_a_group_gathers_its_games_and_is_listed_only_when_used(tmp_path):
    make_game(tmp_path, "yksin", [game_page("a")])
    assert build.build_catalog(tmp_path)["groups"] == []
    make_game(tmp_path, "hyppy", [game_page("a")], group="yleisurheilu")
    catalog = build.build_catalog(tmp_path)
    assert [g["slug"] for g in catalog["groups"]] == ["yleisurheilu"]
    assert {g["slug"]: g.get("group") for g in catalog["games"]} == {"yksin": None, "hyppy": "yleisurheilu"}


def test_an_unknown_group_or_a_game_named_like_a_group_is_refused(tmp_path):
    make_game(tmp_path, "hyppy", [game_page("a")], group="talviurheilu")
    with pytest.raises(build.GameError, match="unknown group"):
        build.build_catalog(tmp_path)
    (tmp_path / "hyppy" / "game.json").unlink()
    make_game(tmp_path, "hyppy", [game_page("a")])
    make_game(tmp_path, "yleisurheilu", [game_page("a")])
    with pytest.raises(build.GameError, match="group's or a category's address"):
        build.build_catalog(tmp_path)


def test_every_game_names_a_known_category_and_an_event_takes_its_groups(tmp_path):
    # #523: the shelf's buttons filter by category, so a new game must pick one.
    make_game(tmp_path, "hyppy", [game_page("a")], group="yleisurheilu")
    make_game(tmp_path, "maali", [game_page("a")], category="pallo")
    catalog = build.build_catalog(tmp_path)
    assert {g["slug"]: g["category"] for g in catalog["games"]} == {"hyppy": "yleisurheilu", "maali": "pallo"}
    # Only the categories that have games, in the buttons' order.
    assert catalog["categories"] == [{"slug": "yleisurheilu", "title": "Yleisurheilu"},
                                     {"slug": "pallo", "title": "Pallo ja maali"}]
    make_game(tmp_path, "maali", [game_page("a")], category="urheilu")
    with pytest.raises(build.GameError, match="unknown category 'urheilu'"):
        build.build_catalog(tmp_path)
    make_game(tmp_path, "maali", [game_page("a")], category=["pallo"])
    with pytest.raises(build.GameError, match="unknown category"):
        build.build_catalog(tmp_path)
    make_game(tmp_path, "maali", [game_page("a")], category=None)
    with pytest.raises(build.GameError, match="needs a category"):
        build.build_catalog(tmp_path)
    make_game(tmp_path, "maali", [game_page("a")])
    # An event's own category, when written, must be a real one too: the group does not cover for it.
    for bad in ([], {}, ""):
        meta = json.loads((tmp_path / "hyppy" / "game.json").read_text())
        meta["category"] = bad
        (tmp_path / "hyppy" / "game.json").write_text(json.dumps(meta))
        with pytest.raises(build.GameError, match="category"):
            build.build_catalog(tmp_path)
    make_game(tmp_path, "hyppy", [game_page("a")], group="yleisurheilu")
    make_game(tmp_path, "temput", [game_page("a")])
    with pytest.raises(build.GameError, match="category's address"):
        build.build_catalog(tmp_path)


def test_released_ranks_games_by_their_first_version_not_their_updates(tmp_path):
    # #523: Uudet lists games by release; two released the same day go by when game.json came to git.
    games = tmp_path / "games"
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    who = ["-c", "user.name=t", "-c", "user.email=t@example.com"]
    for slug, hour in (("zeta", "06"), ("aamu", "07")):
        make_game(games, slug, [game_page("a")], dates=["2026-11-01"])
        subprocess.run(["git", "add", "."], cwd=tmp_path, check=True)
        subprocess.run(["git", *who, "commit", "-qm", slug], cwd=tmp_path, check=True,
                       env={"PATH": "/usr/bin:/bin", "GIT_COMMITTER_DATE": f"2026-11-01T{hour}:00:00"})
    # Old, but updated today: still the first released.
    make_game(games, "vanha", [game_page("a"), game_page("b")], dates=["2026-01-01", "2026-11-20"])
    make_game(games, "kesken", [game_page("a")], dates=["2026-11-01"])  # not committed yet
    catalog = build.build_catalog(games)
    released = {g["slug"]: g["released"] for g in catalog["games"]}
    assert sorted(released, key=released.get) == ["vanha", "zeta", "aamu", "kesken"]


def small_webp():
    # A real 3 x 4 WebP: the build reads the size from its header, without Pillow.
    return bytes.fromhex("524946463c000000574542505650382030000000f001009d012a0300040001402625a00274ba01f800044c0000feec70dffd26cf136789b3e491ffcec1b12ed780000000")


@pytest.mark.parametrize(
    "breakage, message",
    [
        (lambda d: (d / "v2" / "index.html").write_text("<html></html>"), "must include"),
        (lambda d: (d / "v3").mkdir(), "folders without a game.json version"),
        (lambda d: (d / "v2" / "index.html").unlink(), "v2/index.html is missing"),
        (lambda d: (d / "v1").mkdir(), "only the newest version has a folder"),
        (lambda d: (d / "thumb.webp").unlink(), "thumb.webp is missing"),
        (lambda d: (d / "thumb.webp").write_bytes(b"ei kuva"), "not a WebP image"),
        (lambda d: (d / "thumb.webp").write_bytes(small_webp()), "found 3 x 4"),
        # The right size in its header, but cut short.
        (lambda d: (d / "thumb.webp").write_bytes(THUMB[:-4]), "not a WebP image"),
    ],
)
def test_build_refuses_a_broken_game(tmp_path, breakage, message):
    make_game(tmp_path, "peli", [game_page("a"), game_page("b")])
    breakage(tmp_path / "peli")
    with pytest.raises(build.GameError, match=message):
        build.build_catalog(tmp_path)


def test_a_version_number_is_a_positive_whole_number(tmp_path):
    make_game(tmp_path, "peli", [game_page("a")])
    meta = json.loads((tmp_path / "peli" / "game.json").read_text())
    meta["versions"][0]["n"] = 0
    (tmp_path / "peli" / "game.json").write_text(json.dumps(meta))
    with pytest.raises(build.GameError, match="must rise"):
        build.build_catalog(tmp_path)


# --- How a game is played on a computer (#1138) ---
KEYS = "  var GAMES = {\n    keppi: { hint: 'x' },\n    'kaksi-nappia': jump,\n  };\n  var OWN = {\n    nopsa: {},\n  };\n"


def test_a_game_with_unsettled_computer_controls_is_refused_and_told_the_ways_out():
    with pytest.raises(build.GameError) as e:
        build.check_desktop({"keppi", "uusi"}, KEYS, {})
    said = str(e.value)
    assert said.startswith("uusi: ")
    assert all(way in said for way in ("GAMES", "OWN", "MOUSE_IS_ENOUGH", "only after playing a whole round of it with a mouse"))


def test_keys_or_a_mark_with_a_reason_settle_the_computer_controls():
    build.check_desktop({"keppi", "kaksi-nappia", "nopsa", "hiiri"}, KEYS, {"hiiri": "clicks on the cards"})


@pytest.mark.parametrize("mark, message", [
    ({"hiiri": " "}, "hiiri: its mark .* must say what the mouse does"),
    ({"hiiri": "clicks", "keppi": "clicks"}, "keppi: has a line"),
    ({"hiiri": "clicks", "poissa": "clicks"}, "poissa: .* no such game"),
])
def test_a_wrong_mouse_mark_is_refused(mark, message):
    with pytest.raises(build.GameError, match=message):
        build.check_desktop({"keppi", "hiiri"}, KEYS, mark)


def test_the_build_of_the_real_games_checks_them(tmp_path, monkeypatch):
    monkeypatch.setattr(build, "check_desktop", lambda slugs, script: (_ for _ in ()).throw(build.GameError(f"{len(slugs)}")))
    with pytest.raises(build.GameError, match=str(len(list((ROOT / "games").glob("*/game.json"))))):
        build.build(ROOT / "games", ROOT / "public", tmp_path / "out")


def test_the_real_games_build(tmp_path):
    catalog = build.build(ROOT / "games", ROOT / "public", tmp_path / "out")
    assert any(g["slug"] == "sormiskeitti" for g in catalog["games"])
    sw = (tmp_path / "out" / "sw.js").read_text()
    assert "__BUILD_ID__" not in sw
    # The published site carries every library file; only the tests' own build leaves them out.
    lib = ROOT / "public" / "lib"
    assert [p for p in lib.rglob("*") if p.is_file()
            and not (tmp_path / "out" / "lib" / p.relative_to(lib)).is_file()] == []


def test_the_tests_site_serves_lib_from_public_or_from_its_own_copy(site):
    """(eerovil/agentdeck#6314)"""
    def get(path):
        try:
            return urllib.request.urlopen(site.url + path).read()
        except urllib.error.HTTPError as e:
            return e.code

    name = "lib/three-r187/LICENSE"
    source = ROOT / "public" / name
    site.build()
    assert not (site.out / "lib").exists()
    assert get(name) == source.read_bytes()
    assert get("lib/three-r187/missing.js") == 404
    (site.own_lib() / "three-r187" / "LICENSE").unlink()
    assert get(name) == 404 and source.is_file()
    site.build()
    assert get(name) == source.read_bytes()


def test_the_site_is_ready_for_cloudflare_pages(tmp_path):
    build.build(ROOT / "games", ROOT / "public", tmp_path / "out")
    # Pages answers a missing file with 404.html; without one it sends the shelf with a 200.
    assert (tmp_path / "out" / "404.html").is_file()
    # Pages redirects index.html to './', and the service worker cannot answer a page load
    # with a redirected response, so it caches the shelf as './' only.
    assert "'index.html'" not in (tmp_path / "out" / "sw.js").read_text()


def test_build_id_changes_when_the_catalog_changes(tmp_path):
    games = tmp_path / "games"
    make_game(games, "yksi", [game_page("a")])
    build.build(games, ROOT / "public", tmp_path / "a")
    make_game(games, "kaksi", [game_page("b")])
    build.build(games, ROOT / "public", tmp_path / "b")
    assert (tmp_path / "a" / "sw.js").read_text() != (tmp_path / "b" / "sw.js").read_text()


def test_each_game_has_its_picture_under_a_name_that_changes_with_it(tmp_path):
    games = tmp_path / "games"
    make_game(games, "peli", [game_page("a")])
    first = build.build(games, ROOT / "public", tmp_path / "a")["games"][0]["thumb"]
    assert first.startswith("thumbs/peli-") and first.endswith(".webp")
    assert (tmp_path / "a" / first).read_bytes() == (games / "peli" / "thumb.webp").read_bytes()
    # Served from thumbs/ only: under games/ the service worker would keep an old one forever.
    assert not (tmp_path / "a" / "games" / "peli" / "thumb.webp").exists()
    # A version's own file of the same name is part of the game and is published.
    (games / "peli" / "v1" / "thumb.webp").write_bytes(b"pelin oma kuva")
    (games / "peli" / "thumb.webp").write_bytes(base64.b64decode("UklGRi4AAABXRUJQVlA4TCEAAAAvZ8F3AAdQniIXpf8BAkmb98+/7RH9z93/+3//7//9ZwwA"))
    assert (tmp_path / "a" / "games" / "peli" / "v1").is_dir()
    second = build.build(games, ROOT / "public", tmp_path / "b")
    assert (tmp_path / "b" / "games" / "peli" / "v1" / "thumb.webp").read_bytes() == b"pelin oma kuva"
    assert second["games"][0]["thumb"] != first


def test_make_thumb_crops_a_screenshot_to_3_by_4(tmp_path):
    Image = pytest.importorskip("PIL.Image")
    import make_thumb

    Image.new("RGB", (360, 740), (10, 20, 30)).save(tmp_path / "shot.png")
    make_thumb.make_thumb(tmp_path / "shot.png", tmp_path / "thumb.webp")
    with Image.open(tmp_path / "thumb.webp") as img:
        assert (img.format, img.size) == ("WEBP", (360, 480))


def test_every_real_game_has_a_picture_that_opens():
    Image = pytest.importorskip("PIL.Image")
    for game_dir in (ROOT / "games").iterdir():
        assert build.webp_size((game_dir / "thumb.webp").read_bytes()) == (360, 480), game_dir.name
        with Image.open(game_dir / "thumb.webp") as img:
            img.load()
            assert (img.format, img.size) == ("WEBP", (360, 480)), game_dir.name


def git(cwd, *args):
    subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True)


@pytest.fixture
def repo(tmp_path):
    git(tmp_path, "init", "-q", "-b", "main")
    git(tmp_path, "config", "user.email", "t@example.com")
    git(tmp_path, "config", "user.name", "t")
    make_game(tmp_path / "games", "peli", [game_page("a")])
    git(tmp_path, "add", ".")
    git(tmp_path, "commit", "-qm", "v1")
    return tmp_path


def test_a_new_version_passes(repo):
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")])
    make_game(repo / "games", "toinen", [game_page("c")])
    assert problems("main", cwd=str(repo)) == []


def test_editing_a_published_version_fails(repo):
    (repo / "games" / "peli" / "v1" / "index.html").write_text(game_page("muutettu"))
    assert "make a new version" in problems("main", cwd=str(repo))[0]


def publish(repo, msg):
    git(repo, "add", "-A")
    git(repo, "commit", "-qm", msg)


def test_a_new_version_moves_the_old_folder_away(repo):
    # git mv games/peli/v1 games/peli/v2, then the change (#346): v1 goes whole.
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")])
    assert not (repo / "games" / "peli" / "v1").exists()
    assert problems("main", cwd=str(repo)) == []


def test_a_published_version_may_not_go_without_a_newer_one(repo):
    import shutil
    shutil.rmtree(repo / "games" / "peli" / "v1")
    assert "newer version folder" in problems("main", cwd=str(repo))[0]


def test_a_published_version_may_not_be_deleted_in_part(repo):
    (repo / "games" / "peli" / "v1" / "muu.js").write_text("// toinen tiedosto")
    publish(repo, "muu.js")
    (repo / "games" / "peli" / "v1" / "muu.js").unlink()  # one file gone, the folder stays
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")], only_newest=False)
    assert "delete it whole" in problems("main", cwd=str(repo))[0]


def test_a_removed_game_may_go_whole(repo):
    # #469: Eero removed Ottelu; a game named in scripts/removed_games.py goes, folders and game.json.
    make_game(repo / "games", "vanha", [game_page("x")])
    publish(repo, "vanha")
    import shutil
    shutil.rmtree(repo / "games" / "vanha")
    assert problems("main", cwd=str(repo), removed={"vanha": "#469"}) == []


def test_any_other_game_may_not_be_removed(repo):
    import shutil
    shutil.rmtree(repo / "games" / "peli")
    found = problems("main", cwd=str(repo), removed={"vanha": "#469"})
    assert any("newer version folder" in p for p in found)
    assert any("a published game cannot be removed" in p for p in found)


def test_a_removed_game_may_not_go_in_part(repo):
    # Only its game.json gone, its folder left: still refused.
    (repo / "games" / "peli" / "game.json").unlink()
    assert any("cannot be removed" in p for p in problems("main", cwd=str(repo), removed={"peli": "#469"}))
    # Its folder gone, its game.json left: the folder needs a newer one, as for any game.
    git(repo, "checkout", "--", "games/peli/game.json")
    import shutil
    shutil.rmtree(repo / "games" / "peli" / "v1")
    assert any("newer version folder" in p for p in problems("main", cwd=str(repo), removed={"peli": "#469"}))


def test_the_real_removed_games_are_gone():
    from removed_games import REMOVED
    assert "ottelu" in REMOVED
    assert not any((ROOT / "games" / s).exists() for s in REMOVED)


def test_a_removed_game_goes_to_the_shelf_and_cannot_come_back(tmp_path):
    games = tmp_path / "games"
    make_game(games, "peli", [game_page("a")])
    catalog = build.build(games, ROOT / "public", tmp_path / "out", removed={"vanha": "#469"})
    assert catalog["removed"] == ["vanha"] and [g["slug"] for g in catalog["games"]] == ["peli"]
    rules = [line.split() for line in (tmp_path / "out" / "_redirects").read_text().splitlines() if not line.startswith("#")]
    assert ["/games/vanha", "/", "302"] in rules and ["/games/vanha/*", "/", "302"] in rules
    make_game(games, "vanha", [game_page("b")])
    with pytest.raises(build.GameError, match="cannot come back"):
        build.build(games, ROOT / "public", tmp_path / "out", removed={"vanha": "#469"})


def test_an_old_number_is_never_used_again(repo):
    make_game(repo / "games", "peli", [game_page("a"), game_page("b"), game_page("c")])
    publish(repo, "v3")
    # A later change puts a new folder at v2, below the v3 phones may already have.
    (repo / "games" / "peli" / "v2").mkdir()
    (repo / "games" / "peli" / "v2" / "index.html").write_text(game_page("uusi"))
    assert any("never an old one" in p for p in problems("main", cwd=str(repo)))


def test_version_numbers_may_skip_but_only_rise(tmp_path):
    make_game(tmp_path, "peli", [game_page("a"), game_page("b"), game_page("c")])
    meta = json.loads((tmp_path / "peli" / "game.json").read_text())
    meta["versions"] = [meta["versions"][0], meta["versions"][2]]  # Puhelinkoppi's withdrawn v3 and v4
    (tmp_path / "peli" / "game.json").write_text(json.dumps(meta))
    assert [v["n"] for v in build.load_game(tmp_path / "peli")["versions"]] == [1, 3]
    meta["versions"].reverse()
    (tmp_path / "peli" / "game.json").write_text(json.dumps(meta))
    with pytest.raises(build.GameError, match="must rise"):
        build.load_game(tmp_path / "peli")


def test_only_the_newest_version_is_served_and_the_older_ones_go_to_it(tmp_path):
    games = tmp_path / "games"
    make_game(games, "peli", [game_page("a"), game_page("b"), game_page("c")])
    catalog = build.build(games, ROOT / "public", tmp_path / "out")
    # The history stays in the catalog, for the game's page.
    assert [v["n"] for v in catalog["games"][0]["versions"]] == [1, 2, 3]
    assert sorted(p.name for p in (tmp_path / "out" / "games" / "peli").iterdir()) == ["v3"]
    lines = (tmp_path / "out" / "_redirects").read_text().splitlines()
    rules = [line.split() for line in lines if not line.startswith("#")]
    assert ["/games/peli/v1/", "/games/peli/v3/", "302"] in rules
    assert ["/games/peli/v2", "/games/peli/v3/", "302"] in rules
    assert ["/games/peli/v2/index.html", "/games/peli/v3/", "302"] in rules
    assert not any(r[0].startswith("/games/peli/v3") for r in rules)
    # Pages allows only 100 rules with a * or a :placeholder; these are all plain ones, but for
    # one per removed game (#469).
    stars = [r for r in rules if "*" in r[0] or ":" in r[0]]
    assert stars == [[f"/games/{slug}/*", "/", "302"] for slug in sorted(build.REMOVED)]


def test_a_skipped_number_goes_to_the_newest_too(tmp_path):
    # Puhelinkoppi's v3 and v4 were published, then withdrawn and left out of game.json.
    games = tmp_path / "games"
    make_game(games, "koppi", [game_page("a"), game_page("b"), game_page("c"), game_page("d"), game_page("e")])
    meta = json.loads((games / "koppi" / "game.json").read_text())
    meta["versions"] = [meta["versions"][0], meta["versions"][1], meta["versions"][4]]
    (games / "koppi" / "game.json").write_text(json.dumps(meta))
    build.build(games, ROOT / "public", tmp_path / "out")
    rules = [line.split() for line in (tmp_path / "out" / "_redirects").read_text().splitlines() if not line.startswith("#")]
    for n in (1, 2, 3, 4):
        assert [f"/games/koppi/v{n}/", "/games/koppi/v5/", "302"] in rules


def test_the_real_redirects_fit_cloudflare_pages(tmp_path):
    build.build(ROOT / "games", ROOT / "public", tmp_path / "out")
    rules = [line.split() for line in (tmp_path / "out" / "_redirects").read_text().splitlines() if not line.startswith("#")]
    # Pages counts every line from the first with a * on towards its 100, so those are the last ones.
    star = next(i for i, r in enumerate(rules) if "*" in r[0])
    assert 0 < star <= 2000 and len(rules) - star <= 100
    assert all("*" in r[0] for r in rules[star:])
    # Puhelinkoppi's withdrawn v3 and v4 were published once, so they go to the newest too.
    assert ["/games/puhelinkoppi/v3/", "/games/puhelinkoppi/v11/", "302"] in rules
    assert ["/games/puhelinkoppi/v4/", "/games/puhelinkoppi/v11/", "302"] in rules
    # The address the site itself writes is there for every old version of every game.
    sources = {r[0] for r in rules}
    for g in json.loads((tmp_path / "out" / "catalog.json").read_text())["games"]:
        for n in range(1, g["versions"][-1]["n"]):
            assert f"/games/{g['slug']}/v{n}/" in sources


def test_past_the_limit_the_addresses_in_use_stay(monkeypatch):
    monkeypatch.setattr(build, "REDIRECT_LIMIT", 9)
    catalog = {"games": [{"slug": s, "versions": [{"n": 4}]} for s in ("a", "b")], "removed": ["c"]}
    rules = [line.split()[0] for line in build.redirects(catalog).splitlines()[1:]]
    assert rules == ["/games/c"] + [f"/games/{s}/v{n}/" for s in "ab" for n in (1, 2, 3)] + [
        "/games/a/v3", "/games/b/v3", "/games/c/*"]


def test_rewriting_a_published_entry_fails(repo):
    meta = json.loads((repo / "games" / "peli" / "game.json").read_text())
    meta["versions"][0]["note"] = "toinen"
    (repo / "games" / "peli" / "game.json").write_text(json.dumps(meta))
    assert "only append" in problems("main", cwd=str(repo))[0]


def add_lib(repo, folder, text):
    d = repo / "public" / "lib" / folder
    d.mkdir(parents=True, exist_ok=True)
    (d / "kirjasto.js").write_text(text)


def test_a_published_library_file_never_changes(repo):
    add_lib(repo, "kirjasto-r1", "export const a = 1;\n")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "lib")
    add_lib(repo, "kirjasto-r1", "export const a = 2;\n")
    assert "library file never changes" in problems("main", cwd=str(repo))[0]
    (repo / "public" / "lib" / "kirjasto-r1" / "kirjasto.js").unlink()
    assert "library file never changes" in problems("main", cwd=str(repo))[0]


def test_a_new_library_release_is_a_new_folder(repo):
    add_lib(repo, "kirjasto-r1", "export const a = 1;\n")
    git(repo, "add", ".")
    git(repo, "commit", "-qm", "lib")
    add_lib(repo, "kirjasto-r2", "export const a = 2;\n")
    assert problems("main", cwd=str(repo)) == []


def test_a_branch_from_an_older_main_is_not_blamed_for_main_s_newer_release(repo):
    # #555: main publishes v2 while a branch made from its v1 is checked; the branch changed nothing.
    git(repo, "checkout", "-qb", "haara")
    make_game(repo / "games", "toinen", [game_page("c")])
    publish(repo, "toinen v1")
    git(repo, "checkout", "-q", "main")
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")])
    publish(repo, "peli v2")
    git(repo, "checkout", "-q", "haara")
    assert problems("main", cwd=str(repo)), "main's tip blames the branch for main's own v2"
    assert problems(merge_base("main", cwd=str(repo)) or "main", cwd=str(repo)) == []
    # An edit to a version published before the branch left main still fails.
    (repo / "games" / "peli" / "v1" / "index.html").write_text(game_page("muutettu"))
    assert "make a new version" in problems(merge_base("main", cwd=str(repo)) or "main", cwd=str(repo))[0]


def test_merge_base_is_none_when_git_cannot_tell(repo):
    assert merge_base("ei-tallaista", cwd=str(repo)) is None


def test_main_names_the_merge_base_also_when_it_is_the_given_sha(repo, monkeypatch, capsys):
    # The review on #556: an ancestor SHA given straight is its own merge base, found, not a fallback.
    sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=repo, check=True, capture_output=True, text=True).stdout.strip()
    monkeypatch.chdir(repo)
    monkeypatch.setattr("sys.argv", ["check_immutable.py", sha])
    assert check_immutable.main() == 0
    out = capsys.readouterr().out
    assert f"merge base {sha[:12]}" in out and "no merge base" not in out


def test_main_falls_back_to_the_ref_with_no_merge_base(repo, monkeypatch, capsys):
    # An orphan branch shares no history with HEAD: compared with the ref itself, and said so.
    git(repo, "checkout", "-q", "--orphan", "irti")
    git(repo, "commit", "-qm", "irti")
    git(repo, "checkout", "-q", "main")
    monkeypatch.chdir(repo)
    monkeypatch.setattr("sys.argv", ["check_immutable.py", "irti"])
    check_immutable.main()
    assert "no merge base found" in capsys.readouterr().out


def test_a_number_main_took_since_the_branch_left_is_still_refused(repo):
    # #555: the merge base does not hide a number main published after the branch left it.
    git(repo, "checkout", "-qb", "haara")
    git(repo, "checkout", "-q", "main")
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")])
    publish(repo, "peli v2 on main")
    git(repo, "checkout", "-q", "haara")
    make_game(repo / "games", "peli", [game_page("a"), game_page("oma")])
    base = merge_base("main", cwd=str(repo))
    assert problems(base, cwd=str(repo)) == []
    assert any("never an old one" in p for p in problems(base, cwd=str(repo), tip="main"))


def test_main_compares_with_the_merge_base(repo, monkeypatch, capsys):
    git(repo, "checkout", "-qb", "haara")
    git(repo, "checkout", "-q", "main")
    make_game(repo / "games", "peli", [game_page("a"), game_page("b")])
    publish(repo, "peli v2 on main")
    git(repo, "checkout", "-q", "haara")
    monkeypatch.chdir(repo)
    monkeypatch.setattr("sys.argv", ["check_immutable.py", "main"])
    assert check_immutable.main() == 0
    assert "merge base" in capsys.readouterr().out
    (repo / "games" / "peli" / "v1" / "index.html").write_text(game_page("muutettu"))
    assert check_immutable.main() == 1


def test_solo_declaration_needs_a_real_multiplayer_version(tmp_path, monkeypatch):
    base = game_page("a")
    marker = '<script src="../../../back.js"></script>'
    make_game(tmp_path, "iso", [base.replace(marker,
        '<script src="../../../rooms.js" data-game="iso" data-min="2" data-max="8"></script>\n' + marker)])
    make_game(tmp_path, "yksin", [base])
    monkeypatch.setitem(build.SOLO, 'iso/1', 'current')
    games = {g["slug"]: g for g in build.build_catalog(tmp_path)["games"]}
    assert games["iso"]["solo"] == [1]
    assert "solo" not in games["yksin"] and "room" not in games["yksin"]
    monkeypatch.setitem(build.SOLO, 'iso/1', 'disabled')
    assert "solo" not in build.load_game(tmp_path / "iso")
    monkeypatch.setitem(build.SOLO, 'iso/2', 'current')
    with pytest.raises(build.GameError, match="unknown"):
        build.load_game(tmp_path / "iso")
    monkeypatch.delitem(build.SOLO, 'iso/2')
    monkeypatch.setitem(build.SOLO, 'yksin/1', 'current')
    with pytest.raises(build.GameError, match="multiplayer"):
        build.load_game(tmp_path / "yksin")
