# Handoff: the reseal hides a mutant from its test in two ways, in a sealed file on the seal's own check and in the seal itself, which it writes whole again, and every record counts that as the builder's miss

Row 0dj. Met on the first host on 2026-12-15 on Delta by the session of `an-identifier-the-maker-adds-stays-with-the-product-and-own-code-leaves-the-identifier-count`, on the build at `915c1677` (0.1.85), whose scripts and reviewer text the tip `f2ba9489` holds unchanged. Reproduced on Alpha the same day on the host's own commits and with the script at the end of this file. An item's delta review has no way to give such a survivor another test, which is row 0bt.

Met again on 2026-12-23 on Delta by the session of `the-intake-asks-every-limb-of-the-scope-and-class-tests-and-the-site-check-states-the-reach`, on the same build, in a second form: three mutants in the seal itself. The scripts at the tip `8deef574` are those of `915c1677`. Points 5 and 6 below, the second part of the evidence and fix points 6 and 7 are that form.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds.

## What is wrong

In a sealed file, on the seal's own check:

1. **The reseal makes the seal's own check green on every mutant.** A host names its sealed files under `mutate.sealed`, with the command that reseals them. The runner writes the mutant, runs that command, and then runs the test (`S/run-mutate-batch.cjs:227`, `:164` for a switched Rust build, `S/run-mutate.cjs:85`). That order is right. Without it the host's loader refuses the whole pack, and every test reads red before the code under test runs (`S/run-mutate-seal.cjs:3-6`). But a command that only compares the files with their manifest has just had that manifest rewritten.
2. **Nothing refuses such an entry.** The proposals of a first item review and of an intent review pass `checkTargets` (`S/run-review-mutants.cjs:134`, `:302`; `S/run-mutant-runs.cjs:103-114`). It holds the file, the line and the find, and never reads the test beside `mutate.sealed`.
3. **By hand the same command goes red.** With the line broken and nothing resealed it exits 1 on the stale digest, so whoever tries it believes that it catches the change. The reviewer's text leads there too: "a criterion only a check proves takes that check, with `check: true`" (`agents/reviewer/agent.md:22`).
4. **The finding asks for what nobody can do.** It says "make that test turn red on that change; leave the production line as it is" (`survivorFinding`, `S/run-mutant-runs.cjs:251-262`). No change of code or tests turns the seal's check red after a reseal. A builder who adds the missing case has closed the gap. The next record still runs the seal's check, reads a survivor and counts a second miss, and the ladder names the escalate builder, then the oracle, then the user (`S/run-review-ladder.cjs:92-99`).

In the seal itself:

5. **The reseal writes the mutant away.** The flow tells a host to put its seal among the sealed files. Its example names `definitions/**` as "globs of the sealed files and of the seal" (`src/flows/inferno/agents/orchestrator/config.example.yaml:119`), and so does the comment at `S/run-mutate-seal.cjs:8-9`. A mutant in the seal is then resealed as well, and the command computes every digest anew from the files. The break is gone before the test starts, so every test reads a whole tree, whatever it compares. The runner has this in its hand and says nothing: `reseal` passes on the hash of what the command left in each mutated file (`:255-258`), and nobody compares it with the file as it was.
6. **The mutant and its test are right.** By hand the test goes red, since it compares the seal with a value outside it. The finding asks the builder to "make that test turn red on that change", which it does everywhere but in the runner. The file alone does not tell such a mutant before the reseal has run: what the command carries over, such as the pack's title, stays broken and gets its true verdict.

## Evidence

Times are UTC, read from the commits, the outbox and the run logs on Delta.

### 2026-12-15, a sealed file on the seal's own check

The item is `ido-a-check-that-reached-every-component-but-own-code-is-complete`.

- **The session's line**, its outbox #12 (`~/dev/intent-mail/outbox.log` on Delta), 13:01:13Z, verbatim from its start: "FLOW. Item 6's record reads fix (2 misses) on one survivor only: mutant 5 sits in sealed definitions/requirements/essential-product-requirements.json and its test is 'node scripts/lib/definitions/pack.mjs'. The runner reseals with 'pack.mjs --write' before that test, so it can never go red, and a delta item review may not retest a survivor (retest exists only in the intent review). 'node --test scripts/definition-copy.test.mjs' catches that exact mutant; the reviewer proved it in a copy outside the tree. Flow fix: refuse a mutant whose test is its sealed path's own verify, and allow retest in item mode."
- **The host's seal** (`.specs-inferno/config.yaml:45-48`): `paths: ["definitions/**"]` and `reseal: "node scripts/lib/definitions/pack.mjs --write"`. The same script without `--write` checks the pack.
- **The entry.** Criterion 5 of the item's spec names `npm run validate:definitions` and `node scripts/lib/definitions/pack.mjs` as its proof, and the first review took the second as the test: `definitions/requirements/essential-product-requirements.json:918`, find `about that is not the manufacturer's own code,`, replace `about,`, `check: true`.
- **The first record**, `eb78f0077` at 10:36:27Z: `fix` on four minor findings and this survivor, miss 1.
- **The correction**, `490d8ed44` at 12:09:25Z, answers the survivor with a case that reads the sentence: "each text that defines a partial match leaves the manufacturer's own code out of it" (`scripts/definition-copy.test.mjs:765`).
- **The second record**, `b6ff58dc5` at 12:59:46Z: no finding of either lens, the same survivor, miss 2, `next escalate`.
- **The entry run on its own**, on Alpha at 13:06:08Z in a shared clone at `b6ff58dc5` with the installed scripts: `caught no`. Its reseal log reads "sealed 123 members" and its test log "the definitions tree matches its pack manifest".
- **On a test that reads the text the runner catches the same mutant, resealed.** The record `da97847d3` at 13:17:35Z ran the entry on `node --test scripts/definition-copy.test.mjs`. Of 90 tests on Beta 89 passed, and the one red is the case above. It reads `mutants: 1 ran, 1 caught` and clean, and the item was integrated at 13:18:07Z. Row 0bt's handoff says how the entry got that test.
- **How often.** At `da97847d3` the ledger of that tree held 2,843 recorded mutants, 374 of them in a sealed file. This is the only one whose test was the seal's own check. Until 2026-12-23 this file said 10,363 and 371, a wrong count.
- **On the flow's own fixture** the script below printed on Alpha at 13:16Z, against the scripts of `f2ba9489`:

```
by hand, before any reseal: node seal.cjs exits 1
exit 2 | mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict | misses 1 | next strong
exit 2 | mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict | misses 2 | next escalate
```

### 2026-12-23, the seal itself

- **The session's line**, its outbox #24, written between 17:06Z and 17:08Z, verbatim from its start: "FLOW-REPEAT a mutant in definitions/pack-manifest.json can never go red: the runner's sealed step (mutate.sealed, pack.mjs --write) runs after the break is planted and writes the manifest whole again, so the test reads an unbroken pack and the record says survived".
- **The three entries**, of the first intent review: `definitions/pack-manifest.json:254`, `:264` and `:509`, each the first digit of one member's `sha256`, for three criteria that say the pack is resealed and its pending sale names it. The test of each is `node --test --test-timeout=60000 --test-reporter=tap licensing-endpoint/test/definition-pack.test.mjs`, which compares the digest of the manifest's bytes with the one the licence Worker's config sells.
- **In the runner all three survive.** Batch `mutate-batch-20261223T162044Z-1610452`, entries 3, 7 and 8: each reseal log reads "sealed 123 members, verified on cra 2026-11-23", and each test passed 7 of 7 on Beta.
- **The record**, `fa6cc6f54` at 17:06:18Z, holds three `major` findings for them, beside three minor ones the reviewer wrote itself.
- **By hand all three are red**: at `definition-pack.test.mjs:31` for the reviewer, from 15:04Z to 15:07Z, and in six of the seven cases of that file on Alpha at 17:12Z, at the same commit.
- **The same entry with the seal apart.** On Alpha at 17:14Z, at that commit with the installed scripts, `:264` on `node scripts/lib/definitions/pack.mjs` read `caught no` with the host's config and `caught yes` once the manifest had an entry of its own (fix point 7). A member's mutant was resealed in both runs, and both left the tree clean.
- **What the command carries over stays broken.** `pack.mjs --write` on a manifest with one letter of its title gone kept that title.
- **How often.** That tree's ledger holds 3,305 recorded mutants, 405 of them in a sealed file. These three are the only ones in the seal itself.
- **On the flow's own fixture** the second script below printed on Alpha at 17:17Z, against the scripts of `8deef574`:

```
a digest of the seal, on what the seal is sold as: by hand exit 1 | record exit 2 | mutants: 1 ran, 0 caught, 1 survived, 0 without a verdict | misses 1
the sale of the seal, on the same test: by hand exit 1 | record exit 0 | mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict | misses 0
the seal under an entry of its own, same mutant: by hand exit 1 | record exit 0 | mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict | misses 0
the seal under an entry of its own, on the seal's own check: by hand exit 1 | record exit 0 | mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict | misses 0
a sealed value on the same test, any change: by hand exit 0 | record exit 0 | mutants: 1 ran, 1 caught, 0 survived, 0 without a verdict | misses 0
```

## Hours

2026-12-15: 18 min on the critical path of the three items that waited on this one, from the second record to the clean one, 8 min of it the session's wait for its lead. One rung of the ladder is spent for good. The session stopped before the escalate builder the record named, who could have changed nothing.

2026-12-23: none on the critical path. The review read `fix` on three findings of its own, so the next round was owed anyway, and it withdraws the three and proposes three others in the batch it runs. In a review that was clean but for them, they cost a whole round. That batch alone waited 43 min for its machine.

## How to fix

1. **Such an entry is refused before anything runs.** `checkTargets` also takes the record's config from every caller, row 0bx's `answersOf` among them once that row is in. It refuses an entry whose file lies under the `paths` of a `mutate.sealed` entry and whose test is that entry's `reseal` command with other options or none. A seal with an entry of its own (point 7) may take its own check, since that entry's `reseal` is another command. The refusal goes through `bad(rel, ...)`, as a wrong target's does: nothing is recorded, no miss is counted, and the reviewer gets it back. Two commands are the same here when their words are equal once each word that starts with `-` is left out. A test that starts with the host's own wrapper (`startsWrapped`, `S/run-mutate-host.cjs:113`) is read past it. A longer command is not refused, since a chain that also runs a content test can go red. The rule holds with and without `check: true`. The comparison belongs in `S/run-mutate-seal.cjs`, beside `sealOf`.
2. **The refusal says what to do**: "mutants entry 1 breaks defs/value.txt, a sealed file, and its test `node seal.cjs` only checks the seal. The runner reseals before the test, so it stays green whatever the line says. Name a test that reads the content of that file. For a criterion on the seal, break the seal itself." The second way out holds once point 7 stands.
3. **A retest is held to the same rule.** `retest` (`S/run-review-mutants.cjs:223-228`) gives a survivor another test and checks nothing of it. It refuses the seal's own check in the intent review, and in an item's delta review once row 0bt is built.
4. **The survivor's finding names the reseal.** For an entry in a sealed file `survivorFinding` adds: "the file is sealed and was resealed before the test, so a test that only checks the seal stays green". That covers a seal's check under another name, such as an npm script, which point 1 cannot recognise, and it costs no run.
5. **No line in the reviewer's text.** Four entries in 405 met one of the two forms, and the refusal of point 1 and the reason of point 6 reach exactly the reviewers who need them.
6. **A mutant the reseal wrote away reads no verdict, before its test runs.** In `reseal` (`S/run-mutate-seal.cjs:255-258`), a mutated file that holds its committed bytes again has lost its mutant. The function then returns what a failed reseal returns, with `signal: null` and the reason: "the reseal wrote manifest.txt whole again, so the mutant was gone before its test". Its callers already turn that into `caught: none` and run no test (`S/run-mutate.cjs:85`, `S/run-mutate-batch.cjs:227`, `S/run-mutate-session.cjs:171`). The record then writes no finding and counts no miss, and the criterion stays owed. Tried in a scratch copy, eight lines in that one function: the second script's first line reads `0 survived, 1 without a verdict | misses 0`, and its other four stay as they are. The shared Rust build (`S/run-mutate-batch.cjs:164-170`) gives every switched entry the verdict of a failed reseal. There only the entries of that file may lose theirs, and the rest go on. That half is not tried.
7. **The seal gets an entry of its own.** `mutate.sealed` takes the sealed files in one entry and the seal in a second one whose reseal changes nothing: `paths: ["manifest.txt"]`, `reseal: "true"`. A mutant in the seal then runs on the broken seal and gets its true verdict. No sealed file changed, so nothing else is out of line with it. It is also the one true mutant for a criterion that names the seal's own check, which is the case of 2026-12-15. The installed runner takes this form as it is, as the script shows. What changes is the text that tells a host how to write the key: `config.example.yaml:118-120`, the comment at `S/run-mutate-seal.cjs:8-9`, `commands/inferno-config.md:39` and `codex/skills/specsmd-inferno-config/references/procedure.md:94`. The reason of point 6 ends on it: "give the seal an entry of its own under mutate.sealed". A seal that git ignores stays beside its files, since only the globs of the entry in play put an ignored file back (`S/run-mutate-seal.cjs:228-230`), and no mutant can sit in one.

Weighed and not chosen: run the test once before the reseal, and call a test that is red before it and green after it a seal's check. Every test that loads the pack through the host's loader is red before the reseal too, and a builder can extend such a test. `S/run-review-mutants.test.cjs:157` pins that one as a survivor, and it stays one. Leaving the reseal out for such a test is no answer either, since it would go red on any byte and prove nothing.

Weighed for the second form and not chosen: refuse every mutant in a file the reseal writes, before any run, as the session asked. The runner learns which files a command writes only by running it, and the refusal would also stop a mutant in what the command carries over, whose verdict is true. Running the test on the broken tree whenever the mutant was written away is no answer either. A sealed file that the reseal itself generates would then break the seal, and every test would read that as a catch.

Known and left as it is: a test that only compares the seal with a value outside it is red after every reseal, whatever a sealed file's mutant says. The script's last line shows it, green by hand and caught by the runner. That is a true catch for a criterion on the sale of the seal, and none for one on the file's text. None of the 405 has that shape, and telling them apart costs a second run per test.

Tests:

- In `S/run-review-mutants.test.cjs`, beside the sealed test at `:157`, on the script's fixture: the first review is refused with `BAD_REVIEW` and the words of point 2, the ledger holds no miss, and nothing ran. So is the same entry without `check: true`, and one whose test is `node seal.cjs --write`. The same mutant on `node checks/has.cjs checks/value.expect` reads `caught: yes`. `node seal.cjs && node checks/has.cjs checks/value.expect` is not refused and is caught.
- The test at `:157` holds as it is. Its `node checks/sealed.cjs` is another script than the reseal's, so it runs and survives, and its finding now names the reseal.
- In `S/run-review-mutants-intent.test.cjs`: an intent review's proposal with the seal's check is refused.
- In `S/run-review-mutants-retest.test.cjs`: a survivor in a sealed file written again with the seal's check is refused.
- In `S/run-mutate-seal.test.cjs`, on `sealTree`: a mutant in a digest of `manifest.txt` reads `caught: null` with the reason of point 6, its test never ran, and the seal holds its bytes from before. The same in a batch, where the next entry runs, and in a session. A mutant in what the seal's command carries over runs and is judged, and so does the one whose reseal adds a line to the mutated file (`run-mutate-seal-recover.test.cjs:57`).
- There too, with the seal under an entry of its own: the first mutant reads `caught: yes` on the seal's own check, and a mutant in `defs/` is resealed as before.
- In `S/run-review-mutants-intent.test.cjs`: a proposal the reseal writes away is recorded without a finding, and a clean review with one is refused for the criterion it leaves open.
- A shared Rust build with one entry in a file the reseal writes whole again: that entry reads no verdict and the others theirs.

## Order

- After rows 0du, 0ds, 0dw and 0bx. An entry the reseal wrote away ran without a verdict, so it reads `caught: none` and gets no `unrun` mark: running it again changes nothing. Row 0bx's line then asks its reviewer for another entry at once.
- After row 0dr or beside it. Its run on the tree as it is comes before the reseal, so nothing here changes it.
- Point 3 reaches an item's delta review only once row 0bt is in. The intent review's half needs no other row.

## Which part is the flow and which the host

All of it is the flow's. The host's seal, its reseal and its check are right as they are, and it wrote its key as the flow's example does. The first host can take point 7 before this row is built, with `definitions/*/**` in the entry that reseals and `definitions/pack-manifest.json` in the one that does not, in `.specs-inferno/config.yaml:67-69` and `config.codex.yaml`. `scripts/inferno-config.test.mjs:91` pins both. Its lead decides that, and it is not for the builder of this row.

## Until it is built

A mutant in a sealed file never takes the seal's own check as its test, whatever the criterion names. On the first host that is `node scripts/lib/definitions/pack.mjs` for a mutant in `definitions/**`. It takes the test that reads the changed text, through a test runner and without `check: true`. When no test reads it, that is the finding. The orchestrator reads a first review's `mutants` for this before it records them, and sends the file back to its reviewer. A survivor of this kind already on record goes the way row 0bt's handoff gives.

A mutant never sits in the seal. For a criterion that says the seal is up to date, it breaks what the seal is compared with. On the first host that is `licensing-endpoint/wrangler.jsonc`: the digest of the last sale, the pack's digest or its id, on the whole of `licensing-endpoint/test/definition-pack.test.mjs`. The digest of the last sale leaves that file's first case green and turns two others red, so a name pattern on the first case would read it as a survivor. In an intent review the next reviewer puts the survivors under `withdrawn`, each with its reason, and proposes the new ones, and no builder gets their findings. A wrong digest in the manifest itself is still red in the host's gate, which runs `scripts/lib/definitions/pack.test.mjs`.

## The scripts

The first form. Run as `node replay.cjs <scripts folder>`. Exit 1 is the defect, exit 0 the fix, where the first review is refused and the same mutant on a content test is caught.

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

The second form. Run as `node replay2.cjs <scripts folder>`. Exit 1 is the defect, exit 0 the fix, where the first line reads no verdict and no miss.

```js
'use strict';
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const S = require('node:path').resolve(process.argv[2]);
const { git, write } = require(`${S}/review-fixture.cjs`);
const { CONFIG, REVIEW, itemReview, mutantRepo, proposal, read, record } = require(`${S}/run-review-mutants-fixture.cjs`);
const sha = (text) => createHash('sha256').update(text).digest('hex');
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
const MANIFEST = `${sha('1\n')}  ${VALUE}\n`;
// The seal is sold: another file names the digest of the manifest's bytes, and a test compares the two.
const SOLD = `'use strict';
const fs = require('fs');
const now = require('crypto').createHash('sha256').update(fs.readFileSync('manifest.txt')).digest('hex');
if (fs.readFileSync('sale.txt', 'utf8').trim() !== now) {
  console.log('not ok 1 - the sale names the sealed manifest');
  console.log('# tests 1\\n# pass 0\\n# fail 1');
  process.exit(1);
}
console.log('ok 1 - the sale names the sealed manifest\\n# tests 1\\n# pass 1\\n# fail 0');
`;
const WHOLE = `${CONFIG}mutate:\n  sealed:\n    - paths: ["defs/**", "manifest.txt"]\n      reseal: "node seal.cjs --write"\n`;
const APART = `${CONFIG}mutate:\n  sealed:\n    - paths: ["defs/**"]\n      reseal: "node seal.cjs --write"\n    - paths: ["manifest.txt"]\n      reseal: "true"\n`;
const first = sha('1\n').slice(0, 8);
const broken = `${first[0] === '0' ? '1' : '0'}${first.slice(1)}`;
function run(name, config, { file, find, replace, test, check }) {
  const f = mutantRepo({ files: {
    [VALUE]: '1\n', 'manifest.txt': MANIFEST, 'seal.cjs': SEAL, 'sale.txt': `${sha(MANIFEST)}\n`, 'checks/sold.cjs': SOLD,
    '.specs-inferno/sealed.yaml': config,
  } });
  write(f.root, file, read(f.root, file).replace(find, replace));
  const hand = spawnSync('node', test.split(' ').slice(1), { cwd: f.root }).status;
  git(f.root, ['checkout', '--', file]);
  const body = proposal(1, { file, find, replace }).replace(/test: .*\n/, `test: ${test}\n`);
  write(f.root, REVIEW, itemReview(`mutants:\n${body}${check ? '    check: true\n' : ''}`).replace('files: [', `files: [${file}, `));
  const result = record(f, ['--config', '.specs-inferno/sealed.yaml']);
  const said = /BAD_REVIEW.*|^mutants: .*/m.exec(result.err + result.out);
  const why = /^MUTANT .*/m.exec(result.out);
  const misses = /review_misses: (\d)/.exec(read(f.root, '.specs-inferno/state.yaml'));
  const left = spawnSync('git', ['status', '--porcelain', '--', 'manifest.txt', VALUE, 'sale.txt'], { cwd: f.root, encoding: 'utf8' }).stdout.trim();
  console.log(`${name}: by hand exit ${hand} | record exit ${result.code} | ${said && said[0].slice(0, 160)} | misses ${misses ? misses[1] : 0}${left ? ` | LEFT ${left}` : ''}`);
  if (why) console.log(`    ${why[0].slice(0, 330)}`);
  return /1 survived/.test(said ? said[0] : '');
}
const inSeal = { file: 'manifest.txt', find: first, replace: broken };
const defect = run('a digest of the seal, on what the seal is sold as', WHOLE, { ...inSeal, test: 'node checks/sold.cjs' });
run('the sale of the seal, on the same test', WHOLE, { file: 'sale.txt', find: sha(MANIFEST).slice(0, 8), replace: 'xxxxxxxx', test: 'node checks/sold.cjs' });
run('the seal under an entry of its own, same mutant', APART, { ...inSeal, test: 'node checks/sold.cjs' });
run("the seal under an entry of its own, on the seal's own check", APART, { ...inSeal, test: 'node seal.cjs', check: true });
run('a sealed value on the same test, any change', WHOLE, { file: VALUE, find: '1', replace: '2', test: 'node checks/sold.cjs' });
process.exit(defect ? 1 : 0);
```
