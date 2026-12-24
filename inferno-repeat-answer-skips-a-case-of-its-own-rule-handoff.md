# Handoff: a finding that comes back sends its item to the oracle with no word on what the answer must hold, so a rule goes to the builder whose proof skips a case of the rule itself, and the next review finds it

Row 0ec. Met on the first host on 2026-12-24 by the Delta session of `a-running-check-stands-in-the-title-bar-and-the-screen-is-called-vulnerabilities` (its mail #18, 04:05Z, a `FLOW-REPEAT` line), on the build at `915c1677` (0.1.85), whose texts and scripts the tip `3aba34c7` holds unchanged. Read in the code, and in the records of the four answers below.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Paths without a root are under `src/flows/inferno/`. Line numbers are those of the tip.

## What is wrong

1. **The call asks for a decision and never for a set.** For a finding marked `repeat` the ladder prints "a finding repeats an earlier round, so ask it about <id> with every finding so far" (`S/run-review-ladder.cjs:127-132`). The orchestrator's `Ask.` lists the fields of a question (`agents/orchestrator/agent.md:95`). Neither says what would end the kind.
2. **The oracle's definition asks for one proof.** A decision names "what proves it (the test or measurement that goes red, then green)" (`agents/oracle/agent.md:43`). One red test fits one case. A kind that came back needs a rule, and a rule is proven over all its cases.
3. **Nobody holds the answer against itself.** `Act.` sends the decision verbatim to the builder (`agents/orchestrator/agent.md:97`). When the rule holds a clause or a value that no case of its proof exercises, that goes along unseen, and the next review finds it one round later.

The first host had filled points 1 and 2 with a line of its own: the closed set of cases with the search command that lists them, what happens outside it, and what review counts as a finding. That fits a lint or a reader, whose cases stand beside each other in files. It says nothing of order, of what a rule keeps from one event to the next, or of a clause the answer itself adds.

## Evidence

Four answers on three items of the first host, each read at its record on 2026-12-24. Times are UTC.

| Item | What the answer proved | What it skipped | Found |
| --- | --- | --- | --- |
| `rcv-the-chip-draws-a-run-as-an-arc-its-words-and-one-press` | 2,520 ordered pairs of controls in each of two engines, 0 wrong | Its own clause that a press on a disabled control counts as the first half, at any place but the first | Q8, major, `repeat: true`, 2026-12-24 about 04:04 on `6be9aa5ce` |
| `rtc-the-contract-says-what-ready-proves` | The host's whole tree, 0 gaps, and every form planted so far | Its own exemption for a `dataset` key that is no pinned key. Twelve such words are methods that read the whole map | Q7, 2026-12-22, the round after |
| `rrk-a-refused-or-held-customer-gets-no-key-from-a-session-paid-late` | A closed table of the holds that stop half way | The hold that CLEAR writes itself | Q10, major, `repeat: true`, 2026-12-22 13:37 (`f9f2000a9`) |
| the same item, two rounds later | 2,181 orders of two flows and of one failed step, "none ended against the rules" | A renewal draft whose own screen is clean, with a hold that lands beside it | Q15, major, `repeat: true`, 2026-12-22 22:31 (`3cdab2a73`) |

- **The first in detail.** The guard keeps five things between two events. The question asked for the closed set, a triple click, all that can stand there by then, a generated table and what lies outside it. The answer's triple press was A, then B, then the same B, and nothing changed between the second and the third. A disabled control stood in its cases as the first press only. The finding is A, then a disabled B that turns enabled, then a third press that acts on B.
- **The second was named by the next oracle.** It called the finding "a defect in the r6 decision itself", one round after that decision.
- **The fourth was named by the reviewer.** "The walks miss it because the draft in their world always hits", and their check "watches only posts of auto_advance true, not where a held customer's draft ends". So a value was missing, and the outcome was read at a call on the way.
- **A longer question does not end this.** In the first case the question was good, the reviewer's `repeat: true` was right, and the item went to the oracle as the ladder says. The hole was inside the answer.
- **The set had become a limit for the reviewer.** The answer listed what may still be a finding, and the session passed that on: "A finding on point 2 is one of these and nothing else". The finding was none of them. That reviewer reported it all the same.
- **What the session wrote after the miss.** Its second question, 04:04, asks for every sequence of up to three presses, four if three do not close it, over all the guard can see and keep, with "an expectation computed from the rule and not from the guard". That is the text below, one round late.
- **The host's own count.** Its evaluation of 2026-12-15 to 2026-12-22 lists five repeats right after an oracle's answer: 13.0 h on their items, 5.5 agent hours and 65 USD at API prices (`tech-lead/flow-eval-20261222/work/repeats/list.tsv` under the host's agent folder on Alpha). Two of the five are the second and the third case above. The other three were not read here.

## Hours

8.7 h on three items from 2026-12-22 to 2026-12-24, over the rounds that followed the four answers: 2.3 h, 3.8 h, 1.0 h and 1.6 h in the order of the table. The second and third are the evaluation's figures. The first runs from the answer at 01:45Z to the next question at 04:04Z, and the second oracle, at effort max, comes on top. The fourth runs from the record at 22:31Z to the next one at 00:07Z.

## How to fix

1. **The ladder's line asks for the rule and its set**, and says where a hole goes. For a finding marked `repeat`, at every miss count: "ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it, ...; a clause of that rule with no row in the set goes back to the same oracle, then its decision goes to the warm strong builder as a correction". Both hosts print this line, so no standing text of an orchestrator grows. The Codex one has four words left.
2. **The oracle's definition says how such a set is built**, in a section of its own, and its return holds a `set` key. `agents/oracle/agent.md` and the body of `commands/inferno-oracle.md` take the same words, since a unit test keeps them equal. The Codex oracle loads the first file.
3. **The line back is no second ask.** The same oracle completes its answer while it is warm. So nothing is logged for it, and row 0cs's `--again` stays for a question that was answered and came back.

Each line of the section answers a case above. "Every value", with the clauses and exemptions the answer adds, answers all four. "In time" answers the first. "The outcome" answers the fourth. The last sentence keeps a set from binding the reviewer.

**Tried on 2026-12-24** on Alpha, on an export of the tip: the new case in `S/run-review-ladder.test.cjs` is red without the change to the line and green with it, and that file, `run-oracle-route`, `run-printed-calls`, `run-scan-rounds` and `run-review` pass with it, 82 tests. The section was written there and not tried on an oracle. The unit test over the two copies was not run.

**A test for the words**, in `src/__tests__/unit/inferno/inferno-flow.test.ts`: the oracle's definition holds the section "A finding that came back" and the `set` key.

**What would show that it works.** Ask an oracle the first case again with the new definition, on the code before `6be9aa5ce`, with the question as it was sent (`second-press.md` beside the answer on Delta). Its set must hold a row with a disabled control as the second of three presses. After an install the host's own count of repeats right after an answer shows it too.

**What it costs.** A longer answer on a finding that came back, and nothing on any other ask. How much longer was not measured.

**What it does not do.** No script can tell that a set is whole. The clause check is a reading, once by the oracle and once by the asker.

**Does any check run on less.** No.

## What it meets

- **Row 0cs** rewrites the same line and the same definition. Build the two as one item. There the grades leave the line and `--again` and `--new` come in, and these words stand beside them. In the diff below the line still holds the grades.
- **Row 0dq** holds the builder back until an oracle was asked. It does not look at the answer.

## Which part is the flow and which the host

The printed line and the oracle's definition are the flow's. The first host's two lines are its own: the oracle section of its working agreement and the rule on repeats in its session briefs. Both speak of the closed set of cases alone, and need the same two things until an install: sequences where the rule keeps anything, and the answer's own clauses in the set.

## Until it is built

- An answer on a finding that came back goes to the builder only when its proof has a row for every clause of its rule. That includes the clauses and exemptions the answer adds, and all that the rule keeps, at every place of a sequence of events. A clause without a row goes back to the same oracle in one line.
- No reviewer is told that the answer's table is the limit of what may be a finding.

## The change

Against `3aba34c7`. The section and the `set` line go into `commands/inferno-oracle.md` at the same two places, which the diff leaves out.

```diff
diff --git a/src/flows/inferno/agents/oracle/agent.md b/src/flows/inferno/agents/oracle/agent.md
index 0a9bea6..8d31dab 100644
--- a/src/flows/inferno/agents/oracle/agent.md
+++ b/src/flows/inferno/agents/oracle/agent.md
@@ -42,6 +42,17 @@ Nobody builds here. A session that holds a `direct:` block from the planner disp
 4. **Generate width, then cull.** List more answers than the asker saw, including the one that dissolves the question: a different root cause, a rule the codebase already has, a spec line the asker missed. Cull against what serves the person using the product, what the project's own patterns already do, what a test can prove, and what stays structural rather than a quick win. Pick one.
 5. **Return one decision** in the contract below, phrased as the instruction the asker implements now: what to build or change, where (paths, symbols), and what proves it (the test or measurement that goes red, then green). Two sentences of reason, grounded in what you read and measured. The readings you rejected, one line each, so the asker does not re-litigate them.
 
+## A finding that came back
+
+When the question says that a finding repeats an earlier round, your decision is the rule that ends its kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
+
+- **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
+- **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
+- **The outcome.** What must hold after a row is computed from the rule, never from the code it judges, and it is read where the case ends, never at one call on the way.
+- **The walk.** One command walks every row, and each finding so far is a row that is red on today's code.
+
+Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
+
 ## Verdicts
 
 - `decide`: the normal case. You made the call; the asker builds it as written.
@@ -61,6 +72,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
+  set: only when a finding came back: the command that walks it, its row count, and what it leaves out and why that cannot break the rule
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
index d945b37..db8bf22 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
@@ -129,7 +129,11 @@ function nextLine(id, item, config) {
       ? 'a finding repeats an earlier round, so '
       : `${id} missed ${next.misses} reviews, so `;
     const to = next.fresh ? `a fresh ${next.builder} builder with every finding so far` : `the warm ${next.builder} builder as a correction`;
-    return `next ${label}: ${why}ask it about ${id} with every finding so far${ladderGrades(id, item)}; its decision goes to ${to}, ${loop}`;
+    // A kind that came back ends with a rule, and only a set built from that rule shows that it does (agents/oracle/agent.md).
+    const repeat = item.review_weight === 'repeat';
+    const rule = repeat ? ', for the rule that ends the repeated kind and the set that proves it' : '';
+    const send = repeat ? 'a clause of that rule with no row in the set goes back to the same oracle, then its' : 'its';
+    return `next ${label}: ${why}ask it about ${id} with every finding so far${rule}${ladderGrades(id, item)}; ${send} decision goes to ${to}, ${loop}`;
   }
   if (next.fresh && next.actor === 'escalate') {
     return `next ${label}: a fresh builder takes ${id} over with every finding so far, reproduces what still fails, names its root ` +
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
index f83de57..2038387 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
@@ -98,6 +98,16 @@ test("the oracle line names who builds the decision, and a repeat at miss 3 read
   assert.match(nextLine("a-one", item("escalate", "repeat"), {}), /^next oracle specsmd-inferno-oracle: a-one missed 3 reviews, so ask it/);
 });
 
+test("a repeated finding asks the oracle for the rule that ends its kind and the set that proves it, at every miss count", () => {
+  const item = (misses, weight) => ({ complexity: "medium", review: "fix", review_tier: "escalate", review_misses: misses, review_weight: weight });
+  for (const misses of [0, 1, 2, 3]) {
+    const line = nextLine("a-one", item(misses, "repeat"), {});
+    assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it, graded /);
+    assert.match(line, /; a clause of that rule with no row in the set goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
+  }
+  assert.doesNotMatch(nextLine("a-one", item(3, "serious"), {}), /repeated kind|row in the set/, "an oracle asked for its misses alone owes no set");
+});
+
 test("the ladder reads the weight of the last fix review", () => {
   const at = (tier, misses, weight) => nextActor({ complexity: "high", review: "fix", review_tier: tier, review_misses: misses, review_weight: weight });
   assert.deepEqual(at("escalate", 3, "minor"), { actor: "escalate", agent: "specsmd-inferno-builder-escalate", builder: "escalate", fresh: false, misses: 3 });
```
