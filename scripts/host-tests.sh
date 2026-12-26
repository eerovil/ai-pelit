#!/bin/sh
# The 3D games' browser tests (marked alone by tests/conftest.py) of every game the branch changed:
# a shortcut for an agent that picks them (eerovil/agentdeck#6204). They need this host's graphics
# card. Queue it: ~/agentdeck/.venv/bin/agentdeck job submit --session-token <token> --cwd <checkout> \
#   --lock ~/.cache/ai-pelit/graphics-card/whole-run.lock -- scripts/host-tests.sh
# Their software WebGL was heavy on the CPU, so two ran side by side and four once failed a
# Hiihto v8 race on a busy host (#123). Since #248 tests/conftest.py draws WebGL on the host's
# graphics card: four side by side passed every 3D test three times in a row, in 2 min 7 s to
# 2 min 32 s and about 5 min of processor time each. Still at low priority, so the host's other
# agents come first.
# Only the changed games' 3D tests run (#37, #116); exit code 5 is "no test was selected".
set -e
cd "$(dirname "$0")/.."
git fetch -q origin main
nice -n 10 python3 -m pytest -q -p no:cacheprovider -n 4 --dist loadfile -m alone --changed-since origin/main || [ $? -eq 5 ]
