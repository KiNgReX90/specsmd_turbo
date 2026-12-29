# Handoff: an item that missed three reviews is asked about without a rule and without a set, and it is the only ask it gets

`S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`. Read and tried at `c915d56c`, whose code is that of `06d960a5`.

## What is wrong

1. **The ask at miss 3 owes a decision alone.** `nextLine` in `S/run-review-ladder.cjs` (145 to 150) asks the Opus Oracle for the rule that ends a kind, the set that proves it and the way back for a hole, but only when the last review wrote `repeat: true`. An item that gets there by three misses is asked for a decision, and `agents/oracle/agent.md:48` opens its section on the same condition. A test holds it so: `an oracle asked for its misses alone owes no set`.
2. **That item gets no other ask.** Its next miss is miss 4, and there the ladder ends at the user. So the one ask with the weakest order is the last one before a person has to look.
3. **A reason in words is enough for what an answer leaves as it is.** The `set` field (`agents/oracle/agent.md:80`) takes "what it leaves out and why that cannot break the rule". Line 59 of the same file calls a clause without a row a hole. A reason to leave something is such a clause, and nobody has to try to break it.

## Evidence

- **One item, 2026-12-29, on `9a4f7c39`:** `srl-a-yarn-monorepo-leaves-its-development-packages-out`. The answer of 15:36Z gave three new checks and left nine things as they are, each with a reason, after 106,550 made texts with no miss. The fourth review (17:12Z) had three majors, all marked `repeat: true`. Two of the nine reasons were false:
  - "A request that no row answers keeps the whole lock". In Yarn 1 the one workspace of that name answers it. The Yarn 1 project of the walk had no workspace.
  - "The callers refuse what the reader lets through". A `#` behind a no-break space hides a dependency line.
  - The third major was a limit in bytes that a row of empty files never reaches.
- **What it cost:** 1.6 hours to the next ask, and that ask again for more than 1.5 hours at effort `max`.
- **How often an item gets there:** in the closed ledger of the first host 39 of 599 items missed three reviews or more, and 15 of those 39 missed a fourth. The ledger does not say which of them had an ask with a rule, so this counts how often the rung is reached and not what this row saves.

## How to fix

The diff below does all of it, but for the one sentence named under "Decided".

1. **Every ask of the ladder names the rule and the set.** With a repeated finding it is the rule that ends the repeated kind, and else the rule that ends the kind behind the findings of those reviews. The way back for a hole stands in both.
2. **The section "A finding that came back" opens for an item that missed its reviews too**, and gets two points:
   - What an answer leaves as it is rests on a reason, and that reason is a clause. Its row is the case that would make it false, run and read.
   - The bad forms of a text somebody else writes cannot be listed. The rule says what is let in, read from the program that writes the text, and is asked of the whole text.
3. **The `set` field gives with each thing left out the case that would break its reason, and what that case gave.** The line of the ladder sends an answer back whose reason no row tried to break.

## The tests

- The ladder's own case for miss 3 turns round: an item asked about for its misses alone owes the rule, the set and the way back. It is red on the old line and green on the new one. This is the one pin that changes its meaning, and it is named here so that nobody takes it for a loosened one.
- The line for a repeated finding, at 0, 1, 2 and 3 misses, holds the added clause.
- The text checks of `agents/oracle/agent.md` hold the two new points and the new condition of `set`.

Run on the diff: seven script suites with 101 tests, and the text checks of three unit files with 204, all green. The whole suite did not run on it. It was not tried on a real ask, so nobody has seen yet how an answer with such a set reads.

**Decided, with what was weighed against it:**

- **The ladder still ends at miss 4.** The head of `S/run-oracle-route.cjs` says that a question whose answer did not hold is asked once more at effort `max`, while an item first asked at miss 3 goes to the user. Both stay. The end of the ladder is there so that somebody else looks after four misses, and who looks may still order that second ask. Change one thing only: that head says that the end of the ladder goes before it.
- **An ask with a set takes longer than one without.** That is accepted. A fourth miss costs a build, two reviews and another ask.

**Does any check run on less.** No. An ask owes more than before, and nothing it owed falls away.

**What a host does until then.** The session that sends the ask adds the sentence itself: "for the rule that ends the kind behind those findings and the set that proves it, and with each thing you leave as it is the case that would make your reason false, run."

## The diff

```diff
diff --git a/src/__tests__/unit/inferno/inferno-flow.test.ts b/src/__tests__/unit/inferno/inferno-flow.test.ts
index 428eeda..24b76a9 100644
--- a/src/__tests__/unit/inferno/inferno-flow.test.ts
+++ b/src/__tests__/unit/inferno/inferno-flow.test.ts
@@ -360,7 +360,9 @@ describe('inferno flow', () => {
     expect(section).toMatch(/Build the set from the rule, never from the findings/);
     expect(section).toMatch(/A clause without a row is a hole/);
     expect(section).toMatch(/The set binds the builder's proof and never the reviewer/);
-    expect(agent).toMatch(/^ {2}set: only when a finding came back: /m);
+    expect(agent).toMatch(/^ {2}set: only when a finding came back or the item missed its reviews: /m);
+    expect(section).toMatch(/A reason nobody tried to break is a hole/);
+    expect(section).toMatch(/Word it as what is let in, read that from the program that writes the text/);
   });
 
   // A proof that rests on a guess about another system, or on a double that answers every call, proves nothing.
diff --git a/src/flows/inferno/agents/oracle/agent.md b/src/flows/inferno/agents/oracle/agent.md
index 5ef696e..aed4182 100644
--- a/src/flows/inferno/agents/oracle/agent.md
+++ b/src/flows/inferno/agents/oracle/agent.md
@@ -45,9 +45,11 @@ Nobody builds here. A session that holds a `direct:` block from the planner disp
 
 ## A finding that came back
 
-When the question says that a finding repeats an earlier round, your decision is the rule that ends its kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
+When the question says that a finding repeats an earlier round, or that the item missed its reviews, your decision is the rule that ends the kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
 
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
+- **What you leave as it is.** Each such thing rests on a reason, and the reason is a clause of your decision. Its row is the case that would make it false, run and read. A reason nobody tried to break is a hole.
+- **A text somebody else writes.** The forms of a file, a header or a folder that comes from a stranger cannot be listed, so a rule that refuses the bad ones at the places you know ends no kind. Word it as what is let in, read that from the program that writes the text, ask it of the whole text where it comes in, and give all else the safe answer. A random walk with no miss speaks only for the shapes it can make, so the set names those.
 - **Every source.** Where the rule picks from many, such as every open session or the newest record, search the code and the documents for all that makes or changes one. Each is a row, also one the rule cannot see from where it looks.
 - **The way in.** A rule holds only for who reaches it. For each event that calls for it, a row names the call, the hook or the line that leads there from where the caller or the reader stands at that moment. An event with no way in is a hole.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
@@ -77,7 +79,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back or the item missed its reviews: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out, each with the case that would break its reason and what that case gave
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
index b16e9a7..166d328 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.cjs
@@ -142,14 +142,12 @@ function nextLine(id, item, config, at) {
       : `${id} missed ${next.misses} reviews, so `;
     const to = next.fresh ? `a fresh ${next.builder} builder with every finding so far` : `the warm ${next.builder} builder as a correction`;
     // A kind that came back ends with a rule, and only a set built from that rule shows that it does (agents/oracle/agent.md).
-    const repeat = item.review_weight === 'repeat';
-    const rule = repeat ? ', for the rule that ends the repeated kind and the set that proves it' : '';
-    const send = repeat
-      ? 'a clause of that rule with no row in the set or resting on a value from outside that was not read there, or a source or a way ' +
-        'into the rule that the set does not name, goes back to the same oracle, then its'
-      : 'its';
-    return `next ${label}: ${why}ask it about ${id} with every finding so far${rule}${at ? askedBefore(at.tree, at.intent, id) : ''}; ` +
-      `${send} decision goes to ${to}, ${loop}`;
+    // An item asked about for its misses alone owes the same: the next miss ends the ladder at the user, so this is its one ask.
+    const kind = item.review_weight === 'repeat' ? 'the repeated kind' : 'the kind behind those findings';
+    return `next ${label}: ${why}ask it about ${id} with every finding so far, for the rule that ends ${kind} and the set that proves it` +
+      `${at ? askedBefore(at.tree, at.intent, id) : ''}; a clause of that rule with no row in the set or resting on a value from outside ` +
+      'that was not read there, a source or a way into the rule that the set does not name, or a reason to leave something as it is that ' +
+      `no row tried to break, goes back to the same oracle, then its decision goes to ${to}, ${loop}`;
   }
   if (next.fresh && next.actor === 'escalate') {
     return `next ${label}: a fresh builder takes ${id} over with every finding so far, reproduces what still fails, names its root ` +
diff --git a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
index 99a8ec8..cd9d24c 100644
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-review-ladder.test.cjs
@@ -102,11 +102,12 @@ test("a repeated finding asks the oracle for the rule that ends its kind and the
   const item = (misses, weight) => ({ complexity: "medium", review: "fix", review_tier: "escalate", review_misses: misses, review_weight: weight });
   for (const misses of [0, 1, 2, 3]) {
     const line = nextLine("a-one", item(misses, "repeat"), {});
-    assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it; a clause of that rule with no row in the set or resting on a value from outside that was not read there, or a source or a way into the rule that the set does not name, goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
+    assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it; a clause of that rule with no row in the set or resting on a value from outside that was not read there, a source or a way into the rule that the set does not name, or a reason to leave something as it is that no row tried to break, goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
   }
   const missed = nextLine("a-one", item(3, "serious"), {});
-  assert.match(missed, /ask it about a-one with every finding so far; its decision goes to/);
-  assert.doesNotMatch(missed, /repeated kind|row in the set/, "an oracle asked for its misses alone owes no set");
+  assert.match(missed, /ask it about a-one with every finding so far, for the rule that ends the kind behind those findings and the set that proves it; a clause of that rule with no row in the set/);
+  assert.match(missed, /or a reason to leave something as it is that no row tried to break, goes back to the same oracle, then its decision goes to the warm escalate builder/,
+    "the ask at miss 3 is the only one the item gets, so its answer owes the set too");
 });
 
 test("the ladder reads the weight of the last fix review", () => {
diff --git a/src/flows/inferno/commands/inferno-oracle.md b/src/flows/inferno/commands/inferno-oracle.md
index 96f3eff..851dd76 100644
--- a/src/flows/inferno/commands/inferno-oracle.md
+++ b/src/flows/inferno/commands/inferno-oracle.md
@@ -45,9 +45,11 @@ Nobody builds here. A session that holds a `direct:` block from the planner disp
 
 ## A finding that came back
 
-When the question says that a finding repeats an earlier round, your decision is the rule that ends its kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
+When the question says that a finding repeats an earlier round, or that the item missed its reviews, your decision is the rule that ends the kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
 
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
+- **What you leave as it is.** Each such thing rests on a reason, and the reason is a clause of your decision. Its row is the case that would make it false, run and read. A reason nobody tried to break is a hole.
+- **A text somebody else writes.** The forms of a file, a header or a folder that comes from a stranger cannot be listed, so a rule that refuses the bad ones at the places you know ends no kind. Word it as what is let in, read that from the program that writes the text, ask it of the whole text where it comes in, and give all else the safe answer. A random walk with no miss speaks only for the shapes it can make, so the set names those.
 - **Every source.** Where the rule picks from many, such as every open session or the newest record, search the code and the documents for all that makes or changes one. Each is a row, also one the rule cannot see from where it looks.
 - **The way in.** A rule holds only for who reaches it. For each event that calls for it, a row names the call, the hook or the line that leads there from where the caller or the reader stands at that moment. An event with no way in is a hole.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
@@ -77,7 +79,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back or the item missed its reviews: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out, each with the case that would break its reason and what that case gave
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
```
