"""Check an admitted spectator while the host simulation is still running.

Use 'from moving_view import check_moving_view' as in test_fishing_walk_solo.
Capture the host's solo ID before tapping join. Record a matched request as
soon as the watch payload matches that nonempty ID. A separate callback may
be missing, so report that separately and keep the request marked matched.
After the first picture, pass a numeric viewer clock expression, a serialized
view expression shared by both pages and a callback that stops the simulation
but leaves picture delivery running.
"""


import math


def check_moving_view(host, viewer, *, clock, view, freeze):
    initial = viewer.evaluate(clock)
    assert type(initial) in (int, float) and math.isfinite(initial)
    viewer.wait_for_function(
        f"before => {{ const now = ({clock}); return Number.isFinite(now) && now !== before }}",
        arg=initial)
    freeze()
    viewer.wait_for_function(f'expected => ({view}) === expected', arg=host.evaluate(view))
