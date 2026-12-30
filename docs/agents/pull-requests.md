# Tests, the pull request, the merge and the live check

Read before you queue the first test run, before you mark a pull request ready, when a test fails, after a review or a merge, when you take over a pull request, and on a spec-only issue.

Moved here unchanged from `AGENTS.md` (#558), which keeps a short form and links here. "Rule N" means the numbered rules in [rules.md](rules.md); a section named in quotes is listed in [AGENTS.md](../../AGENTS.md).

## Before you mark the pull request ready

- **Update the guides, every time** (#1044, Eero's wish). Go back over what Eero asked, corrected or
  chose in this Work, what review found and what surprised you, and follow
  [lessons.md](../lessons.md#keeping-the-guides-up-to-date). The pull request's text ends with
  `Guides: <file: what changed>` or `Guides: nothing new, <why>`. Do it again if he asks for more
  changes after that. A reviewer who finds the line missing, or a lesson left out, says so.
- Before running all your selected tests or filming, inspect a still of each changed scene
  with controls visible at 360 × 740, 360 × 640 and 740 × 360. In #945 a button covered
  a message at 360 × 640.
- For multi-move touch tests, wait for the full-screen resize in `back.js` to finish or disable it for the test. A resize between moves can change touch coordinates.
- Give a test that asserts on simulated rounds enough seeds to hold reliably (9 rounds was too few, 41 held), and run long selections with `-v -rf` so a cut-off run still names the failing test.

- **You pick the tests your change needs, and run them** (eerovil/agentdeck#6204, Eero's choice).
  GitHub CI runs no browser tests, so your run is the only one before the merge. Name test files:
  - a game: its own files for the version you changed, `tests/test_<slug>_v<N>*.py`, and any other
    file `grep -rln "<slug>" tests/` shows playing it (an athletics event: the
    `tests/test_yleisurheilu_*.py` files that name it);
  - any game: `tests/test_build.py`, `tests/test_lib_aanet.py -k "no_game or a_version"` (the sound
    rules every game follows), and `tests/test_site.py -k every_real_version --changed-since
    origin/main` (the changed game opens without errors);
  - a shared file: the files that test it, and one game that uses it. `grep` `tests/` for its name
    and for the functions and CSS classes you changed. When unsure, add a file.
  Run them on four workers, `-n 4 --dist loadfile`. Only for Unohdetut's own
  `tests/test_unohdetut_v<N>.py`, use `-n 4 --dist load` to spread that file across the workers
  (#933). If a failure passes with loadfile, use loadfile for that run and tell the coordinator
  which test failed. On one worker the same tests took 20 minutes
  instead of 5 to 8. Never the full suite (#65), and not the whole `--changed-since` selection: it
  adds about 450 shared tests that a change to one game cannot break. After a review fix or a merge
  of `origin/main`, rerun only what that can reach.
- **`No module named 'pytest'` (or `playwright`)** means a system upgrade gave this host a new Python,
  about once a year (eerovil/agentdeck#6309). Reinstall for every chat, once, instead of building an
  environment of your own, whose versions the other runs do not share:

      python3 -m pip install --user -r requirements-dev.txt
      PLAYWRIGHT_SKIP_BROWSER_GC=1 python3 -m playwright install chromium

- **Do not wait for tests twice** (#837; on 2026-12-24 waiting for tests took as long as writing the
  games). None of this drops a test: every file you picked is green on the code you ship.
  - Before a long run, collect the same files:
    `AGENTDECK_HEAVY_SLOT_HELD=1 python3 -m pytest --collect-only -q <files>`. It
    takes seconds and finds a file that still imports a test module you renamed
    (`from test_hiihto_v18 import …`); two such runs went on for 8 and 12 minutes and had to be redone.
  - `-k v57` also matches the file name and runs the whole file; write `-k test_v57`.
  - A check that takes seconds (`npm test`, the build, `check_immutable.py`, one short test file)
    runs directly, never through the queue, with `AGENTDECK_HEAVY_SLOT_HELD=1` in front of `npm test`
    (or its `podman run`) and of pytest, or the queue hook refuses it: 77 runs under 30 seconds
    waited 103 minutes there.
  - When both are needed, queue the final film and phone measurement together once the visuals
    are settled. Use separate output folders and server ports so neither job has to wait for the other.
  - While a long run is queued or running, do what does not touch the checkout: the pull request
    text, the walkthrough, the issue's screenshots from pictures you already took.
- **Many tests of 2D games run on GitHub's machines** (#837, Eero's choice). From about 100 tests up,
  commit and run `python3 scripts/github_tests.py <files>` instead of a queued job. It splits the files
  over four machines, prints the command that reads the result, and AgentDeck messages the chat when
  they finish: end the turn or do other work, never poll. 389 tests took 9 minutes here and 4 there.
  - Files with 3D tests need this host's graphics card. The command names them and leaves them out: run
    them here. Smaller runs are quicker here too, as each machine first installs for half a minute.
  - The run is of the commit you had, so you may go on editing. Name that commit when you report Ready.
  - It is not a pull request check: nothing stops a merge when it is red, so read the result yourself
    and treat a red test like one that failed here.
- `npm test` and `python3 scripts/build.py` pass. On a PR also
  `python3 scripts/check_immutable.py origin/main`, after fetching and merging `origin/main`, so it
  also sees a number another Work has taken since. CI runs these three too, in about a minute.
- Name a game's tests `tests/test_<slug>_v<N>.py` (or `test_<slug>_v<N>_<more>.py`, dashes as
  underscores), or mark a test that plays a game with `@pytest.mark.games("<slug>")`, so the next
  agent finds them.
- 3D games' tests (versions that load `lib/three`, marked `alone` by `tests/conftest.py`) run the
  same way on this host, where the tests' Chromium draws on the graphics card, not in software on
  the processor (#248: `GPU_ARGS` in `tests/conftest.py`); a run with 3D tests ends with a `WebGL:`
  line naming the card, or SwiftShader when it fell back to software. Each 3D test first waits
  until the card has room (`wait_for_card`, eerovil/agentdeck#6290); "The graphics card had
  no room" is the host's fault, not the game's. A run with 100 or more 3D tests, queued or direct,
  also waits before its first test until the one before it on this host ends
  (`wait_for_turn`, eerovil/agentdeck#6304): side by side they finish no sooner and hit time limits. Queue
  it with `agentdeck job submit --lock ~/.cache/ai-pelit/graphics-card/whole-run.lock`, so it waits
  without holding a job slot; pytest takes the lock itself, so put no `flock` in front.
  `scripts/host-tests.sh` is a
  shortcut that runs the 3D tests of every game you changed.
  When you change a shared file (`public/back.js`, `rooms.js`, `scores.js`...), play a game that
  uses it yourself, and grep every game's tests for counts of what it shows.
- Two ways a browser test fails without a fault in the game (#1047). `page.click` is a mouse: in a game that turns its
  camera with the mouse, `nappaimet.js` holds the pointer up to 0.1 s after the round, and a click then goes to the
  canvas; a test that plays a phone adds `delete Element.prototype.requestPointerLock` as an init script. And several
  runs of an eight-phone 3D test at once can make Chromium refuse 3D to the page: `G3D.failed`, and every tap does nothing.
- Queue anything long with `agentdeck job submit`; run directly only a single test file or a check
  that takes seconds. Read
  `~/agentdeck/.venv/bin/agentdeck job list` first and reuse a green run of the same tests on this
  head. Leave the checkout alone while a job uses it.
  - After a failed run, fix every failure and rerun those tests first. Then rerun only the files
    the fix can affect (all that game's files or all users of a shared file or test helper).
    Even across commits, keep passing results for files no change can affect. When unsure, rerun
    the file. Keep any required full rerun. Name each run and its coverage at Ready.
  - If live measurements need an exclusive turn, take it inside the running job just before the
    traffic-sensitive checks. Use an exit trap or `finally` to release it as soon as those checks
    end, even on failure. Keep queue waits, unrelated local checks and reporting outside the turn.
- A queued job that takes a lock names the same file: `agentdeck job submit --lock <file>`
  (eerovil/agentdeck#6287). It then waits without holding one of this host's few job slots. The command
  must still take the lock, once: `scripts/phone_perf.py` takes
  `~/.cache/ai-pelit/phone-perf-<serial>.lock` itself, so never put `flock` in front of it. Live alert
  trials use the lock file their epic names, with `flock <file>` in the command.
- `scripts/host-tests.sh` runs only `alone` (3D) tests, and exit code 5, nothing selected, counts as
  green. Report only the tests its output names, and its `WebGL:` line; run a 2D game's own tests
  separately. A file's name proves nothing either: `tests/test_hiljaiset_aanet.py` holds helpers and
  no test, so see a file collected (`python3 -m pytest --collect-only -q <file>`) before you cite it.
- Name the test command and its result in the Ready attestation: the deck runs none itself and
  trusts yours.
- If you script the live check, prepare it during review and try it against the local build
  before merge. A script error delayed the live check in #934.
- The deck merges when the review has passed and CI is green on that head. A merge to `main`
  deploys at once (#65): the deploy job runs only `npm test` and the build (seconds), then the rooms
  Worker and the site.
  To wait for it, register a commit wake-on for the merge commit named `deploy-cloudflare`, never
  polling: this repository sends no deployment events, so a deployment wake-on does not fire
  (#207). Then ask the site itself: `curl -s -o /dev/null -w '%{http_code}' "https://pelit.vilpponen.fi/<new path>?x=$RANDOM"`
  and the game's versions in `catalog.json`. A 404 right after the merge is the deploy still
  running: look again a minute later before calling it not live (#205).
- Record a live check as `verified` only once every merged change in the Work is live and you have
  tried each flow the request names on the real site. Green tests are not that, and a touch change
  needs the owner's own phone (docs/making-games.md).
- GitHub runs no pull-request CI while the pull request conflicts with `main` (#346): the push
  starts no run, so a wake-on for the `test` check never fires, and neither closing and reopening
  nor an empty commit helps. When no run appears for a pushed head, read `gh pr view <n> --json
  mergeable,mergeStateStatus` once. If it says `CONFLICTING` or `DIRTY`, merge `origin/main` into
  the branch (never rebase pushed commits), fix the conflict, push, and register the wake-on again
  for the new head. `main` moves often here (many Works at once), and another Work often takes
  the same version number, so merge `origin/main` right before you mark the pull request ready (then commit every doc
  and diagram edit, run `python3 scripts/build.py` and `python3 scripts/check_immutable.py
  origin/main`, and rerun the tests the merge can reach)
  and again after each review pass, and on a long-running pull request before each push. Before
  you build, check open pull requests and sibling Works for the same game's next number. A pull
  request that needs another open version change merges it in before review and again once it lands.
- Never put an edit (`sed -i`, a heredoc) in the same Bash call as a test run: the AgentDeck
  queue hook refuses the whole chain. Edit in one call, then run the test alone with
  `AGENTDECK_HEAVY_SLOT_HELD=1`.
- A fix for a chance-based test (a throw, a random round): run it once with a short timeout and
  measure its real range before you queue a long job on it.
- A test you did not touch keeps failing: reproduce it on unchanged `origin/main` and find the cause
  before you change it. No retry commits, no guessed timing fix, no calling it flaky.
- Before you add a new row to a list in `public/app.js`, grep `tests/` for that list's class
  selectors (`.friend`, `.friend .meta`) and give the new row a class of its own, so the old
  tests do not pick it up.
- Play it yourself at 360 × 740 in Playwright, and attach screenshots of the shelf and the game
  mid-play to the issue, as AgentDeck's evidence rule says.
  For a 3D game, launch Chromium with `tests/conftest.py`'s `GPU_ARGS`, so it draws on the card, inside
  `with wait_for_card(size=FILM):` from `scripts/graphics_card.py`: tests and films share the card, and a
  script that does not wait makes others' tests fail (eerovil/agentdeck#6290).
- `games/<slug>/thumb.webp` shows the current version mid-play.
- The use-case walkthrough is: open the shelf, open the game, play one round, go back.

- There is no `package-lock.json`: run `npm test` in the `node:22` container, never `npm ci`.
  Run the container step once by hand before you queue it.
- When a game gains hills, trips, boards or a version number, grep `tests/`, `docs/`,
  `game.json` for the old count, "only" wording and the old version name, and
  fix them in the same commit.
- In a browser test, set state, read it and trigger the action in one `page.evaluate` call; after
  a send, wait with `wait_for_function` instead of asserting at once.
- Drive timing tests at a fixed pace and take bounds from the frame's own time. Reproduce a
  CI-only failure with `taskset -c 0,1 … -n 4` from the exact failing line, and change one factor
  at a time (audio backend, CPU). A failure only under load can be a real bug: do not loosen the
  test.
- A change to a shared file such as `public/rooms.js` also needs a game that uses it played at
  360 × 740, with the screenshots on the issue, before you mark the pull request ready.
- A review finding in one game or trip is checked in every sibling game and trip, and fixed in
  the same pull request.
- Test a site-wide wording rule against every real game's data and every public page, not a made-up
  game.
- See a new test fail without the fix, from the owner's exact state. Run each new parametrized
  case alone before you queue the suite.

- **Order the last steps so that your selected tests need only one complete run:** film the game, run the model review
  of the film and check the test phone first, make all the fixes together, then run those tests.
- Before Ready, check every clause of the acceptance list against a test or a film you have watched.
- Build the next version only on a head whose tests have passed, and let tests read the version number
  from the game instead of naming it.
- After a green deploy, ask for every file of the game until each answers 200 and is the merged one,
  and only then start the play script: some files arrive later than others.
- When what an address answers changes, update the live check for it in the same pull request.
- Give a bot that plays a game through a limit of steps, and run browser tests under `timeout` with the
  output in a file.
- For Unohdetut, extend the shared `scripts/unohdetut_film.py` and `scripts/unohdetut_live.py` instead of
  copying them for a version, and try them on the local build before the merge.
- Before you report a finding, rule out your own setup: leave heroes that tests made out of live counts,
  and confirm which version an address opens.

## Taking over a pull request, and specs

- When you take over a pull request another Work started, read every earlier review comment and
  every test it asked for, and cover each one before you first mark it ready.
- On a spec-only issue, end the turn that posts the spec with the approval question in the
  question box in that same turn, not with a prose summary.

- Before editing again after an approval, read the pull request's state: if it merged, branch from
  `origin/main` and never push the deleted branch again.
- When the owner asked for a diagram, copy the six `classDef` colour lines of AgentDeck's diagram guide
  ("Diagrams" in `GET $AGENTDECK_URL/api/live-prototype/guide`) into the first diagram comment on the issue: the
  files in `docs/diagrams/` hold only the `class` lines.
