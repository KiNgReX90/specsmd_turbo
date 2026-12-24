# Handoff: an oracle's answer on a finding that came back passes with a guess about another system and with a double that answers every call, so the next review finds the hole that the answer itself had named

Row 0ee. A second instance of row 0ec, with two parts that row does not hold. Met on the first host on 2026-12-24 by the Delta session of `the-catalogue-the-mails-the-feedback-and-the-publish-job-keep-what-was-sold-and-sent` (its mail #20, 07:50Z, a `FLOW-REPEAT` line), on the build at `915c1677` (0.1.85), whose texts and scripts the tip `19f71608` holds unchanged. Read in the records of the three answers and the two review rounds below. Times are UTC.

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Paths without a root are under `src/flows/inferno/`.

## What is wrong

Row 0ec has the oracle build its proof from every value the rule reads. It says nothing of where those values come from.

1. **A value of another system may be a guess.** The oracle's definition asks for a measurement of "what is measurable" (`agents/oracle/agent.md:41`) and has no place for what it could not read. So a rule may turn on such a value, and nobody is told.
2. **A double may answer every call.** Nothing says what a stand-in for an outside command must refuse. One that answers whatever it is asked stays green when the command changes.
3. **The asker does not look either.** The answer goes to the builder as it is (`agents/orchestrator/agent.md:97`). Row 0ec's printed line sends back a clause without a row, and a clause that has a row with a guessed value in it passes.

## Evidence

One item, `cmf-a-publish-rerun-after-the-feed-moved-finishes-green`. Its rule finds the release run that moved the live feed, from what GitHub lists of each run's steps.

| Answer | What it rested on | What the review found |
| --- | --- | --- |
| First, 06:10, landed as `6bd83b699` at 06:55 | Its own list "What I could not check" names both holes: that GitHub gives a step never reached no start time "comes from its docs and my knowledge, not from a run", and "What GitHub records for a step whose runner died in the middle" | 07:12, `420eb66c4`: a major, changes to the commands left the case green, and a major with `repeat: true` in the quality lens |
| The same oracle once more, landed as `7024468af` at 07:29 | The same guess: a step without a start time never ran. A test pinned it as "one whose runner was lost moved nothing" | 07:51, `9af132e60`: two majors, both `repeat: true`, below |
| A third, another oracle at effort max, 09:12, landed as `6cba07851` at 09:18 | 40 rows and 109 planted mistakes, all red. "The stand-in knows each command word for word. An unknown one fails its case." The rule no longer reads how GitHub says a step ended | Its delta reviews were not on record at 09:48 |

- **The guess was wrong.** The reviewer read public jobs whose runner GitHub had lost, and the runner's own source. The step GitHub last heard of stays `in_progress`, and the steps after it stay `pending` with no start time, for good. The runner goes on with its job for minutes. So a job that did move the feed reads as one that never reached the step, and the command answered "no" with exit code 0.
- **The double had made up that very shape.** The first answer's stand-in for `gh` gave a step with no start time and no conclusion as the run that "never reached the step" (`publish-rerun/step6/bin/gh` in the session's scratch folder on Delta). Its last line answers any other call with exit code 0.
- **The next double was no better.** It returned the tag whatever `git` was asked, and gave every run the same artifacts (`scripts/release-record.test.mjs:32`, `:45` at `7024468af`). The reviewer changed the script in three places, one at a time, and all nine cases stayed green.

## Hours

3.1 h on this one item, from the first answer at 06:10 to the landing of the third at 09:18. The one integrate of its intent's six items waited for it. A second oracle at effort max comes on top.

## How to fix

1. **The section "A finding that came back" gets two bullets**, one for a value from outside and one for a double. Row 0ec adds that section to `agents/oracle/agent.md` and to `commands/inferno-oracle.md`, in the same words.
2. **The `set` key names each value from outside with the place it was read.** So the asker sees one that has no place.
3. **The ladder's line sends such a value back**, beside a clause without a row.

A rule that does not turn on the value is as good as a value that was read. The third answer took that way.

**Tried on 2026-12-24** on Alpha, on an export of the tip with row 0ec's diff in it, its words put into both files. The changed case of `S/run-review-ladder.test.cjs` and the new unit test are red without the change and green with it. That file, `run-oracle-route`, `run-printed-calls`, `run-scan-rounds` and `run-review` pass, 82 tests, and so do the 16 unit tests on the oracle and the word ceilings in `src/__tests__/unit/inferno/inferno-flow.test.ts`. One of those holds the two copies equal, which the handoff of row 0ec had left unrun. The words were not tried on an oracle.

**What it does not do.** No script can tell a value that was read from one that was guessed. It is a reading, once by the oracle and once by the asker.

**Does any check run on less.** No.

## What it meets

**Rows 0cs and 0ec**, group 3, change the same line and the same section. Build this with them, or right after them as an item of its own. The diff below stands on row 0ec's.

## Which part is the flow and which the host

The two texts and the printed line are the flow's. The first host's briefs ask every agent to name what it could not check, and the first answer did.

## Until it is built

- An answer goes back to the same oracle when a clause of its rule rests on a line of what it could not check.
- It goes back too when its stand-in answers a call that the rule does not make.

## The change

Against `19f71608` with row 0ec's diff in it.

```diff
diff --git a/src/__tests__/unit/inferno/inferno-flow.test.ts b/src/__tests__/unit/inferno/inferno-flow.test.ts
index 301e0de..bdd75cc 100644
--- a/src/__tests__/unit/inferno/inferno-flow.test.ts
+++ b/src/__tests__/unit/inferno/inferno-flow.test.ts
@@ -242,6 +242,14 @@ describe('inferno flow', () => {
     expect(agent).toMatch(/verdict: decide \| defect \| user \| blocked/);
   });
 
+  // A proof that rests on a guess about another system, or on a double that answers every call, proves nothing.
+  it.each(['agents/oracle/agent.md', 'commands/inferno-oracle.md'])('%s has an outside value read where it comes from, and a double refuse a call it does not know', (file) => {
+    const text = readFileSync(path.join(INFERNO, file), 'utf8');
+    expect(text).toContain('- **From outside.**');
+    expect(text).toContain('- **Stand-ins.**');
+    expect(text).toMatch(/^ {2}set: .*each value from outside with the place you read it/m);
+  });
+
   // It never edits: a fix-now block goes to the builder tier, after the oracle's
   // decision when the block says hard (2026-09-10). No editing tool is on the
   // list, and the constraint fences the rest.
diff --git a/src/flows/inferno/agents/oracle/agent.md b/src/flows/inferno/agents/oracle/agent.md
index 8d31dab..5c40bf8 100644
--- a/src/flows/inferno/agents/oracle/agent.md
+++ b/src/flows/inferno/agents/oracle/agent.md
@@ -49,6 +49,8 @@ When the question says that a finding repeats an earlier round, your decision is
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
 - **The outcome.** What must hold after a row is computed from the rule, never from the code it judges, and it is read where the case ends, never at one call on the way.
+- **From outside.** What the rule takes from another system, such as a status, an exit code or an answer of a service, is read there: in a real answer, or in that system's source. A value you could not read there is a hole, as a clause without a row is, so read it or word the rule so that it does not turn on it.
+- **Stand-ins.** A double for an outside command knows each call of the rule word for word and fails the row on any other. One that answers every call stays green when a call changes.
 - **The walk.** One command walks every row, and each finding so far is a row that is red on today's code.
 
 Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
@@ -72,7 +74,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back: the command that walks it, its row count, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
index db8bf22..f7a234f 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
@@ -132,7 +132,7 @@ function nextLine(id, item, config) {
     // A kind that came back ends with a rule, and only a set built from that rule shows that it does (agents/oracle/agent.md).
     const repeat = item.review_weight === 'repeat';
     const rule = repeat ? ', for the rule that ends the repeated kind and the set that proves it' : '';
-    const send = repeat ? 'a clause of that rule with no row in the set goes back to the same oracle, then its' : 'its';
+    const send = repeat ? 'a clause of that rule with no row in the set, or on a value from outside that it did not read there, goes back to the same oracle, then its' : 'its';
     return `next ${label}: ${why}ask it about ${id} with every finding so far${rule}${ladderGrades(id, item)}; ${send} decision goes to ${to}, ${loop}`;
   }
   if (next.fresh && next.actor === 'escalate') {
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
index 2038387..9443516 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
@@ -103,7 +103,7 @@ test("a repeated finding asks the oracle for the rule that ends its kind and the
   for (const misses of [0, 1, 2, 3]) {
     const line = nextLine("a-one", item(misses, "repeat"), {});
     assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it, graded /);
-    assert.match(line, /; a clause of that rule with no row in the set goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
+    assert.match(line, /; a clause of that rule with no row in the set, or on a value from outside that it did not read there, goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
   }
   assert.doesNotMatch(nextLine("a-one", item(3, "serious"), {}), /repeated kind|row in the set/, "an oracle asked for its misses alone owes no set");
 });
diff --git a/src/flows/inferno/commands/inferno-oracle.md b/src/flows/inferno/commands/inferno-oracle.md
index 8843d1b..06594b4 100644
--- a/src/flows/inferno/commands/inferno-oracle.md
+++ b/src/flows/inferno/commands/inferno-oracle.md
@@ -49,6 +49,8 @@ When the question says that a finding repeats an earlier round, your decision is
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
 - **The outcome.** What must hold after a row is computed from the rule, never from the code it judges, and it is read where the case ends, never at one call on the way.
+- **From outside.** What the rule takes from another system, such as a status, an exit code or an answer of a service, is read there: in a real answer, or in that system's source. A value you could not read there is a hole, as a clause without a row is, so read it or word the rule so that it does not turn on it.
+- **Stand-ins.** A double for an outside command knows each call of the rule word for word and fails the row on any other. One that answers every call stays green when a call changes.
 - **The walk.** One command walks every row, and each finding so far is a row that is red on today's code.
 
 Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
@@ -72,7 +74,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back: the command that walks it, its row count, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
```
