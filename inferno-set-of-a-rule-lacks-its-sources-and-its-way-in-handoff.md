# Handoff: the set that proves a rule starts from what the rule sees, so a source elsewhere and a reader whom no line brings there have no row

Row 0fy, at main `09172333`, here the tip. `S/` is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts`. It is the third of its kind. Rows 0ec and 0ee wrote the section "A finding that came back" and are built.

## What is wrong

That section (`src/flows/inferno/agents/oracle/agent.md:46`) tells the Opus Oracle how to build the set that proves its rule. It takes every value, the order in time, the outcome, what comes from another system, the stand-ins and the walk. Each of these starts from the names that the rule reads. Two questions come before that, and no line asks them:

1. **Where can a member come from.** A rule that picks the best or the newest of many is right only over all of them. When the set is drawn from the place where the rule looks, a member that is made elsewhere has no row.
2. **Who gets to the rule, and from where.** A person or a caller has to reach the line that holds the rule. When no line leads there after one of the events, the rule is right and nobody follows it.

The `set` key of the answer asks what the set leaves out "and why that cannot break the rule". Today "the rule does not see it" passes as such a reason.

The line that `run.cjs` prints to the asker (`S/run-review-ladder.cjs:148`) sends back a clause without a row and a value that nobody read. It names neither of these two.

## Evidence

The first host, Omega, 28 December 2026, intent `a-product-added-late-to-maintain-is-kept-from-the-next-renewal`, item `mkr-a-key-by-hand-carries-the-products-that-stay`. Times are UTC.

The item writes a page that tells one person what to do when a customer's key that had stopped works again. Two review rounds found it wrong in the same way, so `run.cjs` sent it to an Opus Oracle.

- The question was good. It asked for the closed set, gave nine axes and said "Correct and complete them".
- The answer took 54 minutes, from 02:54 to 03:48. It gave a rule, 34 rows, and a walk over 973,592 states that was green. Round three, on record at 04:04, brought two majors, both marked `repeat`. Its readers walked the rows again first, and those were right.
- **A source.** The rule takes the best of all keys of the customer, and looks for them in the lists of one outside system. A key that a person makes by hand stands in none of those lists. The page then names an older key, and the customer who enters it loses what he paid for.
- **The fact was in hand.** Seven seconds after its start the agent had read on the page itself that the service behind it "sees nothing of this sale", and in the item's spec that a person also sells that way, with a key he makes by hand. The tool that makes those keys is one of the item's own files. Nothing asked for a row.
- **The answer named one more source and left it out.** Its whole reason was that those records are not in the list the rule reads. That is why it breaks the rule.
- **A way in.** The answer gave one more place on the page a line that tells the customer about his key. After the event it is for, no line sends the person there: the opening and the list that lead to it name the lost case, and not the won one.
- A finding of round one was of this same kind, a passage that no earlier line named. The section asks for a row for each finding so far. The answer lists the findings that are rows, and this one is not among them.

The section reached the two machines that run the sessions on 26 December at 04:10. Since then they put five questions to an Opus Oracle. This one alone had to be asked twice. Its second question names the two axes that were missing, and the session had to name both by itself.

It cost the round that found it, 10 minutes, and a second ask. That one began at 04:06 and was not back at 04:53.

## How to fix

1. **Two bullets in the section**, right after "Every value", since they decide what the rows are: "Every source" and "The way in".
2. **One sentence where the answer is read before the return.** That the rule does not see a case is no reason to leave it out.
3. **The `set` key names the search that found the sources**, so the asker can run it.
4. **The ladder's line** sends back a source or a way in that the set does not name. The same Opus Oracle completes its answer while it is warm, so it costs no second ask and no review round.

`agents/oracle/agent.md` and the body of `commands/inferno-oracle.md` take the same words, since a unit test holds them equal. Neither has a word ceiling in `text-budget.test.ts`.

**What it costs.** 118 words in that text, and a longer answer on a finding that came back.

**What it does not do.** No script can tell that a set is whole. It stays a reading, once by the one who answers and once by the asker.

**Does any check run on less.** No.

**What would show that it works.** Ask the first question of this item again with the new text. Its set must hold a row for a key made by hand, and one for the event that no line leads from. The words were not tried on an Opus Oracle.

Tried with the diff below. The new unit test and the ladder's case are red at the tip and green with it. `text-budget.test.ts` is green too. On one tree with all open diffs 148 test files are green, 1,822 cases. The rest of the suite did not run with it.

```diff
--- a/src/__tests__/unit/inferno/inferno-flow.test.ts
+++ b/src/__tests__/unit/inferno/inferno-flow.test.ts
@@ -371,6 +371,15 @@ describe('inferno flow', () => {
     expect(text).toMatch(/^ {2}set: .*each value from outside with the place you read it/m);
   });
 
+  // A set drawn from where the rule already looks lacks what comes from elsewhere, and whoever no call or line brings to the rule.
+  it.each(['agents/oracle/agent.md', 'commands/inferno-oracle.md'])('%s has the set name every source the rule picks from and the way in for each event', (file) => {
+    const text = readFileSync(path.join(INFERNO, file), 'utf8');
+    expect(text).toMatch(/^- \*\*Every source\.\*\* .*also one the rule cannot see from where it looks\./m);
+    expect(text).toMatch(/^- \*\*The way in\.\*\* .*An event with no way in is a hole\./m);
+    expect(text).toMatch(/That the rule does not see a case is no reason to leave it out\./);
+    expect(text).toMatch(/^ {2}set: .*the search that found its sources/m);
+  });
+
   // It never edits: a fix-now block goes to the builder tier, after the oracle's
   // decision when the block says hard (2026-09-10). No editing tool is on the
   // list, and the constraint fences the rest.
--- a/src/flows/inferno/agents/oracle/agent.md
+++ b/src/flows/inferno/agents/oracle/agent.md
@@ -48,13 +48,15 @@ Nobody builds here. A session that holds a `direct:` block from the planner disp
 When the question says that a finding repeats an earlier round, your decision is the rule that ends its kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
 
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
+- **Every source.** Where the rule picks from many, such as every open session or the newest record, search the code and the documents for all that makes or changes one. Each is a row, also one the rule cannot see from where it looks.
+- **The way in.** A rule holds only for who reaches it. For each event that calls for it, a row names the call, the hook or the line that leads there from where the caller or the reader stands at that moment. An event with no way in is a hole.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
 - **The outcome.** What must hold after a row is computed from the rule, never from the code it judges, and it is read where the case ends, never at one call on the way.
 - **From outside.** What the rule takes from another system, such as a status, an exit code or an answer of a service, is read there: in a real answer, or in that system's source. A value you could not read there is a hole, as a clause without a row is, so read it or word the rule so that it does not turn on it.
 - **Stand-ins.** A double for an outside command knows each call of the rule word for word and fails the row on any other. One that answers every call stays green when a call changes.
 - **The walk.** One command walks every row, and each finding so far is a row that is red on today's code.
 
-Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
+Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. That the rule does not see a case is no reason to leave it out. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
 
 ## Verdicts
 
@@ -75,7 +77,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
--- a/S/run-review-ladder.cjs
+++ b/S/run-review-ladder.cjs
@@ -145,7 +145,8 @@ function nextLine(id, item, config, at) {
     const repeat = item.review_weight === 'repeat';
     const rule = repeat ? ', for the rule that ends the repeated kind and the set that proves it' : '';
     const send = repeat
-      ? 'a clause of that rule with no row in the set, or resting on a value from outside that was not read there, goes back to the same oracle, then its'
+      ? 'a clause of that rule with no row in the set or resting on a value from outside that was not read there, or a source or a way ' +
+        'into the rule that the set does not name, goes back to the same oracle, then its'
       : 'its';
     return `next ${label}: ${why}ask it about ${id} with every finding so far${rule}${at ? askedBefore(at.tree, at.intent, id) : ''}; ` +
       `${send} decision goes to ${to}, ${loop}`;
--- a/S/run-review-ladder.test.cjs
+++ b/S/run-review-ladder.test.cjs
@@ -102,7 +102,7 @@ test("a repeated finding asks the oracle for the rule that ends its kind and the
   const item = (misses, weight) => ({ complexity: "medium", review: "fix", review_tier: "escalate", review_misses: misses, review_weight: weight });
   for (const misses of [0, 1, 2, 3]) {
     const line = nextLine("a-one", item(misses, "repeat"), {});
-    assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it; a clause of that rule with no row in the set, or resting on a value from outside that was not read there, goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
+    assert.match(line, /ask it about a-one with every finding so far, for the rule that ends the repeated kind and the set that proves it; a clause of that rule with no row in the set or resting on a value from outside that was not read there, or a source or a way into the rule that the set does not name, goes back to the same oracle, then its decision goes to the warm escalate builder as a correction, then commit/);
   }
   const missed = nextLine("a-one", item(3, "serious"), {});
   assert.match(missed, /ask it about a-one with every finding so far; its decision goes to/);
--- a/src/flows/inferno/commands/inferno-oracle.md
+++ b/src/flows/inferno/commands/inferno-oracle.md
@@ -48,13 +48,15 @@ Nobody builds here. A session that holds a `direct:` block from the planner disp
 When the question says that a finding repeats an earlier round, your decision is the rule that ends its kind, and `set` is the proof that it does. Build the set from the rule, never from the findings:
 
 - **Every value.** Take each name the rule reads and each thing it keeps from one event to the next, with every value it can hold. A clause or an exemption that your own decision adds is one of them.
+- **Every source.** Where the rule picks from many, such as every open session or the newest record, search the code and the documents for all that makes or changes one. Each is a row, also one the rule cannot see from where it looks.
+- **The way in.** A rule holds only for who reaches it. For each event that calls for it, a row names the call, the hook or the line that leads there from where the caller or the reader stands at that moment. An event with no way in is a hole.
 - **In time.** Where the rule keeps something, or where what it guards can be interrupted, a row is a sequence of events. Each event runs over all its values, up to the length where one more event brings no new state.
 - **The outcome.** What must hold after a row is computed from the rule, never from the code it judges, and it is read where the case ends, never at one call on the way.
 - **From outside.** What the rule takes from another system, such as a status, an exit code or an answer of a service, is read there: in a real answer, or in that system's source. A value you could not read there is a hole, as a clause without a row is, so read it or word the rule so that it does not turn on it.
 - **Stand-ins.** A double for an outside command knows each call of the rule word for word and fails the row on any other. One that answers every call stays green when a call changes.
 - **The walk.** One command walks every row, and each finding so far is a row that is red on today's code.
 
-Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
+Before you return, read your decision clause by clause and point at its rows. A clause without a row is a hole: add the row, or drop the clause. That the rule does not see a case is no reason to leave it out. The set binds the builder's proof and never the reviewer: a case that breaks the rule is a finding, whether the set holds it or not.
 
 ## Verdicts
 
@@ -75,7 +77,7 @@ oracle:
   because: two sentences, grounded in named files or measurements
   read: paths you read, comma separated
   measured: the command and what it showed, or none
-  set: only when a finding came back: the command that walks it, its row count, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
+  set: only when a finding came back: the command that walks it, its row count, the search that found its sources, each value from outside with the place you read it, and what it leaves out and why that cannot break the rule
   rejected:
     - the other reading, and why not, one line each
   send_to_user: only when verdict is user, the two sentences to send the user
```
