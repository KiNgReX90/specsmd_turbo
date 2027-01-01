# Handoff: a heavy finding names its ground, and one without a ground sends nothing back

Row 0gv, read at main `80fb9229`. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Written on 2027-01-01. Holds for new intents only (row 0h3).

## What is wrong

- The contract reviewer may send an item back on "a criterion or other behaviour" (`agents/reviewer/agent.md`, severity). The quality reviewer looks for faults "beyond what its tests reach", and may break and run the code in its copy (`agents/reviewer-quality/agent.md`). Only a quality blocker asks whether a user reaches it.
- The oracle's text says "The set binds the builder's proof and never the reviewer" (`agents/oracle/agent.md`, "A finding that came back"). So a closed list never bounds what comes back.
- Over text another program writes, a reviewer that may invent any input always finds one more.

## Evidence, first host

- A sample of 63 findings of round two and later: 5% something a user would meet, 40% only with rare input, 27% only with a made-up text or a planted break, 29% only a test, a document or a comment.
- On 17 December two items got a list without the sentence that nothing outside it is a finding. They came back 8 and 7 more times.
- In 8 of the 9 failed readings of item 6 at least one finding had a real source. So the bound alone does not end an item; with a closed form (row 0gt) the ground `form` does.

## How to fix

1. **Every `blocker` and `major` carries `ground`,** in both reviewers' files and in the intent review. `S/run-review-file.cjs` and `S/run-intent-review-file.cjs` refuse a heavy finding without one, or with a value outside the list:

   | Ground | When |
   | --- | --- |
   | `check` | a check of today fails: a criterion without proof, a planted fault nobody catches, a test switched off or bent, a test double, a loose wire, a screen that does not read again, a rule of the host's rule files, lint, or work that grows with the data without need |
   | `form` | the item has a closed form and its `Finding` field says this may come back. The reviewer may invent any input for it. The fix names a line of `Allowed`, never a new form to recognise |
   | `plan` | a sentence of the item promises over a set without an end and the item has no closed form. One counterexample is enough. The finding names the sentence in the plan, never the code, and lists no cases of its kind |
   | `maker`, `program` or `outsider` | another real fault outside every criterion. The reviewer names the user's steps, the program that writes the input with its version, or the outsider who can reach it. The program that reads the input does not count |
   | `world` | a network, a disk, a clock or a process fails. The reviewer names the call and what the user then sees |
   | `secret` | a password, token or key of a user can get out. Never below `high`, also without a source |

2. **A quality finding of `correctness`, `errors` or `security` needs a ground other than `check`.**
3. **What has no ground sends nothing back.** A finding that is only a test, a document or a comment, without `check`: the builder corrects it at once, in the same correction, and it is no miss (`weightOf` in `S/run-review-file.cjs`). A fault on an input nobody can say who writes, or a real form that ends as the fixed outcome: a `note`, with `harm: high` or `harm: low`.
4. **The intent review refuses an open note,** as it refuses an unanswered scan line today (`S/run-intent-review-file.cjs`). Two answers, neither opens a round: `struck` with its reason, or `follow-up`, which goes with its source to the file the host config names for follow-ups. `harm: high` makes it a direct build in the same run.
5. **A `secret` finding also says where the secret stands,** since the ground alone does not tell the script whether a new reading is owed (a note of the Fable Oracle, 1 January): `where: name`, `release`, `address` or `new-place`. In a name or a release the warm builder adds one row and one test case, with no new reading, and the intent review reads it with the rest. In an address it is `form`. A new place is an item of its own at `high`, and the host's release waits on it.
6. **Texts.** Both reviewer files get the table. The last sentence of that paragraph of `agents/oracle/agent.md` becomes:
   > On a text somebody else wrote your decision fills the item's `## Closed form`, and lists what may come out, each entry with its source. The form binds the reviewer and the rows do not: a case that breaks the form is a finding, whether the set holds it or not, and a case that ends as the form's fixed outcome is none.

## The red tests

In `S/run-review-file.test.cjs` and `S/run-intent-review-file.test.cjs`, for a new intent:
- A `major` without `ground`: refused. With `ground: taste`: refused.
- A quality `correctness` finding with `ground: check`: refused.
- A `secret` finding without `where`: refused. One at `medium`: refused.
- A documentation-only finding without `check`: recorded, and not a miss.
- An intent review with an open note: refused. With `struck` and a reason: recorded.

## What must not change

Both reviewers stay, and both stay cold and fresh each round. An old intent is reviewed as today.
