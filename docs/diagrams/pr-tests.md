# Pull request tests: who picks them, and where they run

The agent who made the change picks the test files that show it works and breaks nothing near it, and
runs them on the AgentDeck host (eerovil/agentdeck#6204). GitHub CI runs only what takes seconds.
Before this, about 450 shared browser tests ran for every change, on the host and again in CI.

```mermaid
flowchart TD
  A[Agent's change is ready] --> B{What did it change?}
  B -- A game --> C[The game's own test files, the build, the sound rules]
  B -- A shared file --> D[The files that test it, and one game that uses it]
  C & D --> E[Job on the host: pytest -n 4 --dist loadfile, named files]
  E --> F[Agent names the command and result in its Ready]
  A --> G[GitHub CI: npm test, version check, build]
  F --> R[Review]
  R & G --> Z[Deck merges]
  class A blue
  class B amber
  class E,G teal
  class C,D green
  class F,R,Z violet
```

## Colours

- **blue**: what starts it
- **amber**: the agent's choice
- **green**: the tests picked
- **teal**: what runs
- **violet**: what the merge needs

## Boxes

- **What did it change?**: the picking rules are in [pull-requests.md](../agents/pull-requests.md).
- **Job on the host: pytest -n 4 --dist loadfile, named files**: `loadfile` keeps a file's tests, and its one Chromium (`browser` fixture, scope `module`), on one worker. 3D games' tests draw on the host's graphics card (#248, `GPU_ARGS` in `tests/conftest.py`); a run with them ends with a `WebGL:` line. `--disable-audio-output` (`AUDIO_ARGS`, #512) sends sound to a fake output.
- **GitHub CI: npm test, version check, build**: the `test` job in `.github/workflows/ci.yml`.
- **Deck merges**: AgentDeck's ai-pelit setting `agent_tests = true` with `required_checks = ["test"]`: it trusts the tests named in Ready and waits for a passed review and green CI on the same head.
