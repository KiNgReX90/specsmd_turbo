# Handoff: the case gate calls a case stale when it quotes a live sentence that holds a removed label's words, and only rewording the case away from the screen's words clears it

Row 0dc. Met on the first host by the Alpha session of intent `the-inventory-wears-signal-arc` on 2026-12-11 at an item's `integrate`, on the build at `e16eb920` (0.1.85), whose `S/run-cases.cjs`, `S/run-cases-blocks.cjs`, `S/run-real-app.cjs` and `S/run-real-app-keys.cjs` the tip holds unchanged. Reproduced on Alpha on 2026-12-11 on the host's own commits and with the test below.

Met again on 2026-12-14 by the Delta session of `the-first-start-wears-signal-arc`, on the build at `915c1677`, whose four scripts named above the tip `d94996ea` still holds unchanged. There the row's own workaround, the reword on the intent's branch, led into a red of the host's real-app lane that no run could clear (point 4).

`S/` below is `src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/`.

## What is wrong

1. **The two sides of the stale rule read a label by two rules.** `goneKeys` (`S/run-real-app.cjs:199-229`) calls a removed label gone unless a screen source at the range end declares it (`declared`, `S/run-real-app-keys.cjs:106-130`) or quotes it whole (`pattern`, `:140`). Both readings are exact and case-sensitive. `staleCases` (`S/run-cases.cjs:118-127`) then finds the gone label in a case with `labelPattern` (`S/run-cases-blocks.cjs:110-113`), which matches its words in any case, wrapped or not, anywhere in the block. So the rule asks whether a source still shows the exact text, and answers with whether the case holds the words. A case that quotes a live sentence holding those words reads stale.
2. **No answer clears such a hit.** `staleCases` reads no `Cases:` line and no edit, `unanswered` leaves every stale id out (`S/run-cases.cjs:240`), and the refusal says "a Cases line never answers one" (`:254`). An edit answers only when it takes the words out of the block. A case that quotes the screen's live sentence therefore has one way on, which is to say it in words the screen does not show.
3. **A case-sensitive `labelPattern` is no fix.** The match across case is meant (`S/run-cases-blocks.cjs:106-109`) and pinned by "a case naming a removed label is stale, matched across case, and a Cases line never answers it" (`S/run-cases.test.cjs:174`). It would also still flag a live sentence that opens with the label's words in the label's own case.
4. **The one way on is an edit of the case, and a host may read any edit as a changed claim.** Since no `Cases:` line answers a stale hit (point 2), the session must change the case block in its own range. A host may ask a red first of every test of a case whose block the branch changed. The first host does: a changed `### TC-NNN` block "asks a red first of every test that carries the case" (`scripts/integration-red-first.mjs:33`), read against `git merge-base <base> HEAD` (`scripts/integration-lane-plan.mjs:77`). A block reworded only for words keeps its tests unchanged and green on the base binary, so that red can never be shown, and every verify-item and the smoke lane read NOT RED FIRST. The flow's gate refuses the case unless it is edited, and the host's lane refuses the edit, so the session stands between two refusals with no call of its own that passes both.

## Evidence

- **The session's FLOW line**, its outbox #15 (`~/dev/intent-mail/outbox.log` on Delta, line 715), 2026-12-11 at 02:50:50Z, verbatim: "FLOW run-cases staleCases: labelPattern (run-cases-blocks.cjs:112) matches a removed label case-insensitively, while goneKeys (run-real-app.cjs:199-229) calls a label live only when screen source quotes it with its case, so removing the chip label "Cannot be checked" flagged TC-075, TC-176 and TC-221, which quote Watch's live sentence "N cannot be checked." (en.ts watch.coverage.cannot.*). A Cases line or an edit elsewhere in the block never clears a stale hit. Fix: give goneKeys and labelPattern one case rule, or keep a label live when any catalogue string still holds its words. Worked around at 0e03f8f3c by rewording the three cases; TC-280 was truly stale and now names Needs its version."
- **The refusal.** The session's `integrate` run `integrate18-20261211T024819Z` on Alpha started at 02:48:19Z, folded main and ended with exit 2 after 7 s. Its log (`~/dev/intent-mail/sessions/inv2/runs/integrate18-20261211T024819Z.log`) holds four lines `stale TC-075|TC-176|TC-221|TC-280 in integration/TEST-CASES.md names label "Cannot be checked" that the range removed` and the answer line of `S/run-cases.cjs:254`.
- **The removed label.** The item's commit `422dfda71` took `'sbom.components.filter.unchecked': 'Cannot be checked',` out of `src/lib/i18n/en.sbom-manual.ts`, the inventory's filter chip. At `1e3d2e85a`, the range end, no screen source declares or quotes "Cannot be checked".
- **The live sentences that hold its words**, read at `1e3d2e85a` over the quoted strings and element texts of all 1,119 screen sources: `src/lib/i18n/en.watch-register.ts:106` (`'watch.coverage.cannot.one': '1 cannot be checked.'`), `:107` (`` `${n(count)} cannot be checked.` ``) and four sentences of `src/lib/i18n/en.inventory.ts:21-28` ("This component cannot be checked for known vulnerabilities ..."). The first two are Watch's coverage count, and the host's tests pin them as the screen shows them (`integration/lib/watch-at-rest.mjs:81`, `integration/corpus-watch.test.mjs:212`).
- **The four cases.** TC-075 (`integration/TEST-CASES.md:1458`), TC-176 (`:3095`, twice) and TC-221 (`:3169`) name Watch's count of components that cannot be checked. TC-280 (`:4454`) said the inventory shows two components "among the components that cannot be checked", which named the gone chip, and it was truly stale.
- **The way on**, from the session's transcript: at 02:50:36Z its commit `0e03f8f3c` replaced "(that) cannot be checked" with "no check can use" in the three cases, and nothing else in them. It rewrote TC-280 to "in Needs its version" and carried `Cases: TC-075 TC-176 TC-221 TC-280`. The next `integrate` started at 02:50:58Z and still ran its commands at 03:04Z, past the case gate that had refused the one before in 7 s.
- **Reproduced on the host's commits**, on Alpha on 2026-12-11 at 02:58Z, with the host's installed scripts at `e16eb920` (the same scripts tree, `0677b032`, the session ran) over an isolated shared clone of the host's repo, with the config of `1e3d2e85a`. `cases --range 24844caf7..1e3d2e85a` exits 2 in 2.5 s with the same four stale lines. `cases --range 24844caf7..0e03f8f3c` exits 0.
- **Reproduced on the flow's own fixture**, on Alpha on 2026-12-11 at 03:02Z, against a copy of the tip's `S/`. The test below, added to `S/run-cases.test.cjs` beside its rule 1 tests, passes there and pins the defect:

```js
// Row 0dc on e16eb920: a removed label whose words a live sentence still holds makes every case that
// quotes that sentence stale, and neither a Cases line nor an edit elsewhere in the block answers it.
const WATCH = (entries) => `export default {\n${entries.map(([key, text]) => `\t'${key}': '${text}',\n`).join("")}};\n`;
const QUOTES = `${CASES}
### TC-104 The coverage count
Open Watch and read the row under the head.

**Expected:** the row says 1 cannot be checked.
`;

test("a case quoting a live sentence that holds a removed label's words reads stale, and no answer clears it", () => {
  const fixture = repo(CONFIG, {
    "integration/TEST-CASES.md": QUOTES,
    "src/lib/i18n/en.watch.ts": WATCH([["watch.filter.unchecked", "Cannot be checked"], ["watch.coverage.cannot.one", "1 cannot be checked."]]),
  });
  land(fixture, { "src/lib/i18n/en.watch.ts": WATCH([["watch.coverage.cannot.one", "1 cannot be checked."]]) }, "Cases: TC-104");
  const red = check(fixture);
  assert.equal(red.code, 2, red.out + red.err);
  assert.match(red.out, /^stale TC-104 in integration\/TEST-CASES\.md names label "Cannot be checked" that the range removed$/m);
  assert.deepEqual(payload(fixture).stale, [{ case: "TC-104", file: "integration/TEST-CASES.md", key: "Cannot be checked" }]);

  land(fixture, { "integration/TEST-CASES.md": QUOTES.replace("read the row under the head", "read the coverage row under the head") }, "Cases: TC-104");
  assert.deepEqual(ids(payload(fixture).stale), ["TC-104"], "an edit elsewhere in the block keeps it stale");
});
```

The second meeting, the first host's Delta, intent `the-first-start-wears-signal-arc`, build `915c1677`. Times UTC.

- **The session's line**, its outbox #4 (`~/dev/intent-mail/outbox.log` on Delta, line 887), 2026-12-14 at 23:10:57Z, verbatim from its start: "HOST defect for test-manager, blocks item 2's real-app prove in about 2 h: removing walkthrough.confirm.skip ('Skip it') made run.cjs cases flag TC-138 stale on prose ('Vulnerability checks skip it', case-insensitive match, same as FLOW #15 of the-inventory-wears-signal-arc); per row 0dc I reworded only those words (5604a413f, Cases: TC-138), but scripts/integration-red-first.mjs now asks a red first of TC-138's three multi-product tests, which pass on base by construction, so every verify-item and the gate's smoke lane read NOT RED FIRST."
- **The reword**, `5604a413f`, 23:10:46Z: one line of the TC-138 block in `integration/TEST-CASES.md`, "skip it" to "leave it out", nothing else. The removed label is the walkthrough's confirm button, which the block never names. The block's three tests in `integration/multi-product.test.mjs` hold neither wording in an assertion.
- **Measured by the host's oracle** in a throwaway shared clone, with the host's real red-first set and the real case gate: the intent's tip against main asks 11 tests red first, 3 of them TC-138's, because "case TC-138 changed"; the intent before the reword asks 8 and the case gate refuses the range with `stale TC-138 in integration/TEST-CASES.md names label "Skip it" that the range removed`; the intent with the reword landed on main first and folded asks 8, none of TC-138, and the case gate answers both ranges.
- **The host's way on**, decided by a Fable oracle (Fable 5.2, effort xhigh): the reworded line lands on main alone, as `18cd038da` at 23:19:40Z with a `Cases: TC-138` line and a `Reworded:` line the lead signs, and the intent folds main, so its merge base already holds the new words and its own range changes no case block. The host wrote four standing terms for such a reword until this row is built.

## Hours

About 2.5 min of the orchestrator's wall time on Alpha on 2026-12-11, from the refusal at 02:48:26Z to the next `integrate` at 02:50:58Z, for all four cases, TC-280's true edit among them. The larger cost is in the cases. Three of them now name Watch's count in words the screen does not show, while the tests that prove them still read "N cannot be checked." Every case that quotes a live sentence meets this again whenever a removed label's words sit inside that sentence.

2026-12-14 on Delta: no walk lost, since the session saw the red about 2 h before item 2's prove. The cost was a Fable oracle at effort xhigh, the lead's read and its landing on main, 9 min from the line to `18cd038da`, and one more fold for the intent. Each later reword pays the same on a host that asks a red first of a changed case.

## How to fix

Decided by the oracle on 2026-12-24. An earlier form of this fix had a `Cases:` line answer such a hit. It is dropped, since it can hide a stale case: the first host's commit `0e03f8f3c` carried `Cases: TC-075 TC-176 TC-221 TC-280`, and that line alone would have passed TC-280, which was truly stale.

1. **A stale hit gets an answer of its own.** It stays stale until the case is edited, or until a commit in the range says `Case-words: TC-138 "Skip it"`. It is a git trailer, so it stands beside `Cases:` and `Item:` in the message's last paragraph. A spelling with a space would take those `Item:` trailers away from git there, and `trailerItems` (`S/run-sibling.cjs:38`) reads them (run on git 2.43.0 on Alpha on 2026-12-24). The line claims that this case only shares these words, for that one id and that one label. It answers nothing else, and a `Cases:` line still never answers a stale case. `trailers` (`S/run-cases-blocks.cjs:88`) reads such lines into pairs of id and label, and the stale list leaves an answered pair out (`S/run-cases.cjs:232`).
2. **Rule 2 skips the same pair.** The removed label is also a label that a changed source line declares, so with the stale hit gone the label loop of `reachedCases` (`S/run-cases.cjs:163-167`) still refuses the case: `unanswered TC-104 ...: names label ... a changed source line declares`. It leaves out the pair too. Any other reason the range reaches the case still needs a `Cases:` line, such as a change of its own test.
3. **The refusal prints the line.** Under each stale case stands the line that answers it, ready to copy, after the choice to edit. Where a source string still holds the label's words, the stale line names that file and line, as `which src/lib/i18n/en.watch.ts:2 still holds`, so the author sees why. A string here is a quoted string or an element text of a source `goneKeys` already reads at `to`, the parts `finder` splits a line into (`S/run-real-app-keys.cjs:197-203`). The scan only names the string and decides nothing. Over the host's main at `1e3d2e85a` it finds six strings among 218,455 quoted parts of 1,119 sources, in about 1.05 s, measured on Alpha.
4. **A block that quotes the label names the control.** When the block holds the label alone between quotation marks, backticks or asterisks, in the label's own letter case, only an edit answers. The pair is then left out of neither list.
5. **The reviewers are given each such line.** The orders to a reviewer name `git diff <range>` (`agents/reviewer/agent.md:17`), which shows no commit message, and the line often comes after the item's review. So the item's contract dispatch (`lensDispatch`, `S/run-review.cjs:145-181`) and the intent dispatch (`dispatch`, `S/run-intent-review.cjs:72-111`) print one line for each `Case-words:` line in a commit of their range that the base does not hold: `case-words TC-138 "Skip it": claims this case names nothing the range removed; read that block, a false claim is a finding`. No role text changes.
6. **A line the intent review never read makes that review owed again.** A commit that only carries the line changes no file, so today a recorded review still binds the tree and nobody is sent the claim. `reviewCurrent` (`S/run-intent-owed.cjs:151-157`) is the one place both `intentReviewState` (`:194`) and the review call itself (`S/run-intent-review.cjs:227`) ask. It also reads the messages of the commits after the review's recorded `commit`, leaving out what the base holds (`baseRefs`, `S/run-intent-fold.cjs:23`). One `Case-words:` line there makes the review owed, with a reason of its own: `a Case-words line came after the commit the review read, <commit>`. The gate, `green` and so ship refuse until it is read. The dispatch then reads from that commit to HEAD, so its reviewer gets the line of point 5.
7. **The header says it.** Rule 1 in the header of `S/run-cases.cjs` (`:10-11`) says that an edit or a `Case-words:` line for the id and the label answers it.

`goneKeys`, `labelPattern` and the real-app stale lines (`staleOf`, `S/run-real-app.cjs:233-246`) stay as they are. No case is reworded for its words alone, so a host that asks a red first of every changed case asks nothing here.

### The diff

Points 1, 2 and 6, and the intent dispatch's half of point 5. Points 1 and 2 are the oracle's of 2026-12-24, with the line spelled as a trailer. With the oracle's own form the flow's case and real-app tests passed, 69 of 69 with its probe cases. The two tests below ran on Alpha that day on scratch copies: both red on the tip `1eb4a145`, both green with this diff. No other test of the flow ran with the added part, so run those of the intent review, the gate and ship.

It does not hold yet: the printed answer line and the scan (point 3), the quoted label (4), the item's contract dispatch (5) and the header of `S/run-cases.cjs` (7).

```diff
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases-blocks.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases-blocks.cjs
@@ -84,7 +84,7 @@
   return found;
 }
 
-/** The ids and the `none` the `Cases:` lines of some commit messages name. */
+/** The ids and the `none` the `Cases:` lines of some commit messages name, and the id and label of each `Case-words:` line. */
 function trailers(messages) {
   const ids = new Set();
   let none = false;
@@ -98,7 +98,11 @@
       }
     }
   }
-  return { any, none, ids };
+  const words = new Set();
+  for (const message of messages) {
+    for (const match of message.matchAll(/^Case-words:[ \t]*(\S+)[ \t]+"(.+)"[ \t]*$/gm)) words.add(`${match[1]}\0${match[2]}`);
+  }
+  return { any, none, ids, words };
 }
 
 const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-cases.cjs
@@ -128,7 +128,7 @@
 }
 
 /** Rule 2: each case the range reaches, with the first reason it was reached. */
-function reachedCases(tree, from, to, settings, diff, state, isSource) {
+function reachedCases(tree, from, to, settings, diff, state, isSource, words = new Set()) {
   const reached = new Map();
   const reach = (id, why) => {
     if (state.ids.has(id) && !reached.has(id)) reached.set(id, why);
@@ -162,7 +162,7 @@
   }
   for (const file of state.full) {
     for (const block of file.now) {
-      for (const [key, pattern] of labels) if (pattern && pattern.test(block.text)) reach(block.id, `names label "${key}" a changed source line declares`);
+      for (const [key, pattern] of labels) if (pattern && !words.has(`${block.id}\0${key}`) && pattern.test(block.text)) reach(block.id, `names label "${key}" a changed source line declares`);
     }
   }
   if (keys.size === 0) return reached;
@@ -229,11 +229,11 @@
   const state = caseState(tree, from, to, settings, diff);
   const listed = lib.gitLines(tree, ['ls-tree', '-r', '--name-only', to]);
   const gone = realApp.goneKeys(tree, to, listed, diff, (file) => !isSource(file), isSource);
-  const stale = staleCases(state, gone);
   const answers = trailers(lib.git(tree, ['log', '--format=%B%x00', `${from}..${to}`]).split('\0'));
+  const stale = staleCases(state, gone).filter((entry) => !answers.words.has(`${entry.case}\0${entry.key}`));
   const answered = (id) => state.edited.has(id) || answers.ids.has(id);
   const staleIds = new Set(stale.map((entry) => entry.case));
-  const reached = reachedCases(tree, from, to, settings, diff, state, isSource);
+  const reached = reachedCases(tree, from, to, settings, diff, state, isSource, answers.words);
   // A case the brief names and the branch never wrote is unanswered too, so it is reached whether or not it exists.
   for (const id of options.proves || []) if (!reached.has(id)) reached.set(id, "the brief's Tester proves line names it");
   const fileOf = (id) => (state.full.find((file) => [...file.now, ...file.old].some((block) => block.id === id)) || state.full[0] || {}).path;
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-fold.cjs
@@ -104,4 +104,4 @@
     'and what calls them, not the rest of the base delta'];
 }
 
-module.exports = { foldBound, foldLines, isLedger, ownFiles };
+module.exports = { baseRefs, foldBound, foldLines, isLedger, ownFiles };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-owed.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-owed.cjs
@@ -25,7 +25,8 @@
 const { intentRecordCall, intentReviewCall, scanCall } = require('./run-call.cjs');
 const { resolveBase } = require('./run-intents.cjs');
 const { reviewOutside } = require('./run-config-gates.cjs');
-const { foldBound, isLedger, ownFiles } = require('./run-intent-fold.cjs');
+const { baseRefs, foldBound, isLedger, ownFiles } = require('./run-intent-fold.cjs');
+const { trailers } = require('./run-cases-blocks.cjs');
 const { reviewPath, sentBack } = require('./run-review-file.cjs');
 const { previousReview } = require('./run-review-delta.cjs');
 const { deferredItems } = require('./state-defer.cjs');
@@ -147,8 +148,30 @@
 const treeHolds = (tree, review) => review.tree === proofs.scopeHash(tree) ||
   (review.tree === proofs.scopeHash(tree, null, { skip: lib.inStandards }) && rulesHeld(tree, review));
 
-/** The review reads the tree as it stands, whole or with the kb the base synced left out. */
+/**
+ * Each `Case-words:` claim in the commits from `from` to HEAD that the base does not hold, as `[id, label]`.
+ * A commit that is gone, as after a rebase, bounds nothing, so every claim of the branch then counts.
+ */
+function caseWords(tree, config, from) {
+  const known = (ref) => ref && lib.git(tree, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { tolerate: true });
+  const held = [from, ...baseRefs(tree, resolveBase(config, null, tree))].filter(known);
+  const messages = lib.git(tree, ['log', '--format=%B%x00', 'HEAD', ...(held.length > 0 ? ['--not', ...held] : [])]);
+  return [...trailers(messages.split('\0')).words].map((pair) => pair.split('\0'));
+}
+
+/** What a reviewer is told of each such claim, which no diff shows. */
+const caseWordsLines = (tree, config, from) => caseWords(tree, config, from).map(([id, label]) =>
+  `  case-words ${id} "${label}": claims this case names nothing the range removed; read that block, a false claim is a finding`);
+
+/**
+ * The review reads the tree as it stands, whole or with the kb the base synced left out, and every
+ * `Case-words:` claim: one in a commit after the one it read changes no file, and no reviewer saw it.
+ */
 function reviewCurrent(tree, config, review) {
+  return treeCurrent(tree, config, review) && caseWords(tree, config, review.commit).length === 0;
+}
+
+function treeCurrent(tree, config, review) {
   if (treeHolds(tree, review)) return true;
   if (typeof review.tree_outside !== 'string') return false;
   const released = rulesHeld(tree, review) && outsideHashes(tree, config, true);
@@ -192,7 +215,9 @@
     return { rel, review: null, refused: Boolean(error.refused), owed: [...owed, sentBack(error, intentRecordCall(tree))] };
   }
   if (!reviewCurrent(tree, config, review)) {
-    owed.push(changedLine(review));
+    owed.push(treeCurrent(tree, config, review)
+      ? `a Case-words line came after the commit the review read, ${(review.commit || 'an unknown commit').slice(0, 7)}`
+      : changedLine(review));
   } else if (review.verdict !== 'clean') {
     owed.push(proofOwed(tree, intentId, review, config) || 'the review says fix and its findings are not fixed');
   }
@@ -261,6 +286,6 @@
 }
 
 module.exports = {
-  gateRefusal, intentFor, intentItems, intentReviewPath, intentReviewState, mergeOwed, outsideHash, parseFor, reviewCurrent,
+  caseWordsLines, gateRefusal, intentFor, intentItems, intentReviewPath, intentReviewState, mergeOwed, outsideHash, parseFor, reviewCurrent,
   scanOwed, scanPath, settledItems,
 };
--- a/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
+++ b/src/flows/inferno/agents/orchestrator/skills/orchestrate/scripts/run-intent-review.cjs
@@ -103,6 +103,7 @@
         ...deferred,
         ...(scanned ? [`  scan ${scan}`] : []),
         ...settled.map((entry) => `  settled ${entry.item} ${entry.range}`),
+        ...owed.caseWordsLines(tree, config, from),
         `  write ${rel}`,
       ]),
       `then ${recordStartCall(tree)} records it as its own process, and ${recordWaitCall(tree)} blocks on it`,
```

### Tests

The first, in `S/run-cases.test.cjs` after the test of the Evidence section, whose `WATCH` and `QUOTES` it uses:

```js
test("a Case-words line answers a stale hit for its one id and label, and a Cases line still never does", () => {
  const live = { "src/lib/i18n/en.watch.ts": WATCH([["watch.coverage.cannot.one", "1 cannot be checked."]]) };
  const landed = (files, body) => {
    const fixture = repo(CONFIG, {
      "integration/TEST-CASES.md": QUOTES,
      "src/lib/i18n/en.watch.ts": WATCH([["watch.filter.unchecked", "Cannot be checked"], ["watch.coverage.cannot.one", "1 cannot be checked."]]),
    });
    land(fixture, { ...live, ...files }, body);
    return check(fixture);
  };
  const line = 'Case-words: TC-104 "Cannot be checked"';
  const alone = landed({}, line);
  assert.equal(alone.code, 0, alone.out + alone.err);
  for (const body of ["Cases: TC-104", 'Case-words: TC-104 "Something else"\nCases: TC-104', 'Case-words: TC-101 "Cannot be checked"']) {
    const red = landed({}, body);
    assert.equal(red.code, 2, body);
    assert.match(red.out, /^stale TC-104 /m, body);
  }
  const own = landed({ "integration/settings.test.mjs": `${PROVING}\ntest('TC-104 the count', async () => {\n\tawait read('x');\n});\n` }, line);
  assert.equal(own.code, 2, own.out);
  assert.match(own.out, /^unanswered TC-104 .*its test block in integration\/settings\.test\.mjs changed$/m);
  // A trailer git reads: beside it in the last paragraph the commit keeps its item (run-sibling.cjs).
  const fixture = repo();
  land(fixture, {}, `Cases: TC-104\n${line}\nItem: a-one`);
  assert.equal(git(fixture.root, ["log", "-1", "--format=%(trailers:key=Item,valueonly)"]), "a-one");
});
```

The second, in `S/run-gate-review.test.cjs`:

```js
test("a Case-words line in a commit after the one the intent review read makes that review owed again, over that range", () => {
  const { fixture, tree } = opened();
  const claim = (dir, id) => git(dir, ["commit", "-q", "--allow-empty", "-m", "the answer", "-m", `Case-words: ${id} "Skip it"`]);
  claim(tree, "TC-101");
  intentReviewed(tree);
  assert.equal(gate(fixture, tree).code, 0, "a line the review read owes nothing");

  // Another landing's line comes in with the fold, and its own reviewer read it.
  claim(fixture.root, "TC-7");
  assert.equal(gate(fixture, tree).code, 0, "a line the base holds owes nothing");

  const read = git(tree, ["rev-parse", "HEAD"]);
  intentReviewed(tree);
  claim(tree, "TC-138");
  const red = gate(fixture, tree);
  assert.equal(red.code, 3, red.out + red.err);
  assert.match(red.out, /^intent review owed: a Case-words line came after the commit the review read, /m);
  assert.ok(JSON.parse(green(fixture, tree).out).owed.includes("review"));

  const sent = run(fixture, ["review", "--tree", tree]);
  assert.equal(sent.code, 3, sent.out + sent.err);
  assert.match(sent.out, new RegExp(`^ {2}range ${read.slice(0, 7)}[0-9a-f]*\\.\\.`, "m"));
  assert.match(sent.out, /^ {2}case-words TC-138 "Skip it": claims this case names nothing the range removed; /m);
  assert.doesNotMatch(sent.out, /TC-101|TC-7/);

  intentReviewed(tree);
  assert.equal(gate(fixture, tree).code, 0, "read once, it owes nothing more");
});
```

- The test of the Evidence section and the one at `S/run-cases.test.cjs:174` stay untouched and green: a `Cases:` line answers no stale case.
- A stale refusal prints `Case-words: TC-104 "Cannot be checked"` and names `src/lib/i18n/en.watch.ts` with the line of the string that still holds the words. For TC-101 of `:174` it names no such string.
- A block that holds `"Skip it"` in quotation marks stays stale beside `Case-words: TC-104 "Skip it"`, and an edit answers it.
- A runbook check (`rules: [stale]`) is answered by a `Case-words:` line that names its id.
- In the item's contract dispatch and in the intent dispatch, a range with such a commit prints the `case-words` line. The quality dispatch prints none. A range without one prints as today, and so does one whose only such commit came in with a fold of the base.

## Does any check run on less

The gate refuses less in one case: a stale hit gets an answer that is no edit. What it lets through is a deliberately false claim, for one id and one label. The reviewer who gets that line in the dispatch catches it, and so does the case's own test when it drives the control that is gone.

No claim of an intent ships unread. A direct build has no reviewer in the flow, so there the claim is its author's alone. One that comes after the item's review goes to the intent review, and one that comes after the intent review makes it owed again (point 6).

## Which part is the flow and which the host

All of it is the flow's. The host only names its case files, tests and sources (`.specs-inferno/config.yaml:111-120` at `1e3d2e85a`), and the rule and both of its readers are the flow's. The red first a changed case asks of its tests (`scripts/integration-red-first.mjs`) is the first host's own rule and stays as it is; nothing of it is for the builder of the row.

## Until it is built

When a stale line flags a case whose words only share a removed label's words, reword only those words in that case so it says the same thing without them, change nothing else in it, and name the case on the commit's `Cases:` line.

Where that reword goes depends on the host. On a host that asks a red first of every test of a changed case, as the first host does, the reword never goes on the intent's branch: it lands on the base alone, a commit of the cases file that changes only those words in that one block, and the intent folds the base. Its merge base then holds the new words and its range changes no case block, which the first host measured (11 tests asked red first before, 8 after, none of TC-138). The first host's lead lands such a commit under four standing terms its Fable oracle wrote on 2026-12-15. The builder's dispatch says so, since its own text orders the edit in the item: a stale case that only shares a removed label's words is named under `notes` and left as it stands. On a host that asks no such red, the reword on the branch with its `Cases:` line clears it as before.

A case that names the gone control itself is edited to what the screen shows now, on the branch, with its ordinary red first.
