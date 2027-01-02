"""Mahdoton talo on film: a player who knows the way, one scene for each wing, with the game's own stick."""
import math


def _go(p, x, z, back=False, pitch=0.0, push=1.0, seconds=14):
    """Walk to a spot in this room, turning like a head does; ends when the room changes."""
    room = p.js("game.room")
    p.hold("stick", 0.25, 0.75)    # the push is measured from where the thumb lands
    for _ in range(int(seconds / 0.1)):
        now, gx, gz, yaw, tilt = p.js("[game.room, game.x, game.z, game.yaw, game.pitch]")
        dx, dz = x - gx, z - gz
        if now != room or math.hypot(dx, dz) < 0.35:
            break
        way = math.atan2(-dx, -dz)
        off = math.remainder((way + math.pi if back else way) - yaw, math.tau)
        p.js(f"(() => {{ game.yaw = wrap(game.yaw + {max(-0.3, min(0.3, off))}); game.pitch += {(pitch - tilt) * 0.35}; return 0; }})()")
        a = math.remainder(way - p.js("game.yaw"), math.tau)
        now = push * min(1, math.hypot(dx, dz))    # slower near the spot, or the walker circles it
        p.hold("stick", 0.25 - math.sin(a) * 0.2 * now, 0.75 - math.cos(a) * 0.097 * now)
        p.wait(0.1)
    p.lift("stick")


def _start(p, room):
    p.tap("#jatka")
    if room != "eteinen":
        p.js(f"(() => {{ goTo(game, '{room}'); return 0; }})()")
    p.wait(1)
    for i in (0, 1, 2, 3, 4, 3, 2, 1, 0):      # the right thumb looks aside and back
        p.hold("look", 0.7 + i * 0.04, 0.6)
        p.wait(0.12)
    p.lift("look")


def alku(p):
    _start(p, "eteinen")
    _go(p, -4, -4)
    _go(p, -4, -5.5)
    _go(p, -6, -5.5)
    _go(p, 0, -5.5)
    p.wait(1)
    _go(p, 0, -6.9, back=True)
    p.wait(0.6)
    _go(p, 0, -9, back=True)


def sininen(p):
    _start(p, "silta")
    _go(p, 0, -5)
    p.wait(1)
    p.wait(1.5)
    p.js("(() => { goTo(game, 'silta'); return 0; })()")
    _go(p, 0, -14, pitch=-1.15)
    _go(p, 1.45, -2)
    _go(p, 1.45, -4.5)


def keltainen(p):
    _start(p, "laatikko0")
    for x, z in ((0, -5.5), (0, -8), (-3.5, -8.5), (-3.5, -5.5), (0, -5.5), (0, -8)):
        _go(p, x, z)


def punainen(p):
    _start(p, "koko")
    for x, z in ((-3, -4), (-5, -4), (0, -8), (2, -4), (2, -7.5), (2, -8.5)):
        _go(p, x, z)
    _go(p, 0, -4, push=0.45)
