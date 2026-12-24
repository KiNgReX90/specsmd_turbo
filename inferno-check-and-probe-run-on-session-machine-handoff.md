# Handoff: a check mutant and a diagnosis probe run on the session's own machine, and no host key sends them where the host's tests run, so a session hosted where heavy work must not run would run a heavy check or a browser probe there

Row 0bl. Read on the first host on 2026-11-24 in the build installed there, `a8873ebb`, which the branch's tip `1eb4a145` holds unchanged in these files, while it set up its first session hosted on Alpha, a machine where builds and tests must not run. No run has met it yet: that session starts at or after 2026-11-24 23:00Z.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **A check mutant runs in place, bare.** "it runs as written in the tree, under bash, never through the host's `mutate.run`, never in a `mutate.session`, never queued on the machine's build wrapper" (`S/run-mutate-check.cjs:15-17`). Its run on the tree as it is takes `{ wrap: false }` (`:60`), and so does its mutant run (`S/run-mutate-batch.cjs:101`, `wrap: !e.check && !hs.carried`). A check written through the host's wrapper reads no verdict (`placed`, `S/run-mutate-check.cjs:36-38`).
2. **The one host route needs a finding line.** "A host's `mutate.checks` entry is another way: its check runs through the wrapper and reads caught on its finding line" (`:19-20`). A check whose verdict is its exit code, which is what `check: true` says, has no way to the host's test machine.
3. **A diagnosis probe runs in place.** "A diagnosis probe is whatever shows the cause, a browser run included, so it goes bare through the machine's build wrapper with no cap of its own" (`S/run-probes.cjs:108-110`, `measure` at `:112`). No host key places it.
4. **The flow already places an item's own check on the host's machine.** `S/run-item-check.cjs:45-62` puts `verification.run` around a bare check (`wrapperOf` at `:46`, `commandOf` at `:57`), runs it in `verification.session` (`checkRounds`, `:56`) and reads the wrapper's refusal (`readRun`, `:59`, through `S/run-check-refused.cjs:89-94`, which reads `verification.refused` and `refused_exit`). The two placements above use none of it. They assume the session's machine may run every check and probe a plan holds, which holds while sessions run on a test machine and fails for a session hosted where heavy work must not run.

## Evidence

- **The host's session shape.** The first host's Alpha-hosted session sends every build and test to Beta through `remote-run.sh auto`, and its guard denies a heavy command run locally (the host's launch notes, `out/launch.txt` of test-manager's `alpha-skoftapp` folder, 2026-11-24 13:54Z). The guard is a tool hook, so it sees `node run.cjs ...` and never the commands that script runs: a check mutant or a probe passes it unseen.
- **What the host's plans hold** (`git grep` over `.specs-inferno/` on its `main`, 2026-11-24). 47 plan files carry `check: true` mutants. Most of their checks are greps, counts and awk lines, which may run anywhere. The heavier ones: `npm run lint:copy` (11 entries, `node scripts/copy-lint.mjs --worktree`), `node scripts/verify-quotes.mjs` (3), `npm run check:wire` (three node contract scripts) and one `node --test` file. 290 work items carry a diagnosis block. One probe launches WebKit through Playwright (`.specs-inferno/archive/intents/the-carried-lane-reds-go-green/work-items/clr-the-empty-shelf-and-a-fast-check-are-read-as-drawn.md:85`), the browser run the comment names.
- **Found by** the host's test-manager while it set the session up (its ledger, "Alpha as the host of one skoft.app session", 2026-11-24): "Still on Alpha after the package: the flow's worktree bootstrap `npm ci` (once per intent) and mutant `check:` entries with wrap:false." The bootstrap half is the host's own: `worktree.bootstrap` in its config names `npm ci`, and the flow runs what the host lists there (`S/run-worktrees.cjs:124`).

## How to fix

1. **The host names which checks go to its test machine.** An entry of `mutate.checks` may read `{match, exit: true}` in place of `{match, finding}`. A `check: true` entry whose test `match` reaches goes through `mutate.run`, and through `mutate.session` when its `match` reaches the placed command, and its verdict stays its exit code. Every other check stays in place, bare, as today. `exit: true` without `mutate.run`, or beside `finding` in one entry, is refused as `BAD_CONFIG`. The keys are read and refused in `validateHost` and `hostOf` (`S/run-mutate-host.cjs:76-92`, `:106-110`), and `verdictOf` must not read `finding` of an entry that has none (`S/run-mutate-verdict.cjs:211-212`).
   A check or a diagnosis probe that ran in place for over 60 s, the cap a `probes:` entry has (`S/run-probes.cjs`, `TIMEOUT_SECONDS`), prints one line: `ran <n> s on this machine: name it under mutate.checks with exit: true`, with the command before it. One line for each distinct check, whatever the number of its runs. A check's line goes with the batch's `notes`. A record drops those today: `runEntries` hands on `notices(payload)` alone (`S/run-mutant-runs.cjs:228`), so it takes the `notes` in as well. A probe's line needs a way out of `replayErrors`, which returns errors alone today, and it is no error.
2. **The check's own exit is read from a line the check's shell prints, never from the wrapper's exit.** The placed command is the check in a subshell, then one line with a word made for this run and the exit: `( <check>` newline `); code=$?; echo "inferno-check <word> $code"; exit $code`. The word is drawn per run, so no text in the tree can hold it. A log without that line has no verdict and its entry carries `unrun: true` (row 0bx), for the run on the tree as it is and for the mutant. Without this any failure of the wrapper reads as caught: rsync ends 2, ssh ends 255, and neither prints the refusal line. A kill and a refusal are still read first (row 0dw).
3. **`placed` stops marking such a check as WRAPPED only when it writes the wrapper itself.** A check the reviewer wrote through the wrapper by hand has no such line, so it stays refused. A check that starts a test runner stays refused too (row 0dg).
4. **A diagnosis probe goes the same way.** `measure` with `cap: false` places a probe that an `exit: true` entry matches through `wrapperOf(config.verification)` and `commandOf`, as `S/run-item-check.cjs:46` and `:57` do. Without `verification.run` it goes through `mutate.run`, which an `exit: true` entry always has beside it, so a matched probe never falls back to the session's machine unseen. `compare` asks for the printed text to equal `shows` exactly (`S/run-probes.cjs:133`), and a wrapper prints lines of its own, so the probe's text is what stands between a first and a last line with the run's word. Without the last line the probe never answered. `replayErrors` and `replayDiagnosis` get no config today: `S/run-frontier.cjs:184` hands it on. A `probes:` measurement, a grep or a count under its 60 s cap, stays in place.
5. **Document the form** in `src/flows/inferno/agents/orchestrator/config.example.yaml`, beside `mutate.checks`.

**Order.** After rows 0du, 0ds, 0dw, 0bx, 0dr and 0dg. The first four decide what a kill, a refusal and a run that never started read. Nothing of this row was tried.

## Tests

In `S/run-mutate-check.test.cjs`, with `mutate.run` and an `exit: true` entry in the fixture config:

- the check runs through the template, reads caught on a green tree and a red mutant, and reads survived on a green mutant,
- a wrapper that ends 2 or 255 before the check ran, without the refusal line, reads no verdict and stays owed,
- a wrapper that refuses reads no verdict,
- a check no entry matches runs in place, so the case "a check runs as written in the tree, never through mutate.run" stays green as it is,
- an entry with `exit: true` and no `mutate.run` is `BAD_CONFIG`, and so is one with `exit: true` and `finding`,
- a check in place that takes over the limit prints the line once, and one under it prints none. The test sets the limit low, it does not wait a minute.

In `S/run-probes-exit.test.cjs`: a matched diagnosis probe whose wrapper prints lines of its own still equals its `shows`, one whose wrapper fails reads never answered, and a `probes:` measurement runs in place under its cap. A matched probe on a host with `mutate.run` and no `verification.run` goes through `mutate.run`. A probe in place over the limit prints the line, and the item is dispatched all the same.

## Why only the checks the host names

Decided by the oracle on 2026-12-24. The place changes the load, not how a verdict is read. On the host's main, 211 recorded check mutants split roughly into 139 greps, counts and awk lines, 40 node scripts and 32 that name npm or a runner. Each grep would take a turn in the machine's line. 23 of the 211 read git state, which on another machine is that machine's. A heavy check the host forgot runs on the session's machine, as today, and the printed line of point 1 names it. Row 0dg refuses the test runners among them.

## Until it is built

The host's test-manager adds `mutate.checks` entries, each with its finding line, for the heavy checks that print one (`npm run lint:copy`, `npm run check:wire`), so those run on the test machine now. On a session hosted on Alpha, a review writes a `node --test` check as a test mutant, never as `check: true`, and keeps `check: true` to greps, counts and awk lines. A planner there keeps a diagnosis probe to a grep, a count or an awk line.
