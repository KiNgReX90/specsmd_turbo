# Handoff: integrate and the gate exit 0 on a commit whose own check is red and run nothing, since a host session keeps the tree its open copied while each check's proof is filed under the live tree's bytes at that check's start

Row 0dk. Met on the first host on 2026-12-15 on Delta, in two integrates of the session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count`, on the build at `915c1677` (0.1.85), whose scripts the tip `f2ba9489` holds unchanged. Found while the evidence for row 0bw was checked. Reproduced on Alpha the same day with the script at the end of this file, for integrate and for the gate. Point 7 of row 0at is the same harm by another way, a change put back while one command runs, and its fix does not reach this one.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **A session holds the tree as it was at its open.** With `verification.session` the first check opens one session of the host's wrapper, which copies the tree to a test machine once, and every later check of that step runs in that copy (`S/run-check-session.cjs:4-9`). Nothing sends a later change, "since no check changes the tree it proves" (`:11-12`). A builder, an orchestrator and a reviewer do change it.
2. **A check's proof is filed under the live tree at that check's start.** `runCommand` hashes the command's scope in the live tree just before it runs the command and once more after it (`S/run-proofs.cjs:180`, `:186`). An edit made after the open and before the check's start is in both readings, so nothing reads as moved. The green is written as the proof of the edited bytes, and the machine ran the old ones.
3. **The flow's own message leads into that proof.** Integrate and the gate compare the whole scope at their end with its hash at their start, and end red: "the code changed while integrate ran. Re-run integrate." (`S/run-integrate.cjs:320-322`), "the code changed while the gate ran. Re-run the gate." (`S/run-gate.cjs:200`, `:216`). The proofs minted on the way stay. Once the edit is committed, the rerun reads each of them `GREEN (unchanged since ...)`, runs nothing, completes the item or passes the gate, and exits 0.
4. **The window is the whole step.** It runs from the copy the open makes to the start of the step's last check. A wrapper that copies the tree and then waits in the machine's queue puts that wait inside it.
5. **The same readings void a check that read the right bytes.** The first check's "before" is taken ahead of the open. An edit during the wait reads as moved, though the machine ran the copy made before it. Integrate then still walks every other check to its end and is red all the same.
6. **verify-item reads the bytes only afterwards.** It runs the item's checks (`S/run-item-proof.cjs:380`) and takes the hash of the item's diff after them (`:434`), with no reading before. An edit of the item's own files while its check runs or waits is in the proof and was in no run. This point is read in the code and was not replayed.

## Evidence

Times are UTC, read on Delta from the runs' logs, the flow's proof records under `~/.cache/specsmd-inferno/Skoft_CRA/green-commands/` and the builder's transcript.

- **The run.** `integ-item4b-20261215T103656Z` integrated item 4 over `eb78f0077`, and the tree was clean. The session's open copied 16,280 files to Delta at 10:37Z and then waited for the machine, "place 2 of 2", until 10:52:41Z.
- **The edits.** Item 6's builder got its correction at 10:38:03Z. It wrote in `dev/browser-bridge/`, `definitions/` and `scripts/` from 10:39:38Z to 10:40:50Z, inside that wait. At 10:40:40Z it added the case "each text that defines a partial match leaves the manufacturer's own code out of it" to `scripts/definition-copy.test.mjs`.
- **What integrate said.** The first check, `node scripts/hooks/secret-literals.mjs`, ran 2 s, exited 0 and failed with "verification inputs changed while the command ran". The other checks passed. The run ended at 11:20:15Z with exit 2, after 43 min.
- **A green for a case that never ran.** `npm run test:definitions` started at 10:58:22Z, 18 min after the case was written, and passed at 11:06:52Z with 10,209 tests. Its log does not name the case. Its proof is filed under the tree that holds it. The run of 12:12Z on the commit with the case ran 10,210 tests and names it.
- **All eight proofs of that run are for other bytes** than `eb78f0077`, the only bytes Delta had: `npm run check`, `npm test`, `npm run test:definitions`, `npm run test:docs`, `cargo check`, `cargo test`, `npm run verify:site` and the dash lint. So are three of the seven of `integrate5c-20261215T070349Z`, on Beta over `8b0a0d133`, where a builder wrote from 07:11:42Z: `npm run test:docs`, `cargo check` and the dash lint.
- **The comparison holds on a still tree.** It recomputes each proof's hash with the flow's own `scopeHash` on the commit the run stood on. All nine proofs of the green run of 09:21Z on `ff733f8c6` and all ten of the run of 12:12Z on `490d8ed44` match their commit.
- **How often.** The same comparison over the 46 runs of four intents whose folders Delta still holds, 2026-12-01 to 2026-12-15: 375 of their 386 proofs match the commit their run started on, and the other eleven are these.
- **None of the eleven was read again**, since the builder changed more files before its commit.
- **Once a green did land under a later commit's bytes.** On Delta on 2026-12-03 the motion intent's `integrate-20261203T001018Z` started on `d412ab4cd`. The proof of its first check, which reads the whole tree, matches that commit, so the tree was clean when the session had opened. Its last check, the dash lint at 00:32:28Z, is filed under the bytes of `2f5caa1d7`, committed at 00:46:52Z. An integrate on that commit would have read it green without running it. No log that Delta still holds shows a run that did.
- **On the flow's own fixture**, the script below printed on Alpha at 13:28Z, against the scripts of `f2ba9489`, which equal the installed ones byte for byte:

```
== integrate
1. src/input.txt is edited while the first check runs: integrate exits 2
2. on the commit of that edit, node check.cjs by hand exits 1
3. integrate on that commit exits 0 and runs 0 checks
   GREEN 0s node remote.cjs direct echo docs (unchanged since 2026-12-15T13:28:28.372Z)
   GREEN 0s node remote.cjs direct node check.cjs (unchanged since 2026-12-15T13:28:28.501Z)
== gate
1. src/input.txt is edited while the first check runs: gate exits 2
2. on the commit of that edit, node check.cjs by hand exits 1
3. gate on that commit exits 0 and runs 0 checks
   GREEN 0s node remote.cjs direct echo docs (unchanged since 2026-12-15T13:28:29.564Z)
   GREEN 0s node remote.cjs direct node check.cjs (unchanged since 2026-12-15T13:28:29.714Z)
```

## Hours

None of its own. The cost is in the proof. The 43 min of the run above are counted at row 0bw, and point 5 is their cause.

## How to fix

1. **A session's check is filed under the bytes of the open.** Just before the open, the session reads the hash of every command of the step that `match` reaches, each under its own scope, as `commandProof` computes it (`S/run-proofs.cjs:150-158`). It reads them again when the open returns. Where the two are equal, the copy holds exactly those bytes. The check runs, and its green is minted under the hash of the open, whatever the live tree holds by then. `runCommand` takes that hash from the session's shell, and its compare after the run (`:186`) is for commands outside a session alone.
2. **A check whose scope moved during the open runs nothing.** Nobody can tell whether the copy holds the edit, so the check ends as moved at once and mints nothing. The checks whose scope did not move run on, and their proofs hold for the rerun.
3. **The ends stay as they are.** Integrate and the gate still refuse to land on a tree that differs from the one they started on. The rerun then reads a proof green only where the bytes are those the check ran on. Integrate beside a builder's edits stays row 0bw's.
4. **A proof from before this fix is not read.** A false one looks like a true one, since the record holds no open. The key of a proof (`:157`) gains a version for a command that `match` reaches, so each of those runs once after the install. A check that runs on the session's own machine reads the live tree, and its proofs stand.
5. **verify-item reads the item's diff before its checks too.** When the reading after them differs, it writes no proof and says which paths moved.
6. **The header** of `S/run-check-session.cjs` (`:11-12`) says that a change after the open is not in the session, and that a proof is filed under the open's bytes.

Tests:

- In `S/run-integrate-session.test.cjs` and `S/run-gate-session.test.cjs`, on their fixture: the script's scenario. The rerun on the edit's commit runs `node check.cjs` in a session and is red.
- The same with the edit taken back in place of committed: the rerun reads both checks green, since the bytes are the open's again.
- With the open held (`open@1=hold`) and `src/input.txt` edited meanwhile: the check with the docs scope runs and passes, the other ends as moved, no call of it reaches the session, and no proof of it is minted.
- A proof written under the old key is not read: the first integrate after it runs the check.
- In `S/run-item-check.test.cjs`: a check during which a file the item owns changes leaves no proof, and the line names the file.

## Which part is the flow and which the host

All of it is the flow's. The host's wrapper does what `verification.session` asks of it, one copy and one wait in the queue.

## Until it is built

Nobody writes in an intent's tree from the start of an integrate, a gate or a verify-item until it has ended: no builder at work, no correction sent, no review record, no line broken by hand. Row 0at's workaround asks the same to save time, and here the proof depends on it.

When an edit did land under such a run, whatever the run's exit, its greens prove nothing about the next commit. The intent's final gate then runs with `--force`, which revokes each standing proof and runs every command (`S/run.cjs:126`).

## The script

Run as `node replay.cjs <scripts folder> <integrate|gate>`. Exit 1 is the defect, exit 0 the fix. The fixture's fake wrapper copies the whole tree at `open` and holds the first check until `release` is written.

```js
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const S = path.resolve(process.argv[2]);
const { calls, commit, configOf, hostTree, run, start, until, write } = require(`${S}/run-check-session-fixture.cjs`);
const CHECKS = ['node remote.cjs direct echo docs', 'node remote.cjs direct node check.cjs'];
const step = process.argv[3] || 'integrate';
const f = hostTree({ after: () => {} }, configOf({ finalize: CHECKS, integrate: CHECKS, scopes: { [CHECKS[0]]: ['docs/**'] } }));
write(f.tree, 'check.cjs', "process.exit(require('fs').readFileSync('src/input.txt', 'utf8') === 'one\\n' ? 0 : 1);\n");
write(f.tree, 'docs/a.md', 'a\n');
commit(f.tree, 'a check that reads src/input.txt');
const say = (out) => out.split('\n').filter((line) => /^(PASS|FAIL|GREEN|the code changed)/.test(line)).map((line) => `   ${line}`).join('\n');
(async () => {
  const held = start(f, [step, '--tree', f.tree], { act: 'run@1=hold' });
  await until(() => calls(f, 'run').some((entry) => entry.action === 'hold'));
  write(f.tree, 'src/input.txt', 'two\n');
  write(f.dir, 'release', 'go\n');
  console.log(`1. src/input.txt is edited while the first check runs: ${step} exits ${await held.ended}`);
  commit(f.tree, 'the edit');
  console.log(`2. on the commit of that edit, node check.cjs by hand exits ${spawnSync('node', ['check.cjs'], { cwd: f.tree }).status}`);
  const before = calls(f, 'run').length;
  const again = run(f, [step, '--tree', f.tree]);
  console.log(`3. ${step} on that commit exits ${again.code} and runs ${calls(f, 'run').length - before} checks\n${say(again.out)}`);
  process.exit(/GREEN \d+s node remote\.cjs direct node check\.cjs/.test(again.out) ? 1 : 0);
})();
```
