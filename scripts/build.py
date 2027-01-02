#!/usr/bin/env python3
"""Build the site: check every game, write catalog.json, copy the shell and the games.

    python3 scripts/build.py                     # games/ + public/ -> _site/
    python3 scripts/build.py --games X --out Y   # what the tests use

The service worker gets a build id made from everything it serves except the games,
so each deploy that changes the shell or the catalog is a new worker and phones update.

Only each game's newest version is served (#346). Its older versions stay in game.json as
history, and `_redirects` sends their addresses to the newest one.
"""

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import link_previews
from removed_games import REMOVED

ROOT = Path(__file__).resolve().parent.parent
SOLO = json.loads((ROOT / "rooms/solo.json").read_text())
BACK_SCRIPT = '<script src="../../../back.js"></script>'
# The chip may sit in another corner: <script src="../../../back.js" data-corner="bottom-left">.
BACK_SCRIPT_RE = re.compile(r'<script src="\.\./\.\./\.\./back\.js"[^>]*></script>')
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]*$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Each game's picture for the shelf (#33), beside game.json; scripts/make_thumb.py makes it.
THUMB = "thumb.webp"
THUMB_SIZE = (360, 480)
# A shared library a version loads from public/lib/ (#99), e.g. '../../../lib/three-r187/three.module.js'.
LIB_REF = re.compile(r"""['"]\.\./\.\./\.\./lib/([^'"?#]+)""")
LIB_DIR = ROOT / "public" / "lib"
ROOM_SCRIPT_RE = re.compile(r'<script[^>]+src="\.\./\.\./\.\./rooms\.js"[^>]*>')
ROOM_MAX_RE = re.compile(r'data-max="([2-8])"')
# Shelf groups (#153): a game.json with "group": "<key>". The shelf once showed a group as one
# card; since #523 it lists every game on its own, and a group only gives its games their category.
# A key is a shelf address like a game's slug (the old group page), so no game may take it.
GROUPS = {
    "yleisurheilu": {
        "title": "Yleisurheilu",
        "description": "Juoksut, hypyt ja heitot, jokainen omana pelinään.",
    },
}

# The shelf's categories (#523), in the order of their buttons: each game.json names one with
# "category": "<key>" (a game in a group with none takes the group's key). A key is a shelf
# address too (#/<key> opens the shelf with that button on), so no game may take it.
CATEGORIES = {
    "kaverikaaos": "Kaverikaaos",
    "talvi": "Talvi",
    "yleisurheilu": "Yleisurheilu",
    "pallo": "Pallo ja maali",
    "temput": "Temput",
    "vauhti": "Vauhti",
    "seikkailu": "Seikkailu",
    "rauhalliset": "Rauhalliset",
}


def webp_size(data: bytes) -> tuple[int, int] | None:
    """Width and height of a WebP image, read from its header; None when it is not one.

    A file cut short is not one either: the RIFF header gives the whole file's length.
    tests/test_build.py decodes every real game's picture with Pillow as well."""
    if len(data) < 30 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        return None
    if int.from_bytes(data[4:8], "little") + 8 != len(data):
        return None
    kind = data[12:16]
    if kind == b"VP8 " and data[23:26] == b"\x9d\x01\x2a":
        return int.from_bytes(data[26:28], "little") & 0x3FFF, int.from_bytes(data[28:30], "little") & 0x3FFF
    if kind == b"VP8L" and data[20] == 0x2F:
        bits = int.from_bytes(data[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    if kind == b"VP8X":
        return int.from_bytes(data[24:27], "little") + 1, int.from_bytes(data[27:30], "little") + 1
    return None

# How a game is played on a computer (#1138) is settled before it goes out: a line in GAMES or OWN in
# public/nappaimet.js, or a mark here with what the mouse does. Mark a game only after playing a whole
# round of it with a mouse at 1280 x 720; "one finger is enough" read from the code does not count.
MOUSE_IS_ENOUGH = {
    "lumisota": "drag to move the map, click to send the troops or place a house, hold and drag to pick troops",
    "dumpling": "hold the button to whine, click the shelf, drag to open and squeeze",
    "curling": "drag to throw, rub to sweep",
    "frisbeegolf": "drag to aim and throw",
    "kaupungit": "clicks on the map",
    "kiekkoammunta": "drag to aim, let go to shoot",
    "lahjarinki": "clicks and drags on the presents",
    "lukumetsa": "clicks on the answers",
    "marjakori": "clicks and drags on the berries",
    "meikki": "drag to paint the face",
    "minigolf": "drag back and let go",
    "molekyylit": "clicks and a slider",
    "molkky": "a click aims, a drag throws",
    "myyrajahti": "clicks on the moles",
    "noyhta": "drags on the picture",
    "paperi": "drag to draw, the wheel zooms",
    "pasianssi": "clicks and drags on the cards",
    "pilkki": "clicks, a circle to drill, hold to reel; no pinch zoom",
    "pingis": "the held mouse is the bat",
    "puhelinkoppi": "a flick throws",
    "pukin-reki": "a click turns a present, a drag moves it",
    "raksa": "drag or hold, one thing at a time",
    "robottipuutarha": "clicks on the blocks",
    "saappaanheitto": "circle the mouse, let go to throw",
    "sanamatka": "clicks on the answers",
    "shakki": "clicks or drags on the pieces",
    "tikka": "hold to aim, let go to throw",
    "torni": "a click drops the floor",
    "vauvan-syotto": "drag the spoon",
}


class GameError(Exception):
    pass


def load_game(game_dir: Path, lib_dir: Path = LIB_DIR) -> dict:
    slug = game_dir.name
    if not SLUG.match(slug):
        raise GameError(f"{slug}: a game folder name is lowercase letters, digits and dashes")
    meta_path = game_dir / "game.json"
    if not meta_path.is_file():
        raise GameError(f"{slug}: game.json is missing")
    meta = json.loads(meta_path.read_text())
    for key in ("title", "description", "versions"):
        if not meta.get(key):
            raise GameError(f"{slug}: game.json needs {key}")
    versions = meta["versions"]
    # Numbered in rising order. A number may be missing (Puhelinkoppi's withdrawn v3 and v4), but
    # is never used twice: a phone may keep an old version's files in its offline cache.
    last = 0
    for v in versions:
        i = v.get("n")
        if not isinstance(i, int) or i <= last:
            raise GameError(f"{slug}: version numbers must rise (found {i!r} after {last})")
        last = i
        if not DATE.match(str(v.get("date", ""))):
            raise GameError(f"{slug} v{i}: date must be YYYY-MM-DD")
        if not v.get("note"):
            raise GameError(f"{slug} v{i}: note is missing")
    # Only the newest version has a folder (#346); the older entries are its history.
    i = last
    page = game_dir / f"v{i}" / "index.html"
    if not page.is_file():
        raise GameError(f"{slug} v{i}: v{i}/index.html is missing")
    html = page.read_text()
    if not BACK_SCRIPT_RE.search(html):
        raise GameError(f"{slug} v{i}: index.html must include {BACK_SCRIPT}")
    for ref in LIB_REF.findall(html):
        if not (lib_dir / ref).is_file():
            raise GameError(f"{slug} v{i}: index.html loads lib/{ref}, which is not in public/lib/")
    thumb = game_dir / THUMB
    if not thumb.is_file():
        raise GameError(f"{slug}: {THUMB} is missing (python3 scripts/make_thumb.py {slug} <screenshot.png>)")
    size = webp_size(thumb.read_bytes())
    if size != THUMB_SIZE:
        found = "not a WebP image" if size is None else f"{size[0]} x {size[1]}"
        raise GameError(f"{slug}: {THUMB} must be a 360 x 480 WebP, found {found} (python3 scripts/make_thumb.py)")
    folders = {p.name for p in game_dir.iterdir() if p.is_dir() and re.match(r"^v\d+$", p.name)}
    extra = folders - {f"v{v['n']}" for v in versions}
    if extra:
        raise GameError(f"{slug}: folders without a game.json version: {', '.join(sorted(extra))}")
    old = folders - {f"v{last}"}
    if old:
        raise GameError(f"{slug}: only the newest version has a folder; delete {', '.join(sorted(old, key=lambda f: int(f[1:])))} (#346)")
    # The host's game picker uses the actual capacity of each newest room version.
    room_script = ROOM_SCRIPT_RE.search(html)
    room_match = ROOM_MAX_RE.search(room_script.group(0)) if room_script else None
    room_max = int(room_match.group(1)) if room_match else 5
    group = meta.get("group")
    # A list or an object in game.json would raise TypeError in the `in` tests below.
    if group is not None and (not isinstance(group, str) or group not in GROUPS):
        raise GameError(f"{slug}: game.json names an unknown group {group!r} (GROUPS in scripts/build.py)")
    # Key presence, not truthiness: a written but empty or malformed category is refused, not
    # quietly replaced by the group's.
    category = meta["category"] if "category" in meta else (group if group in CATEGORIES else None)
    if category is None:
        raise GameError(f"{slug}: game.json needs a category, one of {', '.join(CATEGORIES)} (CATEGORIES in scripts/build.py)")
    if not isinstance(category, str) or category not in CATEGORIES:
        raise GameError(f"{slug}: game.json names an unknown category {category!r} (CATEGORIES in scripts/build.py)")
    declared = {key for key in SOLO if key.startswith(slug + "/")}
    if declared - {f"{slug}/{v['n']}" for v in versions} or any(
        SOLO[key] not in ("legacy", "current", "disabled") for key in declared
    ):
        raise GameError(f"{slug}: unknown solo version or setting")
    solo = [v["n"] for v in versions if SOLO.get(f"{slug}/{v['n']}") in ("legacy", "current")]
    if declared and not room_script:
        raise GameError(f"{slug}: solo joining requires multiplayer")
    return {
        **({"solo": solo} if solo else {}),
        "slug": slug,
        "title": meta["title"],
        "description": meta["description"],
        **({"group": group} if group else {}),
        "category": category,
        **({"room": {"max": room_max}} if room_script else {}),
        # A new picture gets a new name, so no phone keeps showing an old one from its cache.
        "thumb": f"thumbs/{slug}-{hashlib.sha256(thumb.read_bytes()).hexdigest()[:8]}.webp",
        "versions": [{"n": v["n"], "date": v["date"], "note": v["note"], "issue": v.get("issue")} for v in versions],
    }


def merged_at(version_dir: Path) -> float:
    """When the version folder came to git: its last commit's time, which is its merge, since a
    published folder never changes (rule 1). A folder not yet committed (an agent's local build)
    counts as now. Outside git, or in a shallow clone, every folder ties and the slug decides."""
    try:
        out = subprocess.run(
            ["git", "log", "-1", "--format=%ct", "--", version_dir.name],
            cwd=version_dir.parent, capture_output=True, text=True, timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return 0.0
    if out.returncode:
        return 0.0
    return float(out.stdout.strip() or "inf")


def added_at(game_dir: Path) -> float:
    """When the game first came to git: the commit that added its game.json (#523). Its first
    version folder is gone (#346), so this is what tells two games released the same day apart.
    Not yet committed counts as now; outside git, or in a shallow clone, every game ties."""
    try:
        out = subprocess.run(
            ["git", "log", "--diff-filter=A", "--format=%ct", "--", "game.json"],
            cwd=game_dir, capture_output=True, text=True, timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return 0.0
    if out.returncode:
        return 0.0
    # The oldest add, if the file was ever deleted and added again.
    lines = out.stdout.split()
    return float(lines[-1]) if lines else float("inf")


def build_catalog(games_dir: Path, lib_dir: Path = LIB_DIR, removed=REMOVED) -> dict:
    games = [load_game(d, lib_dir=lib_dir) for d in sorted(games_dir.iterdir()) if d.is_dir()]
    if games_dir.resolve() == ROOT / "games":
        unknown = set(SOLO) - {f"{g['slug']}/{v['n']}" for g in games for v in g["versions"]}
        if unknown:
            raise GameError(f"unknown solo game or version: {sorted(unknown)}")
    back = {g["slug"] for g in games} & set(removed)
    if back:
        raise GameError(f"{', '.join(sorted(back))}: a removed game (scripts/removed_games.py) cannot come back; "
                        "phones send its address to the shelf")
    # Newest version first, so a fresh game or version is at the top of the shelf (and under
    # Päivitetyt, #279). Versions merged on the same day go by their merge time: by slug alone,
    # 28 games updated on one day sat in reverse alphabetical order, today's new ones low.
    when = {g["slug"]: merged_at(games_dir / g["slug"] / f"v{g['versions'][-1]['n']}") for g in games}
    games.sort(key=lambda g: (g["versions"][-1]["date"], when[g["slug"]], g["slug"]), reverse=True)
    taken = {g["slug"] for g in games} & (set(GROUPS) | set(CATEGORIES))
    if taken:
        raise GameError(f"{', '.join(sorted(taken))}: a game's slug is a group's or a category's address "
                        "(GROUPS and CATEGORIES in scripts/build.py)")
    # /<slug> is the game's own address (#1073), beside the site's own files and folders.
    own = link_previews.TAKEN | {p.stem for p in (ROOT / "public").iterdir()}
    clash = {g["slug"] for g in games} & own
    if clash:
        raise GameError(f"{', '.join(sorted(clash))}: a game's slug is an address of the site's own")
    # The shelf's Uudet (#523): a rank, 1 for the first game released, by the first version's day,
    # then by when its game.json came to git, then by slug. The shelf shows the highest first.
    added = {g["slug"]: added_at(games_dir / g["slug"]) for g in games}
    for i, g in enumerate(sorted(games, key=lambda g: (g["versions"][0]["date"], added[g["slug"]], g["slug"])), start=1):
        g["released"] = i
    used = {g["group"] for g in games if "group" in g}
    groups = [{"slug": k, **v} for k, v in GROUPS.items() if k in used]
    have = {g["category"] for g in games}
    categories = [{"slug": k, "title": v} for k, v in CATEGORIES.items() if k in have]
    # Games removed whole (#469): sw.js drops their cached files and sends their pages to the shelf.
    return {"games": games, "groups": groups, "categories": categories, "removed": sorted(removed)}


REDIRECT_LIMIT = 2000  # Cloudflare Pages' own, for the lines without a *


def redirects(catalog: dict) -> str:
    """Cloudflare Pages' `_redirects`: an older version's address goes to the game's newest (#346).

    A link, a home-screen shortcut, a room code or a friend's invite may still name an old one.
    Only the page itself is sent on, as static lines: Pages allows 2000 of those but only 100
    with a `*`, and a phone that has the old page cached has its files cached with it. The query
    (`?huone=`) goes along. 302, because the newest moves on with each version.

    Pages drops every line past the 2000th without a word, so the ones in use come first: removed
    games, then `/v<N>/`, the only form the site itself writes. The two others get what is left.
    The lines with a `*` go last: Pages counts every line after the first of them, with a `*` or
    not, towards those 100 (v58's first deploy lost nearly every old link that way, #1002)."""
    lines = ["# Written by scripts/build.py: each game's older versions go to its newest (#346)."]
    # A removed game's every address goes to the shelf (#469): a link or a home-screen shortcut.
    removed = catalog.get("removed", [])
    lines += [f"/games/{slug} / 302" for slug in removed]
    pages, spare = [], []
    for g in sorted(catalog["games"], key=lambda g: g["slug"]):
        last = g["versions"][-1]["n"]
        to = f"/games/{g['slug']}/v{last}/"
        # Every number below the newest, a skipped one too (Puhelinkoppi's withdrawn v3 and v4 were
        # published before they went).
        for n in range(1, last):
            at = f"/games/{g['slug']}/v{n}"
            pages.append(f"{at}/ {to} 302")
            spare.append((last - n, f"{at} {to} 302", f"{at}/index.html {to} 302"))
    spare.sort()  # the most recent versions first
    lines += pages + [a for _, a, _ in spare] + [b for _, _, b in spare]
    lines = lines[:1 + REDIRECT_LIMIT] + [f"/games/{slug}/* / 302" for slug in removed]
    return "\n".join(lines) + "\n"


def key_lines(script: str, name: str) -> list[str]:
    """The games that have a line in `var GAMES = {` or `var OWN = {` of public/nappaimet.js."""
    return re.findall(r"^    '?([a-z0-9][a-z0-9-]*)'?:", script.split(f"var {name} = {{")[1].split("\n  }")[0], re.M)


def check_desktop(slugs, script: str, mouse=MOUSE_IS_ENOUGH) -> None:
    """Refuse a game nobody has settled the computer controls of, and a mark that is empty or out of date."""
    keys = {*key_lines(script, "GAMES"), *key_lines(script, "OWN")}
    for slug in sorted(set(slugs) - keys - set(mouse)):
        raise GameError(f"{slug}: how is it played on a computer? Give it a line in GAMES in public/nappaimet.js "
                        "(keys for its touch controls) or in OWN there (it reads the keyboard itself), or, only after playing "
                        "a whole round of it with a mouse, a mark in MOUSE_IS_ENOUGH in scripts/build.py (docs/making-games.md)")
    for slug, reason in mouse.items():
        if slug not in slugs:
            raise GameError(f"{slug}: marked in MOUSE_IS_ENOUGH, but there is no such game")
        if slug in keys:
            raise GameError(f"{slug}: has a line in public/nappaimet.js; take its mark out of MOUSE_IS_ENOUGH")
        if not reason.strip():
            raise GameError(f"{slug}: its mark in MOUSE_IS_ENOUGH must say what the mouse does")


def build(games_dir: Path, public_dir: Path, out_dir: Path, removed=REMOVED, with_lib=True) -> dict:
    """with_lib=False leaves lib/ out, for the tests, whose server reads it from public/ (tests/conftest.py)."""
    catalog = build_catalog(games_dir, public_dir / "lib", removed)
    if games_dir.resolve() == ROOT / "games":   # the tests' made-up games have no controls to settle
        check_desktop({g["slug"] for g in catalog["games"]}, (public_dir / "nappaimet.js").read_text(encoding="utf-8"))
    if out_dir.exists():
        shutil.rmtree(out_dir)
    shutil.copytree(public_dir, out_dir, ignore=lambda folder, names: (
        ["lib"] if not with_lib and Path(folder) == public_dir else []))
    # Classic scripts also run offline, before any catalogue fetch.
    offers = sorted(key for key in SOLO if SOLO[key] != "disabled")
    for script in ("rooms.js", "kaverit.js"):
        target = out_dir / script
        if target.exists():
            target.write_text(target.read_text().replace("/* SOLO_PAIRS */ []", json.dumps(sorted(SOLO) if script == "rooms.js" else offers)))
    newest = {g["slug"]: f"v{g['versions'][-1]['n']}" for g in catalog["games"]}

    def skip(folder, names):
        # Beside game.json: the picture and every version folder but the newest.
        if Path(folder).parent == games_dir:
            return [n for n in names if n in ("game.json", THUMB)
                    or (re.fullmatch(r"v\d+", n) and n != newest[Path(folder).name])]
        return []

    shutil.copytree(games_dir, out_dir / "games", ignore=skip)
    (out_dir / "_redirects").write_text(redirects(catalog))
    (out_dir / "thumbs").mkdir()
    for game in catalog["games"]:
        shutil.copyfile(games_dir / game["slug"] / THUMB, out_dir / game["thumb"])
    link_previews.write(out_dir, catalog["games"])
    catalog_text = json.dumps(catalog, ensure_ascii=False, indent=1) + "\n"
    (out_dir / "catalog.json").write_text(catalog_text)

    digest = hashlib.sha256(catalog_text.encode())
    digest.update(json.dumps(SOLO, sort_keys=True).encode())
    for path in sorted(public_dir.rglob("*")):
        if path.is_file():
            digest.update(path.relative_to(public_dir).as_posix().encode())
            digest.update(path.read_bytes())
    sw = out_dir / "sw.js"
    sw.write_text(sw.read_text().replace("__BUILD_ID__", digest.hexdigest()[:12]))
    return catalog


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--games", type=Path, default=ROOT / "games")
    ap.add_argument("--public", type=Path, default=ROOT / "public")
    ap.add_argument("--out", type=Path, default=ROOT / "_site")
    args = ap.parse_args()
    try:
        catalog = build(args.games, args.public, args.out)
    except GameError as e:
        print(f"build: {e}", file=sys.stderr)
        return 1
    n = sum(len(g["versions"]) for g in catalog["games"])
    print(f"build: {len(catalog['games'])} games, {n} versions -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
