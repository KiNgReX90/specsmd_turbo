# Handoff: a mutant in a sealed file whose test is the seal's own check stays green whatever line it breaks, since the runner reseals before the test, and every record counts that as the builder's miss

Row 0dj. Met on the first host on 2026-12-15 on Delta by the session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count`, on the build at `915c1677` (0.1.85), whose scripts and reviewer text the tip `f2ba9489` holds unchanged. Reproduced on Alpha the same day on the host's own commits and with the script at the end of this file. An item's delta review has no way to give such a survivor another test, which is row 0bt.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The reseal makes the seal's own check green on every mutant.** A host names its sealed files under `mutate.sealed`, with the command that reseals them. The runner writes the mutant, runs that command, and then runs the test (`S/run-mutate-batch.cjs:227`, `:164` for a switched Rust build, `S/run-mutate.cjs:85`). That order is right. Without it the host's loader refuses the whole pack, and every test reads red before the code under test runs (`S/run-mutate-seal.cjs:3-6`). But a command that only compares the files with their manifest has just had that manifest rewritten.
2. **Nothing refuses such an entry.** The proposals of a first item review and of an intent review pass `checkTargets` (`S/run-review-mutants.cjs:134`, `:302`; `S/run-mutant-runs.cjs:103-114`). It holds the file, the line and the find, and never reads the test beside `mutate.sealed`.
3. **By hand the same command goes red.** With the line broken and nothing resealed it exits 1 on the stale digest, so whoever tries it believes that it catches the change. The reviewer's text leads there too: "a criterion only a check proves takes that check, with `check: true`" (`agents/reviewer/agent.md:22`).
4. **The finding asks for what nobody can do.** It says "make that test turn red on that change; leave the production line as it is" (`survivorFinding`, `S/run-mutant-runs.cjs:251-262`). No change of code or tests turns the seal's check red after a reseal. A builder who adds the missing case has closed the gap. The next record still runs the seal's check, reads a survivor and counts a second miss, and the ladder names the escalate builder, then the oracle, then the user (`S/run-review-ladder.cjs:92-99`).

## Evidence

Times are UTC, read from the commits, the outbox and the run logs on Delta. The item is `ido-a-check-that-reached-every-component-but-own-code-is-complete`.

- **The session's line**, its outbox #12 (`~/dev/intent-mail/outbox.log` on Delta), 13:01:13Z, verbatim from its start: "FLOW. Item 6's record reads fix (2 misses) on one survivor only: mutant 5 sits in sealed definitions/requirements/essential-product-requirements.json and its test is 'node scripts/lib/definitions/pack.mjs'. The runner reseals with 'pack.mjs --write' before that test, so it can never go red, and a delta item review may not retest a survivor (retest exists only in the intent review). 'node --test scripts/definition-copy.test.mjs' catches that exact mutant; the reviewer proved it in a copy outside the tree. Flow fix: refuse a mutant whose test is its sealed path's own verify, and allow retest in item mode."
- **The host's seal** (`.specs-inferno/config.yaml:45-48`): `paths: ["definitions/**"]` and `reseal: "node scripts/lib/definitions/pack.mjs --write"`. The same script without `--write` checks the pack.
- **The entry.** Criterion 5 of the item's spec names `npm run validate:definitions` and `node scripts/lib/definitions/pack.mjs` as its proof, and the first review took the second as the test: `definitions/requirements/essential-product-requirements.json:918`, find `about that is not the manufacturer's own code,`, replace `about,`, `check: true`.
- **The first record**, `eb78f0077` at 10:36:27Z: `fix` on four minor findings and this survivor, miss 1.
- **The correction**, `490d8ed44` at 12:09:25Z, answers the survivor with a case that reads the sentence: "each text that defines a partial match leaves the manufacturer's own code out of it" (`scripts/definition-copy.test.mjs:765`).
- **The second record**, `b6ff58dc5` at 12:59:46Z: no finding of either lens, the same survivor, miss 2, `next escalate`.
- **The entry run on its own**, on Alpha at 13:06:08Z in a shared clone at `b6ff58dc5` with the installed scripts: `caught no`. Its reseal log reads "sealed 123 members" and its test log "the definitions tree matches its pack manifest".
- **On a test that reads the text the runner catches the same mutant, resealed.** The record `da97847d3` at 13:17:35Z ran the entry on `node --test scripts/definition-copy.test.mjs`. Of 90 tests on Beta 89 passed, and the one red is the case above. It reads `mutants: 1 ran, 1 caught` and clean, and the item was integrated at 13:18:07Z. Row 0bt's handoff says how the entry got that test.
- **How often.** The ledger of that tree holds 10,363 recorded mutants. 371 of them break a sealed file, and this is the only one whose test is the seal's own check.
- **On the flow's own fixture** the script below printed on Alpha at 13:16Z, against the scripts of `f2ba9489`:

```
by hand, before any reseal: node seal.cjs exits 1
exit 2 | mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict | misses 1 | next strong
exit 2 | mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict | misses 2 | next escalate
```

## Hours

18 min on the critical path of the three items that waited on this one, from the second record to the clean one, 8 min of it the session's wait for its lead. One rung of the ladder is spent for good. The session stopped before the escalate builder the record named, who could have changed nothing.

## How to fix

1. **Such an entry is refused before anything runs.** `checkTargets` also takes the record's config. It refuses an entry whose file lies under the `paths` of a `mutate.sealed` entry and whose test is that entry's `reseal` command with other options or none. The refusal goes through `bad(rel, ...)`, as a wrong target's does: nothing is recorded, no miss is counted, and the reviewer gets it back. Two commands are the same here when their words are equal once each word that starts with `-` is left out. A test that starts with the host's own wrapper (`startsWrapped`, `S/run-mutate-host.cjs:113`) is read past it. A longer command is not refused, since a chain that also runs a content test can go red. The rule holds with and without `check: true`. The comparison belongs in `S/run-mutate-seal.cjs`, beside `sealOf`.
2. **The refusal says what to do**: "mutants entry 1 breaks defs/value.txt, a sealed file, and its test `node seal.cjs` only checks the seal. The runner reseals before the test, so it stays green whatever the line says. Name a test that reads the content of that file, or leave the entry out and name the criterion as one no mutant reaches."
3. **A retest is held to the same rule.** `retest` (`S/run-review-mutants.cjs:223-228`) gives a survivor another test and checks nothing of it. It refuses the seal's own check in the intent review, and in an item's delta review once row 0bt is built.
4. **The survivor's finding names the reseal.** For an entry in a sealed file `survivorFinding` adds: "the file is sealed and was resealed before the test, so a test that only checks the seal stays green". That covers a seal's check under another name, such as an npm script, which point 1 cannot recognise, and it costs no run.
5. **No line in the reviewer's text.** One entry in 371 met this, and the refusal reaches exactly the reviewer who needs it.

Weighed and not chosen: run the test once before the reseal, and call a test that is red before it and green after it a seal's check. Every test that loads the pack through the host's loader is red before the reseal too, and a builder can extend such a test. `S/run-review-mutants.test.cjs:157` pins that one as a survivor, and it stays one. Leaving the reseal out for such a test is no answer either, since it would go red on any byte and prove nothing.

Tests:

- In `S/run-review-mutants.test.cjs`, beside the sealed test at `:157`, on the script's fixture: the first review is refused with `BAD_REVIEW` and the words of point 2, the ledger holds no miss, and nothing ran. So is the same entry without `check: true`, and one whose test is `node seal.cjs --write`. The same mutant on `node checks/has.cjs checks/value.expect` reads `caught: yes`. `node seal.cjs && node checks/has.cjs checks/value.expect` is not refused and is caught.
- The test at `:157` holds as it is. Its `node checks/sealed.cjs` is another script than the reseal's, so it runs and survives, and its finding now names the reseal.
- In `S/run-review-mutants-intent.test.cjs`: an intent review's proposal with the seal's check is refused.
- In `S/run-review-mutants-retest.test.cjs`: a survivor in a sealed file written again with the seal's check is refused.

## Which part is the flow and which the host

All of it is the flow's. The host's seal, its reseal and its check are right as they are.

## Until it is built

A mutant in a sealed file never takes the seal's own check as its test, whatever the criterion names. On the first host that is `node scripts/lib/definitions/pack.mjs` for a mutant in `definitions/**`. It takes the test that reads the changed text, through a test runner and without `check: true`. When no test reads it, that is the finding. The orchestrator reads a first review's `mutants` for this before it records them, and sends the file back to its reviewer. A survivor of this kind already on record goes the way row 0bt's handoff gives.

## The script

Run as `node replay.cjs <scripts folder>`. Exit 1 is the defect, exit 0 the fix, where the first review is refused and the same mutant on a content test is caught.

```js
'use strict';
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const S = require('node:path').resolve(process.argv[2]);
const { git, write } = require(`${S}/review-fixture.cjs`);
const { CONFIG, REVIEW, itemReview, mutantRepo, proposal, read, record } = require(`${S}/run-review-mutants-fixture.cjs`);
const VALUE = 'defs/value.txt';
const SEAL = `'use strict';
const fs = require('fs');
const line = require('crypto').createHash('sha256').update(fs.readFileSync('${VALUE}')).digest('hex') + '  ${VALUE}\\n';
if (process.argv.includes('--write')) {
  fs.rmSync('manifest.txt');
  fs.appendFileSync('manifest.txt', line);
} else if (fs.readFileSync('manifest.txt', 'utf8') !== line) {
  console.log('${VALUE} does not match manifest.txt');
  process.exit(1);
}
`;
const f = mutantRepo({ files: {
  [VALUE]: '1\n', 'manifest.txt': `${createHash('sha256').update('1\n').digest('hex')}  ${VALUE}\n`, 'seal.cjs': SEAL,
  'checks/value.expect': `${VALUE} 1\n`,
  '.specs-inferno/sealed.yaml': `${CONFIG}mutate:\n  sealed:\n    - paths: ["defs/**", "manifest.txt"]\n      reseal: "node seal.cjs --write"\n`,
} });
const breaks = (test) => proposal(1, { file: VALUE, find: '1', replace: '2' }).replace(/test: .*\n/, `test: ${test}\n`);
const review = (body) => {
  write(f.root, REVIEW, itemReview(body).replace('files: [', `files: [${VALUE}, `));
  const result = record(f, ['--config', '.specs-inferno/sealed.yaml']);
  const misses = /review_misses: (\d)/.exec(read(f.root, '.specs-inferno/state.yaml'));
  const said = /BAD_REVIEW.*|^mutants: .*/m.exec(result.err + result.out);
  const next = /^next \S+/m.exec(result.out);
  console.log(`exit ${result.code} | ${said && said[0].slice(0, 230)} | misses ${misses ? misses[1] : 0}${next ? ` | ${next[0]}` : ''}`);
  return result;
};
write(f.root, VALUE, '2\n');
console.log(`by hand, before any reseal: node seal.cjs exits ${spawnSync('node', ['seal.cjs'], { cwd: f.root }).status}`);
git(f.root, ['checkout', '--', VALUE]);
const first = review(`mutants:\n${breaks('node seal.cjs')}    check: true\n`);
if (/BAD_REVIEW/.test(first.err)) {
  review(`mutants:\n${breaks('node checks/has.cjs checks/value.expect')}`);
  process.exit(0);
}
write(f.root, 'checks/one.expect', `src/a.ts a = 1\n${VALUE} 1\n`);
git(f.root, ['commit', '-qam', 'a case reads the sealed value']);
review('');
process.exit(1);
```
