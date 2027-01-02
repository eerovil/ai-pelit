"""Scenes for scripts/playtest.py: the tests' careful driver at the wheel, the real thumbs for the controls."""

from pathlib import Path

DRIVER = Path(__file__).resolve().parents[2] / "tests" / "taksi_kuski.js"


def _shift(p, n, seconds):
    p.js(f"save('taso', {n}), menu(), 1")
    p.tap(f"#vuorot button:nth-child({n})")
    p.wait(2)
    p.tap("#aloita")
    p.js("(0, eval)(%r), (stepShift = (step => () => step(botStick()))(stepShift)), 1" % DRIVER.read_text(encoding="utf-8"))
    p.wait(seconds)


def crossings(p):
    _shift(p, 2, 45)


def rush(p):
    _shift(p, 6, 60)


def seat(p):
    """From the driver's seat: the head turns to each mirror and side window while the car drives."""
    _shift(p, 4, 8)
    for to in (.55, .9, 1.0, .35, .6):
        p.hold("look", .75, .6)
        p.hold("look", to, .6)
        p.wait(2.5)
        p.lift("look")
        p.wait(2.5)


def thumbs(p):
    p.tap("#vuorot button")
    p.wait(1)
    p.tap("#aloita")
    p.hold("drive", .27, .84)
    p.hold("drive", .27, .79)
    p.wait(3)
    p.hold("look", .7, .6)
    p.hold("look", .95, .6)
    p.wait(2)
    p.lift("look")
    p.wait(2)
    p.hold("drive", .36, .79)
    p.wait(2)
    p.lift("drive")
    p.wait(3)
