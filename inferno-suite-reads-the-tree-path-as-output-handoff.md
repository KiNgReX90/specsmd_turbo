# Handoff: six of the flow's own test files read the tree's path as printed output, so an intent whose name holds a word such as `real-app` or `windows` has a flow suite no change can turn green, and lands no item once its branch touches that suite's scope

Row 0do. Met on the first host on 2026-12-22 on Delta, by the session of `real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer`, on the build installed there, `915c1677`. The tip holds the same `src/`.

## What is wrong

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

1. **A printed line names the runner by its own path.** `nodeCall` (`S/run-call.cjs:51-53`) prints `node <the folder of run.cjs>/run.cjs ...`, since that line must run from anywhere. The wait on a record and the wait on the gate are printed that way (`:74`, `:95`). Since `81d5d674` (2026-11-18) the last line of every review dispatch ends on it (`S/run-review.cjs:126-127`, `S/run-intent-review.cjs:108`).
2. **Six test files refuse a word anywhere in that output.** So the name of the folder the flow stands in counts as something the runner said:

   | Test | Refuses | Red in a tree named with |
   | --- | --- | --- |
   | `S/run-real-app-dispatch.test.cjs:12`, read by the tests at `:43` and `:58` | `/\breal-app\b/` | `real-app` |
   | `S/run-lanes-one.test.cjs:42` | `/windows\|gate started/` | `windows` |
   | `S/run-review-settle.test.cjs:263` | `/settled/` | `settled` |
   | `S/run-review-warm.test.cjs:143` | `/resume\|rev-item\|^ {2}previous /m` | `resume` |
   | `S/run-review-quality.test.cjs:126` | `/reviewer-quality\|one message\|--quality-reviewer/` | `reviewer-quality` |
   | `S/run-pipe.test.cjs:64` | `/paths-file/` | `paths-file` |

3. **The flow names that folder after the intent.** `worktree` opens `<project>-inferno-<intent id>` (`S/run-intents.cjs:310`). A host whose intent id holds one of these words has a red flow suite in that tree and in every copy of it, whatever its code is. The host cannot repair the test: `flow.lock` pins it, and the suite starts with `check-lock.cjs`.
4. **It shows late.** Integrate runs a scoped command only when the branch touched its scope (`S/run-integrate.cjs:253`). An intent lands items for weeks and meets the red at its first commit to a file of the suite's scope. From then on every integrate and the gate run the suite until a green stands.

## Evidence

- **The session's line**, 2026-12-22T03:14:57Z, #71, verbatim: "FLOW: jw integrate (exit 2) is red in test:inferno at run-real-app-dispatch.test.cjs:43 and :58, because realAppLines (:12) keeps any line matching /\breal-app\b/ and the new 'then run.cjs review ... --detach --tree <path>' line carries this intent's tree path Skoft_CRA-inferno-real-app-tests-...; fix in the flow: match /^\s*real-app run\.cjs\b/ instead."
- **The red**, read in the run's log on Delta: `integrate-20261222T022043Z/4.log`, 545 s, 2163 tests, 2161 pass, 2 fail. The line that matched ends on `and node /home/ruben/dev/remote-run/Skoft_CRA-inferno-real-app-tests-wait-on-one-readiness-contract-and-live-on-the-cheapest-layer/.specsmd/.../run.cjs review --item a-one --wait --tree /tmp/inferno-tests-LBpafx/.../app blocks on it`. So the match is the runner's own path in the wait half. The `--tree` on that line is the fixture's.
- **Why the landings before it were green.** All eight earlier integrate runs of the intent on record, 2026-12-01 to 12-16, left the suite out. None holds a log of it, and the session's logs of the later ones read `SKIP ... npm run test:inferno (no path in scope changed)`. `fdefebe50` (2026-12-16) put `package.json` in the branch's diff, a file of the suite's scope, and this was the first integrate after it.
- **The path alone decides.** On Alpha at 03:19Z the host's installed `.specsmd` (tree `2a87eeba`, the intent's own) was copied to two folders. In `Skoft_CRA-flow-suite` the test file passes 6 of 6. In `Skoft_CRA-inferno-real-app-tests-x` it fails the same two.
- **The other five.** A scan of the test files for a regex that refuses a word a folder name can hold gave 26 files. They ran on Alpha from a folder named with all those words: 287 tests, and the seven of the table are red on the path. An eighth red was the copy's own, which held no `.agents/`.
- **How often a host names a tree so.** 7 of the first host's 355 intents hold one of these words: three `real-app`, three `windows`, one `settled`. The six before this one shipped before the line of point 1 existed.

## How to fix

1. **The six refuse the line, not the word.** Each reads a line by what it starts with, as the runner prints it:

   ```diff
   --- S/run-real-app-dispatch.test.cjs:12
   -const realAppLines = (text) => text.split("\n").filter((line) => /\breal-app\b/.test(line));
   +const realAppLines = (text) => text.split("\n").filter((line) => /^ *real-app /.test(line));
   --- S/run-lanes-one.test.cjs:42
   -  assert.doesNotMatch(one.out, /windows|gate started/);
   +  assert.doesNotMatch(one.out, /^(?:windows lane|gate) started /m);
   --- S/run-pipe.test.cjs:64
   -  assert.doesNotMatch(text.stdout, /paths-file/);
   +  assert.doesNotMatch(text.stdout, /^ {2}paths-file |in the paths-file below$/m);
   --- S/run-review-quality.test.cjs:126
   -    assert.doesNotMatch(result.out, /reviewer-quality|one message|--quality-reviewer/, JSON.stringify(options));
   +    assert.doesNotMatch(result.out, /^dispatch specsmd-inferno-reviewer-quality |one message|--quality-reviewer/m, JSON.stringify(options));
   --- S/run-review-settle.test.cjs:263
   -  assert.doesNotMatch(none.out, /settled/);
   +  assert.doesNotMatch(none.out, /^ {2}settled /m);
   --- S/run-review-warm.test.cjs:143
   -  assert.doesNotMatch(first.out, /resume|rev-item|^ {2}previous /m);
   +  assert.doesNotMatch(first.out, /^resume |rev-item|^ {2}previous /m);
   ```

   The session's own regex, `/^\s*real-app run\.cjs\b/`, breaks the two `probes` tests of the same file, whose line reads `real-app a-panel: when this piece changes a screen ...`.
2. **One test pins it.** A new `S/run-tree-path-words.test.cjs` runs the six files from a folder whose name holds the six words:

   ```js
   'use strict';

   // A printed line may name the runner by its own path, and a host names a tree after its intent. A test that refuses a
   // word in the whole output then reads the tree's name too: on the first host an intent on the real-app tests met two
   // reds that no change of its own could clear (2026-12-22). The suites that refuse a word a path can hold run here from
   // a folder whose name holds every one of them. A new one of that kind joins WORDS and SUITES.

   const assert = require('node:assert/strict');
   const { spawnSync } = require('node:child_process');
   const fs = require('node:fs');
   const path = require('node:path');
   const test = require('node:test');
   const { tempDir } = require('./test-temp.cjs');

   const WORDS = ['real-app', 'windows', 'settled', 'resume', 'reviewer-quality', 'paths-file'];
   const FLOW = path.resolve(__dirname, '../../../../..');
   const SUITES = ['run-lanes-one', 'run-pipe', 'run-real-app-dispatch', 'run-review-quality', 'run-review-settle', 'run-review-warm'];

   test('a suite that refuses a word in printed output passes in a tree whose path holds that word', () => {
     const home = path.join(tempDir('inferno-words-'), `host-${WORDS.join('-')}-tests`);
     fs.symlinkSync(FLOW, home);
     // Node resolves a link by default, and the runner would print the folder behind it.
     const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --preserve-symlinks --preserve-symlinks-main`.trim() };
     delete env.NODE_TEST_CONTEXT;
     const result = spawnSync(process.execPath, ['--test', ...SUITES.map((name) => path.join(home, path.relative(FLOW, __dirname), `${name}.test.cjs`))],
       { encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
     assert.equal(result.status, 0, result.stdout.slice(result.stdout.indexOf('failing tests:')));
   });
   ```

**Tried on Alpha on 2026-12-22 on an export of the tip.** The pin is red with exactly the seven tests of the table (31 s). With the six changes it is green (33 s), and the six files pass 62 of 62 at an ordinary path. No runner script changes, so no host sees another printed line.

## Which part is the flow and which the host

All of it is the flow's. The intent's name is the host's to choose, and nothing in the flow's texts forbids such a word.

## Until it is built

The host takes the suite's green in a tree with another name and lands on that. It changes no check, skips none and edits no pinned file. The runner files a green under the command, the config's path in the tree and the bytes of the command's scope (`commandProof`, `S/run-proofs.cjs:150-158`), never under the tree, so the intent's integrate and its gate read the green that any tree of those bytes took. The whole suite runs there, spelled as the intent's own config spells it.

The host's script is `prove-flow-suite.sh <intent tree>` (`~/.local/share/skoft-agents/Skoft_CRA/inferno-manager/flow-suite-proof-20261222/` on Alpha, `~/dev/intent-mail/files/flow-suite-proof/` on Delta). It makes a detached worktree `Skoft_CRA-flow-suite` at the intent's head with main folded in, copies the intent's gate config into it, runs the suite through the flow's `runCommand` and removes the worktree. `--check` says in seconds whether the green stands for the bytes of today. It is owed again when the intent or main changes a file of the suite's scope. Its own test, on a fixture with the flow's real `integrate`: red in the `real-app` tree, green taken beside it, and the second integrate prints `GREEN ... (unchanged since ...)` and runs no suite.
