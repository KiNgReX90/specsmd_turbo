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

1. **One reading for both sides of the stale rule.** In the case gate only, a gone label whose `labelPattern` matches a string that a screen source still holds at the range end is no stale hit. A string here is a quoted string or an element text on a line of a source `goneKeys` already reads at `to`, the parts `finder` splits a line into (`S/run-real-app-keys.cjs:197-203`), so a template literal counts and a comment does not. Over the host's main at `1e3d2e85a` that pass finds exactly the six strings above among 218,455 quoted parts of 1,119 sources, in about 1.05 s with the blob reads included, measured on Alpha. `goneKeys` and the real-app stale lines (`staleOf`, `S/run-real-app.cjs:233-246`) keep their exact reading, since a helper quotes a label whole.
2. **Such a hit is reached, not dropped.** It joins rule 2 with the line that still holds the words, as `unanswered TC-104 in integration/TEST-CASES.md: names the words of label "Cannot be checked" that the range removed, which src/lib/i18n/en.watch.ts:2 still holds`. An edit of the block in the range or a `Cases:` line naming the id answers it, as for every reached case. A stale-only file such as the host's runbook gets the same line and the same answers, though rule 2 reads no stale-only file today (`S/run-cases.cjs:111-113`, `:134`). A case that names the gone control itself, as TC-280 did, is still put before the author, who edits it. A label whose words no string holds any more stays stale as today, and only an edit that takes them out answers it.
3. **The header says it.** Rule 1 in the header of `S/run-cases.cjs` (`:10-11`) says the rule reads a label's words on both sides, and that a case whose words a live string still holds is reached instead.
4. **No gate leaves a session with an edit of the case as its only way on.** A host may ask a red first of every test of a case whose block the branch changed (point 4 of what is wrong), so a case edited only for words cannot pass such a host, and the flow's gate may not make that edit the one answer. Points 1 and 2 reach a hit a live string explains. TC-138 shows the other kind: its own prose holds the words ("Vulnerability checks skip it") and no string does. A hit whose matched words stand outside quotation marks and differ from the label in letter case is reached in the same way, its line naming the label and the words, and a `Cases:` line naming the id answers it with the block left as the base holds it. A hit that quotes the label, or matches it in the label's own letter case, stays stale: it names the control, so the edit is a true change of the case's claim, and its tests change with it. The refusal line of rule 1 (`S/run-cases.cjs:254`) and the header say which answer each kind takes.

Neither form the session proposed is enough alone. An exact `labelPattern` breaks the match across case that the flow pins (point 3 above). Keeping a label live whenever a string holds its words would have let TC-280, a true find, through in silence.

Tests: the test above, turned. Its first check exits 0 with no stale line and no unanswered case, since the `Cases: TC-104` line answers the reached case. The same landing without that line exits 2 with the unanswered line of point 2. The existing test at `S/run-cases.test.cjs:174` holds unchanged, since no string holds "requests per run" after its landing. A runbook check that quotes a live sentence holding a removed label's words is answered by a `Cases:` line naming its id. For point 4: a case whose prose holds a removed label's words outside quotation marks and in another letter case, with no string holding them (TC-138's shape), is reached and not stale; a landing that carries `Cases: <id>` and leaves the block as the base holds it exits 0, and without that line it exits 2 with the unanswered line naming the label. The same case quoting the label (`"Skip it"`) stays stale, and only an edit answers it.

## Which part is the flow and which the host

All of it is the flow's. The host only names its case files, tests and sources (`.specs-inferno/config.yaml:111-120` at `1e3d2e85a`), and the rule and both of its readers are the flow's. The red first a changed case asks of its tests (`scripts/integration-red-first.mjs`) is the first host's own rule and stays as it is; nothing of it is for the builder of the row.

## Until it is built

When a stale line flags a case whose words only share a removed label's words, reword only those words in that case so it says the same thing without them, change nothing else in it, and name the case on the commit's `Cases:` line.

Where that reword goes depends on the host. On a host that asks a red first of every test of a changed case, as the first host does, the reword never goes on the intent's branch: it lands on the base alone, a commit of the cases file that changes only those words in that one block, and the intent folds the base. Its merge base then holds the new words and its range changes no case block, which the first host measured (11 tests asked red first before, 8 after, none of TC-138). The first host's lead lands such a commit under four standing terms its Fable oracle wrote on 2026-12-15. On a host that asks no such red, the reword on the branch with its `Cases:` line clears it as before.

A case that names the gone control itself is edited to what the screen shows now, on the branch, with its ordinary red first.
