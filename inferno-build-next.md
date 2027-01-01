# INFERNO: what to build next

Sixteen rows are open, 0gs to 0h7, from one look at the first host on 1 January 2027. The last row built, 0gr, is in history: `git show 21bf0449:inferno-build-next.md`. The rows before it: 0gq is at `git show 2e6763ce:inferno-build-next.md`, with scripts beside its handoff, 0gp is at `git show b51c0e11:inferno-build-next.md`, 0gn is at `git show 26bb1a23:inferno-build-next.md`, 0gi to 0gm at `git show aeb77360:inferno-build-next.md`, 0ge to 0gh at `git show 47c773a9:inferno-build-next.md`, 0fz to 0gd at `git show 568083bf:inferno-build-next.md`, 0fq to 0fy at `git show e56653e7:inferno-build-next.md`, 0ff to 0fp at `git show 8202d3ed:inferno-build-next.md`, and the older ones at `git show 9410da96:inferno-build-next.md`.

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

A new finding from a host gets one handoff file of its own and one row in this file, on the one handoff branch that is open. The next free row is 0h8.

## BUILD NOW: rows 0gs to 0h7, in this order

Read at main `80fb9229`. Every row holds for intents planned after the install only (row 0h3): an intent that runs on the host goes on exactly as today.

| Order | Row | What | Handoff | Counted by |
| --- | --- | --- | --- | --- |
| 1 | 0h3 | Every intent the planner writes carries the flow version; each new rule below asks it and leaves an older intent alone. | `inferno-new-rules-reach-only-intents-planned-after-the-install-handoff.md` | its tests beside each row |
| 2 | 0gt | An item whose code judges a text somebody else writes, or the order of events, carries a closed form: what may come out, one outcome for all else, the harm, what is a finding, and a proof on the output. Plan lint refuses it missing. | `inferno-a-promise-without-an-end-gets-a-closed-form-in-the-plan-handoff.md` | item 6 of the first host, ten readings; 11 of 15 items with four or more rounds |
| 3 | 0gu | An open part is an item of its own, a repair only tightens the closed form, and a split of a file at the ceiling is an item of its own before. | `inferno-an-open-part-is-an-item-of-its-own-handoff.md` | items 7 to 9 waited 28 hours on item 6 |
| 4 | 0gv | Every heavy finding names its ground; one without a ground sends nothing back and is answered at the intent review. | `inferno-a-heavy-finding-names-its-ground-handoff.md` | a sample of 63 late findings: 5% something a user meets |
| 5 | 0h4 | A reading of a change to the spec alone is no miss; before 0gw, which makes such commits the rule. | `inferno-a-reading-of-a-spec-change-alone-is-no-miss-handoff.md` | one item on Omega sent to the escalate builder, 1 January |
| 6 | 0gw | After a repeat, or a finding of ground `plan`, no builder before the decision stands in the item. `--why` does not open it. | `inferno-after-a-repeat-the-decision-stands-in-the-item-first-handoff.md` | item 6: 24 repeats with the spec unchanged |
| 7 | 0gs | Miss 4 and later ask for the cause, not for a yes, and where in the flow it slipped through. Every cause is logged apart and printed for the host's lead. | `inferno-a-fourth-miss-asks-for-a-yes-and-not-for-the-cause-handoff.md` | 19 of 1,020 items missed four or more |
| 8 | 0gx | Every intent opens with a story its owner reads, shown in the planner's handoff. | `inferno-every-intent-opens-with-a-story-handoff.md` | the owner's word |
| 9 | 0gy | After a fold, a clean item is read again only where a hand resolved it. | `inferno-after-a-fold-only-hand-resolved-lines-are-read-again-handoff.md` | 248 readings again, 13% of the build agents |
| 10 | 0gz | Scouts read the code before the plan, counted by a script from the size of what the intent reaches. | `inferno-scouts-read-the-code-before-the-plan-handoff.md` | 64 of 67 planner runs passed 150,000 tokens |
| 11 | 0h0 | The plan check runs on its own role and model, grows with the items' grades, and reads across open intents. | `inferno-the-plan-check-scales-and-reads-across-intents-handoff.md` | item 6's plan passed it; readings again after folds |
| 12 | 0h1 | A breaker attacks at the first review, inside the closed form, and hands all back at once. | `inferno-a-breaker-attacks-at-the-first-review-handoff.md` | the owner's word; 27% of late findings rested on made-up input |
| 13 | 0h2 | A large item gets more readers per lens, who write one file together. | `inferno-a-large-item-gets-more-readers-with-one-file-handoff.md` | the owner's word |
| 14 | 0h5 | A correction takes its rule files and its sweep from a command (a word stem over every tracked file, the intent's folder included), a second miss on the same words gets a closed-list test, and a red owed run stops its readers without a miss. | `inferno-a-correction-takes-its-sweep-and-rule-files-from-a-command-handoff.md` | a fourth miss at the first host, 1 January: four typed briefs, one rule file missing |
| 15 | 0h6 | A route folder in brackets is a path for a grant, not a pattern. A defect: it holds for every intent, old or new. | `inferno-a-route-folder-in-brackets-is-a-path-not-a-pattern-handoff.md` | a grant refused on the first host, 1 January |
| 16 | 0h7 | A review copy is one per reader and commit, and looks at the free disk before it is made. A defect: it holds for every intent. | `inferno-a-review-copy-is-one-per-reader-and-looks-at-the-disk-handoff.md` | 28 copies filled Delta's disk on 1 January and cost another intent 25 minutes |

## The fit

Read at tip `ebb25a6e` on 2027-01-01, row 0gu as `1e391aef` left it, by reading alone: no test ran and no code was written. Where this section and a handoff differ, this section holds, and the row says why. House bar: 500 lines a file. Counts are `wc -l` and `wc -w` of today.

A second reader held it against the handoffs and the code the same day, and ran the suites of the fold and of `frontier` and `select`.

Four rules hold for every row below.

- **A role text is installed per host, a rule holds per intent.** An old and a new intent run on one host under the same role text. So what a new rule asks is a line a script prints for a new intent only. A role text says at most that such a line binds.
- **A new key is read by every parser and asked only of a new intent.** It is asked only while a file is being recorded (`recorded: false`), so a file on record parses after the install as it did before.
- **A module that is full gives something up first.** `S/run-review.cjs` stands at 500 lines. Row 0gy moves its dispatch part out before any other row adds to it.
- **A new config key joins the list a `--config` file inherits by,** or a headless run loses it. Both lists are literal: `inheritGates` in `S/run-config-gates.cjs` for `review.follow_ups` and `review.reader_lines`, and the sections in `readConfig` of `S/run-lib.cjs` for `scout`, which row 0h3 adds there.

### 0h3

**Where it goes in**

- New leaf `S/run-rules.cjs`. It loads `flow-lock-rules.cjs` (49 lines) and nothing else, since `state-check.cjs` must load it without `run-lib.cjs`. Exports: `RULES_FROM = '0.1.86'`, `OLD = 'old'`, `rulesOf(intent)`, `isNew(entry)`, `installedVersion(root)`, `flowRuleSince(stateFile)`.
- `S/run-lib.cjs` (471): `readLedger` puts `flow` (the field as written, or null) and `rules` on each intent, and copies `rules` onto each of its items. That copy is what makes an appended item follow its intent, and it lets `nextActor(item)` and `isBlocked(item)` keep their one argument.
- `S/state-check.cjs` (197): `check` gets one more kind, `intent-without-flow`. The line logic goes into `run-rules.cjs`, as `state-criterion.cjs` does for the triage letter.
- `src/flows/inferno/flow-rules.json`: `{"rules": ["review", "triage", "flow"]}`. The installer then records the moment of the cutover in the lock with no change to `src/lib/install/lock.js` (79).
- `src/package.json` moves from 0.1.85 to **0.1.86**. `src/package-lock.json` still says 0.1.74, nothing reads it for this, and it stays.
- `S/run-intents.cjs` (461): `select` adds `  rules: <value>` at the end of each `claimable` line. `S/run-frontier.cjs` (363): one line `rules: <value>` after the items, pushed after the line `no item left in this intent` is decided: that one prints only while the list is empty. Both carry `rules` in the payload.
- `S/run-review-ladder.cjs` (211): `ROLES.claude` gets `cause: 'oracle'`, `scout: 'scout'`, `'cross-check': 'cross-check'`, `breaker: 'breaker'`, and `ROLES.codex` gets `cause: 'oracle'` and `'cross-check': 'scanner'`. In `PINS`, `cause` reads `models.oracle` and the three new roles read their `roles:` entry alone, as `quality` does. Laying all rows of this table here keeps the two lanes off one file later.

**Collisions, settled**

- *Which version is the one.* `flow.lock` holds `version`, which is always the `version` of `src/package.json`: from the registry, from a tarball and from `--source` alike. Only `source_commit` differs, and it reads `unknown` for a tarball. The package says 0.1.85 today and an installed host may already say so. Without a move, every stamp would read 0.1.85 and be old. So the package has to move, and it moves in this row, since rows that land after it only add to the same unreleased version. The release step that patches the number later gives 0.1.87, which compares as newer, so the constant never has to follow it. A dev build is numbered from the last one on npm and not from this file, as `0.1.<n>-dev.<m>`. So `installedVersion` gives the first three numbers, and `RULES_FROM` where those are lower though the lock holds the moment of `flow`. This holds only when all twelve rows reach main in one merge. If they land in parts, a host could plan under the first part and meet the rest halfway, so `RULES_FROM` then moves to the version of the last part.
- *Who writes the stamp.* The handoff says the planner. Its text is at its ceiling with zero words free, and it must already run `state-transition.cjs check --intent <id>` to exit 0. So the check refuses and prints the exact line, and the planner adds it: `intent <id> has no flow: add "flow: 0.1.86" under its created line`. No word of the planner's text changes. The check writes nothing itself, because it is a reader today.
- *Which entry is refused.* Only one with status `pending`, no `flow`, and a `created` at or after the lock's moment for `flow`. Earlier or already claimed reads `old` and passes. This is the shape `capturedBeforeCriterionRule` has for the triage letter, but for an entry without a readable `created`: that rule holds it, and here it reads `old`, since nothing says it is new. A `created` that is a bare date counts from its midnight, as it does there, so an intent of the install day without a time reads `old`.
- *A missing lock, or one without that moment.* The check refuses nothing, prints `rules: old, since flow.lock records no flow cutover: reinstall the flow`, and the intent reads `old`. The triage rule refuses in that case, and this one does not, since there is no version to print.
- *An intent planned on a branch and landed in a host installed meanwhile.* Claimed, or created before the install: old, for good. Still pending and created after the install: the check asks for the line while the plan can still be repaired.
- *A `flow` that does not read as three numbers* is refused, and so is one below `RULES_FROM` on a pending entry created since the cutover, which would buy the old rules. One that differs from the installed version passes and is never rewritten, since a host may install again while an intent waits.
- *The other writers.* `claim`, `unclaim`, `block-intent`, `unblock-intent`, `reviewItem`, `defer`, `rewire-item`, `complete`, `close` and `archive` edit single lines or move the whole block, so each carries the field already. A test proves it for each one.

**Contract.** `rulesOf(intent)` gives `'old'` or the version as text, `'old'` for a missing, malformed or lower version, compared as three numbers. `isNew(entry)` takes an intent or an item of `readLedger` and is false when `rules` is absent. Parsers that see no intent take `options.rules`, default `'old'`.

**A host sees** the two `rules:` lines and one refusal with the line to add. No config key. An old intent sees only `rules: old`.

**Turns red:** the cases that compare the whole output in `run-frontier-defer`, `run-frontier-writes`, `run-select-defer` and `run-select-holds`, seven in all, tried with both lines on a copy of the flow. Right, since the handoff asks for the line. `flow-lock-rules.test.ts` names no exact set of rules and stays green, and gets a case for `flow`.

### 0gt

**Where it goes in**

- New leaf `S/run-closed-form.cjs`, the one reader of `input:` and `## Closed form`. Plan lint, the round check, the review files, the scans and the breaker all ask it. Exports: `FIELDS = ['Input', 'Allowed', 'Else', 'Lost', 'Harm', 'Finding', 'Proof']`, `INPUTS = ['own', 'person', 'program', 'events']`, `readForm(text)`, `formOf(tree, intentId, itemId)`, `formAt(tree, rev, intentId, itemId)`.
- New `S/run-plan-lint-form.cjs`, exports `formFindings(tree, intent, item, text)` and, from row 0gx, `storyFindings(brief)`. `lintPlan` in `S/run-plan-lint.cjs` (450) calls it in one line, for a new intent and an item no builder took yet. Today a brief without one `SC-<n>` ends the lint at once (`form: 'old'`, exit 0, tried on a toy repository), so a new intent would pass this row and row 0gx unread. For a new intent that return becomes `FINDING brief: no success criterion is numbered SC-<n>`.
- `templates/work-item.md.hbs`: `input:` under `complexity:`, and `## Closed form` right after `## Acceptance Criteria`, printed only when it is given. Each field is a `### <Field>` heading. Entries are bullets `- <name>: <text>`.
- `agents/planner/agent.md` and `commands/inferno-planner.md`: one paragraph, below.

**Contract.** `readForm` takes the whole spec text and gives `{ input, judges, present, fields, entries, missing, complete }`:

- `input`: a list, from a scalar or a list in the front matter. Empty when absent. `judges`: true when `input` holds anything but `own`.
- `fields`: text per field name. `missing`: the names of fields that are absent or empty. `complete`: `present` and nothing missing.
- `entries`: `{ Input, Allowed, Else }`, each a list of `{ name, text }`. For `events`, `Allowed` may be a table, and then each row is an entry whose name is `<state> + <event>`.

Printed findings: `FINDING <item>: input is missing: one or more of own, person, program, events` and `FINDING <item>: ## Closed form has no <Field>, which an input of <value> owes`. A value outside the four, and `own` beside another value, are findings too.

**Collisions, settled**

- *The nine ordered sections.* `sectionFindings` checks the order of `ITEM_SECTIONS` and ignores a heading it does not know, so the new one needs no place in that list. It stays out, since an item on `own` has none.
- *"Each line of Allowed has a criterion of its own."* It stays a text and is read by the cross-check. A count would be met by any other criterion, and a match on words would refuse good plans.
- *`frontier` runs the same lint.* An item a builder took is skipped there, so a plan that runs is not refused later.

**Words.** Planner: 3,165 now, ceiling 3,165. The handoff's paragraph has about 160 words. Plan lint names the fields, so 70 are enough:

> **A promise without an end gets a closed form.** `input:` in an item's front matter says who wrote the text, or the order of events, its code judges: `own`, or `person`, `program`, `events`; text it only stores or shows is `own`. Any other value owes `## Closed form`, whose fields plan lint names. Each line of Allowed, and Else, has its own criterion, and no other sentence promises more.

What gives way, 40 words, none of them pinned by a test: "; one a person would judge by looking is a case for the tester" (said again under acceptance criteria), "The Description says what changes and why, Technical Notes the settled decisions, one line each, and neither what the code does." (both template comments say it), and "Paths and facts, no narration." The ceiling rises by 30 to **3,195**, in `text-budget.test.ts` and in `evals/fixtures/acme-shop/scripts/flow-text-budget.py` in one commit.

**The eighth field, `Out`,** came into the handoff after the seven were built, and goes in as a commit of its own.

- `FIELDS` gets `Out` behind `Input`, and `entries` gets `Out`. Under `### Out` stand the bullets `- <place>: <the file that writes it>`, and below them the table of ways in against places: the first column `Input`, then one column per place, one row per way in, each cell the name of an entry of `Allowed` or `Else`. `readForm` gives it as `cells`, a list of `{ input, out, outcome }`.
- Plan lint adds: a way in without a row, a place without a column, an empty cell, and, unless the input holds `events`, whose `Allowed` is a table of its own, a cell that names no entry of `Allowed` or `Else`. Each names the pair: `## Closed form has no outcome for <input> against <place>`. A count is enough here, since a planner that fills each cell has looked at each way out, which is what the miss behind this field lacked.
- *"It stands red before the first builder starts."* The test is the item's first, and the builder writes it and sees it red before any code. No one before the builder writes code, and a red test on the branch would stop every gate and every landing beside it. So the template's comment under `Proof` says: the item's first test, which walks that table end to end and is seen red before any other line.
- *With row 0gu.* A new name under `Out` is a new output, so `widened` holds it as it holds `Input` and `Else`. A way out the plan missed is an item of its own, as that row says of every new output.
- *With row 0h0.* `open_promise` takes in a place the code writes such a text to that `Out` does not name.
- *The ways in, from `edc98035`.* `Input` also names every stored column such a text can stand in, from the schema, so that a row an earlier version wrote is a way in. No script reads a host's schema, so this is the planner's sentence, the template's comment under `Input`, the words "and in every stored column `Input` names" in the one under `Proof`, and `open_promise` of row 0h0. Plan lint adds nothing for it.
- *Words.* Two sentences in the planner's paragraph. "Out names every place that text can end up, also where code outside the item writes it." is 17. "Input names the doors into the app and every stored column such a text can stand in, from the schema." is 20. Every ceiling behind them rises by what they come to, and the one on record is what the text then counts.

**A host sees** two new findings on new plans. No config key. An old intent sees nothing.

**Turns red:** none beside the ceiling, which moves in the same commit.

### 0gu

**Where it goes in**

- New `S/run-dispatch-form.cjs`, exports `widened(tree, intentId, itemId)`, which gives `null` or the sentence of the refusal. `refuseRound` in `S/run-dispatch-round.cjs` (111) asks it last, for a new intent.
- `kindLines` in `S/run-scan-plan.cjs` (235) takes the intent's rules and prints two more lines for a new one. Row 0h0 keeps them.
- Planner text: the clause "and is an item of its own wherever the rest can be finished without it" (14 words) in the paragraph of row 0gt. The ceiling sentence becomes: "**A ceiling file is split by a small item of its own, planned before the first item that adds to it** and named in its `depends_on`, with the new module paths in the split's `ownership.editable`." That is 15 more. "Size both ways" gets "The merge of adjacent steps never folds that split item into the next one.", 14 words, and the ceiling sentence moves up to stand before it, since "that split item" means nothing to who has not read it. Ceiling **3,238**.
- "File size cap" in `agents/builder/agent.md`, `agents/builder-cheap/agent.md`, `agents/builder-escalate/agent.md` and their three twins `commands/inferno-builder*.md`.

**Collisions, settled**

- *Where the form at the first review is read.* From git, not from the ledger: the first commit of `reviews/<item>.yaml` at which the spec holds a complete form. So a form no reader saw holds nobody, also where a decision came in over two commits. A fold and a rebase keep that commit in the branch's history under whatever id, and a stored sha would be lost by a rebase. An archived item is never dispatched, so it is never asked. Starting at the first complete form is needed because row 0gw lets an item get its form after a review, and that is no widening.
- *What widens.* A new name under `Input`, a new name under `Else` (an output field), or a new value of `input:`. Anything else passes: an `Allowed` entry that goes, or one that comes, since row 0gw has the decision committed there, and an `Else` made stricter. A name that is only reworded reads as new, so the refusal says to keep the old name.
- *Open and closed parts in one item, and a file at the ceiling.* Both are the cross-check's, not plan lint's. No config key and no script of the flow knows a host's line cap: the builder text says "when the project enforces a per-file line cap", and that check is the host's own. So the brief of the cross-check prints, under `gap`: `also an item whose input is not only own that holds a part which does not need that input: name the split`, and `also an item that adds to a file at the host's line cap with no split item before it, or that splits it and adds to it in one: read the cap from the host's rule files or its check`.
- *The serial chain whose split stays an item of its own.* The merge is the planner's act and leaves no trace a script could read, so the red test asks two places: `inferno-flow.test.ts` that both planner files say the sentence under "Size both ways", and `S/run-scan-plan.test.cjs` that the brief prints the clause "or that splits it and adds to it in one", which is how a merged chain looks. Plan lint is not asked, as it knows no cap. Nothing later merges the two: `batch` of `frontier` takes ready items alone, and the second waits for the first.
- *The builders' "File size cap".* It changes, since an item that touches a file at the ceiling splits it today also when it adds nothing, and for that one no split is planned. One text serves both kinds of intent, so it turns on what only a new item has: "over the cap OR at the ceiling gets split" becomes "over the cap, or at the ceiling while the spec has no `input:`, gets split". That is 6 more, and "to squeeze back under the number" becomes "to fit", 4 less. So the six texts stand at 2,312 to 2,350 words under 2,353. A file the plan missed still gets split once the item takes it over the cap. No test pins either phrase.
- *The orchestrator's line for a correction.* It is the refusal's own text. The orchestrator has 3 words free under 3,385.

**Contract.** Code `FORM_WIDER`. Text: `refusing a builder for <id>: its closed form got wider since its first review: <new names>. A new input or output is an item of its own: append it, and take it out of this form`. `--why` does not open it.

**A host sees** one refusal and two lines in a brief. An old intent sees nothing. **Turns red:** none.

### 0gv

**Where it goes in**

- New leaf `S/run-review-ground.cjs`. Exports: `GROUNDS = ['check', 'form', 'plan', 'maker', 'program', 'outsider', 'world', 'secret']`, `WHERES = ['name', 'release', 'address', 'new-place']`, `HARMS = ['high', 'low']`, `GROUND_KEYS = ['ground', 'where']`, `groundProblem(finding, { lens, form, planFile })`, `lightSecret(finding)`, `groundLines({ lens, form })`.
- New `S/run-review-notes.cjs`. Exports: `NOTE_KEYS`, `takeNotes(tree, intentId, itemId, rels)`, `keepNotes(...)`, `openNotes(tree, intentId)`, `answerNotes(tree, intentId, doc)`.
- `S/run-review-file.cjs` (457): `verdictParts` accepts `GROUND_KEYS` as optional keys beside `repeat`, and calls `groundProblem` when `options.rules` is new and the file is being recorded. `weightOf(review, rules)` counts a `lightSecret` as minor for a new intent alone, `old` being the default, since an old file may carry `ground` too. `fixWeight` in `S/state-review.cjs` calls it as well, and reads the rules from the `flow` of the entry it holds.
- `S/run-review-quality.cjs` (374): the same through `parseQualityReview`. `S/run-intent-review-file.cjs` (148): the same, and `notes:` joins `INTENT_KEYS` as an answer list, built like `scannerOf`.
- `S/run-review-aside.cjs` (234): `deferredOf` accepts `GROUND_KEYS`, since `state-defer-finding.cjs` (126) copies the whole finding.
- `lensDispatch` and `run-intent-review.cjs` (326) print `groundLines` for a new intent.
- `S/run-config-gates.cjs` (356): `review.follow_ups`.

**The rules, as the script asks them**

- A `blocker` or `major` without `ground`, or with another value: refused. A `minor` may carry one and needs none, but for `secret` and the three kinds of the next line.
- `form` needs a closed form that is complete. `plan` needs an item without one, and its `file` is the item's spec or the brief. In an intent review both are judged by the form of the finding's `owner` item. Quality findings of `correctness`, `errors` or `security` carry a ground other than `check` at every severity: one without a source is a note.
- `secret` is never `minor`, and needs `where`. The handoff says "never below high": the flow's words are blocker, major and minor, so `high` reads as major.
- A survivor the runner writes (it carries `mutant`) needs no ground.
- What has no ground and is only a test, a document or a comment is a `minor`. All-minor reviews count no miss today and settle after one correction, so `weightOf` needs no new case for them. A delta takes no new `minor` (`deltaProblem`), so there it is a note with `harm: low`.
- A secret at `name` or `release` weighs minor whatever its severity, and a `repeat` on it counts for nothing. So the warm builder corrects it, `verify-item` runs, and the item settles with no new reading. The intent review gets it under the `settled` line it prints today.
- A secret at `new-place` is refused under `findings`, because a finding sends the item back. It goes under `notes` with `harm: high`.

**Notes.** A lens file of a new intent may hold `notes:`, each with `file`, `line`, `evidence`, `harm` and, for a secret, `where`. The record moves them into `.specs-inferno/intents/<intent>/notes/<item>.yaml`, one file per item, appended, committed with the record, each with an id `<item>:N<n>`. They cannot stay in the lens file, since a delta review writes that file anew, and not in one file per intent, since two records may run at once. `found/<item>.yaml` is the same pattern today.

The intent review prints `  note <id> <harm> <file>:<line>: <evidence>` for each open one, and its file answers each under `notes:` with `id`, `answer` and `reason`. An open one is refused as an unanswered scan line is. `answer` is `struck` or `follow-up`. A note with `where: new-place` may not be `follow-up`: its `reason` names the id of the item that was appended for it, and the parser checks that the ledger holds that id. So the intent cannot end before the item exists. A note may also come in after the intent review, with the delta of a late fix. Then `intentReviewState` in `S/run-intent-owed.cjs` names it, as `fixed` and not as owed alone: else `gate` asks for a review that `review` calls clean, and the two wait on each other.

**Collision with "NEVER park work".** The orchestrator's text forbids a follow-up line in a ledger or a report, and no config key names a follow-up file today. So `review.follow_ups` is new: a path inside the tree, default none. It is asked for `harm: low` alone. Without it such a note can only be `struck`, which keeps today's rule for every host that did not choose otherwise. With it the record appends one line to that file. It does so before it takes its tree hash and in its one commit, since the file lies outside the ledger and would else void the review that wrote it. A note with `harm: high` is built in this run, so it parks nothing and needs no key. The record of its item prints `DIRECT <id>: <evidence>, built in this run before the intent review`, and its `follow-up` holds only when `reason` names a commit of this branch since the note that changes a file outside the ledger.

**Every reader of a finding, checked**

- `SAME_ITEM` and `SAME_QUALITY` leave `ground` out. A delta that names another ground for the same finding is still the same finding.
- `mergeReviews` keeps the finding with the higher severity and so its ground. Of two at one severity the contract lens's stays.
- The ladder, the oracle route, settle and late read the weight alone. `run-review-explain.cjs` (235) keys its text by finding, not by ground. `evals/review-loop/stats.cjs` (141) reads severities through `weightOf` and prints the same for old files.

**Words.** Both reviewers' texts have no ceiling (2,560 and 1,662). The table is printed, so each gets one sentence: "When the dispatch prints `ground` lines, they bind every finding: what each `blocker` and `major` carries, and what goes under `notes` instead." The yaml blocks stay as they are, which keeps the pins on `FINDING_KEYS` green. Oracle (2,200, no ceiling): its last sentence on the set **stays**, since an old item still needs it and a test pins it. After it comes: "An item with a `## Closed form`, or an ask that names one, binds both: list in your decision what may come out, each entry with its source, for that section. A case that breaks the form is a finding, and a case that ends as its fixed outcome is none."

**A host sees** `ground` lines in a dispatch, `notes/` files and one optional key. An old intent sees nothing, and a file of it that carries `ground` is accepted. `notes:` in it is refused as an unknown key, as today. **Turns red:** none.

### 0gw

**Where it goes in**

- New `S/run-review-decided.cjs`, exports `decisionOwed(tree, intentId, item)`, which gives `null` or the reason.
- `refuseRound` in `S/run-dispatch-round.cjs` (111). `nextLine` and `nextStep` in `S/run-review-ladder.cjs` (211). `dispatchOracle` in `S/run-oracle-route.cjs` (134).

**What counts as decided.** The record is the last commit that wrote `reviews/<item>.yaml`. Since then a commit whose files all lie in the ledger changed the item's spec, and the spec now shows:

- for an `input` that is not only `own`: a complete form whose `Allowed`, `Else` or `Proof` differs from the one at the record, spaces aside. `Proof` counts since the form may be right and the code wrong, and then only the case is new;
- for `own`: a changed criterion or a new row of Edge Cases;
- for a finding of ground `plan`: a complete form, or the line the finding names, as it read at the review's commit, gone from its file. That file may be the brief, whose change then counts as the item's.

It is owed when the weight is `repeat`, or when a finding of the review on record has ground `plan`.

**The order in `refuseRound`, for a new intent.** One refusal at a time, the first that holds:

| | Asked | Code | `--why` opens it |
| --- | --- | --- | --- |
| 1 | a printed review nobody recorded | `REVIEW_UNRECORDED` | yes |
| 2 | miss 4 or later without its cause (row 0gs) | `CAUSE` | no |
| 3 | the oracle not asked since the review | `LADDER` | yes |
| 4 | the decision not in the item | `UNDECIDED` | no |
| 5 | the form got wider (row 0gu) | `FORM_WIDER` | no |

First what is not counted yet, since the count decides the rest. Then the largest question, since its answer may rewrite the item. Then the ask, before the decision that only an ask can give. `no_builder` still returns at once. So the early return on `--why` moves: for an old intent it stays the first line, for a new one it skips 1 and 3 alone.

**Collisions, settled**

- *With `planAsked`.* A finding on a plan file already goes to the orchestrator today, with "commit that fix yourself, in one commit that changes no code". A finding of ground `plan` names the spec, so it takes that road, and row 0gw only adds the refusal.
- *With row 0gs.* From miss 4 on the cause file stands in for the decision, so 4 is not asked there, except for `fault: plan`, where the spec must have changed since the cause was committed.
- *The same ask.* An answer without an `Allowed` list goes back as a message, which the log does not count today. What has to change is the other road: `--new` for an item whose decision is owed, and which was asked about since the review on record, is refused with `this is the same ask: send the answer back to the same oracle as a message`. So no second ask is spent on it. The first ask of a later round still goes out with `--new`: refusal 3 waits for it, and `--again` may be spent.
- *The two sentences of point 5.* They stand in no file of the flow. They are a host's own text. Their meaning goes into `nextLine` for a new intent: `then commit what may come out into ## Closed form of <spec>, each entry with its source, in a commit that changes no code: no builder starts before it`. The orchestrator's text does not change.

**A host sees** one refusal and a longer oracle line. An old intent sees nothing. **Turns red:** none. The ladder's tests run on entries without `flow:`, so they read old and pin today's words.

### 0h4

**What happens today.** A finding names the spec, so the spec is a listed file, and `step` owes a delta once it changes. That stays: it is how the spec's findings close. But `attempted` (`S/run-review-answer.cjs:107`) asks `tried` about every listed file, so the commit of the spec reads as a try, and `reviewItem` adds a miss. The files nobody listed are already asked without the ledger.

**Where it goes in**

- `attempted`: for a new item `listed` loses every file `lib.inLedger` names. That is the spec, the brief and everything else under `.specs-inferno/`, the host's standards aside. `tried` itself stays: a minor fix on the spec still settles by it, and a builder accepted since still is a try.
- New `S/run-review-rounds.cjs`, exports `planReading(tree, context, listed)`, true when nothing tried the findings and the item's own commit changed its spec or the brief since the record, and `roundsOf(tree, intentId, itemId)`: every record of the item, newest first, as `{ commit, misses, weight, plan }`, read from the history of `reviews/<item>.yaml` and the ledger beside it. `plan` is true where the record before it holds the same `reviewed_at`, and the record that set it is false.
- `S/run-review.cjs`, `record`: passes `plan` beside `untried`. The head of the verdict gets `, plan reading, no miss`.
- `S/state-review.cjs`, `reviewItem`: with `plan` it keeps `reviewed_at`, as it keeps the count and the tier, but for the one case below.

**Collisions, settled**

- *With the ask of the oracle and with row 0gw.* After a repeat the oracle is asked, its decision goes into the spec alone, and a host that runs `review` then gets a plan reading. A record of its own time would undo both: no ask since that time, and no decision since that record. So the round stays the one that was answered. `reviewed_at` is kept, so the ask still counts, and `decisionOwed` compares for a repeat from `roundsOf(...)`'s newest record that is no plan reading. For a finding of ground `plan` it goes on reading from the last record, whatever that is, since that reading found it in the text as it stands.
- *Points 1 and 4 of the handoff.* "Its open findings stay open as they are" and "a finding that a plan reading leaves open on the same point is a repeat" are about two kinds. A finding on the code that the spec change did not answer was tried by nobody: its `repeat: true` weighs as it does today for `untried`. A finding on the spec or the brief was tried by that commit: with `repeat: true` it weighs `repeat`, and the record takes a new `reviewed_at`, so the oracle is asked about it anew.
- *Point 3.* `nextStep` sends a review whose findings all name the plan to the orchestrator already, below the oracle. Nothing to add but the test.
- *With row 0gs.* `causes/<item>.yaml` may hold entries with `round: plan` in `proof` beside the one per miss, and the ask lists the plan readings of `roundsOf` with their commits. They count for no miss.

**A host sees** `plan reading, no miss` on such a record. No config key. An old intent counts as today. **Turns red:** none. `state-review.test.cjs` pins `untried` without `plan`.

**Order.** After 0gv, whose files these are, and after 0gw, whose `decisionOwed` it corrects. The table puts it before 0gw so that no host runs 0gw without it, and both reach main in one merge.

### 0gs

**New intents only,** as the handoff now says at its end too. An old intent keeps the actor `user` and `--why`.

**Where it goes in**

- New `S/run-review-cause.cjs`, exports `FAULTS = ['plan', 'approach', 'reading', 'flow']`, `causePath(intentId, itemId)`, `readCause(tree, intentId, itemId)`, `causeProblem(doc)`, `causeAsk(tree, intent, item, config)`, `recordCause(options)`, `causeLines(tree, intentId)`, `STEPS = ['planner', 'plan-check', 'builder', 'contract-reviewer', 'quality-reviewer', 'breaker', 'ladder', 'oracle']`.
- `S/run.cjs`: one new command, `run.cjs cause --item <id> --tree <path>`, built in `S/run-call.cjs` and printed by the ask. It is the record of a cause, so there is one moment at which the line is logged and reported. It reads the file the oracle wrote, refuses it with `BAD_CAUSE` and the field named, appends the line to the log, commits file and log in one commit that holds nothing else, and prints the `CAUSE` line.
- `S/run-lib.cjs`: an item of a new intent with four or more misses gets `cause`, the parsed file when its `misses` equal the item's, else null. Nobody else pays for the read. A file that is wrong never throws there, since every call reads the ledger: `cause` is then null, `cause_problem` holds the text, and `refuseRound` and `nextLine` say it. `run-review-cause.cjs` loads `run-lib`, so `run-lib` loads it inside the function.
- `S/run-review-ladder.cjs`: `nextActor` gives `cause` in place of `user` for a new item, and `nextStep` treats it as it treats `user`. `S/run-frontier.cjs:309` and the head of `S/run-dispatch-round.cjs` follow. `S/run-oracle-route.cjs`: `dispatch-log --tier oracle --item <id> --cause`, logged with `cause=<misses>` and left out of the count of asks.
- `S/run-ship.cjs` (333) and `close-intent` in `S/state-cli.cjs` (312) print `causeLines` once the intent is closed: `cause <item>: <misses> misses, <fault>: <change>`, read from the log and of this intent alone. `ship` reads them before its teardown takes the tree, where it reads `asideLines`, and under `archive/intents/<id>/` for an archived intent.
- `S/run-review.cjs`, `step`: a cause may change no code, where every finding is struck or the criterion now says what the code does. Today the same `fix` is then printed for good. For a new item whose cause for this count was committed after the record, `step` owes the delta.

**A better place for the file.** The handoff puts `<item>.cause.yaml` beside the reviews. It goes to `.specs-inferno/intents/<intent>/causes/<item>.yaml`. `REVIEW_FILE` in `S/run-mutate-left.cjs` reads every `reviews/<x>.yaml` as the review of an item `<x>`, `run-review-warm.cjs` takes every file under `reviews/` for a lens file, and the history reader under `evals/review-loop/` counts it as a round. `found/` and `notes/` are folders of their own too.

**The log.** `.specs-inferno/causes.log` in the intent's tree, one line per cause, tab separated: date, intent, item, misses, fault, step of `missed_at`, change on one line. Appended and never rewritten. Two intents that each log a cause would meet as a conflict at the fold, since both write at the end. So the record also keeps the line `causes.log merge=union` in `.specs-inferno/.gitattributes`, which git and `run-fold.cjs` both follow already, and both lines stay. The same cause recorded twice (same intent, item and misses) logs nothing anew and prints its `CAUSE` line again.

**The report.** `CAUSE <intent> <item> misses <n> fault <fault> missed_at <step>`, and under it `  hand this line to the host's lead in this same turn: it goes to whoever owns the flow for this host`. The handoff wants that sentence in the orchestrator's text. That text has 3 words free and serves old intents too, so the printed line carries it, by the first rule above.

**Contract.** Keys `misses`, `fault`, `missed_at`, `proof`, `change`, whatever the fault. `missed_at` is a map of `step` (one of `STEPS`), `why` and `line`, the line of that step's text or script that let it through, each given. `step` may be `none`, and then `review` stands in place of `line`: the round whose review found a real fault that no step could have seen earlier. That round is the last one, and `proof` holds it too, else the file is refused as `missed_at` without its proof. `STEPS` does not hold `none`. The ask says that a cause is never made up to fill the field. And from the second cause on `was_wrong`, and with `reading` also `struck`, a list of `finding` and `reason` with at least one entry: `change` is a text, and no script could tell from it which findings go. `proof` is a list with one entry per round: `round`, `finding`, `commit`. A `finding` reads as its `FINDING` line prints it, `<label> <file>:<line>`. The ask names the spec, and each round's review and correction by commit, since every round writes over the review file. The oracle writes the file untracked at the `write` path of the ask. `refuseRound` refuses a wrong file with the field named, code `BAD_CAUSE`, and one that is not recorded with the `run.cjs cause` call that records it. The oracle may write this one file: its text says it never edits a tracked file, and this one is not tracked yet.

**What each reader says at miss 4**

| | Old intent | New, no cause | New, with the cause |
| --- | --- | --- | --- |
| `nextActor.actor` | `user` | `cause` | `escalate` |
| `nextActor.builder`, `builtBy` | `escalate` | `escalate` | `escalate` |
| `isBlocked` | true | true | false |
| `nextLine` | as today | `next cause <model> <agent>: <id> missed <n> reviews, so no builder takes it: ask where the fault lies, and not for a repair`, then the ask | by `fault`, below |
| `frontier` | as today | `blocked <id>: miss <n> waits for its cause, so no builder takes it until causes/<id>.yaml names it` | `ready`, as a correction |
| `select` | nothing | nothing | nothing |

By fault: `plan` sends the planner to rewrite the criterion and then a fresh escalate builder, and `widened` of row 0gu compares with the first review after that cause that reads a complete form, else `FORM_WIDER` would hold the rewrite. `approach` sends that builder with `change`. `reading` prints `struck <finding>: <reason>` for the next reviewer and sends the rest. `flow` sends the builder the way `change` names. A release reads `isBlocked`, so items that do not depend on it go on as today.

**Words.** Orchestrator: none. Its trigger already names "a `run.cjs` line that names the oracle", and this line does. Oracle: two sentences for the ask, no ceiling.

**A host sees** the ask, the folder, the log, the `CAUSE` line to pass on and a line per cause at the close. An old intent sees nothing. **Turns red:** none. The pins on "put it before the user" and "the ladder ended at miss" run on old entries.

### 0gx

**Where it goes in.** `templates/brief.md.hbs`: a comment under `## Goal`. `S/run-plan-lint-form.cjs`: `storyFindings`, for a new intent. Planner text: 25 words beside success criteria, "The Goal is a story of at most four plain sentences: who, what they do, what they then see, who suffers when it goes wrong.", and the handoff line `Story: <the brief's Goal>` under `Intent PLANNED`, 4 words. Ceiling **3,267**.

**Collisions, settled**

- *Counting sentences.* A sentence ends at `.`, `!` or `?` before a space or the end, outside code spans. "No file names" stays a comment in the template, since a product's name may look like a file.
- *The launcher reads the handoff block.* It finds `Intent PLANNED` by its first line and passes the block on, so a second line changes nothing there. The launcher's text has no ceiling.
- *No reviewer judges by it.* The template comment says so. No dispatch names the Goal.

**Contract.** Findings `FINDING brief: ## Goal is empty` and `FINDING brief: ## Goal has <n> sentences, at most 4`. **A host sees** the `Story:` line. An old intent sees nothing. **Turns red:** none. Codex's planner has no such line, and no test asks for one.

### 0gy

**What the code does today.** Less is wrong than the handoff says. `foreign` and `restOf` in `S/run-review-hash.cjs` (461) already leave a clean review standing over a fold that no hand touched, so **point 3 and the second red test are true today** (the 19 cases of `run-review-fold.test.cjs` are green on both). What is left: a file with one hand-resolved hunk owes `review_commit..HEAD` over every file of the item.

**Where it goes in**

- First, a move with no change in behaviour: `reviewerLines`, `realAppLine`, `itemProof` and `lensDispatch` go from `S/run-review.cjs` (500) to a new `S/run-review-dispatch.cjs`, and `run-review.cjs` exports them on. That frees about 90 lines for rows 0gv, 0h1 and 0h2.
- New `S/run-review-fold.cjs`, exports `handOnly(tree, context)`, which gives null or `[{ sha, files }]`, and `handLines(hunks)`. `run-review-hash.cjs` exports one function more, `leftSince(tree, context, from, files)`: each commit since `from` that `foreign` does not clear, as `{ commit, parents, files }`. `handOnly` gives the hunks when every such commit is one `handFolds` of `run-fold.cjs` (454) names, else null. It passes the base on, since without one `handFolds` takes any merge for a fold.
- `step` in `S/run-review.cjs` asks it once, where a **clean** review of a new intent does not hold any more.

**Settled**

- The review owed is a delta whose dispatch prints `  hand <sha> <file>: read only what git show --remerge-diff <sha> -- <file> shows; the rest stands as the clean review read it`. It stands in place of the `resolvedLines` that `lensDispatch` prints today, which tell the reader to read the fold as part of the change. Its `files` list stays the last review's, since the record binds that list, and a shorter one would leave files bound to nothing.
- No hash per hunk, against the handoff. Git already tells the hand's hunks from the merge's own, and a second hash would have to follow every later rule of the first.
- *`rerere`*: git's replay differs from a clean merge, so it counts as by hand, and it is read. *A rebase*: the commit the review read is gone, `lostCommit` owes the whole item, as today. *An octopus*: `foldOf` takes two parents only, so it reads as an ordinary commit and owes as today. *A fold amended after its resolution*: it is one merge commit, and `--remerge-diff` shows all of it. *Any other commit on top that touches the item*: an ordinary delta, as today.
- *A settled review* keeps today's road, since a correction nobody read again lies in its range.
- *The tests.* `carryCalls` in `S/run-fold-hand.cjs` (125) already sends such an item through a dispatch without a builder, its acceptance and `verify-item`, so its own checks run on the folded tree before the review. Nothing is added, and the host's tests that `run-test-*` select stay as they are.
- *`run-review-warm.cjs`* (128) is about who reads, not what. The delta still takes a fresh reviewer.

**A host sees** smaller deltas after a fold. An old intent is read as today. **Turns red:** none. If a test reads the source text of `run-review.cjs` for a moved line, it follows the line: `inferno-flow.test.ts` does so for the `proof` line.

### 0gz

**Where it goes in**

- New `S/run-scout.cjs`, exports `scoutPlan(options)` and `scoutCollect(options)`, and new `S/run-scout-parts.cjs`, exports `partsOf(tree, statement, config)` and `cutParts(parts, budget)`. In `S/run.cjs` (361): `scout-plan --statement <file>`, which makes an id and a folder of its own and prints the call `scout-plan --collect <id>`. Two launchers may plan in one checkout, and without the id one would collect the other's dossiers.
- New role: `agents/scout/agent.md` (name `inferno-scout-agent`) and `commands/inferno-scout.md` (name `specsmd-inferno-scout`), the same body, `claude-opus-5-5`, effort `high`, tools Read, Grep, Glob, Bash, Write. It carries the line `**Reads in one response.**` word for word.
- The launcher `claude/commands/inferno-planner.md` (1,283 words, no ceiling): a step before the planner's dispatch. It runs in the main thread, so it can run the script and send all scouts in one message.

**Contract.** Printed per scout: `dispatch specsmd-inferno-scout part <n> brief <file>`. A brief names the tree, the part's files with their line counts, the host rule files that fit them from `standards:`, the open intents and items that own or read a file of the part, the budget of calls, and the result path. Result: yaml with `part`, `files` (`file`, `line`, `fact`), `entry_points`, `reuse`, `rules`, `open_intents`. `--collect` refuses an entry of `files` or `reuse` without a line that exists, and prints `dossier <path>` per part, which the launcher gives the planner.

**Collisions, settled**

- *The dossier's place.* The handoff says the intent's folder. That folder has no name before the planner gives the intent its id. So dossiers lie in `scout/<id>/` under `stateDir(tree)` of `run-state-dir.cjs`, outside the tree, as the briefs of the scans do, and the planner copies what it keeps, by its rule on session scratch.
- *"A direct build needs no scouts."* The triage is the planner's, after the launcher. So the script always prints at least one scout, as the handoff's own test asks for 300 lines. One small reading is the price, and what it found goes into the `direct:` recipe. No scout goes out again for that recipe.
- *The code map.* `knowledge.index` stands in the config example already, and no script reads it. It is the key. Absent, the script greps the paths and names of the statement.
- *Old or new.* It runs before an intent exists, so it asks no rule. Every intent planned after the install is new.
- *Too large.* `--collect` prints `split: the dossiers hold <n> words, past <m>: plan this statement as more than one intent, one per <parts>`, and the launcher sends one planner per part.
- *Codex.* Its launcher is a text of its own and never calls the step. Its planner reads the code itself, as today.

**Words.** Planner: "You are a subagent and cannot spawn one, so research runs inline." becomes "You are a subagent and cannot spawn one: the dossiers your dispatch names come first, and what they leave open you research inline." 11 more. The sentence on a verified dossier stays. Ceiling **3,278**, the last rise.

**Every place a new role stands,** the same list for rows 0gz, 0h0 and 0h1. The installer needs no change: it installs each `commands/*.md` with a `name:` as an agent, and renders the pins from `roles:` by file name.

1. `agents/<role>/agent.md` and `commands/inferno-<role>.md`.
2. `src/__tests__/unit/inferno/inferno-flow.test.ts`: the name table, the table of pins, and a test that both bodies are the same. Its case "names one Opus model, in every pin and in every text" allows `claude-opus-5-6` alone, so for the owner's `claude-opus-5-5` it leaves out the lines that pin or name `scout` and `cross-check`, and holds those to 5.5. All other texts stay on one model.
3. `src/__tests__/unit/installer/role-pins.test.ts`: its list of role files, the default pins, and the list of roles with the short cache.
4. `src/__tests__/unit/inferno/host-pins.test.ts`: `READERS`, both files of the role.
5. `evals/install-eval.sh`: the loop over agent files, the loop over agents that are no command, and a `claude_pin` line.
6. `config.example.yaml`: a line under `roles:`. `commands/inferno-config.md` (1,666 words, no ceiling): the role where it lists roles. `README.md` of the flow: a row of its table.
7. `text-budget.test.ts` and its twin in the fixture: nothing, since they hold builders, planner and orchestrator alone.

8. Found while 0gz was built. A new step of `run.cjs`: `STEPS` in `printed-calls.test.ts`, with its usage text inside `required(...)`. A new builder in `run-call.cjs`: a row in the table of `run-printed-calls.test.cjs`. A config section that a role reads: the inherit list in `readConfig`. A file of the breaker that names its model needs nothing in the one-model case while that model is `claude-opus-5-6`. `commands/inferno-config.md` holds no list of roles, so it needs nothing.

No test forces a Codex twin: the Codex installer test loops over a literal list of actors, and the eval over literal names. Neither grows.

**Config keys:** `scout.lines`, the lines one scout gets, default 10000, 1000 to 40000. `scout.dossier_words`, default 12000, 2000 to 40000. `scoutPlan` checks both. **Turns red:** the one-model case of place 2 (tried with the pin), and nothing else.

### 0h0

**Where it goes in**

- New role `cross-check`, by the list under row 0gz: `claude-opus-5-5`, effort `xhigh`. Its text is the scanner's parts on plan time, the result file and the reads rule.
- `S/run-scan.cjs` (299): for `--plan` on a new intent the actor is `cross-check`, else `scanner`. `hostActor` maps it, and the agent and model stand on the printed dispatch line, so no text has to say which to send. `refuseUninstalled` then looks for the new file.
- `S/run-scan-slices.cjs` (126): `planItems` also gives `complexity`. `S/run-scan-plan.cjs` (235): new `claimsFor(items)`, from which the brief of a new intent takes its number. An old one keeps 12.
- `S/run-scan-file.cjs` (162): `PLAN_KINDS` gets `open_promise` and `overlap`. The text of `open_promise` names them all: no complete form where one is owed, a sentence with never, nothing or always over a text somebody else writes outside that section, a place the code writes such a text to that the form's `Out` does not name, and a stored column that can hold such a text that its `Input` does not name.
- New `S/run-scan-overlap.cjs`, exports `overlapsOf(tree, intentId)`, which gives `[{ file, item, other: { intent, item }, how }]` with `how` of `owns` or `reads`, and `overlapBrief(...)`. The `overlaps` of `run-plan-lint.cjs` compares items of one intent and stays as it is.

**Settled**

- *The budget.* `claims = 12 + 2 per medium + 6 per high` over the cut, at most 48. A cut of lows keeps 12, three highs get 30. The 6 calls for reuse stay, since they follow the number of things created and not the grade. The fix round keeps its 12.
- *The scanner's text* keeps its part on the cross-check. An old intent and a Codex host still send the scanner there, and `inferno-flow.test.ts` pins its questions.
- *`scan.model`* names the model of the scans over a diff. It does not move the new role: that is `roles.cross-check` alone. Otherwise a host that set it would pull the plan check back onto one model with the planner.
- *The two lines of row 0gu* move from `gap` to `open_promise` here.
- *The kinds* are printed in the brief of a new intent only and read in any result file.
- *The extra reader* goes out in the first round only, as `cross-check-overlap`. Its entry lists under `items` the ids of this intent alone, and the brief names the others: `planChange` in `S/run-scan.cjs` holds that list against the plan, so a foreign id would read as an item dropped and the collect would be refused for good. The fix rounds check its findings like the others. Open means neither completed nor archived.
- *The slice check* before an item's build stays with the scanner.

**A host sees** another agent name on the plan check, and one reader more when two open intents share a file. Config: `roles.cross-check` alone. An old intent sees the scanner, as today. **Turns red:** the one-model case, as in row 0gz. Nothing else when `CALLS.claims` stays the base of 12.

### 0h1

**Where it goes in**

- New role `breaker`, by the list under row 0gz: `claude-opus-5-6`, effort `high`, as the quality lens. The handoff names no model, and this is the pin of the role it stands beside. Tools Read, Grep, Glob, Bash, Write.
- New `S/run-review-breaker.cjs`, exports `BREAKER_KEYS = ['item', 'verdict', 'attacks', 'findings']`, `BREAKER_FINDING_KEYS = ['id', 'target', 'severity', 'ground', 'file', 'line', 'test', 'shown', 'fix']`, `breakerPath(intentId, itemId)`, `parseBreaker(tree, rel, itemId, options)`, `targetsOf(spec, form)`, `breakerBody(...)`.
- `S/run-review-quality.cjs` (374): `LENSES` becomes `['contract', 'quality', 'breaker']`. `lensesOwed` adds it, and `readItemReview` merges it. `S/run-review.cjs`: a third file in `owed` and `record`. `S/run-call.cjs` (336): `itemRecordCall` takes `true` or the list of lenses as its fourth argument, and prints `--breaker <agent-id>`.
- `S/run-mutate-left.cjs`: `REVIEW_FILE` also takes `reviews/breaker/`. `refuseWarmItem` in `S/run-review-warm.cjs` (128) tells the lens by the path, where today every file but the quality one reads as the contract's.
- *Every other place that knows two lenses:* `lensesWaiting` (`fileOf`) would never wait for a missing breaker file, and `rangeLines` in `S/run-review-span.cjs` would write its note over the contract's. `printsOf` and `heldRanges` in `S/run-review-read.cjs` would hold the file to the quality reader's print and refuse it for its `standards`, and `givenBy` in `S/run-answer-read.cjs` has the same test. `recordedCopies` in `S/run-review-copy.cjs` would leave its copy behind. `placeOf` in `S/run-review-explain.cjs` has a pattern for `reviews/(quality/)?`.
- *The flag.* `--breaker` goes wherever `quality_reviewer` is read today: `S/run.cjs`, `CARRIED` and the refusals in `S/run-review-job.cjs`, `ONE_ITEM` in `S/run-review-items.cjs` and `S/run-green.cjs`. Left out of `CARRIED`, a detached record runs without it. `recordStartCall` and each caller of `itemRecordCall` pass the lenses and no longer a boolean.

**Settled**

- *When.* A new intent, no review on record, and the quality lens owed too. An item of documents alone has nothing to run, and gets neither.
- *Its file* is `reviews/breaker/<item>.yaml`. A later round writes no new one, so its findings would keep the item on `fix` for good. They count only while the file's `commit` is the commit of the contract file. The delta after it prints for the contract reader `  breaker <file>: each of its tests stands in the item and passes, else that is a finding`, and under it the ids whose test text the script does not find in the item's files, spaces aside. Without that line nobody sees a test the builder left out, since a delta reader gets its own last file alone. A formatter may change a test, so the script names and the reader judges.
- *Targets.* `criterion <n>`, `edge <n>`, or `input <name>` for a name under `Input`. Another target is refused, which is how an input outside the form is refused. Grounds: `check`, `form`, `secret`, `maker`, `program`, `outsider`. `groundProblem` of row 0gv judges them. `world` and `plan` are the reviewers'.
- *Budget.* Attacks per target by grade: 3 low, 5 medium, 8 high. `attacks` lists each target with its count, and a target without an entry is refused. An entry below its budget is refused without `tried`, the forms of attack it ran out of, or a count of 1 would pass.
- *The test text* stands in the file, since the copy the breaker worked in is removed at the record. The correction prints `TEST <id> <target>: <file>` and the builder takes it in as it stands.
- *With the mutants.* Its tests are no mutants and the record does not run them. `verify-item` does, once the builder took them in.
- *With `--items`.* That call prints deltas alone, and no delta has a breaker.
- *Codex.* `ROLES.codex` has no breaker, so `hostActor` gives no agent and the lens is not owed.

**Words.** Orchestrator: none, since "send its dispatches" holds for three. **A host sees** a third dispatch at a first review. Config: `roles.breaker` alone. An old intent sees two. **Turns red:** none, if the calls for two lenses keep their text.

### 0h2

**Where it goes in**

- New `S/run-review-parts.cjs`, exports `readersFor(tree, context, span)`, `cutFiles(tree, files, count)`, `partPath(tree, itemId, lens, n)`, `joinParts(tree, context, lens)`.
- `owed` in `S/run-review.cjs` prints one dispatch per part. `review` calls `joinParts` before it asks whether a file is pending. `S/run-config-gates.cjs`: the key. `S/run-review-warm.cjs` (128): each id of a list is checked, in `roundsOf` too.

**Settled**

- *The measure.* Changed lines of the item's diff plus a tenth of the spec's words, divided by `review.reader_lines`, rounded up, at most 4 readers. Where `handOnly` of row 0gy gave hunks, their lines count and not the span's, or a large fold with one resolved hunk would get four. From 200 to 10000. The default is counted and not guessed. The handoff wants one reader well below 150,000 tokens and most items on one reader, and its own evidence says both can not hold in full: 820 of 1,019 contract runs passed 150,000 with one reader, at a mean of 192,000. So the limit is the smallest one at which more than half of the items still keep one reader per lens, counted by the builder over the items on record of a checkout that holds many. The count, and the share with two readers and more, stand in the changelog line and beside the key in the config example, so a host knows what it turns.
- *The cut.* Files that import each other inside the diff stay together, as the chains of a plan do in `run-scan-slices.cjs`. A group larger than the limit goes to one reader whole.
- *Where a part is written.* Not in the tree: under `stateDir(tree)`, as `<item>-<lens>-<n>.yaml`. A part under `reviews/` would read as the review of another item, and it would make the tree dirty for the checks that run beside the review. `joinParts` writes the one lens file, and from there on every reader of today sees what it sees now.
- *A part missing.* Exit 3, `waiting on part <n> of <m> of the <lens> lens of <id>`, and nothing is joined.
- *A part of an earlier round, or one that is refused.* `owed` removes the parts before it prints, and the record once it stands. Each call until then reads every part with its lens's own parser and joins anew, so a refusal names the part and its reader, and not the joined file.
- *The join.* `files` is the union. A finding on a file and line another part gives too is kept once, with the higher severity. Ids are numbered again. `clean` only when each part is clean. Notes are joined.
- *Mutants.* The contract dispatch of a part prints `criteria <n>, <n>`: each criterion goes to the part that holds its test file, else the first part. So each gets one mutant, and the check on a first review runs over the joined file.
- *Reviewer ids.* `--reviewer <id>,<id>`, in the order of the parts, stored as given. `AGENT_ID` in `S/run-review-file.cjs` has no comma (`a1,b2` is refused today, tried), so `reviewerId` and `recordedReviewer` split on it and hold each id.
- *With the others.* The breaker is not split: its targets bound it. A delta is measured again, so a small fix and a hand-resolved hunk get one reader. In `--items`, an item whose delta needs two readers is sent back to its own call.

**A host sees** more dispatches on a large item. An old intent keeps one reader per lens. **Turns red:** none.

### 0h5

**What happens today.** `dispatch-log` prints `standards` for a correction too, by the items' editable paths. What it leaves out is every file outside those. `accept` stores paths alone (`filesModified`, `carried`, `reported`), so nothing of a hand-back can name a hit that stays. A red command of integrate or the gate is on record in `gate-verdict.json` of the branch (`run-gate-rerun.cjs`), with its log and the hash of the inputs it was red on, and the next green run of that command takes it out.

**Where it goes in**

- New leaf `S/run-sweep.cjs`: what a pattern may be, the `git grep` of it, and which lines of the ledger count as hits.
- New leaf `S/run-sweep-item.cjs`: the sweeps that hold for an item, the lines they still hit, what the closed list and the hand-backs answer of them, and where a sweep ends.
- New `S/run-correction.cjs`: the rule files of a correction, the lines under a dispatch, what `--stays` says, the refusal before a review, and the closed-list test.
- New `S/run-red-range.cjs`: the reds on a printed range, the lines that stop its readers, what a dispatch lets go of, and what becomes of a file a stopped reader wrote.
- Hooks of one line: `dispatchLog` and `acceptDispatch` (`S/run-intents.cjs`), `started` and `frozen` (`S/run-dispatch.cjs`), `refuseRound`, `nextStep` (its last line), the two red returns in `S/run-integrate.cjs`, `settle` in `S/run-gate-rerun.cjs`, `greenNow`, `owed`, `settle`, `record` and the start of `review` in `S/run-review.cjs`, `lensDispatch`, `notDelta`, `onCorrection` and the first review of `itemMutants` (`S/run-review-mutants.cjs`), `ownEntries` (`S/run-review-join.cjs`), `proposalsOf` (`S/run-review-file.cjs`), plan lint.
- `templates/work-item.md.hbs` gets `sweep:` in the front matter with its comment. No role text and no ceiling changes: every rule reaches its reader as a printed line.

**Collisions, settled**

- *Where a sweep is kept.* In the spec as `sweep: <pattern>`, or for a correction as `dispatch-log --sweep <pattern>`, which its signed record keeps. The spec's always holds. Of the dispatches the newest that names one holds, so a wrong one is replaced by the next and a later correction without one drops nothing.
- *What a pattern is.* The stem of the word, run by the script itself as `git grep -n -i` with a basic expression, never through a shell. Refused, with the words "take the stem": a pattern with a space in it, in whatever form an expression writes one, since that is a sentence, and one that no line ever matched, neither at HEAD, nor where the last review or a dispatch of the item stood, nor at the fork of the intent, since a sibling may take a word out first. Several stems go with `\|` between them. Plan lint asks the first of a spec.
- *What counts as a hit.* Every line of a tracked text file at the commit the range ends at, the plan of a live intent included. Three things can never come clean and are left out: the line that holds a sweep itself; what quotes a fault as it was, which a runner or a reader wrote and nobody rewrites (`state.yaml`, `causes.log`, the halt notes, and of an intent its reviews, causes, notes, explained findings (`found/`), evidence and every `.yaml` beside its brief); and the intents that are closed, archived or not.
- *What the closed list answers.* A sentence that stands under `## Closed list` of the item's own spec, as `- "<sentence>": <why>`, and whole, in quotes, in a test file of the item needs no name in those two files. The app's own line with it is a hit and is named, so both readers judge why it stays. What else either line says, the reason included, is a hit too.
- *Who takes a hit.* One in the code goes to the warm builder. One in a brief, a decision or a spec goes to the orchestrator, in a commit that changes no code, since no builder edits the plan. The refusal says which is which.
- *Where a hit that stays is named.* By its file: `accept-dispatch --stays '{"<file>":{"lines":<count>,"why":"<why they stay>"}}'`, kept in the record. The count is that of the lines that are hits by the rules above, and the accept refuses one the file does not have, with the one it has. It holds while it is the count at the commit the range ends at: one line more, or fewer, and the file is named by nobody, and the refusal says the count now and the one that was named. Which lines they are the count does not say, so a line that moves or reads otherwise stays named, and both readers judge: each gets the file, the count, the command and the reason as a `stays` line. The newest accept that names a file holds for it. An accepted dispatch takes it afterwards too, with the same paths. One hand-back covers a chain, so a file is counted once for all its items.
- *Where a sweep ends.* Past 50 lines. They are counted at the commit the range ends at, by the rules above, over all stems of the item together that no closed-list test and no named check answers yet. 50 lines are a sweep. At 51 no file is named: `dispatch-log` prints that the closed-list test is owed, and `review` refuses the item while its spec has no `## Closed list` or no test file of the item holds the stem. That is what a script can see of such a test, in a first build too, where every builder adds test files. Whether it is one is the contract lens's to prove, by the mutant below. Where other checks hold every such text, or what the test leaves out, a hand-back says so under `test`, as below.
- *An item that crosses the end.* The dispatch keeps the stems it said this of (`ended`), and so does the accept of a word under `test`. So one that starts at 51 and comes back with the test and 50 lines or fewer is not asked for its files as well, and no later correction is asked again. One that comes back with 50 or fewer and no test has swept them, and names what stays: a rename of eighty places that leaves none owes nothing. A count that was named before the sweep passed its end is kept, and holds again when the lines are back at it. A stem that a later correction adds is a sweep of its own.
- *When it is asked.* Before the proof, so no verify-item runs for a correction that is not done, and also before a minor-only fix settles, where no reader would see what it missed. Exit 3, as for a proof that is owed.
- *How a script knows a second miss on the same words.* The review on record holds a finding with `repeat: true` on a file outside the plan, and a sweep held the round it read: the spec's at that commit, or that of a dispatch which began before it. A finding that the cause on record strikes (row 0gs) asks for nothing. The script cannot tell a repeat about something else, so that one is answered in the same place as the checks below.
- *The closed-list test.* The ladder's line asks for it, behind the dispatch and the next actor, and says what it is: it takes every sentence that holds the stem, with a stem per language, out of every text that leaves the app and that no golden file and no other check holds, and is red unless that whole sentence stands on the list in the spec, under `## Closed list`, with its reason. A list of allowed forms or of parts of a sentence is none, and no more is a search for forbidden forms. The spec names the checks that hold the rest. The correction is refused before its readers while no commit since that record added a test file (`isTestFile`) among the item's own. Where the finding that came back names a test file, as where the test itself let the claim through, a change of that file answers it too. It is asked at the review and not at the accept, since a round may take more than one dispatch.
- *The end of the test.* Where golden files or other checks hold every such text, the hand-back names them under `--stays` with `{"test": "<them>"}`, beside the files that stay: the correction goes out without a test and without a mutant, and both readers judge what it names. That is the one way round the test, and only a dispatch that began since that review answers it, so the refusal prints an accept for no other. For a sweep past its end any dispatch of the item answers, and its word holds for the later ones. A plan written anew after its cause gets no way of its own: a commit to the spec would end the test with nobody judging why. A minor finding on the strength of such a test settles as every minor-only review does.
- *Its proof.* The contract lens of that round gets a `closed list` line with the mutant it proposes per language: one new sentence with the stem, planted in a catalogue, a template or a document. The record refused two things that asks for, a second mutant on one criterion and one on a line the correction did not touch. So an entry whose `replace` holds the stem more often than its `find` passes both, in that round alone. After a sweep past its end that round is each one until such a sentence is on record, the first review included. A clean verdict of that lens without one is refused. How many languages the app ships no script knows, and that the test searches for no forbidden forms is the lens's to read.
- *Which rule files a correction gets.* Editable paths, grants, the files of the findings on record and the files its sweep hits. An item without a review on record or an accepted dispatch is a first one and gets today's lines.
- *When a range is red.* A command of `verification.integrate` the range reaches, or its browser step, that stands red in the branch's verdict: on the inputs the end of the range holds, or in a run whose commit holds that end, since integrate folds the base first. Each red therefore keeps the `head` it ran on. One that is green on the range's own commit is not red there. A red whose inputs another wrote while it ran counts for nothing. Doubles and tester cases write no verdict and stop nobody, as today.
- *Whose red it is.* Nothing tells that when several items are read in one tree. So the line names each item with an open print, says "unless this red is another item's", and the record of a review is not refused over a red. A tree without a ledger names nobody. An integrate that lands items names no reader, since what it lands is the first to look at.
- *What lets a print go.* The dispatch of the correction, not the red: a rerun with its cause may still turn it green. That dispatch keeps the ranges as `stopped` and takes them out of the lens note. From then on a file that names such a range, or any file before a new print, is moved to the cache and read by nobody. One that names no range after a new print is refused, for its reviewer to say. The next record ends all of this.
- *The ladder.* A red on the range lifts `REVIEW_UNRECORDED` and `LADDER`, since no round was counted. `UNDECIDED`, `FORM_WIDER` and a cause that is owed stand.

**Contract.** `review --green` prints `red <command> <log>`, indented as its green lines, and carries `red` in its payload. Codes: `BAD_SWEEP`, payload `owed: 'sweep'`.

**A host sees** `sweep`, `stays`, `red`, `closed list`, the line that asks for its test and the stop lines. An old intent sees none of them, and both new flags do nothing there, as today. **Turns red:** none.

**Order.** After 0gs and 0gv, whose `run-review-ladder.cjs` and `run-review*.cjs` take the hooks.

### 0h6

**Built by its handoff,** in `exactPath` of `S/run-grant.cjs`, with `spelled` beside `classOf` in `S/run-owned.cjs`. It holds for every intent. Every caller of `exactPath` passes the tree now, so the lines that name what a grant does not take follow. Two things differ:

- *A `*` or a `?` is never exact,* also where a file of that name stands in the tree. Ownership reads the granted path as a pattern again, so the grant would take in more than that file.
- *A bracket nothing closes is refused,* also on disk, since ownership cannot read it.

A forward range on disk, `[item-name]`, is taken as the handoff says. **Turns red:** three tests that pinned `[id].cjs` as a path no grant takes. They hold `x*.cjs` now.

### 0h7

**What happened.** `--items` refused a first review, so an orchestrator with one pair of readers for several small items printed each on its own and got a worktree per item and per lens. No step asked what the disk had free.

**Where it goes in**

- New leaf `S/run-disk.cjs`: `freeOn(dir)`, `sizeOf(root)`, `noteSize(tree, dir)`, `copySize(tree, stands)`. New `S/run-review-room.cjs`: `roomOwed(tree, config, names, again)`, `itemRoom(tree, context, names, again)`, `clearCopies(options)`.
- The check stands in `owed` (`S/run-review.cjs`), `lensesWaiting` (`S/run-review-quality.cjs`), `joinParts` (`S/run-review-join.cjs`), `reviewItems` (`S/run-review-items.cjs`) and `dispatch` (`S/run-intent-review.cjs`): every caller that ends in `reviewerCopy`. `readerNames` in `S/run-review-parts.cjs` gives the copies of a cut lens.
- `S/run-review-copy.cjs`: a copy for one reader says under `serves` whose review it is for; `recordedSince` reads a first review as recorded; `jointName` stands apart. `S/run-review-warm.cjs`: `beside` reads the items a print named. `S/run-intents.cjs`: one line counts a new tree. `S/run-config-gates.cjs`: the key. `S/run.cjs`, `S/run-review-job.cjs`, `S/run-call.cjs`: `--clear-copies`.
- Texts: one word in `agent.md` and one in the orchestrate `SKILL.md` ("deltas" is "reviews"), the key in `config.example.yaml` and `inferno-config.md`. No count changes in a text with a ceiling.

**Settled**

- *What a joint print takes.* First reviews, deltas and both at once. The `items` line says which of them is a first review. An item cut for more readers, one whose sweep still hits, one owed whole again and one a lens never read beside a delta are sent to their own call, as before. An item whose proof is stale or missing refuses the whole print with the calls that make it, as for deltas.
- *The breaker.* One dispatch and one copy per item, in the same message. It breaks what it likes, so it shares a copy with nobody.
- *Who may sign.* Each noted range says under `beside` which items its reader got with it. One id signs two items where either is a first review only when the print its file answers, by the `read` line, named both for that lens, and, as today, when no commit the file was read at holds a round of that id. Two first reviews printed one by one stay two readers'.
- *What counts as recorded.* The review file of the copy's own lens holds in HEAD the `tree`, `commit` and `reviewer` a record writes, other ones than at the commit the copy was printed at, and the ledger there holds a new review of the item. Another text of the file is no record: a sibling's `git commit -am` takes in what a reader wrote so far. Where the clone lacks that commit nothing is known and the copy stays.
- *The size.* That of the last copy of the tree, else of any tree of the repository, kept in `inferno-review-sizes.json` in the shared git dir. It is counted file by file, once per HEAD, right after the bootstrap that wrote the files: 11 microseconds a file here, so about a second for 100,000. A new intent tree is counted in the same way when `worktree` made it. Free space before and after would be quicker, and other sessions write meanwhile. A file with its links in a store elsewhere counts for nothing, and no file for more than it holds, since XFS keeps blocks ready behind one just written.
- *A tree of before the note.* By a copy that stands, else by the files git holds, and not by its whole folder: that counts build output no copy gets, and on a host with a large one it would refuse every review for good, since no copy would ever be made to count. The first print there may take the size of the install out of the reserve.
- *Why a command and not `git worktree remove`.* Between the refusal and the removal another session may hand a copy out again. `--clear-copies` judges each again, with the processes at work in it, right before it removes it.
- *Whose word counts.* The ledger and the HEAD of the tree the copy's note names. A copy of a tree that is gone, one of before this row, one still being made and one on a branch are named and stay, with the command that removes them by hand. One whose reader may still answer a criterion stays too, until its item lands.
- *The reserve.* `review.disk_reserve_gb`, a whole number from 1 to 1000, default 10, a GB of 10^9 bytes. From 1, so it is no switch that turns the check off. A filesystem that does not say what it has free stops nothing.
- *Own tests.* `S/test-disk.cjs` stands in front of `fs.statfsSync` in the test process and in every node it starts, through `NODE_OPTIONS`. `S/test-temp.cjs` loads it. No flow script reads it, so a host has nothing to set.

**Contract.** Exit 3, payload `owed: 'disk'` with `free`, `reserve`, `size`, `makes`, `copies` (each `dir`, `tree`, `says`, `goes`) and `clear`. `review --clear-copies` exits 0 with `removed`, `left` and `free`.

**A host sees** the refusal on a full disk, `--clear-copies`, and one copy per lens where it names several first reviews. It holds for every intent. **Turns red:** none.

### Lanes

Two builders at most, one per lane, each in a tree of its own. Lane P is the plan, lane R the review.

| Step | Lane P | Lane R |
| --- | --- | --- |
| 1 | 0h3, alone | waits |
| 2 | 0gt | 0gy |
| 3 | 0gu | 0gv |
| 4 | 0gx, then 0gz | 0gw |
| 5 | 0h0 | 0gs |
| 6 | waits | 0h4, then 0h1, then 0h2 |

- **0h3 before all.** Every row asks `rulesOf`, and it lays the rows of `ROLES`, so lane P never opens `run-review-ladder.cjs`. The section `scout` it lays in `run-lib.cjs` for the same reason.
- **0gy before 0gv, 0h1 and 0h2,** since it empties `run-review.cjs`. That is another order than the table: it needs nothing but 0h3, and it gives the others their room.
- **0gv waits for 0gt,** whose `run-closed-form.cjs` it asks.
- **0gw waits for 0gu and 0gv.** 0gu is the one row of lane P that opens `run-dispatch-round.cjs`, so it has to be merged first. 0gs follows 0gw in the same three files.
- **0gt, 0gu, 0gx and 0gz stay in one lane,** since each moves the planner's text and its ceiling: 3,195, 3,238, 3,267, 3,278, and then what `Out` and the stored columns add.
- **0gz, 0h0 and 0h1 never run side by side.** They share the list of places of a new role. 0h1 waits for 0h0 to be merged.
- **0h2 last.** It changes `owed` and `record` as 0h1 leaves them.
- **`CHANGELOG.md` is the one file both lanes touch.** Each row adds one line under `## [Unreleased]`, and a fold keeps both.

## Seen while judging the tip, not built

They have no handoff, so they are not to be built until a host meets one.

- A running row of a table whose loop reads the row's own skip already, `{ skip: row.skip }`, gets `skip: true`, or a new row comes in with it. The test then never runs, and neither the tip nor `12ef5060` says so. The first host has no such table.
- An item puts a guard, `{ skip: noTill }`, on a live test that a sibling brought since the item's start. It is a guard for the reviewer and no switch-off, since the base and the item's start never held that test. `12ef5060` and the tip answer the same.
- One reader may sign the contract file of one item and the quality file of another. No print makes such a reader.
- `gate --detach --lane <name>` reads the tree's gate job, starts the lane, and writes that job back with the lane added (`startOneLane` in `S/run-lanes-only.cjs`). A `gate --detach` that starts in the same tree in between has its new job replaced by the old one, and `gate --wait` then reads a gate that is gone. Read in the code on 2026-12-27 and met by nobody. The write would read the job again and add the lane to what stands there.
- `verify-item --items` stops at the first item whose accepted bytes changed and names that item's files alone (`DISPATCH_PROOF`). A host with eleven such files under nine items took them in with three dispatches, minutes each.
- With no base branch named in the config or the intent, and no `origin/HEAD`, the doubles count, the case check and the browser selection of an intent's branch read only its unpushed commits. `integrate` runs every scoped check there and says to set `delivery.base_branch`, which ends it for all of them. Read in the code while row 0fs was built.
- git 2.54 starts its own maintenance after a commit, in the background, and that can take a worktree which is being added at that moment for a dead one: `git worktree add` then ends with `could not open '.git/worktrees/<name>/locked'`. It met two test fixtures on a busy machine, which now switch it off. A `claim` or a `gate` that commits and adds a worktree right after could meet it too, and passes when it runs again.
- `ship` on an intent whose tree is gone ends in a bare `ENOENT` stack (`linkedTree` in `S/run-processes.cjs`), and `teardown` of a merged one in `[GIT] git status failed`. Neither does any work, and neither says what to do. Seen while row 0fw was built, on a tree a test took away.
- A late file of an intent review can still be recorded at a commit its reader did not read, in one order: a reader is sent at A, a second one's review is recorded at B, a fix lands, one delta is printed at D, and only then the first reader's file comes in without a `read` line. To close it every delta file without the line would be refused, and those are recorded today. Seen while row 0fz was built, `9a4f7c39` does the same.
- `review` without `--base` prints an empty range (`X..X`) where neither the config, nor the ledger, nor `origin/HEAD` names a base, so its reader sees none of the work. `delivery.base_branch` ends it. Seen while row 0gd was built, `9a4f7c39` does the same.
- Where a merge brought several tips of the base that do not hold each other, three readers still ask git for one of them until the base itself is folded: `baseTips` in `S/run-test-put-back.cjs`, `ownReads` in `S/run-intent-fold.cjs` and `mergeBase` in `S/run-gate.cjs`. A skip another tip brought is then not known as the base's, and the intent review reads what that tip brought as the intent's own. Both name too much and hide nothing. Read in the code while row 0gf was built.
- On a branch that is its own base, the commit an intent review read can be gone from the clone, after a rebase and a `git gc --prune=now`. The next print is then an empty delta, and a clean file on it turns the gate green with the finding open. Seen while row 0gd was read again, `9a4f7c39` does the same.
- A clean file of an intent review that a late reader writes over a recorded one with findings, while no print is open, is recorded as clean. The gate asks one delta after it, where `9a4f7c39` went green at once. Seen while row 0gd was read again.
- A branch beside the run that holds nothing but merges reads as a rewritten base: it is cut from the base, or from the run before that has a commit of its own, takes landings in with a hand edit inside one of those merges, the run merges it, and the base takes the landings in. `verify-item` then does not name the edit. A branch that holds one commit of the run's own is refused. To close it the merges inside such a branch have to be read, since leaving its tip out would refuse a clean fold of a rewritten base with merges of its own. Seen while row 0gf was built, `9a4f7c39` does the same.
- Playwright's `test.skip(true, 'why')` and `test.fixme(true, 'why')` in the body of a test are read as tests of their own, so a step that moved below such a line is not seen as standing under a skip. With no other test gone, `verify-item` says nothing of it. An answer (`--put-back`) does read them as skips. A group with `test.skip(() => true, 'why')` in it is not read either, and a test put back in one cannot be answered. Seen while row 0gg was built, `9a4f7c39` does the same.
- An answer for a test put back does not see a check that goes with two classes in files of their own that share a method name, where the call of one goes and that of the other stays. Seen while row 0gi was built.
- An answer does not see a helper that asks a list or a function about its value (`['nl', 'be'].includes(how)`) and is called with another value now, nor a template with a name in it or a JSON file whose value changed behind the same words. Seen while row 0gi was built.
- An answer does not tell a check that was said twice and is said once now, nor one that lost its `await`. Seen while row 0gi was built.
- Without an answer, a test whose title is no plain text is told as gone as soon as one of its steps is reworded, since `runsOn` in `S/run-test-went.cjs` reads plain titles alone. With an answer it is not. Seen while row 0gi was built.
- Once the commit an item began at is gone from the repository, as after a rebase, an expired reflog and `git gc --prune=now`, `verify-item` reads no tests of the start and lets a test that was put back under a skip by without a word. Git keeps such a commit for weeks by itself. Seen while row 0gi was built.
- A step that was added and dropped on a side branch whose file ends as it began is not seen before a rebase, and is held after one. Seen while row 0gi was built.
- After a rebase on a base that is thousands of commits further, `verify-item` takes one and a half to two and a half minutes, with some 8,000 git calls: about two `git diff` and one `git merge-base` for each commit of the base. Seen while row 0gi was built.
- An answer on a very large suite still goes past the usual limit, and needs a call with `--read-most`: a vitest test put back in an item of 83 changed paths with 42 test files whose harness drives the whole flow, 41 million where the limit is 40. On a busy machine that word comes after more than six minutes and 2.5 GB. An item of the same range with a node:test one is answered at 28 million in three minutes. Seen while row 0gi was built.
- Each later `verify-item` of an item with such an answer reads it all again, also with nothing changed: 30 to 120 seconds on this repository as the host, and the proof is kept all the same. Seen while row 0gi was built.
- An answer is held against the tests of the files that the item changed (`every` in `S/run-test-changes.cjs`). A test file whose own text stays the same, while a helper it shares loses a check to the test put back, is not among them, and nothing says so. Seen while row 0gi was built, `06d960a5` does so too but for one form.
- What a test takes by `import(...).then(...)`, by a `let` that a hook fills, from a file of data in its body, or from what a setup file leaves for every test, is not followed: a check that goes with it is silent for an answer. Seen while row 0gi was built, `06d960a5` does the same.
- What an answer for a test put back does not tell, beside the lines above, none of it new: a value that is written over later, `LABELS.all = 'Later'`, is still read as its first one; a path made by a template, `` import(`./support/${KIND}.js`) ``, leads nowhere; and a helper that calls what it is handed only in an inner function that nothing calls reads as one that runs it. Seen while row 0gi was built.
- An answer is refused though the step is done where `list.map((what) => { clicks(page, what); })` was rewritten as a `for` loop and the old line stands under the skip, and where a helper's steps are written out in the test while the call of the helper stands there. Seen while row 0gi was built.
- A step in a function that a test hands to a helper in a file of its own is refused, though it is done, where the type of that helper gives an object or a function back, `): Promise<{ rows: number }> {`: its name is not read then. In the test file itself it is told. Seen while row 0gi was built, `06d960a5` does the same.
- An answer does not tell that a test no longer takes something of a package that it did nothing with, `const { checks } = await import('checks-kit/register')`, where that package does something by being taken. A bare `import('checks-kit/register')` is held. `06d960a5` refuses both. Seen while row 0gi was built.
- An answer lets a `process.exit` by, and tells the step behind it only where something else before that changed, in a driver that takes the tests by a list, `if (require.main === module) { for (const file of FILES) require(file); process.exit(0); }`, and from which a test takes something too. The same goes for one that takes them through another file. One that names a file with tests itself is held, and so is a file with tests of its own, unless those go by a name of the host's own, `check('sells', ...)`, in a file whose name says nothing of a test. Seen while row 0gp was built.
- An answer refuses a check that went into a function which only the test put back calls, though it is done still, where another function with the very same line does it in a running test, where a stricter check beside it stood there before the item, where its text moved into a constant, a table or a helper, or reads otherwise now (`/lines/i`), where another running test says it now in other words, where a running test calls the function in a `case` of a `switch`, under `test.skipIf(CI)` or behind `if (CI) test.skip();`, and where a table hands the function on, `test.each([['title', says]])`. Seen while row 0gq was built.
- Such a check is told first and not refused, though nobody does it any more, where the test that lost it says its text in some new step, `await fills(page, 'Lines')`, where another running test of the file says the very same line about something else, `expect(response.status()).toBe(200)`, where a running test calls the function without any effect, `try { says('x'); } catch {}` or `setTimeout(() => says('x'), 1e9)`, or behind a condition that never holds but does not show it, `if (1 > 2)`, and where no value shows in the line, `await button.click()`. Seen while row 0gq was built.
- A test that reads a test file as a text and runs that text itself, `new Function(journey)()`, a copy that it writes and starts, or `createReadStream(file).pipe(child.stdin)`, counts as one that does nothing of it, and so does one that starts the file by a command in a text, `execSync('node web/cart.test.js')`, or that puts a function of its own in the place of one of `fs`, `fs.readFileSync = (file) => fork(file)`. A check that went into a function there is refused then, though it is done. Seen while row 0gr was built, the command in a text is older than it.
- A test that only reads a test file still counts as one that does the functions there where that does not show: `const journey = textOf('./cart.test.js')` by a function of its own, a list of paths, `require('node:fs').readFileSync(...)` in one line, `let FILE`, `const FILE: URL` or a bare text for the path, and a file in which a name that it reads by, `fs` or `resolve`, stands for a second thing. The check is told first and not refused. Seen while row 0gr was built.
- An answer tells a check that stands under the skip in other words, `expect(x).toContain` for `assert.ok(x.includes())`, only among the places that may hold a lost step. On the first host's item 675 own steps that a test surely lost are told so, at 1,177 places. 43 of those hold a value of the lost step, and all 43 are false: `'utf8'`, and lists of names handed to `new AsyncFunction('t', 'assert', ...)`. A rule by a shared value would have to ask as well that no running test says that value any more. Counted on 2026-12-31 beside row 0gq.
- An answer tells nothing where a running test keeps the line of its check and asks another thing by it, `const shown = await reads(page, 'foot')` for `reads(page, 'title')`, while the check stands under the skip. Seen while row 0gq was built.
- An answer tells nothing of a step that a test did twice and does once now with the other one behind a new condition, `await lands(5); if (wide) await lands(5);`. That a test does a step less often is told of no step. Seen while row 0gp was built.
- An answer tells nothing of a step that stood right behind the label of a `case`, `case 'desk': await lands(5);`, and is gone or stands behind a new condition: the label is read as a part of what it says. Seen while row 0gp was built.
- Of two steps under a skip that run each other, the filter over `like` (`S/run-test-under.cjs:406`) leaves both out as places that only may hold a lost step. In each such circle that was made on the first host another step of it was told, so nothing was silent. Read on 2026-12-30 beside row 0gn.
- The first statement of a component's script is read as one with its tag, `<script lang="ts"> import { land } from './hall'`. So the first import there names nothing that it takes, and that file is followed as a whole: a step of a function in it that nobody calls counts as one that runs. Seen while row 0gn was built, and older than it.
- In a file that does not read as code to its end, a `.jsx` test with `Don't` in its markup, a line of a template or of markup that begins with `//` is a comment, also where it holds a call, `// ${land(1)}`. That call is not read then. Seen while row 0gn was built, and since that row.
- Two harness files with the very same text are one to an answer, which does a step of theirs once. With `shop.opens(); desk.opens();` under the skip, each beside a page of its own, a lost step that shop's page does is refused. With the two calls turned round it is only told, at the call of shop. Seen while row 0gn was built, and older than it.
- A page that a harness hands on as a whole by a word of the language, `export * as new from './page'`, is not followed where another file takes that one as a whole and hands it on: a lost step that `all.new.fill()` does under the skip is let through without a word. Behind one such name less it is refused, and so it is with any other word. Seen while row 0gn was built, and older than it.
- A test or a harness object of some 2,000 steps at once takes 23 seconds, since that goes by the square of them. Seen while row 0gn was built, and older than it.
- Without an answer a helper that the config names under `real_app.paths` still counts as the product where a script takes something of it too (`S/run-test-still.cjs`). A renamed test whose step stands behind `if (await opensDesk(page))` lets a line that is put back by, though `opensDesk` answers otherwise now. With an answer that is told. To close it would hold lines that are free today. Seen while row 0gn was built, and older than it.
- A helper of `real_app.paths` that an item moves there from a path the config does not name is the product at its old path, so a step that went out of it on the way is not told. With both paths named it is held. Seen while row 0gn was built.
- What a reader gets with an answer on a large item is long: 49 lines for an item of 81 changed paths, of which 13 were of no use, one of them the line `'use strict'` of a new file. Seen while row 0gi was built.

What was seen before them and not built stands in `git show 9410da96:inferno-build-next.md`, under "Seen while building, not built" and "Found by a cold review".

## What holds for a new row

- **The handoff is the specification.** Its fix points, its red test and what must not change go into the work item. A diff printed in a handoff was tried on a scratch copy unless the file says it was only read, and it may need a refit after the groups before it.
- **The flow's own suite never ran on these diffs.** Tests a handoff names as turning red were found by reading. A test that turns red and is not named there is a finding, not a pin to loosen.
- **A path of another repository is evidence.** Files under `integration/`, `docs/` or `scripts/integration-*` belong to the first host. Nothing is built there and nothing is looked for here.
- **An "Open choice" is no question to the owner.** Build what the file advises. What was decided stands under "Decided" in the file.
- **No fix may make a check catch less than its handoff says.** The rows that do take something away name what still catches it, and the item's test proves that.
- **The word ceilings are full.** A text that grows gives up as many words elsewhere, and only what cannot be cut raises a ceiling.
- **No Codex.** The owner uses that host no longer. No row changes a Codex text, adds a Codex test or measures on it, and a new handoff has no Codex half. The Codex files that stand here stay as they are, and a test that already reads them stays green.
