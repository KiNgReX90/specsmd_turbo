# Handoff: a review finding is written for the builder alone, so the owner cannot read it and a second model retells it

Row 0eg. Asked for by the owner on 2026-12-24, through the session that builds the owner's progress widget on the first host. It is a wish, not a defect: no check is wrong today. Read against the tip `fdcbe456`. Nothing here was run on a scratch copy.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Line numbers are those of the tip.

## What is wanted

The owner reads per work item what the reviews found. `evidence` and `fix` are English and written for the builder, who knows the code. The owner is an engineer who does not know this code. So a second model retells every report afterwards.

- On 2026-12-24 that was 172 reports up to 16:00, at 1,800 to 2,500 tokens each (figures of the widget session).
- A model that did not read the code can retell it wrong. In 20 trials Haiku had 6 wrong in substance and Sonnet none (the same session).
- The reviewer has just read the code. The explanation belongs there.

**What it costs.** From 2026-12-17 to 2026-12-24 the first host recorded 40 item reviews that said fix, with 155 findings (counted from the commits on its base). At an estimated 100 to 200 output tokens a finding that is 15,000 to 31,000 tokens a week. The estimate is not measured.

**Not needed for the history.** Every record is a commit of the review file (`S/run-review.cjs`, `record`), so git holds each round's findings today, also after an archive. What the archive folder lacks is a file that holds them together.

## Fix

1. **A host key, `review.explain`.** `language` is the language of the reader. `rules`, optional, is a path to the host's own writing rules. Without the key nothing changes: no dispatch line, no new key, no new file. A `rules` path that is not in the tree is `BAD_CONFIG`.

   ```yaml
   review:
     explain:
       language: Dutch
       rules: docs/REVIEW-EXPLAINED.md
   ```

2. **The dispatch asks for it, not the role text.** With the key set, `lensDispatch` prints one more line for both lenses, and the intent review's dispatch does the same: the language, the rules path, the five keys, and the order "write these last, when the verdict, the findings and the mutants stand". A host without the key pays no words, and the full word ceilings stay as they are. One sentence in each reviewer text changes: "Only these keys" also allows `explain:` when the dispatch asks for it, as it does for `read:` (`agents/reviewer/agent.md:117`, the quality reviewer and the Codex texts alike).

3. **The reviewer writes `explain:` under a finding.** A map of five one-line texts. `lib.parseYaml` reads a map inside a list entry (tried).

   | Key | Holds |
   | --- | --- |
   | `kind` | `app` when the product misbehaves, `test` when a test is wrong or misses a fault, `docs` when a comment or document is false, `code` for duplication, cost or structure |
   | `title` | What goes wrong, as a plain sentence of about 70 characters |
   | `wrong` | Two to four short sentences: what should happen, what happens instead, then the cause |
   | `effect` | One sentence: what a user or the team notices |
   | `solution` | One sentence: the repair |

4. **The record takes it off the review file and keeps it beside.** `record` moves every `explain` out of the pending file, so the recorded review file holds exactly the bytes it holds today. The builder, the delta, the ladder, `settled` and `deferred` read what they read now. It adds one entry per new finding to `.specs-inferno/intents/<intent>/found/<item>.yaml`, and an intent review adds to `found/intent.yaml`:

   ```yaml
   item: a-one
   found:
     - lens: contract
       at: 2026-12-24T15:18:00Z
       commit: <the commit the record stamps>
       criterion: 2
       file: src/a.ts
       line: 42
       severity: major
       evidence: <as the reviewer wrote it>
       fix: <as the reviewer wrote it>
       kind: app
       title: <...>
       wrong: <...>
       effect: <...>
       solution: <...>
   ```

   The entries of one round share `commit` and `at`, so a reader groups by them and no round has to be counted. They are flat, so `dump` (`S/run-mutant-runs.cjs:278`) writes the file as it is. It joins the `paths` of the record's own commit. It lies in the intent folder, so `archive-intent` moves it along with no change (`S/state-archive.cjs`).

5. **Who owes an explanation.** With the key set, a finding the last recorded review does not hold owes an `explain` with all five keys, and one without is refused in the way a finding without `severity` is, naming the entry and the key. The reviewer is still warm then. Three kinds owe none:
   - a finding that stays open in a delta review, since it stands in the file from its first round (the same four keys as `SAME_ITEM`);
   - a survivor the runner writes itself. It goes in with `lens: runner` and without the five texts, and a reader shows its `evidence`;
   - every finding of `--rerun survivors`, which puts back a file that was recorded before.

6. **An entry is added once.** A recorded file that goes back to its reviewer is recorded again. An entry with the same lens, criterion, file, evidence and fix is not added twice.

## Why not the shape that was first proposed

- `reviews/<item>.found.yaml` reads as the review of an item called `<item>.found`: `REVIEW_FILE` in `S/run-mutate-left.cjs:32` takes every `reviews/*.yaml`. Hence a folder of its own.
- Reader's texts left in the review file would reach the builder, who reads that file in full, and would have to be told apart in the delta comparison and in `deferred`.

## Tests, red first

In a new `S/run-review-explain.test.cjs`, on the fixtures of the review suites:

1. Without the key, a review with a finding records byte for byte what it records today, no `found/` folder appears, and `explain:` is refused as an unknown key.
2. With the key, the dispatch of both lenses and of the intent review prints the line, once each.
3. With the key, a recorded review file equals the file the same review without `explain` gives, and `found/<item>.yaml` holds the finding with its five texts, in the same commit.
4. A new finding without `explain`, one with a key missing and one with an unknown `kind` are refused, and nothing reaches the ledger.
5. A second round with one finding still open and one new adds one entry and keeps the first round's.
6. A survivor of the runner stands in the file with `lens: runner`.
7. A record run again after it was sent back adds nothing twice.
8. After `archive-intent` the file stands under `archive/intents/<intent>/found/`.
9. Text with a colon, a quote and an accent comes back unchanged through `dump` and `parseYaml`.

## What must not change

- **No check reads the `found/` files**, and no dispatch names them. A wrong explanation never opens, closes or weighs a finding.
- **The review comes first.** The explanation is written after the verdict stands and adds no fact that `evidence` and `fix` do not hold.
- **Does any check run on less.** No.

## Open choice

Whether the extra writing costs the reviewer attention is not known. Build it as above, and read it on the first host: findings per review and rounds per item over the first ten items with the key set, against the ten before. More rounds, or fewer blocker and major findings, by more than a quarter: the host drops the key, and nothing else has to be undone.
