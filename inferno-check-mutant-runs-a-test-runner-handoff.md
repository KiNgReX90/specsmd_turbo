# Handoff: a mutant marked `check: true` whose test starts a test runner runs outside the host's wrapper and its machine lock, and reads caught where no test ran

Row 0dg. Met on the first host on 2026-12-14 while preparing the final review of `every-machine-starts-on-the-cut-and-earns-its-motion`. Read and reproduced at `915c1677`, whose code this branch holds.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The mark changes where a test runs.** `placed` (`S/run-mutate-check.cjs:36-40`) runs a check as written in the tree, never through `mutate.run`. That is right for a `git grep`. A host sets `mutate.run` so that its tests run on a test machine, one run at a time under that machine's lock. A vitest or Playwright run with the mark skips both, and it runs once more before that, unmutated (`:52-64`).
2. **The mark changes what a red run says.** A check that exits red reads caught (`S/run-mutate-verdict.cjs:209`), save after a kill, a failed Rust build or a file that node or vitest cannot parse. The guard below that line, which asks for a failing test's summary in the log, is never reached. Playwright whose web server cannot build the mutated file exits 1 before any test. Without the mark that reads no verdict, with it caught.
3. **Nothing refuses it.** The reviewer's text asks for a test runner first and gives the mark to "a criterion only a check proves" (`commands/inferno-reviewer.md:24`). The runner takes the mark on any command, and `RUNNER` (`S/run-mutate-verdict.cjs:67-73`) already tells which commands start a runner whose summary it reads.

## Evidence

- The recorded intent review at `104555ed7` on the host holds 51 mutants. 22 are checks, and 11 of those start a test runner: five vitest, five Playwright, and one `node --test` behind a build of the app's binary.
- One batch held those 11 and four greps. It ran on Delta on 2026-12-11 from 18:42Z to 19:04Z, 22 minutes on the session's own machine and under no lock. One Playwright run took 7.6 of them and the mutant with the build 7.1. No red of another run is traced to it.
- What a run outside that lock can cost was measured there three days later, from another cause. A builder's own checks ran beside a final gate, one browser test timed out at 33.9 s against 18.8 to 20.0 s before, and the gate ran again.
- Reproduced on Alpha on 2026-12-14 at about 10:33Z on the flow's own fixtures, with a `mutate.run` set. The marked entry reads `caught: true` and the wrapper is never called. The same entry without the mark goes through the wrapper and reads `no test summary reports a failure (exit 1)`. The test below pins the verdict and is red today.

## How to fix

1. `placed` refuses a check whose test matches `RUNNER`, as it refuses one written behind the wrapper: "this test starts a test runner, whose summary is its verdict: leave check: true out". `RUNNER` is exported for it. The entry then reads no verdict with that reason, and a record names it. No test in `S/` marks a runner as a check today, and a recorded `caught: yes` is not run again, so it stands. The mark also gave such a test its one run on the unmutated tree. Row 0dr gives that run to every test, so the two are built together.
2. `commands/inferno-reviewer.md:24` and its agent copy say it in one clause: "with `check: true`, never on a test runner".

The test, red today, in `S/run-mutate-check.test.cjs`:

```js
test("a check that starts a test runner reads no verdict, so it runs through mutate.run and its summary is read", (t) => {
  // Playwright in short: green on the tree as it is, and no summary when its web server cannot build.
  const f = sessionTree(t, { "tools/playwright": [
    "#!/bin/sh",
    'if grep -q "beta = (" src/m.txt; then echo "Error: Process from config.webServer was not able to start. Exit code: 1"; exit 1; fi',
    'echo "  1 passed (2.1s)"', "",
  ].join("\n") });
  const breaks = { criterion: "AC1", file: "src/m.txt", line: 2, find: "beta = 2", replace: "beta = (", check: true };
  const result = sessionBatch(f, [
    { ...breaks, test: "sh tools/playwright test a.spec.ts" },
    { ...ADDS, criterion: "AC2", test: GREP, check: true },
  ], { json: true });
  assert.equal(result.payload.entries[0].caught, null);
  assert.match(result.payload.entries[0].why, /starts a test runner.*leave check: true out/);
  assert.equal(result.payload.entries[1].caught, true, "a plain check still reads its exit code");
});
```

## Which part is the flow and which the host

The flow's. The host's `mutate.run` and its lock do what they should for every entry without the mark.

## Until it is built

A reviewer leaves `check: true` out of every mutant whose test starts vitest, Playwright, `node --test`, `cargo test` or an `npm test` script. A session that finds the mark on such a proposal takes it off before the record.
