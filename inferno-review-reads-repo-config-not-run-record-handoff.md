# Handoff: the intent review record reads the repo config instead of the config its run branch recorded, so a gate mark on an integrate command that integrate proved reads unproven, and its refusal names an integrate run that cannot help

Row 0da. Met on the first host by the Omega session of intent `the-app-says-why-too` on 2026-12-11 at its intent review record, on the build at `e16eb920` (0.1.85), whose `S/run-config-record.cjs`, `S/run-intent-review.cjs`, `S/run-mutant-coverage.cjs`, `S/run-criterion-marks.cjs` and `S/run-call.cjs` the tip holds unchanged. Reproduced on Alpha on 2026-12-11 with the test below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **`review` and `mutate` never read the run branch's config record.** `claim`, `worktree`, `integrate` and `gate` record the `--config` they were called with for the run branch (`S/run-config-record.cjs:33`). Only `worktree`, `integrate`, `gate`, `green`, `ship` and the lanes read it back when a call names none (`:36`, `recallInto` at `:115-120`, called at `S/run.cjs:236`). A `review` call without `--config` reads the tree's `.specs-inferno/config.yaml` (`S/run-intent-review.cjs:189`, and `itemProofs` at `S/run-mutant-coverage.cjs:147-148`). That is the fallback the record exists to close (`S/run-config-record.cjs:6-11`, `:48-51`).
2. **An integrate mark then reads unproven.** The record looks up integrate's green proof of a marked integrate command under the config it read (`integrateProof`, `S/run-criterion-marks.cjs:91`, `markGap` at `:98-102`). A proof is keyed by the command as that config spells it and by the config's path in the tree (`S/run-proofs.cjs:150-157`). Integrate minted it under the recorded config, so the record finds none. On a host whose run config wraps its commands, both parts of the key differ.
3. **The refusal sends the caller to steps that cannot help.** The owed line says `run run.cjs integrate --tree <tree> to prove it` (`S/run-mutant-coverage.cjs:161`, `:193-194`), and the refusal ends with `send this back to the reviewer that wrote the file` (`S/run-review-file.cjs:93`). The printed integrate recalls the recorded config and proves the command under it once more. A reviewer cannot mint a proof. Either way the record stays refused.
4. **Every call the review prints drops the config.** A printed call carries the process's own `--config` (`S/run-call.cjs:46-48`). A `review` that names none holds none, so its dispatch prints its record call, and its owed line the integrate call, without it (`:104-112`). A session that runs them as printed meets point 2 at every record.

## Evidence

- **The session's FLOW line**, its outbox #17 on Omega (`~/dev/intent-mail/outbox.log`), 2026-12-11 about 01:45Z, verbatim: "FLOW two defects, 15 min lost: (1) the intent review record reads .specs-inferno/config.yaml unless given --config, so an integrate-command gate mark (lint-ratchet waits) finds no proof, since integrate mints it under .cache/gate-config.yaml with the wrapped command; its refusal says run integrate, which cannot help, and review --tree prints its then calls without --config. Fix: the record reads the config integrate ran with, or review --tree prints --config. (2) the planner wrote a manual check, a still read by eye, as an acceptance criterion and the plan lint let it through, though no mutant, pin or mark can prove one; I moved it to the item's Technical Notes in a spec-alone commit (578cfb60f)." Its second defect is row 0db.
- **The run.** Tree `/home/ruben/dev/Skoft_CRA-inferno-the-app-says-why-too`, branch `inferno-intent/the-app-says-why-too-20261209T161122Z`. The branch's config record names `/home/ruben/dev/Skoft_CRA-inferno-the-app-says-why-too/.cache/gate-config.yaml`, written by `gate` at 2026-12-11T01:12:53Z. Criterion 5 of item `asw-the-result-names-the-answer-that-decided-it` ends in `(gate: node scripts/lint-ratchet.mjs waits --base main)`, a command of the host's `verification.integrate`.
- **The timeline**, from the session's transcript and the run's records on Omega, all 2026-12-11:
  - 01:13:06Z: `run.cjs review --tree <tree>` dispatched the intent review and printed `then run.cjs review --reviewer <agent-id> --detach --tree <tree>`, with no `--config`.
  - 01:27:34Z: the intent reviewer handed back. Its `review.yaml`, under SC-6, says the mark "owes until run.cjs integrate --tree /home/ruben/dev/Skoft_CRA-inferno-the-app-says-why-too records one".
  - 01:29:45Z: `run.cjs integrate --tree <tree>`, as the owed line said, ended with exit 0 after 24 s.
  - 01:30:19Z: the record, started as printed, refused: "ERROR [BAD_REVIEW] .specs-inferno/intents/the-app-says-why-too/review.yaml: verdict clean while asw-the-result-names-the-answer-that-decided-it owes a caught mutant or a checked pin for criteria 5 "[...] `node scripts/lint-ratchet.mjs waits --base main` exits 0 (gate: node scripts/lint-ratchet.mjs waits --base main)" (its gate mark names node scripts/lint-ratchet.mjs waits --base main, a command of verification.integrate with no green proof for this tree: run run.cjs integrate --tree /home/ruben/dev/Skoft_CRA-inferno-the-app-says-why-too to prove it, or prove the criterion). Propose one mutant for each under mutants, its criterion written <item>:<n>, or a pin under pins where its test pins reader-facing copy verbatim; the runner runs or checks each when it records this file. send this back to the reviewer that wrote the file, then run the same command again."
  - 01:30:34Z: the session listed the machine's proofs of that check under `green-commands/`. Each is keyed by `bash /home/ruben/.local/share/skoft-agent-hooks/remote-run.sh auto . node scripts/lint-ratchet.mjs waits --base main` under `.cache/gate-config.yaml`.
  - 01:30:49Z: the session started the record again with `--config <tree>/.cache/gate-config.yaml`. It recorded clean at 01:44:37Z as commit `e97dcd39e`, and its then line carried the config.
- **The host's brief already holds the workaround.** The Omega intent brief passes `--config <tree>/.cache/gate-config.yaml` "to every run.cjs integrate, review, mutate and gate" (`tech-lead/omega-intent-brief.md:40` under the host's state folder). The record call was copied from the dispatch's then line, which drops it.
- **Reproduced** on Alpha on 2026-12-11 at 02:04Z, against a copy of the installed `S/` at `e16eb920`, on the fixture of `S/run-criterion-marks-integrate.test.cjs`. The test passes there and pins the defect. Its run config is a copy of the repo config at another path, so only the config's path differs in the key:

```js
const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const { git, run, write } = require("./review-fixture.cjs");
const { INTENT_REVIEW } = require("./run-review-mutants-fixture.cjs");
const { FIRST_AND_THIRD, itemReviewed, planned, shown } = require("./run-criterion-marks-fixture.cjs");
const { recordFile } = require("./run-config-record.cjs");

const CHECK = "echo integrate ran";
const HOST = ".specs-inferno/config.host.yaml";
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The plan with a-one's criterion 2 as given, its item review recorded. */
function host(criterion) {
  const { fixture, tree } = planned(criterion);
  git(tree, ["commit", "--allow-empty", "-qm", "the host's integrate check"]);
  itemReviewed(fixture, tree);
  return { fixture, tree };
}

// Row 0da on e16eb920: integrate records the --config it ran with for the run branch, and review never reads that record.
test("an integrate mark proven under the run branch's recorded config reads unproven at the intent review record", () => {
  const { fixture, tree } = host(`the check exits 0 on this branch (gate: ${CHECK})`);
  write(tree, HOST, fs.readFileSync(path.join(tree, ".specs-inferno/config.yaml"), "utf8"));
  git(tree, ["add", "-A"]);
  git(tree, ["commit", "-qm", "a host config"]);

  const landed = run(fixture, ["integrate", "--tree", tree, "--config", HOST]);
  assert.equal(landed.code, 0, shown(landed));
  assert.match(landed.out, new RegExp(`^PASS \\S+ ${escaped(CHECK)}$`, "m"));
  const branch = git(tree, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const before = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = fixture.cache;
  const file = recordFile(tree, branch);
  if (before === undefined) delete process.env.XDG_CACHE_HOME;
  else process.env.XDG_CACHE_HOME = before;
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).config, HOST, "the run branch keeps the config integrate ran with");

  const dispatched = run(fixture, ["review", "--tree", tree]);
  assert.equal(dispatched.code, 3, shown(dispatched));
  assert.doesNotMatch(dispatched.out, /--config/, "the dispatch prints its record call without the branch's config");

  write(tree, INTENT_REVIEW, FIRST_AND_THIRD);
  const record = (...flags) => run(fixture, ["review", "--tree", tree, "--reviewer", "rev-1", ...flags]);
  const refused = record();
  assert.equal(refused.code, 2, shown(refused));
  assert.match(refused.err, /a command of verification\.integrate with no green proof for this tree: run \S*run\.cjs integrate --tree \S+ to prove it/);
  assert.doesNotMatch(refused.err, /--config/, "the integrate call it names carries no config either");

  const asPrinted = run(fixture, ["integrate", "--tree", tree]);
  assert.equal(asPrinted.code, 0, shown(asPrinted));
  assert.equal(record().code, 2, "the integrate the refusal names reads the branch's record and proves nothing the record reads");

  const named = record("--config", HOST);
  assert.equal(named.code, 0, shown(named));
  assert.match(named.out, /intent review clean, recorded/);
});
```

## Hours

About 1 min of the orchestrator's wall time on Omega on 2026-12-11, from the transcript: the integrate the owed line named, 24 s, and a second refused record, until the session passed `--config` by hand at 01:30:48Z. Had it sent the file back to the reviewer, as the refusal also says, a reviewer resume would have been spent for nothing. The session counted 15 min for this row and row 0db together, and the transcript shows about 3 min of the orchestrator's own wall time for both, from the reviewer's hand-back at 01:27:34Z to the record that took at 01:30:49Z.

## How to fix

1. **`review`, `mutate` and `verify-item` read the record.** Add the three to `READERS` (`S/run-config-record.cjs:36`). `verify-item` must come along: `review --item` holds its proof to `real_app.prove` as the config it read spells it (`owedProof`, `S/run-real-app-prove.cjs:103`). With `review` on the recorded config and `verify-item` on the repo's, a wrapped prove command would read as another command and be owed after every walk. No test of `S/run-config-record.test.cjs` pins `verify-item` today. A record call on a run branch then reads the config integrate and gate ran with. `caller` takes it (`S/run.cjs:237`), so every call the review prints carries it, the owed line's integrate call too. A call on the base branch reads no record, as today (`S/run-config-record.cjs:15-17`).
2. **The owed line names the config it looked under.** `UNPROVEN` (`S/run-mutant-coverage.cjs:193-194`) says `with no green proof for this tree under <config path>`, so a mismatch shows in the line itself.

Tests: the test above, with its asserts turned, goes into `S/run-config-record.test.cjs`: the dispatch prints `--config .specs-inferno/config.host.yaml`, the record without `--config` exits 0 and records clean, and the refusal is gone. Beside it, a bare `mutate` on the run branch reads the recorded config, asserted the way `green without --config checks the proofs of the recorded config` asserts it for `green`. A bare `verify-item` followed by a bare `review --item`, on a recorded config whose `real_app.prove` differs from the repo's, prints the dispatch and no `verify-item owed`.

**Neighbours.** Row 0by reads the same proof at the record and at integrate, so this row comes before it. Row 0db stops one way a criterion ends up with a mark nothing proves.

## Which part is the flow and which the host

All of it is the flow's. Two host texts stand beside it, and neither is for the builder of this row. The host's brief already passes `--config` to every review and mutate. The host's `docs/MACHINES.md:38-40` says the later steps of a run branch recall the config, which holds for every step but these two until this row is built.

## Until it is built

Every `run.cjs review` and `run.cjs mutate` on an intent run branch carries `--config <tree>/.cache/gate-config.yaml`, the config integrate and gate ran with, also a call copied from a printed then line, which drops it. A record refused over an integrate mark with no green proof is started again with that `--config`. Neither the integrate the refusal names nor a reviewer round is run for it.
