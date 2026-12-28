"""What a chat app shows of a link to the site (#1073): a title, a sentence and a picture.

A chat app reads the page's own HTML and runs no scripts, and never sees what is after a `#`. So
each game has an address of its own, `/<slug>`: the shelf's page with that game's tags, which
public/app.js opens as the game's page. The served copy of a game's own index.html gets the same
tags; the file under games/ stays as it is (rule 1).
"""

import hashlib
import html
import io
import re
from pathlib import Path

from PIL import Image, ImageEnhance, ImageFilter

SITE = "https://pelit.vilpponen.fi/"  # a preview needs whole addresses
NAME = "Pelit"
ABOUT = "Suomenkielisiä pelejä kännykälle, yksin tai kavereiden kanssa. Avaa linkki ja pelaa heti."
ROOM_ABOUT = "Avaa linkki, niin pääset samaan peliin kaverin kanssa."
CARDS = "jako"  # the pictures' folder
CARD = (1200, 630)  # the size chat apps show large; JPEG, which all of them read
# Addresses of the site's own that are not files in public/.
TAKEN = {"api", "games", "thumbs", "kaverit", "index", CARDS}


def tags(title: str, about: str, picture: str, address: str) -> str:
    pairs = [
        ("property", "og:type", "website"),
        ("property", "og:site_name", NAME),
        ("property", "og:locale", "fi_FI"),
        ("property", "og:title", title),
        ("property", "og:description", about),
        ("property", "og:url", SITE + address),
        ("property", "og:image", SITE + picture),
        ("property", "og:image:width", str(CARD[0])),
        ("property", "og:image:height", str(CARD[1])),
        ("name", "twitter:card", "summary_large_image"),
    ]
    return "".join(f'\n<meta {kind}="{key}" content="{html.escape(value)}">' for kind, key, value in pairs)


def tagged(page: str, title: str, about: str, picture: str, address: str, page_title: str | None = None) -> str:
    """The page with the tags right after its <title>, and a description if it has none.
    page_title replaces the <title> and the description too."""
    if page_title is not None:
        page = re.sub(r"<title>.*?</title>", lambda _: f"<title>{html.escape(page_title)}</title>", page, count=1, flags=re.S)
        page = re.sub(r'\n?<meta name="description"[^>]*>', "", page)
    extra = tags(title, about, picture, address)
    if not re.search(r'<meta name="?description', page):
        extra = f'\n<meta name="description" content="{html.escape(about)}">' + extra
    return re.sub(r"</title>", lambda m: m.group(0) + extra, page, count=1)


def _jpeg(img: Image.Image) -> bytes:
    out = io.BytesIO()
    img.save(out, "JPEG", quality=85)
    return out.getvalue()


def _cover(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    """The middle of the picture, filling the size."""
    scale = max(size[0] / img.width, size[1] / img.height)
    w, h = size[0] / scale, size[1] / scale
    x, y = (img.width - w) / 2, (img.height - h) / 2
    return img.resize(size, Image.LANCZOS, box=(x, y, x + w, y + h))


def game_card(thumb: Path) -> bytes:
    """The game's upright shelf picture whole in the middle, over itself blurred and darker."""
    with Image.open(thumb) as f:
        img = f.convert("RGB")
    # Blurred small, then enlarged: the same look, many times quicker.
    back = _cover(img, (120, 63)).filter(ImageFilter.GaussianBlur(4)).resize(CARD, Image.BICUBIC)
    back = ImageEnhance.Brightness(back).enhance(0.55)
    w = round(CARD[1] * img.width / img.height)
    back.paste(img.resize((w, CARD[1]), Image.LANCZOS), ((CARD[0] - w) // 2, 0))
    return _jpeg(back)


def shelf_card(thumbs: list[Path]) -> bytes:
    """Up to eight games' pictures side by side, for the front page."""
    card = Image.new("RGB", CARD, (27, 30, 43))
    rows = 2 if len(thumbs) >= 8 else 1
    thumbs = thumbs[:8 if rows == 2 else 4]
    cols = max(1, len(thumbs) // rows)
    size = (CARD[0] // cols, CARD[1] // rows)
    for i, thumb in enumerate(thumbs):
        with Image.open(thumb) as f:
            card.paste(_cover(f.convert("RGB"), size), (i % cols * size[0], i // cols * size[1]))
    return _jpeg(card)


def write(out_dir: Path, games: list[dict]) -> None:
    """Into the built site: the pictures, each game's `<slug>.html` and the tags on every page."""
    (out_dir / CARDS).mkdir()

    def save(name: str, data: bytes) -> str:
        # Named by its content, as the thumbs are: a chat app keeps an address's picture for long.
        path = f"{CARDS}/{name}-{hashlib.sha256(data).hexdigest()[:8]}.jpg"
        (out_dir / path).write_bytes(data)
        return path

    index = out_dir / "index.html"
    shell = index.read_text()
    for g in games:
        picture = save(g["slug"], game_card(out_dir / g["thumb"]))
        said = (g["title"], g["description"], picture, g["slug"])
        # Cloudflare Pages serves <slug>.html at /<slug>. No slash at the end, so the page's
        # relative addresses (app.js, games/...) are the same as on the front page.
        (out_dir / f"{g['slug']}.html").write_text(tagged(shell, *said, page_title=f"{g['title']} · {NAME}"))
        page = out_dir / "games" / g["slug"] / f"v{g['versions'][-1]['n']}" / "index.html"
        page.write_text(tagged(page.read_text(), *said))
    picture = save("pelit", shelf_card([out_dir / g["thumb"] for g in games]))
    index.write_text(tagged(shell, NAME, ABOUT, picture, "", page_title=NAME))
    room = out_dir / "huone" / "index.html"
    if room.is_file():
        room.write_text(tagged(room.read_text(), "Tule mukaan peliin!", ROOM_ABOUT, picture, "huone/"))
