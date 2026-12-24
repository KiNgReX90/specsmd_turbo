# Handoff: a review file cannot carry a character the host refuses in a commit, since the runner's YAML reader refuses a `\u` escape and its writer writes every character raw, so a criterion that only such a character can break owes a mutant no reviewer can write

Row 0ce. Met on the first host on 2026-12-01 on Delta and again on 2026-12-08 on Alpha. `S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of `915c1677`, whose `src/` the branch's tip `1eb4a145` holds. `scripts/` paths are the first host's.

## What is wrong

1. **The reader refuses the escape that keeps a review file ASCII.** `unescapeDouble` (`S/run-yaml.cjs:63-87`) reads only the escapes of `ESCAPES` (`:15-25`): `\"`, `\\`, `\/`, `\'`, `\n`, `\t`, `\r`, `\0` and an escaped space. Any other stops the call with `BAD_MANIFEST`, YAML 1.2's `\xXX`, `\uXXXX` and `\UXXXXXXXX` included. A mutant's `find` or `replace` can then name a character outside ASCII only as the raw character in the review file.
2. **The writer writes every character raw.** The record writes the review file back through `dump` (`S/run-review-mutants.cjs:81`, and `S/run-mutant-moves.cjs:87`, `S/run-review-aside.cjs:130`, `S/state-defer-finding.cjs:79`). Its `scalar` (`S/run-mutant-runs.cjs:265-271`) escapes only `\`, `"`, `\n`, `\r` and `\t`, and a survivor's finding repeats `find` and `replace` in its evidence (`survivorFinding`, `:251`). A review file the reader took as ASCII would leave the record raw.
3. **So a host whose commit hook refuses a character can prove no criterion that only that character breaks.** The first host's pre-commit hook refuses an em or en dash on any added line outside its allowlist (`scripts/dash-lint.mjs`), and a live intent's review file is not on it: only `.specs-inferno/archive/` is. A criterion that an item's docs carry no dash ("`npm run lint:dashes` passes") turns red only on a mutant that writes a dash into one of them. Its `replace` cannot hold the dash raw, since the hook refuses the review file's commit, nor escaped, since the reader refuses `\u2014`. The coverage (`S/run-mutant-coverage.cjs:203-235`) owes the criterion a caught mutant or a checked pin, and its refusal (`:238-241`) offers only those two. A pin is no route: it pins reader-facing copy verbatim (`S/run-review-pins.cjs`). The intent review cannot say clean, and the only way out is a gate mark, which holds only when the host's gate runs a check that reads committed text.

## Evidence

- **Met on Delta on 2026-12-01, the session's FLOW line at 17:49Z.** The intent review record of `the-checklist-wears-chapter-arcs` refused clean while `cca-the-docs-say-the-checklist-wears-signal-arc:6` owed a caught mutant or a checked pin. That criterion is "`npm run lint:dashes` passes." (the item's spec line 34 on the host's main `f17ed612b`). The session found no mutant it could write, and no gate mark that fit: the host's `verification.integrate` ran no dash lint, and `npm run lint:dashes` is `dash-lint.mjs --worktree`, which reads only lines not yet committed.
- **Reproduced on Alpha on 2026-12-01 at 17:54Z and 17:58Z** on the build at `a8873ebb`, which the tip holds unchanged in `run-yaml.cjs`, `run-mutant-runs.cjs` and `run-criterion-marks.cjs` (compared byte for byte with the host's installed copy). The script below, on both the host's installed scripts and the tip's `S/`, exit 1:
  - `1 read: RED BAD_MANIFEST unsupported escape \u in the double-quoted value of replace. This parser reads \" \\ \/ \' \n \t \r \0 and an escaped space.`
  - `2 write: RED ascii=false reads back=true`: `dump` of an entry whose `replace` holds U+2014 writes the raw character.
  - On the host, its own `findViolations` (`scripts/dash-lint.mjs`) on that written line, added to `.specs-inferno/intents/the-checklist-wears-chapter-arcs/reviews/intent.yaml`, gives one finding, `em dash`.
- **The class on the host.** On its main `f17ed612b`, 18 open acceptance criteria in 14 intents name the dash lint (`lint:dashes` or `scripts/dash-lint.mjs`). Each whose item has a test path meets the same refusal at its intent review, unless a gate mark proves it on a gate that runs a dash lint over the branch.
- **Met again on Alpha on 2026-12-08, the session's FLOW line #13**, in the run of `my-products-and-the-product-switcher-wear-signal-arc` on the build at `e16eb920`. Criterion 4 of `mps-the-docs-say-my-products-wears-signal-arc` is "`npm run lint:dashes` passes." (its spec line 32 in the session's tree at `f9ff90f65`). The tip `2cb2b33e` holds `run-yaml.cjs`, `run-mutant-runs.cjs`, `run-mutate-check.cjs` and `run-mutate-batch.cjs` byte for byte as that install (`diff -q` on Alpha at 22:14Z). The script below exits 1 on both at 22:14:56Z, with the same two RED lines.
- **A raw dash fails without the hook too.** The review file is part of the working tree while the record runs. The criterion's own command, `npm run lint:dashes`, is `dash-lint.mjs --worktree`, which reads the index, the unstaged edits and the untracked files (the host's `scripts/lib/worktree-diff.mjs`). So a raw dash in a mutant's `replace` turns that check red on the tree as it is, before any mutant is written. The batch runs each check once on the tree as it is (`S/run-mutate-check.cjs:6-12`). A red there gives each of its entries `caught: none`, "the check is red on the tree as it is (...), so its red on the mutant would prove nothing" (`:47`). The session met exactly this. A host with no commit hook meets it on any check that reads the working tree for the character the mutant writes.
- **The host's mark held.** The criterion's line ends in `(gate: node scripts/dash-lint.mjs --since main)`, planted before the claim by the host's `0c1303c55` (2026-12-02 19:46:52Z). `verification.integrate` of the tree's config runs that command (its line 703). The item's review file reads clean with no dash mutant, and no hours were lost.
- **The class on 2026-12-08.** On the host's main `ac4afe834`, 14 open criteria in 11 intents name the dash lint, and 6 of them carry the mark.

## How to fix

1. **The reader takes YAML's code point escapes.** In `unescapeDouble` (`S/run-yaml.cjs:63-87`), `\xXX`, `\uXXXX` and `\UXXXXXXXX`, with exactly that many hex digits, decode to their code point (`String.fromCodePoint`). One with fewer digits, a digit that is not hex or a code point past U+10FFFF stays `BAD_MANIFEST`, and the message names the forms it now reads. So does half a surrogate pair, U+D800 to U+DFFF: a character past U+FFFF is written with `\U`, and a lone half would not survive the write to disk.
2. **The writer escapes every character outside printable ASCII.** In `scalar` (`S/run-mutant-runs.cjs:265-271`), a value that holds a character outside U+0020 to U+007E is double-quoted and each such character is written `\uXXXX`, or `\UXXXXXXXX` past U+FFFF. Every review file the runner writes is then ASCII and reads back as the same text through point 1. Walk the value by code points, not by `charCodeAt`. `yamlText` (`S/run-mutate-batch.cjs:273`), which writes the entries a batch prints for a reviewer to paste, gets the same escape, or the pasted text brings the raw character back. The plain branch already holds only `[\w./@+:-]` and spaces.
3. **The reviewer text names the form.** In `agents/reviewer/agent.md`, beside the mutant's form (`:63`, `:100`): a `find` or `replace` that needs a character the host refuses raw writes it as `\uXXXX` inside double quotes. One sentence.

Tests, beside `S/run-yaml.test.cjs` and the mutant runs' test:

- `"a\u2014b"` reads `a`, U+2014, `b`; `"\x41"` reads `A`; `"\U0001F600"` reads its one character; `"\u20"`, `"\u20G4"` and `"\U00110000"` stay `BAD_MANIFEST`.
- `dump` of a value that holds U+2014 writes `"a\u2014b"`, every byte of the file is ASCII, and `parseYaml` reads it back as the same text.
- A record over a mutant whose `replace` is `"\u2014"` places the raw character in the mutated file (the batch writes `replace` as read and the journal puts the line back), and the review file it writes back holds `\u2014` and no raw character.

- A record over a check that fails when any file of the fixture's working tree holds U+2014, with a review file whose mutant's `replace` is `"\u2014"`: the check is green on the tree as it is, red on the mutant, and the entry reads `caught: yes`. Today the escape stops at `BAD_MANIFEST`, and the raw character reads `caught: none` since the check is red on the tree as it is.

The script's two cases are red on the tip (run again on 2026-12-24), and green after the fix. The fix was not tried. It stands free of the other rows.

## Which part is the flow and which the host

The defect is the flow's: what its review file can carry, on every host whose commit hook refuses a character. The host's part is its gate. A criterion that a lint of committed text proves takes a gate mark only when the gate runs that lint over the branch. On the first host `npm run lint:dashes` reads only uncommitted lines and `npm run check` runs no dash lint, so neither proves it at a gate. On 2026-12-01 the host adds `node scripts/dash-lint.mjs --since main` to `verification.integrate`, and a dash criterion carries `(gate: node scripts/dash-lint.mjs --since main)`. A mark that a gate runs stays the right proof for a lint. The escape is for a criterion only a mutant reaches, and for the review file's record of it.

## Until it is built

On the host: a criterion that only an em or en dash can break takes no mutant. Its line ends in `(gate: node scripts/dash-lint.mjs --since main)` with no full stop after the mark (row 0al), once that command stands in `verification.integrate` of the config the run reads (the tree's, `S/run-mutant-coverage.cjs:148`). After the item's first review, the mark goes in a commit of the item's spec alone, or it reads late (`planned`, `S/run-criterion-marks.cjs:141-147`). Integrate then runs before the record, so the command has a green proof for the tree (`markGap`, `:98-102`).

## The script

`node escape-probe.cjs <S>`: exit 1 while a review file cannot carry U+2014 as an escape, 0 once it can.

```js
'use strict';
const S = require('node:path').resolve(process.argv[2]);
const { parseYaml } = require(`${S}/run-yaml.cjs`);
const { dump } = require(`${S}/run-mutant-runs.cjs`);
const DASH = String.fromCharCode(0x2014);
const want = `arc ${DASH} arc`;
let red = 0;
try {
  const got = parseYaml('mutants:\n  - file: docs/a.md\n    find: "arc"\n    replace: "arc \\u2014 arc"\n').mutants[0].replace;
  console.log(`1 read: ${got === want ? 'GREEN' : 'RED'} ${JSON.stringify(got)}`);
  if (got !== want) red = 1;
} catch (error) {
  console.log(`1 read: RED ${error.code} ${error.message}`);
  red = 1;
}
const text = dump({ mutants: [{ file: 'docs/a.md', find: 'arc', replace: want, caught: 'yes' }] });
const ascii = /^[\x00-\x7f]*$/.test(text);
let back;
try { back = parseYaml(text).mutants[0].replace; } catch (error) { back = error.code; }
console.log(`2 write: ${ascii && back === want ? 'GREEN' : 'RED'} ascii=${ascii} reads back=${back === want}`);
if (!(ascii && back === want)) red = 1;
process.exit(red);
```
